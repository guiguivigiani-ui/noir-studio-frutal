import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Boxes,
  Copy,
  Download,
  ExternalLink,
  FolderKanban,
  ImageOff,
  LayoutDashboard,
  Lock,
  LogOut,
  Pencil,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { AVAILABLE_SIZE_OPTIONS, SEED_PRODUCTS, THEME_PALETTES } from '../data/seed';
import { fetchAdminSecurityStatus, verifyServerPin } from '../lib/api';
import { Category, Order, OrderStatus, Product, ProductColor } from '../types/store';
import {
  buildOrderWhatsAppMessage,
  buildWhatsAppUrl,
  compressImageFile,
  couponsToText,
  formatCurrency,
  formatDateTime,
  generateId,
  getEffectivePrice,
  getPaymentLabel,
  getTotalStock,
  parseCouponsText,
  slugifyCategory,
} from '../utils/format';
import { AdminDashboardTab } from './admin/AdminDashboardTab';
import { AdminDeliveryTab } from './admin/AdminDeliveryTab';

interface AdminModalProps {
  open: boolean;
  onClose: () => void;
}

type AdminTab =
  | 'dashboard'
  | 'pecas'
  | 'categorias'
  | 'estoque'
  | 'pedidos'
  | 'entregas'
  | 'clientes'
  | 'entrega_config'
  | 'relatorios'
  | 'seguranca'
  | 'config'
  | 'backup';

const ORDER_STATUSES: { key: OrderStatus; label: string }[] = [
  { key: 'aguardando', label: 'Aguardando' },
  { key: 'pago', label: 'Pago' },
  { key: 'enviado', label: 'Enviado' },
  { key: 'entregue', label: 'Entregue' },
  { key: 'cancelado', label: 'Cancelado' },
];

function createEmptyProduct(defaultCategory = 'Vestidos'): Product {
  return {
    id: generateId('prod'),
    sku: `NS-${Math.floor(100 + Math.random() * 899)}`,
    name: '',
    category: defaultCategory,
    description: '',
    composition: '',
    price: 0,
    promoPrice: null,
    image: '',
    sizes: ['P', 'M', 'G'],
    colors: [{ name: 'Preto', hex: '#141414' }],
    stockBySize: { P: 3, M: 5, G: 3 },
    soldCount: 0,
    isNew: true,
    weightGrams: 350,
    heightCm: 4,
    widthCm: 22,
    lengthCm: 30,
    isExample: false,
    createdAt: Date.now(),
  };
}

