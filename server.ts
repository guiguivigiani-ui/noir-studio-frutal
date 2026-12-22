import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProd = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;

const STORE_ORIGIN_CEP_DEFAULT = (process.env.CORREIOS_ORIGEM_CEP || '38200000').replace(/\D/g, '');
const STORE_ORIGIN_ADDRESS = 'Av. Benjamin Constant, 260 - Centro, Frutal - MG, 38200-000';

// ---------------------------------------------------------------------------
// Rate limiting & brute-force protection (in-memory per IP)
// ---------------------------------------------------------------------------
interface RateBucket {
  count: number;
  resetAt: number;
}
interface PinAttemptState {
  attempts: number;
  lockedUntil: number;
}

const rateBuckets = new Map<string, RateBucket>();
const pinAttempts = new Map<string, PinAttemptState>();

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.path}:${getClientIp(req)}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > maxRequests) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: `Muitas requisições. Aguarde ${retryAfter}s e tente novamente.`,
      });
    }
    return next();
  };
}

// Periodically prune stale buckets to keep memory bounded
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets.entries()) {
    if (bucket.resetAt <= now) rateBuckets.delete(key);
  }
  for (const [ip, state] of pinAttempts.entries()) {
    if (state.lockedUntil > 0 && state.lockedUntil <= now) pinAttempts.delete(ip);
  }
}, 5 * 60 * 1000).unref();

// Timing-safe PIN comparison using SHA-256 digests
function safePinEquals(input: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

// ---------------------------------------------------------------------------
// Official Correios CWS Integration (zero fake quotes!)
// ---------------------------------------------------------------------------
interface CorreiosServiceConfig {
  code: string;
  label: string;
}

function parseCorreiosServices(raw: string | undefined): CorreiosServiceConfig[] {
  const source = raw?.trim() || '03298:PAC,03220:SEDEX';
  return source
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [code, label] = entry.split(':');
      const cleanCode = (code || '').replace(/\D/g, '');
      const cleanLabel = (label || (cleanCode === '03220' ? 'SEDEX' : cleanCode === '03298' ? 'PAC' : `Serviço ${cleanCode}`)).trim();
      return { code: cleanCode, label: cleanLabel };
    })
    .filter((s) => s.code.length >= 4 && s.code.length <= 6);
}

function getCorreiosConfig() {
  const usuario = (process.env.CORREIOS_USUARIO || '').trim();
  const codigoAcesso = (process.env.CORREIOS_CODIGO_ACESSO || '').trim();
  const cartaoPostagem = (process.env.CORREIOS_CARTAO_POSTAGEM || '').trim();
  const contrato = (process.env.CORREIOS_CONTRATO || '').trim();
  const services = parseCorreiosServices(process.env.CORREIOS_SERVICOS);
  const originCep = STORE_ORIGIN_CEP_DEFAULT.length === 8 ? STORE_ORIGIN_CEP_DEFAULT : '38200000';
  const configured = Boolean(usuario && codigoAcesso && cartaoPostagem);
  return { usuario, codigoAcesso, cartaoPostagem, contrato, services, originCep, configured };
}

let cachedCorreiosToken: { token: string; expiresAt: number } | null = null;

async function getCorreiosToken(): Promise<string> {
  const cfg = getCorreiosConfig();
  if (!cfg.configured) {
    throw new Error('CORREIOS_NOT_CONFIGURED');
  }
  const now = Date.now();
  if (cachedCorreiosToken && cachedCorreiosToken.expiresAt - 60_000 > now) {
    return cachedCorreiosToken.token;
  }
  const basic = Buffer.from(`${cfg.usuario}:${cfg.codigoAcesso}`).toString('base64');
  const authRes = await fetch('https://api.correios.com.br/token/v1/autentica/cartaopostagem', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ numero: cfg.cartaoPostagem }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!authRes.ok) {
    throw new Error(`Falha na autenticação dos Correios (${authRes.status}). Verifique usuário, código de acesso e cartão de postagem.`);
  }
  const authData = (await authRes.json()) as { token?: string; expiraEm?: string };
  if (!authData.token) {
    throw new Error('Resposta inválida ao autenticar nos Correios.');
  }
  const expiresAt = authData.expiraEm ? new Date(authData.expiraEm).getTime() : now + 30 * 60_000;
  cachedCorreiosToken = { token: authData.token, expiresAt };
  return authData.token;
}

