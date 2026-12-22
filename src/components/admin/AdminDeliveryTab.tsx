import React, { useEffect, useState } from 'react';
import { CheckCircle2, MapPin, ShieldAlert, Store, Truck } from 'lucide-react';
import { CorreiosStatusResult, fetchCorreiosStatus } from '../../lib/api';
import { DeliveryStatus, Order, StoreSettings } from '../../types/store';
import {
  DELIVERY_STATUS_LIST,
  formatCurrency,
  formatDateTime,
  getDeliveryStatusLabel,
  getPaymentLabel,
  PICKUP_STATUS_LIST,
} from '../../utils/format';

interface AdminDeliveryTabProps {
  mode: 'fulfillment' | 'config';
  orders: Order[];
  settings: StoreSettings;
  isAdmin: boolean;
  onUpdateFulfillment: (
    orderId: string,
    deliveryStatus: DeliveryStatus,
    trackingCode?: string
  ) => Promise<{ ok: boolean; message: string }>;
  onSaveSettings: (next: StoreSettings) => Promise<{ ok: boolean; message: string }>;
}

export function AdminDeliveryTab({
  mode,
  orders,
  settings,
  isAdmin,
  onUpdateFulfillment,
  onSaveSettings,
}: AdminDeliveryTabProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'entrega' | 'retirada'>('all');
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({});
  const [correiosStatus, setCorreiosStatus] = useState<CorreiosStatusResult | null>(null);

  // Delivery settings draft
  const [originName, setOriginName] = useState(settings.originName);
  const [originAddress, setOriginAddress] = useState(settings.originAddress);
  const [originCep, setOriginCep] = useState(settings.originCep);
  const [originHours, setOriginHours] = useState(settings.originHours);
  const [senderName, setSenderName] = useState(settings.senderName);
  const [senderDoc, setSenderDoc] = useState(settings.senderDocument);
  const [senderPhone, setSenderPhone] = useState(settings.senderPhone);
  const [senderEmail, setSenderEmail] = useState(settings.senderEmail);
  const [deliveryEnabled, setDeliveryEnabled] = useState(settings.deliveryEnabled);
  const [pickupEnabled, setPickupEnabled] = useState(settings.pickupEnabled);
  const [services, setServices] = useState(settings.correiosServices);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void fetchCorreiosStatus().then(setCorreiosStatus);
  }, []);

  useEffect(() => {
    setOriginName(settings.originName);
    setOriginAddress(settings.originAddress);
    setOriginCep(settings.originCep);
    setOriginHours(settings.originHours);
    setSenderName(settings.senderName);
    setSenderDoc(settings.senderDocument);
    setSenderPhone(settings.senderPhone);
    setSenderEmail(settings.senderEmail);
    setDeliveryEnabled(settings.deliveryEnabled);
    setPickupEnabled(settings.pickupEnabled);
    setServices(settings.correiosServices);
  }, [settings]);

  if (mode === 'config') {
    const handleSave = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!isAdmin) return;
      setSaving(true);
      await onSaveSettings({
        ...settings,
        originName: originName.trim() || settings.storeName,
        originAddress: originAddress.trim(),
        originCep: originCep.trim(),
        originHours: originHours.trim(),
        senderName: senderName.trim(),
        senderDocument: senderDoc.trim(),
        senderPhone: senderPhone.trim(),
        senderEmail: senderEmail.trim(),
        deliveryEnabled,
        pickupEnabled,
        correiosServices: services,
      });
      setSaving(false);
    };

    return (
      <form onSubmit={(e) => void handleSave(e)} className="max-w-3xl space-y-6">
        <div>
          <h3 className="font-display text-lg font-semibold">Configurações de Entrega e Correios</h3>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>
            Gerencie o endereço oficial de origem/retirada, dados de remetente e serviços ativos dos
            Correios.
          </p>
        </div>

        {/* Real Server Credential Status */}
        <div
          className="border p-5 space-y-2"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: correiosStatus?.configured ? 'var(--border-strong)' : 'var(--border)',
          }}
        >
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
            {correiosStatus?.configured ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <ShieldAlert className="h-4 w-4" />
            )}
            <span>
              API Oficial dos Correios:{' '}
              {correiosStatus?.configured ? 'Conectada no servidor' : 'Aguardando credenciais'}
            </span>
          </p>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
            Por segurança, as credenciais dos Correios <strong>nunca ficam salvas no navegador</strong>.
            Configure no arquivo <code className="font-mono">.env</code> (ou Secrets da hospedagem):{' '}
            <code className="font-mono">CORREIOS_USUARIO</code>,{' '}
            <code className="font-mono">CORREIOS_CODIGO_ACESSO</code> e{' '}
            <code className="font-mono">CORREIOS_CARTAO_POSTAGEM</code>.
          </p>
        </div>

        {/* Official Origin / Pickup Address */}
        <div className="space-y-4 border-t pt-5" style={{ borderColor: 'var(--border)' }}>
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            <MapPin className="h-3.5 w-3.5" />
            <span>Ponto de origem e retirada presencial</span>
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>Nome do local</label>
              <input
                type="text"
                value={originName}
                onChange={(e) => setOriginName(e.target.value)}
                className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>CEP de origem *</label>
              <input
                type="text"
                value={originCep}
                onChange={(e) => setOriginCep(e.target.value)}
                className="h-10 w-full border px-3 font-mono text-sm outline-none focus-ring"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>Endereço completo</label>
              <input
                type="text"
                value={originAddress}
                onChange={(e) => setOriginAddress(e.target.value)}
                className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>Horário de retirada</label>
              <input
                type="text"
                value={originHours}
                onChange={(e) => setOriginHours(e.target.value)}
                placeholder="Seg a Sex das 9h às 18h"
                className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
              />
            </div>
          </div>
        </div>

        {/* Sender Info */}
        <div className="space-y-4 border-t pt-5" style={{ borderColor: 'var(--border)' }}>
          <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            Dados do remetente
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>Razão social / Nome</label>
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>CNPJ / CPF</label>
              <input
                type="text"
                value={senderDoc}
                onChange={(e) => setSenderDoc(e.target.value)}
                className="h-10 w-full border px-3 font-mono text-sm outline-none focus-ring"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>Telefone do remetente</label>
              <input
                type="text"
                value={senderPhone}
                onChange={(e) => setSenderPhone(e.target.value)}
                className="h-10 w-full border px-3 font-mono text-sm outline-none focus-ring"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>E-mail do remetente</label>
              <input
                type="email"
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
              />
            </div>
          </div>
        </div>

        {/* Options & Services */}
        <div className="space-y-3 border-t pt-5" style={{ borderColor: 'var(--border)' }}>
          <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            Modalidades disponíveis no checkout
          </p>
          <div className="flex flex-wrap gap-6 text-sm">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={deliveryEnabled}
                onChange={(e) => setDeliveryEnabled(e.target.checked)}
                className="h-4 w-4 accent-current"
              />
              <span>Entrega no endereço (Correios)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={pickupEnabled}
                onChange={(e) => setPickupEnabled(e.target.checked)}
                className="h-4 w-4 accent-current"
              />
              <span>Retirada na loja (Grátis)</span>
            </label>
          </div>

          <div className="pt-2">
            <p className="mb-2 text-xs" style={{ color: 'var(--muted)' }}>Serviços dos Correios ativos</p>
            <div className="flex flex-wrap gap-2">
              {services.map((svc, idx) => (
                <label
                  key={svc.code}
                  className="inline-flex items-center gap-2 border px-3 py-2 text-xs cursor-pointer"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                >
                  <input
                    type="checkbox"
                    checked={svc.enabled}
                    onChange={(e) => {
                      const next = [...services];
                      next[idx] = { ...svc, enabled: e.target.checked };
                      setServices(next);
                    }}
                    className="h-3.5 w-3.5 accent-current"
                  />
                  <span className="font-mono font-semibold">{svc.label}</span>
                  <span style={{ color: 'var(--muted)' }}>({svc.code})</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || !isAdmin}
          className="h-11 px-7 text-xs font-semibold uppercase tracking-[0.14em] disabled:opacity-50 cursor-pointer"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
        >
          {saving ? 'Salvando...' : 'Salvar configurações de entrega'}
        </button>
      </form>
    );
  }

  // MODE: FULFILLMENT ("Entregas e Retiradas")
  const filtered = orders.filter((o) => {
    const type = o.fulfillmentType === 'retirada' ? 'retirada' : 'entrega';
    return filterMode === 'all' ? true : type === filterMode;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold">Entregas e Retiradas</h3>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>
            Gerencie status, modalidades dos Correios, códigos de rastreamento e retiradas presenciais.
          </p>
        </div>

        <div className="flex gap-1.5">
          {[
            { key: 'all', label: `Todos (${orders.length})` },
            {
              key: 'entrega',
              label: `Entregas (${orders.filter((o) => o.fulfillmentType !== 'retirada').length})`,
            },
            {
              key: 'retirada',
              label: `Retiradas (${orders.filter((o) => o.fulfillmentType === 'retirada').length})`,
            },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterMode(tab.key as 'all' | 'entrega' | 'retirada')}
              className="h-8 border px-3 text-[11px] font-semibold uppercase tracking-wider cursor-pointer"
              style={{
                backgroundColor: filterMode === tab.key ? 'var(--accent)' : 'transparent',
                color: filterMode === tab.key ? 'var(--accent-fg)' : 'var(--muted)',
                borderColor: filterMode === tab.key ? 'var(--accent)' : 'var(--border)',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="border p-10 text-center text-xs" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--muted)' }}>
          Nenhum pedido nesta categoria ainda.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((order) => {
            const isPickup = order.fulfillmentType === 'retirada';
            const statusOptions = isPickup ? PICKUP_STATUS_LIST : DELIVERY_STATUS_LIST;
            const currentStatus: DeliveryStatus =
              order.deliveryStatus ||
              (order.status === 'pago'
                ? 'pagamento_aprovado'
                : order.status === 'enviado'
                ? 'enviado'
                : order.status === 'entregue'
                ? isPickup
                  ? 'retirado'
                  : 'entregue'
                : order.status === 'cancelado'
                ? 'cancelado'
                : 'aguardando_pagamento');
            const trackingDraft = trackingDrafts[order.id] ?? order.trackingCode ?? '';

            return (
              <div
                key={order.id}
                className="border p-5 space-y-4"
                style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
                  <div>
                    <div className="flex items-center gap-2">
                      {isPickup ? <Store className="h-4 w-4" /> : <Truck className="h-4 w-4" />}
                      <p className="font-mono text-sm font-semibold">Pedido #{order.number}</p>
                      <span
                        className="border px-2 py-0.5 font-mono text-[10px] uppercase"
                        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                      >
                        {isPickup ? 'Retirada na loja' : 'Entrega Correios'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
                      {order.customer.name} · {order.customer.phone} · {formatDateTime(order.createdAt)}
                    </p>
                  </div>

                  <div className="text-right font-mono tabular-nums text-xs">
                    <p className="font-semibold text-sm">{formatCurrency(order.total)}</p>
                    <p style={{ color: 'var(--muted)' }}>
                      {getPaymentLabel(order.paymentMethod)} · Frete:{' '}
                      {isPickup ? 'R$ 0,00' : formatCurrency(order.shipping)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
                  <div>
                    <p className="font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                      {isPickup ? 'Local de retirada' : 'Endereço de destino'}
                    </p>
                    <p className="mt-1">
                      {order.address.street}, {order.address.number}
                      {order.address.complement ? `, ${order.address.complement}` : ''} — {order.address.neighborhood}
                    </p>
                    <p style={{ color: 'var(--muted)' }}>
                      {order.address.cityState} · CEP {order.address.cep}
                    </p>
                    {!isPickup && order.shippingService && (
                      <p className="mt-1 font-medium">
                        Modalidade: {order.shippingService.carrier} {order.shippingService.name}
                        {order.shippingService.deadlineDays > 0
                          ? ` (${order.shippingService.deadlineDays} dia(s) útil(eis))`
                          : ''}
                      </p>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="mb-1 block text-[11px] uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                        Status ({getDeliveryStatusLabel(currentStatus, order.fulfillmentType)})
                      </label>
                      <select
                        value={currentStatus}
                        onChange={(e) =>
                          void onUpdateFulfillment(
                            order.id,
                            e.target.value as DeliveryStatus,
                            isPickup ? undefined : trackingDraft
                          )
                        }
                        className="h-9 w-full border px-2.5 text-xs outline-none cursor-pointer"
                        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                      >
                        {statusOptions.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {!isPickup && (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={trackingDraft}
                          onChange={(e) =>
                            setTrackingDrafts((prev) => ({
                              ...prev,
                              [order.id]: e.target.value.toUpperCase(),
                            }))
                          }
                          placeholder="Código rastreio (AA123456789BR)"
                          className="h-9 flex-1 border px-2.5 font-mono text-xs uppercase outline-none"
                          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void onUpdateFulfillment(order.id, currentStatus, trackingDraft)
                          }
                          className="h-9 border px-3 text-[11px] font-semibold uppercase cursor-pointer"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
                        >
                          Salvar
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
