// Recordatorio por WhatsApp a quien dejó su nombre y teléfono en la rifa pero no terminó la compra.
// Se repite cada semana hasta que compre o cierren las ventas. Solo servidor.
// Se llama desde app/api/cron/rifa-recordatorios.
import { adminDb } from '@/lib/firebaseAdmin';
import { sendLeadUpdateTemplate } from '@/lib/apis/WhatsAppService';
import { BOARDS, REGISTRATIONS_COLLECTION, isSalesOpen } from './config';

const LEADS_COLLECTION = 'lead-capture';
const REMINDERS_COLLECTION = 'rifas/v3/lead_reminders';
const HOUR = 60 * 60 * 1000;

// Quien ya compró en cualquier rifa (v1, v2 o v3) no recibe recordatorios.
const PURCHASE_COLLECTIONS = [
  'rifas/v1/general_registrations',
  'rifas/v1/premium_registrations',
  'rifas/v2/general_registrations',
  'rifas/v2/premium_registrations',
  REGISTRATIONS_COLLECTION,
];

const MIN_AGE_MS = 2 * HOUR; // por si todavía está comprando
const REPEAT_MS = 6.9 * 24 * HOUR; // cada semana (el cron corre a diario)
const MIN_TICKETS_TO_SHOW = 10; // con muy pocas ventas, el número no convence
const MAX_PER_RUN = 100;
const CONCURRENCY = 5;

// La plantilla lead_update de Kapso arma el mensaje con estas variables.
// El botón abre https://millasmichael.do?channel={buttonParam}, y ?channel=rifa lleva a /rifa.
export function buildReminderText(ticketsSold) {
  const intro = ticketsSold >= MIN_TICKETS_TO_SHOW
    ? `se han vendido ${ticketsSold.toLocaleString('en-US')} tickets, y no te mereces quedarte fuera`
    : 'ya hay mucha gente participando, y no te mereces quedarte fuera';
  return {
    action: `${intro}. Vi que dejaste tu registro a medias, así que entra`,
    channel: 'la página de Millas',
    description: 'asegurar tu participación para ganar hasta 5 tanques llenos',
    buttonParam: 'rifa',
  };
}

const lastTen = (value) => String(value || '').replace(/\D/g, '').slice(-10);

function firstName(value) {
  const name = String(value || '').trim().split(/\s+/)[0] || 'Amigo';
  return name.charAt(0).toLocaleUpperCase('es-DO') + name.slice(1).toLocaleLowerCase('es-DO');
}

// Una colección que no existe devuelve vacío, no error.
async function readAll(path) {
  const snapshot = await adminDb.collection(path).get();
  return snapshot.docs;
}

async function loadContext() {
  const [leads, reminders, general, premium, ...purchases] = await Promise.all([
    adminDb.collection(LEADS_COLLECTION).where('source', '==', 'rifa-v3').get(),
    readAll(REMINDERS_COLLECTION),
    readAll(BOARDS.general.collection),
    readAll(BOARDS.premium.collection),
    ...PURCHASE_COLLECTIONS.map(readAll),
  ]);
  const bought = new Set(purchases.flat().flatMap((item) => [lastTen(item.data().phone1), lastTen(item.data().phone2)]));
  bought.delete('');
  const lastSent = new Map(reminders.map((item) => [item.id, item.data().sentAt || null]));
  const sold = [...general, ...premium].filter((item) => item.data().status === 'sold' || item.data().status === 'won').length;
  return { leads: leads.docs.map((item) => ({ id: item.id, ...item.data() })), bought, lastSent, sold };
}

function isPending(lead, { bought, lastSent }, now) {
  if (now - new Date(lead.createdAt).getTime() < MIN_AGE_MS) return false;
  if (bought.has(lastTen(lead.phone))) return false;
  const previous = lastSent.get(lead.phone);
  return !previous || now - new Date(previous).getTime() >= REPEAT_MS;
}

async function remind(lead, text, now) {
  const reminderRef = adminDb.doc(`${REMINDERS_COLLECTION}/${lead.phone}`);
  // Se reserva el envío en una transacción para no mandar dos veces el mismo día.
  const reserved = await adminDb.runTransaction(async (transaction) => {
    const current = (await transaction.get(reminderRef)).data();
    if (current?.attemptAt && now - new Date(current.attemptAt).getTime() < HOUR) return false;
    transaction.set(reminderRef, { phone: lead.phone, attemptAt: new Date(now).toISOString() }, { merge: true });
    return true;
  });
  if (!reserved) return false;

  const result = await sendLeadUpdateTemplate({ telefono: lead.phone, nombre: firstName(lead.name), ...text });
  if (!result.success) return false;
  const count = ((await reminderRef.get()).data()?.count || 0) + 1;
  await reminderRef.set({ sentAt: new Date(now).toISOString(), messageId: result.messageId || null, count }, { merge: true });
  return true;
}

export async function sendRaffleReminders({ dryRun = false, now = Date.now() } = {}) {
  if (!isSalesOpen(new Date(now))) return { skipped: 'Las ventas están cerradas.', sent: 0, failed: 0, pending: 0 };

  const context = await loadContext();
  const pending = context.leads.filter((lead) => isPending(lead, context, now)).slice(0, MAX_PER_RUN);
  const text = buildReminderText(context.sold);
  if (dryRun) return { dryRun: true, pending: pending.length, ticketsSold: context.sold, text, names: pending.map((lead) => firstName(lead.name)) };

  let sent = 0;
  let failed = 0;
  for (let index = 0; index < pending.length; index += CONCURRENCY) {
    const results = await Promise.all(pending.slice(index, index + CONCURRENCY).map((lead) => remind(lead, text, now).catch((error) => {
      console.error('Error enviando recordatorio de la rifa:', error.message);
      return false;
    })));
    results.forEach((ok) => { if (ok) sent += 1; else failed += 1; });
  }
  return { sent, failed, pending: pending.length, ticketsSold: context.sold };
}