// ---------------------------------------------------------------------------
// App setup
// ---------------------------------------------------------------------------
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));

// Security headers (iframe-friendly for preview, no X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-XSS-Protection', '0');
  if (isProd) {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains'
    );
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' https://apis.google.com https://www.gstatic.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: https: blob:",
        "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://viacep.com.br https://api.correios.com.br wss://*.firebaseio.com",
        "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
        "object-src 'none'",
        "base-uri 'self'",
      ].join('; ')
    );
  }
  next();
});

// ---------------------------------------------------------------------------
// Public Health & Status Routes
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: Date.now() });
});

app.get('/api/store/origin', (_req, res) => {
  res.json({
    address: STORE_ORIGIN_ADDRESS,
    cep: STORE_ORIGIN_CEP_DEFAULT,
    cityState: 'Frutal / MG',
  });
});

// ---------------------------------------------------------------------------
// Server-side Admin Security Routes (Option A: complements Firebase Auth)
// ---------------------------------------------------------------------------
app.get('/api/admin/security-status', (_req, res) => {
  const pinConfigured = Boolean((process.env.ADMIN_PANEL_PIN || '').trim());
  const correios = getCorreiosConfig();
  res.json({
    pinRequired: pinConfigured,
    correiosConfigured: correios.configured,
    correiosServices: correios.services,
    originCep: correios.originCep,
    originAddress: STORE_ORIGIN_ADDRESS,
  });
});

app.post('/api/admin/verify-pin', createRateLimiter(12, 60_000), (req, res) => {
  const configuredPin = (process.env.ADMIN_PANEL_PIN || '').trim();
  if (!configuredPin) {
    return res.json({ ok: true, required: false });
  }

  const ip = getClientIp(req);
  const now = Date.now();
  const state = pinAttempts.get(ip);
  if (state && state.lockedUntil > now) {
    const minutes = Math.ceil((state.lockedUntil - now) / 60_000);
    return res.status(429).json({
      ok: false,
      locked: true,
      error: `Muitas tentativas inválidas. Acesso bloqueado temporariamente por ${minutes} min.`,
    });
  }

  const rawPin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
  if (!rawPin || rawPin.length > 32) {
    return res.status(400).json({ ok: false, error: 'Informe um PIN válido.' });
  }

  if (safePinEquals(rawPin, configuredPin)) {
    pinAttempts.delete(ip);
    return res.json({ ok: true, required: true });
  }

  const nextAttempts = (state?.attempts || 0) + 1;
  if (nextAttempts >= 5) {
    pinAttempts.set(ip, { attempts: nextAttempts, lockedUntil: now + 15 * 60_000 });
    return res.status(429).json({
      ok: false,
      locked: true,
      error: 'Limite de 5 tentativas atingido. Bloqueado por 15 minutos por segurança.',
    });
  }

  pinAttempts.set(ip, { attempts: nextAttempts, lockedUntil: 0 });
  return res.status(401).json({
    ok: false,
    remainingAttempts: 5 - nextAttempts,
    error: `PIN incorreto. Restam ${5 - nextAttempts} tentativa(s).`,
  });
});

