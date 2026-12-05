"use client";

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Fuel, GraduationCap, Quote, Ticket, Wallet } from 'lucide-react';
import RaffleFlowModal from '@/components/rifa/RaffleFlowModal';
import Carousel from '@/components/rifa/Carousel';
import supporters from '@/lib/data/supporters.json';
import { MAX_GALLONS, NO_CAR_GALLONS, PLANS, formatMoney, isPlanAvailable } from '@/lib/raffle/config';

const REASONS = [
  { icon: Wallet, title: 'Tú decides en qué gastarlo', text: 'Te transferimos el premio: gasolina o lo que quieras.' },
  { icon: Ticket, title: 'Varias oportunidades', text: 'Los paquetes mayores también participan en los sorteos anteriores.' },
  { icon: GraduationCap, title: 'Me acercas a la universidad', text: 'Tu aporte va a mi fondo universitario.' },
];

const HOW_TO = [
  'Elige tu paquete de millas.',
  'Escribe el modelo de tu carro y calcula cuánto vale tu tanque.',
  'Llena tus datos: nombre y teléfono, y elige tus números.',
  'Transfiere desde la app de tu banco. Sin tarjetas y sin apps raras.',
  'Recibe tu confirmación por WhatsApp.',
];

// Agrega aquí los videos de los ganadores anteriores (ID de YouTube).
const WINNER_VIDEOS = [
  { id: '9FbeSryl6U4', title: 'Sorteo en vivo del iPhone 17' },
];

const FAQ = [
  ['¿Cómo se calcula mi premio?', `Capacidad del tanque de tu carro, con un máximo de ${MAX_GALLONS} galones, multiplicada por el precio de la gasolina premium de la semana del sorteo, según el Ministerio de Industria y Comercio.`],
  ['¿Y si no tengo carro?', `Recibes el equivalente en efectivo de un tanque de ${NO_CAR_GALLONS} galones por cada tanque que ganes.`],
  ['¿Tengo que gastarlo en gasolina?', 'No. Te transferimos el dinero y tú decides.'],
  ['¿En qué sorteos participo?', 'En el de tu paquete y en todos los de menor nivel. Si uno de tus boletos gana, ese boleto sale y los demás siguen compitiendo. Por ejemplo, con la Milla de Impacto tus 5 boletos entran el 20 de diciembre; si uno gana, los otros 4 siguen para el 31 de diciembre y el 15 de enero.'],
  ['¿Puedo comprar más de un paquete?', 'Sí. Todos tus boletos quedan registrados con tu nombre y tu teléfono.'],
  ['¿A dónde va el dinero?', <>A mi fondo universitario. <Link href="/#transparencia" className="font-bold text-blue-300 underline">Mira mi página de transparencia.</Link></>],
];

const ctaClass = 'inline-flex items-center justify-center gap-2 rounded-full bg-[#f5c451] px-7 py-4 font-black text-[#112b25] shadow-[0_14px_40px_rgba(245,196,81,.22)] transition hover:bg-[#ffd777] focus:outline-none focus:ring-4 focus:ring-[#f5c451]/40 disabled:cursor-not-allowed disabled:opacity-40';

function Heading({ children }) {
  return <h2 className="mx-auto max-w-3xl text-balance text-center text-3xl font-black tracking-[-0.04em] sm:text-5xl">{children}</h2>;
}

