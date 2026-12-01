export interface ValidationResult<T = Record<string, unknown>> {
  valid: boolean;
  error?: string;
  sanitized?: T;
}

const CONTROL_CHARS_SINGLE_LINE = /[\u0000-\u001F\u007F]/g;
const CONTROL_CHARS_MULTI_LINE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function sanitizeTextInput(
  value: unknown,
  maxLength = 200,
  allowNewlines = false
): string {
  const raw = typeof value === 'string' ? value : String(value ?? '');
  const stripped = raw
    .replace(allowNewlines ? CONTROL_CHARS_MULTI_LINE : CONTROL_CHARS_SINGLE_LINE, ' ')
    .replace(/\s+/g, allowNewlines ? ' ' : ' ')
    .trim();
  return stripped.slice(0, maxLength);
}

export function isValidEmailAddress(email: string): boolean {
  const clean = email.trim();
  if (!clean || clean.length > 150) return false;
  return /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(clean);
}

export function isSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return !/[\u0000-\u001F\u007F]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeHttpUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  return isSafeUrl(trimmed) ? trimmed : null;
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) and quotes per RFC 4180.
 */
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '""';
  }
  if (typeof value === 'boolean') {
    return value ? '"Yes"' : '"No"';
  }

  let str = String(value).replace(CONTROL_CHARS_MULTI_LINE, ' ');
  const trimmedStart = str.replace(/^\s+/, '');
  if (/^[=+\-@\t\r]/.test(trimmedStart)) {
    str = `'${str}`;
  }
  return `"${str.replaceAll('"', '""')}"`;
}

export interface WorkbookSignatureTrailer {
  digestHex: string;
  signatureHex: string;
  signedAt: string;
  keyId?: string;
}

export function serializeSignedCsv(
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
  signature?: WorkbookSignatureTrailer
): string {
  const lines = [
    headers.map((h) => sanitizeCsvCell(h)).join(','),
    ...rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(',')),
  ];
  if (signature) {
    lines.push(
      `#SMARTSPACE_WORKBOOK_SIG v1 sha256=${signature.digestHex} hmac=${signature.signatureHex} signedAt=${signature.signedAt}${
        signature.keyId ? ` keyId=${signature.keyId}` : ''
      }`
    );
  }
  return lines.join('\r\n');
}

export async function computeSha256Hex(content: string | Uint8Array): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto SHA-256 is unavailable in this environment.');
  }
  const bytes =
    typeof content === 'string' ? new TextEncoder().encode(content) : new Uint8Array(content);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface UploadedFileValidationOptions {
  maxBytes?: number;
  allowedExtensions?: string[];
}

export interface UploadedFileValidationResult {
  valid: boolean;
  error?: string;
  detectedType?: string;
  sha256Hex?: string;
  safeFilename?: string;
}

const DEFAULT_ALLOWED_EXTS = ['.csv', '.xlsx', '.pdf', '.png', '.jpg', '.jpeg'];

function detectMagicType(header: Uint8Array, ext: string): string | null {
  if (header.length >= 4) {
    // PDF: %PDF
    if (header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46) {
      return ext === '.pdf' ? 'application/pdf' : null;
    }
    // PNG: 89 50 4E 47
    if (header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47) {
      return ext === '.png' ? 'image/png' : null;
    }
    // JPEG: FF D8 FF
    if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
      return ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : null;
    }
    // ZIP/XLSX: PK\x03\x04
    if (header[0] === 0x50 && header[1] === 0x4b && header[2] === 0x03 && header[3] === 0x04) {
      return ext === '.xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : null;
    }
  }

  if (ext === '.csv') {
    // Reject binary files pretending to be CSV (check for NUL byte)
    for (let i = 0; i < header.length; i += 1) {
      if (header[i] === 0x00) return null;
    }
    return 'text/csv';
  }

  return null;
}

export async function validateUploadedFile(
  file: File,
  options: UploadedFileValidationOptions = {}
): Promise<UploadedFileValidationResult> {
  const maxBytes = options.maxBytes ?? 5 * 1024 * 1024;
  const allowedExts = (options.allowedExtensions ?? DEFAULT_ALLOWED_EXTS).map((e) =>
    e.toLowerCase()
  );

  if (!file || typeof file.name !== 'string') {
    return { valid: false, error: 'Missing file payload.' };
  }

  if (file.name.includes('..') || file.name.includes('/') || file.name.includes('\\')) {
    return { valid: false, error: 'Invalid filename characters detected.' };
  }

  const safeFilename = sanitizeTextInput(file.name, 120).replace(/[^a-zA-Z0-9._-]/g, '_');
  const dotIdx = safeFilename.lastIndexOf('.');
  const ext = dotIdx >= 0 ? safeFilename.slice(dotIdx).toLowerCase() : '';

  if (!ext || !allowedExts.includes(ext)) {
    return {
      valid: false,
      error: `Unsupported file type. Allowed formats: ${allowedExts.join(', ')}.`,
    };
  }

  if (file.size <= 0) {
    return { valid: false, error: 'Uploaded file is empty.' };
  }
  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `File exceeds the ${(maxBytes / (1024 * 1024)).toFixed(1)} MB upload limit.`,
    };
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const detectedType = detectMagicType(bytes.subarray(0, 64), ext);
  if (!detectedType) {
    return {
      valid: false,
      error: 'File content signature does not match its declared extension.',
    };
  }

  if (ext === '.csv') {
    const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    const trimmed = text.trim();
    if (!trimmed.includes(',') && !trimmed.includes('\n')) {
      return { valid: false, error: 'CSV workbook appears malformed or lacks columns.' };
    }
  }

  const sha256Hex = await computeSha256Hex(bytes);
  return {
    valid: true,
    detectedType,
    sha256Hex,
    safeFilename,
  };
}

