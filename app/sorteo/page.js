"use client";

import { useEffect, useRef, useState } from 'react';
import { Loader2, MessageSquare, Trophy } from 'lucide-react';
import { loadDraws, needsPassword, runDraw, updateWinner } from '@/lib/apis/SorteoTanques';
import { DRAWS, formatMoney } from '@/lib/raffle/config';

const STATUS_LABELS = {
  Pendiente: 'Pendiente de confirmación',
  Dinero: 'Aceptó el efectivo',
  Fondo: 'Lo dejó en el fondo universitario',
  Anulado: 'No reclamó: repetir el sorteo',
};
const SPIN_MS = 2500;

const primaryClass = 'rounded-full bg-[#f5c451] px-6 py-3 font-black text-[#112b25] focus:outline-none focus:ring-4 focus:ring-[#f5c451]/40 disabled:cursor-not-allowed disabled:opacity-40';
const secondaryClass = 'rounded-full border border-white/20 px-6 py-3 font-black text-white/80 hover:bg-white/10';
const cardClass = 'rounded-3xl border border-white/10 bg-white/5 p-6';
const inputClass = 'w-full rounded-xl border border-white/15 bg-slate-900 px-4 py-3 text-white outline-none focus:border-blue-400';

const dateTime = (value) => new Date(value).toLocaleString('es-DO', { timeZone: 'America/Santo_Domingo', dateStyle: 'long', timeStyle: 'short' });

