'use server';

// Acciones de /sorteo. Escriben con Firebase Admin, así que todas piden la clave SORTEO_SECRET.
import { createHash, timingSafeEqual } from 'crypto';
import { drawWinner, getDrawState, setWinnerStatus } from '@/lib/raffle/draw';
import { getTodayInSantoDomingo } from '@/lib/raffle/config';

const digest = (value) => createHash('sha256').update(String(value)).digest();

// Solo en desarrollo local y con CLOUD_ENVIROMENT distinto de 1 se omite la clave.
// En Vercel NODE_ENV siempre es production, así que allá la clave se pide aunque falte la variable.
const passwordRequired = () => process.env.CLOUD_ENVIROMENT === '1' || process.env.NODE_ENV === 'production';

export async function needsPassword() {
  return passwordRequired();
}

async function withAccess(secret, task) {
  if (passwordRequired()) {
    const expected = process.env.SORTEO_SECRET;
    if (!expected) return { ok: false, error: 'Falta configurar SORTEO_SECRET en el servidor.' };
    if (!timingSafeEqual(digest(secret), digest(expected))) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return { ok: false, error: 'Clave incorrecta.' };
    }
  }
  try {
    const { adminDb } = await import('@/lib/firebaseAdmin');
    const paths = { winnersPath: `artifacts/${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}/public/data/winners` };
    const data = await task(adminDb, paths);
    return { ok: true, ...data, state: await getDrawState(adminDb, paths), today: getTodayInSantoDomingo() };
  } catch (error) {
    console.error('Error en el sorteo:', error);
    return { ok: false, error: error.message };
  }
}

export async function loadDraws(secret) {
  return withAccess(secret, async () => ({}));
}

export async function runDraw(secret, drawId) {
  return withAccess(secret, async (db, paths) => ({ winner: await drawWinner(db, paths, drawId) }));
}

export async function updateWinner(secret, winnerId, status) {
  return withAccess(secret, async (db, paths) => {
    await setWinnerStatus(db, paths, winnerId, status);
    return {};
  });
}
