import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Lock,
  MessageCircle,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { Order, StoreSettings } from '../types/store';
import {
  buildOrderWhatsAppMessage,
  buildWhatsAppUrl,
  formatCurrency,
} from '../utils/format';
import {
  generatePixBrCode,
  generatePixQrDataUrl,
  isPixKeyConfigured,
} from '../utils/pix';

interface PixPaymentOverlayProps {
  order: Order | null;
  settings: StoreSettings;
  onComplete: () => void;
  onShowToast: (msg: string) => void;
}

export function PixPaymentOverlay({
  order,
  settings,
  onComplete,
  onShowToast,
}: PixPaymentOverlayProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [paidChecked, setPaidChecked] = useState(false);
  const [paidVerified, setPaidVerified] = useState(false);
  const [whatsappOpened, setWhatsappOpened] = useState(false);
  const [lockNotice, setLockNotice] = useState(false);

  const pixReady = isPixKeyConfigured(settings.pixKey);

  // Extract merchant city from store origin address (fallback FRUTAL)
  const merchantCity = useMemo(() => {
    const match = (settings.originAddress || '').match(/,\s*([^,\-]+)\s*-\s*[A-Z]{2}/i);
    return match?.[1]?.trim() || 'FRUTAL';
  }, [settings.originAddress]);

  const brCode = useMemo(() => {
    if (!order || !pixReady) return '';
    try {
      return generatePixBrCode({
        pixKey: settings.pixKey,
        merchantName: settings.pixHolder || settings.storeName || 'NOIR STUDIO',
        merchantCity,
        amount: order.total,
        txid: `${settings.storeName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) || 'PED'}${order.number}`,
        description: `Pedido ${order.number}`,
      });
    } catch {
      return '';
    }
  }, [order, pixReady, settings.pixKey, settings.pixHolder, settings.storeName, merchantCity]);

  // Reset confirmation flags when a new order opens
  useEffect(() => {
    setPaidChecked(false);
    setPaidVerified(false);
    setWhatsappOpened(false);
    setCopiedCode(false);
    setCopiedKey(false);
    setLockNotice(false);
  }, [order?.id]);

  // Generate real scannable QR Code image locally
  useEffect(() => {
    if (!brCode) {
      setQrDataUrl('');
      setQrError(null);
      return;
    }
    let cancelled = false;
    setQrLoading(true);
    setQrError(null);
    generatePixQrDataUrl(brCode)
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrError('Não foi possível desenhar o QR Code. Use o código Copia e Cola abaixo.');
      })
      .finally(() => {
        if (!cancelled) setQrLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [brCode]);

  // Strictly block ESC key & body scroll while locked Pix screen is active
  useEffect(() => {
    if (!order) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setLockNotice(true);
        setTimeout(() => setLockNotice(false), 3200);
      }
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!paidVerified || !whatsappOpened) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('beforeunload', onBeforeUnload);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.body.style.overflow = '';
    };
  }, [order, paidVerified, whatsappOpened]);

  if (!order) return null;

  const whatsappMessage = buildOrderWhatsAppMessage(order, settings, {
    pixPaidConfirmed: paidVerified,
  });
  const whatsappUrl = buildWhatsAppUrl(settings.whatsapp, whatsappMessage);

  const handleCopy = async (text: string, kind: 'code' | 'key') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'code') {
        setCopiedCode(true);
        onShowToast('Código Pix Copia e Cola copiado!');
        setTimeout(() => setCopiedCode(false), 2600);
      } else {
        setCopiedKey(true);
        onShowToast('Chave Pix copiada!');
        setTimeout(() => setCopiedKey(false), 2600);
      }
    } catch {
      onShowToast('Selecione e copie o código manualmente.');
    }
  };

  const handleBlockedBackdropClick = () => {
    if (!paidVerified || !whatsappOpened) {
      setLockNotice(true);
      setTimeout(() => setLockNotice(false), 3200);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-[#0c0b0a]/95 p-3 backdrop-blur-md sm:items-center sm:p-6 animate-fade-in"
      onClick={handleBlockedBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-label={`Pagamento Pix do pedido #${order.number}`}
    >
      <div
        className="animate-modal-reveal relative my-auto w-full max-w-xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg)',
          borderColor: 'var(--border-strong)',
          color: 'var(--fg)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Locked Bar (NO close X button) */}
        <div
          className="flex items-center justify-between gap-3 border-b px-5 py-3.5 sm:px-7"
          style={{
            backgroundColor: '#11100e',
            borderColor: 'rgba(255,255,255,0.12)',
            color: '#faf9f7',
          }}
        >
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>
              {paidVerified ? 'Pagamento confirmado' : 'Pagamento Pix obrigatório'}
            </span>
          </div>
          <span className="font-mono text-xs tabular-nums text-white/75">
            Pedido #{order.number}
          </span>
        </div>

        {/* Dynamic gentle reminder if customer tries to press ESC / click outside */}
        {lockNotice && (
          <div
            className="border-b px-5 py-2.5 text-xs font-medium animate-fade-in sm:px-7"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--fg)',
            }}
            role="alert"
          >
            {!paidVerified
              ? 'Conclua e confirme o pagamento Pix abaixo para liberar o WhatsApp e a saída desta tela.'
              : 'Envie o comprovante no WhatsApp da loja para liberar a saída desta tela.'}
          </div>
        )}

        <div className="p-5 sm:p-7">
          {/* Amount Hero */}
          <div className="flex flex-col items-center text-center">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em]" style={{ color: 'var(--muted)' }}>
              {settings.storeName} ·{' '}
              {order.fulfillmentType === 'retirada' ? 'Retirada grátis' : 'Envio Correios'}
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-semibold sm:text-[26px]">
              {paidVerified
                ? 'Agora envie seu comprovante no WhatsApp'
                : 'Finalize seu Pix para liberar a conclusão'}
            </h2>
            <p className="mt-2 font-mono text-3xl font-semibold tabular-nums sm:text-4xl">
              {formatCurrency(order.total)}
            </p>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              {paidVerified
                ? 'Clique no botão abaixo para abrir o WhatsApp da loja com os dados do pedido e anexar o comprovante do Pix.'
                : 'O envio no WhatsApp e a saída desta tela permanecem bloqueados até você realizar o pagamento Pix e confirmá-lo abaixo.'}
            </p>
          </div>

          {/* QR Code + BR Code Box */}
          {pixReady && brCode ? (
            <div className="mt-6 space-y-4">
              <div
                className="flex flex-col items-center justify-center gap-4 border p-5 sm:flex-row sm:items-center sm:gap-6"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <div className="flex h-[180px] w-[180px] shrink-0 items-center justify-center border border-black/10 bg-white p-2">
                  {qrLoading ? (
                    <Loader2 className="h-6 w-6 animate-spin text-black/50" />
                  ) : qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR Code Pix do pedido #${order.number}`}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <QrCode className="h-10 w-10 text-black/40" />
                  )}
                </div>

                <div className="w-full space-y-2 text-center sm:text-left">
                  <p className="text-xs font-semibold uppercase tracking-wider">
                    Como pagar
                  </p>
                  <ol className="space-y-1.5 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                    <li>1. Abra o app do seu banco e acesse a área Pix.</li>
                    <li>2. Escaneie o QR Code ou cole o código Copia e Cola.</li>
                    <li>3. Confira o beneficiário e o valor exato antes de confirmar.</li>
                  </ol>
                  <div className="pt-1 text-[11px]" style={{ color: 'var(--fg)' }}>
                    <span style={{ color: 'var(--muted)' }}>Beneficiário: </span>
                    <span className="font-medium">{settings.pixHolder || settings.storeName}</span>
                  </div>
                  {qrError && (
                    <p className="text-[11px] font-medium" style={{ color: 'var(--fg)' }}>
                      {qrError}
                    </p>
                  )}
                </div>
              </div>

              {/* Copia e Cola field */}
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                  Pix Copia e Cola (valor exato já incluso)
                </p>
                <div
                  className="border p-3 font-mono text-[11px] leading-relaxed break-all select-all"
                  style={{
                    backgroundColor: 'var(--surface-elevated)',
                    borderColor: 'var(--border)',
                    color: 'var(--fg)',
                  }}
                >
                  {brCode}
                </div>

                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy(brCode, 'code')}
                    className="btn-sheen inline-flex h-11 items-center justify-center gap-2 px-4 text-xs font-semibold uppercase tracking-[0.12em] cursor-pointer focus-ring"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    {copiedCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    <span>{copiedCode ? 'Código copiado!' : 'Copiar código Pix'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopy(settings.pixKey, 'key')}
                    className="inline-flex h-11 items-center justify-center gap-2 border px-4 text-xs font-semibold uppercase tracking-wider cursor-pointer focus-ring"
                    style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
                  >
                    {copiedKey ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    <span>{copiedKey ? 'Chave copiada' : 'Copiar só a chave'}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div
              className="mt-6 space-y-3 border p-4 text-xs leading-relaxed"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">Chave Pix da loja ainda não cadastrada.</p>
                  <p className="mt-1" style={{ color: 'var(--muted)' }}>
                    Assim que a loja cadastrar a chave Pix em <strong>Área do lojista → Configurações</strong>,
                    o QR Code e o código Pix Copia e Cola reais serão gerados automaticamente aqui.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onComplete}
                className="h-9 border px-4 text-[11px] font-semibold uppercase tracking-wider cursor-pointer"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
              >
                Fechar e voltar à loja
              </button>
            </div>
          )}

          {/* STRICT 2-STEP GATE: WhatsApp & Exit are HIDDEN until payment is explicitly confirmed */}
          {pixReady && brCode && (
            <div
              className="mt-6 border-t pt-5"
              style={{ borderColor: 'var(--border)' }}
            >
              {!paidVerified ? (
                <div className="space-y-3">
                  <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed select-none">
                    <input
                      type="checkbox"
                      checked={paidChecked}
                      onChange={(e) => setPaidChecked(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-current"
                    />
                    <span>
                      <strong>Já realizei a transferência Pix</strong> de{' '}
                      <span className="font-mono font-semibold">{formatCurrency(order.total)}</span>{' '}
                      no aplicativo do meu banco.
                    </span>
                  </label>

                  {paidChecked ? (
                    <div
                      className="border p-4 space-y-3 animate-fade-in"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
                    >
                      <p className="text-xs leading-relaxed">
                        Confirma que o pagamento para{' '}
                        <strong>{settings.pixHolder || settings.storeName}</strong> foi concluído?
                        A loja conferirá o comprovante no WhatsApp antes de liberar o pedido.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setPaidVerified(true);
                          onShowToast('Pagamento confirmado! Agora envie o comprovante no WhatsApp.');
                        }}
                        className="btn-sheen flex h-11 w-full items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer focus-ring"
                        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                      >
                        <Check className="h-4 w-4" />
                        <span>Sim, já paguei — liberar WhatsApp</span>
                      </button>
                    </div>
                  ) : (
                    <div
                      className="flex items-center gap-2.5 border p-3.5 text-xs"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border)',
                        color: 'var(--muted)',
                      }}
                    >
                      <Lock className="h-4 w-4 shrink-0" />
                      <span>
                        O botão do WhatsApp e a saída desta tela estão bloqueados até você
                        concluir e confirmar o pagamento Pix.
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3 animate-fade-in">
                  <div
                    className="flex items-center gap-2 border p-3 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    <Check className="h-4 w-4 shrink-0" />
                    <span>
                      Pagamento informado pelo cliente. Envie o comprovante no WhatsApp da loja
                      para liberar a saída e iniciar o preparo.
                    </span>
                  </div>

                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setWhatsappOpened(true)}
                      className="btn-sheen inline-flex h-12 flex-1 items-center justify-center gap-2 px-5 text-xs font-semibold uppercase tracking-[0.12em]"
                      style={{
                        backgroundColor: '#11100e',
                        color: '#faf9f7',
                      }}
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Enviar comprovante no WhatsApp</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>

                    <button
                      type="button"
                      disabled={!whatsappOpened}
                      onClick={onComplete}
                      className="h-12 border px-5 text-xs font-semibold uppercase tracking-wider transition-opacity disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer focus-ring whitespace-nowrap"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
                    >
                      Concluir e sair
                    </button>
                  </div>

                  {!whatsappOpened && (
                    <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                      Clique em <strong>Enviar comprovante no WhatsApp</strong> para habilitar o
                      botão <strong>Concluir e sair</strong>.
                    </p>
                  )}
                </div>
              )}

              <div className="mt-4 flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--muted)' }}>
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>Pedido #{order.number} salvo com segurança em Meus pedidos</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
