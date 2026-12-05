import { doc, setDoc } from 'firebase/firestore';
const { default: FirebaseVars } = await import("../FirebaseConfig.js");
const { db } = FirebaseVars;

/**
 * Formatea la fecha actual como yyyy-MM-dd-HH:mm
 */
function formatTimestamp() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}-${hours}:${minutes}`;
}

/**
 * Valida y vende tickets de uno o varios tableros dentro de una transacción.
 * Firestore exige hacer todas las lecturas antes de la primera escritura.
 * @param {Object} transaction - La transacción de Firestore
 * @param {Array<{collection: string, ids: string[]}>} groups - Tickets por tablero
 * @param {string} reservedBy - Nombre de quien compra
 * @param {string} uid - UID único de la compra
 */
export async function reserveTickets(transaction, groups, reservedBy, uid) {
  const refs = groups.flatMap(({ collection, ids }) => ids.map((id) => doc(db, collection, id)));

  for (const ticketRef of refs) {
    const snap = await transaction.get(ticketRef);
    if (snap.exists() && ['sold', 'won', 'reserved'].includes(snap.data().status)) {
      throw new Error(`El ticket ${ticketRef.id} ya no está disponible.`);
    }
  }

  refs.forEach((ticketRef) => {
    transaction.set(ticketRef, {
      status: 'sold',
      is_disabled: false,
      reservedBy,
      uid,
      timestamp: formatTimestamp()
    });
  });
}

/**
 * Guarda el registro de un participante dentro de una transacción
 * @param {Object} transaction - La transacción de Firestore
  * @param {string} firestorePath - Path de la colección ('rifas/v2/general_registrations' o 'rifas/v2/premium_registrations')
 * @param {Object} payload - Datos del participante
 */
export async function saveParticipant(transaction, firestorePath, payload) {
  const docRef = doc(db, firestorePath, payload.submission_id);
  transaction.set(docRef, payload);
  return { success: true, id: docRef.id };
}

/**
 * Guarda el contacto en lead-capture. El ID sale del teléfono para no duplicarlo.
 */
export async function saveRaffleLead(name, phone) {
  const digits = phone.replace(/\D/g, '');
  const fullPhone = digits.length === 10 ? `1${digits}` : digits;
  await setDoc(doc(db, 'lead-capture', `rifa-v3-${fullPhone}`), {
    name,
    phone: fullPhone,
    source: 'rifa-v3',
    createdAt: new Date().toISOString()
  });
}
