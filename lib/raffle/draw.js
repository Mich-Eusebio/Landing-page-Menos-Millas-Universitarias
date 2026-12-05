// Lógica del sorteo con Firebase Admin. Solo se usa en el servidor.
import { randomInt } from 'crypto';
import { DRAWS, PREMIUM_PRICE, REGISTRATIONS_COLLECTION, prizeAmount } from './config';

// Pendiente: falta confirmar. Dinero o Fondo: premio resuelto.
// Anulado: no reclamó a tiempo y el sorteo se puede repetir.
export const WINNER_STATUSES = ['Pendiente', 'Dinero', 'Fondo', 'Anulado'];

const CLAIM_HOURS = 48;
const same = (path) => path;
const isEligible = (ticket) => ticket.status === 'sold' && !ticket.is_disabled;
const isV3Winner = (winner) => DRAWS.some((draw) => draw.id === winner.premioId);

const registrationRef = (db, resolve, uid) => db.doc(`${resolve(REGISTRATIONS_COLLECTION)}/${uid}_general`);

export async function getDrawState(db, { winnersPath, resolve = same }) {
  const winnerDocs = await db.collection(winnersPath).get();
  const winners = await Promise.all(winnerDocs.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .filter(isV3Winner)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .map(async (winner) => {
      // El teléfono no se guarda en winners; se lee del registro de compra.
      const registration = await registrationRef(db, resolve, winner.uid).get();
      return { ...winner, phone: registration.data()?.phone1 || null };
    }));

  const draws = await Promise.all(DRAWS.map(async (draw) => {
    const tickets = await db.collection(resolve(draw.collection)).get();
    return {
      id: draw.id,
      eligible: tickets.docs.filter((item) => isEligible(item.data())).length,
      winnerId: winners.find((winner) => winner.premioId === draw.id && winner.status !== 'Anulado')?.id || null,
    };
  }));

  return { draws, winners };
}

// Elige un boleto, lo marca como ganador en todos sus grupos (sin borrarlo) y guarda el ganador.
export async function drawWinner(db, { winnersPath, resolve = same }, drawId, { pick = randomInt, now = new Date() } = {}) {
  const draw = DRAWS.find((item) => item.id === drawId);
  if (!draw) throw new Error('Ese sorteo no existe.');

  return db.runTransaction(async (transaction) => {
    const previous = await transaction.get(db.collection(winnersPath).where('premioId', '==', drawId));
    if (previous.docs.some((item) => item.data().status !== 'Anulado')) throw new Error('Este sorteo ya tiene ganador.');

    const pool = await transaction.get(db.collection(resolve(draw.collection)));
    const eligible = pool.docs.filter((item) => isEligible(item.data()));
    if (!eligible.length) throw new Error('No hay boletos disponibles para este sorteo.');

    const chosen = eligible[pick(eligible.length)];
    const { uid } = chosen.data();
    const registration = await transaction.get(registrationRef(db, resolve, uid));
    if (!registration.exists) throw new Error(`El boleto ${chosen.id} no tiene registro de compra.`);
    const buyer = registration.data();

    const copies = await transaction.getAll(...DRAWS.map((item) => db.doc(`${resolve(item.collection)}/${chosen.id}`)));
    copies.filter((copy) => copy.exists && copy.data().uid === uid).forEach((copy) => {
      transaction.update(copy.ref, { status: 'won', is_disabled: true, won_draw: drawId });
    });

    const winner = {
      premioId: draw.id,
      premio: draw.name,
      tanks: draw.tanks,
      drawDate: draw.drawDate,
      ticketId: chosen.id,
      ticketNumber: Number(chosen.id.split('-')[1]),
      uid,
      userName: buyer.owner_name,
      owner_numbers: buyer.general_raffle_tickets,
      PlanMilla: buyer.plan_name,
      vehicle: buyer.vehicle || null,
      tank_gallons: buyer.tank_gallons,
      price_per_gallon: PREMIUM_PRICE,
      prize_amount: Math.round(prizeAmount(draw.tanks, buyer.tank_gallons)),
      status: 'Pendiente',
      timestamp: now.toISOString(),
      expiration_date: new Date(now.getTime() + CLAIM_HOURS * 60 * 60 * 1000).toISOString(),
    };
    const winnerRef = db.collection(winnersPath).doc();
    transaction.set(winnerRef, winner);
    return { id: winnerRef.id, ...winner, phone: buyer.phone1 };
  });
}

export async function setWinnerStatus(db, { winnersPath }, winnerId, status) {
  if (!WINNER_STATUSES.includes(status)) throw new Error('Estado no válido.');
  const winnerRef = db.doc(`${winnersPath}/${winnerId}`);

  await db.runTransaction(async (transaction) => {
    const winner = await transaction.get(winnerRef);
    if (!winner.exists || !isV3Winner(winner.data())) throw new Error('No encontré ese ganador.');
    if (winner.data().status === 'Anulado' && status !== 'Anulado') {
      const others = await transaction.get(db.collection(winnersPath).where('premioId', '==', winner.data().premioId));
      if (others.docs.some((item) => item.id !== winnerId && item.data().status !== 'Anulado')) {
        throw new Error('Ese sorteo ya tiene otro ganador.');
      }
    }
    transaction.update(winnerRef, { status });
  });
}
