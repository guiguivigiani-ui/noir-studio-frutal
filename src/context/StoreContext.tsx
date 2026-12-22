import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
  OFFICIAL_STORE_ADDRESS,
  OFFICIAL_STORE_CEP,
  OFFICIAL_STORE_CITY_STATE,
  OFFICIAL_STORE_NEIGHBORHOOD,
  OFFICIAL_STORE_NUMBER,
  OFFICIAL_STORE_STREET,
  SEED_PRODUCTS,
  THEME_PALETTES,
} from '../data/seed';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  OWNER_EMAIL,
  testConnection,
} from '../lib/firebase';
import {
  AdminEmailRecord,
  AdminRoleType,
  AuditLogEntry,
  BackupPayload,
  CartItem,
  Category,
  CustomerAddress,
  DeliveryStatus,
  FulfillmentType,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  ShippingServiceOption,
  StoreSettings,
} from '../types/store';
import {
  generateId,
  getContrastText,
  getEffectivePrice,
  getSizeStock,
  mapDeliveryToLegacyStatus,
  slugifyCategory,
} from '../utils/format';

const STORAGE_KEYS = {
  cart: 'noir_store_cart_v1',
  favorites: 'noir_store_favorites_v1',
  coupon: 'noir_store_coupon_v1',
  cep: 'noir_store_cep_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function toPublicConfigPayload(settings: StoreSettings) {
  const payload: Record<string, unknown> = {
    storeName: (settings.storeName || 'NOIR STUDIO').trim().slice(0, 80),
    storeTagline: (settings.storeTagline || '').trim().slice(0, 240),
    whatsapp: (settings.whatsapp || '').replace(/\D/g, '').slice(0, 20),
    pixKey: (settings.pixKey || '').trim().slice(0, 140),
    pixHolder: (settings.pixHolder || '').trim().slice(0, 120),
    fixedShipping: Math.max(0, Number(settings.fixedShipping) || 0),
    freeShippingThreshold: Math.max(0, Number(settings.freeShippingThreshold) || 0),
    coupons: (settings.coupons || []).slice(0, 25).map((c) => ({
      code: c.code.trim().toUpperCase().slice(0, 40),
      percent: Math.min(90, Math.max(1, Math.round(Number(c.percent) || 1))),
    })),
    themeId: ['galeria', 'noir', 'pinho_areia', 'custom'].includes(settings.themeId)
      ? settings.themeId
      : 'galeria',
    originName: (settings.originName || 'NOIR STUDIO').trim().slice(0, 100),
    originAddress: (settings.originAddress || OFFICIAL_STORE_ADDRESS).trim().slice(0, 240),
    originCep: (settings.originCep || OFFICIAL_STORE_CEP).trim().slice(0, 12),
    originHours: (settings.originHours || '').trim().slice(0, 160),
    senderName: (settings.senderName || '').trim().slice(0, 140),
    senderDocument: (settings.senderDocument || '').trim().slice(0, 24),
    senderPhone: (settings.senderPhone || '').trim().slice(0, 24),
    senderEmail: (settings.senderEmail || '').trim().slice(0, 160),
    deliveryEnabled: settings.deliveryEnabled !== false,
    pickupEnabled: settings.pickupEnabled !== false,
    correiosServices: (settings.correiosServices || DEFAULT_SETTINGS.correiosServices)
      .slice(0, 12)
      .map((s) => ({
        code: String(s.code).replace(/\D/g, '').slice(0, 10),
        label: String(s.label).trim().slice(0, 40),
        enabled: Boolean(s.enabled),
      })),
    seedDismissed: Boolean(settings.seedDismissed),
    inactivityMinutes: Math.min(240, Math.max(5, Math.round(Number(settings.inactivityMinutes) || 20))),
    updatedAt: serverTimestamp(),
  };
  if (settings.customBg) payload.customBg = settings.customBg.slice(0, 20);
  if (settings.customAccent) payload.customAccent = settings.customAccent.slice(0, 20);
  return payload;
}

function toCategoryPayload(cat: Category) {
  return {
    id: cat.id,
    name: cat.name.trim().slice(0, 60),
    slug: (cat.slug || slugifyCategory(cat.name) || 'categoria').slice(0, 80),
    order: Math.max(0, Math.min(1000, Math.round(Number(cat.order) || 0))),
    active: Boolean(cat.active),
    isSpecial: Boolean(cat.isSpecial),
    createdAt: Number(cat.createdAt) || Date.now(),
    updatedAt: serverTimestamp(),
  };
}

function toProductPayload(product: Product) {
  const promo =
    typeof product.promoPrice === 'number' &&
    product.promoPrice > 0 &&
    product.promoPrice < product.price
      ? Number(product.promoPrice)
      : null;
  const cleanStock: Record<string, number> = {};
  product.sizes.forEach((sz) => {
    cleanStock[sz] = Math.max(0, Math.round(Number(product.stockBySize[sz]) || 0));
  });
  return {
    id: product.id,
    sku: (product.sku || 'NS-001').trim().slice(0, 40),
    name: product.name.trim().slice(0, 140),
    category: (product.category || 'Geral').trim().slice(0, 60),
    description: (product.description || '').trim().slice(0, 1000),
    composition: (product.composition || '').trim().slice(0, 400),
    price: Math.max(0, Number(product.price) || 0),
    promoPrice: promo,
    image: (product.image || '').slice(0, 350000),
    sizes: product.sizes.slice(0, 20),
    colors: product.colors.slice(0, 12).map((c) => ({
      name: (c.name || 'Padrão').trim().slice(0, 40),
      hex: (c.hex || '#141414').slice(0, 20),
    })),
    stockBySize: cleanStock,
    soldCount: Math.max(0, Math.round(Number(product.soldCount) || 0)),
    isNew: Boolean(product.isNew),
    weightGrams: Math.max(0, Math.min(50000, Math.round(Number(product.weightGrams) || 350))),
    heightCm: Math.max(0, Math.min(200, Math.round(Number(product.heightCm) || 4))),
    widthCm: Math.max(0, Math.min(200, Math.round(Number(product.widthCm) || 22))),
    lengthCm: Math.max(0, Math.min(200, Math.round(Number(product.lengthCm) || 30))),
    isExample: Boolean(product.isExample),
    createdAt: Number(product.createdAt) || Date.now(),
    updatedAt: serverTimestamp(),
  };
}

