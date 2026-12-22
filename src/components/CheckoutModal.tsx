import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MapPin,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { OFFICIAL_STORE_MAPS_URL } from '../data/seed';
import { useStore } from '../context/StoreContext';
import { lookupCep, quoteCorreios } from '../lib/api';
import { FulfillmentType, Order, PaymentMethod, ShippingServiceOption } from '../types/store';
import {
  buildOrderWhatsAppMessage,
  buildWhatsAppUrl,
  calculatePackageDimensions,
  formatCurrency,
  getPaymentLabel,
  isValidCEP,
  isValidCPF,
  maskCEP,
  maskCPF,
  maskPhone,
} from '../utils/format';

interface CheckoutModalProps {
  open: boolean;
  onClose: () => void;
  onPixOrderCreated: (order: Order) => void;
}

type CheckoutStep = 'mode' | 'address' | 'payment' | 'done';

const PAYMENT_OPTIONS: { key: PaymentMethod; title: string; subtitle: string }[] = [
  {
    key: 'pix',
    title: 'PIX',
    subtitle: 'QR Code e Copia e Cola reais gerados na hora com o valor exato.',
  },
  {
    key: 'credito',
    title: 'Cartão de crédito',
    subtitle: 'Link de pagamento combinado pelo WhatsApp.',
  },
  {
    key: 'debito',
    title: 'Cartão de débito',
    subtitle: 'Link de pagamento combinado pelo WhatsApp.',
  },
  {
    key: 'boleto',
    title: 'Boleto bancário',
    subtitle: 'Boleto gerado e enviado pelo WhatsApp.',
  },
];

