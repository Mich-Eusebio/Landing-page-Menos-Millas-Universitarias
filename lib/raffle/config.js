// Reglas de la rifa v3. Precios, fechas y premios se cambian solo aquí.

// Gasolina premium, MICM, semana del 5 al 11 de diciembre de 2026 (RD$ por galón).
export const PREMIUM_PRICE = 362.1;
export const PREMIUM_PRICE_WEEK = 'del 5 al 11 de diciembre de 2026';

export const MAX_GALLONS = 20;
export const NO_CAR_GALLONS = 12;
export const TOTAL_TICKETS = 2500;

// Un grupo de boletos por premio. Un paquete entra en su grupo y en todos los menores.
export const TANK_POOLS = [
  { tanks: 1, collection: 'rifas/v3/one-tank' },
  { tanks: 2, collection: 'rifas/v3/two-tanks' },
  { tanks: 3, collection: 'rifas/v3/three-tanks' },
  { tanks: 5, collection: 'rifas/v3/five-tanks' },
];
// Todos los paquetes entran en el primer grupo, por eso sirve de tablero de números ocupados.
export const TICKETS_COLLECTION = TANK_POOLS[0].collection;
export const REGISTRATIONS_COLLECTION = 'rifas/v3/general_registrations';

// Ordenados del precio más alto al más bajo (anclaje).
export const PLANS = [
  { id: 'extra', name: 'Milla Extra', tickets: 10, amount: 5000, tanks: 5, drawDate: '2027-01-31', drawLabel: '31 de enero' },
  { id: 'impacto', name: 'Milla de Impacto', tickets: 5, amount: 3000, tanks: 3, drawDate: '2027-01-15', drawLabel: '15 de enero' },
  { id: 'impulso', name: 'Milla de Impulso', tickets: 3, amount: 2000, tanks: 2, drawDate: '2026-12-31', drawLabel: '31 de diciembre' },
  { id: 'inicial', name: 'Milla Inicial', tickets: 1, amount: 1000, tanks: 1, drawDate: '2026-12-20', drawLabel: '20 de diciembre' },
];

// Un sorteo por grupo: sale un boleto ganador y se lleva esa cantidad de tanques.
export const DRAWS = TANK_POOLS.map(({ tanks, collection }) => {
  const plan = PLANS.find((item) => item.tanks === tanks);
  return {
    id: `tanques-${tanks}`,
    name: tanks === 1 ? 'Rifa de 1 tanque' : `Rifa de ${tanks} tanques`,
    tanks,
    collection,
    drawDate: plan.drawDate,
    drawLabel: plan.drawLabel,
  };
});

// Estados de un boleto que ya no se puede comprar. Disponible = no existe el documento.
export const TAKEN_STATUSES = ['sold', 'won', 'reserved'];

export const formatMoney = (value) => `RD$${Math.round(value).toLocaleString('en-US')}`;

export const prizeAmount = (tanks, gallons) => tanks * Math.min(gallons, MAX_GALLONS) * PREMIUM_PRICE;

// Cada paquete se vende hasta el día de su sorteo, inclusive.
export const isPlanAvailable = (plan, today) => today <= plan.drawDate;

export function getTodayInSantoDomingo() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santo_Domingo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export const poolsForPlan = (plan) => TANK_POOLS.filter((pool) => pool.tanks <= plan.tanks)
  .map((pool) => pool.collection);

// Sorteos en los que entra un paquete: el suyo y los de menor nivel.
export const drawsForPlan = (plan) => PLANS.filter((item) => item.amount <= plan.amount)
  .map((item) => item.drawDate)
  .sort();
