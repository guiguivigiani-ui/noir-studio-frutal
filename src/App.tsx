import React, { useEffect, useState } from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import { Header, QuickNavKey } from './components/Header';
import { Hero } from './components/Hero';
import { CatalogSection } from './components/CatalogSection';
import { ExperienceSection } from './components/ExperienceSection';
import { ProductModal } from './components/ProductModal';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { PixPaymentOverlay } from './components/PixPaymentOverlay';
import { CustomerOrdersModal } from './components/CustomerOrdersModal';
import { AdminModal } from './components/AdminModal';
import { Footer } from './components/Footer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Toast } from './components/Toast';
import { Order, Product } from './types/store';

const PENDING_PIX_STORAGE_KEY = 'noirstudio_pending_pix_v1';

function readPendingPix(): Order | null {
  try {
    const raw = window.localStorage.getItem(PENDING_PIX_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Order;
    if (parsed && parsed.id && parsed.paymentMethod === 'pix') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function StorefrontShell() {
  const { addToCart, settings, showToast } = useStore();
  const [activeNav, setActiveNav] = useState<QuickNavKey>('vitrine');
  const [activeCategory, setActiveCategory] = useState<string>('Todas');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [pendingPixOrder, setPendingPixOrder] = useState<Order | null>(() => readPendingPix());
  const [accountOpen, setAccountOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);

  // Persist pending Pix order so accidental refresh keeps the customer on the Pix payment screen
  useEffect(() => {
    try {
      if (pendingPixOrder) {
        window.localStorage.setItem(PENDING_PIX_STORAGE_KEY, JSON.stringify(pendingPixOrder));
      } else {
        window.localStorage.removeItem(PENDING_PIX_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [pendingPixOrder]);

  const handleExplore = () => {
    const el = document.getElementById('vitrine');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleExploreNew = () => {
    setActiveNav('novidades');
    setActiveCategory('Todas');
    const el = document.getElementById('vitrine');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleQuickAdd = (product: Product, size: string) => {
    const defaultColor = product.colors[0] || { name: 'Padrão', hex: '#11100e' };
    const res = addToCart(product, size, defaultColor.name, defaultColor.hex, 1);
    if (res.ok) {
      setCartOpen(true);
    }
  };

  return (
    <div
      className="flex min-h-screen flex-col transition-colors duration-200"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--fg)' }}
    >
      <Header
        activeNav={activeNav}
        activeCategory={activeCategory}
        onSelectNav={setActiveNav}
        onSelectCategory={setActiveCategory}
        onOpenCart={() => setCartOpen(true)}
        onOpenAccount={() => setAccountOpen(true)}
      />

      <main className="flex-1">
        <Hero onExplore={handleExplore} onExploreNew={handleExploreNew} />
        <CatalogSection
          activeNav={activeNav}
          category={activeCategory}
          onChangeNav={setActiveNav}
          onChangeCategory={setActiveCategory}
          onSelectProduct={(product) => setSelectedProduct(product)}
          onQuickAdd={handleQuickAdd}
        />
        <ExperienceSection
          onExplore={handleExplore}
          onOpenAccount={() => setAccountOpen(true)}
        />
      </main>

      <Footer
        onSelectNav={setActiveNav}
        onSelectCategory={setActiveCategory}
        onOpenAdmin={() => setAdminOpen(true)}
        onOpenAccount={() => setAccountOpen(true)}
      />

      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddedToCart={() => setCartOpen(true)}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        onPixOrderCreated={(order) => setPendingPixOrder(order)}
      />

      <PixPaymentOverlay
        order={pendingPixOrder}
        settings={settings}
        onComplete={() => {
          setPendingPixOrder(null);
          showToast('Obrigado! Acompanhe seu pedido em Meus pedidos.');
        }}
        onShowToast={showToast}
      />

      <CustomerOrdersModal open={accountOpen} onClose={() => setAccountOpen(false)} />

      <AdminModal open={adminOpen} onClose={() => setAdminOpen(false)} />

      <Toast />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <StorefrontShell />
      </StoreProvider>
    </ErrorBoundary>
  );
}
