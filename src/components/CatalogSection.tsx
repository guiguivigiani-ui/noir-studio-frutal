import React, { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { Product, SortOption } from '../types/store';
import { getEffectivePrice, getSizeStock, hasDiscount } from '../utils/format';
import { useStore } from '../context/StoreContext';
import { ProductCard } from './ProductCard';
import { QuickNavKey } from './Header';

interface CatalogSectionProps {
  activeNav: QuickNavKey;
  category: string;
  onChangeNav: (nav: QuickNavKey) => void;
  onChangeCategory: (category: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product, size: string) => void;
}

export function CatalogSection({
  activeNav,
  category,
  onChangeNav,
  onChangeCategory,
  onSelectProduct,
  onQuickAdd,
}: CatalogSectionProps) {
  const { products, categories, favorites, toggleFavorite, isFavorite } = useStore();

  const [search, setSearch] = useState('');
  const [sizeFilter, setSizeFilter] = useState<string>('Todos');
  const [colorFilter, setColorFilter] = useState<string>('Todas');
  const [priceRange, setPriceRange] = useState<string>('todos');
  const [promoOnly, setPromoOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('novidades');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const visibleCategoryTabs = useMemo(() => {
    const active = categories
      .filter((c) => c.active && !c.isSpecial)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
    const names = active.map((c) => c.name);
    // Include any product category not yet registered in categories list
    products.forEach((p) => {
      if (p.category && !names.includes(p.category)) {
        names.push(p.category);
      }
    });
    return ['Todas', ...names];
  }, [categories, products]);

  const allSizes = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => p.sizes.forEach((s) => set.add(s)));
    const order = ['PP', 'P', 'M', 'G', 'GG', '34', '36', '38', '40', '42', '44', 'Único'];
    return Array.from(set).sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  }, [products]);

  const allColors = useMemo(() => {
    const map = new Map<string, string>();
    products.forEach((p) =>
      p.colors.forEach((c) => {
        if (!map.has(c.name)) map.set(c.name, c.hex);
      })
    );
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();

    const list = products.filter((p) => {
      if (activeNav === 'favoritos' && !favorites.includes(p.id)) return false;
      if (activeNav === 'novidades' && !p.isNew) return false;
      if (activeNav === 'promocoes' && !hasDiscount(p)) return false;
      if (promoOnly && !hasDiscount(p)) return false;
      if (category !== 'Todas' && p.category.toLowerCase() !== category.toLowerCase()) return false;

      if (q) {
        const hay = `${p.name} ${p.sku} ${p.category} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (sizeFilter !== 'Todos') {
        if (!p.sizes.includes(sizeFilter) || getSizeStock(p, sizeFilter) <= 0) return false;
      }

      if (colorFilter !== 'Todas') {
        if (!p.colors.some((c) => c.name === colorFilter)) return false;
      }

      const eff = getEffectivePrice(p);
      if (priceRange === 'ate250' && eff > 250) return false;
      if (priceRange === '250a500' && (eff < 250 || eff > 500)) return false;
      if (priceRange === 'acima500' && eff <= 500) return false;

      return true;
    });

    const sorted = [...list];
    switch (sortBy) {
      case 'novidades':
        sorted.sort((a, b) => b.createdAt - a.createdAt);
        break;
      case 'mais_vendidos':
        sorted.sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0));
        break;
      case 'menor_preco':
        sorted.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
        break;
      case 'maior_preco':
        sorted.sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
        break;
    }
    return sorted;
  }, [
    products,
    favorites,
    activeNav,
    promoOnly,
    category,
    search,
    sizeFilter,
    colorFilter,
    priceRange,
    sortBy,
  ]);

  const activeFilterCount =
    (category !== 'Todas' ? 1 : 0) +
    (sizeFilter !== 'Todos' ? 1 : 0) +
    (colorFilter !== 'Todas' ? 1 : 0) +
    (priceRange !== 'todos' ? 1 : 0) +
    (promoOnly ? 1 : 0) +
    (search.trim() ? 1 : 0);

  const clearAllFilters = () => {
    setSearch('');
    onChangeCategory('Todas');
    setSizeFilter('Todos');
    setColorFilter('Todas');
    setPriceRange('todos');
    setPromoOnly(false);
    onChangeNav('vitrine');
  };

  const sectionTitle =
    activeNav === 'favoritos'
      ? 'Favoritos'
      : activeNav === 'novidades'
      ? 'Lançamentos'
      : activeNav === 'promocoes'
      ? 'Promoções'
      : category !== 'Todas'
      ? category
      : 'Coleção';

  return (
    <section
      id="vitrine"
      className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 sm:py-16 lg:px-12"
    >
      {/* Header row */}
      <div
        className="flex flex-col justify-between gap-4 border-b pb-6 sm:flex-row sm:items-end"
        style={{ borderColor: 'var(--border)' }}
      >
        <div>
          <h2
            className="font-display text-2xl font-semibold tracking-tight sm:text-3xl"
            style={{ color: 'var(--fg)' }}
          >
            {sectionTitle}
          </h2>
          <p className="mt-1 font-mono text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
            {filteredProducts.length}{' '}
            {filteredProducts.length === 1 ? 'peça encontrada' : 'peças encontradas'}
          </p>
        </div>

        {/* Search + Sort + Filter toggle */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar peça ou código..."
              aria-label="Buscar peça"
              className="h-10 w-full border pl-9 pr-8 text-sm outline-none transition-colors focus-ring"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--fg)',
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                style={{ color: 'var(--muted)' }}
                aria-label="Limpar busca"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            className="inline-flex h-10 items-center gap-2 border px-3.5 text-xs font-semibold uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer focus-ring"
            style={{
              backgroundColor:
                filtersOpen || activeFilterCount > 0 ? 'var(--accent)' : 'var(--surface)',
              color:
                filtersOpen || activeFilterCount > 0 ? 'var(--accent-fg)' : 'var(--fg)',
              borderColor:
                filtersOpen || activeFilterCount > 0 ? 'var(--accent)' : 'var(--border)',
            }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filtros{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Ordenar peças"
            className="h-10 border px-3 text-xs font-medium uppercase tracking-wider outline-none cursor-pointer focus-ring"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--fg)',
            }}
          >
            <option value="novidades">Lançamentos</option>
            <option value="mais_vendidos">Mais vendidos</option>
            <option value="menor_preco">Menor preço</option>
            <option value="maior_preco">Maior preço</option>
          </select>
        </div>
      </div>

      {/* Scrollable category tabs */}
      <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Categorias"
        >
          {visibleCategoryTabs.map((cat) => {
            const active = category === cat && activeNav === 'vitrine';
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onChangeNav('vitrine');
                  onChangeCategory(cat);
                }}
                className="h-9 border px-3.5 text-[11px] font-medium uppercase tracking-wider whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer focus-ring hover:border-[var(--border-strong)]"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'transparent',
                  color: active ? 'var(--accent-fg)' : 'var(--muted)',
                  borderColor: active ? 'var(--accent)' : 'var(--border)',
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <label
          className="inline-flex shrink-0 items-center gap-2 text-[11px] font-medium uppercase tracking-wider cursor-pointer select-none"
          style={{ color: 'var(--fg)' }}
        >
          <input
            type="checkbox"
            checked={promoOnly || activeNav === 'promocoes'}
            onChange={(e) => {
              if (activeNav === 'promocoes') {
                onChangeNav('vitrine');
                setPromoOnly(false);
              } else {
                setPromoOnly(e.target.checked);
              }
            }}
            className="h-4 w-4 accent-current"
          />
          <span>Somente promoções</span>
        </label>
      </div>

      {/* Expandable detailed filter panel */}
      {filtersOpen && (
        <div
          className="mt-5 grid grid-cols-1 gap-6 border p-5 sm:grid-cols-3 lg:grid-cols-4 animate-fade-in"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          <div>
            <p
              className="mb-2.5 text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--muted)' }}
            >
              Tamanho em estoque
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSizeFilter('Todos')}
                className="h-8 border px-2.5 font-mono text-xs cursor-pointer"
                style={{
                  backgroundColor: sizeFilter === 'Todos' ? 'var(--accent)' : 'transparent',
                  color: sizeFilter === 'Todos' ? 'var(--accent-fg)' : 'var(--fg)',
                  borderColor: sizeFilter === 'Todos' ? 'var(--accent)' : 'var(--border)',
                }}
              >
                Todos
              </button>
              {allSizes.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setSizeFilter(sz)}
                  className="h-8 border px-2.5 font-mono text-xs cursor-pointer"
                  style={{
                    backgroundColor: sizeFilter === sz ? 'var(--accent)' : 'transparent',
                    color: sizeFilter === sz ? 'var(--accent-fg)' : 'var(--fg)',
                    borderColor: sizeFilter === sz ? 'var(--accent)' : 'var(--border)',
                  }}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p
              className="mb-2.5 text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--muted)' }}
            >
              Cor
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setColorFilter('Todas')}
                className="h-8 border px-2.5 text-xs cursor-pointer"
                style={{
                  backgroundColor: colorFilter === 'Todas' ? 'var(--accent)' : 'transparent',
                  color: colorFilter === 'Todas' ? 'var(--accent-fg)' : 'var(--fg)',
                  borderColor: colorFilter === 'Todas' ? 'var(--accent)' : 'var(--border)',
                }}
              >
                Todas
              </button>
              {allColors.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => setColorFilter(c.name)}
                  className="inline-flex h-8 items-center gap-1.5 border px-2.5 text-xs cursor-pointer"
                  style={{
                    backgroundColor: colorFilter === c.name ? 'var(--accent)' : 'transparent',
                    color: colorFilter === c.name ? 'var(--accent-fg)' : 'var(--fg)',
                    borderColor: colorFilter === c.name ? 'var(--accent)' : 'var(--border)',
                  }}
                >
                  <span
                    className="h-2.5 w-2.5 border"
                    style={{ backgroundColor: c.hex, borderColor: 'var(--border-strong)' }}
                  />
                  <span>{c.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p
              className="mb-2.5 text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--muted)' }}
            >
              Faixa de preço
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'todos', label: 'Qualquer' },
                { key: 'ate250', label: 'Até R$ 250' },
                { key: '250a500', label: 'R$ 250 – 500' },
                { key: 'acima500', label: 'Acima de R$ 500' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setPriceRange(opt.key)}
                  className="h-8 border px-2.5 text-xs cursor-pointer"
                  style={{
                    backgroundColor: priceRange === opt.key ? 'var(--accent)' : 'transparent',
                    color: priceRange === opt.key ? 'var(--accent-fg)' : 'var(--fg)',
                    borderColor: priceRange === opt.key ? 'var(--accent)' : 'var(--border)',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-end sm:col-span-3 lg:col-span-1 lg:justify-end">
            <button
              type="button"
              onClick={clearAllFilters}
              className="h-9 border px-4 text-xs font-semibold uppercase tracking-wider cursor-pointer focus-ring"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
            >
              Limpar filtros
            </button>
          </div>
        </div>
      )}

      {(activeFilterCount > 0 || activeNav !== 'vitrine') && !filtersOpen && (
        <div
          className="mt-4 flex flex-wrap items-center gap-3 text-xs"
          style={{ color: 'var(--muted)' }}
        >
          <span>Filtros ativos.</span>
          <button
            type="button"
            onClick={clearAllFilters}
            className="underline cursor-pointer"
            style={{ color: 'var(--fg)' }}
          >
            Mostrar todas as peças
          </button>
        </div>
      )}

      {/* Product Grid */}
      {filteredProducts.length > 0 ? (
        <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {filteredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isFavorite={isFavorite(product.id)}
              onToggleFavorite={toggleFavorite}
              onOpen={onSelectProduct}
              onQuickAdd={onQuickAdd}
            />
          ))}
        </div>
      ) : (
        <div
          className="mt-10 flex flex-col items-center justify-center border px-6 py-16 text-center"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          <p className="font-display text-lg font-medium" style={{ color: 'var(--fg)' }}>
            {products.length === 0
              ? 'Nova coleção em breve.'
              : activeNav === 'favoritos'
              ? 'Nenhuma peça nos favoritos ainda.'
              : 'Nenhuma peça encontrada nesta categoria ou filtro.'}
          </p>
          <p className="mt-2 max-w-md text-sm" style={{ color: 'var(--muted)' }}>
            {products.length === 0
              ? 'A vitrine está sendo atualizada com novas peças. Volte em instantes.'
              : activeNav === 'favoritos'
              ? 'Toque no ícone de coração em qualquer peça para salvar aqui.'
              : 'Tente remover algum filtro ou explorar outra categoria.'}
          </p>
          {products.length > 0 && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="mt-6 h-10 border px-5 text-xs font-semibold uppercase tracking-wider cursor-pointer focus-ring"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
                borderColor: 'var(--accent)',
              }}
            >
              Ver vitrine completa
            </button>
          )}
        </div>
      )}
    </section>
  );
}
