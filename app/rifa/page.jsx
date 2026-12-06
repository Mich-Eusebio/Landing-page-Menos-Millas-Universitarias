import { isSalesOpen } from '@/lib/raffle/config';
import RifaClient from './RifaClient';

export const dynamic = 'force-dynamic';

const TITLE = '¿Cansado de pagar por gasolina? — Rifa de Michael Eusebio';
const DESCRIPTION = 'Participa y gana hasta 5 tanques llenos, o su equivalente en efectivo, mientras me ayudas a llegar a la universidad.';
const IMAGE = { url: '/rifa-og.jpg', width: 1200, height: 630, alt: 'Michael Eusebio sonriendo, con su bastón blanco' };

export const metadata = {
  metadataBase: new URL('https://www.millasmichael.do'),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, url: '/rifa', siteName: 'Menos Millas Universitarias', locale: 'es_DO', type: 'website', images: [IMAGE] },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION, images: [IMAGE.url] },
};

export default function Page() {
  return <RifaClient salesOpen={isSalesOpen()} />;
}
