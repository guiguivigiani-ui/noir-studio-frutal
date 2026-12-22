import React, { useRef, useState } from 'react';
import { Heart, ImageOff } from 'lucide-react';
import { Product } from '../types/store';
import {
  formatCurrency,
  getDiscountPercent,
  getEffectivePrice,
  getSizeStock,
  getTotalStock,
  hasDiscount,
} from '../utils/format';

interface ProductCardProps {
  product: Product;
  isFavorite: boolean;
  onToggleFavorite: (productId: string) => void;
  onOpen: (product: Product) => void;
  onQuickAdd: (product: Product, size: string) => void;
}

export function ProductCard({
  product,
  isFavorite,
  onToggleFavorite,
  onOpen,
  onQuickAdd,
}: ProductCardProps) {
  const [imgError, setImgError] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  const frameRef = useRef<HTMLDivElement | null>(null);

  const totalStock = getTotalStock(product);
  const soldOut = totalStock === 0;
  const discounted = hasDiscount(product);
  const discountPct = getDiscountPercent(product);
  const effectivePrice = getEffectivePrice(product);

  let sealText: string | null = null;
  if (soldOut) {
    sealText = 'Esgotado';
  } else if (discounted) {
    sealText = `-${discountPct}%`;
  } else if (product.isNew) {
    sealText = 'Novo';
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 4.5,
      ry: (px - 0.5) * 5.5,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  return (
    <article
      className="group flex flex-col"
      style={{ perspective: '950px' }}
    >
      {/* Interactive Image Frame with subtle 3D hover tilt, sheen & quick-size buy */}
      <div
        ref={frameRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="lux-card-frame relative aspect-[3/4] w-full overflow-hidden border cursor-pointer"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          transform: tilt.active
            ? `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(-3px)`
            : 'rotateX(0deg) rotateY(0deg) translateY(0px)',
        }}
        onClick={() => onOpen(product)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen(product);
          }
        }}
        aria-label={`Ver detalhes de ${product.name}`}
      >
        {product.image && !imgError ? (
          <img
            src={product.image}
            alt={product.name}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className={`h-full w-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.05] ${
              soldOut ? 'opacity-45 grayscale' : ''
            }`}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center">
            <ImageOff className="h-6 w-6 opacity-40" style={{ color: 'var(--muted)' }} />
            <span className="font-mono text-xs" style={{ color: 'var(--muted)' }}>
              {product.sku}
            </span>
          </div>
        )}

        {/* Mouse-reactive soft glass highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: tilt.active ? 0.4 : 0,
            background: `radial-gradient(280px circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.55), transparent 65%)`,
          }}
        />

        {/* Single crisp seal */}
        {sealText && (
          <span
            className="absolute left-3 top-3 border px-2 py-1 font-mono text-[10px] font-semibold tracking-wider uppercase"
            style={{
              backgroundColor: soldOut ? '#11100e' : 'rgba(255,255,255,0.92)',
              color: soldOut ? '#faf9f7' : '#11100e',
              borderColor: soldOut ? '#11100e' : 'rgba(17,16,14,0.14)',
            }}
          >
            {sealText}
          </span>
        )}

        {/* Favorite Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(product.id);
          }}
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center border bg-white/90 text-[#11100e] backdrop-blur-sm transition-transform duration-200 hover:scale-105 hover:bg-white cursor-pointer focus-ring"
          style={{ borderColor: 'rgba(17,16,14,0.14)' }}
          aria-label={isFavorite ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
        >
          <Heart
            className="h-4 w-4"
            strokeWidth={1.75}
            fill={isFavorite ? 'currentColor' : 'none'}
          />
        </button>

        {/* Interactive Quick-Size Selector Bar (desktop hover) */}
        {!soldOut && product.sizes.length > 0 && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 hidden translate-y-full border-t border-black/10 bg-[#faf9f7]/95 px-3 py-2.5 backdrop-blur-md transition-transform duration-300 ease-out sm:block group-hover:translate-y-0"
          >
            <p className="mb-1.5 text-center font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-[#615a52]">
              Adicionar rápido
            </p>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {product.sizes.map((sz) => {
                const available = getSizeStock(product, sz) > 0;
                return (
                  <button
                    key={sz}
                    type="button"
                    disabled={!available}
                    onClick={() => onQuickAdd(product, sz)}
                    className={`h-7 min-w-[34px] border px-2 font-mono text-[10px] font-semibold transition-colors ${
                      available
                        ? 'border-[#11100e]/20 bg-white text-[#11100e] hover:bg-[#11100e] hover:text-[#faf9f7] cursor-pointer'
                        : 'border-black/10 text-black/30 line-through cursor-not-allowed'
                    }`}
                    aria-label={
                      available
                        ? `Adicionar ${product.name} tamanho ${sz} à sacola`
                        : `Tamanho ${sz} esgotado`
                    }
                  >
                    {sz}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Clean unboxed metadata */}
      <div className="flex flex-1 flex-col pt-3.5">
        <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--muted)' }}>
          <span className="uppercase tracking-wider truncate">{product.category}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono shrink-0">{product.sku}</span>
        </div>

        <button
          type="button"
          onClick={() => onOpen(product)}
          className="mt-1 text-left font-display text-base font-medium leading-snug hover:underline cursor-pointer focus-ring"
          style={{ color: 'var(--fg)' }}
        >
          {product.name}
        </button>

        <div className="mt-auto flex items-baseline justify-between gap-2 pt-2.5">
          <div className="flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-[15px] font-semibold" style={{ color: 'var(--fg)' }}>
              {formatCurrency(effectivePrice)}
            </span>
            {discounted && (
              <span className="text-xs line-through" style={{ color: 'var(--muted)' }}>
                {formatCurrency(product.price)}
              </span>
            )}
          </div>

          <span className="font-mono text-[11px]" style={{ color: 'var(--muted)' }}>
            {soldOut ? 'Esgotado' : `${totalStock} un.`}
          </span>
        </div>

        {/* Color indicator swatches */}
        {product.colors.length > 0 && (
          <div className="mt-2.5 flex items-center gap-1.5">
            {product.colors.map((c) => (
              <span
                key={c.name}
                title={c.name}
                className="h-2.5 w-2.5 border"
                style={{
                  backgroundColor: c.hex,
                  borderColor: 'var(--border-strong)',
                }}
              />
            ))}
            <span className="ml-1 text-[11px]" style={{ color: 'var(--muted)' }}>
              {product.colors.length === 1 ? product.colors[0].name : `${product.colors.length} cores`}
            </span>
          </div>
        )}
      </div>
    </article>
  );
}