// ---------------------------------------------------------------------------
// Real ViaCEP Address Lookup Proxy
// ---------------------------------------------------------------------------
app.get('/api/cep/:cep', createRateLimiter(30, 60_000), async (req, res) => {
  const digits = String(req.params.cep || '').replace(/\D/g, '');
  if (!/^\d{8}$/.test(digits)) {
    return res.status(400).json({ error: 'CEP inválido. Informe 8 dígitos numéricos.' });
  }
  try {
    const upstream = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8_000),
    });
    if (!upstream.ok) {
      return res.status(502).json({ error: 'Serviço de CEP indisponível no momento.' });
    }
    const data = (await upstream.json()) as {
      erro?: boolean;
      cep?: string;
      logradouro?: string;
      complemento?: string;
      bairro?: string;
      localidade?: string;
      uf?: string;
    };
    if (data.erro) {
      return res.status(404).json({ error: 'CEP não encontrado. Confira os números digitados.' });
    }
    return res.json({
      cep: data.cep || `${digits.slice(0, 5)}-${digits.slice(5)}`,
      street: data.logradouro || '',
      complement: data.complemento || '',
      neighborhood: data.bairro || '',
      city: data.localidade || '',
      state: data.uf || '',
      cityState: data.localidade && data.uf ? `${data.localidade} / ${data.uf}` : '',
    });
  } catch {
    return res.status(502).json({ error: 'Não foi possível consultar o CEP agora. Tente novamente.' });
  }
});

// ---------------------------------------------------------------------------
// Official Correios Status & Quote Routes (NO simulated/fake prices)
// ---------------------------------------------------------------------------
app.get('/api/correios/status', (_req, res) => {
  const cfg = getCorreiosConfig();
  res.json({
    configured: cfg.configured,
    originCep: cfg.originCep,
    originAddress: STORE_ORIGIN_ADDRESS,
    services: cfg.services,
    hasContract: Boolean(cfg.contrato),
  });
});

interface QuoteRequestBody {
  destinationCep?: string;
  originCep?: string;
  weightGrams?: number;
  heightCm?: number;
  widthCm?: number;
  lengthCm?: number;
  volumes?: number;
  declaredValue?: number;
  enabledServiceCodes?: string[];
}

