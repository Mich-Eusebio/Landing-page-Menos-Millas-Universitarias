import { getTodayInSantoDomingo } from '@/lib/raffle/config';
import RifaClient from './RifaClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: '¿Cansado de pagar por gasolina? — Rifa de Michael Eusebio',
  description: 'Participa y gana hasta 5 tanques llenos, o su equivalente en efectivo, mientras me ayudas a llegar a la universidad.',
};

export default function Page() {
  return <RifaClient today={getTodayInSantoDomingo()} />;
}
