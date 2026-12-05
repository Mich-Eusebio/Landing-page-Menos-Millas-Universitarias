import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { DEFAULT_MODEL, searchTankCapacity } from '@/lib/raffle/tankAi';

export const maxDuration = 30;

// Cada búsqueda nueva cuesta dinero: límite por visitante y tope diario.
const VISITOR_LIMIT = 8;
const VISITOR_WINDOW_MS = 10 * 60 * 1000;
const DAILY_LIMIT = 400;
const visitors = new Map();
const memory = new Map();

function isRateLimited(ip) {
  const now = Date.now();
  const recent = (visitors.get(ip) || []).filter((time) => now - time < VISITOR_WINDOW_MS);
  if (recent.length >= VISITOR_LIMIT) return true;
  visitors.set(ip, [...recent, now]);
  return false;
}

// Si Firestore no está disponible, la búsqueda sigue funcionando sin memoria compartida.
async function getStore() {
  try {
    const { adminDb, FieldValue } = await import('@/lib/firebaseAdmin');
    return { adminDb, FieldValue };
  } catch (error) {
    console.error('Firestore no disponible para la calculadora:', error.message);
    return null;
  }
}

async function safely(task, fallback = null) {
  try {
    return await task();
  } catch (error) {
    console.error('Error en la memoria de la calculadora:', error.message);
    return fallback;
  }
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const query = typeof body?.query === 'string' ? body.query.replace(/\s+/g, ' ').trim() : '';
  if (query.length < 3 || query.length > 80) {
    return NextResponse.json({ error: 'Consulta inválida' }, { status: 400 });
  }

  const key = createHash('sha256').update(query.toLowerCase()).digest('hex').slice(0, 32);
  if (memory.has(key)) return NextResponse.json(memory.get(key));

  const store = await getStore();
  const cacheRef = store && await safely(() => store.adminDb.doc(`rifas/v3/tank_cache/${key}`));
  const cached = cacheRef && await safely(async () => (await cacheRef.get()).data());
  if (cached) {
    const result = { found: true, label: cached.label, gallons: cached.gallons, source: cached.source };
    memory.set(key, result);
    return NextResponse.json(result);
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return NextResponse.json({ error: 'Búsqueda no configurada' }, { status: 503 });

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
  if (isRateLimited(ip)) return NextResponse.json({ error: 'Demasiadas consultas' }, { status: 429 });

  if (store) {
    const day = new Date().toISOString().slice(0, 10);
    const allowed = await safely(() => store.adminDb.runTransaction(async (transaction) => {
      const usageRef = store.adminDb.doc(`rifas/v3/tank_usage/${day}`);
      const count = (await transaction.get(usageRef)).data()?.count || 0;
      if (count >= DAILY_LIMIT) return false;
      transaction.set(usageRef, { count: count + 1 });
      return true;
    }), true);
    if (!allowed) return NextResponse.json({ error: 'Límite diario alcanzado' }, { status: 429 });
  }

  try {
    const { usage, ...result } = await searchTankCapacity(query, { apiKey, model: process.env.OPENROUTER_MODEL || DEFAULT_MODEL });
    console.log(`Tanque consultado: found=${result.found} costo=${usage?.cost}`);
    if (result.found) {
      memory.set(key, result);
      if (cacheRef) await safely(() => cacheRef.set({ ...result, query, createdAt: store.FieldValue.serverTimestamp() }));
    }
    return NextResponse.json(result);
  } catch (error) {
    console.error('Error buscando la capacidad del tanque:', error.message);
    return NextResponse.json({ error: 'No se pudo buscar' }, { status: 502 });
  }
}