export function AdminModal({ open, onClose }: AdminModalProps) {
  const {
    categories,
    products,
    orders,
    auditLogs,
    settings,
    user,
    adminRole,
    isAdmin,
    isStaff,
    isOwnerAdmin,
    adminEmails,
    authReady,
    cloudCatalogEmpty,
    cloudCategoriesEmpty,
    signInAdmin,
    signOutUser,
    reconfirmIdentity,
    addAdminEmail,
    removeAdminEmail,
    saveCategory,
    deleteCategory,
    seedDefaultCategories,
    saveProduct,
    deleteProduct,
    removeExampleProducts,
    updateOrderStatus,
    updateOrderFulfillment,
    restoreOrderStock,
    deleteOrder,
    clearAllOrders,
    updateSettings,
    exportBackup,
    importBackup,
    resetDemoProducts,
    showToast,
  } = useStore();

  // Server-side optional PIN gate (NO hardcoded PIN in frontend!)
  const [pinCheckLoaded, setPinCheckLoaded] = useState(false);
  const [pinRequired, setPinRequired] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinBusy, setPinBusy] = useState(false);

  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<AdminTab>('dashboard');

  // Delegated email form
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<'admin' | 'staff'>('admin');
  const [newAdminLabel, setNewAdminLabel] = useState('');

  // Product editor state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#141414');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmRemoveExamples, setConfirmRemoveExamples] = useState(false);
  const [confirmClearOrders, setConfirmClearOrders] = useState(false);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);

  // Category CRUD state
  const [newCatName, setNewCatName] = useState('');
  const [editingCat, setEditingCat] = useState<Category | null>(null);

  // Order detail expand
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  // Settings local draft
  const [draftName, setDraftName] = useState(settings.storeName);
  const [draftTagline, setDraftTagline] = useState(settings.storeTagline);
  const [draftWhatsapp, setDraftWhatsapp] = useState(settings.whatsapp);
  const [draftPixKey, setDraftPixKey] = useState(settings.pixKey);
  const [draftPixHolder, setDraftPixHolder] = useState(settings.pixHolder);
  const [draftCouponsText, setDraftCouponsText] = useState(couponsToText(settings.coupons));
  const [draftThemeId, setDraftThemeId] = useState(settings.themeId);
  const [draftCustomBg, setDraftCustomBg] = useState(settings.customBg || '#faf9f7');
  const [draftCustomAccent, setDraftCustomAccent] = useState(settings.customAccent || '#11100e');
  const [draftInactivity, setDraftInactivity] = useState(String(settings.inactivityMinutes || 20));

  // Backup state
  const [backupMessage, setBackupMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Check server security status whenever modal opens
  useEffect(() => {
    if (!open) return;
    setPinUnlocked(false);
    setPinCheckLoaded(false);
    setPinInput('');
    setPinError(null);
    setAuthError(null);
    setBackupMessage(null);
    setConfirmRemoveExamples(false);
    void fetchAdminSecurityStatus().then((st) => {
      const req = Boolean(st?.pinRequired);
      setPinRequired(req);
      setPinUnlocked(!req);
      setPinCheckLoaded(true);
    });
  }, [open]);

  // Sync settings draft & keyboard escape
  useEffect(() => {
    if (!open) return;
    setDraftName(settings.storeName);
    setDraftTagline(settings.storeTagline);
    setDraftWhatsapp(settings.whatsapp);
    setDraftPixKey(settings.pixKey);
    setDraftPixHolder(settings.pixHolder);
    setDraftCouponsText(couponsToText(settings.coupons));
    setDraftThemeId(settings.themeId);
    setDraftCustomBg(settings.customBg || '#faf9f7');
    setDraftCustomAccent(settings.customAccent || '#11100e');
    setDraftInactivity(String(settings.inactivityMinutes || 20));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, settings, onClose]);

  // Automatic inactivity lock (real session hygiene)
  useEffect(() => {
    if (!open || !isStaff) return;
    const timeoutMs = Math.max(5, settings.inactivityMinutes || 20) * 60_000;
    let timer = window.setTimeout(() => {
      void signOutUser();
      showToast('Sessão encerrada automaticamente por inatividade.');
      onClose();
    }, timeoutMs);
    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void signOutUser();
        showToast('Sessão encerrada automaticamente por inatividade.');
        onClose();
      }, timeoutMs);
    };
    window.addEventListener('mousemove', resetTimer);
    window.addEventListener('keydown', resetTimer);
    window.addEventListener('click', resetTimer);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('mousemove', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      window.removeEventListener('click', resetTimer);
    };
  }, [open, isStaff, settings.inactivityMinutes, signOutUser, showToast, onClose]);

  const customersList = useMemo(() => {
    const map = new Map<
      string,
      { name: string; phone: string; email?: string; orderCount: number; totalSpent: number; lastAt: number }
    >();
    orders.forEach((o) => {
      const key = (o.customer.email || o.customer.phone || o.customer.name).toLowerCase();
      const prev = map.get(key);
      if (prev) {
        prev.orderCount += 1;
        prev.totalSpent += o.total;
        prev.lastAt = Math.max(prev.lastAt, o.createdAt);
      } else {
        map.set(key, {
          name: o.customer.name,
          phone: o.customer.phone,
          email: o.customer.email,
          orderCount: 1,
          totalSpent: o.total,
          lastAt: o.createdAt,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [orders]);

  const exampleCount = useMemo(() => {
    const ids = new Set(SEED_PRODUCTS.map((p) => p.id));
    return products.filter((p) => p.isExample || ids.has(p.id)).length;
  }, [products]);

  if (!open) return null;

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinBusy(true);
    setPinError(null);
    const res = await verifyServerPin(pinInput);
    setPinBusy(false);
    if (res.ok) {
      setPinUnlocked(true);
      setPinInput('');
    } else {
      setPinError(res.error || 'Código incorreto.');
      setPinInput('');
    }
  };

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setAuthError(null);
    const res = await signInAdmin();
    if (!res.ok) setAuthError(res.message);
    setSigningIn(false);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingProduct) return;
    setUploadingImage(true);
    try {
      let dataUrl = await compressImageFile(file, 760, 0.78);
      if (dataUrl.length > 340000) {
        dataUrl = await compressImageFile(file, 560, 0.65);
      }
      if (dataUrl.length > 340000) {
        showToast('Imagem muito pesada. Escolha uma foto mais leve ou cole uma URL.');
        return;
      }
      setEditingProduct({ ...editingProduct, image: dataUrl });
      showToast('Foto otimizada em WebP e pronta para salvar.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao processar imagem.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const toggleProductSize = (size: string) => {
    if (!editingProduct) return;
    const exists = editingProduct.sizes.includes(size);
    if (exists) {
      const nextSizes = editingProduct.sizes.filter((s) => s !== size);
      const nextStock = { ...editingProduct.stockBySize };
      delete nextStock[size];
      setEditingProduct({ ...editingProduct, sizes: nextSizes, stockBySize: nextStock });
    } else {
      setEditingProduct({
        ...editingProduct,
        sizes: [...editingProduct.sizes, size],
        stockBySize: { ...editingProduct.stockBySize, [size]: 0 },
      });
    }
  };

  const handleAddColor = () => {
    if (!editingProduct || !newColorName.trim()) return;
    const color: ProductColor = { name: newColorName.trim(), hex: newColorHex };
    setEditingProduct({
      ...editingProduct,
      colors: [...editingProduct.colors, color],
    });
    setNewColorName('');
  };

  const handleSaveProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    if (!editingProduct.name.trim()) return showToast('Informe o nome da peça.');
    if (editingProduct.price <= 0) return showToast('Informe um preço válido.');
    if (editingProduct.sizes.length === 0) return showToast('Selecione pelo menos um tamanho.');

    setSaving(true);
    const cleanPromo =
      editingProduct.promoPrice &&
      editingProduct.promoPrice > 0 &&
      editingProduct.promoPrice < editingProduct.price
        ? editingProduct.promoPrice
        : null;
    const res = await saveProduct({
      ...editingProduct,
      name: editingProduct.name.trim(),
      sku: editingProduct.sku.trim() || `NS-${Date.now().toString().slice(-3)}`,
      category: editingProduct.category.trim() || 'Vestidos',
      promoPrice: cleanPromo,
      isExample: false,
      colors:
        editingProduct.colors.length > 0
          ? editingProduct.colors
          : [{ name: 'Padrão', hex: '#141414' }],
    });
    setSaving(false);
    if (res.ok) setEditingProduct(null);
    else showToast(res.message);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await updateSettings({
      ...settings,
      storeName: draftName.trim() || 'NOIR STUDIO',
      storeTagline: draftTagline.trim(),
      whatsapp: draftWhatsapp.replace(/\D/g, ''),
      pixKey: draftPixKey.trim(),
      pixHolder: draftPixHolder.trim(),
      coupons: parseCouponsText(draftCouponsText),
      themeId: draftThemeId,
      customBg: draftCustomBg,
      customAccent: draftCustomAccent,
      inactivityMinutes: Math.min(240, Math.max(5, parseInt(draftInactivity, 10) || 20)),
    });
    setSaving(false);
    if (!res.ok) showToast(res.message);
  };

  const handleRemoveExamplesClick = async () => {
    const confirmAuth = await reconfirmIdentity();
    if (!confirmAuth.ok) {
      showToast(confirmAuth.message);
      return;
    }
    const res = await removeExampleProducts();
    setConfirmRemoveExamples(false);
    if (!res.ok) showToast(res.message);
  };

  const handleAuthorizeEmail = async () => {
    const confirmAuth = await reconfirmIdentity();
    if (!confirmAuth.ok) return showToast(confirmAuth.message);
    const res = await addAdminEmail(newAdminEmail, newAdminRole, newAdminLabel);
    if (res.ok) {
      setNewAdminEmail('');
      setNewAdminLabel('');
    } else {
      showToast(res.message);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const confirmAuth = await reconfirmIdentity();
    if (!confirmAuth.ok) {
      showToast(confirmAuth.message);
      e.target.value = '';
      return;
    }
    try {
      const text = await file.text();
      const res = await importBackup(text);
      setBackupMessage({ ok: res.ok, text: res.message });
    } catch {
      setBackupMessage({ ok: false, text: 'Erro ao ler o arquivo selecionado.' });
    } finally {
      e.target.value = '';
    }
  };

  const handleCopyOrderMsg = async (order: Order) => {
    const msg = buildOrderWhatsAppMessage(order, settings);
    try {
      await navigator.clipboard.writeText(msg);
      showToast(`Mensagem do pedido #${order.number} copiada.`);
    } catch {
      showToast('Não foi possível copiar automaticamente.');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const cat: Category = {
      id: generateId('cat'),
      name: newCatName.trim(),
      slug: slugifyCategory(newCatName.trim()),
      order: categories.length + 1,
      active: true,
      isSpecial: false,
      createdAt: Date.now(),
    };
    const res = await saveCategory(cat);
    if (res.ok) setNewCatName('');
  };

  const allSidebarItems: { key: AdminTab; label: string; icon: React.ReactNode; adminOnly?: boolean }[] = [
    { key: 'dashboard', label: 'Visão geral', icon: <LayoutDashboard className="h-4 w-4" /> },
    { key: 'pecas', label: `Produtos (${products.length})`, icon: <ShoppingBag className="h-4 w-4" />, adminOnly: true },
    { key: 'categorias', label: `Categorias (${categories.length})`, icon: <FolderKanban className="h-4 w-4" />, adminOnly: true },
    { key: 'estoque', label: 'Estoque', icon: <Boxes className="h-4 w-4" />, adminOnly: true },
    { key: 'pedidos', label: `Pedidos (${orders.length})`, icon: <ShoppingBag className="h-4 w-4" /> },
    { key: 'entregas', label: 'Entregas e Retiradas', icon: <Truck className="h-4 w-4" /> },
    { key: 'clientes', label: 'Clientes', icon: <Users className="h-4 w-4" /> },
    { key: 'entrega_config', label: 'Config. Entrega', icon: <Truck className="h-4 w-4" />, adminOnly: true },
    { key: 'relatorios', label: 'Relatórios', icon: <BarChart3 className="h-4 w-4" />, adminOnly: true },
    { key: 'seguranca', label: 'Segurança', icon: <ShieldCheck className="h-4 w-4" />, adminOnly: true },
    { key: 'config', label: 'Configurações', icon: <Settings className="h-4 w-4" />, adminOnly: true },
    { key: 'backup', label: 'Backup', icon: <Download className="h-4 w-4" />, adminOnly: true },
  ];
  const sidebarItems = allSidebarItems.filter((item) => !item.adminOnly || isAdmin);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-0 backdrop-blur-sm sm:p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Área do lojista"
    >
      <div
        className="relative flex h-full w-full max-w-[1280px] flex-col overflow-hidden border sm:h-[92vh]"
        style={{
          backgroundColor: 'var(--bg)',
          borderColor: 'var(--border)',
          color: 'var(--fg)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div
          className="flex h-15 shrink-0 items-center justify-between border-b px-5"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-3">
            <Lock className="h-4 w-4" style={{ color: 'var(--muted)' }} />
            <h2 className="font-display text-sm font-semibold uppercase tracking-[0.14em] sm:text-base">
              Área do lojista
            </h2>
            {adminRole && (
              <span
                className="hidden sm:inline-block border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                {adminRole === 'owner'
                  ? 'Proprietário'
                  : adminRole === 'admin'
                  ? 'Administrador'
                  : 'Funcionário'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex h-8 items-center gap-1.5 border px-3 text-xs font-medium cursor-pointer"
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
              aria-label="Fechar área do lojista"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Gate 1: Server-side PIN (only when ADMIN_PANEL_PIN is configured on server) */}
        {!pinCheckLoaded ? (
          <div className="flex flex-1 items-center justify-center p-6 font-mono text-xs" style={{ color: 'var(--muted)' }}>
            Verificando segurança do servidor...
          </div>
        ) : pinRequired && !pinUnlocked ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <form
              onSubmit={(e) => void handlePinSubmit(e)}
              className="w-full max-w-sm space-y-5 border p-8 text-center"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <div>
                <h3 className="font-display text-xl font-semibold">Verificação de segurança</h3>
                <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  Informe o PIN administrativo validado no servidor. Após 5 erros, o acesso é
                  bloqueado temporariamente.
                </p>
              </div>
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                maxLength={32}
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError(null);
                }}
                placeholder="•••••"
                className="h-12 w-full border px-4 text-center font-mono text-lg tracking-[0.35em] outline-none focus-ring"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--fg)' }}
              />
              {pinError && (
                <p className="text-xs font-medium" role="alert">
                  {pinError}
                </p>
              )}
              <button
                type="submit"
                disabled={pinBusy}
                className="h-11 w-full text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                {pinBusy ? 'Validando...' : 'Continuar'}
              </button>
            </form>
          </div>
        ) : !isStaff ? (
          /* Gate 2: Real Firebase Verified Google Sign-In */
          <div className="flex flex-1 items-center justify-center p-6">
            <div
              className="w-full max-w-md space-y-5 border p-8 text-center"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <ShieldCheck className="mx-auto h-7 w-7 opacity-80" />
              <div>
                <h3 className="font-display text-xl font-semibold">Acesso protegido</h3>
                <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
                  Entre com a conta Google autorizada da loja para acessar o painel com proteção no
                  banco de dados e auditoria automática.
                </p>
              </div>

              {!authReady ? (
                <p className="font-mono text-xs" style={{ color: 'var(--muted)' }}>
                  Verificando sessão...
                </p>
              ) : (
                <>
                  {user && !isStaff && (
                    <p
                      className="border p-3 text-xs"
                      style={{
                        borderColor: 'var(--border-strong)',
                        backgroundColor: 'var(--bg)',
                        color: 'var(--fg)',
                      }}
                    >
                      A conta <span className="font-mono">{user.email}</span> não possui autorização
                      administrativa nesta loja.
                    </p>
                  )}
                  {authError && (
                    <p className="border p-3 text-xs" style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg)' }} role="alert">
                      {authError}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleGoogleLogin()}
                    disabled={signingIn}
                    className="btn-sheen flex h-12 w-full items-center justify-center text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    {signingIn ? 'Abrindo login Google...' : 'Entrar com Google'}
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          /* Main Admin Shell with Sidebar */
          <div className="flex flex-1 overflow-hidden flex-col md:flex-row">
            {/* Sidebar */}
            <aside
              className="flex shrink-0 flex-row overflow-x-auto border-b p-2 md:w-56 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:p-3 gap-1"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              {sidebarItems.map((item) => {
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setTab(item.key);
                      setEditingProduct(null);
                    }}
                    className="flex h-10 shrink-0 items-center gap-2.5 px-3 text-left text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'transparent',
                      color: active ? 'var(--accent-fg)' : 'var(--fg)',
                    }}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </aside>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-7">
              {/* Overview / Reports / Stock */}
              {(tab === 'dashboard' || tab === 'relatorios' || tab === 'estoque') && (
                <AdminDashboardTab
                  products={products}
                  orders={orders}
                  mode={tab === 'dashboard' ? 'overview' : tab === 'relatorios' ? 'reports' : 'stock'}
                  onEditProduct={(p) => {
                    setEditingProduct({
                      ...p,
                      stockBySize: { ...p.stockBySize },
                      colors: [...p.colors],
                      sizes: [...p.sizes],
                    });
                    setTab('pecas');
                  }}
                />
              )}

              {/* Entregas e Retiradas / Config Entrega */}
              {(tab === 'entregas' || tab === 'entrega_config') && (
                <AdminDeliveryTab
                  mode={tab === 'entregas' ? 'fulfillment' : 'config'}
                  orders={orders}
                  settings={settings}
                  isAdmin={isAdmin}
                  onUpdateFulfillment={updateOrderFulfillment}
                  onSaveSettings={updateSettings}
                />
              )}

              {/* Categories CRUD */}
              {tab === 'categorias' && (
                <div className="max-w-3xl space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-semibold">Categorias da loja</h3>
                      <p className="text-xs" style={{ color: 'var(--muted)' }}>
                        Cadastre, edite ou remova categorias exibidas nas abas de navegação.
                      </p>
                    </div>
                    {cloudCategoriesEmpty && (
                      <button
                        type="button"
                        onClick={() => void seedDefaultCategories()}
                        className="h-9 border px-4 text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
                      >
                        Publicar 14 categorias padrão
                      </button>
                    )}
                  </div>

                  <form onSubmit={(e) => void handleAddCategory(e)} className="flex gap-2">
                    <input
                      type="text"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="Nova categoria (ex.: Alfaiataria)"
                      className="h-10 flex-1 border px-3 text-sm outline-none focus-ring"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                    />
                    <button
                      type="submit"
                      className="h-10 px-5 text-xs font-semibold uppercase tracking-wider cursor-pointer"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      Adicionar
                    </button>
                  </form>

                  <div className="overflow-x-auto border" style={{ borderColor: 'var(--border)' }}>
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b uppercase tracking-wider" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--muted)' }}>
                          <th className="p-3">Ordem</th>
                          <th className="p-3">Nome</th>
                          <th className="p-3">Status</th>
                          <th className="p-3 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                        {categories.map((cat) => (
                          <tr key={cat.id}>
                            <td className="p-3 font-mono">{cat.order}</td>
                            <td className="p-3 font-medium">
                              {editingCat?.id === cat.id ? (
                                <input
                                  type="text"
                                  value={editingCat.name}
                                  onChange={(e) => setEditingCat({ ...editingCat, name: e.target.value })}
                                  className="h-8 border px-2 text-xs"
                                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                                />
                              ) : (
                                cat.name
                              )}
                            </td>
                            <td className="p-3">{cat.active ? 'Ativa' : 'Oculta'}</td>
                            <td className="p-3">
                              <div className="flex justify-end gap-2">
                                {editingCat?.id === cat.id ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await saveCategory({
                                        ...editingCat,
                                        slug: slugifyCategory(editingCat.name),
                                      });
                                      setEditingCat(null);
                                    }}
                                    className="h-7 border px-2.5 font-semibold cursor-pointer"
                                    style={{ borderColor: 'var(--accent)' }}
                                  >
                                    Salvar
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setEditingCat(cat)}
                                    className="h-7 w-7 flex items-center justify-center border cursor-pointer"
                                    style={{ borderColor: 'var(--border)' }}
                                    aria-label={`Editar ${cat.name}`}
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void deleteCategory(cat.id)}
                                  className="h-7 w-7 flex items-center justify-center border cursor-pointer"
                                  style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
                                  aria-label={`Remover ${cat.name}`}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Products CRUD */}
              {tab === 'pecas' && !editingProduct && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-semibold">Produtos</h3>
                      <p className="text-xs" style={{ color: 'var(--muted)' }}>
                        Cadastre peças com fotos WebP, grade de estoque, peso e dimensões para os Correios.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {exampleCount > 0 && !confirmRemoveExamples && (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveExamples(true)}
                          className="h-10 border px-4 text-xs font-semibold uppercase tracking-wider cursor-pointer"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
                        >
                          Remover exemplos ({exampleCount})
                        </button>
                      )}
                      {confirmRemoveExamples && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveExamplesClick()}
                          className="h-10 border px-4 text-xs font-semibold uppercase tracking-wider cursor-pointer"
                          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'var(--accent)' }}
                        >
                          Confirmar remoção dos exemplos
                        </button>
                      )}
                      {cloudCatalogEmpty && (
                        <button
                          type="button"
                          onClick={() => void resetDemoProducts()}
                          className="h-10 border px-4 text-xs font-semibold uppercase tracking-wider cursor-pointer"
                          style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
                        >
                          Publicar exemplos
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setEditingProduct(
                            createEmptyProduct(
                              categories.find((c) => !c.isSpecial)?.name || 'Vestidos'
                            )
                          )
                        }
                        className="inline-flex h-10 items-center gap-2 px-4 text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                      >
                        <Plus className="h-4 w-4" />
                        <span>Nova peça</span>
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto border" style={{ borderColor: 'var(--border)' }}>
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b text-xs uppercase tracking-wider" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--muted)' }}>
                          <th className="p-3 font-medium">Peça</th>
                          <th className="p-3 font-medium">Categoria</th>
                          <th className="p-3 font-medium">Preço</th>
                          <th className="p-3 font-medium">Peso / Emb.</th>
                          <th className="p-3 font-medium">Estoque</th>
                          <th className="p-3 font-medium text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                        {products.map((prod) => {
                          const total = getTotalStock(prod);
                          const eff = getEffectivePrice(prod);
                          return (
                            <tr key={prod.id}>
                              <td className="p-3">
                                <div className="flex items-center gap-3">
                                  <div className="h-12 w-10 shrink-0 overflow-hidden border" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                                    {prod.image ? (
                                      <img src={prod.image} alt={prod.name} className="h-full w-full object-cover" />
                                    ) : (
                                      <div className="flex h-full w-full items-center justify-center">
                                        <ImageOff className="h-3.5 w-3.5 opacity-40" />
                                      </div>
                                    )}
                                  </div>
                                  <div>
                                    <p className="font-medium leading-snug">{prod.name}</p>
                                    <p className="font-mono text-[11px]" style={{ color: 'var(--muted)' }}>
                                      {prod.sku}{prod.isExample ? ' · Exemplo' : ''}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="p-3 text-xs" style={{ color: 'var(--muted)' }}>{prod.category}</td>
                              <td className="p-3 font-mono text-xs tabular-nums">{formatCurrency(eff)}</td>
                              <td className="p-3 font-mono text-[11px]" style={{ color: 'var(--muted)' }}>
                                {prod.weightGrams || 350}g · {prod.heightCm || 4}x{prod.widthCm || 22}x{prod.lengthCm || 30}cm
                              </td>
                              <td className="p-3 font-mono text-xs tabular-nums">{total === 0 ? 'Esgotado' : `${total} un.`}</td>
                              <td className="p-3">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingProduct({
                                        ...prod,
                                        stockBySize: { ...prod.stockBySize },
                                        colors: [...prod.colors],
                                        sizes: [...prod.sizes],
                                      })
                                    }
                                    className="inline-flex h-8 w-8 items-center justify-center border cursor-pointer"
                                    style={{ borderColor: 'var(--border)' }}
                                    aria-label={`Editar ${prod.name}`}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  {confirmDeleteId === prod.id ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void deleteProduct(prod.id);
                                        setConfirmDeleteId(null);
                                      }}
                                      className="h-8 border px-2.5 text-[11px] font-semibold uppercase cursor-pointer"
                                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)', borderColor: 'var(--accent)' }}
                                    >
                                      Confirmar
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(prod.id)}
                                      className="inline-flex h-8 w-8 items-center justify-center border cursor-pointer"
                                      style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
                                      aria-label={`Excluir ${prod.name}`}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        {products.length === 0 && (
                          <tr>
                            <td colSpan={6} className="p-8 text-center text-xs" style={{ color: 'var(--muted)' }}>
                              Nenhuma peça cadastrada no momento. Clique em “Nova peça” para começar.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Product Editor Form */}
              {tab === 'pecas' && editingProduct && (
                <form onSubmit={(e) => void handleSaveProductSubmit(e)} className="space-y-6">
                  <div className="flex items-center justify-between border-b pb-4" style={{ borderColor: 'var(--border)' }}>
                    <h3 className="font-display text-lg font-semibold">
                      {products.some((p) => p.id === editingProduct.id) ? 'Editar peça' : 'Nova peça'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingProduct(null)}
                      className="h-9 border px-4 text-xs uppercase tracking-wider cursor-pointer"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      Cancelar
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    <div className="space-y-3">
                      <div className="relative aspect-[3/4] w-full overflow-hidden border" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                        {editingProduct.image ? (
                          <img src={editingProduct.image} alt="Prévia" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center text-xs" style={{ color: 'var(--muted)' }}>
                            <Upload className="h-6 w-6 opacity-50" />
                            <span>Foto otimizada em WebP</span>
                          </div>
                        )}
                      </div>
                      <label className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 border text-xs font-semibold uppercase tracking-wider" style={{ borderColor: 'var(--border-strong)' }}>
                        <Upload className="h-3.5 w-3.5" />
                        <span>{uploadingImage ? 'Otimizando...' : 'Escolher foto'}</span>
                        <input type="file" accept="image/*" onChange={(e) => void handleImageUpload(e)} className="hidden" />
                      </label>
                      <input
                        type="text"
                        value={editingProduct.image.startsWith('data:') ? '' : editingProduct.image}
                        onChange={(e) => setEditingProduct({ ...editingProduct, image: e.target.value })}
                        placeholder="Ou cole o link (https://...)"
                        className="h-9 w-full border px-2.5 text-xs outline-none focus-ring"
                        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                      />
                    </div>

                    <div className="space-y-4 lg:col-span-2">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>Nome da peça *</label>
                          <input
                            type="text"
                            required
                            value={editingProduct.name}
                            onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                            className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>SKU</label>
                          <input
                            type="text"
                            value={editingProduct.sku}
                            onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value.toUpperCase() })}
                            className="h-10 w-full border px-3 font-mono text-sm uppercase outline-none focus-ring"
                            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>Categoria *</label>
                          <select
                            value={editingProduct.category}
                            onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                            className="h-10 w-full border px-3 text-sm outline-none"
                            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--fg)' }}
                          >
                            {categories
                              .filter((c) => !c.isSpecial)
                              .map((c) => (
                                <option key={c.id} value={c.name}>{c.name}</option>
                              ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>Preço (R$) *</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={editingProduct.price || ''}
                            onChange={(e) => setEditingProduct({ ...editingProduct, price: parseFloat(e.target.value) || 0 })}
                            className="h-10 w-full border px-3 font-mono text-sm outline-none focus-ring"
                            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>Promocional (R$)</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={editingProduct.promoPrice ?? ''}
                            onChange={(e) =>
                              setEditingProduct({
                                ...editingProduct,
                                promoPrice: e.target.value ? parseFloat(e.target.value) : null,
                              })
                            }
                            className="h-10 w-full border px-3 font-mono text-sm outline-none focus-ring"
                            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                          />
                        </div>
                      </div>

                      {/* Shipping weight & dimensions for Correios */}
                      <div className="grid grid-cols-2 gap-3 border p-3 sm:grid-cols-4" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                        <div>
                          <label className="mb-1 block text-[11px]" style={{ color: 'var(--muted)' }}>Peso (g)</label>
                          <input
                            type="number"
                            min="50"
                            value={editingProduct.weightGrams ?? 350}
                            onChange={(e) => setEditingProduct({ ...editingProduct, weightGrams: Number(e.target.value) || 350 })}
                            className="h-9 w-full border px-2 font-mono text-xs"
                            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px]" style={{ color: 'var(--muted)' }}>Altura (cm)</label>
                          <input
                            type="number"
                            min="2"
                            value={editingProduct.heightCm ?? 4}
                            onChange={(e) => setEditingProduct({ ...editingProduct, heightCm: Number(e.target.value) || 4 })}
                            className="h-9 w-full border px-2 font-mono text-xs"
                            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px]" style={{ color: 'var(--muted)' }}>Largura (cm)</label>
                          <input
                            type="number"
                            min="11"
                            value={editingProduct.widthCm ?? 22}
                            onChange={(e) => setEditingProduct({ ...editingProduct, widthCm: Number(e.target.value) || 22 })}
                            className="h-9 w-full border px-2 font-mono text-xs"
                            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px]" style={{ color: 'var(--muted)' }}>Compr. (cm)</label>
                          <input
                            type="number"
                            min="16"
                            value={editingProduct.lengthCm ?? 30}
                            onChange={(e) => setEditingProduct({ ...editingProduct, lengthCm: Number(e.target.value) || 30 })}
                            className="h-9 w-full border px-2 font-mono text-xs"
                            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                          />
                        </div>
                      </div>

                      <textarea
                        rows={2}
                        value={editingProduct.description}
                        onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                        placeholder="Descrição detalhada da peça..."
                        className="w-full border p-3 text-sm outline-none focus-ring"
                        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                      />

                      <div className="flex flex-wrap gap-1.5">
                        {AVAILABLE_SIZE_OPTIONS.map((sz) => {
                          const active = editingProduct.sizes.includes(sz);
                          return (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => toggleProductSize(sz)}
                              className="h-8 border px-3 font-mono text-xs cursor-pointer"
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

                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                        {editingProduct.sizes.map((sz) => (
                          <div key={sz}>
                            <label className="mb-1 block font-mono text-[10px]" style={{ color: 'var(--muted)' }}>{sz}</label>
                            <input
                              type="number"
                              min="0"
                              value={editingProduct.stockBySize[sz] ?? 0}
                              onChange={(e) =>
                                setEditingProduct({
                                  ...editingProduct,
                                  stockBySize: {
                                    ...editingProduct.stockBySize,
                                    [sz]: Math.max(0, parseInt(e.target.value, 10) || 0),
                                  },
                                })
                              }
                              className="h-9 w-full border px-2 font-mono text-xs"
                              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                            />
                          </div>
                        ))}
                      </div>

                      {/* Colors */}
                      <div className="flex flex-wrap items-center gap-2">
                        {editingProduct.colors.map((c, idx) => (
                          <span key={`${c.name}-${idx}`} className="inline-flex h-8 items-center gap-2 border px-2.5 text-xs" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                            <span className="h-3 w-3 border" style={{ backgroundColor: c.hex, borderColor: 'var(--border-strong)' }} />
                            <span>{c.name}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingProduct({
                                  ...editingProduct,
                                  colors: editingProduct.colors.filter((_, i) => i !== idx),
                                })
                              }
                              className="cursor-pointer opacity-60 hover:opacity-100"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                        <input
                          type="text"
                          value={newColorName}
                          onChange={(e) => setNewColorName(e.target.value)}
                          placeholder="Nova cor"
                          className="h-8 w-28 border px-2 text-xs"
                          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                        />
                        <input
                          type="color"
                          value={newColorHex}
                          onChange={(e) => setNewColorHex(e.target.value)}
                          className="h-8 w-8 border p-0.5 cursor-pointer"
                          style={{ borderColor: 'var(--border)' }}
                        />
                        <button
                          type="button"
                          onClick={handleAddColor}
                          className="h-8 border px-2.5 text-xs cursor-pointer"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          + Cor
                        </button>
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(editingProduct.isNew)}
                            onChange={(e) => setEditingProduct({ ...editingProduct, isNew: e.target.checked })}
                            className="h-4 w-4 accent-current"
                          />
                          <span>Marcar como lançamento</span>
                        </label>
                        <button
                          type="submit"
                          disabled={saving}
                          className="h-11 px-7 text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer disabled:opacity-50"
                          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                        >
                          {saving ? 'Salvando...' : 'Salvar peça'}
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              )}

              {/* Orders tab */}
              {tab === 'pedidos' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-display text-lg font-semibold">Pedidos ({orders.length})</h3>
                    {isAdmin && orders.length > 0 && !confirmClearOrders && (
                      <button
                        type="button"
                        onClick={() => setConfirmClearOrders(true)}
                        className="inline-flex h-9 items-center gap-1.5 border px-3.5 text-xs font-semibold uppercase tracking-wider cursor-pointer focus-ring"
                        style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Limpar pedidos</span>
                      </button>
                    )}
                  </div>

                  {confirmClearOrders && (
                    <div
                      className="flex flex-wrap items-center justify-between gap-3 border p-4 text-xs animate-fade-in"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
                    >
                      <p className="font-medium">
                        Excluir todos os <strong>{orders.length} pedidos</strong> da nuvem permanentemente?
                        Esta ação pede reconfirmação de identidade e não pode ser desfeita.
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const conf = await reconfirmIdentity();
                            if (!conf.ok) return showToast(conf.message);
                            const res = await clearAllOrders();
                            setConfirmClearOrders(false);
                            if (!res.ok) showToast(res.message);
                          }}
                          className="h-8 px-3.5 text-[11px] font-semibold uppercase tracking-wider cursor-pointer"
                          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                        >
                          Confirmar exclusão
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearOrders(false)}
                          className="h-8 border px-3.5 text-[11px] font-medium uppercase tracking-wider cursor-pointer"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}

                  {orders.length === 0 ? (
                    <p className="border p-10 text-center text-xs" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--muted)' }}>
                      Nenhum pedido registrado ainda.
                    </p>
                  ) : (
                    orders.map((order) => {
                      const expanded = expandedOrderId === order.id;
                      const whatsappUrl = buildWhatsAppUrl(
                        order.customer.phone,
                        buildOrderWhatsAppMessage(order, settings)
                      );
                      return (
                        <div key={order.id} className="border p-4 space-y-3" style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-mono text-sm font-semibold">
                                #{order.number} · {order.customer.name}
                              </p>
                              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                                {formatDateTime(order.createdAt)} · {order.fulfillmentType === 'retirada' ? 'Retirada na loja' : 'Entrega Correios'} · {getPaymentLabel(order.paymentMethod)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-semibold">{formatCurrency(order.total)}</span>
                              <select
                                value={order.status}
                                onChange={(e) => void updateOrderStatus(order.id, e.target.value as OrderStatus)}
                                className="h-8 border px-2 text-xs"
                                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                              >
                                {ORDER_STATUSES.map((s) => (
                                  <option key={s.key} value={s.key}>{s.label}</option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => setExpandedOrderId(expanded ? null : order.id)}
                                className="h-8 border px-2.5 text-xs cursor-pointer"
                                style={{ borderColor: 'var(--border)' }}
                              >
                                {expanded ? 'Ocultar' : 'Detalhes'}
                              </button>
                            </div>
                          </div>

                          {expanded && (
                            <div className="border-t pt-3 space-y-3 text-xs" style={{ borderColor: 'var(--border)' }}>
                              <div className="space-y-1">
                                {order.items.map((item) => (
                                  <p key={item.key}>
                                    {item.quantity}x {item.name} ({item.size} / {item.colorName}) — {formatCurrency(item.unitPrice * item.quantity)}
                                  </p>
                                ))}
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleCopyOrderMsg(order)}
                                  className="inline-flex h-8 items-center gap-1.5 border px-3 cursor-pointer"
                                  style={{ borderColor: 'var(--border-strong)' }}
                                >
                                  <Copy className="h-3 w-3" />
                                  <span>Copiar resumo</span>
                                </button>
                                <a
                                  href={whatsappUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex h-8 items-center gap-1.5 border px-3"
                                  style={{ borderColor: 'var(--border-strong)' }}
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  <span>Abrir WhatsApp</span>
                                </a>
                                {!order.stockRestored && (
                                  <button
                                    type="button"
                                    onClick={() => void restoreOrderStock(order.id)}
                                    className="inline-flex h-8 items-center gap-1.5 border px-3 cursor-pointer"
                                    style={{ borderColor: 'var(--border)' }}
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    <span>Devolver estoque</span>
                                  </button>
                                )}
                                {isAdmin && (
                                  confirmDeleteOrderId === order.id ? (
                                    <span className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const res = await deleteOrder(order.id);
                                          setConfirmDeleteOrderId(null);
                                          if (!res.ok) showToast(res.message);
                                        }}
                                        className="h-8 px-3 font-semibold uppercase tracking-wider cursor-pointer"
                                        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                                      >
                                        Confirmar excluir
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteOrderId(null)}
                                        className="h-8 border px-2.5 cursor-pointer"
                                        style={{ borderColor: 'var(--border)' }}
                                      >
                                        Cancelar
                                      </button>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteOrderId(order.id)}
                                      className="inline-flex h-8 items-center gap-1.5 border px-3 cursor-pointer"
                                      style={{ borderColor: 'var(--border-strong)', color: 'var(--fg)' }}
                                    >
                                      <Trash2 className="h-3 w-3" />
                                      <span>Excluir pedido</span>
                                    </button>
                                  )
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* Customers */}
              {tab === 'clientes' && (
                <div className="space-y-4">
                  <h3 className="font-display text-lg font-semibold">Clientes ({customersList.length})</h3>
                  <div className="overflow-x-auto border" style={{ borderColor: 'var(--border)' }}>
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b uppercase tracking-wider" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--muted)' }}>
                          <th className="p-3">Nome</th>
                          <th className="p-3">Contato</th>
                          <th className="p-3">Pedidos</th>
                          <th className="p-3 text-right">Total gasto</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                        {customersList.map((c, idx) => (
                          <tr key={idx}>
                            <td className="p-3 font-medium">{c.name}</td>
                            <td className="p-3 font-mono" style={{ color: 'var(--muted)' }}>
                              {c.phone}{c.email ? ` · ${c.email}` : ''}
                            </td>
                            <td className="p-3 font-mono">{c.orderCount}</td>
                            <td className="p-3 text-right font-mono font-semibold">{formatCurrency(c.totalSpent)}</td>
                          </tr>
                        ))}
                        {customersList.length === 0 && (
                          <tr>
                            <td colSpan={4} className="p-8 text-center" style={{ color: 'var(--muted)' }}>
                              Os dados de clientes aparecem conforme os pedidos são registrados.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Security Center */}
              {tab === 'seguranca' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="font-display text-lg font-semibold">Central de Segurança</h3>
                    <p className="text-xs" style={{ color: 'var(--muted)' }}>
                      Auditoria imutável (append-only) de logins, alterações administrativas e ações críticas.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="border p-4 text-xs" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                      <p style={{ color: 'var(--muted)' }}>Sessão atual</p>
                      <p className="mt-1 font-mono font-semibold truncate">{user?.email}</p>
                    </div>
                    <div className="border p-4 text-xs" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                      <p style={{ color: 'var(--muted)' }}>Papel RBAC</p>
                      <p className="mt-1 font-semibold uppercase">
                        {adminRole === 'owner' ? 'Proprietário' : adminRole === 'admin' ? 'Administrador' : 'Funcionário'}
                      </p>
                    </div>
                    <div className="border p-4 text-xs" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                      <p style={{ color: 'var(--muted)' }}>Expiração por inatividade</p>
                      <p className="mt-1 font-mono font-semibold">{settings.inactivityMinutes || 20} min</p>
                    </div>
                  </div>

                  <div className="overflow-x-auto border" style={{ borderColor: 'var(--border)' }}>
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b uppercase tracking-wider" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--muted)' }}>
                          <th className="p-3">Severidade</th>
                          <th className="p-3">Ação</th>
                          <th className="p-3">Usuário</th>
                          <th className="p-3">Detalhes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                        {auditLogs.map((log) => (
                          <tr key={log.id}>
                            <td className="p-3 font-mono uppercase text-[10px]">{log.severity}</td>
                            <td className="p-3 font-mono font-medium">{log.action}</td>
                            <td className="p-3 font-mono text-[11px]" style={{ color: 'var(--muted)' }}>{log.actorEmail}</td>
                            <td className="p-3" style={{ color: 'var(--muted)' }}>{log.details || log.target || '—'}</td>
                          </tr>
                        ))}
                        {auditLogs.length === 0 && (
                          <tr>
                            <td colSpan={4} className="p-8 text-center" style={{ color: 'var(--muted)' }}>
                              Nenhum evento de auditoria registrado ainda.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Settings */}
              {tab === 'config' && (
                <form onSubmit={(e) => void handleSaveSettings(e)} className="max-w-3xl space-y-6">
                  <div>
                    <h3 className="font-display text-lg font-semibold">Configurações gerais</h3>
                    <p className="text-xs" style={{ color: 'var(--muted)' }}>
                      Salvas online no Firebase para todos os visitantes.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>Nome da loja</label>
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>WhatsApp (só números)</label>
                      <input
                        type="text"
                        value={draftWhatsapp}
                        onChange={(e) => setDraftWhatsapp(e.target.value)}
                        className="h-10 w-full border px-3 font-mono text-sm outline-none focus-ring"
                        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>Subtítulo</label>
                      <input
                        type="text"
                        value={draftTagline}
                        onChange={(e) => setDraftTagline(e.target.value)}
                        className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>Chave PIX</label>
                      <input
                        type="text"
                        value={draftPixKey}
                        onChange={(e) => setDraftPixKey(e.target.value)}
                        className="h-10 w-full border px-3 font-mono text-sm outline-none focus-ring"
                        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>Titular PIX</label>
                      <input
                        type="text"
                        value={draftPixHolder}
                        onChange={(e) => setDraftPixHolder(e.target.value)}
                        className="h-10 w-full border px-3 text-sm outline-none focus-ring"
                        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                      />
                    </div>
                    <p className="sm:col-span-2 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                      Ao informar a chave Pix real (CNPJ, CPF, e-mail, telefone ou chave aleatória)
                      e o nome do titular, o site gera automaticamente o <strong>QR Code</strong> e o{' '}
                      <strong>código Pix Copia e Cola</strong> no valor exato de cada pedido, abrindo
                      a tela bloqueada de pagamento até a confirmação e envio do comprovante no
                      WhatsApp.
                    </p>
                    <div>
                      <label className="mb-1 block text-xs" style={{ color: 'var(--muted)' }}>Tempo de bloqueio por inatividade (min)</label>
                      <input
                        type="number"
                        min="5"
                        max="240"
                        value={draftInactivity}
                        onChange={(e) => setDraftInactivity(e.target.value)}
                        className="h-10 w-full border px-3 font-mono text-sm outline-none focus-ring"
                        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs uppercase tracking-wider font-semibold" style={{ color: 'var(--muted)' }}>
                      Cupons (CODIGO:PERCENTUAL)
                    </label>
                    <textarea
                      rows={3}
                      value={draftCouponsText}
                      onChange={(e) => setDraftCouponsText(e.target.value)}
                      className="w-full border p-3 font-mono text-sm outline-none focus-ring"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                    />
                  </div>

                  <div className="space-y-3 border-t pt-5" style={{ borderColor: 'var(--border)' }}>
                    <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                      Paleta da boutique
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {THEME_PALETTES.map((palette) => (
                        <button
                          key={palette.id}
                          type="button"
                          onClick={() => setDraftThemeId(palette.id)}
                          className="flex items-center justify-between border p-3 text-xs cursor-pointer"
                          style={{
                            borderColor: draftThemeId === palette.id ? 'var(--accent)' : 'var(--border)',
                            backgroundColor: 'var(--surface)',
                          }}
                        >
                          <span>{palette.label}</span>
                          <span className="flex gap-1">
                            <span className="h-4 w-4 border" style={{ backgroundColor: palette.bg, borderColor: 'var(--border-strong)' }} />
                            <span className="h-4 w-4 border" style={{ backgroundColor: palette.accent, borderColor: 'var(--border-strong)' }} />
                          </span>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setDraftThemeId('custom')}
                        className="flex items-center justify-between border p-3 text-xs cursor-pointer"
                        style={{
                          borderColor: draftThemeId === 'custom' ? 'var(--accent)' : 'var(--border)',
                          backgroundColor: 'var(--surface)',
                        }}
                      >
                        <span>Personalizado</span>
                        <span className="flex gap-1">
                          <input type="color" value={draftCustomBg} onChange={(e) => setDraftCustomBg(e.target.value)} className="h-5 w-5 border-0" />
                          <input type="color" value={draftCustomAccent} onChange={(e) => setDraftCustomAccent(e.target.value)} className="h-5 w-5 border-0" />
                        </span>
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="h-11 px-7 text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    {saving ? 'Salvando...' : 'Salvar configurações'}
                  </button>

                  {isOwnerAdmin && (
                    <div className="border-t pt-6 space-y-3" style={{ borderColor: 'var(--border)' }}>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                          Autorização de e-mail
                        </p>
                        <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                          Adicione e-mails Google verificados com função de Administrador (acesso
                          completo) ou Funcionário (pedidos, entregas e retiradas). A ação pede
                          reconfirmação de identidade.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                        <input
                          type="email"
                          value={newAdminEmail}
                          onChange={(e) => setNewAdminEmail(e.target.value)}
                          placeholder="email@gmail.com"
                          className="h-10 border px-3 text-sm outline-none sm:col-span-5"
                          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                        />
                        <input
                          type="text"
                          value={newAdminLabel}
                          onChange={(e) => setNewAdminLabel(e.target.value)}
                          placeholder="Nome (opcional)"
                          className="h-10 border px-3 text-sm outline-none sm:col-span-3"
                          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                        />
                        <select
                          value={newAdminRole}
                          onChange={(e) => setNewAdminRole(e.target.value as 'admin' | 'staff')}
                          className="h-10 border px-2 text-xs sm:col-span-2"
                          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                        >
                          <option value="admin">Admin</option>
                          <option value="staff">Funcionário</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleAuthorizeEmail()}
                          className="h-10 border px-3 text-xs font-semibold uppercase cursor-pointer sm:col-span-2"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          Autorizar
                        </button>
                      </div>

                      {adminEmails.length > 0 && (
                        <ul className="space-y-1.5 pt-1">
                          {adminEmails.map((em) => (
                            <li
                              key={em.email}
                              className="flex items-center justify-between border px-3 py-2 text-xs"
                              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                            >
                              <span>
                                <strong className="font-mono">{em.email}</strong>
                                <span className="ml-2 uppercase text-[10px]" style={{ color: 'var(--muted)' }}>
                                  {em.role === 'staff' ? 'Funcionário' : 'Administrador'}
                                  {em.label ? ` · ${em.label}` : ''}
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  const conf = await reconfirmIdentity();
                                  if (!conf.ok) return showToast(conf.message);
                                  void removeAdminEmail(em.email);
                                }}
                                className="underline cursor-pointer"
                                style={{ color: 'var(--muted)' }}
                              >
                                Remover
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </form>
              )}

              {/* Backup */}
              {tab === 'backup' && (
                <div className="max-w-2xl space-y-6">
                  <div>
                    <h3 className="font-display text-lg font-semibold">Backup e restauração</h3>
                    <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
                      Exporte uma cópia completa (categorias, produtos, pedidos e configurações) ou
                      restaure com reconfirmação de identidade.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={exportBackup}
                      className="flex h-12 items-center justify-center gap-2 text-xs font-semibold uppercase tracking-wider cursor-pointer"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      <Download className="h-4 w-4" />
                      <span>Baixar backup (.json)</span>
                    </button>
                    <div>
                      <input ref={fileInputRef} type="file" accept="application/json,.json" onChange={(e) => void handleRestoreFile(e)} className="hidden" />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex h-12 w-full items-center justify-center gap-2 border text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        <Upload className="h-4 w-4" />
                        <span>Restaurar backup</span>
                      </button>
                    </div>
                  </div>
                  {backupMessage && (
                    <p className="border p-3 text-xs" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}>
                      {backupMessage.text}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
