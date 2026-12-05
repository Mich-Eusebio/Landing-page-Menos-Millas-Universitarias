"use client";

import { useRef } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';

const buttonClass = 'rounded-full border border-white/15 bg-white/5 p-3 text-blue-300 transition hover:bg-blue-600 hover:text-white focus:outline-none focus:ring-4 focus:ring-blue-400/40';

// Carrusel sin avance automático, usable con teclado y lector de pantalla.
export default function Carousel({ label, children }) {
  const trackRef = useRef(null);
  const move = (direction) => {
    const track = trackRef.current;
    track?.scrollBy({ left: direction * track.clientWidth * 0.8, behavior: 'smooth' });
  };

  return (
    <div role="region" aria-roledescription="carrusel" aria-label={label} className="mt-12">
      <ul ref={trackRef} tabIndex={0} aria-label={label} className="no-scrollbar flex snap-x snap-mandatory gap-6 overflow-x-auto pb-4">
        {children}
      </ul>
      <div className="mt-4 flex justify-center gap-3">
        <button type="button" onClick={() => move(-1)} className={buttonClass} aria-label={`Anterior: ${label}`}><ArrowLeft className="h-5 w-5" aria-hidden="true" /></button>
        <button type="button" onClick={() => move(1)} className={buttonClass} aria-label={`Siguiente: ${label}`}><ArrowRight className="h-5 w-5" aria-hidden="true" /></button>
      </div>
    </div>
  );
}