export function CheckoutModal({ open, onClose, onPixOrderCreated }: CheckoutModalProps) {
  const {
    cart,
    settings,
    cep,
    setCep,
    selectedShippingQuote,
    setSelectedShippingQuote,
    cartSubtotal,
    cartDiscount,
    activeCoupon,
    placeOrder,
    showToast,
  } = useStore();

  const [step, setStep] = useState<CheckoutStep>('mode');
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>('entrega');

  // Customer data
  const [name, setName] = useState('');
  const [cpf, setCpf] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  // Delivery address (only used when fulfillmentType === 'entrega')
  const [stateUf, setStateUf] = useState('');
  const [city, setCity] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [street, setStreet] = useState('');
  const [number, setNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [reference, setReference] = useState('');

  // Shipping quote state
  const [cepLoading, setCepLoading] = useState(false);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quotes, setQuotes] = useState<ShippingServiceOption[]>([]);
  const [shippingError, setShippingError] = useState<string | null>(null);
  const [chosenQuote, setChosenQuote] = useState<ShippingServiceOption | null>(null);

  // Payment state
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep('mode');
    setError(null);
    setShippingError(null);
    setCopiedPix(false);
    setCopiedMsg(false);
    setChosenQuote(selectedShippingQuote);
    // Always start customer fields blank so the buyer enters their own data & email
    setName('');
    setCpf('');
    setPhone('');
    setEmail('');
    setNotes('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open]);

  if (!open) return null;

  const isPickup = fulfillmentType === 'retirada';
  const subtotalAfterDiscount = Math.max(0, cartSubtotal - cartDiscount);
  const activeShippingCost = isPickup ? 0 : chosenQuote?.price ?? 0;
  const finalDisplayTotal = Math.max(0, subtotalAfterDiscount + activeShippingCost);
  const cityStateCombined = city && stateUf ? `${city.trim()} / ${stateUf.trim().toUpperCase()}` : city.trim();

  const handleClose = () => {
    setCompletedOrder(null);
    setError(null);
    setShippingError(null);
    onClose();
  };

  const handleCopy = async (text: string, type: 'pix' | 'msg') => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'pix') {
        setCopiedPix(true);
        showToast('Chave PIX copiada.');
        setTimeout(() => setCopiedPix(false), 2000);
      } else {
        setCopiedMsg(true);
        showToast('Mensagem do pedido copiada.');
        setTimeout(() => setCopiedMsg(false), 2000);
      }
    } catch {
      showToast('Selecione e copie manualmente o texto.');
    }
  };

  const handleChooseMode = (mode: FulfillmentType) => {
    setFulfillmentType(mode);
    setError(null);
    setShippingError(null);
    if (mode === 'retirada') {
      setChosenQuote(null);
      setSelectedShippingQuote(null);
      setStep('payment');
    } else {
      setStep('address');
    }
  };

  const handleLookupCep = async () => {
    setShippingError(null);
    if (!isValidCEP(cep)) {
      setShippingError('Informe um CEP válido com 8 dígitos.');
      return;
    }
    setCepLoading(true);
    try {
      const res = await lookupCep(cep);
      if (!res.ok || !res.data) {
        setShippingError(res.error || 'CEP não encontrado.');
        return;
      }
      setStreet(res.data.street || street);
      setNeighborhood(res.data.neighborhood || neighborhood);
      setCity(res.data.city || city);
      setStateUf(res.data.state || stateUf);
      if (res.data.complement && !complement) setComplement(res.data.complement);
      showToast('Endereço preenchido automaticamente pelo CEP.');
      // Immediately attempt real Correios quote
      await runCorreiosQuote(cep);
    } finally {
      setCepLoading(false);
    }
  };

  const runCorreiosQuote = async (targetCep: string) => {
    setQuoteLoading(true);
    setShippingError(null);
    setQuotes([]);
    setChosenQuote(null);
    try {
      const pkg = calculatePackageDimensions(cart);
      const enabledCodes = settings.correiosServices
        .filter((s) => s.enabled)
        .map((s) => s.code);
      const res = await quoteCorreios({
        destinationCep: targetCep,
        originCep: settings.originCep,
        weightGrams: pkg.weightGrams,
        heightCm: pkg.heightCm,
        widthCm: pkg.widthCm,
        lengthCm: pkg.lengthCm,
        volumes: pkg.volumes,
        declaredValue: subtotalAfterDiscount,
        enabledServiceCodes: enabledCodes,
      });
      if (!res.ok) {
        setShippingError(res.error || 'Os Correios não retornaram tarifas agora.');
        return;
      }
      setQuotes(res.quotes);
      if (res.quotes.length > 0) {
        setChosenQuote(res.quotes[0]);
        setSelectedShippingQuote(res.quotes[0]);
      }
    } finally {
      setQuoteLoading(false);
    }
  };

  const handleContinueFromAddress = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) return setError('Informe seu nome completo.');
    if (cpf.trim() && !isValidCPF(cpf)) return setError('Informe um CPF válido ou deixe em branco.');
    if (phone.replace(/\D/g, '').length < 10) return setError('Informe um telefone válido com DDD.');
    if (!email.trim() || !email.includes('@')) return setError('Informe um e-mail válido.');
    if (!isValidCEP(cep)) return setError('Informe um CEP válido com 8 dígitos.');
    if (!stateUf.trim() || !city.trim() || !neighborhood.trim() || !street.trim() || !number.trim()) {
      return setError('Preencha estado, cidade, bairro, rua e número.');
    }
    if (!chosenQuote) {
      return setError(
        'Consulte o frete oficial dos Correios e selecione uma modalidade (PAC ou SEDEX) antes de continuar — ou volte e escolha Retirar na loja.'
      );
    }

    setStep('payment');
  };

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) return setError('Informe seu nome completo.');
    if (phone.replace(/\D/g, '').length < 10) return setError('Informe um WhatsApp válido com DDD.');
    if (cpf.trim() && !isValidCPF(cpf)) return setError('Informe um CPF válido ou deixe em branco.');

    if (!isPickup) {
      if (!isValidCEP(cep) || !street.trim() || !number.trim() || !neighborhood.trim() || !cityStateCombined) {
        return setError('Dados de entrega incompletos.');
      }
      if (!chosenQuote) {
        return setError('Selecione uma modalidade dos Correios antes de concluir.');
      }
    }

    setSubmitting(true);
    try {
      const res = await placeOrder({
        fulfillmentType,
        customer: {
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          cpf: cpf.trim() || undefined,
        },
        address: {
          cep,
          street: street.trim(),
          number: number.trim(),
          complement: complement.trim(),
          neighborhood: neighborhood.trim(),
          cityState: cityStateCombined,
          reference: reference.trim(),
        },
        shippingService: isPickup ? null : chosenQuote,
        paymentMethod,
        notes,
      });

      if (!res.ok || !res.order) {
        setError(res.message || 'Não foi possível registrar seu pedido.');
        return;
      }

      if (res.order.paymentMethod === 'pix') {
        handleClose();
        onPixOrderCreated(res.order);
        return;
      }

      setCompletedOrder(res.order);
      setStep('done');
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappMessage = completedOrder
    ? buildOrderWhatsAppMessage(completedOrder, settings)
    : '';
  const whatsappUrl = completedOrder
    ? buildWhatsAppUrl(settings.whatsapp, whatsappMessage)
    : '#';

  const headerTitle =
    step === 'done' && completedOrder
      ? `Pedido #${completedOrder.number} registrado`
      : step === 'mode'
      ? 'Como deseja receber seu pedido?'
      : step === 'address'
      ? 'Dados de entrega'
      : 'Revisão e pagamento';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-0 backdrop-blur-sm sm:p-6 animate-fade-in"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Checkout"
    >
      <div
        className="relative flex h-full w-full max-w-4xl flex-col overflow-hidden border sm:h-auto sm:max-h-[92vh]"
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
          <div className="flex items-center gap-3">
            {(step === 'address' || step === 'payment') && (
              <button
                type="button"
                onClick={() => setStep(step === 'payment' && !isPickup ? 'address' : 'mode')}
                className="flex h-8 w-8 items-center justify-center border cursor-pointer focus-ring"
                style={{ borderColor: 'var(--border)', color: 'var(--fg)' }}
                aria-label="Voltar etapa"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            )}
            <h2 className="font-display text-base font-semibold sm:text-lg">{headerTitle}</h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="flex h-9 w-9 items-center justify-center border cursor-pointer focus-ring"
            style={{ borderColor: 'var(--border)', color: 'var(--fg)' }}
            aria-label="Fechar checkout"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Minimal Step Progress Indicator */}
        {step !== 'done' && (
          <div
            className="grid grid-cols-3 border-b text-center font-mono text-[10px] uppercase tracking-widest"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          >
            {[
              { id: 'mode', label: '1. Modalidade' },
              { id: 'address', label: isPickup ? '2. Retirada' : '2. Entrega & Frete' },
              { id: 'payment', label: '3. Pagamento' },
            ].map((s) => {
              const active = step === s.id;
              return (
                <div
                  key={s.id}
                  className="py-2.5 border-b-2 transition-colors"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'transparent',
                    color: active ? 'var(--fg)' : 'var(--muted)',
                  }}
                >
                  {s.label}
                </div>
              );
            })}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8">
          {/* STEP 1: CHOOSE DELIVERY OR PICKUP */}
          {step === 'mode' && (
            <div className="mx-auto max-w-2xl space-y-6">
              <div className="text-center">
                <p className="font-mono text-xs uppercase tracking-[0.2em]" style={{ color: 'var(--muted)' }}>
                  Etapa 1 de 3
                </p>
                <h3 className="mt-2 font-display text-2xl font-semibold">
                  Como deseja receber seu pedido?
                </h3>
                <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>
                  Escolha entre envio pelos Correios ou retirada gratuita em nossa loja física.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {settings.deliveryEnabled && (
                  <button
                    type="button"
                    onClick={() => handleChooseMode('entrega')}
                    className="lux-card-frame group flex flex-col items-start gap-4 border p-6 text-left cursor-pointer focus-ring"
                    style={{
                      backgroundColor: 'var(--surface-elevated)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <div
                      className="flex h-11 w-11 items-center justify-center border"
                      style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--surface)' }}
                    >
                      <Truck className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-display text-base font-semibold uppercase tracking-wide">
                        Entrega no endereço
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                        Informe seu CEP para preencher o endereço e consultar tarifas reais de PAC e
                        SEDEX pelos Correios (origem: {settings.originCep}).
                      </p>
                    </div>
                    <span
                      className="mt-auto text-[11px] font-semibold uppercase tracking-[0.14em] underline"
                      style={{ color: 'var(--fg)' }}
                    >
                      Escolher entrega
                    </span>
                  </button>
                )}

                {settings.pickupEnabled && (
                  <button
                    type="button"
                    onClick={() => handleChooseMode('retirada')}
                    className="lux-card-frame group flex flex-col items-start gap-4 border p-6 text-left cursor-pointer focus-ring"
                    style={{
                      backgroundColor: 'var(--surface-elevated)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <div
                      className="flex h-11 w-11 items-center justify-center border"
                      style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--surface)' }}
                    >
                      <Store className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-display text-base font-semibold uppercase tracking-wide">
                          Retirar na loja
                        </p>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                        Frete <strong>R$ 0,00</strong>. Sem necessidade de preencher endereço
                        residencial.
                      </p>
                      <p className="mt-2 flex items-start gap-1.5 text-[11px]" style={{ color: 'var(--fg)' }}>
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{settings.originAddress}</span>
                      </p>
                    </div>
                    <span
                      className="mt-auto text-[11px] font-semibold uppercase tracking-[0.14em] underline"
                      style={{ color: 'var(--fg)' }}
                    >
                      Retirar grátis
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: DELIVERY ADDRESS & REAL CORREIOS QUOTE */}
          {step === 'address' && (
            <form onSubmit={handleContinueFromAddress} className="space-y-6">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                  1. Seus dados
                </h3>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                      Nome completo *
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="off"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Seu nome completo"
                      className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                      CPF (opcional / nota de envio)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={cpf}
                      onChange={(e) => setCpf(maskCPF(e.target.value))}
                      placeholder="000.000.000-00"
                      className="h-10 w-full border px-3 font-mono text-sm outline-none focus-ring"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                      Telefone / WhatsApp com DDD *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(maskPhone(e.target.value))}
                      placeholder="(34) 99999-9999"
                      className="h-10 w-full border px-3 font-mono text-sm outline-none focus-ring"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                      E-mail *
                    </label>
                    <input
                      type="email"
                      required
                      autoComplete="off"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="seuemail@exemplo.com"
                      className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                    />
                  </div>
                </div>
              </div>

              <div className="border-t pt-6" style={{ borderColor: 'var(--border)' }}>
                <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                  2. Endereço de entrega
                </h3>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-6">
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                      CEP *
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        inputMode="numeric"
                        value={cep}
                        onChange={(e) => {
                          setCep(maskCEP(e.target.value));
                          setQuotes([]);
                          setChosenQuote(null);
                          setShippingError(null);
                        }}
                        placeholder="00000-000"
                        className="h-10 flex-1 border px-3 font-mono text-sm outline-none focus-ring"
                        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                      />
                      <button
                        type="button"
                        onClick={() => void handleLookupCep()}
                        disabled={cepLoading}
                        className="inline-flex h-10 items-center justify-center border px-3.5 text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                        style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
                      >
                        {cepLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Buscar CEP'}
                      </button>
                    </div>
                  </div>
                  <div className="sm:col-span-1">
                    <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                      Estado *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={2}
                      value={stateUf}
                      onChange={(e) => setStateUf(e.target.value.toUpperCase())}
                      placeholder="MG"
                      className="h-10 w-full border px-3 font-mono text-sm uppercase outline-none focus-ring"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                      Cidade *
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                      Bairro *
                    </label>
                    <input
                      type="text"
                      required
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                      Rua ou Avenida *
                    </label>
                    <input
                      type="text"
                      required
                      value={street}
                      onChange={(e) => setStreet(e.target.value)}
                      className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                      Número *
                    </label>
                    <input
                      type="text"
                      required
                      value={number}
                      onChange={(e) => setNumber(e.target.value)}
                      className="h-10 w-full border px-3 font-mono text-sm outline-none focus-ring"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                      Complemento
                    </label>
                    <input
                      type="text"
                      value={complement}
                      onChange={(e) => setComplement(e.target.value)}
                      placeholder="Apto, bloco..."
                      className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                      Referência (opcional)
                    </label>
                    <input
                      type="text"
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="Próximo a..."
                      className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                    />
                  </div>
                </div>
              </div>

              {/* Correios real-time shipping options */}
              <div className="border-t pt-6" style={{ borderColor: 'var(--border)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                    3. Modalidade de frete (Correios)
                  </h3>
                  <button
                    type="button"
                    onClick={() => void runCorreiosQuote(cep)}
                    disabled={quoteLoading || !isValidCEP(cep)}
                    className="inline-flex h-8 items-center gap-1.5 border px-3 text-[11px] font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-40"
                    style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
                  >
                    {quoteLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                    <span>Consultar Correios</span>
                  </button>
                </div>

                {quotes.length > 0 && (
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {quotes.map((q) => {
                      const active = chosenQuote?.code === q.code;
                      return (
                        <button
                          key={q.code}
                          type="button"
                          onClick={() => {
                            setChosenQuote(q);
                            setSelectedShippingQuote(q);
                          }}
                          className="flex items-center justify-between border p-4 text-left transition-colors cursor-pointer"
                          style={{
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                            backgroundColor: active ? 'var(--surface-elevated)' : 'var(--surface)',
                          }}
                        >
                          <div>
                            <p className="text-sm font-semibold">
                              {q.carrier} {q.name}
                            </p>
                            <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>
                              {q.deadlineDays > 0
                                ? `Entrega em até ${q.deadlineDays} dia(s) útil(eis)`
                                : 'Prazo conforme CEP'}
                            </p>
                          </div>
                          <span className="font-mono text-sm font-semibold tabular-nums">
                            {formatCurrency(q.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {shippingError && (
                  <div
                    className="mt-3 border p-3.5 text-xs leading-relaxed"
                    style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--surface)' }}
                    role="alert"
                  >
                    <p>{shippingError}</p>
                    {settings.pickupEnabled && (
                      <button
                        type="button"
                        onClick={() => handleChooseMode('retirada')}
                        className="mt-2 font-semibold underline cursor-pointer"
                        style={{ color: 'var(--fg)' }}
                      >
                        Prefere retirar grátis na loja em Frutal — MG? Clique aqui.
                      </button>
                    )}
                  </div>
                )}
              </div>

              {error && (
                <p
                  className="border p-3 text-xs font-medium"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--surface)' }}
                  role="alert"
                >
                  {error}
                </p>
              )}

              <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
                <button
                  type="submit"
                  className="btn-sheen h-12 px-8 text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer focus-ring"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  Ir para pagamento
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: PAYMENT & FULL SUMMARY */}
          {step === 'payment' && (
            <form onSubmit={(e) => void handleConfirmOrder(e)} className="grid grid-cols-1 gap-8 lg:grid-cols-5">
              <div className="space-y-6 lg:col-span-3">
                {/* Pickup customer identity (since address step was skipped!) */}
                {isPickup && (
                  <div>
                    <div
                      className="mb-5 border p-4"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
                    >
                      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
                        <Store className="h-4 w-4" />
                        <span>Retirada gratuita na loja</span>
                      </p>
                      <p className="mt-2 text-sm font-medium">{settings.originName}</p>
                      <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>
                        {settings.originAddress}
                      </p>
                      {settings.originHours && (
                        <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
                          {settings.originHours}
                        </p>
                      )}
                      <a
                        href={OFFICIAL_STORE_MAPS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-xs underline"
                        style={{ color: 'var(--fg)' }}
                      >
                        <span>Ver no Google Maps</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>

                    <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                      Seus dados para retirada
                    </h3>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                          Nome completo *
                        </label>
                        <input
                          type="text"
                          required
                          autoComplete="off"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Seu nome completo"
                          className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                          WhatsApp com DDD *
                        </label>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(maskPhone(e.target.value))}
                          placeholder="(34) 99999-9999"
                          className="h-10 w-full border px-3 font-mono text-sm outline-none focus-ring"
                          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                          E-mail (opcional)
                        </label>
                        <input
                          type="email"
                          autoComplete="off"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="seuemail@exemplo.com"
                          className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Payment options */}
                <div className={isPickup ? 'border-t pt-6' : ''} style={{ borderColor: 'var(--border)' }}>
                  <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                    Forma de pagamento
                  </h3>
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {PAYMENT_OPTIONS.map((opt) => {
                      const active = paymentMethod === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setPaymentMethod(opt.key)}
                          className="border p-3.5 text-left transition-colors cursor-pointer focus-ring"
                          style={{
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                            backgroundColor: active ? 'var(--surface-elevated)' : 'var(--surface)',
                          }}
                        >
                          <p className="text-sm font-semibold">{opt.title}</p>
                          <p className="mt-1 text-xs leading-snug" style={{ color: 'var(--muted)' }}>
                            {opt.subtitle}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {paymentMethod === 'pix' && (
                    <div
                      className="mt-3 border p-3 text-xs leading-relaxed"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                    >
                      Ao confirmar o pedido, abriremos imediatamente a tela exclusiva de{' '}
                      <strong>pagamento Pix com QR Code e código Copia e Cola</strong> no valor
                      exato de <span className="font-mono font-semibold">{formatCurrency(finalDisplayTotal)}</span>.
                      {settings.pixKey ? (
                        <span className="mt-1 block" style={{ color: 'var(--muted)' }}>
                          Chave configurada: <span className="font-mono">{settings.pixKey}</span>
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>
                    Observações (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Preferência de horário, embalagem para presente..."
                    className="w-full border p-3 text-sm outline-none focus-ring"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                  />
                </div>
              </div>

              {/* Full Summary */}
              <div className="lg:col-span-2">
                <div
                  className="sticky top-0 border p-5"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                >
                  <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                    Resumo do pedido
                  </h3>

                  <div className="mt-4 space-y-3 border-b pb-4" style={{ borderColor: 'var(--border)' }}>
                    {cart.map((item) => (
                      <div key={item.key} className="flex items-start justify-between gap-3 text-xs">
                        <div>
                          <p className="font-medium">
                            {item.quantity}x {item.name}
                          </p>
                          <p style={{ color: 'var(--muted)' }}>
                            {item.size} · {item.colorName}
                          </p>
                        </div>
                        <span className="font-mono tabular-nums shrink-0">
                          {formatCurrency(item.unitPrice * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Fulfillment Summary */}
                  <div className="mt-4 space-y-1 border-b pb-4 text-xs" style={{ borderColor: 'var(--border)' }}>
                    <p className="font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                      {isPickup ? 'Retirada na loja' : 'Entrega no endereço'}
                    </p>
                    {isPickup ? (
                      <p style={{ color: 'var(--fg)' }}>{settings.originAddress}</p>
                    ) : (
                      <>
                        <p style={{ color: 'var(--fg)' }}>
                          {street}, {number}
                          {complement ? `, ${complement}` : ''} — {neighborhood}
                        </p>
                        <p style={{ color: 'var(--muted)' }}>
                          {cityStateCombined} · CEP {cep}
                        </p>
                        {chosenQuote && (
                          <p className="font-medium" style={{ color: 'var(--fg)' }}>
                            {chosenQuote.carrier} {chosenQuote.name}
                            {chosenQuote.deadlineDays > 0
                              ? ` · ${chosenQuote.deadlineDays} dia(s) útil(eis)`
                              : ''}
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  <div className="mt-4 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--muted)' }}>Subtotal</span>
                      <span className="font-mono tabular-nums">{formatCurrency(cartSubtotal)}</span>
                    </div>
                    {cartDiscount > 0 && activeCoupon && (
                      <div className="flex justify-between">
                        <span style={{ color: 'var(--muted)' }}>Cupom ({activeCoupon.code})</span>
                        <span className="font-mono tabular-nums">-{formatCurrency(cartDiscount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--muted)' }}>Frete</span>
                      <span className="font-mono tabular-nums">
                        {isPickup ? 'R$ 0,00' : formatCurrency(activeShippingCost)}
                      </span>
                    </div>
                    <div
                      className="flex items-baseline justify-between border-t pt-3 text-sm font-semibold"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <span>Total</span>
                      <span className="font-mono tabular-nums">{formatCurrency(finalDisplayTotal)}</span>
                    </div>
                  </div>

                  {error && (
                    <p
                      className="mt-4 border p-2.5 text-xs"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
                      role="alert"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-sheen mt-5 flex h-12 w-full items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer focus-ring"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{submitting ? 'Registrando pedido...' : 'Confirmar pedido'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* STEP 4: COMPLETED */}
          {step === 'done' && completedOrder && (
            <div className="mx-auto max-w-2xl space-y-6">
              <div>
                <p className="font-mono text-xs uppercase tracking-widest" style={{ color: 'var(--muted)' }}>
                  Pedido registrado na nuvem ·{' '}
                  {completedOrder.fulfillmentType === 'retirada'
                    ? 'Aguardando retirada'
                    : 'Entrega via Correios'}
                </p>
                <h3 className="mt-2 font-display text-2xl font-semibold">
                  Envie o resumo no WhatsApp da loja para confirmar o pagamento.
                </h3>
                <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
                  Seu pedido <strong>#{completedOrder.number}</strong> foi salvo com segurança no
                  nosso sistema.
                  {completedOrder.fulfillmentType === 'retirada'
                    ? ` Local de retirada: ${settings.originAddress}.`
                    : ''}
                </p>
              </div>

              {completedOrder.paymentMethod === 'pix' && (
                <div
                  className="border p-5"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                    Dados para pagamento via PIX (manual)
                  </p>
                  <div className="mt-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <p className="font-mono text-sm font-semibold select-all">
                        {settings.pixKey || 'Chave não configurada'}
                      </p>
                      <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>
                        Titular: {settings.pixHolder} · Valor:{' '}
                        <span className="font-mono tabular-nums">
                          {formatCurrency(completedOrder.total)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy(settings.pixKey, 'pix')}
                      className="inline-flex h-9 items-center justify-center gap-2 border px-4 text-xs font-semibold uppercase tracking-wider whitespace-nowrap cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
                    >
                      {copiedPix ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedPix ? 'Copiada' : 'Copiar chave'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="border" style={{ borderColor: 'var(--border)' }}>
                <div
                  className="flex items-center justify-between border-b px-4 py-2.5 text-xs"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                >
                  <span className="font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                    Resumo para WhatsApp
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(whatsappMessage, 'msg')}
                    className="inline-flex items-center gap-1.5 font-medium underline cursor-pointer"
                  >
                    {copiedMsg ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedMsg ? 'Copiado' : 'Copiar texto'}</span>
                  </button>
                </div>
                <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed">
                  {whatsappMessage}
                </pre>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-sheen inline-flex h-12 flex-1 items-center justify-center gap-2 px-6 text-xs font-semibold uppercase tracking-[0.14em]"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  <span>Enviar pedido no WhatsApp</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
                <button
                  type="button"
                  onClick={handleClose}
                  className="h-12 border px-6 text-xs font-semibold uppercase tracking-wider cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
                >
                  Voltar à loja
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