function whatsAppLink(winner) {
  const digits = winner.phone.replace(/\D/g, '');
  const phone = digits.length === 10 ? `1${digits}` : digits;
  const message = `¡Hola ${winner.userName}! Tu ticket ${winner.ticketNumber} ganó la ${winner.premio}: ${formatMoney(winner.prize_amount)}. ¡Felicidades! Tienes 48 horas para reclamarlo.`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export default function SorteoPage() {
  const [secret, setSecret] = useState('');
  const [passwordRequired, setPasswordRequired] = useState(null);
  const [data, setData] = useState(null);
  const [pending, setPending] = useState(null);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const titleRef = useRef(null);
  const confirmRef = useRef(null);
  const resultRef = useRef(null);
  const loggedIn = Boolean(data);

  // En local con CLOUD_ENVIROMENT=0 no hay clave: se entra directo.
  useEffect(() => {
    let active = true;
    needsPassword().then(async (required) => {
      if (active) setPasswordRequired(required);
      if (!required && active) {
        const response = await loadDraws('');
        if (active && response.ok) setData({ ...response.state, today: response.today });
        else if (active) setError(response.error);
      }
    });
    return () => { active = false; };
  }, []);
  useEffect(() => { if (loggedIn) titleRef.current?.focus(); }, [loggedIn]);
  useEffect(() => { if (pending) confirmRef.current?.focus(); }, [pending]);
  useEffect(() => { if (result) resultRef.current?.focus(); }, [result]);

  const call = async (action) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await action();
      if (!response.ok) { setError(response.error); return null; }
      setData({ ...response.state, today: response.today });
      return response;
    } catch (requestError) {
      console.error(requestError);
      setError('No pude conectar con el servidor.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const enter = (event) => {
    event.preventDefault();
    call(() => loadDraws(secret));
  };

  const confirmDraw = async () => {
    const drawId = pending.id;
    setPending(null);
    setResult(null);
    setSpinning(true);
    const [response] = await Promise.all([
      call(() => runDraw(secret, drawId)),
      new Promise((resolve) => setTimeout(resolve, SPIN_MS)),
    ]);
    setSpinning(false);
    if (response) setResult(response.winner);
  };

  const changeStatus = async (winner, status) => {
    const response = await call(() => updateWinner(secret, winner.id, status));
    if (!response) return;
    setResult(null);
    setNotice(`${winner.userName}: ${STATUS_LABELS[status]}.`);
  };

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-10 text-white">
      <div className="mx-auto max-w-3xl space-y-8">
        <h1 ref={titleRef} tabIndex={-1} className="text-4xl font-black outline-none">¿Quién se lleva el tanque lleno?</h1>
        {error && <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-4 font-bold text-red-200">{error}</p>}
        <p role="status" className="font-bold text-emerald-300">{notice}</p>

        {!data && passwordRequired === null ? (
          <p role="status" className="font-bold">Cargando…</p>
        ) : !data && !passwordRequired ? (
          error ? null : <p role="status" className="font-bold">Cargando los sorteos…</p>
        ) : !data ? (
          <form onSubmit={enter} className={`${cardClass} space-y-4`}>
            <label className="block"><span className="mb-2 block font-black">Clave del sorteo</span><input type="password" autoFocus autoComplete="current-password" value={secret} onChange={(event) => setSecret(event.target.value)} className={inputClass} /></label>
            <button type="submit" disabled={!secret} aria-disabled={busy} className={primaryClass}>{busy ? 'Entrando…' : 'Entrar'}</button>
          </form>
        ) : (
          <>
            {spinning && (
              <div className={`${cardClass} flex flex-col items-center gap-4 text-center`}>
                <Loader2 className="h-20 w-20 animate-spin text-blue-400" aria-hidden="true" />
                <p role="status" className="text-2xl font-black">Sorteando…</p>
              </div>
            )}

            {pending && (
              <section aria-labelledby="confirm-title" className={`${cardClass} space-y-4 border-[#f5c451]`}>
                <h2 id="confirm-title" ref={confirmRef} tabIndex={-1} className="text-2xl font-black outline-none">¿Sortear ahora la {pending.name}?</h2>
                {data.today < pending.date && <p className="font-bold text-[#f5c451]">Atención: la fecha de este sorteo es el {pending.label} y todavía no ha llegado.</p>}
                <p>{pending.board === 'general' ? 'El ticket ganador quedará deshabilitado y esa persona no podrá ganar otro premio general.' : 'Participan solo los tickets premium. Ganar un premio general no excluye a nadie.'}</p>
                <div className="flex flex-wrap gap-3"><button type="button" onClick={confirmDraw} className={primaryClass}>Confirmar sorteo</button><button type="button" onClick={() => setPending(null)} className={secondaryClass}>Cancelar</button></div>
              </section>
            )}

            {result && (
              <section aria-labelledby="result-title" className={`${cardClass} space-y-3 text-center`}>
                <Trophy className="mx-auto h-14 w-14 text-[#f5c451]" aria-hidden="true" />
                <h2 id="result-title" ref={resultRef} tabIndex={-1} className="text-3xl font-black outline-none">Ganó {result.userName} con el ticket {result.board} {result.ticketNumber}</h2>
                <p className="text-xl">{result.premio}: {formatMoney(result.prize_amount)}</p>
              </section>
            )}

            <div className="space-y-4">
              {DRAWS.map((draw) => {
                const state = data.draws.find((item) => item.id === draw.id);
                return (
                  <section key={draw.id} aria-labelledby={draw.id} className={`${cardClass} space-y-3`}>
                    <h2 id={draw.id} className="text-2xl font-black">{draw.name}</h2>
                    <p className="text-white/70">Fecha: {draw.label}. Tickets que participan: {state.eligible}. {state.winnerId ? 'Ya tiene ganador.' : 'Sin ganador todavía.'}</p>
                    <button type="button" onClick={() => { setError(''); setPending(draw); }} disabled={busy || spinning || Boolean(state.winnerId) || state.eligible === 0} className={primaryClass}>Sortear {draw.name.toLowerCase()}</button>
                  </section>
                );
              })}
            </div>

            <section aria-labelledby="winners-title" className="space-y-4">
              <h2 id="winners-title" className="text-2xl font-black">Ganadores</h2>
              {data.winners.length === 0 && <p className="text-white/60">Todavía no hay ganadores.</p>}
              {data.winners.map((winner) => (
                <article key={winner.id} className={`${cardClass} space-y-3`}>
                  <h3 className="text-xl font-black">{winner.userName}, ticket {winner.board} {winner.ticketNumber}</h3>
                  <p className="text-white/70">{winner.premio}: {formatMoney(winner.prize_amount)}. Paquete: {winner.PlanMilla}. {winner.status === 'Pendiente' && `Puede reclamar hasta el ${dateTime(winner.expiration_date)}`}</p>
                  <label className="block"><span className="mb-2 block text-sm font-black">Estado del premio de {winner.userName}</span>
                    <select value={winner.status} disabled={busy} onChange={(event) => changeStatus(winner, event.target.value)} className={inputClass}>
                      {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  {winner.phone && <a href={whatsAppLink(winner)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-bold text-emerald-300 underline"><MessageSquare className="h-4 w-4" aria-hidden="true" />Escribir a {winner.userName} por WhatsApp</a>}
                </article>
              ))}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
