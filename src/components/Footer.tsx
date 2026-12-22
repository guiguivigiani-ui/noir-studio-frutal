import React from 'react';
import { ExternalLink, Lock, MapPin, Package } from 'lucide-react';
import { OFFICIAL_STORE_MAPS_URL } from '../data/seed';
import { useStore } from '../context/StoreContext';
import { QuickNavKey } from './Header';

interface FooterProps {
  onSelectNav: (nav: QuickNavKey) => void;
  onSelectCategory: (cat: string) => void;
  onOpenAdmin: () => void;
  onOpenAccount: () => void;
}

export function Footer({ onSelectNav, onSelectCategory, onOpenAdmin, onOpenAccount }: FooterProps) {
  const { settings } = useStore();

  const jump = (key: QuickNavKey) => {
    onSelectNav(key);
    onSelectCategory('Todas');
    const el = document.getElementById('vitrine');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <footer
      className="border-t"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        color: 'var(--fg)',
      }}
    >
      <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="font-display text-base font-bold tracking-[0.2em] uppercase">
              {settings.storeName}
            </p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
              {settings.storeTagline}
            </p>
            <p className="mt-4 flex items-start gap-2 text-xs" style={{ color: 'var(--muted)' }}>
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {settings.originAddress}
                {settings.originHours ? ` · ${settings.originHours}` : ''}
              </span>
            </p>
            <a
              href={OFFICIAL_STORE_MAPS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 text-xs underline hover:opacity-75"
              style={{ color: 'var(--fg)' }}
            >
              <span>Ver localização no Google Maps</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="md:col-span-3">
            <p
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--muted)' }}
            >
              Navegação
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => jump('vitrine')} className="hover:underline cursor-pointer">
                  Coleção completa
                </button>
              </li>
              <li>
                <button type="button" onClick={() => jump('novidades')} className="hover:underline cursor-pointer">
                  Lançamentos
                </button>
              </li>
              <li>
                <button type="button" onClick={() => jump('promocoes')} className="hover:underline cursor-pointer">
                  Promoções
                </button>
              </li>
              <li>
                <button type="button" onClick={() => jump('favoritos')} className="hover:underline cursor-pointer">
                  Favoritos
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="inline-flex items-center gap-1.5 hover:underline cursor-pointer"
                >
                  <Package className="h-3.5 w-3.5" />
                  <span>Meus pedidos</span>
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4">
            <p
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--muted)' }}
            >
              Entrega e atendimento
            </p>
            <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              Envio para todo o Brasil via Correios (PAC e SEDEX) com cotação calculada a partir do
              CEP de origem em Frutal — MG, além de retirada gratuita na loja física. Atendimento e
              confirmação de pagamento pelo WhatsApp
              {settings.whatsapp ? ` (+${settings.whatsapp})` : ''}.
            </p>
          </div>
        </div>

        <div
          className="mt-10 flex flex-col items-start justify-between gap-4 border-t pt-6 sm:flex-row sm:items-center"
          style={{ borderColor: 'var(--border)' }}
        >
          <p className="text-xs" style={{ color: 'var(--muted)' }}>
            © {new Date().getFullYear()} {settings.storeName}. Todos os direitos reservados.
          </p>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex h-9 items-center gap-2 border px-3.5 text-xs font-medium tracking-wider uppercase transition-all hover:border-[var(--border-strong)] hover:opacity-90 cursor-pointer focus-ring"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--fg)',
            }}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Área do lojista</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