export function extractWorkbookSignatureTrailer(rawText: string): {
  bodyText: string;
  digestHex?: string;
  signatureHex?: string;
  signedAt?: string;
  hasTrailer: boolean;
} {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const lastLine = lines[lines.length - 1]?.trim() || '';
  const match = lastLine.match(
    /^#SMARTSPACE_WORKBOOK_SIG v1 sha256=([a-f0-9]{64}) hmac=([a-f0-9]{64}) signedAt=(\S+)/i
  );
  if (!match) {
    return { bodyText: rawText, hasTrailer: false };
  }
  const bodyText = lines.slice(0, -1).join('\r\n');
  return {
    bodyText,
    digestHex: match[1].toLowerCase(),
    signatureHex: match[2].toLowerCase(),
    signedAt: match[3],
    hasTrailer: true,
  };
}

export async function requestWorkbookSignature(
  idToken: string | null,
  bodyContent: string,
  filename: string
): Promise<{
  success: boolean;
  digestHex?: string;
  signatureHex?: string;
  signedAt?: string;
  keyId?: string;
  error?: string;
}> {
  if (!idToken) {
    return { success: false, error: 'Authenticated session required to sign workbooks.' };
  }
  try {
    const resp = await fetch('/api/security/sign-workbook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ content: bodyContent, filename }),
    });
    const data = await resp.json();
    if (!resp.ok || !data.success) {
      return { success: false, error: data.error || 'Could not sign workbook.' };
    }
    return data;
  } catch {
    return { success: false, error: 'Unable to reach workbook signing endpoint.' };
  }
}

export async function verifyWorkbookSignatureRemote(
  idToken: string | null,
  bodyContent: string,
  signatureHex: string,
  declaredDigestHex?: string
): Promise<{ valid: boolean; error?: string }> {
  if (!idToken) {
    return { valid: false, error: 'Authenticated session required to verify workbooks.' };
  }
  try {
    const resp = await fetch('/api/security/verify-workbook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        content: bodyContent,
        signatureHex,
        declaredDigestHex,
      }),
    });
    const data = await resp.json();
    return {
      valid: Boolean(resp.ok && data.success && data.valid),
      error: data.error,
    };
  } catch {
    return { valid: false, error: 'Unable to reach workbook verification endpoint.' };
  }
}

export function validateBookingFields(data: {
  eventName: string;
  purpose: string;
  date: string;
  startTime: string;
  endTime: string;
  attendees: number;
  requesterName: string;
  requesterEmail: string;
  organization?: string;
  notes?: string;
}): ValidationResult<{
  eventName: string;
  purpose: string;
  date: string;
  startTime: string;
  endTime: string;
  attendees: number;
  requesterName: string;
  requesterEmail: string;
  organization: string;
  notes: string;
}> {
  const eventName = sanitizeTextInput(data.eventName, 200);
  const purpose = sanitizeTextInput(data.purpose, 200) || 'Academic Activity';
  const date = sanitizeTextInput(data.date, 30);
  const startTime = sanitizeTextInput(data.startTime, 20);
  const endTime = sanitizeTextInput(data.endTime, 20);
  const requesterName = sanitizeTextInput(data.requesterName, 150);
  const requesterEmail = sanitizeTextInput(data.requesterEmail, 150).toLowerCase();
  const organization = sanitizeTextInput(data.organization || '', 200);
  const notes = sanitizeTextInput(data.notes || '', 1000, true);
  const attendees = Number(data.attendees);

  if (!eventName) return { valid: false, error: 'Event or activity title is required.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { valid: false, error: 'Reservation date must be in YYYY-MM-DD format.' };
  }
  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
    return { valid: false, error: 'Start time and end time must use valid HH:mm format.' };
  }
  if (!requesterName) return { valid: false, error: 'Requester name is required.' };
  if (!isValidEmailAddress(requesterEmail)) {
    return { valid: false, error: 'Please enter a valid institutional email address.' };
  }
  if (!Number.isFinite(attendees) || attendees < 1 || attendees > 100000) {
    return { valid: false, error: 'Expected attendees must be a valid positive number.' };
  }

  return {
    valid: true,
    sanitized: {
      eventName,
      purpose,
      date,
      startTime,
      endTime,
      attendees: Math.round(attendees),
      requesterName,
      requesterEmail,
      organization,
      notes,
    },
  };
}
