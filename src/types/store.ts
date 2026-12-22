export interface ProductColor {
  name: string;
  hex: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  order: number;
  active: boolean;
  isSpecial?: boolean;
  createdAt: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  description: string;
  composition: string;
  price: number;
  promoPrice?: number | null;
  image: string;
  sizes: string[];
  colors: ProductColor[];
  stockBySize: Record<string, number>;
  soldCount: number;
  isNew?: boolean;
  weightGrams?: number;
  heightCm?: number;
  widthCm?: number;
  lengthCm?: number;
  isExample?: boolean;
  createdAt: number;
}

export interface CartItem {
  key: string; // `${productId}__${size}__${colorName}`
  productId: string;
  name: string;
  sku: string;
  image: string;
  size: string;
  colorName: string;
  colorHex: string;
  unitPrice: number;
  originalPrice: number;
  quantity: number;
  weightGrams?: number;
  heightCm?: number;
  widthCm?: number;
  lengthCm?: number;
}

export type PaymentMethod = 'pix' | 'credito' | 'debito' | 'boleto';

export type FulfillmentType = 'entrega' | 'retirada';

export type OrderStatus = 'aguardando' | 'pago' | 'enviado' | 'entregue' | 'cancelado';

export type DeliveryStatus =
  | 'aguardando_pagamento'
  | 'pagamento_aprovado'
  | 'preparando'
  | 'aguardando_postagem'
  | 'enviado'
  | 'em_transito'
  | 'entregue'
  | 'pronto_retirada'
  | 'retirado'
  | 'cancelado';

export type AdminRoleType = 'owner' | 'admin' | 'staff';

export interface AdminEmailRecord {
  email: string;
  active: boolean;
  role: 'admin' | 'staff';
  label?: string;
}

export interface ShippingServiceOption {
  code: string;
  name: string;
  price: number;
  deadlineDays: number;
  carrier: string;
}

export interface CorreiosServicePref {
  code: string;
  label: string;
  enabled: boolean;
}

export interface CustomerAddress {
  cep: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  cityState: string;
  reference?: string;
}

export interface Order {
  id: string;
  number: number;
  userId?: string;
  createdAt: number;
  fulfillmentType?: FulfillmentType;
  status: OrderStatus;
  deliveryStatus?: DeliveryStatus;
  stockRestored?: boolean;
  customer: {
    name: string;
    phone: string;
    email?: string;
    cpf?: string;
  };
  address: CustomerAddress;
  items: CartItem[];
  shippingService?: ShippingServiceOption;
  trackingCode?: string;
  subtotal: number;
  discount: number;
  couponCode?: string;
  shipping: number;
  total: number;
  paymentMethod: PaymentMethod;
  notes?: string;
}

export interface AuditLogEntry {
  id: string;
  actorEmail: string;
  actorUid: string;
  action: string;
  target?: string;
  details?: string;
  severity: 'info' | 'warning' | 'critical';
  userAgent?: string;
  createdAt?: { seconds?: number; toMillis?: () => number } | number;
}

export interface Coupon {
  code: string;
  percent: number;
}

export interface ThemePalette {
  id: string;
  label: string;
  bg: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  borderStrong: string;
  fg: string;
  muted: string;
  accent: string;
  accentFg: string;
}

export interface StoreSettings {
  storeName: string;
  storeTagline: string;
  whatsapp: string;
  pixKey: string;
  pixHolder: string;
  fixedShipping: number;
  freeShippingThreshold: number;
  coupons: Coupon[];
  themeId: string;
  customBg?: string;
  customAccent?: string;
  // Store origin & delivery settings
  originName: string;
  originAddress: string;
  originCep: string;
  originHours: string;
  senderName: string;
  senderDocument: string;
  senderPhone: string;
  senderEmail: string;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  correiosServices: CorreiosServicePref[];
  seedDismissed: boolean;
  inactivityMinutes: number;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  categories?: Category[];
  products: Product[];
  orders: Order[];
  settings: StoreSettings;
}

export type SortOption = 'novidades' | 'mais_vendidos' | 'menor_preco' | 'maior_preco';
