import { timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { sendRaffleReminders } from '@/lib/raffle/leadReminders';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Vercel Cron llama aquí con "Authorization: Bearer <CRON_SECRET>".
function isAuthorized(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(request.headers.get('authorization') || '');
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function GET(request) {
  if (!isAuthorized(request)) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const dryRun = new URL(request.url).searchParams.get('dry') === '1';
  try {
    const summary = await sendRaffleReminders({ dryRun });
    console.log('Recordatorios de la rifa:', JSON.stringify({ ...summary, names: undefined }));
    return NextResponse.json(summary);
  } catch (error) {
    console.error('Error en los recordatorios de la rifa:', error);
    return NextResponse.json({ error: 'No se pudieron enviar los recordatorios' }, { status: 500 });
  }
}