function toOrderPayload(order: Order) {
  const isPickup = order.fulfillmentType === 'retirada';
  const customer: Record<string, string> = {
    name: order.customer.name.trim().slice(0, 140),
    phone: order.customer.phone.trim().slice(0, 30),
  };
  if (order.customer.email?.trim()) {
    customer.email = order.customer.email.trim().slice(0, 160);
  }
  if (order.customer.cpf?.trim()) {
    customer.cpf = order.customer.cpf.trim().slice(0, 20);
  }

  const address: Record<string, string> = isPickup
    ? {
        cep: OFFICIAL_STORE_CEP,
        street: OFFICIAL_STORE_STREET,
        number: OFFICIAL_STORE_NUMBER,
        neighborhood: OFFICIAL_STORE_NEIGHBORHOOD,
        cityState: OFFICIAL_STORE_CITY_STATE,
        reference: 'Retirada presencial na loja',
      }
    : {
        cep: order.address.cep.trim().slice(0, 12),
        street: order.address.street.trim().slice(0, 160),
        number: order.address.number.trim().slice(0, 20),
        neighborhood: order.address.neighborhood.trim().slice(0, 100),
        cityState: order.address.cityState.trim().slice(0, 100),
      };

  if (!isPickup && order.address.complement?.trim()) {
    address.complement = order.address.complement.trim().slice(0, 80);
  }
  if (!isPickup && order.address.reference?.trim()) {
    address.reference = order.address.reference.trim().slice(0, 200);
  }

  const payload: Record<string, unknown> = {
    id: order.id,
    number: Math.max(1000, Math.round(Number(order.number) || 1001)),
    createdAt: Number(order.createdAt) || Date.now(),
    serverCreatedAt: serverTimestamp(),
    fulfillmentType: isPickup ? 'retirada' : 'entrega',
    status: 'aguardando',
    deliveryStatus: 'aguardando_pagamento',
    stockRestored: false,
    customer,
    address,
    items: order.items.slice(0, 50).map((item) => ({
      key: item.key,
      productId: item.productId,
      name: item.name.slice(0, 140),
      sku: item.sku.slice(0, 40),
      image: item.image.length <= 2000 ? item.image : '',
      size: item.size.slice(0, 20),
      colorName: item.colorName.slice(0, 40),
      colorHex: item.colorHex.slice(0, 20),
      unitPrice: Math.max(0, Number(item.unitPrice) || 0),
      originalPrice: Math.max(0, Number(item.originalPrice) || 0),
      quantity: Math.max(1, Math.round(Number(item.quantity) || 1)),
    })),
    subtotal: Math.max(0, Number(order.subtotal) || 0),
    discount: Math.max(0, Number(order.discount) || 0),
    shipping: isPickup ? 0 : Math.max(0, Number(order.shipping) || 0),
    total: Math.max(0, Number(order.total) || 0),
    paymentMethod: order.paymentMethod,
  };
  if (order.userId) {
    payload.userId = order.userId.slice(0, 128);
  }
  if (!isPickup && order.shippingService) {
    payload.shippingService = {
      code: String(order.shippingService.code).slice(0, 20),
      name: String(order.shippingService.name).slice(0, 60),
      price: Math.max(0, Number(order.shippingService.price) || 0),
      deadlineDays: Math.max(0, Math.round(Number(order.shippingService.deadlineDays) || 0)),
      carrier: String(order.shippingService.carrier || 'Correios').slice(0, 40),
    };
  }
  if (order.couponCode?.trim()) {
    payload.couponCode = order.couponCode.trim().slice(0, 40);
  }
  if (order.notes?.trim()) {
    payload.notes = order.notes.trim().slice(0, 500);
  }
  return payload;
}

interface PlaceOrderInput {
  fulfillmentType: FulfillmentType;
  customer: {
    name: string;
    phone: string;
    email?: string;
    cpf?: string;
  };
  address: CustomerAddress;
  shippingService?: ShippingServiceOption | null;
  paymentMethod: PaymentMethod;
  notes?: string;
}

interface StoreContextValue {
  categories: Category[];
  products: Product[];
  orders: Order[];
  myOrders: Order[];
  auditLogs: AuditLogEntry[];
  settings: StoreSettings;
  cart: CartItem[];
  favorites: string[];
  couponCode: string;
  cep: string;
  selectedShippingQuote: ShippingServiceOption | null;
  toastMessage: string | null;

  // Cloud & Auth state
  authReady: boolean;
  user: User | null;
  adminRole: AdminRoleType | null;
  isAdmin: boolean; // owner or admin
  isStaff: boolean; // owner, admin, or staff
  isOwnerAdmin: boolean;
  adminEmails: AdminEmailRecord[];
  cloudCatalogEmpty: boolean;
  cloudCategoriesEmpty: boolean;
  cloudReady: boolean;
  signInGoogle: () => Promise<{ ok: boolean; user?: User; message: string }>;
  signInAdmin: () => Promise<{ ok: boolean; message: string }>;
  signOutUser: () => Promise<void>;
  reconfirmIdentity: () => Promise<{ ok: boolean; message: string }>;
  addAdminEmail: (
    email: string,
    role?: 'admin' | 'staff',
    label?: string
  ) => Promise<{ ok: boolean; message: string }>;
  removeAdminEmail: (email: string) => Promise<void>;
  logAuditEvent: (
    action: string,
    severity?: 'info' | 'warning' | 'critical',
    target?: string,
    details?: string
  ) => Promise<void>;

  // Derived cart totals
  cartCount: number;
  cartSubtotal: number;
  cartDiscount: number;
  activeCoupon: { code: string; percent: number } | null;
  cartShipping: number | null;
  cartTotal: number;
  amountForFreeShipping: number;

  // UI helpers
  showToast: (msg: string) => void;
  setCep: (cep: string) => void;
  setSelectedShippingQuote: (quote: ShippingServiceOption | null) => void;
  applyCoupon: (code: string) => { ok: boolean; message: string };
  removeCoupon: () => void;

  // Customer actions
  toggleFavorite: (productId: string) => void;
  isFavorite: (productId: string) => boolean;
  addToCart: (
    product: Product,
    size: string,
    colorName: string,
    colorHex: string,
    quantity: number
  ) => { ok: boolean; message: string };
  updateCartQty: (key: string, delta: number) => void;
  removeFromCart: (key: string) => void;
  clearCart: () => void;
  placeOrder: (input: PlaceOrderInput) => Promise<{ ok: boolean; order?: Order; message?: string }>;

