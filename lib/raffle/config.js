// Reglas de la rifa v3. Precios, fechas y premios se cambian solo aquí.

// Gasolina premium, MICM, semana del 5 al 11 de diciembre de 2026 (RD$ por galón).
export const PREMIUM_PRICE = 362.1;
export const PREMIUM_PRICE_WEEK = 'del 5 al 11 de diciembre de 2026';

export const MAX_GALLONS = 20;
export const NO_CAR_GALLONS = 12;

// Interruptor de ventas: ponlo en false y haz commit para tumbar la landing de compras.
export const SALES_ENABLED = true;
// Cierre automático: domingo 17 de enero de 2027, 5:00 p. m. de Santo Domingo.
// Si cambias esta fecha, cambia también la de las reglas de Firestore.
export const SALES_CLOSE_AT = '2027-01-17T17:00:00-04:00';
export const SALES_CLOSE_LABEL = 'el domingo 17 de enero a las 5:00 p. m.';
export const DRAW_TIME_LABEL = '5:00 p. m.';
const DRAW_TIME = 'T17:00:00-04:00';

// Los dos tableros de números. Disponible = el documento no existe.
export const BOARDS = {
  general: { id: 'general', total: 2500, label: 'generales', collection: 'rifas/v3/general-tickets' },
  premium: { id: 'premium', total: 500, label: 'premium', collection: 'rifas/v3/premium-tickets' },
};
export const REGISTRATIONS_COLLECTION = 'rifas/v3/general_registrations';

// Ordenados del precio más alto al más bajo (anclaje).
export const PLANS = [
  { id: 'extra', name: 'Milla Extra', amount: 5000, general: 10, premium: 3 },
  { id: 'impacto', name: 'Milla de Impacto', amount: 3000, general: 5, premium: 1 },
  { id: 'impulso', name: 'Milla de Impulso', amount: 2000, general: 3, premium: 0 },
  { id: 'inicial', name: 'Milla Inicial', amount: 1000, general: 1, premium: 0 },
];

// En orden de sorteo: el 17 de enero va primero el general y de último el premium.
export const DRAWS = [
  { id: 'general-1', name: 'Rifa de 1 tanque', tanks: 1, board: 'general', date: '2026-12-20', label: '20 de diciembre' },
  { id: 'general-2', name: 'Rifa de 2 tanques', tanks: 2, board: 'general', date: '2026-12-30', label: '30 de diciembre' },
  { id: 'general-3', name: 'Rifa de 3 tanques', tanks: 3, board: 'general', date: '2027-01-17', label: '17 de enero' },
  { id: 'premium-5', name: 'Rifa premium de 5 tanques', tanks: 5, board: 'premium', date: '2027-01-17', label: '17 de enero' },
];

// Estados de un ticket que ya no se puede comprar.
export const TAKEN_STATUSES = ['sold', 'won', 'reserved'];

export const ticketId = (board, number) => `${board}-${String(number).padStart(4, '0')}`;
export const ticketNumber = (id) => Number(id.split('-')[1]);

export const formatMoney = (value) => `RD$${Math.round(value).toLocaleString('en-US')}`;

export const prizeAmount = (tanks, gallons) => tanks * Math.min(gallons, MAX_GALLONS) * PREMIUM_PRICE;

export const isSalesOpen = (now = new Date()) => SALES_ENABLED && new Date(now) < new Date(SALES_CLOSE_AT);

// Sorteos que todavía puede ganar quien compra este paquete en este momento.
export const drawsForPlan = (plan, now = new Date()) => DRAWS.filter((draw) => (
  (draw.board === 'general' || plan.premium > 0) && new Date(now) < new Date(`${draw.date}${DRAW_TIME}`)
));

export function getTodayInSantoDomingo() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santo_Domingo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}
