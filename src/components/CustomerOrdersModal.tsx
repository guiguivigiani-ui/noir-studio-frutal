import React, { useEffect, useState } from 'react';
import { ExternalLink, LogOut, MapPin, Package, Store, Truck, X } from 'lucide-react';
import { OFFICIAL_STORE_MAPS_URL } from '../data/seed';
import { useStore } from '../context/StoreContext';
import { fetchTrackingInfo } from '../lib/api';
import {
  formatCurrency,
  formatDateTime,
  getDeliveryStatusLabel,
  getPaymentLabel,
} from '../utils/format';

interface CustomerOrdersModalProps {
  open: boolean;
  onClose: () => void;
}

export function CustomerOrdersModal({ open, onClose }: CustomerOrdersModalProps) {
  const { user, authReady, myOrders, settings, signInGoogle, signOutUser, showToast } = useStore();
  const [signingIn, setSigningIn] = useState(false);
  const [trackingResult, setTrackingResult] = useState<Record<string, string>>({});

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

  const handleLogin = async () => {
    setSigningIn(true);
    const res = await signInGoogle();
    if (!res.ok) showToast(res.message);
    setSigningIn(false);
  };

  const handleCheckTracking = async (orderId: string, code: string) => {
    const res = await fetchTrackingInfo(code);
    if (!res.ok) {
      setTrackingResult((prev) => ({
        ...prev,
        [orderId]: res.error || 'Não foi possível consultar agora.',
      }));
      return;
    }
    setTrackingResult((prev) => ({
      ...prev,
      [orderId]: `Objeto ${code} encontrado nos Correios.`,
    }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-0 backdrop-blur-sm sm:p-6 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Meus pedidos"
    >
      <div
        className="flex h-full w-full max-w-3xl flex-col overflow-hidden border sm:h-auto sm:max-h-[88vh]"
        style={{
          backgroundColor: 'var(--bg)',
          borderColor: 'var(--border)',
          color: 'var(--fg)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex h-16 shrink-0 items-center justify-between border-b px-6"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <Package className="h-4 w-4" style={{ color: 'var(--muted)' }} />
            <h2 className="font-display text-base font-semibold uppercase tracking-wider">
              Meus pedidos
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex h-8 items-center gap-1.5 border px-3 text-xs cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sair</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center border cursor-pointer focus-ring"
              style={{ borderColor: 'var(--border)', color: 'var(--fg)' }}
              aria-label="Fechar meus pedidos"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {!authReady ? (
            <p className="py-12 text-center font-mono text-xs" style={{ color: 'var(--muted)' }}>
              Carregando conta...
            </p>
          ) : !user ? (
            <div className="mx-auto max-w-md space-y-5 border p-8 text-center" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
              <h3 className="font-display text-xl font-semibold">Acompanhe seus pedidos</h3>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
                Entre com sua conta Google para consultar seus pedidos, endereço ou local de
                retirada, frete, prazo e código de rastreamento em tempo real.
              </p>
              <button
                type="button"
                onClick={() => void handleLogin()}
                disabled={signingIn}
                className="btn-sheen h-11 w-full text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                {signingIn ? 'Entrando...' : 'Entrar com Google'}
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="border-b pb-4 text-xs" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
                Conectado como <span className="font-mono" style={{ color: 'var(--fg)' }}>{user.email}</span>
              </div>

              {myOrders.length === 0 ? (
                <div className="border px-6 py-12 text-center" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                  <p className="font-display text-lg font-medium">Nenhum pedido vinculado ainda.</p>
                  <p className="mt-2 text-xs" style={{ color: 'var(--muted)' }}>
                    Os pedidos feitos enquanto você estiver conectada com este e-mail aparecem aqui
                    automaticamente.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {myOrders.map((order) => {
                    const isPickup = order.fulfillmentType === 'retirada';
                    const statusLabel = getDeliveryStatusLabel(order.deliveryStatus, order.fulfillmentType);
                    return (
                      <div
                        key={order.id}
                        className="border p-5 space-y-4"
                        style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
                          <div>
                            <p className="font-mono text-sm font-semibold">Pedido #{order.number}</p>
                            <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                              {formatDateTime(order.createdAt)} · {getPaymentLabel(order.paymentMethod)}
                            </p>
                          </div>
                          <span
                            className="border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider"
                            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
                          >
                            {statusLabel}
                          </span>
                        </div>

                        <div className="space-y-1.5 text-xs">
                          {order.items.map((item) => (
                            <div key={item.key} className="flex justify-between gap-3">
                              <span>
                                {item.quantity}x {item.name} ({item.size} · {item.colorName})
                              </span>
                              <span className="font-mono tabular-nums">
                                {formatCurrency(item.unitPrice * item.quantity)}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="grid grid-cols-1 gap-3 border-t pt-3 text-xs sm:grid-cols-2" style={{ borderColor: 'var(--border)' }}>
                          <div>
                            <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                              {isPickup ? <Store className="h-3.5 w-3.5" /> : <Truck className="h-3.5 w-3.5" />}
                              <span>{isPickup ? 'Retirada na loja' : 'Entrega no endereço'}</span>
                            </p>
                            {isPickup ? (
                              <>
                                <p className="mt-1 flex items-start gap-1">
                                  <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                                  <span>{settings.originAddress}</span>
                                </p>
                                <a
                                  href={OFFICIAL_STORE_MAPS_URL}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-1 inline-flex items-center gap-1 underline"
                                >
                                  <span>Ver no mapa</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </>
                            ) : (
                              <>
                                <p className="mt-1">
                                  {order.address.street}, {order.address.number} — {order.address.neighborhood}
                                </p>
                                <p style={{ color: 'var(--muted)' }}>
                                  {order.address.cityState} · CEP {order.address.cep}
                                </p>
                                {order.shippingService && (
                                  <p className="mt-1 font-medium">
                                    {order.shippingService.carrier} {order.shippingService.name}
                                    {order.shippingService.deadlineDays > 0
                                      ? ` · ${order.shippingService.deadlineDays} dia(s) útil(eis)`
                                      : ''}
                                  </p>
                                )}
                              </>
                            )}
                          </div>

                          <div className="sm:text-right font-mono tabular-nums space-y-1">
                            <p style={{ color: 'var(--muted)' }}>
                              Frete: {isPickup ? 'R$ 0,00' : formatCurrency(order.shipping)}
                            </p>
                            <p className="text-sm font-semibold">
                              Total: {formatCurrency(order.total)}
                            </p>
                          </div>
                        </div>

                        {order.trackingCode && (
                          <div className="flex flex-wrap items-center justify-between gap-2 border p-3 text-xs" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                            <span>
                              Rastreamento: <strong className="font-mono">{order.trackingCode}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCheckTracking(order.id, order.trackingCode || '')}
                              className="underline font-medium cursor-pointer"
                            >
                              Consultar status
                            </button>
                            {trackingResult[order.id] && (
                              <p className="w-full text-[11px]" style={{ color: 'var(--muted)' }}>
                                {trackingResult[order.id]}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
