import React, { useRef, useState } from 'react';
import { ArrowDownRight, MapPin, ShieldCheck, Truck } from 'lucide-react';
import { HERO_LOGO } from '../data/seed';
import { useStore } from '../context/StoreContext';

interface HeroProps {
  onExplore: () => void;
  onExploreNew: () => void;
}

export function Hero({ onExplore, onExploreNew }: HeroProps) {
  const { settings, products } = useStore();
  const [logoError, setLogoError] = useState(false);
  const [pointer, setPointer] = useState({ x: 50, y: 45, active: false });
  const containerRef = useRef<HTMLDivElement | null>(null);

  const primaryCoupon = settings.coupons[0];

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setPointer({ x, y, active: true });
  };

  const handleMouseLeave = () => {
    setPointer((p) => ({ ...p, active: false }));
  };

  // Subtle magnetic parallax offsets
  const shiftX = pointer.active ? (pointer.x - 50) * 0.16 : 0;
  const shiftY = pointer.active ? (pointer.y - 50) * 0.14 : 0;
  const ringShiftX = pointer.active ? (50 - pointer.x) * 0.12 : 0;
  const ringShiftY = pointer.active ? (50 - pointer.y) * 0.12 : 0;

  return (
    <section id="topo" className="w-full border-b" style={{ borderColor: 'var(--border)' }}>
      {/* Sophisticated silver-to-off-white atelier backdrop with pure black Sol e Lua logo */}
      <div
        ref={containerRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="relative flex min-h-[470px] w-full flex-col items-center justify-center overflow-hidden px-4 py-16 sm:min-h-[580px] sm:px-8 sm:py-22 lg:px-12"
        style={{
          background:
            'linear-gradient(180deg, #b5b5ba 0%, #d2d2d7 32%, #ececef 68%, #faf9f7 100%)',
        }}
      >
        {/* Interactive cursor-tracking studio spotlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{
            opacity: pointer.active ? 0.92 : 0.36,
            background: `radial-gradient(620px circle at ${pointer.x}% ${pointer.y}%, rgba(255,255,255,0.72), transparent 60%)`,
          }}
        />

        {/* Architectural hairline grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.065]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #0a0a0a 1px, transparent 1px), linear-gradient(to bottom, #0a0a0a 1px, transparent 1px)',
            backgroundSize: '72px 72px',
          }}
        />

        {/* Subtle geometric orbital frame behind logo (refined, quiet tech aesthetic) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 transition-transform duration-500 ease-out"
          style={{
            transform: `translate(calc(-50% + ${ringShiftX}px), calc(-50% + ${ringShiftY}px))`,
          }}
        >
          <div className="animate-orbit-slow h-[340px] w-[340px] rounded-full border border-dashed border-[#11100e]/12 sm:h-[520px] sm:w-[520px] lg:h-[640px] lg:w-[640px]" />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-[260px] w-[260px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#11100e]/8 sm:h-[400px] sm:w-[400px] lg:h-[490px] lg:w-[490px]"
        />

        <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center text-center">
          <p className="mb-5 font-mono text-[11px] font-medium tracking-[0.28em] uppercase text-[#27272a]">
            Curadoria Feminina · Frutal, MG
          </p>

          <div
            className="transition-transform duration-300 ease-out"
            style={{
              transform: `translate3d(${shiftX}px, ${shiftY}px, 0)`,
            }}
          >
            {!logoError ? (
              <div className="w-full max-w-[320px] sm:max-w-[520px] lg:max-w-[650px]">
                <img
                  src={HERO_LOGO}
                  alt={settings.storeName}
                  referrerPolicy="no-referrer"
                  fetchPriority="high"
                  onError={() => setLogoError(true)}
                  className="mx-auto h-auto w-full select-none object-contain drop-shadow-[0_18px_32px_rgba(0,0,0,0.08)]"
                />
              </div>
            ) : (
              <h1 className="font-display text-5xl font-semibold tracking-tight text-[#0a0a0a] sm:text-7xl">
                {settings.storeName}
              </h1>
            )}
          </div>

          <p className="mt-6 max-w-xl text-sm leading-relaxed text-[#27272a] sm:text-base">
            {settings.storeTagline}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onExplore}
              className="btn-sheen inline-flex h-11 items-center gap-2 bg-[#11100e] px-7 text-xs font-semibold tracking-[0.14em] uppercase text-[#faf9f7] transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer focus-ring whitespace-nowrap"
            >
              <span>Explorar coleção</span>
              <ArrowDownRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={onExploreNew}
              className="inline-flex h-11 items-center gap-2 border border-[#11100e]/25 bg-white/55 px-6 text-xs font-semibold tracking-[0.14em] uppercase text-[#11100e] backdrop-blur-sm transition-all duration-200 hover:border-[#11100e]/60 hover:bg-white/80 cursor-pointer focus-ring whitespace-nowrap"
            >
              <span>Ver lançamentos</span>
            </button>
          </div>
        </div>
      </div>

      {/* Quiet full-width horizontal specifications strip */}
      <div
        className="mx-auto grid max-w-[1440px] grid-cols-2 border-t sm:grid-cols-4"
        style={{
          borderColor: 'var(--border)',
          backgroundColor: 'var(--surface)',
        }}
      >
        <div
          className="border-b border-r px-4 py-4 sm:border-b-0 sm:px-8 lg:px-12"
          style={{ borderColor: 'var(--border)' }}
        >
          <p className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            Catálogo ativo
          </p>
          <p
            className="mt-1 font-mono text-sm font-medium tabular-nums"
            style={{ color: 'var(--fg)' }}
          >
            {products.length} {products.length === 1 ? 'peça' : 'peças'}
          </p>
        </div>

        <div
          className="border-b px-4 py-4 sm:border-b-0 sm:border-r sm:px-8 lg:px-12"
          style={{ borderColor: 'var(--border)' }}
        >
          <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            <Truck className="h-3 w-3" />
            <span>Envio</span>
          </p>
          <p className="mt-1 text-sm font-medium" style={{ color: 'var(--fg)' }}>
            Correios (PAC / SEDEX)
          </p>
        </div>

        <div className="border-r px-4 py-4 sm:px-8 lg:px-12" style={{ borderColor: 'var(--border)' }}>
          <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            <MapPin className="h-3 w-3" />
            <span>Retirada grátis</span>
          </p>
          <p className="mt-1 text-sm font-medium" style={{ color: 'var(--fg)' }}>
            Centro, Frutal — MG
          </p>
        </div>

        <div className="px-4 py-4 sm:px-8 lg:px-12">
          <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            <ShieldCheck className="h-3 w-3" />
            <span>{primaryCoupon ? 'Cupom ativo' : 'Compra segura'}</span>
          </p>
          <p
            className="mt-1 font-mono text-sm font-medium tabular-nums"
            style={{ color: 'var(--fg)' }}
          >
            {primaryCoupon ? `${primaryCoupon.code} (-${primaryCoupon.percent}%)` : 'Dados protegidos'}
          </p>
        </div>
      </div>
    </section>
  );
}