export default function RifaClient({ today }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [planId, setPlanId] = useState('');
  const openModal = (id = '') => { if (id) setPlanId(id); setModalOpen(true); };

  const calculatorButton = (
    <button type="button" onClick={() => openModal()} aria-haspopup="dialog" className={ctaClass}>Calcula cuánto puedes ganar <ArrowRight className="h-5 w-5" aria-hidden="true" /></button>
  );

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#0a192f] text-white">
      <header className="px-5 py-16 sm:px-8 sm:py-28">
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.2fr_.8fr]">
          <div>
            <h1 className="text-balance text-4xl font-black leading-[1.05] tracking-[-0.05em] sm:text-6xl">¿Cansado de pagar por <span className="text-[#f5c451]">gasolina?</span></h1>
            <p className="mt-7 text-lg leading-8 text-white/75 sm:text-xl">Soy ciego, dominicano y programador. Estoy haciendo una rifa para llegar a la universidad, y tú puedes ganarte hasta 5 tanques llenos para llegar a tu próximo destino. Si prefieres, te lo llevas en efectivo.</p>
            <div className="mt-9 flex flex-col items-start gap-4">
              {calculatorButton}
              <a href="#paquetes" className="font-bold text-blue-300 underline underline-offset-4">Ver paquetes</a>
            </div>
          </div>
          <img src="/EXCELENTE%20FOTO%20M%C3%8DA.png" alt="Michael Eusebio" className="mx-auto aspect-[4/5] w-full max-w-sm rounded-[2rem] object-cover object-top shadow-2xl" />
        </div>
      </header>

      <section className="bg-[#050b16] px-5 py-20 sm:px-8">
        <Heading>Por qué participar</Heading>
        <ul className="mx-auto mt-12 grid max-w-6xl gap-6 md:grid-cols-3">
          {REASONS.map(({ icon: Icon, title, text }) => <li key={title} className="rounded-3xl border border-white/10 bg-white/5 p-7"><Icon className="h-8 w-8 text-[#f5c451]" aria-hidden="true" /><h3 className="mt-4 text-xl font-black">{title}</h3><p className="mt-2 leading-7 text-blue-100/70">{text}</p></li>)}
        </ul>
      </section>

      <section id="paquetes" className="px-5 py-20 sm:px-8">
        <Heading>Mientras más millas compras, más tanques ganas</Heading>
        <ul className="mx-auto mt-12 grid max-w-7xl gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {PLANS.map((plan, index) => {
            const available = isPlanAvailable(plan, today);
            return (
              <li key={plan.id} className={`flex flex-col rounded-3xl border-2 p-7 ${index === 0 ? 'border-[#f5c451] bg-[#f5c451]/10' : 'border-white/10 bg-white/5'}`}>
                <h3 className="text-xl font-black">{plan.name}</h3>
                <p className="mt-4 text-4xl font-black tracking-tight">{formatMoney(plan.amount)}</p>
                <p className="mt-1 text-sm font-bold text-blue-100/70">{plan.tickets} {plan.tickets === 1 ? 'boleto' : 'boletos'}</p>
                <p className="mt-6 flex items-center gap-2 text-lg font-black text-[#f5c451]"><Fuel className="h-5 w-5 shrink-0" aria-hidden="true" />{plan.tanks === 1 ? '1 tanque lleno' : `Hasta ${plan.tanks} tanques llenos`}</p>
                <p className="mb-6 mt-3 text-sm text-blue-100/70">Sorteo: {plan.drawLabel}. {available ? 'Disponible hasta ese día.' : 'Ya cerró.'}</p>
                <button type="button" disabled={!available} onClick={() => openModal(plan.id)} aria-haspopup="dialog" aria-label={available ? `Elegir ${plan.name}` : `${plan.name}, cerrado`} className={`${ctaClass} mt-auto w-full`}>{available ? 'Elegir' : 'Cerrado'}</button>
              </li>
            );
          })}
        </ul>
        <p className="mx-auto mt-8 max-w-2xl text-center text-blue-100/70">Cada paquete participa en su sorteo y en todos los de menor nivel.</p>
      </section>

      <section className="bg-[#050b16] px-5 py-20 sm:px-8">
        <Heading>Cómo participar</Heading>
        <ol className="mx-auto mt-12 max-w-2xl space-y-4">
          {HOW_TO.map((text, index) => <li key={text} className="flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-5"><span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-blue-600 font-black">{index + 1}</span><p className="leading-7">{text}</p></li>)}
        </ol>
      </section>

      <section className="px-5 py-20 sm:px-8">
        <Heading>Todo claro, todo en vivo</Heading>
        <div className="mx-auto mt-8 max-w-2xl space-y-3 text-center text-lg text-blue-100/75">
          <p>Los sorteos se transmiten en vivo por YouTube. Te llegará un enlace unos días antes para que te unas.</p>
          <p>Ya hice dos rifas, y 429 personas han confiado en mí.</p>
        </div>
        <div className="mx-auto max-w-4xl">
          <Carousel label="Videos de sorteos anteriores">
            {WINNER_VIDEOS.map((video) => <li key={video.id} className={`shrink-0 snap-center ${WINNER_VIDEOS.length === 1 ? 'w-full' : 'w-[85%]'}`}><iframe className="aspect-video w-full rounded-3xl border border-white/10" src={`https://www.youtube-nocookie.com/embed/${video.id}`} title={video.title} loading="lazy" allow="encrypted-media; picture-in-picture" allowFullScreen /></li>)}
          </Carousel>
        </div>
      </section>

      <section className="bg-[#050b16] px-5 py-20 sm:px-8">
        <Heading>Ellos ya me apoyaron</Heading>
        <div className="mx-auto max-w-6xl">
          <Carousel label="Testimonios">
            {supporters.map((supporter, index) => <li key={`${supporter.owner_name}-${index}`} className="w-[85%] shrink-0 snap-center rounded-3xl border border-white/10 bg-white/5 p-7 sm:w-[24rem]"><Quote className="h-6 w-6 text-blue-400" aria-hidden="true" /><blockquote className="mt-4 italic leading-7 text-blue-100/80">“{supporter.support_reason}”</blockquote><p className="mt-4 font-black">{supporter.owner_name}</p></li>)}
          </Carousel>
        </div>
      </section>

      <section className="px-5 py-20 sm:px-8">
        <Heading>Preguntas frecuentes</Heading>
        <div className="mx-auto mt-12 max-w-3xl space-y-4">
          {FAQ.map(([question, answer]) => <details key={question} className="rounded-2xl border border-white/10 bg-white/5 p-6"><summary className="cursor-pointer text-lg font-black">{question}</summary><p className="mt-3 leading-7 text-blue-100/70">{answer}</p></details>)}
        </div>
        <div className="mt-12 text-center">{calculatorButton}</div>
      </section>

      <footer className="border-t border-white/10 bg-[#050b16] px-5 py-10 text-center text-xs text-white/40">© 2026 Michael Eusebio · Menos Millas Universitarias</footer>

      <RaffleFlowModal isOpen={modalOpen} planId={planId} onPlanChange={setPlanId} today={today} onClose={() => setModalOpen(false)} />
    </main>
  );
}
