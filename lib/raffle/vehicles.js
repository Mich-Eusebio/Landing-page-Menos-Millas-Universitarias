// Capacidades aproximadas de tanque en galones (EE. UU.). Pueden variar según año y versión.
const VEHICLES = [
  ['toyota', { corolla: 13.2, 'corolla cross': 12.4, camry: 15.8, yaris: 11.1, vitz: 11.1, rav4: 14.5, 'rav 4': 14.5, hilux: 21.1, tacoma: 21.1, '4runner': 23, '4 runner': 23, highlander: 17.9, fortuner: 21.1, prado: 23, prius: 11.3, 'c hr': 13.2, chr: 13.2, raize: 9.5, rush: 11.9, avalon: 15.8, tundra: 22.5, sienna: 18, matrix: 13.2 }],
  ['honda', { civic: 12.4, accord: 14.8, 'cr v': 14, crv: 14, 'hr v': 13.2, hrv: 13.2, fit: 10.6, pilot: 19.5, odyssey: 19.5, city: 10.6 }],
  ['hyundai', { sonata: 15.9, elantra: 14, accent: 11.4, tucson: 14.3, 'santa fe': 17.7, 'grand i10': 9.8, i10: 9.2, i20: 11.9, creta: 13.2, venue: 11.9, kona: 13.2, cantus: 11.9, palisade: 18.8 }],
  ['kia', { k5: 15.8, optima: 18.5, rio: 11.9, sportage: 14.3, sorento: 17.7, picanto: 9.2, forte: 14, cerato: 13.2, soul: 14.3, seltos: 13.2, sonet: 11.9, k3: 13.2, niro: 11.9, telluride: 18.8 }],
  ['nissan', { sentra: 12.4, versa: 10.8, altima: 16.2, frontier: 21.1, 'x trail': 15.9, xtrail: 15.9, rogue: 14.5, kicks: 10.8, note: 10.8, march: 10.8, qashqai: 14.5, pathfinder: 19.5, patrol: 37, tiida: 13.7 }],
  ['mazda', { 'mazda 2': 11.6, mazda2: 11.6, demio: 11.6, 'mazda 3': 13.2, mazda3: 13.2, 'mazda 6': 16.4, mazda6: 16.4, 'cx 3': 12.7, cx3: 12.7, 'cx 30': 13.5, cx30: 13.5, 'cx 5': 15.3, cx5: 15.3, 'cx 9': 19.5, cx9: 19.5, 'bt 50': 20, bt50: 20 }],
  ['mitsubishi', { l200: 19.8, montero: 23, outlander: 15.8, mirage: 9.2, lancer: 15.5, asx: 15.8 }],
  ['suzuki', { swift: 9.8, vitara: 12.4, 'grand vitara': 17.4, jimny: 10.6, baleno: 9.8, alto: 7.1 }],
  ['ford', { ranger: 21.1, 'f 150': 23, f150: 23, escape: 15, explorer: 19, focus: 12.4, fiesta: 12.4, fusion: 16.5, ecosport: 13.8, edge: 18 }],
  ['chevrolet', { spark: 9.2, cruze: 15, aveo: 11.9, tahoe: 26, trax: 14, captiva: 17.2, silverado: 24, malibu: 15.8, equinox: 15.6 }],
  ['jeep', { wrangler: 18.5, 'grand cherokee': 24.6, cherokee: 15.8, compass: 13.5, renegade: 12.7 }],
  ['isuzu', { 'd max': 20, dmax: 20 }],
  ['volkswagen', { jetta: 13.2, golf: 13.2, tiguan: 15.3, amarok: 21.1 }],
  ['subaru', { forester: 16.6, outback: 18.5, impreza: 13.2, xv: 16.6, crosstrek: 16.6 }],
];

const normalize = (text) => String(text || '')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const titleCase = (text) => text.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());

const INDEX = VEHICLES.flatMap(([brand, models]) => Object.entries(models).map(([model, gallons]) => ({ brand, model, gallons })))
  // Los nombres más largos primero: "grand cherokee" antes que "cherokee".
  .sort((a, b) => b.model.length - a.model.length);

export function findVehicle(query) {
  const text = ` ${normalize(query)} `;
  const match = INDEX.find(({ model }) => text.includes(` ${model} `));
  if (!match) return null;

  const year = text.match(/ (19[89]\d|20[0-3]\d) /)?.[1];
  const model = match.model.startsWith(match.brand) ? match.model : `${match.brand} ${match.model}`;
  return { label: [titleCase(model), year].filter(Boolean).join(' '), gallons: match.gallons };
}
