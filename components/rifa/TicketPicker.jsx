"use client";

import { useState } from 'react';
import { ArrowLeft, ArrowRight, Shuffle } from 'lucide-react';
import { TAKEN_STATUSES, TOTAL_TICKETS } from '@/lib/raffle/config';

const PAGE_SIZE = 100;
const TOTAL_PAGES = Math.ceil(TOTAL_TICKETS / PAGE_SIZE);
const navClass = 'rounded-full border border-white/10 bg-white/5 p-3 text-blue-300 disabled:opacity-30';

const ticketId = (number) => `general-${String(number).padStart(4, '0')}`;
export const ticketNumber = (id) => Number(id.split('-')[1]);

export default function TicketPicker({ sold, selected, limit, onChange }) {
  const [page, setPage] = useState(0);
  const first = page * PAGE_SIZE + 1;
  const last = Math.min(first + PAGE_SIZE - 1, TOTAL_TICKETS);
  const numbers = Array.from({ length: last - first + 1 }, (_, index) => first + index);
  const isTaken = (id) => Boolean(sold[id]?.is_disabled) || TAKEN_STATUSES.includes(sold[id]?.status);

  const toggle = (id) => {
    if (selected.includes(id)) onChange(selected.filter((item) => item !== id));
    else if (selected.length < limit) onChange([...selected, id]);
  };

  const pickRandom = () => {
    const free = [];
    for (let number = 1; number <= TOTAL_TICKETS; number += 1) {
      const id = ticketId(number);
      if (!isTaken(id) && !selected.includes(id)) free.push(id);
    }
    const next = [...selected];
    while (next.length < limit && free.length) {
      next.push(free.splice(Math.floor(Math.random() * free.length), 1)[0]);
    }
    onChange(next);
  };

  return (
    <div className="space-y-4">
      <p role="status" className="text-sm font-bold text-blue-100/80">
        {selected.length} de {limit} números elegidos
        {selected.length > 0 && `: ${selected.map(ticketNumber).join(', ')}`}
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={pickRandom} disabled={selected.length >= limit} className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-sm font-black text-white disabled:opacity-40">
          <Shuffle className="h-4 w-4" aria-hidden="true" /> Elegir al azar
        </button>
        {selected.length > 0 && <button type="button" onClick={() => onChange([])} className="rounded-full border border-white/15 px-5 py-3 text-sm font-black text-white/70">Borrar selección</button>}
      </div>
      <div role="group" aria-label={`Números del ${first} al ${last}`} className="grid grid-cols-5 gap-2 sm:grid-cols-10">
        {numbers.map((number) => {
          const id = ticketId(number);
          const taken = isTaken(id);
          const chosen = selected.includes(id);
          const color = taken ? 'cursor-not-allowed bg-red-900/60 text-white/40' : chosen ? 'bg-blue-600 text-white ring-4 ring-blue-300/50' : 'bg-[#f5c451] text-[#112b25]';
          return (
            <button key={id} type="button" disabled={taken} aria-pressed={chosen} aria-label={`Número ${number}${taken ? ', ocupado' : ''}`} onClick={() => toggle(id)} className={`aspect-square rounded-lg text-xs font-black ${color}`}>
              {number}
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-center gap-5">
        <button type="button" aria-label="Página anterior" disabled={page === 0} onClick={() => setPage(page - 1)} className={navClass}><ArrowLeft className="h-5 w-5" aria-hidden="true" /></button>
        <span role="status" className="text-xs font-black uppercase tracking-widest text-white/60">Del {first} al {last}</span>
        <button type="button" aria-label="Página siguiente" disabled={page === TOTAL_PAGES - 1} onClick={() => setPage(page + 1)} className={navClass}><ArrowRight className="h-5 w-5" aria-hidden="true" /></button>
      </div>
    </div>
  );
}
