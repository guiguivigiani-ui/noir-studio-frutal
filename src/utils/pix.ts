import QRCode from 'qrcode';

export interface PixBrCodeInput {
  pixKey: string;
  merchantName: string;
  merchantCity?: string;
  amount: number;
  txid?: string;
  description?: string;
}

function formatField(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

function cleanEmvText(raw: string, maxLen: number): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 .\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
    .slice(0, maxLen);
}

function cleanTxId(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 25);
  return cleaned || '***';
}

function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function isPixKeyConfigured(rawKey: string | undefined | null): boolean {
  const trimmed = (rawKey || '').trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower.includes('sua-chave') || lower.includes('exemplo') || lower.includes('configur')) {
    return false;
  }
  return trimmed.length >= 5;
}

export function normalizePixKeyForBrCode(rawKey: string): string {
  return rawKey.trim().replace(/\s+/g, '');
}

/**
 * Generates an official Banco Central do Brasil static/exact-value Pix BR Code (EMV QRCPS-MPM).
 * Scannable and pasteable in any Brazilian banking app (Nubank, Inter, Itau, Bradesco, BB, etc.).
 */
export function generatePixBrCode(input: PixBrCodeInput): string {
  const key = normalizePixKeyForBrCode(input.pixKey);
  if (!key) {
    throw new Error('Chave Pix não configurada.');
  }

  const merchantName = cleanEmvText(input.merchantName || 'LOJA', 25) || 'LOJA';
  const merchantCity = cleanEmvText(input.merchantCity || 'FRUTAL', 15) || 'FRUTAL';
  const txid = cleanTxId(input.txid || '***');
  const numericAmount = Math.max(0, Number(input.amount) || 0);

  let mai = formatField('00', 'br.gov.bcb.pix') + formatField('01', key);
  if (input.description?.trim()) {
    const desc = cleanEmvText(input.description, 40);
    if (desc) {
      mai += formatField('02', desc);
    }
  }

  const parts: string[] = [
    formatField('00', '01'), // Payload Format Indicator
    formatField('26', mai), // Merchant Account Information (Pix)
    formatField('52', '0000'), // Merchant Category Code
    formatField('53', '986'), // Currency (BRL)
  ];

  if (numericAmount > 0) {
    parts.push(formatField('54', numericAmount.toFixed(2)));
  }

  parts.push(
    formatField('58', 'BR'), // Country Code
    formatField('59', merchantName),
    formatField('60', merchantCity),
    formatField('62', formatField('05', txid))
  );

  const payloadWithoutCrc = `${parts.join('')}6304`;
  return `${payloadWithoutCrc}${crc16Ccitt(payloadWithoutCrc)}`;
}

export async function generatePixQrDataUrl(brCode: string): Promise<string> {
  return QRCode.toDataURL(brCode, {
    width: 300,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#11100e',
      light: '#ffffff',
    },
  });
}
