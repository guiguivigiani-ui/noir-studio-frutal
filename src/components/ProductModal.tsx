import React, { useEffect, useState } from 'react';
import {
  Heart,
  ImageOff,
  MapPin,
  Maximize2,
  Minus,
  Plus,
  Ruler,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { Product } from '../types/store';
import {
  SIZE_GUIDE_ACCESSORIES,
  SIZE_GUIDE_APPAREL,
  SIZE_GUIDE_TROUSERS,
} from '../data/seed';
import {
  formatCurrency,
  getDiscountPercent,
  getEffectivePrice,
  getSizeStock,
  getTotalStock,
  hasDiscount,
} from '../utils/format';
import { useStore } from '../context/StoreContext';

interface ProductModalProps {
  product: Product | null;
  onClose: () => void;
  onAddedToCart: () => void;
}

export function ProductModal({ product, onClose, onAddedToCart }: ProductModalProps) {
  const { addToCart, isFavorite, toggleFavorite } = useStore();
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedColorIndex, setSelectedColorIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [showGuide, setShowGuide] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);
  const [fullscreenImg, setFullscreenImg] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50, active: false });

  useEffect(() => {
    if (!product) return;
    const firstInStock = product.sizes.find((s) => getSizeStock(product, s) > 0) || product.sizes[0] || '';
    setSelectedSize(firstInStock);
    setSelectedColorIndex(0);
    setQuantity(1);
    setShowGuide(false);
    setFeedback(null);
    setImgError(false);
    setFullscreenImg(false);
    setZoomOrigin({ x: 50, y: 50, active: false });
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (fullscreenImg) {
          setFullscreenImg(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [product, fullscreenImg, onClose]);

  if (!product) return null;

  const totalStock = getTotalStock(product);
  const soldOut = totalStock === 0;
  const currentSizeStock = selectedSize ? getSizeStock(product, selectedSize) : 0;
  const selectedColor = product.colors[selectedColorIndex] || { name: 'Padrão', hex: '#1a1a1a' };
  const effectivePrice = getEffectivePrice(product);
  const discounted = hasDiscount(product);
  const discountPct = getDiscountPercent(product);
  const fav = isFavorite(product.id);

  const handleSizeSelect = (sz: string) => {
    setSelectedSize(sz);
    setFeedback(null);
    const maxForSize = getSizeStock(product, sz);
    setQuantity(maxForSize > 0 ? Math.min(quantity, maxForSize) : 1);
  };

  const handleAdd = () => {
    if (!selectedSize || currentSizeStock <= 0) {
      setFeedback('Selecione um tamanho disponível.');
      return;
    }
    const res = addToCart(product, selectedSize, selectedColor.name, selectedColor.hex, quantity);
    if (!res.ok) {
      setFeedback(res.message);
      return;
    }
    onClose();
    onAddedToCart();
  };

  const handleImageMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomOrigin({ x, y, active: true });
  };

  const isTrousers = product.category.toLowerCase().includes('calça');
  const isAccessory = product.category.toLowerCase().includes('acessór');

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/78 p-0 backdrop-blur-sm sm:items-center sm:p-5 animate-fade-in"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label={product.name}
      >
        {/* Fixed-height shell with explicit min-h-0 columns so scrolling & buy button NEVER get clipped */}
        <div
          className="animate-modal-reveal relative flex h-[92dvh] max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden border sm:h-[86dvh] sm:max-h-[780px] lg:grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border)',
            color: 'var(--fg)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Close button anchored cleanly */}
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 z-30 flex h-10 w-10 items-center justify-center border backdrop-blur-md transition-transform hover:scale-105 cursor-pointer focus-ring sm:right-4 sm:top-4"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--bg) 90%, transparent)',
              borderColor: 'var(--border)',
              color: 'var(--fg)',
            }}
            aria-label="Fechar detalhes da peça"
          >
            <X className="h-4 w-4" />
          </button>

          {/* DESKTOP Left Gallery (fixed inside grid height, interactive lens zoom) */}
          <div
            onMouseMove={handleImageMove}
            onMouseLeave={() => setZoomOrigin((z) => ({ ...z, active: false }))}
            className="group relative hidden min-h-0 overflow-hidden border-r lg:block"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            {product.image && !imgError ? (
              <>
                <img
                  src={product.image}
                  alt={product.name}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className={`h-full w-full object-cover object-top transition-transform duration-300 ease-out ${
                    soldOut ? 'opacity-50 grayscale' : ''
                  }`}
                  style={{
                    transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                    transform: zoomOrigin.active ? 'scale(1.65)' : 'scale(1)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setFullscreenImg(true)}
                  className="absolute bottom-4 right-4 z-10 inline-flex h-9 items-center gap-1.5 border bg-white/92 px-3 text-[11px] font-medium uppercase tracking-wider text-[#11100e] backdrop-blur-sm transition-all hover:bg-white cursor-pointer focus-ring"
                  style={{ borderColor: 'rgba(17,16,14,0.14)' }}
                  aria-label="Ampliar foto da peça"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Ampliar foto</span>
                </button>
              </>
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2">
                <ImageOff className="h-8 w-8 opacity-40" style={{ color: 'var(--muted)' }} />
                <span className="font-mono text-xs" style={{ color: 'var(--muted)' }}>
                  {product.sku}
                </span>
              </div>
            )}

            {(soldOut || discounted) && (
              <span
                className="absolute left-4 top-4 border px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider"
                style={{
                  backgroundColor: soldOut ? '#11100e' : 'rgba(255,255,255,0.92)',
                  color: soldOut ? '#faf9f7' : '#11100e',
                  borderColor: soldOut ? '#11100e' : 'rgba(17,16,14,0.14)',
                }}
              >
                {soldOut ? 'Esgotado' : `-${discountPct}%`}
              </span>
            )}
          </div>

          {/* Right Column: Scrollable details + ALWAYS-VISIBLE Sticky Buy Footer */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* Scrollable content area */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {/* MOBILE / TABLET compact image inside scroll flow so it never traps scroll or hides the button */}
              <div
                className="relative flex h-[38dvh] max-h-[360px] min-h-[220px] w-full items-center justify-center overflow-hidden border-b lg:hidden"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                {product.image && !imgError ? (
                  <>
                    <img
                      src={product.image}
                      alt={product.name}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => setImgError(true)}
                      onClick={() => setFullscreenImg(true)}
                      className={`h-full w-full object-contain object-center cursor-zoom-in ${
                        soldOut ? 'opacity-50 grayscale' : ''
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setFullscreenImg(true)}
                      className="absolute bottom-3 right-3 inline-flex h-8 items-center gap-1.5 border bg-white/92 px-2.5 text-[10px] font-medium uppercase tracking-wider text-[#11100e] backdrop-blur-sm cursor-pointer"
                      style={{ borderColor: 'rgba(17,16,14,0.14)' }}
                      aria-label="Ver foto ampliada"
                    >
                      <Maximize2 className="h-3 w-3" />
                      <span>Ampliar</span>
                    </button>
                  </>
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2">
                    <ImageOff className="h-8 w-8 opacity-40" style={{ color: 'var(--muted)' }} />
                    <span className="font-mono text-xs" style={{ color: 'var(--muted)' }}>
                      {product.sku}
                    </span>
                  </div>
                )}

                {(soldOut || discounted) && (
                  <span
                    className="absolute left-3 top-3 border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider"
                    style={{
                      backgroundColor: soldOut ? '#11100e' : 'rgba(255,255,255,0.92)',
                      color: soldOut ? '#faf9f7' : '#11100e',
                      borderColor: soldOut ? '#11100e' : 'rgba(17,16,14,0.14)',
                    }}
                  >
                    {soldOut ? 'Esgotado' : `-${discountPct}%`}
                  </span>
                )}
              </div>

              {/* Product Details */}
              <div className="p-5 sm:p-7 lg:p-8 lg:pr-14">
                <div
                  className="flex items-center gap-2 text-[11px] uppercase tracking-wider"
                  style={{ color: 'var(--muted)' }}
                >
                  <span>{product.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{product.sku}</span>
                </div>

                <h2 className="mt-2 font-display text-2xl font-semibold leading-tight sm:text-[28px]">
                  {product.name}
                </h2>

                <div className="mt-3 flex items-baseline gap-3 font-mono tabular-nums">
                  <span className="text-2xl font-semibold">{formatCurrency(effectivePrice)}</span>
                  {discounted && (
                    <span className="text-sm line-through" style={{ color: 'var(--muted)' }}>
                      {formatCurrency(product.price)}
                    </span>
                  )}
                </div>

                <p className="mt-3.5 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
                  {product.description}
                </p>

                {/* Colors */}
                {product.colors.length > 0 && (
                  <div className="mt-6">
                    <p
                      className="text-xs font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--muted)' }}
                    >
                      Cor: <span style={{ color: 'var(--fg)' }}>{selectedColor.name}</span>
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {product.colors.map((c, idx) => {
                        const active = idx === selectedColorIndex;
                        return (
                          <button
                            key={c.name}
                            type="button"
                            onClick={() => setSelectedColorIndex(idx)}
                            className="inline-flex h-9 items-center gap-2 border px-3 text-xs font-medium transition-colors cursor-pointer focus-ring"
                            style={{
                              borderColor: active ? 'var(--accent)' : 'var(--border)',
                              backgroundColor: active ? 'var(--surface-elevated)' : 'transparent',
                              color: 'var(--fg)',
                            }}
                          >
                            <span
                              className="h-3.5 w-3.5 border"
                              style={{ backgroundColor: c.hex, borderColor: 'var(--border-strong)' }}
                            />
                            <span>{c.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Sizes */}
                <div className="mt-6">
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className="text-xs font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--muted)' }}
                    >
                      Tamanho
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowGuide((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs underline cursor-pointer focus-ring"
                      style={{ color: 'var(--fg)' }}
                    >
                      <Ruler className="h-3.5 w-3.5" />
                      <span>{showGuide ? 'Ocultar guia de medidas' : 'Guia de medidas'}</span>
                    </button>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {product.sizes.map((sz) => {
                      const stock = getSizeStock(product, sz);
                      const disabled = stock <= 0;
                      const active = selectedSize === sz;
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => handleSizeSelect(sz)}
                          className={`h-10 min-w-[52px] border px-3 font-mono text-xs font-medium transition-all cursor-pointer focus-ring ${
                            disabled ? 'line-through opacity-45' : ''
                          }`}
                          style={{
                            backgroundColor: active ? 'var(--accent)' : 'transparent',
                            color: active ? 'var(--accent-fg)' : 'var(--fg)',
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                          }}
                        >
                          {sz}
                        </button>
                      );
                    })}
                  </div>

                  <p className="mt-2.5 font-mono text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                    {selectedSize
                      ? currentSizeStock > 1
                        ? `Disponível: ${currentSizeStock} unidades no tamanho ${selectedSize}.`
                        : currentSizeStock === 1
                        ? `Última unidade disponível no tamanho ${selectedSize}.`
                        : `Tamanho ${selectedSize} esgotado no momento.`
                      : 'Selecione um tamanho.'}
                  </p>
                </div>

                {/* Interactive Size Guide */}
                {showGuide && (
                  <div
                    className="mt-4 border p-4 animate-fade-in"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider">
                      Guia de medidas (cm)
                    </p>
                    <div className="overflow-x-auto">
                      {isAccessory ? (
                        <table className="w-full text-left font-mono text-xs tabular-nums">
                          <thead>
                            <tr className="border-b" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
                              <th className="py-1.5 pr-3 font-medium">Tam.</th>
                              <th className="py-1.5 pr-3 font-medium">Largura</th>
                              <th className="py-1.5 pr-3 font-medium">Altura</th>
                              <th className="py-1.5 pr-3 font-medium">Prof.</th>
                              <th className="py-1.5 font-medium">Alça</th>
                            </tr>
                          </thead>
                          <tbody>
                            {SIZE_GUIDE_ACCESSORIES.map((row) => (
                              <tr key={row.size}>
                                <td className="py-2 pr-3 font-semibold">{row.size}</td>
                                <td className="py-2 pr-3">{row.width}</td>
                                <td className="py-2 pr-3">{row.height}</td>
                                <td className="py-2 pr-3">{row.depth}</td>
                                <td className="py-2">{row.strap}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : isTrousers ? (
                        <table className="w-full text-left font-mono text-xs tabular-nums">
                          <thead>
                            <tr className="border-b" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
                              <th className="py-1.5 pr-3 font-medium">Tam.</th>
                              <th className="py-1.5 pr-3 font-medium">Cintura</th>
                              <th className="py-1.5 pr-3 font-medium">Quadril</th>
                              <th className="py-1.5 pr-3 font-medium">Entrepernas</th>
                              <th className="py-1.5 font-medium">Compr.</th>
                            </tr>
                          </thead>
                          <tbody>
                            {SIZE_GUIDE_TROUSERS.map((row) => (
                              <tr key={row.size} className="border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
                                <td className="py-2 pr-3 font-semibold">{row.size}</td>
                                <td className="py-2 pr-3">{row.waist}</td>
                                <td className="py-2 pr-3">{row.hip}</td>
                                <td className="py-2 pr-3">{row.inseam}</td>
                                <td className="py-2">{row.length}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <table className="w-full text-left font-mono text-xs tabular-nums">
                          <thead>
                            <tr className="border-b" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
                              <th className="py-1.5 pr-3 font-medium">Tam.</th>
                              <th className="py-1.5 pr-3 font-medium">Peito</th>
                              <th className="py-1.5 pr-3 font-medium">Cintura</th>
                              <th className="py-1.5 pr-3 font-medium">Quadril</th>
                              <th className="py-1.5 font-medium">Compr.</th>
                            </tr>
                          </thead>
                          <tbody>
                            {SIZE_GUIDE_APPAREL.map((row) => (
                              <tr key={row.size} className="border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
                                <td className="py-2 pr-3 font-semibold">{row.size}</td>
                                <td className="py-2 pr-3">{row.chest}</td>
                                <td className="py-2 pr-3">{row.waist}</td>
                                <td className="py-2 pr-3">{row.hip}</td>
                                <td className="py-2">{row.length}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>
                )}

                {/* Shipping / Pickup clarity */}
                <div
                  className="mt-6 grid grid-cols-1 gap-2.5 border-t pt-5 text-xs sm:grid-cols-2"
                  style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
                >
                  <div className="flex items-start gap-2">
                    <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--fg)' }} />
                    <span>Envio real pelos Correios (PAC e SEDEX) calculado na sacola.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--fg)' }} />
                    <span>Retirada grátis no Centro, Frutal — MG.</span>
                  </div>
                </div>

                {/* Composition */}
                {product.composition && (
                  <div className="mt-5 border-t pt-5" style={{ borderColor: 'var(--border)' }}>
                    <p
                      className="text-xs font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--muted)' }}
                    >
                      Composição e construção
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--fg)' }}>
                      {product.composition}
                    </p>
                  </div>
                )}

                <div
                  className="mt-5 flex items-center gap-2 border-t pt-4 text-[11px]"
                  style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>Pedido registrado na nuvem com acompanhamento em Meus pedidos.</span>
                </div>
              </div>
            </div>

            {/* STICKY BUY BAR — ALWAYS VISIBLE on mobile, tablet, and desktop */}
            <div
              className="shrink-0 border-t px-4 py-3 sm:px-7 sm:py-4 lg:px-8"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              {feedback && (
                <p className="mb-2 text-xs font-medium" style={{ color: 'var(--fg)' }} role="alert">
                  {feedback}
                </p>
              )}

              <div className="flex items-center gap-2.5 sm:gap-3">
                <div
                  className="flex h-12 w-24 shrink-0 items-center justify-between border sm:w-28"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1 || currentSizeStock <= 0}
                    className="flex h-full w-8 items-center justify-center disabled:opacity-30 cursor-pointer sm:w-9"
                    aria-label="Diminuir quantidade"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono text-sm font-medium tabular-nums">
                    {currentSizeStock > 0 ? quantity : 0}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(Math.max(1, currentSizeStock), q + 1))}
                    disabled={quantity >= currentSizeStock || currentSizeStock <= 0}
                    className="flex h-full w-8 items-center justify-center disabled:opacity-30 cursor-pointer sm:w-9"
                    aria-label="Aumentar quantidade"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAdd}
                  disabled={soldOut || currentSizeStock <= 0}
                  className="btn-sheen flex h-12 flex-1 items-center justify-center px-4 text-xs font-semibold uppercase tracking-[0.14em] transition-opacity hover:opacity-92 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer focus-ring whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  {soldOut
                    ? 'Esgotado'
                    : currentSizeStock <= 0
                    ? 'Tamanho esgotado'
                    : 'Adicionar à sacola'}
                </button>

                <button
                  type="button"
                  onClick={() => toggleFavorite(product.id)}
                  className="flex h-12 w-12 shrink-0 items-center justify-center border transition-colors hover:border-[var(--border-strong)] cursor-pointer focus-ring"
                  style={{ borderColor: 'var(--border)', color: 'var(--fg)' }}
                  aria-label={fav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                >
                  <Heart className="h-4 w-4" fill={fav ? 'currentColor' : 'none'} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Clean Fullscreen Photo Lightbox */}
      {fullscreenImg && product.image && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/92 p-4 animate-fade-in"
          onClick={() => setFullscreenImg(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`Foto ampliada de ${product.name}`}
        >
          <button
            type="button"
            onClick={() => setFullscreenImg(false)}
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center border border-white/20 bg-black/60 text-white cursor-pointer"
            aria-label="Fechar ampliação"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={product.image}
            alt={product.name}
            referrerPolicy="no-referrer"
            className="max-h-[90dvh] max-w-[94vw] object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
