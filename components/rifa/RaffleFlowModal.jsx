"use client";

import { useEffect, useRef, useState } from 'react';
import { signInAnonymously } from 'firebase/auth';
import { collection, onSnapshot, runTransaction } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { CheckCircle, Copy, Loader2, X } from 'lucide-react';
import FirebaseVars from '@/lib/FirebaseConfig';
import { saveParticipant, saveRaffleLead, validateAndReserveTickets } from '@/lib/apis/rifaTransactions';
import { sendRaffleNotificationStatus, sendRafflePurchaseNotification } from '@/lib/apis/SorteoActions';
import { compressImageForUpload } from '@/lib/compressImageForUpload';
import { trackMetaPurchase } from '@/lib/metaPixel';
import {
  MAX_GALLONS, NO_CAR_GALLONS, PLANS, PREMIUM_PRICE, PREMIUM_PRICE_WEEK,
  REGISTRATIONS_COLLECTION, TICKETS_COLLECTION, drawsForPlan, formatMoney, poolsForPlan,
  getTodayInSantoDomingo, isPlanAvailable, prizeAmount,
} from '@/lib/raffle/config';
import { findVehicle } from '@/lib/raffle/vehicles';
import TicketPicker, { ticketNumber } from './TicketPicker';

const { auth, db, storage } = FirebaseVars;

const STEPS = ['¿Cuánto vale tu tanque lleno?', 'Elige tu paquete', 'Tus datos', 'Tus números', 'Transferencia'];

const BANKS = {
  popular: { name: 'Banco Popular', account: '0854243391' },
  banreservas: { name: 'Banreservas', account: '9607058204' },
};

const INITIAL_FORM = { name: '', phone: '', bank: 'popular', proof: null, reason: '', terms: false };

const inputClass = 'w-full rounded-xl border border-white/15 bg-[#071526] px-4 py-3.5 text-white outline-none placeholder:text-slate-500 focus:border-blue-400 focus:ring-4 focus:ring-blue-500/20';
const primaryClass = 'rounded-full bg-[#f5c451] px-6 py-4 font-black text-[#112b25] transition hover:bg-[#ffd777] focus:outline-none focus:ring-4 focus:ring-[#f5c451]/40 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryClass = 'rounded-full border border-white/15 px-6 py-4 font-black text-white/80 hover:bg-white/5';

