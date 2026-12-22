import React from 'react';
import { ArrowUpRight, Layers, ShieldCheck, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';

interface ExperienceSectionProps {
  onExplore: () => void;
  onOpenAccount: () => void;
}

export function ExperienceSection({ onExplore, onOpenAccount }: ExperienceSectionProps) {
  const { categories, products } = useStore();
  const activeCatCount = categories.filter((c) => c.active && !c.isSpecial).length;

  const pillars = [
    {
      index: '01',
      icon: Truck,
      title: 'Cotação oficial e retirada gratuita',
      body: 'Cálculo de frete PAC e SEDEX conectado ao CEP de origem em Frutal — MG, considerando peso e dimensões reais das peças, com opção de retirada presencial sem custo.',
    },
    {
      index: '02',
      icon: Layers,
      title: 'Estoque e pedidos em tempo real',
      body: `${activeCatCount} categorias organizadas e ${products.length} ${products.length === 1 ? 'peça ativa' : 'peças ativas'} com controle por tamanho e cor, além de acompanhamento de envio e código de rastreamento.`,
    },
    {
      index: '03',
      icon: ShieldCheck,
      title: 'Experiência segura ponta a ponta',
      body: 'Acesso do comprador com histórico de pedidos, proteção de dados, controle administrativo por função e registros imutáveis das operações da loja.',
    },
  ];

  return (
    <section
      className="relative overflow-hidden border-t"
      style={{
        backgroundColor: '#11100e',
        borderColor: 'rgba(255,255,255,0.08)',
        color: '#faf9f7',
      }}
    >
      {/* Subtle hairline architectural grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #faf9f7 1px, transparent 1px), linear-gradient(to bottom, #faf9f7 1px, transparent 1px)',
          backgroundSize: '88px 88px',
        }}
      />

      <div className="relative mx-auto max-w-[1440px] px-4 py-16 sm:px-8 sm:py-24 lg:px-12">
        <div className="flex flex-col justify-between gap-6 border-b border-white/12 pb-10 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.26em] text-white/55">
              Curadoria digital
            </p>
            <h2 className="mt-3 font-display text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">
              Elegância editorial com operação inteligente de ponta a ponta.
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onExplore}
              className="btn-sheen inline-flex h-11 items-center gap-2 bg-[#faf9f7] px-6 text-xs font-semibold uppercase tracking-[0.14em] text-[#11100e] transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer whitespace-nowrap"
            >
              <span>Ver coleção</span>
              <ArrowUpRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenAccount}
              className="inline-flex h-11 items-center gap-2 border border-white/25 px-6 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors hover:border-white/60 cursor-pointer whitespace-nowrap"
            >
              <span>Meus pedidos</span>
            </button>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-10">
          {pillars.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.index}
                className="group flex flex-col border-t border-white/12 pt-6 transition-colors hover:border-white/40"
              >
                <div className="flex items-center justify-between text-white/55">
                  <span className="font-mono text-xs tabular-nums">{item.index}.</span>
                  <Icon className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5" strokeWidth={1.6} />
                </div>
                <h3 className="mt-5 font-display text-lg font-semibold leading-snug text-white">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-white/68">
                  {item.body}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