  // Merchant actions
  saveCategory: (cat: Category) => Promise<{ ok: boolean; message: string }>;
  deleteCategory: (categoryId: string) => Promise<void>;
  seedDefaultCategories: () => Promise<{ ok: boolean; message: string }>;
  saveProduct: (product: Product) => Promise<{ ok: boolean; message: string }>;
  deleteProduct: (productId: string) => Promise<void>;
  removeExampleProducts: () => Promise<{ ok: boolean; message: string }>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  updateOrderFulfillment: (
    orderId: string,
    deliveryStatus: DeliveryStatus,
    trackingCode?: string
  ) => Promise<{ ok: boolean; message: string }>;
  restoreOrderStock: (orderId: string) => Promise<void>;
  deleteOrder: (orderId: string) => Promise<{ ok: boolean; message: string }>;
  clearAllOrders: () => Promise<{ ok: boolean; message: string }>;
  updateSettings: (next: StoreSettings) => Promise<{ ok: boolean; message: string }>;
  exportBackup: () => void;
  importBackup: (jsonText: string) => Promise<{ ok: boolean; message: string }>;
  resetDemoProducts: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [cart, setCart] = useState<CartItem[]>(() =>
    readStorage<CartItem[]>(STORAGE_KEYS.cart, [])
  );
  const [favorites, setFavorites] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.favorites, [])
  );
  const [couponCode, setCouponCode] = useState<string>(() =>
    readStorage<string>(STORAGE_KEYS.coupon, '')
  );
  const [cep, setCepState] = useState<string>(() =>
    readStorage<string>(STORAGE_KEYS.cep, '')
  );
  const [selectedShippingQuote, setSelectedShippingQuote] = useState<ShippingServiceOption | null>(
    null
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Firebase Auth & Cloud sync states
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [adminRole, setAdminRole] = useState<AdminRoleType | null>(null);
  const [adminEmails, setAdminEmails] = useState<AdminEmailRecord[]>([]);
  const [cloudReady, setCloudReady] = useState(false);
  const [cloudCatalogEmpty, setCloudCatalogEmpty] = useState(false);
  const [cloudCategoriesEmpty, setCloudCategoriesEmpty] = useState(true);
  const [rawProductsLoaded, setRawProductsLoaded] = useState(false);

  const isOwnerAdmin = adminRole === 'owner';
  const isAdmin = adminRole === 'owner' || adminRole === 'admin';
  const isStaff = adminRole === 'owner' || adminRole === 'admin' || adminRole === 'staff';

  // Helper: write tamper-proof audit entry
  const logAuditEvent = useCallback(
    async (
      action: string,
      severity: 'info' | 'warning' | 'critical' = 'info',
      target = '',
      details = ''
    ) => {
      const current = auth.currentUser;
      if (!current) return;
      const id = generateId('aud');
      try {
        await setDoc(doc(db, 'auditLogs', id), {
          id,
          actorEmail: (current.email || 'desconhecido').slice(0, 160),
          actorUid: current.uid.slice(0, 128),
          action: action.slice(0, 100),
          target: target.slice(0, 160),
          details: details.slice(0, 500),
          severity,
          userAgent: (navigator.userAgent || '').slice(0, 240),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Falha ao registrar log de auditoria:', err);
      }
    },
    []
  );

  // 1. Test connection once at boot
  useEffect(() => {
    void testConnection();
  }, []);

  // 2. Listen to Google Auth & verify RBAC role (owner / admin / staff)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setAdminRole(null);
        setAdminEmails([]);
        setOrders([]);
        setMyOrders([]);
        setAuditLogs([]);
        setAuthReady(true);
        return;
      }
      const normalizedEmail = (currentUser.email || '').trim().toLowerCase();
      if (currentUser.emailVerified && normalizedEmail === OWNER_EMAIL) {
        setAdminRole('owner');
        setAuthReady(true);
        return;
      }
      if (currentUser.emailVerified) {
        try {
          const [uidSnap, emailSnap] = await Promise.all([
            getDoc(doc(db, 'admins', currentUser.uid)).catch(() => null),
            normalizedEmail
              ? getDoc(doc(db, 'adminEmails', normalizedEmail)).catch(() => null)
              : Promise.resolve(null),
          ]);
          if (uidSnap?.exists()) {
            const r = uidSnap.data()?.role;
            setAdminRole(r === 'staff' ? 'staff' : 'admin');
          } else if (emailSnap?.exists() && emailSnap.data()?.active === true) {
            const r = emailSnap.data()?.role;
            setAdminRole(r === 'staff' ? 'staff' : 'admin');
          } else {
            setAdminRole(null);
          }
        } catch {
          setAdminRole(null);
        }
      } else {
        setAdminRole(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // 2b. Master owner live listener on delegated admin emails
  useEffect(() => {
    if (!authReady || !isOwnerAdmin) return;
    const path = 'adminEmails';
    const unsubscribe = onSnapshot(
      query(collection(db, path), where('active', '==', true), limit(50)),
      (snap) => {
        setAdminEmails(
          snap.docs
            .filter((d) => d.data()?.active === true)
            .map((d): AdminEmailRecord => {
              const data = d.data() as Partial<AdminEmailRecord>;
              return {
                email: d.id,
                active: true,
                role: data.role === 'staff' ? 'staff' : 'admin',
                label: data.label || '',
              };
            })
            .sort((a, b) => a.email.localeCompare(b.email))
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsubscribe;
  }, [authReady, isOwnerAdmin]);

  // 3. Live listener on public storeConfig/public
  useEffect(() => {
    const path = 'storeConfig/public';
    const unsubscribe = onSnapshot(
      doc(db, 'storeConfig', 'public'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<StoreSettings>;
          setSettings({
            ...DEFAULT_SETTINGS,
            ...data,
            storeName: data.storeName ?? DEFAULT_SETTINGS.storeName,
            storeTagline: data.storeTagline ?? DEFAULT_SETTINGS.storeTagline,
            originAddress: data.originAddress || OFFICIAL_STORE_ADDRESS,
            originCep: data.originCep || OFFICIAL_STORE_CEP,
            coupons: Array.isArray(data.coupons) ? data.coupons : DEFAULT_SETTINGS.coupons,
            correiosServices:
              Array.isArray(data.correiosServices) && data.correiosServices.length > 0
                ? data.correiosServices
                : DEFAULT_SETTINGS.correiosServices,
            deliveryEnabled: data.deliveryEnabled !== false,
            pickupEnabled: data.pickupEnabled !== false,
            seedDismissed: Boolean(data.seedDismissed),
            inactivityMinutes:
              typeof data.inactivityMinutes === 'number' ? data.inactivityMinutes : 20,
          });
        }
        setCloudReady(true);
      },
      (error) => {
        console.warn('Erro ao ouvir configurações da nuvem:', path, error);
        setCloudReady(true);
      }
    );
    return unsubscribe;
  }, []);

  // 4. Live listener on public categories
  useEffect(() => {
    const path = 'categories';
    const unsubscribe = onSnapshot(
      query(collection(db, path), where('order', '>=', 0), orderBy('order', 'asc'), limit(100)),
      (snap) => {
        if (snap.empty) {
          setCloudCategoriesEmpty(true);
          setCategories(DEFAULT_CATEGORIES);
          return;
        }
        setCloudCategoriesEmpty(false);
        const list = snap.docs.map((d) => ({
          ...(d.data() as Category),
          id: d.id,
        }));
        list.sort((a, b) => (a.order || 0) - (b.order || 0));
        setCategories(list);
      },
      (error) => {
        console.warn('Erro ao ouvir categorias:', path, error);
        setCategories(DEFAULT_CATEGORIES);
      }
    );
    return unsubscribe;
  }, []);

  // 5. Live listener on public products catalog
  useEffect(() => {
    const path = 'products';
    const unsubscribe = onSnapshot(
      query(collection(db, path), where('price', '>=', 0), limit(200)),
      (snap) => {
        setRawProductsLoaded(true);
        if (snap.empty) {
          setCloudCatalogEmpty(true);
          return;
        }
        setCloudCatalogEmpty(false);
        const list: Product[] = snap.docs.map((d) => {
          const data = d.data() as Product;
          return {
            ...data,
            id: d.id,
            promoPrice: data.promoPrice ?? null,
          };
        });
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setProducts(list);
      },
      (error) => {
        console.warn('Erro ao ouvir catálogo na nuvem:', path, error);
        setRawProductsLoaded(true);
      }
    );
    return unsubscribe;
  }, []);

  // Respect seedDismissed so deleting all products leaves the storefront truly empty!
  useEffect(() => {
    if (!rawProductsLoaded || !cloudReady) return;
    if (cloudCatalogEmpty) {
      if (settings.seedDismissed) {
        setProducts([]);
      } else {
        setProducts(SEED_PRODUCTS);
      }
    }
  }, [rawProductsLoaded, cloudReady, cloudCatalogEmpty, settings.seedDismissed]);

  // 6. Live listener on ALL orders (STRICTLY staff/admin-only)
  useEffect(() => {
    if (!authReady || !isStaff) return;
    const path = 'orders';
    const unsubscribe = onSnapshot(
      query(collection(db, path), where('number', '>=', 0), limit(200)),
      (snap) => {
        const list: Order[] = snap.docs
          .map((d) => ({
            ...(d.data() as Order),
            id: d.id,
          }))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setOrders(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsubscribe;
  }, [authReady, isStaff]);

  // 7. Live listener on logged-in shopper's OWN orders ("Meus Pedidos")
  useEffect(() => {
    if (!authReady || !user) {
      setMyOrders([]);
      return;
    }
    const path = 'orders';
    const q = query(collection(db, path), where('userId', '==', user.uid), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: Order[] = snap.docs.map((d) => ({
          ...(d.data() as Order),
          id: d.id,
        }));
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setMyOrders(list);
      },
      (error) => {
        console.warn('Erro ao carregar Meus Pedidos:', error);
      }
    );
    return unsubscribe;
  }, [authReady, user]);

  // 8. Live listener on immutable audit logs (full Admin / Owner only)
  useEffect(() => {
    if (!authReady || !isAdmin) return;
    const path = 'auditLogs';
    const q = query(
      collection(db, path),
      where('severity', 'in', ['info', 'warning', 'critical']),
      limit(120)
    );
    const toMillis = (val: unknown): number => {
      if (typeof val === 'number') return val;
      if (val && typeof val === 'object') {
        if ('toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
          return (val as { toMillis: () => number }).toMillis();
        }
        if ('seconds' in val && typeof (val as { seconds: number }).seconds === 'number') {
          return (val as { seconds: number }).seconds * 1000;
        }
      }
      return 0;
    };
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: AuditLogEntry[] = snap.docs
          .map((d) => ({
            ...(d.data() as AuditLogEntry),
            id: d.id,
          }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setAuditLogs(list);
      },
      (error) => {
        console.warn('Erro ao carregar auditoria (index/regras):', error);
      }
    );
    return unsubscribe;
  }, [authReady, isAdmin]);

  // Persist customer local preferences
  useEffect(() => {
    writeStorage(STORAGE_KEYS.cart, cart);
  }, [cart]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.favorites, favorites);
  }, [favorites]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.coupon, couponCode);
  }, [couponCode]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.cep, cep);
  }, [cep]);

  // Apply dynamic theme tokens via CSS variables
  useEffect(() => {
    const preset = THEME_PALETTES.find((t) => t.id === settings.themeId) || THEME_PALETTES[0];
    const root = document.documentElement;
    const bg = settings.themeId === 'custom' && settings.customBg ? settings.customBg : preset.bg;
    const accent =
      settings.themeId === 'custom' && settings.customAccent ? settings.customAccent : preset.accent;

    if (settings.themeId === 'custom') {
      const bgIsLight = getContrastText(bg) === '#080808';
      root.style.setProperty('--bg', bg);
      root.style.setProperty('--surface', bgIsLight ? '#f2efea' : '#141414');
      root.style.setProperty('--surface-elevated', bgIsLight ? '#ffffff' : '#1c1c1c');
      root.style.setProperty('--border', bgIsLight ? '#e2dcd3' : '#2a2a2a');
      root.style.setProperty('--border-strong', bgIsLight ? '#b2a89a' : '#424242');
      root.style.setProperty('--fg', bgIsLight ? '#11100e' : '#f5f5f5');
      root.style.setProperty('--muted', bgIsLight ? '#615a52' : '#9a9a9a');
      root.style.setProperty('--accent', accent);
      root.style.setProperty('--accent-fg', getContrastText(accent));
    } else {
      root.style.setProperty('--bg', preset.bg);
      root.style.setProperty('--surface', preset.surface);
      root.style.setProperty('--surface-elevated', preset.surfaceElevated);
      root.style.setProperty('--border', preset.border);
      root.style.setProperty('--border-strong', preset.borderStrong);
      root.style.setProperty('--fg', preset.fg);
      root.style.setProperty('--muted', preset.muted);
      root.style.setProperty('--accent', preset.accent);
      root.style.setProperty('--accent-fg', preset.accentFg);
    }
    document.title = `${settings.storeName} — Moda Feminina`;
  }, [settings.themeId, settings.customBg, settings.customAccent, settings.storeName]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const signInGoogle = useCallback(async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      showToast(`Bem-vindo(a), ${cred.user.displayName || cred.user.email}.`);
      return { ok: true, user: cred.user, message: 'Login realizado com sucesso.' };
    } catch (error) {
      return {
        ok: false,
        message:
          error instanceof Error && error.message.includes('popup-closed')
            ? 'Login cancelado.'
            : 'Não foi possível concluir o login com Google.',
      };
    }
  }, [showToast]);

  const signInAdmin = useCallback(async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const email = (cred.user.email || '').trim().toLowerCase();
      if (cred.user.emailVerified && email === OWNER_EMAIL) {
        setAdminRole('owner');
        void logAuditEvent('admin_login', 'info', email, 'Proprietário master entrou no painel.');
        showToast('Acesso de proprietário liberado.');
        return { ok: true, message: 'Acesso liberado.' };
      }
      if (cred.user.emailVerified) {
        const [uidSnap, emailSnap] = await Promise.all([
          getDoc(doc(db, 'admins', cred.user.uid)).catch(() => null),
          email ? getDoc(doc(db, 'adminEmails', email)).catch(() => null) : Promise.resolve(null),
        ]);
        if (uidSnap?.exists()) {
          const r = uidSnap.data()?.role === 'staff' ? 'staff' : 'admin';
          setAdminRole(r);
          void logAuditEvent('admin_login', 'info', email, `Acesso liberado (papel: ${r}).`);
          showToast('Acesso ao painel liberado.');
          return { ok: true, message: 'Acesso liberado.' };
        }
        if (emailSnap?.exists() && emailSnap.data()?.active === true) {
          const r = emailSnap.data()?.role === 'staff' ? 'staff' : 'admin';
          setAdminRole(r);
          void logAuditEvent('admin_login', 'info', email, `Acesso liberado (papel: ${r}).`);
          showToast('Acesso ao painel liberado.');
          return { ok: true, message: 'Acesso liberado.' };
        }
      }
      return {
        ok: false,
        message: `Esta conta ainda não possui permissão administrativa.`,
      };
    } catch (error) {
      return {
        ok: false,
        message:
          error instanceof Error && error.message.includes('popup-closed')
            ? 'Login cancelado.'
            : 'Não foi possível concluir o login com Google.',
      };
    }
  }, [logAuditEvent, showToast]);

  const reconfirmIdentity = useCallback(async () => {
    try {
      const currentEmail = (auth.currentUser?.email || '').toLowerCase();
      const cred = await signInWithPopup(auth, googleProvider);
      if ((cred.user.email || '').toLowerCase() !== currentEmail) {
        return {
          ok: false,
          message: 'Use a mesma conta Google da sessão atual para confirmar sua identidade.',
        };
      }
      void logAuditEvent('identity_reconfirmed', 'info', currentEmail, 'Identidade reconfirmada para ação crítica.');
      return { ok: true, message: 'Identidade confirmada.' };
    } catch {
      return { ok: false, message: 'Reconfirmação cancelada ou falhou.' };
    }
  }, [logAuditEvent]);

  const signOutUser = useCallback(async () => {
    if (isStaff) {
      await logAuditEvent('admin_logout', 'info', auth.currentUser?.email || '', 'Sessão encerrada.');
    }
    await signOut(auth);
    setAdminRole(null);
    setAdminEmails([]);
    setOrders([]);
    setMyOrders([]);
    setAuditLogs([]);
    showToast('Sessão encerrada.');
  }, [isStaff, logAuditEvent, showToast]);

  const addAdminEmail = useCallback(
    async (rawEmail: string, role: 'admin' | 'staff' = 'admin', label = '') => {
      if (!isOwnerAdmin) {
        return { ok: false, message: 'Apenas o proprietário principal pode autorizar e-mails.' };
      }
      const email = rawEmail.trim().toLowerCase();
      if (!email || !email.includes('@') || email.length < 5 || email.length > 160) {
        return { ok: false, message: 'Informe um e-mail Google válido.' };
      }
      const path = `adminEmails/${email}`;
      try {
        await setDoc(doc(db, 'adminEmails', email), {
          email,
          active: true,
          role,
          label: label.trim().slice(0, 80),
        });
        await logAuditEvent('admin_email_added', 'critical', email, `E-mail autorizado como ${role}.`);
        showToast(`E-mail ${email} autorizado (${role === 'staff' ? 'Funcionário' : 'Administrador'}).`);
        return { ok: true, message: 'E-mail autorizado.' };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
        return { ok: false, message: 'Erro ao autorizar e-mail.' };
      }
    },
    [isOwnerAdmin, logAuditEvent, showToast]
  );

  const removeAdminEmail = useCallback(
    async (email: string) => {
      if (!isOwnerAdmin) return;
      const path = `adminEmails/${email}`;
      try {
        await deleteDoc(doc(db, 'adminEmails', email));
        await logAuditEvent('admin_email_removed', 'critical', email, 'Acesso administrativo revogado.');
        showToast(`Acesso de ${email} removido.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [isOwnerAdmin, logAuditEvent, showToast]
  );

  const setCep = useCallback((value: string) => {
    setCepState(value);
    setSelectedShippingQuote(null);
  }, []);

  const syncedCart = useMemo(() => {
    return cart.map((item) => {
      const p = products.find((prod) => prod.id === item.productId);
      if (!p) return item;
      return {
        ...item,
        name: p.name,
        image: p.image,
        unitPrice: getEffectivePrice(p),
        originalPrice: p.price,
        weightGrams: p.weightGrams ?? item.weightGrams ?? 350,
        heightCm: p.heightCm ?? item.heightCm ?? 4,
        widthCm: p.widthCm ?? item.widthCm ?? 22,
        lengthCm: p.lengthCm ?? item.lengthCm ?? 30,
      };
    });
  }, [cart, products]);

  const cartCount = useMemo(
    () => syncedCart.reduce((acc, item) => acc + item.quantity, 0),
    [syncedCart]
  );

  const cartSubtotal = useMemo(
    () => syncedCart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0),
    [syncedCart]
  );

  const activeCoupon = useMemo(() => {
    if (!couponCode) return null;
    const normalized = couponCode.trim().toUpperCase();
    return settings.coupons.find((c) => c.code.toUpperCase() === normalized) || null;
  }, [couponCode, settings.coupons]);

  const cartDiscount = useMemo(() => {
    if (!activeCoupon || cartSubtotal <= 0) return 0;
    return Number(((cartSubtotal * activeCoupon.percent) / 100).toFixed(2));
  }, [activeCoupon, cartSubtotal]);

  const subtotalAfterDiscount = Math.max(0, cartSubtotal - cartDiscount);

  const cartShipping = useMemo(() => {
    if (syncedCart.length === 0) return 0;
    if (selectedShippingQuote) return selectedShippingQuote.price;
    return null;
  }, [syncedCart.length, selectedShippingQuote]);

  const amountForFreeShipping = useMemo(() => {
    if (settings.freeShippingThreshold <= 0) return 0;
    return Math.max(0, settings.freeShippingThreshold - subtotalAfterDiscount);
  }, [settings.freeShippingThreshold, subtotalAfterDiscount]);

  const cartTotal = useMemo(() => {
    return Math.max(0, subtotalAfterDiscount + (cartShipping ?? 0));
  }, [subtotalAfterDiscount, cartShipping]);

  const applyCoupon = useCallback(
    (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      if (!code) return { ok: false, message: 'Digite um código de cupom.' };
      const found = settings.coupons.find((c) => c.code.toUpperCase() === code);
      if (!found) return { ok: false, message: 'Cupom inválido ou expirado.' };
      setCouponCode(found.code);
      showToast(`Cupom ${found.code} (${found.percent}% OFF) aplicado.`);
      return { ok: true, message: `Cupom ${found.code} aplicado: ${found.percent}% de desconto.` };
    },
    [settings.coupons, showToast]
  );

  const removeCoupon = useCallback(() => {
    setCouponCode('');
    showToast('Cupom removido.');
  }, [showToast]);

  const toggleFavorite = useCallback(
    (productId: string) => {
      setFavorites((prev) => {
        const exists = prev.includes(productId);
        showToast(exists ? 'Removido dos favoritos.' : 'Salvo nos favoritos.');
        return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
      });
    },
    [showToast]
  );

  const isFavorite = useCallback((productId: string) => favorites.includes(productId), [favorites]);

  const addToCart = useCallback(
    (product: Product, size: string, colorName: string, colorHex: string, quantity: number) => {
      const available = getSizeStock(product, size);
      if (available <= 0) {
        return { ok: false, message: `Tamanho ${size} esgotado.` };
      }
      const key = `${product.id}__${size}__${colorName}`;
      const totalForSizeInCart = cart
        .filter((i) => i.productId === product.id && i.size === size)
        .reduce((acc, i) => acc + i.quantity, 0);

      if (totalForSizeInCart + quantity > available) {
        const remaining = available - totalForSizeInCart;
        return {
          ok: false,
          message:
            remaining > 0
              ? `Apenas ${remaining} un. disponível(is) para adicionar no tamanho ${size}.`
              : `Você já adicionou todo o estoque disponível do tamanho ${size}.`,
        };
      }

      setCart((prev) => {
        const existingIndex = prev.findIndex((item) => item.key === key);
        if (existingIndex >= 0) {
          const next = [...prev];
          next[existingIndex] = {
            ...next[existingIndex],
            quantity: next[existingIndex].quantity + quantity,
            unitPrice: getEffectivePrice(product),
            originalPrice: product.price,
          };
          return next;
        }
        return [
          ...prev,
          {
            key,
            productId: product.id,
            name: product.name,
            sku: product.sku,
            image: product.image,
            size,
            colorName,
            colorHex,
            unitPrice: getEffectivePrice(product),
            originalPrice: product.price,
            quantity,
            weightGrams: product.weightGrams ?? 350,
            heightCm: product.heightCm ?? 4,
            widthCm: product.widthCm ?? 22,
            lengthCm: product.lengthCm ?? 30,
          },
        ];
      });
      setSelectedShippingQuote(null);
      showToast(`${product.name} (${size}) adicionado à sacola.`);
      return { ok: true, message: 'Adicionado à sacola.' };
    },
    [cart, showToast]
  );

  const updateCartQty = useCallback(
    (key: string, delta: number) => {
      setCart((prev) => {
        const target = prev.find((i) => i.key === key);
        if (!target) return prev;
        const nextQty = target.quantity + delta;
        if (nextQty <= 0) return prev.filter((i) => i.key !== key);
        const product = products.find((p) => p.id === target.productId);
        if (product) {
          const available = getSizeStock(product, target.size);
          const otherSameSize = prev
            .filter((i) => i.key !== key && i.productId === target.productId && i.size === target.size)
            .reduce((acc, i) => acc + i.quantity, 0);
          if (otherSameSize + nextQty > available) {
            showToast(`Estoque máximo atingido para o tamanho ${target.size}.`);
            return prev;
          }
        }
        return prev.map((i) => (i.key === key ? { ...i, quantity: nextQty } : i));
      });
      setSelectedShippingQuote(null);
    },
    [products, showToast]
  );

  const removeFromCart = useCallback(
    (key: string) => {
      setCart((prev) => prev.filter((i) => i.key !== key));
      setSelectedShippingQuote(null);
      showToast('Item removido da sacola.');
    },
    [showToast]
  );

  const clearCart = useCallback(() => {
    setCart([]);
    setSelectedShippingQuote(null);
  }, []);

  const placeOrder = useCallback(
    async (input: PlaceOrderInput) => {
      if (syncedCart.length === 0) {
        return { ok: false, message: 'Sua sacola está vazia.' };
      }

      const isPickup = input.fulfillmentType === 'retirada';
      if (!isPickup && !input.shippingService) {
        return {
          ok: false,
          message: 'Selecione uma modalidade real de frete dos Correios antes de finalizar.',
        };
      }

      // Check real stock before creating order
      const neededByKey = new Map<string, number>();
      for (const item of syncedCart) {
        const mapKey = `${item.productId}__${item.size}`;
        neededByKey.set(mapKey, (neededByKey.get(mapKey) || 0) + item.quantity);
      }
      for (const [mapKey, neededQty] of neededByKey.entries()) {
        const [productId, size] = mapKey.split('__');
        const product = products.find((p) => p.id === productId);
        if (!product) {
          return { ok: false, message: 'Uma das peças não está mais disponível.' };
        }
        const available = getSizeStock(product, size);
        if (neededQty > available) {
          return {
            ok: false,
            message: `Estoque insuficiente para ${product.name} (${size}). Disponível: ${available}.`,
          };
        }
      }

      const finalShipping = isPickup ? 0 : Math.max(0, Number(input.shippingService?.price) || 0);
      const finalTotal = Math.max(0, Number((subtotalAfterDiscount + finalShipping).toFixed(2)));
      const orderNum = 1000 + (Math.floor(Date.now() / 1000) % 89999);

      const order: Order = {
        id: generateId('ord'),
        number: orderNum,
        userId: user?.uid || undefined,
        createdAt: Date.now(),
        fulfillmentType: input.fulfillmentType,
        status: 'aguardando',
        deliveryStatus: 'aguardando_pagamento',
        stockRestored: false,
        customer: {
          name: input.customer.name.trim(),
          phone: input.customer.phone.trim(),
          email: input.customer.email?.trim() || undefined,
          cpf: input.customer.cpf?.trim() || undefined,
        },
        address: isPickup
          ? {
              cep: OFFICIAL_STORE_CEP,
              street: OFFICIAL_STORE_STREET,
              number: OFFICIAL_STORE_NUMBER,
              neighborhood: OFFICIAL_STORE_NEIGHBORHOOD,
              cityState: OFFICIAL_STORE_CITY_STATE,
              reference: 'Retirada na loja física',
            }
          : {
              ...input.address,
              complement: input.address.complement?.trim() || undefined,
              reference: input.address.reference?.trim() || undefined,
            },
        items: syncedCart,
        shippingService: isPickup ? undefined : input.shippingService || undefined,
        subtotal: cartSubtotal,
        discount: cartDiscount,
        couponCode: activeCoupon?.code,
        shipping: finalShipping,
        total: finalTotal,
        paymentMethod: input.paymentMethod,
        notes: input.notes?.trim() || undefined,
      };

      // Strictly persist order to Firestore — DO NOT silently fake success!
      try {
        await setDoc(doc(db, 'orders', order.id), toOrderPayload(order));
      } catch (error) {
        console.error('Erro ao salvar pedido no Firestore:', error);
        return {
          ok: false,
          message:
            'Não foi possível registrar seu pedido na nuvem agora. Verifique sua conexão e tente novamente.',
        };
      }

      // If admin is signed in, deduct real stock in Firestore immediately
      if (isAdmin && !cloudCatalogEmpty) {
        try {
          const batch = writeBatch(db);
          products.forEach((prod) => {
            const orderedForProd = syncedCart.filter((i) => i.productId === prod.id);
            if (orderedForProd.length === 0) return;
            const nextStock = { ...prod.stockBySize };
            let totalQtyOrdered = 0;
            orderedForProd.forEach((item) => {
              nextStock[item.size] = Math.max(0, (nextStock[item.size] ?? 0) - item.quantity);
              totalQtyOrdered += item.quantity;
            });
            batch.update(doc(db, 'products', prod.id), toProductPayload({
              ...prod,
              stockBySize: nextStock,
              soldCount: (prod.soldCount || 0) + totalQtyOrdered,
            }));
          });
          await batch.commit();
        } catch (error) {
          console.warn('Falha ao atualizar estoque automático:', error);
        }
      }

      setCart([]);
      setCouponCode('');
      setSelectedShippingQuote(null);
      if (!isPickup && input.address.cep) {
        setCepState(input.address.cep);
      }
      return { ok: true, order };
    },
    [
      syncedCart,
      products,
      subtotalAfterDiscount,
      cartSubtotal,
      cartDiscount,
      activeCoupon?.code,
      user?.uid,
      isAdmin,
      cloudCatalogEmpty,
    ]
  );

  // Category CRUD
  const saveCategory = useCallback(
    async (cat: Category) => {
      if (!isAdmin) return { ok: false, message: 'Apenas administradores podem gerenciar categorias.' };
      try {
        await setDoc(doc(db, 'categories', cat.id), toCategoryPayload(cat));
        await logAuditEvent('category_saved', 'info', cat.name, `Categoria ${cat.name} salva.`);
        showToast(`Categoria "${cat.name}" salva.`);
        return { ok: true, message: 'Categoria salva.' };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `categories/${cat.id}`);
        return { ok: false, message: 'Erro ao salvar categoria.' };
      }
    },
    [isAdmin, logAuditEvent, showToast]
  );

  const deleteCategory = useCallback(
    async (categoryId: string) => {
      if (!isAdmin) return;
      try {
        await deleteDoc(doc(db, 'categories', categoryId));
        await logAuditEvent('category_deleted', 'warning', categoryId, 'Categoria excluída.');
        showToast('Categoria removida.');
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `categories/${categoryId}`);
      }
    },
    [isAdmin, logAuditEvent, showToast]
  );

  const seedDefaultCategories = useCallback(async () => {
    if (!isAdmin) return { ok: false, message: 'Apenas administradores podem publicar categorias.' };
    try {
      const batch = writeBatch(db);
      DEFAULT_CATEGORIES.forEach((cat) => {
        batch.set(doc(db, 'categories', cat.id), toCategoryPayload(cat));
      });
      await batch.commit();
      await logAuditEvent('categories_seeded', 'info', 'categories', '14 categorias padrão publicadas.');
      showToast('14 categorias de moda feminina publicadas na nuvem.');
      return { ok: true, message: 'Categorias publicadas.' };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'categories');
      return { ok: false, message: 'Erro ao publicar categorias.' };
    }
  }, [isAdmin, logAuditEvent, showToast]);

  // Product CRUD
  const saveProduct = useCallback(
    async (product: Product) => {
      if (!isAdmin) {
        return { ok: false, message: 'Apenas administradores podem salvar peças.' };
      }
      if (product.image.length > 350000) {
        return {
          ok: false,
          message: 'Foto muito grande para salvar na nuvem. Envie uma imagem menor ou use um link.',
        };
      }
      const path = `products/${product.id}`;
      try {
        await setDoc(doc(db, 'products', product.id), toProductPayload(product));
        await logAuditEvent('product_saved', 'info', product.sku, `Peça "${product.name}" salva.`);
        showToast('Peça salva na nuvem para todos os visitantes.');
        return { ok: true, message: 'Peça salva com sucesso.' };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
        return { ok: false, message: 'Erro ao salvar peça na nuvem.' };
      }
    },
    [isAdmin, logAuditEvent, showToast]
  );

  const deleteProduct = useCallback(
    async (productId: string) => {
      if (!isAdmin) return;
      const path = `products/${productId}`;
      try {
        if (cloudCatalogEmpty) {
          // Dismissing local demo product persists seedDismissed in cloud
          await setDoc(
            doc(db, 'storeConfig', 'public'),
            toPublicConfigPayload({ ...settings, seedDismissed: true })
          );
          setProducts((prev) => prev.filter((p) => p.id !== productId));
          showToast('Peça de exemplo removida.');
          return;
        }
        await deleteDoc(doc(db, 'products', productId));
        // If this was the last product, dismiss auto-seed so it stays truly empty!
        if (products.length <= 1) {
          await setDoc(
            doc(db, 'storeConfig', 'public'),
            toPublicConfigPayload({ ...settings, seedDismissed: true })
          );
        }
        setCart((prev) => prev.filter((item) => item.productId !== productId));
        setFavorites((prev) => prev.filter((id) => id !== productId));
        await logAuditEvent('product_deleted', 'warning', productId, 'Peça excluída do catálogo.');
        showToast('Peça excluída definitivamente.');
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [isAdmin, cloudCatalogEmpty, settings, products.length, logAuditEvent, showToast]
  );

  const removeExampleProducts = useCallback(async () => {
    if (!isAdmin) return { ok: false, message: 'Apenas administradores podem excluir em massa.' };
    try {
      const exampleIds = new Set(SEED_PRODUCTS.map((p) => p.id));
      const toRemove = products.filter((p) => p.isExample || exampleIds.has(p.id));
      const batch = writeBatch(db);
      if (!cloudCatalogEmpty) {
        toRemove.forEach((p) => batch.delete(doc(db, 'products', p.id)));
      }
      batch.set(
        doc(db, 'storeConfig', 'public'),
        toPublicConfigPayload({ ...settings, seedDismissed: true })
      );
      await batch.commit();
      setCart((prev) => prev.filter((item) => !toRemove.some((r) => r.id === item.productId)));
      await logAuditEvent(
        'example_products_removed',
        'critical',
        'products',
        `${toRemove.length} peça(s) de exemplo removida(s).`
      );
      showToast('Todas as peças de exemplo foram removidas.');
      return { ok: true, message: `${toRemove.length} peça(s) de exemplo removida(s).` };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'products');
      return { ok: false, message: 'Erro ao remover peças de exemplo.' };
    }
  }, [isAdmin, products, cloudCatalogEmpty, settings, logAuditEvent, showToast]);

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus) => {
      if (!isStaff) return;
      try {
        await updateDoc(doc(db, 'orders', orderId), { status });
        await logAuditEvent('order_status_updated', 'info', orderId, `Status: ${status}`);
        showToast(`Status atualizado para "${status}".`);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
      }
    },
    [isStaff, logAuditEvent, showToast]
  );

  const updateOrderFulfillment = useCallback(
    async (orderId: string, deliveryStatus: DeliveryStatus, trackingCode?: string) => {
      if (!isStaff) return { ok: false, message: 'Sem permissão para atualizar pedidos.' };
      try {
        const legacyStatus = mapDeliveryToLegacyStatus(deliveryStatus);
        const updateData: Record<string, unknown> = {
          status: legacyStatus,
          deliveryStatus,
        };
        if (typeof trackingCode === 'string') {
          updateData.trackingCode = trackingCode.trim().toUpperCase().slice(0, 40);
        }
        await updateDoc(doc(db, 'orders', orderId), updateData);
        await logAuditEvent(
          'order_fulfillment_updated',
          'info',
          orderId,
          `Status: ${deliveryStatus}${trackingCode ? ` | Rastreio: ${trackingCode}` : ''}`
        );
        showToast('Andamento de entrega/retirada atualizado.');
        return { ok: true, message: 'Atualizado com sucesso.' };
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
        return { ok: false, message: 'Erro ao atualizar pedido.' };
      }
    },
    [isStaff, logAuditEvent, showToast]
  );

  const deleteOrder = useCallback(
    async (orderId: string) => {
      if (!isAdmin) return { ok: false, message: 'Apenas administradores podem excluir pedidos.' };
      const target = orders.find((o) => o.id === orderId);
      try {
        await deleteDoc(doc(db, 'orders', orderId));
        try {
          const raw = window.localStorage.getItem('noirstudio_pending_pix_v1');
          if (raw) {
            const parsed = JSON.parse(raw) as { id?: string };
            if (parsed?.id === orderId) {
              window.localStorage.removeItem('noirstudio_pending_pix_v1');
            }
          }
        } catch {
          // ignore storage errors
        }
        await logAuditEvent(
          'order_deleted',
          'warning',
          orderId,
          target ? `Pedido #${target.number} (${target.customer.name}) excluído.` : 'Pedido excluído.'
        );
        showToast(target ? `Pedido #${target.number} excluído.` : 'Pedido excluído.');
        return { ok: true, message: 'Pedido excluído com sucesso.' };
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `orders/${orderId}`);
        return { ok: false, message: 'Não foi possível excluir o pedido.' };
      }
    },
    [isAdmin, orders, logAuditEvent, showToast]
  );

  const clearAllOrders = useCallback(
    async () => {
      if (!isAdmin) return { ok: false, message: 'Apenas administradores podem limpar pedidos.' };
      if (orders.length === 0) return { ok: true, message: 'Não há pedidos para remover.' };
      try {
        const count = orders.length;
        const batch = writeBatch(db);
        orders.forEach((o) => {
          batch.delete(doc(db, 'orders', o.id));
        });
        await batch.commit();
        try {
          window.localStorage.removeItem('noirstudio_pending_pix_v1');
        } catch {
          // ignore storage errors
        }
        await logAuditEvent(
          'orders_bulk_deleted',
          'critical',
          'orders',
          `${count} pedido(s) removido(s) pelo administrador.`
        );
        showToast(`${count} pedido(s) removido(s) da nuvem.`);
        return { ok: true, message: `${count} pedido(s) removido(s).` };
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, 'orders');
        return { ok: false, message: 'Erro ao limpar pedidos.' };
      }
    },
    [isAdmin, orders, logAuditEvent, showToast]
  );

  const restoreOrderStock = useCallback(
    async (orderId: string) => {
      if (!isStaff) return;
      const order = orders.find((o) => o.id === orderId);
      if (!order || order.stockRestored) return;
      try {
        const batch = writeBatch(db);
        products.forEach((prod) => {
          const orderedForProd = order.items.filter((i) => i.productId === prod.id);
          if (orderedForProd.length === 0) return;
          const nextStock = { ...prod.stockBySize };
          let restoredQty = 0;
          orderedForProd.forEach((item) => {
            nextStock[item.size] = Math.max(0, (nextStock[item.size] ?? 0) + item.quantity);
            restoredQty += item.quantity;
          });
          batch.update(
            doc(db, 'products', prod.id),
            toProductPayload({
              ...prod,
              stockBySize: nextStock,
              soldCount: Math.max(0, (prod.soldCount || 0) - restoredQty),
            })
          );
        });
        batch.update(doc(db, 'orders', orderId), { stockRestored: true });
        await batch.commit();
        await logAuditEvent('order_stock_restored', 'warning', orderId, `Estoque devolvido (#${order.number}).`);
        showToast(`Estoque do pedido #${order.number} devolvido.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
      }
    },
    [isStaff, orders, products, logAuditEvent, showToast]
  );

  const updateSettings = useCallback(
    async (next: StoreSettings) => {
      if (!isAdmin) {
        return { ok: false, message: 'Apenas administradores podem salvar configurações.' };
      }
      const path = 'storeConfig/public';
      try {
        await setDoc(doc(db, 'storeConfig', 'public'), toPublicConfigPayload(next));
        setSettings(next);
        await logAuditEvent('settings_updated', 'warning', path, 'Configurações da loja atualizadas.');
        showToast('Configurações salvas para todos os visitantes.');
        return { ok: true, message: 'Configurações salvas na nuvem.' };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
        return { ok: false, message: 'Erro ao salvar configurações.' };
      }
    },
    [isAdmin, logAuditEvent, showToast]
  );

  const exportBackup = useCallback(() => {
    const payload: BackupPayload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      categories,
      products,
      orders,
      settings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `backup-${settings.storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    void logAuditEvent('backup_exported', 'warning', 'backup', `Backup JSON exportado (${products.length} peças, ${orders.length} pedidos).`);
    showToast('Backup baixado em arquivo JSON.');
  }, [categories, products, orders, settings, logAuditEvent, showToast]);

  const importBackup = useCallback(
    async (jsonText: string) => {
      if (!isAdmin) {
        return { ok: false, message: 'Apenas administradores podem restaurar backup.' };
      }
      try {
        const parsed = JSON.parse(jsonText) as Partial<BackupPayload>;
        if (!Array.isArray(parsed.products) || !parsed.settings) {
          return { ok: false, message: 'Arquivo inválido. Selecione um backup gerado por esta loja.' };
        }
        const batch = writeBatch(db);
        batch.set(
          doc(db, 'storeConfig', 'public'),
          toPublicConfigPayload({ ...DEFAULT_SETTINGS, ...parsed.settings })
        );
        if (Array.isArray(parsed.categories)) {
          parsed.categories.slice(0, 50).forEach((cat) => {
            batch.set(doc(db, 'categories', cat.id), toCategoryPayload(cat));
          });
        }
        parsed.products.slice(0, 100).forEach((prod) => {
          batch.set(doc(db, 'products', prod.id), toProductPayload(prod));
        });
        await batch.commit();
        await logAuditEvent('backup_imported', 'critical', 'backup', `Restaurado: ${parsed.products.length} peça(s).`);
        showToast('Backup restaurado na nuvem.');
        return {
          ok: true,
          message: `Restaurado: ${parsed.products.length} peça(s) e configurações da loja.`,
        };
      } catch (error) {
        console.error(error);
        return { ok: false, message: 'Não foi possível importar o arquivo JSON.' };
      }
    },
    [isAdmin, logAuditEvent, showToast]
  );

  const resetDemoProducts = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const batch = writeBatch(db);
      SEED_PRODUCTS.forEach((prod) => {
        batch.set(doc(db, 'products', prod.id), toProductPayload(prod));
      });
      batch.set(
        doc(db, 'storeConfig', 'public'),
        toPublicConfigPayload({ ...settings, seedDismissed: false })
      );
      await batch.commit();
      setCart([]);
      await logAuditEvent('demo_products_seeded', 'info', 'products', 'Peças de exemplo publicadas.');
      showToast('As 4 peças de exemplo foram publicadas na nuvem.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'products');
    }
  }, [isAdmin, settings, logAuditEvent, showToast]);

  const value: StoreContextValue = {
    categories,
    products,
    orders,
    myOrders,
    auditLogs,
    settings,
    cart: syncedCart,
    favorites,
    couponCode,
    cep,
    selectedShippingQuote,
    toastMessage,
    authReady,
    user,
    adminRole,
    isAdmin,
    isStaff,
    isOwnerAdmin,
    adminEmails,
    cloudCatalogEmpty,
    cloudCategoriesEmpty,
    cloudReady,
    signInGoogle,
    signInAdmin,
    signOutUser,
    reconfirmIdentity,
    addAdminEmail,
    removeAdminEmail,
    logAuditEvent,
    cartCount,
    cartSubtotal,
    cartDiscount,
    activeCoupon,
    cartShipping,
    cartTotal,
    amountForFreeShipping,
    showToast,
    setCep,
    setSelectedShippingQuote,
    applyCoupon,
    removeCoupon,
    toggleFavorite,
    isFavorite,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    placeOrder,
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
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore deve ser usado dentro de StoreProvider.');
  return ctx;
}