// El padre monta este componente al abrir y lo oculta al cerrar, así no se pierde lo escrito.
export default function RaffleFlowModal({ isOpen, onClose, planId, onPlanChange, today }) {
  const dialogRef = useRef(null);
  const headingRef = useRef(null);
  const queryRef = useRef(null);
  const resultRef = useRef(null);
  const nameRef = useRef(null);
  const phoneRef = useRef(null);
  const [step, setStep] = useState(0);
  const [query, setQuery] = useState('');
  const [manualGallons, setManualGallons] = useState('');
  const [needsGallons, setNeedsGallons] = useState(false);
  const [vehicle, setVehicle] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [selection, setSelection] = useState({ planId: '', tickets: [] });
  const [sold, setSold] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef(0);
  const [receipt, setReceipt] = useState(null);

  const plan = PLANS.find((item) => item.id === planId);
  // Los números elegidos solo valen para el paquete con el que se eligieron.
  const tickets = selection.planId === planId ? selection.tickets : [];
  const currentStep = !vehicle ? 0 : !plan ? Math.min(step, 1) : step;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  // En los pasos para escribir, el foco va directo al primer campo; en los demás,
  // al título, para que el lector de pantalla lo anuncie.
  useEffect(() => {
    if (isOpen) (queryRef.current || nameRef.current || headingRef.current)?.focus();
  }, [isOpen, currentStep, receipt]);

  // Cuando llega un cálculo nuevo, el foco pasa al resultado.
  useEffect(() => {
    if (vehicle) resultRef.current?.focus();
  }, [vehicle]);

  useEffect(() => {
    if (!isOpen) return undefined;
    let unsubscribe = () => {};
    let cancelled = false;
    signInAnonymously(auth)
      .then(() => {
        if (cancelled) return;
        unsubscribe = onSnapshot(collection(db, TICKETS_COLLECTION), (snapshot) => {
          setSold(Object.fromEntries(snapshot.docs.map((item) => [item.id, item.data()])));
        }, (snapshotError) => console.error('Error leyendo boletos:', snapshotError));
      })
      .catch((authError) => console.error('Error de autenticación:', authError));
    return () => { cancelled = true; unsubscribe(); };
  }, [isOpen]);

  const update = (field, value) => setForm((previous) => ({ ...previous, [field]: value }));
  const goTo = (next) => { setError(''); setStep(next); };

  const close = () => {
    setError('');
    if (receipt) {
      setReceipt(null); setStep(0); setForm(INITIAL_FORM); setSelection({ planId: '', tickets: [] });
    }
    onClose();
  };

  const showResult = (result) => {
    setError('');
    setVehicle(result);
    setStep(0);
  };

  const calculate = async (event) => {
    event.preventDefault();
    if (searching) return;
    if (needsGallons) {
      const gallons = Number(manualGallons.replace(',', '.'));
      if (!(gallons >= 5 && gallons <= 60)) { setError('Escribe los galones de tu tanque, entre 5 y 60.'); return; }
      showResult({ label: query.trim(), gallons, hasCar: true });
      return;
    }
    setError('');
    setVehicle(null);
    setSearching(true);
    const request = ++searchRef.current;
    const found = await lookupVehicle(query);
    // Si la persona cambió el texto mientras buscábamos, se descarta la respuesta.
    if (request !== searchRef.current) return;
    setSearching(false);
    if (found) { showResult({ ...found, hasCar: true }); return; }
    setNeedsGallons(true);
    setError('No encontré ese modelo. Escribe cuántos galones le caben a tu tanque.');
  };

  const cancelSearch = () => { searchRef.current += 1; setSearching(false); };

  const submitPlan = (event) => {
    event.preventDefault();
    if (!plan || !isPlanAvailable(plan, today)) { setError('Elige un paquete disponible.'); return; }
    goTo(2);
  };

  const submitData = (event) => {
    event.preventDefault();
    // El foco vuelve al campo que falta.
    const fail = (message, field) => { setError(message); field.current?.focus(); };
    if (!form.name.trim()) { fail('Escribe tu nombre.', nameRef); return; }
    if (form.phone.replace(/\D/g, '').length < 10) { fail('Escribe tu teléfono con los 10 dígitos.', phoneRef); return; }
    // Se guarda el contacto sin frenar a la persona si falla.
    signInAnonymously(auth)
      .then(() => saveRaffleLead(form.name.trim(), form.phone))
      .catch((leadError) => console.error('Error guardando el contacto:', leadError));
    goTo(3);
  };

  const submitNumbers = () => {
    if (tickets.length !== plan.tickets) { setError(`Te faltan ${plan.tickets - tickets.length} números por elegir.`); return; }
    goTo(4);
  };

  const submitPayment = async (event) => {
    event.preventDefault();
    if (tickets.length !== plan.tickets) { setError('Vuelve a tus números y complétalos.'); return; }
    if (!form.proof) { setError('Sube el comprobante de tu transferencia.'); return; }
    if (!form.terms) { setError('Debes aceptar las condiciones.'); return; }
    if (!isPlanAvailable(plan, getTodayInSantoDomingo())) { setError('Este paquete ya cerró. Elige otro.'); return; }
    setError('');
    setLoading(true);
    try {
      const { user } = await signInAnonymously(auth);
      const submissionId = crypto.randomUUID();
      const file = await compressImageForUpload(form.proof);
      // Debe ir dentro de comprobantes/: es lo que permiten las reglas de Storage publicadas.
      const proofPath = `comprobantes/rifa-v3/${fileSlug(form.name)}-${submissionId.slice(-4)}`;
      const upload = await uploadBytes(ref(storage, proofPath), file, { contentType: file.type });
      const comprobanteUrl = await getDownloadURL(upload.ref);
      const name = form.name.trim();
      const phone = form.phone.replace(/\D/g, '');

      const pools = poolsForPlan(plan);

      await runTransaction(db, async (transaction) => {
        const copies = pools.filter((pool) => pool !== TICKETS_COLLECTION);
        await validateAndReserveTickets(transaction, tickets, TICKETS_COLLECTION, name, submissionId, copies);
        await saveParticipant(transaction, REGISTRATIONS_COLLECTION, {
          submission_id: `${submissionId}_general`,
          owner_name: name,
          phone1: phone,
          has_car: vehicle.hasCar,
          vehicle: vehicle.hasCar ? vehicle.label : null,
          tank_gallons: Math.min(vehicle.gallons, MAX_GALLONS),
          plan_id: plan.id,
          plan_name: plan.name,
          plan_amount: plan.amount,
          eligible_draws: drawsForPlan(plan),
          ticket_pools: pools,
          general_raffle_tickets: tickets.map(ticketNumber),
          bankSelection: form.bank,
          comprobanteUrl,
          comprobante_path: proofPath,
          support_reason: form.reason.trim(),
          terms_accepted: true,
          userId: user.uid,
          status: 'sold',
          created_at: new Date(),
        });
      });

      trackMetaPurchase({ submissionId, value: plan.amount });
      setReceipt({ name, numbers: tickets.map(ticketNumber) });
      notify({ name, phone, planName: plan.name, tickets, submissionId });
    } catch (submitError) {
      console.error('Error al registrar la compra:', submitError);
      setError(submitError.message?.includes('ya no está disponible')
        ? `${submitError.message} Vuelve a tus números y elige otro.`
        : 'No pudimos registrar tu compra. Revisa tu conexión e inténtalo otra vez.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="raffle-modal-title"
      onCancel={(event) => { event.preventDefault(); if (!loading) close(); }}
      className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-y-auto rounded-[2rem] border border-white/10 bg-[#0b1f3a] p-0 text-white shadow-2xl backdrop:bg-black/80"
    >
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            {!receipt && <p className="text-xs font-black uppercase tracking-[0.2em] text-blue-300">Paso {currentStep + 1} de {STEPS.length}</p>}
            <h2 id="raffle-modal-title" ref={headingRef} tabIndex={-1} className="mt-2 text-2xl font-black outline-none sm:text-3xl">
              {receipt ? 'Tu participación quedó registrada' : STEPS[currentStep]}
            </h2>
          </div>
          <button type="button" onClick={close} disabled={loading} aria-label="Cerrar" className="rounded-full p-2 text-white/60 hover:bg-white/10 hover:text-white"><X className="h-6 w-6" aria-hidden="true" /></button>
        </div>
        {!receipt && <div aria-hidden="true" className="mt-5 flex gap-1.5">{STEPS.map((title, index) => <div key={title} className={`h-1.5 flex-1 rounded-full ${index <= currentStep ? 'bg-[#f5c451]' : 'bg-white/10'}`} />)}</div>}

        <div className="mt-6 space-y-5">
          {error && <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-4 text-sm font-bold text-red-200">{error}</p>}

          {receipt ? (
            <div className="space-y-5 text-center">
              <CheckCircle className="mx-auto h-16 w-16 text-emerald-400" aria-hidden="true" />
              <p className="leading-7 text-blue-100/80">Gracias, {receipt.name}. Tus números: {receipt.numbers.join(', ')}. Te llega la confirmación por WhatsApp.</p>
              <button type="button" onClick={close} className={`${primaryClass} w-full`}>Cerrar</button>
            </div>
          ) : currentStep === 0 ? (
            <>
              <form onSubmit={calculate} className="space-y-4" noValidate>
                <label className="block">
                  <span className="mb-2 block text-sm font-black">Escribe la marca, el modelo y el año de tu carro</span>
                  <input ref={queryRef} autoFocus type="text" value={query} onChange={(event) => { cancelSearch(); setQuery(event.target.value); setVehicle(null); setNeedsGallons(false); setError(''); }} placeholder="Ej.: Toyota Corolla 2018" className={inputClass} />
                </label>
                {needsGallons && (
                  <label className="block">
                    <span className="mb-2 block text-sm font-black">Galones que le caben a tu tanque</span>
                    <input autoFocus type="text" inputMode="decimal" value={manualGallons} onChange={(event) => { setManualGallons(event.target.value); setVehicle(null); }} placeholder="Ej.: 13" className={inputClass} />
                  </label>
                )}
                <div className="flex flex-col gap-3 sm:flex-row">
                  <button type="submit" disabled={query.trim().length < 3} aria-disabled={searching} className={`${primaryClass} flex flex-1 items-center justify-center gap-2`}>{searching && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}{searching ? 'Buscando…' : 'Calcular'}</button>
                  <button type="button" onClick={() => { cancelSearch(); setNeedsGallons(false); showResult({ label: '', gallons: NO_CAR_GALLONS, hasCar: false }); }} className={secondaryClass}>No tengo carro</button>
                </div>
              </form>
              {/* Solo se anuncia este aviso corto; el resultado recibe el foco. */}
              <p role="status" className="text-sm font-bold text-blue-200">{searching ? 'Buscando tu carro en internet. Puede tardar unos segundos.' : ''}</p>
              <div>
                {vehicle && (
                  <div className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-5">
                    <p ref={resultRef} tabIndex={-1} className="text-lg font-bold outline-none">
                      {vehicle.hasCar
                        ? `Tu ${vehicle.label} se llena con ${vehicle.gallons} galones.${vehicle.gallons > MAX_GALLONS ? ` Se premian hasta ${MAX_GALLONS}.` : ''}`
                        : `Sin carro recibes el equivalente en efectivo de un tanque de ${NO_CAR_GALLONS} galones.`}
                    </p>
                    {vehicle.source && <a href={vehicle.source} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-bold text-blue-300 underline">Ver la fuente del dato</a>}
                    <p className="text-sm text-blue-100/70">Esto es lo que podrías ganar:</p>
                    <ul className="space-y-2">
                      {PLANS.map((item) => <li key={item.id} className="flex flex-wrap justify-between gap-2 border-b border-white/10 pb-2"><span>{item.name}: {item.tanks} {item.tanks === 1 ? 'tanque' : 'tanques'}</span><strong className="text-[#f5c451]">{formatMoney(prizeAmount(item.tanks, vehicle.gallons))}</strong></li>)}
                    </ul>
                    <button type="button" onClick={() => goTo(plan && isPlanAvailable(plan, today) ? 2 : 1)} className={`${primaryClass} w-full`}>{plan ? `Continuar con ${plan.name}` : 'Elegir mi paquete'}</button>
                  </div>
                )}
              </div>
              <p className="text-xs leading-5 text-blue-100/50">Calculado con el precio de la gasolina premium: RD${PREMIUM_PRICE.toFixed(2)} por galón, semana {PREMIUM_PRICE_WEEK}. La capacidad del tanque es aproximada. Máximo {MAX_GALLONS} galones por tanque. ¿No tienes carro? Recibes el equivalente en efectivo de un tanque de {NO_CAR_GALLONS} galones.</p>
            </>
          ) : currentStep === 1 ? (
            <form onSubmit={submitPlan} className="space-y-5" noValidate>
              <fieldset className="space-y-3">
                <legend className="sr-only">Paquete de millas</legend>
                {PLANS.map((item) => {
                  const available = isPlanAvailable(item, today);
                  return (
                    <label key={item.id} className={`flex items-start gap-4 rounded-2xl border-2 p-5 focus-within:ring-4 focus-within:ring-blue-400/40 ${available ? 'cursor-pointer' : 'cursor-not-allowed opacity-40'} ${planId === item.id ? 'border-[#f5c451] bg-[#f5c451]/10' : 'border-white/10 hover:border-blue-400'}`}>
                      <input type="radio" name="raffle-plan" value={item.id} checked={planId === item.id} disabled={!available} onChange={() => { setError(''); onPlanChange(item.id); }} className="mt-1 h-5 w-5 shrink-0 accent-[#f5c451]" />
                      <span className="flex-1">
                        <span className="flex flex-wrap justify-between gap-2 text-lg font-black"><span>{item.name}</span><span>{formatMoney(item.amount)}</span></span>
                        <span className="mt-1 block text-sm text-blue-100/70">{item.tickets} {item.tickets === 1 ? 'boleto' : 'boletos'}. Puedes ganar {formatMoney(prizeAmount(item.tanks, vehicle.gallons))}. {available ? `Sorteo: ${item.drawLabel}.` : 'Cerrado.'}</span>
                      </span>
                    </label>
                  );
                })}
              </fieldset>
              <div className="flex gap-3"><button type="button" onClick={() => goTo(0)} className={secondaryClass}>Atrás</button><button type="submit" className={`${primaryClass} flex-1`}>Continuar</button></div>
            </form>
          ) : currentStep === 2 ? (
            <form onSubmit={submitData} className="space-y-4" noValidate>
              <p className="text-sm font-bold text-[#f5c451]">{plan.name}: {formatMoney(plan.amount)}</p>
              <label className="block"><span className="mb-2 block text-sm font-black">Nombre completo</span><input ref={nameRef} autoFocus type="text" autoComplete="name" value={form.name} onChange={(event) => update('name', event.target.value)} className={inputClass} /></label>
              <label className="block"><span className="mb-2 block text-sm font-black">Teléfono con WhatsApp</span><input ref={phoneRef} type="tel" autoComplete="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} placeholder="809 555 1234" className={inputClass} /></label>
              <div className="flex gap-3"><button type="button" onClick={() => goTo(1)} className={secondaryClass}>Atrás</button><button type="submit" className={`${primaryClass} flex-1`}>Elegir mis números</button></div>
            </form>
          ) : currentStep === 3 ? (
            <>
              <TicketPicker sold={sold} selected={tickets} limit={plan.tickets} onChange={(next) => { setError(''); setSelection({ planId, tickets: next }); }} />
              <div className="flex gap-3"><button type="button" onClick={() => goTo(2)} className={secondaryClass}>Atrás</button><button type="button" onClick={submitNumbers} className={`${primaryClass} flex-1`}>Ir a pagar</button></div>
            </>
          ) : (
            <form onSubmit={submitPayment} className="space-y-5" noValidate>
              <p className="text-lg font-black">Transfiere {formatMoney(plan.amount)} desde la app de tu banco.</p>
              <fieldset>
                <legend className="mb-2 text-sm font-black">Banco</legend>
                <div className="flex gap-3">{Object.entries(BANKS).map(([id, bank]) => <button key={id} type="button" aria-pressed={form.bank === id} onClick={() => update('bank', id)} className={`flex-1 rounded-xl border px-3 py-3 text-sm font-black ${form.bank === id ? 'border-blue-400 bg-blue-600' : 'border-white/15'}`}>{bank.name}</button>)}</div>
              </fieldset>
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5 text-sm">
                <CopyRow key={form.bank} label="Cuenta de ahorro" value={BANKS[form.bank].account} />
                <CopyRow label="Cédula" value="402-3402480-6" />
                <div><p className="text-white/50">Titular</p><p className="font-black">Michael Eusebio</p></div>
              </div>
              <label className="block"><span className="mb-2 block text-sm font-black">Comprobante de la transferencia (imagen)</span><input type="file" accept="image/*" onChange={(event) => update('proof', event.target.files?.[0] || null)} className={`${inputClass} file:mr-3 file:rounded-full file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:font-bold file:text-white`} /></label>
              {form.proof && <p role="status" className="text-sm text-emerald-300">Archivo elegido: {form.proof.name}</p>}
              <label className="block"><span className="mb-2 block text-sm font-black">¿Por qué me apoyas? (opcional)</span><textarea rows={2} value={form.reason} onChange={(event) => update('reason', event.target.value)} className={inputClass} /></label>
              <label className="flex items-start gap-3 text-sm leading-6 text-blue-100/80"><input type="checkbox" checked={form.terms} onChange={(event) => update('terms', event.target.checked)} className="mt-1 h-5 w-5 shrink-0" />Acepto que mi aporte apoya la meta universitaria de Michael, que no es reembolsable y que si no reclamo el premio en 48 horas se elegirá otro ganador.</label>
              <div className="flex gap-3"><button type="button" onClick={() => goTo(3)} disabled={loading} className={secondaryClass}>Atrás</button><button type="submit" disabled={loading} className={`${primaryClass} flex flex-1 items-center justify-center gap-2`}>{loading && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}{loading ? 'Registrando…' : 'Confirmar'}</button></div>
            </form>
          )}
        </div>
      </div>
    </dialog>
  );
}

// Primero busca en internet; si la búsqueda falla, usa la tabla local.
async function lookupVehicle(query) {
  try {
    const response = await fetch('/api/rifa/tank', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(28000),
    });
    const data = await response.json();
    if (response.ok && data.found) {
      const source = /^https?:\/\//.test(data.source || '') ? data.source : null;
      return { label: data.label, gallons: data.gallons, source };
    }
  } catch (lookupError) {
    console.error('Error buscando el carro:', lookupError);
  }
  return findVehicle(query);
}

// Nombre sin acentos ni símbolos, para el archivo del comprobante.
function fileSlug(name) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'comprador';
}

function CopyRow({ label, value }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value.replace(/-/g, '')); setCopied(true); } catch (copyError) { console.error(copyError); }
  };
  return (
    <div className="flex items-center justify-between gap-3">
      <div><p className="text-white/50">{label}</p><p className="font-black tracking-wide">{value}</p></div>
      <button type="button" onClick={copy} aria-label={copied ? `${label} copiada` : `Copiar ${label}`} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-blue-300"><Copy className="h-4 w-4" aria-hidden="true" />{copied ? 'Copiado' : 'Copiar'}</button>
    </div>
  );
}

// Confirmación por WhatsApp en segundo plano; el registro ya quedó guardado.
async function notify({ name, phone, planName, tickets, submissionId }) {
  let wasNotified = false;
  try {
    const response = await fetch('/api/whatsapp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre: name, telefono: phone.length === 10 ? `1${phone}` : phone, plan: planName, ticketsGeneral: tickets, submissionId }),
    });
    wasNotified = Boolean((await response.json())?.success);
  } catch (notifyError) {
    console.error('Error enviando la confirmación por WhatsApp:', notifyError);
  }
  try {
    if (wasNotified) await sendRafflePurchaseNotification(name, planName);
    else await sendRaffleNotificationStatus(name, false);
  } catch (adminError) {
    console.error('Error notificando al administrador:', adminError);
  }
}
