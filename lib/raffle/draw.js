// Lógica del sorteo con Firebase Admin. Solo se usa en el servidor.
import { randomInt } from 'crypto';
import { BOARDS, DRAWS, PREMIUM_PRICE, REGISTRATIONS_COLLECTION, prizeAmount, ticketNumber } from './config';

// Pendiente: falta confirmar. Dinero o Fondo: premio resuelto.
// Anulado: no reclamó a tiempo y el sorteo se puede repetir.
export const WINNER_STATUSES = ['Pendiente', 'Dinero', 'Fondo', 'Anulado'];

const CLAIM_HOURS = 48;
const same = (path) => path;
const isEligible = (ticket) => ticket.status === 'sold' && !ticket.is_disabled;
const isV3Winner = (winner) => DRAWS.some((draw) => draw.id === winner.premioId);

const registrationRef = (db, resolve, uid) => db.doc(`${resolve(REGISTRATIONS_COLLECTION)}/${uid}_general`);

const boardOf = (drawId) => DRAWS.find((draw) => draw.id === drawId)?.board;

// La persona se identifica por su teléfono, aunque haya comprado varias veces.
const personKey = (phone) => String(phone || '').replace(/\D/g, '').slice(-10);
const phonesByPurchase = (registrations) => new Map(registrations.docs
  .map((item) => [item.id.replace(/_general$/, ''), personKey(item.data().phone1)]));

// Personas que ya tienen un premio general (los anulados no cuentan).
const generalWinners = (winners, phones, exceptId) => new Set(winners
  .filter((winner) => winner.id !== exceptId && winner.status !== 'Anulado' && boardOf(winner.premioId) === 'general')
  .map((winner) => phones.get(winner.uid)));

// En los sorteos generales no participa quien ya ganó uno; el premium es independiente.
function eligibleTickets(docs, draw, phones, alreadyWon) {
  return docs.filter((item) => isEligible(item.data())
    && (draw.board === 'premium' || !alreadyWon.has(phones.get(item.data().uid))));
}

const asList = (snapshot) => snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));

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

  const phones = phonesByPurchase(await db.collection(resolve(REGISTRATIONS_COLLECTION)).get());
  const alreadyWon = generalWinners(winners, phones);
  const draws = await Promise.all(DRAWS.map(async (draw) => {
    const tickets = await db.collection(resolve(BOARDS[draw.board].collection)).get();
    return {
      id: draw.id,
      eligible: eligibleTickets(tickets.docs, draw, phones, alreadyWon).length,
      winnerId: winners.find((winner) => winner.premioId === draw.id && winner.status !== 'Anulado')?.id || null,
    };
  }));

  return { draws, winners };
}

// Elige un ticket, lo marca como ganador (sin borrarlo) y guarda el ganador.
export async function drawWinner(db, { winnersPath, resolve = same }, drawId, { pick = randomInt, now = new Date() } = {}) {
  const draw = DRAWS.find((item) => item.id === drawId);
  if (!draw) throw new Error('Ese sorteo no existe.');

  return db.runTransaction(async (transaction) => {
    const winners = asList(await transaction.get(db.collection(winnersPath))).filter(isV3Winner);
    if (winners.some((item) => item.premioId === drawId && item.status !== 'Anulado')) throw new Error('Este sorteo ya tiene ganador.');

    const board = db.collection(resolve(BOARDS[draw.board].collection));
    const tickets = await transaction.get(board);
    const phones = phonesByPurchase(await transaction.get(db.collection(resolve(REGISTRATIONS_COLLECTION))));
    const eligible = eligibleTickets(tickets.docs, draw, phones, generalWinners(winners, phones));
    if (!eligible.length) throw new Error('No hay tickets disponibles para este sorteo.');

    const chosen = eligible[pick(eligible.length)];
    const { uid } = chosen.data();
    const registration = await transaction.get(registrationRef(db, resolve, uid));
    if (!registration.exists) throw new Error(`El ticket ${chosen.id} no tiene registro de compra.`);
    const buyer = registration.data();

    // El ticket ganador se deshabilita, no se borra.
    transaction.update(chosen.ref, { status: 'won', is_disabled: true, won_draw: drawId });

    const winner = {
      premioId: draw.id,
      premio: draw.name,
      tanks: draw.tanks,
      drawDate: draw.date,
      board: draw.board,
      ticketId: chosen.id,
      ticketNumber: ticketNumber(chosen.id),
      uid,
      userName: buyer.owner_name,
      owner_numbers: buyer[`${draw.board}_raffle_tickets`],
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

export async function setWinnerStatus(db, { winnersPath, resolve = same }, winnerId, status) {
  if (!WINNER_STATUSES.includes(status)) throw new Error('Estado no válido.');
  const winnerRef = db.doc(`${winnersPath}/${winnerId}`);

  await db.runTransaction(async (transaction) => {
    const winner = await transaction.get(winnerRef);
    if (!winner.exists || !isV3Winner(winner.data())) throw new Error('No encontré ese ganador.');
    if (winner.data().status === 'Anulado' && status !== 'Anulado') {
      const winners = asList(await transaction.get(db.collection(winnersPath))).filter(isV3Winner);
      const { premioId, uid } = winner.data();
      if (winners.some((item) => item.id !== winnerId && item.premioId === premioId && item.status !== 'Anulado')) {
        throw new Error('Ese sorteo ya tiene otro ganador.');
      }
      if (boardOf(premioId) === 'general') {
        const phones = phonesByPurchase(await transaction.get(db.collection(resolve(REGISTRATIONS_COLLECTION))));
        if (generalWinners(winners, phones, winnerId).has(phones.get(uid))) throw new Error('Esa persona ya ganó otro premio general.');
      }
    }
    transaction.update(winnerRef, { status });
  });
}
