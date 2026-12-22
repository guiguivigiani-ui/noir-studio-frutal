import React, { useEffect, useState } from 'react';
import { ImageOff, Loader2, Minus, Plus, Trash2, Truck, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { lookupCep, quoteCorreios } from '../lib/api';
import { ShippingServiceOption } from '../types/store';
import {
  calculatePackageDimensions,
  formatCurrency,
  isValidCEP,
  maskCEP,
} from '../utils/format';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  onCheckout: () => void;
}

export function CartDrawer({ open, onClose, onCheckout }: CartDrawerProps) {
  const {
    cart,
    settings,
    cep,
    setCep,
    selectedShippingQuote,
    setSelectedShippingQuote,
    cartCount,
    cartSubtotal,
    cartDiscount,
    activeCoupon,
    cartTotal,
    applyCoupon,
    removeCoupon,
    updateCartQty,
    removeFromCart,
  } = useStore();

  const [couponInput, setCouponInput] = useState('');
  const [couponMsg, setCouponMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [cepLoading, setCepLoading] = useState(false);
  const [cepCity, setCepCity] = useState<string | null>(null);
  const [cepError, setCepError] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<ShippingServiceOption[]>([]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const res = applyCoupon(couponInput);
    setCouponMsg({ ok: res.ok, text: res.message });
    if (res.ok) setCouponInput('');
  };

  const handleCheckCep = async (e: React.FormEvent) => {
    e.preventDefault();
    setCepError(null);
    setCepCity(null);
    setQuotes([]);
    setSelectedShippingQuote(null);

    if (!isValidCEP(cep)) {
      setCepError('Informe um CEP válido com 8 dígitos.');
      return;
    }

    setCepLoading(true);
    try {
      const cepRes = await lookupCep(cep);
      if (cepRes.ok && cepRes.data) {
        setCepCity(`${cepRes.data.neighborhood ? `${cepRes.data.neighborhood}, ` : ''}${cepRes.data.cityState}`);
      } else if (!cepRes.ok) {
        setCepError(cepRes.error || 'CEP não encontrado.');
        setCepLoading(false);
        return;
      }

      const pkg = calculatePackageDimensions(cart);
      const enabledCodes = settings.correiosServices
        .filter((s) => s.enabled)
        .map((s) => s.code);

      const qRes = await quoteCorreios({
        destinationCep: cep,
        originCep: settings.originCep,
        weightGrams: pkg.weightGrams,
        heightCm: pkg.heightCm,
        widthCm: pkg.widthCm,
        lengthCm: pkg.lengthCm,
        volumes: pkg.volumes,
        declaredValue: Math.max(0, cartSubtotal - cartDiscount),
        enabledServiceCodes: enabledCodes,
      });

      if (!qRes.ok) {
        setCepError(qRes.error || 'Não foi possível consultar os Correios agora.');
        return;
      }

      setQuotes(qRes.quotes);
      if (qRes.quotes.length > 0) {
        setSelectedShippingQuote(qRes.quotes[0]);
      }
    } finally {
      setCepLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Sacola de compras"
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l animate-slide-in-right"
        style={{
          backgroundColor: 'var(--bg)',
          borderColor: 'var(--border)',
          color: 'var(--fg)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex h-16 shrink-0 items-center justify-between border-b px-6"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-display text-lg font-semibold">Sacola</h2>
            <span className="font-mono text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
              ({cartCount} {cartCount === 1 ? 'item' : 'itens'})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center border cursor-pointer focus-ring"
            style={{ borderColor: 'var(--border)', color: 'var(--fg)' }}
            aria-label="Fechar sacola"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {cart.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="font-display text-lg font-medium">Sua sacola está vazia.</p>
              <p className="mt-2 max-w-xs text-sm" style={{ color: 'var(--muted)' }}>
                Adicione suas peças favoritas para escolher entre entrega via Correios ou retirada
                gratuita em nossa loja.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 h-10 border px-5 text-xs font-semibold uppercase tracking-wider cursor-pointer focus-ring"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
              >
                Continuar explorando
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {cart.map((item) => (
                <div
                  key={item.key}
                  className="flex gap-4 border-b pb-5 last:border-b-0"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div
                    className="h-24 w-20 shrink-0 overflow-hidden border"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <ImageOff className="h-4 w-4 opacity-40" />
                      </div>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate font-display text-sm font-medium">{item.name}</p>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.key)}
                        className="shrink-0 p-1 opacity-60 hover:opacity-100 cursor-pointer"
                        style={{ color: 'var(--fg)' }}
                        aria-label={`Remover ${item.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-1 flex items-center gap-2 text-xs" style={{ color: 'var(--muted)' }}>
                      <span className="font-mono">Tam. {item.size}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.colorName}</span>
                    </div>

                    <div className="mt-auto flex items-center justify-between pt-3">
                      <div
                        className="flex h-8 items-center border"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.key, -1)}
                          className="flex h-full w-8 items-center justify-center cursor-pointer"
                          aria-label="Diminuir quantidade"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-7 text-center font-mono text-xs tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.key, 1)}
                          className="flex h-full w-8 items-center justify-center cursor-pointer"
                          aria-label="Aumentar quantidade"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <p className="font-mono text-sm font-semibold tabular-nums">
                        {formatCurrency(item.unitPrice * item.quantity)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}

              {/* Real Correios CEP Quote */}
              <div className="border-t pt-5" style={{ borderColor: 'var(--border)' }}>
                <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                  <Truck className="h-3.5 w-3.5" />
                  <span>Simular frete Correios (opcional)</span>
                </label>
                <form onSubmit={(e) => void handleCheckCep(e)} className="mt-2 flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cep}
                    onChange={(e) => {
                      setCep(maskCEP(e.target.value));
                      setCepError(null);
                      setCepCity(null);
                      setQuotes([]);
                    }}
                    placeholder="00000-000"
                    aria-label="CEP para cálculo de frete nos Correios"
                    className="h-10 flex-1 border px-3 font-mono text-sm outline-none focus-ring"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      color: 'var(--fg)',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={cepLoading}
                    className="inline-flex h-10 items-center justify-center border px-4 text-xs font-semibold uppercase tracking-wider cursor-pointer focus-ring disabled:opacity-50"
                    style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
                  >
                    {cepLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Calcular'}
                  </button>
                </form>

                {cepCity && (
                  <p className="mt-2 text-xs" style={{ color: 'var(--muted)' }}>
                    Destino: <span style={{ color: 'var(--fg)' }}>{cepCity}</span>
                  </p>
                )}

                {quotes.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {quotes.map((q) => {
                      const active = selectedShippingQuote?.code === q.code;
                      return (
                        <button
                          key={q.code}
                          type="button"
                          onClick={() => setSelectedShippingQuote(q)}
                          className="flex w-full items-center justify-between border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer"
                          style={{
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                            backgroundColor: active ? 'var(--surface-elevated)' : 'var(--surface)',
                          }}
                        >
                          <div>
                            <p className="font-semibold">
                              {q.carrier} {q.name}
                            </p>
                            {q.deadlineDays > 0 && (
                              <p style={{ color: 'var(--muted)' }}>
                                Prazo estimado: {q.deadlineDays} dia(s) útil(eis)
                              </p>
                            )}
                          </div>
                          <span className="font-mono font-semibold tabular-nums">
                            {formatCurrency(q.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {cepError && (
                  <p
                    className="mt-2 border p-2.5 text-xs leading-relaxed"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--surface)',
                      color: 'var(--fg)',
                    }}
                    role="alert"
                  >
                    {cepError}
                  </p>
                )}

                <p className="mt-2 text-[11px]" style={{ color: 'var(--muted)' }}>
                  No checkout você também pode escolher <strong>Retirar na loja</strong> (frete R$ 0,00).
                </p>
              </div>

              {/* Coupon */}
              <div className="border-t pt-5" style={{ borderColor: 'var(--border)' }}>
                <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                  Cupom de desconto
                </label>
                {activeCoupon ? (
                  <div
                    className="mt-2 flex items-center justify-between border px-3 py-2.5 text-xs"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
                  >
                    <span className="font-mono font-semibold">
                      {activeCoupon.code} (-{activeCoupon.percent}%)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        removeCoupon();
                        setCouponMsg(null);
                      }}
                      className="underline cursor-pointer"
                      style={{ color: 'var(--muted)' }}
                    >
                      Remover
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleApplyCoupon} className="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value.toUpperCase());
                        setCouponMsg(null);
                      }}
                      placeholder="Ex: BEMVINDO"
                      aria-label="Código do cupom"
                      className="h-10 flex-1 border px-3 font-mono text-sm uppercase outline-none focus-ring"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border)',
                        color: 'var(--fg)',
                      }}
                    />
                    <button
                      type="submit"
                      className="h-10 border px-4 text-xs font-semibold uppercase tracking-wider cursor-pointer focus-ring"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
                    >
                      Aplicar
                    </button>
                  </form>
                )}
                {couponMsg && (
                  <p className="mt-1.5 text-xs" style={{ color: couponMsg.ok ? 'var(--fg)' : 'var(--muted)' }}>
                    {couponMsg.text}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer totals */}
        {cart.length > 0 && (
          <div
            className="shrink-0 border-t px-6 py-5"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span style={{ color: 'var(--muted)' }}>Subtotal</span>
                <span className="font-mono tabular-nums">{formatCurrency(cartSubtotal)}</span>
              </div>
              {cartDiscount > 0 && activeCoupon && (
                <div className="flex justify-between">
                  <span style={{ color: 'var(--muted)' }}>
                    Desconto ({activeCoupon.code})
                  </span>
                  <span className="font-mono tabular-nums">-{formatCurrency(cartDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span style={{ color: 'var(--muted)' }}>Frete</span>
                <span className="font-mono tabular-nums text-xs">
                  {selectedShippingQuote
                    ? `${selectedShippingQuote.name}: ${formatCurrency(selectedShippingQuote.price)}`
                    : 'Definido na próxima etapa'}
                </span>
              </div>
              <div
                className="flex items-baseline justify-between border-t pt-3 text-base font-semibold"
                style={{ borderColor: 'var(--border)' }}
              >
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatCurrency(cartTotal)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCheckout}
              className="btn-sheen mt-4 flex h-12 w-full items-center justify-center text-xs font-semibold uppercase tracking-[0.14em] transition-opacity hover:opacity-90 cursor-pointer focus-ring"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
              }}
            >
              Continuar para entrega / retirada
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
