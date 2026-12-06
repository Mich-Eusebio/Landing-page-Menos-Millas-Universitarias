// Recordatorio por WhatsApp a quien dejó su nombre y teléfono en la rifa pero no terminó la compra.
// Solo servidor. Se llama desde app/api/cron/rifa-recordatorios.
import { adminDb } from '@/lib/firebaseAdmin';
import { sendLeadUpdateTemplate } from '@/lib/apis/WhatsAppService';
import { REGISTRATIONS_COLLECTION, isSalesOpen } from './config';

const LEADS_COLLECTION = 'lead-capture';
const REMINDERS_COLLECTION = 'rifas/v3/lead_reminders';
const HOUR = 60 * 60 * 1000;

// Espera 2 horas (por si todavía está comprando) y deja de insistir a los 3 días.
const MIN_AGE_MS = 2 * HOUR;
const MAX_AGE_MS = 72 * HOUR;
const MAX_PER_RUN = 100;
const CONCURRENCY = 5;

// La plantilla lead_update dice:
// "¡Hola {name}! Te cuento que {action} a {channel} donde puedes encontrar {description}. Míralo aquí 👇"
// El botón abre https://www.millasmichael.do/r/{buttonParam}, que redirige a /rifa.
export const REMINDER_TEXT = {
  action: 'dejaste tu registro a medias en la rifa de tanques llenos, así que entra',
  channel: 'la web de Millas Michael',
  description: 'tus números disponibles para ganar hasta 5 tanques llenos',
  buttonParam: 'rifa',
};

const lastTen = (value) => String(value || '').replace(/\D/g, '').slice(-10);

function firstName(value) {
  const name = String(value || '').trim().split(/\s+/)[0] || 'Amigo';
  return name.charAt(0).toLocaleUpperCase('es-DO') + name.slice(1).toLocaleLowerCase('es-DO');
}

async function findPending(now) {
  const [leads, registrations, reminders] = await Promise.all([
    adminDb.collection(LEADS_COLLECTION).where('source', '==', 'rifa-v3').get(),
    adminDb.collection(REGISTRATIONS_COLLECTION).get(),
    adminDb.collection(REMINDERS_COLLECTION).get(),
  ]);
  const bought = new Set(registrations.docs.map((item) => lastTen(item.data().phone1)));
  const reminded = new Set(reminders.docs.map((item) => item.id));

  return leads.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .filter((lead) => {
      const age = now - new Date(lead.createdAt).getTime();
      return age >= MIN_AGE_MS && age <= MAX_AGE_MS
        && !bought.has(lastTen(lead.phone))
        && !reminded.has(lead.phone);
    })
    .slice(0, MAX_PER_RUN);
}

async function remind(lead) {
  const reminderRef = adminDb.doc(`${REMINDERS_COLLECTION}/${lead.phone}`);
  // create() falla si ya existe: así nunca se envían dos recordatorios a la misma persona.
  await reminderRef.create({ phone: lead.phone, startedAt: new Date().toISOString() });
  const result = await sendLeadUpdateTemplate({ telefono: lead.phone, nombre: firstName(lead.name), ...REMINDER_TEXT });
  if (!result.success) {
    await reminderRef.delete();
    return false;
  }
  await reminderRef.update({ sentAt: new Date().toISOString(), messageId: result.messageId || null });
  return true;
}

export async function sendRaffleReminders({ dryRun = false, now = Date.now() } = {}) {
  if (!isSalesOpen(new Date(now))) return { skipped: 'Las ventas están cerradas.', sent: 0, failed: 0, pending: 0 };

  const pending = await findPending(now);
  if (dryRun) return { dryRun: true, pending: pending.length, names: pending.map((lead) => firstName(lead.name)) };

  let sent = 0;
  let failed = 0;
  for (let index = 0; index < pending.length; index += CONCURRENCY) {
    const results = await Promise.all(pending.slice(index, index + CONCURRENCY).map((lead) => remind(lead).catch((error) => {
      console.error('Error enviando recordatorio de la rifa:', error.message);
      return false;
    })));
    results.forEach((ok) => { if (ok) sent += 1; else failed += 1; });
  }
  return { sent, failed, pending: pending.length };
}