app.post('/api/correios/cotar', createRateLimiter(20, 60_000), async (req, res) => {
  const body = (req.body || {}) as QuoteRequestBody;
  const destCep = String(body.destinationCep || '').replace(/\D/g, '');
  if (!/^\d{8}$/.test(destCep)) {
    return res.status(400).json({ error: 'Informe um CEP de destino válido com 8 dígitos.' });
  }

  const cfg = getCorreiosConfig();
  const originCepRaw = String(body.originCep || '').replace(/\D/g, '');
  const originCep = /^\d{8}$/.test(originCepRaw) ? originCepRaw : cfg.originCep;

  if (!cfg.configured) {
    return res.status(503).json({
      configured: false,
      originCep,
      destinationCep: destCep,
      error:
        'A integração oficial dos Correios ainda não está conectada no servidor. Configure as credenciais (CORREIOS_USUARIO, CORREIOS_CODIGO_ACESSO e CORREIOS_CARTAO_POSTAGEM) nas variáveis de ambiente para exibir tarifas reais de PAC e SEDEX.',
    });
  }

  // Clamp dimensions & weight within Correios technical limits
  const weightGrams = Math.min(30_000, Math.max(300, Math.round(Number(body.weightGrams) || 350)));
  const heightCm = Math.min(100, Math.max(2, Math.round(Number(body.heightCm) || 4)));
  const widthCm = Math.min(100, Math.max(11, Math.round(Number(body.widthCm) || 22)));
  const lengthCm = Math.min(100, Math.max(16, Math.round(Number(body.lengthCm) || 30)));
  const declaredValue = Math.min(10_000, Math.max(0, Number(body.declaredValue) || 0));

  const requestedCodes = Array.isArray(body.enabledServiceCodes)
    ? body.enabledServiceCodes.map((c) => String(c).replace(/\D/g, ''))
    : [];

  const servicesToQuery =
    requestedCodes.length > 0
      ? cfg.services.filter((s) => requestedCodes.includes(s.code))
      : cfg.services;

  if (servicesToQuery.length === 0) {
    return res.status(400).json({
      configured: true,
      error: 'Nenhum serviço dos Correios está habilitado nas Configurações de Entrega.',
    });
  }

  try {
    const token = await getCorreiosToken();
    const quotes: {
      code: string;
      name: string;
      price: number;
      deadlineDays: number;
      carrier: string;
    }[] = [];

    const errors: string[] = [];

    for (const svc of servicesToQuery) {
      const precoParams = new URLSearchParams({
        cepOrigem: originCep,
        cepDestino: destCep,
        psObjeto: String(weightGrams),
        tpObjeto: '2', // Caixa / Pacote
        comprimento: String(lengthCm),
        largura: String(widthCm),
        altura: String(heightCm),
      });
      if (declaredValue >= 24.5) {
        precoParams.set('vlDeclarado', declaredValue.toFixed(2));
      }

      const prazoParams = new URLSearchParams({
        cepOrigem: originCep,
        cepDestino: destCep,
      });

      const [precoRes, prazoRes] = await Promise.all([
        fetch(`https://api.correios.com.br/preco/v1/nacional/${svc.code}?${precoParams.toString()}`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          signal: AbortSignal.timeout(10_000),
        }),
        fetch(`https://api.correios.com.br/prazo/v1/nacional/${svc.code}?${prazoParams.toString()}`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          signal: AbortSignal.timeout(10_000),
        }),
      ]);

      if (!precoRes.ok) {
        errors.push(`${svc.label}: indisponível para este trecho (${precoRes.status}).`);
        continue;
      }

      const precoData = (await precoRes.json()) as {
        pcFinal?: string;
        txErro?: string;
      };
      if (precoData.txErro) {
        errors.push(`${svc.label}: ${precoData.txErro}`);
        continue;
      }
      const parsedPrice = Number(String(precoData.pcFinal || '0').replace(/\./g, '').replace(',', '.'));
      if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        errors.push(`${svc.label}: tarifa não retornada pelos Correios.`);
        continue;
      }

      let deadlineDays = 0;
      if (prazoRes.ok) {
        const prazoData = (await prazoRes.json()) as { prazoEntrega?: number };
        if (typeof prazoData.prazoEntrega === 'number') {
          deadlineDays = prazoData.prazoEntrega;
        }
      }

      quotes.push({
        code: svc.code,
        name: svc.label,
        price: Number(parsedPrice.toFixed(2)),
        deadlineDays,
        carrier: 'Correios',
      });
    }

    if (quotes.length === 0) {
      return res.status(502).json({
        configured: true,
        error: errors[0] || 'Os Correios não retornaram modalidades disponíveis para este CEP.',
      });
    }

    return res.json({
      configured: true,
      originCep,
      destinationCep: destCep,
      package: { weightGrams, heightCm, widthCm, lengthCm },
      quotes,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao consultar a API dos Correios.';
    return res.status(502).json({
      configured: cfg.configured,
      error: msg === 'CORREIOS_NOT_CONFIGURED' ? 'Credenciais dos Correios não configuradas.' : msg,
    });
  }
});

// Real Correios Tracking Lookup Proxy
app.get('/api/correios/rastreio/:codigo', createRateLimiter(20, 60_000), async (req, res) => {
  const code = String(req.params.codigo || '').trim().toUpperCase();
  if (!/^[A-Z]{2}\d{9}[A-Z]{2}$/.test(code)) {
    return res.status(400).json({ error: 'Código de rastreamento inválido (ex.: AA123456789BR).' });
  }
  const cfg = getCorreiosConfig();
  if (!cfg.configured) {
    return res.status(503).json({
      configured: false,
      error: 'API de rastreamento dos Correios não configurada no servidor.',
    });
  }
  try {
    const token = await getCorreiosToken();
    const r = await fetch(`https://api.correios.com.br/srorastro/v1/objetos/${code}?resultado=T`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) {
      return res.status(502).json({ error: `Falha ao consultar rastreamento (${r.status}).` });
    }
    const data = await r.json();
    return res.json({ configured: true, code, data });
  } catch {
    return res.status(502).json({ error: 'Erro ao consultar os Correios no momento.' });
  }
});

// ---------------------------------------------------------------------------
// Vite Dev Middleware or Static Production Build
// ---------------------------------------------------------------------------
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { maxAge: '1h', etag: true }));
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          return res.status(404).json({ error: 'Rota não encontrada.' });
        }
        return res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[NOIR STUDIO] Servidor ativo em http://localhost:${PORT} (${isProd ? 'prod' : 'dev'})`);
  });
}

void startServer();
