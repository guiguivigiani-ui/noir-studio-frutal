import { ShippingServiceOption } from '../types/store';

export interface CepLookupResult {
  cep: string;
  street: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  cityState: string;
}

export interface CorreiosStatusResult {
  configured: boolean;
  originCep: string;
  originAddress: string;
  services: { code: string; label: string }[];
  hasContract: boolean;
}

export interface CorreiosQuoteResult {
  ok: boolean;
  configured: boolean;
  quotes: ShippingServiceOption[];
  error?: string;
}

export async function lookupCep(rawCep: string): Promise<{ ok: boolean; data?: CepLookupResult; error?: string }> {
  const digits = rawCep.replace(/\D/g, '');
  if (digits.length !== 8) {
    return { ok: false, error: 'Informe um CEP válido com 8 dígitos.' };
  }
  try {
    const res = await fetch(`/api/cep/${digits}`);
    const body = (await res.json()) as CepLookupResult & { error?: string };
    if (!res.ok) {
      return { ok: false, error: body.error || 'CEP não encontrado.' };
    }
    return { ok: true, data: body };
  } catch {
    return { ok: false, error: 'Não foi possível consultar o CEP no servidor.' };
  }
}

export async function fetchCorreiosStatus(): Promise<CorreiosStatusResult | null> {
  try {
    const res = await fetch('/api/correios/status');
    if (!res.ok) return null;
    return (await res.json()) as CorreiosStatusResult;
  } catch {
    return null;
  }
}

export async function fetchAdminSecurityStatus(): Promise<{
  pinRequired: boolean;
  correiosConfigured: boolean;
  originCep: string;
  originAddress: string;
} | null> {
  try {
    const res = await fetch('/api/admin/security-status');
    if (!res.ok) return null;
    return (await res.json()) as {
      pinRequired: boolean;
      correiosConfigured: boolean;
      originCep: string;
      originAddress: string;
    };
  } catch {
    return null;
  }
}

export async function verifyServerPin(pin: string): Promise<{ ok: boolean; required?: boolean; error?: string; locked?: boolean }> {
  try {
    const res = await fetch('/api/admin/verify-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
    const data = (await res.json()) as { ok?: boolean; required?: boolean; error?: string; locked?: boolean };
    if (!res.ok) {
      return { ok: false, error: data.error || 'PIN incorreto.', locked: data.locked };
    }
    return { ok: Boolean(data.ok), required: data.required };
  } catch {
    return { ok: false, error: 'Erro de comunicação ao verificar segurança.' };
  }
}

export async function quoteCorreios(input: {
  destinationCep: string;
  originCep?: string;
  weightGrams: number;
  heightCm: number;
  widthCm: number;
  lengthCm: number;
  volumes?: number;
  declaredValue?: number;
  enabledServiceCodes?: string[];
}): Promise<CorreiosQuoteResult> {
  try {
    const res = await fetch('/api/correios/cotar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const body = (await res.json()) as {
      configured?: boolean;
      quotes?: ShippingServiceOption[];
      error?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        configured: Boolean(body.configured),
        quotes: [],
        error: body.error || 'Não foi possível calcular o frete nos Correios.',
      };
    }
    return {
      ok: true,
      configured: Boolean(body.configured),
      quotes: Array.isArray(body.quotes) ? body.quotes : [],
    };
  } catch {
    return {
      ok: false,
      configured: false,
      quotes: [],
      error: 'Falha de conexão ao consultar o servidor de frete.',
    };
  }
}

export async function fetchTrackingInfo(code: string): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const clean = code.trim().toUpperCase();
  if (!/^[A-Z]{2}\d{9}[A-Z]{2}$/.test(clean)) {
    return { ok: false, error: 'Código de rastreamento inválido.' };
  }
  try {
    const res = await fetch(`/api/correios/rastreio/${clean}`);
    const body = (await res.json()) as { data?: unknown; error?: string };
    if (!res.ok) {
      return { ok: false, error: body.error || 'Rastreamento indisponível.' };
    }
    return { ok: true, data: body.data };
  } catch {
    return { ok: false, error: 'Erro ao consultar rastreamento.' };
  }
}
