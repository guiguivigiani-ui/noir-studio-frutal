import {
  CartItem,
  DeliveryStatus,
  FulfillmentType,
  Order,
  PaymentMethod,
  Product,
  StoreSettings,
} from '../types/store';

export function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function maskCEP(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length > 5) {
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }
  return digits;
}

export function maskCPF(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

export function isValidCPF(raw: string): boolean {
  const cpf = raw.replace(/\D/g, '');
  if (!cpf) return true; // optional when blank
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(cpf[i]) * (10 - i);
  let check = (sum * 10) % 11;
  if (check === 10) check = 0;
  if (check !== Number(cpf[9])) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(cpf[i]) * (11 - i);
  check = (sum * 10) % 11;
  if (check === 10) check = 0;
  return check === Number(cpf[10]);
}

export function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function isValidCEP(cep: string): boolean {
  return cep.replace(/\D/g, '').length === 8;
}

export function slugifyCategory(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function getEffectivePrice(product: Product): number {
  if (
    typeof product.promoPrice === 'number' &&
    product.promoPrice > 0 &&
    product.promoPrice < product.price
  ) {
    return product.promoPrice;
  }
  return product.price;
}

export function hasDiscount(product: Product): boolean {
  return (
    typeof product.promoPrice === 'number' &&
    product.promoPrice > 0 &&
    product.promoPrice < product.price
  );
}

export function getDiscountPercent(product: Product): number {
  if (!hasDiscount(product) || !product.promoPrice) return 0;
  return Math.round(((product.price - product.promoPrice) / product.price) * 100);
}

export function getTotalStock(product: Product): number {
  return product.sizes.reduce((acc, size) => acc + Math.max(0, product.stockBySize[size] ?? 0), 0);
}

export function getSizeStock(product: Product, size: string): number {
  return Math.max(0, product.stockBySize[size] ?? 0);
}

export function calculatePackageDimensions(items: CartItem[]): {
  weightGrams: number;
  heightCm: number;
  widthCm: number;
  lengthCm: number;
  volumes: number;
} {
  if (items.length === 0) {
    return { weightGrams: 350, heightCm: 4, widthCm: 22, lengthCm: 30, volumes: 1 };
  }
  let totalWeight = 0;
  let totalHeight = 0;
  let maxWidth = 11;
  let maxLength = 16;
  let totalQty = 0;

  for (const item of items) {
    const qty = Math.max(1, item.quantity);
    totalQty += qty;
    totalWeight += (item.weightGrams && item.weightGrams > 0 ? item.weightGrams : 350) * qty;
    totalHeight += (item.heightCm && item.heightCm > 0 ? item.heightCm : 4) * qty;
    maxWidth = Math.max(maxWidth, item.widthCm && item.widthCm > 0 ? item.widthCm : 22);
    maxLength = Math.max(maxLength, item.lengthCm && item.lengthCm > 0 ? item.lengthCm : 30);
  }

  return {
    weightGrams: Math.min(30000, Math.max(300, Math.round(totalWeight))),
    heightCm: Math.min(100, Math.max(2, Math.round(totalHeight))),
    widthCm: Math.min(100, Math.max(11, Math.round(maxWidth))),
    lengthCm: Math.min(100, Math.max(16, Math.round(maxLength))),
    volumes: Math.max(1, Math.ceil(totalQty / 8)),
  };
}

export function getPaymentLabel(method: PaymentMethod): string {
  switch (method) {
    case 'pix':
      return 'PIX';
    case 'credito':
      return 'Cartão de crédito';
    case 'debito':
      return 'Cartão de débito';
    case 'boleto':
      return 'Boleto bancário';
  }
}

export const DELIVERY_STATUS_LIST: { key: DeliveryStatus; label: string }[] = [
  { key: 'aguardando_pagamento', label: 'Aguardando pagamento' },
  { key: 'pagamento_aprovado', label: 'Pagamento aprovado' },
  { key: 'preparando', label: 'Preparando pedido' },
  { key: 'aguardando_postagem', label: 'Aguardando postagem' },
  { key: 'enviado', label: 'Enviado' },
  { key: 'em_transito', label: 'Em trânsito' },
  { key: 'entregue', label: 'Entregue' },
  { key: 'cancelado', label: 'Cancelado' },
];

export const PICKUP_STATUS_LIST: { key: DeliveryStatus; label: string }[] = [
  { key: 'aguardando_pagamento', label: 'Aguardando pagamento' },
  { key: 'pagamento_aprovado', label: 'Pagamento aprovado' },
  { key: 'preparando', label: 'Preparando pedido' },
  { key: 'pronto_retirada', label: 'Pronto para retirada' },
  { key: 'retirado', label: 'Retirado pelo cliente' },
  { key: 'cancelado', label: 'Cancelado' },
];

export function getDeliveryStatusLabel(status?: DeliveryStatus, fulfillment?: FulfillmentType): string {
  if (!status) return 'Aguardando pagamento';
  const all = fulfillment === 'retirada' ? PICKUP_STATUS_LIST : DELIVERY_STATUS_LIST;
  const found = all.find((s) => s.key === status);
  if (found) return found.label;
  return [...DELIVERY_STATUS_LIST, ...PICKUP_STATUS_LIST].find((s) => s.key === status)?.label || status;
}

export function mapDeliveryToLegacyStatus(deliveryStatus: DeliveryStatus): Order['status'] {
  switch (deliveryStatus) {
    case 'aguardando_pagamento':
      return 'aguardando';
    case 'pagamento_aprovado':
    case 'preparando':
    case 'aguardando_postagem':
    case 'pronto_retirada':
      return 'pago';
    case 'enviado':
    case 'em_transito':
      return 'enviado';
    case 'entregue':
    case 'retirado':
      return 'entregue';
    case 'cancelado':
      return 'cancelado';
  }
}

export function buildOrderWhatsAppMessage(
  order: Order,
  settings: StoreSettings,
  options?: { pixPaidConfirmed?: boolean }
): string {
  const isPickup = order.fulfillmentType === 'retirada';
  const lines: string[] = [
    `*Novo pedido #${order.number} — ${settings.storeName}*`,
    `Modalidade: ${isPickup ? 'Retirada na loja' : 'Entrega no endereço'}`,
    `Data: ${formatDateTime(order.createdAt)}`,
    '',
    '*Itens:*',
  ];

  order.items.forEach((item) => {
    lines.push(
      `• ${item.quantity}x ${item.name} (${item.size} / ${item.colorName}) — ${formatCurrency(item.unitPrice * item.quantity)}`
    );
  });

  lines.push('');
  lines.push(`Subtotal: ${formatCurrency(order.subtotal)}`);
  if (order.discount > 0 && order.couponCode) {
    lines.push(`Desconto (${order.couponCode}): -${formatCurrency(order.discount)}`);
  }
  if (isPickup) {
    lines.push('Frete: R$ 0,00 (Retirada na loja)');
  } else {
    const svc = order.shippingService
      ? ` (${order.shippingService.carrier} ${order.shippingService.name}${
          order.shippingService.deadlineDays > 0
            ? ` · ${order.shippingService.deadlineDays} dia(s) útil(eis)`
            : ''
        })`
      : '';
    lines.push(`Frete${svc}: ${order.shipping === 0 ? 'Grátis' : formatCurrency(order.shipping)}`);
  }
  lines.push(`*Total: ${formatCurrency(order.total)}*`);
  lines.push('');
  lines.push(`*Pagamento:* ${getPaymentLabel(order.paymentMethod)}`);

  if (order.paymentMethod === 'pix') {
    lines.push(`Chave PIX: ${settings.pixKey || 'A confirmar no atendimento'}`);
    lines.push(
      options?.pixPaidConfirmed
        ? 'Pagamento Pix REALIZADO! Segue o comprovante em anexo para confirmação e envio.'
        : 'Envio o comprovante em seguida para confirmação.'
    );
  } else {
    lines.push('Aguardo o link de pagamento para concluir o pedido.');
  }

  lines.push('');
  lines.push(isPickup ? '*Cliente e ponto de retirada:*' : '*Cliente e entrega:*');
  lines.push(`Nome: ${order.customer.name}`);
  lines.push(`WhatsApp: ${order.customer.phone}`);
  if (order.customer.cpf) {
    lines.push(`CPF: ${order.customer.cpf}`);
  }
  if (order.customer.email) {
    lines.push(`E-mail: ${order.customer.email}`);
  }

  if (isPickup) {
    lines.push(`Local de retirada: ${settings.originAddress}`);
  } else {
    const comp = order.address.complement ? `, ${order.address.complement}` : '';
    lines.push(
      `Endereço: ${order.address.street}, ${order.address.number}${comp} — ${order.address.neighborhood}`
    );
    lines.push(`${order.address.cityState} — CEP ${order.address.cep}`);
    if (order.address.reference) {
      lines.push(`Referência: ${order.address.reference}`);
    }
  }

  if (order.notes?.trim()) {
    lines.push('');
    lines.push(`Observações: ${order.notes.trim()}`);
  }

  return lines.join('\n');
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const cleanPhone = phone.replace(/\D/g, '');
  const encoded = encodeURIComponent(message);
  if (!cleanPhone) {
    return `https://wa.me/?text=${encoded}`;
  }
  return `https://wa.me/${cleanPhone}?text=${encoded}`;
}

export function compressImageFile(file: File, maxDimension = 960, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagem inválido.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Não foi possível processar a imagem.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        // Prefer WebP for smaller payloads and sharper quality
        const webp = canvas.toDataURL('image/webp', quality);
        if (webp.startsWith('data:image/webp')) {
          resolve(webp);
        } else {
          resolve(canvas.toDataURL('image/jpeg', quality));
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function getContrastText(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#080808';
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.58 ? '#080808' : '#f5f5f5';
}

export function parseCouponsText(text: string): { code: string; percent: number }[] {
  return text
    .split(/[\n,;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [rawCode, rawPercent] = entry.split(':');
      const code = (rawCode || '').trim().toUpperCase().replace(/\s+/g, '');
      const percent = Math.min(90, Math.max(1, parseInt((rawPercent || '').trim(), 10) || 0));
      return { code, percent };
    })
    .filter((c) => c.code.length > 0 && c.percent > 0);
}

export function couponsToText(coupons: { code: string; percent: number }[]): string {
  return coupons.map((c) => `${c.code}:${c.percent}`).join('\n');
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
