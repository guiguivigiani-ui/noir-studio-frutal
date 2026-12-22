import React, { useEffect, useState } from 'react';
import { Heart, Menu, ShoppingBag, User, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export type QuickNavKey = 'vitrine' | 'novidades' | 'promocoes' | 'favoritos';

interface HeaderProps {
  activeNav: QuickNavKey;
  activeCategory: string;
  onSelectNav: (nav: QuickNavKey) => void;
  onSelectCategory: (category: string) => void;
  onOpenCart: () => void;
  onOpenAccount: () => void;
}

export function Header({
  activeNav,
  activeCategory,
  onSelectNav,
  onSelectCategory,
  onOpenCart,
  onOpenAccount,
}: HeaderProps) {
  const { settings, categories, cartCount, favorites, user } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setScrollProgress(0);
        return;
      }
      setScrollProgress(Math.min(1, Math.max(0, window.scrollY / docHeight)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const visibleCategories = categories.filter((c) => c.active);

  const navItems: { key: QuickNavKey; label: string }[] = [
    { key: 'vitrine', label: 'Vitrine' },
    { key: 'novidades', label: 'Lançamentos' },
    { key: 'promocoes', label: 'Promoções' },
    {
      key: 'favoritos',
      label: favorites.length > 0 ? `Favoritos (${favorites.length})` : 'Favoritos',
    },
  ];

  const handleNavClick = (key: QuickNavKey) => {
    onSelectNav(key);
    onSelectCategory('Todas');
    setMobileMenuOpen(false);
    const el = document.getElementById('vitrine');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCategoryClick = (catName: string, isSpecial?: boolean) => {
    setMobileMenuOpen(false);
    if (isSpecial && catName.toLowerCase().includes('lanç')) {
      onSelectNav('novidades');
      onSelectCategory('Todas');
    } else if (isSpecial && catName.toLowerCase().includes('promo')) {
      onSelectNav('promocoes');
      onSelectCategory('Todas');
    } else {
      onSelectNav('vitrine');
      onSelectCategory(catName);
    }
    const el = document.getElementById('vitrine');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <header
      className="glass-panel sticky top-0 z-40 border-b transition-colors"
      style={{
        borderColor: 'var(--border)',
      }}
    >
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-8 lg:px-12">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="#topo"
          onClick={(e) => {
            e.preventDefault();
            onSelectNav('vitrine');
            onSelectCategory('Todas');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="font-display text-base font-bold tracking-[0.2em] uppercase whitespace-nowrap shrink-0 transition-opacity hover:opacity-75 focus-ring"
          style={{ color: 'var(--fg)' }}
        >
          {settings.storeName}
        </a>

        {/* Zone 2: Clean primary links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Navegação principal">
          {navItems.map((item) => {
            const active = activeNav === item.key && activeCategory === 'Todas';
            return (
              <button
                key={item.key}
                type="button"
                data-active={active}
                onClick={() => handleNavClick(item.key)}
                className="nav-link-motion py-1 text-xs font-semibold uppercase tracking-[0.14em] whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-ring"
                style={{ color: active ? 'var(--fg)' : 'var(--muted)' }}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Account, Favorites (tablet), Cart */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenAccount}
            className="inline-flex h-10 items-center gap-2 border px-3 text-xs font-medium tracking-wider uppercase whitespace-nowrap shrink-0 transition-all hover:border-[var(--border-strong)] cursor-pointer focus-ring"
            style={{
              borderColor: 'var(--border)',
              color: 'var(--fg)',
              backgroundColor: 'var(--surface-elevated)',
            }}
            aria-label="Minha conta e meus pedidos"
          >
            <User className="h-3.5 w-3.5" strokeWidth={1.8} />
            <span className="hidden sm:inline">
              {user ? 'Meus pedidos' : 'Entrar'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('favoritos')}
            className="hidden sm:inline-flex md:hidden h-10 w-10 items-center justify-center border cursor-pointer focus-ring"
            style={{ borderColor: 'var(--border)', color: 'var(--fg)' }}
            aria-label="Favoritos"
          >
            <Heart className="h-3.5 w-3.5" strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="btn-sheen inline-flex h-10 items-center gap-2 border px-4 text-xs font-semibold tracking-wider uppercase whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 cursor-pointer focus-ring"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
              borderColor: 'var(--accent)',
            }}
            aria-label={`Abrir sacola com ${cartCount} itens`}
          >
            <ShoppingBag className="h-3.5 w-3.5" strokeWidth={2} />
            <span className="hidden sm:inline">Sacola</span>
            <span className="font-mono tabular-nums">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="flex h-10 w-10 items-center justify-center border md:hidden cursor-pointer focus-ring"
            style={{ borderColor: 'var(--border)', color: 'var(--fg)' }}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Scrollable categories navigation strip (desktop + tablet) */}
      <div
        className="hidden sm:block border-t"
        style={{
          borderColor: 'var(--border)',
          backgroundColor: 'color-mix(in srgb, var(--surface) 60%, var(--bg))',
        }}
      >
        <div className="no-scrollbar mx-auto flex h-10 max-w-[1440px] items-center gap-5 overflow-x-auto px-4 sm:px-8 lg:px-12">
          <button
            type="button"
            data-active={activeCategory === 'Todas' && activeNav === 'vitrine'}
            onClick={() => {
              onSelectNav('vitrine');
              onSelectCategory('Todas');
              const el = document.getElementById('vitrine');
              if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="nav-link-motion py-1 text-[11px] font-medium uppercase tracking-[0.12em] whitespace-nowrap shrink-0 cursor-pointer focus-ring"
            style={{
              color:
                activeCategory === 'Todas' && activeNav === 'vitrine'
                  ? 'var(--fg)'
                  : 'var(--muted)',
            }}
          >
            Todas
          </button>
          {visibleCategories.map((cat) => {
            const isActive =
              (cat.isSpecial && cat.name.toLowerCase().includes('lanç') && activeNav === 'novidades') ||
              (cat.isSpecial && cat.name.toLowerCase().includes('promo') && activeNav === 'promocoes') ||
              (!cat.isSpecial && activeCategory === cat.name && activeNav === 'vitrine');
            return (
              <button
                key={cat.id}
                type="button"
                data-active={isActive}
                onClick={() => handleCategoryClick(cat.name, cat.isSpecial)}
                className="nav-link-motion py-1 text-[11px] font-medium uppercase tracking-[0.12em] whitespace-nowrap shrink-0 cursor-pointer focus-ring"
                style={{ color: isActive ? 'var(--fg)' : 'var(--muted)' }}
              >
                {cat.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Razor-thin scroll progress hairline (compositor-only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] origin-left"
        style={{
          backgroundColor: 'var(--accent)',
          transform: `scaleX(${scrollProgress})`,
          opacity: scrollProgress > 0.01 ? 0.65 : 0,
        }}
      />

      {/* Mobile menu dropdown with all categories */}
      {mobileMenuOpen && (
        <div
          className="max-h-[75vh] overflow-y-auto border-t px-4 py-4 md:hidden animate-fade-in"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
        >
          <nav className="flex flex-col gap-1" aria-label="Menu principal mobile">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.key)}
                className="flex h-11 items-center justify-between border-b text-xs font-semibold uppercase tracking-wider text-left cursor-pointer"
                style={{
                  borderColor: 'var(--border)',
                  color: activeNav === item.key ? 'var(--fg)' : 'var(--muted)',
                }}
              >
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <p
            className="mt-5 mb-2 text-[10px] font-semibold uppercase tracking-[0.18em]"
            style={{ color: 'var(--muted)' }}
          >
            Categorias
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {visibleCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryClick(cat.name, cat.isSpecial)}
                className="h-9 border px-2.5 text-left text-[11px] font-medium truncate cursor-pointer"
                style={{
                  borderColor: activeCategory === cat.name ? 'var(--accent)' : 'var(--border)',
                  backgroundColor:
                    activeCategory === cat.name ? 'var(--accent)' : 'var(--surface)',
                  color: activeCategory === cat.name ? 'var(--accent-fg)' : 'var(--fg)',
                }}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
