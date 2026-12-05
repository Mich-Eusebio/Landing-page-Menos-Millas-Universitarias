"use client";

import { useState } from 'react';
import { ArrowLeft, ArrowRight, Shuffle } from 'lucide-react';
import { TAKEN_STATUSES, ticketId, ticketNumber } from '@/lib/raffle/config';

const PAGE_SIZE = 100;
const navClass = 'rounded-full border border-white/10 bg-white/5 p-3 text-blue-300 disabled:opacity-30';

// Saca un elemento al azar de la lista.
const takeRandom = (list) => list.splice(Math.floor(Math.random() * list.length), 1)[0];

// Tablero generativo: muestra 100 números y, cuando un tablero se agota, pasa solo al siguiente.
export default function TicketPicker({ board, sold, selected, limit, onChange }) {
  const [requested, setRequested] = useState(0);
  const isTaken = (id) => Boolean(sold[id]?.is_disabled) || TAKEN_STATUSES.includes(sold[id]?.status);

  const pageNumbers = (index) => {
    const start = index * PAGE_SIZE + 1;
    const length = Math.min(PAGE_SIZE, board.total - start + 1);
    return Array.from({ length }, (_, offset) => start + offset);
  };
  // Tableros que todavía tienen al menos un número libre.
  const openPages = Array.from({ length: Math.ceil(board.total / PAGE_SIZE) }, (_, index) => index)
    .filter((index) => pageNumbers(index).some((number) => !isTaken(ticketId(board.id, number))));

  const page = openPages.find((index) => index >= requested) ?? openPages.at(-1) ?? 0;
  const previous = openPages.filter((index) => index < page).at(-1);
  const next = openPages.find((index) => index > page);
  const numbers = pageNumbers(page);
  const first = numbers[0];
  const last = numbers.at(-1);

  const toggle = (id) => {
    if (selected.includes(id)) onChange(selected.filter((item) => item !== id));
    else if (selected.length < limit) onChange([...selected, id]);
  };

  // Elige primero del tablero visible y, si no alcanza, de los siguientes.
  const pickRandom = () => {
    const chosen = [...selected];
    const order = [page, ...openPages.filter((index) => index !== page)];
    for (const index of order) {
      const free = pageNumbers(index).map((number) => ticketId(board.id, number))
        .filter((id) => !isTaken(id) && !chosen.includes(id));
      while (chosen.length < limit && free.length) {
        chosen.push(takeRandom(free));
      }
      if (chosen.length >= limit) break;
    }
    onChange(chosen);
  };

  return (
    <div className="space-y-4">
      <p role="status" className="text-sm font-bold text-blue-100/80">
        {selected.length} de {limit} números {board.label} elegidos
        {selected.length > 0 && `: ${selected.map(ticketNumber).join(', ')}`}
      </p>
      {openPages.length === 0 ? (
        <p role="alert" className="font-bold text-red-200">Los números {board.label} se agotaron.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={pickRandom} disabled={selected.length >= limit} className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-sm font-black text-white disabled:opacity-40">
              <Shuffle className="h-4 w-4" aria-hidden="true" /> Elegir al azar
            </button>
            {selected.length > 0 && <button type="button" onClick={() => onChange([])} className="rounded-full border border-white/15 px-5 py-3 text-sm font-black text-white/70">Borrar selección</button>}
          </div>
          <div role="group" aria-label={`Números ${board.label} del ${first} al ${last}`} className="grid grid-cols-5 gap-2 sm:grid-cols-10">
            {numbers.map((number) => {
              const id = ticketId(board.id, number);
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
            <button type="button" aria-label="Tablero anterior" disabled={previous === undefined} onClick={() => setRequested(previous)} className={navClass}><ArrowLeft className="h-5 w-5" aria-hidden="true" /></button>
            <span role="status" className="text-xs font-black uppercase tracking-widest text-white/60">Del {first} al {last}</span>
            <button type="button" aria-label="Tablero siguiente" disabled={next === undefined} onClick={() => setRequested(next)} className={navClass}><ArrowRight className="h-5 w-5" aria-hidden="true" /></button>
          </div>
        </>
      )}
    </div>
  );
}
