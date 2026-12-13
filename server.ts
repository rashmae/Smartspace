import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import 'dotenv/config';
import { GoogleGenAI, Type } from '@google/genai';

const aiClient = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.VITE_FIREBASE_PROJECT_ID ||
  'scientific-ship-s5v9p';

let FIRESTORE_DB_ID =
  process.env.FIRESTORE_DATABASE_ID ||
  'ai-studio-smartspace-d526faed-3a75-4ead-a7c7-c9666ec1c436';
try {
  const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { firestoreDatabaseId?: string };
    if (cfg.firestoreDatabaseId) {
      FIRESTORE_DB_ID = cfg.firestoreDatabaseId;
    }
  }
} catch {
  // Use default database ID fallback
}

const BOOTSTRAPPED_SUPER_ADMINS = new Set([
  'leahansay19@gmail.com',
  'rashmae26@gmail.com',
  'ansayrashmae05@gmail.com',
  'krishapminoza@gmail.com',
  'gonzalesangelmae279@gmail.com',
  'karlhadrielc@gmail.com',
  'smartspaceinquiries0@gmail.com',
  ...(process.env.SUPER_ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
]);

const WORKBOOK_SIGNING_SECRET =
  process.env.WORKBOOK_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  authTime: number;
}

interface AuthedRequest extends Request {
  verifiedUser?: VerifiedFirebaseUser;
  idToken?: string;
}

const revokedBeforeByEmail = new Map<string, number>();

let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }

  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase verification certificates.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.min(3600, Math.max(60, parseInt(maxAgeMatch[1], 10))) : 300;
  certCache = { certs, expiresAt: now + maxAgeSec * 1000 };
  return certs;
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ ok: true; user: VerifiedFirebaseUser } | { ok: false; reason: string }> {
  if (!idToken || typeof idToken !== 'string') {
    return { ok: false, reason: 'Missing authentication token.' };
  }
  const parts = idToken.trim().split('.');
  if (parts.length !== 3) {
    return { ok: false, reason: 'Malformed authentication token.' };
  }

  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) {
      return { ok: false, reason: 'Unsupported token signature algorithm.' };
    }

    let certs = await getFirebasePublicCerts(false);
    if (!certs[header.kid]) {
      certs = await getFirebasePublicCerts(true);
    }
    const certPem = certs[header.kid];
    if (!certPem) {
      return { ok: false, reason: 'Unknown token signing key.' };
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const signatureValid = verifier.verify(certPem, Buffer.from(parts[2], 'base64url'));
    if (!signatureValid) {
      return { ok: false, reason: 'Invalid token cryptographic signature.' };
    }

    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      auth_time?: number;
      email?: string;
      email_verified?: boolean;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PROJECT_ID) {
      return { ok: false, reason: 'Token audience mismatch.' };
    }
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
      return { ok: false, reason: 'Token issuer mismatch.' };
    }
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
      return { ok: false, reason: 'Token subject is invalid.' };
    }
    if (!payload.exp || payload.exp <= nowSec) {
      return { ok: false, reason: 'Authentication token expired.' };
    }
    if (payload.iat && payload.iat > nowSec + 300) {
      return { ok: false, reason: 'Token issued-at timestamp invalid.' };
    }
    if (payload.auth_time && payload.auth_time > nowSec + 300) {
      return { ok: false, reason: 'Token auth timestamp invalid.' };
    }
    if (!payload.email_verified || !payload.email || typeof payload.email !== 'string') {
      return { ok: false, reason: 'Verified email address required.' };
    }

    const email = payload.email.trim().toLowerCase();
    const revokedBefore = revokedBeforeByEmail.get(email);
    if (revokedBefore && (payload.auth_time || 0) < revokedBefore) {
      return { ok: false, reason: 'Session revoked by administrator. Please sign in again.' };
    }

    return {
      ok: true,
      user: {
        uid: payload.sub,
        email,
        emailVerified: true,
        authTime: payload.auth_time || 0,
      },
    };
  } catch {
    return { ok: false, reason: 'Token verification failed.' };
  }
}

function cleanStr(val: unknown, maxLen = 200, allowNewlines = false): string {
  const raw = typeof val === 'string' ? val : String(val ?? '');
  const stripped = raw.replace(
    allowNewlines ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g,
    ' '
  );
  return stripped.trim().slice(0, maxLen);
}

function stripUnsafeKeys(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 200).map((item) => stripUnsafeKeys(item, depth + 1));
  }
  const cleanObj: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }
    cleanObj[key] = stripUnsafeKeys(val, depth + 1);
  }
  return cleanObj;
}

function safeErrorSummary(err: unknown): string {
  if (err instanceof Error) {
    return `${err.name}: ${err.message.replace(/[\r\n]/g, ' ').slice(0, 140)}`;
  }
  return 'Unexpected server error';
}

function hashAccessCodeScrypt(code: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(code.trim(), salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt_v1$${salt}$${derived}`;
}

function verifyAccessCodeScrypt(code: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt_v1') {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(code.trim(), salt, 64, { N: 16384, r: 8, p: 1 });
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  if (!/^[a-f0-9]+$/i.test(aHex) || !/^[a-f0-9]+$/i.test(bHex) || aHex.length !== bHex.length) {
    return false;
  }
  const aBuf = Buffer.from(aHex.toLowerCase(), 'hex');
  const bBuf = Buffer.from(bHex.toLowerCase(), 'hex');
  return aBuf.length === bBuf.length && crypto.timingSafeEqual(aBuf, bBuf);
}

// Server-side audit log for sensitive administrative activities
interface ServerAuditLog {
  id: string;
  timestamp: string;
  actorEmail: string;
  action: string;
  target: string;
  status: 'success' | 'denied';
  ip?: string;
}

const auditLogs: ServerAuditLog[] = [];

function recordAudit(actorEmail: string, action: string, target: string, status: 'success' | 'denied', ip?: string) {
  auditLogs.unshift({
    id: `audit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    actorEmail: cleanStr(actorEmail, 150),
    action: cleanStr(action, 80),
    target: cleanStr(target, 160),
    status,
    ip: ip ? cleanStr(ip, 64) : undefined,
  });
  if (auditLogs.length > 200) auditLogs.pop();
}

// Login Security Event record
interface ServerLoginEvent {
  id: string;
  accountEmail: string;
  role: string;
  institutionId?: string;
  institutionName?: string;
  timestamp: string;
  formattedTime: string;
  formattedDate: string;
  status: 'success' | 'failed';
  ipAddress: string;
  eventType: 'LOGIN_SUCCESS' | 'INVALID_CREDENTIALS' | 'ACCOUNT_SUSPENDED' | 'LOGOUT' | 'SESSION_REVOKED';
  sessionActive: boolean;
}

const loginActivities: ServerLoginEvent[] = [];

function recordLoginEvent(
  accountEmail: string,
  role: string,
  status: 'success' | 'failed',
  eventType: ServerLoginEvent['eventType'],
  ip: string,
  institutionId?: string,
  institutionName?: string
) {
  const d = new Date();
  const formattedTime = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  const formattedDate = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  if (eventType === 'LOGOUT') {
    loginActivities.forEach((act) => {
      if (act.accountEmail.toLowerCase() === accountEmail.toLowerCase()) {
        act.sessionActive = false;
      }
    });
  }

  loginActivities.unshift({
    id: `evt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    accountEmail: cleanStr(accountEmail, 150),
    role: cleanStr(role, 40),
    institutionId: institutionId ? cleanStr(institutionId, 80) : undefined,
    institutionName: institutionName ? cleanStr(institutionName, 160) : undefined,
    timestamp: d.toISOString(),
    formattedTime,
    formattedDate,
    status,
    ipAddress: cleanStr(ip || '127.0.0.1', 64),
    eventType,
    sessionActive: status === 'success' && eventType !== 'LOGOUT',
  });

  if (loginActivities.length > 300) loginActivities.pop();
}

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const app = express();
  app.disable('x-powered-by');
  if (isProd) {
    app.set('trust proxy', 1);
  }

  // -------------------------------------------------------------
  // ENFORCE HTTPS IN PRODUCTION BEHIND PROXY & RUNTIME HEADERS
  // -------------------------------------------------------------
  app.use((req: Request, res: Response, next: NextFunction) => {
    const proto = req.headers['x-forwarded-proto'];
    if (isProd && proto === 'http' && req.method === 'GET' && req.headers.host) {
      return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
    }

    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

    if (isProd) {
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "script-src 'self' https://apis.google.com https://accounts.google.com https://www.gstatic.com",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob: https://lh3.googleusercontent.com https://*.googleusercontent.com https://firebasestorage.googleapis.com",
          "font-src 'self' data:",
          "media-src 'self' blob:",
          "connect-src 'self' https://*.googleapis.com https://firebasestorage.googleapis.com https://storage.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://*.firebaseapp.com https://apis.google.com https://accounts.google.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com",
          "frame-src 'self' blob: https://*.firebaseapp.com https://accounts.google.com https://apis.google.com",
          "object-src 'none'",
          "base-uri 'self'",
          "frame-ancestors 'self'",
          'upgrade-insecure-requests',
        ].join('; ')
      );
    } else {
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://accounts.google.com https://www.gstatic.com",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob: https://lh3.googleusercontent.com https://*.googleusercontent.com https://firebasestorage.googleapis.com",
          "font-src 'self' data:",
          "media-src 'self' blob:",
          "connect-src 'self' ws: wss: https://*.googleapis.com https://firebasestorage.googleapis.com https://storage.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://*.firebaseapp.com https://apis.google.com https://accounts.google.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com",
          "frame-src 'self' blob: https://*.firebaseapp.com https://accounts.google.com https://apis.google.com",
          "object-src 'none'",
          "base-uri 'self'",
        ].join('; ')
      );
    }

    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
    }

    next();
  });

  // -------------------------------------------------------------
  // STRICT CORS ALLOWLIST FOR /api/*
  // -------------------------------------------------------------
  const configuredAppOrigin = process.env.APP_URL ? process.env.APP_URL.replace(/\/+$/, '') : '';
  const isOriginAllowed = (origin: string, reqHost?: string): boolean => {
    if (
      origin === 'https://smartspace-i7e5.vercel.app' ||
      origin === 'https://scientific-ship-s5v9p.web.app' ||
      origin === 'https://scientific-ship-s5v9p.firebaseapp.com'
    ) {
      return true;
    }
    if (configuredAppOrigin && origin === configuredAppOrigin) {
      return true;
    }
    if (reqHost && (origin === `https://${reqHost}` || (!isProd && origin === `http://${reqHost}`))) {
      return true;
    }
    if (/^https:\/\/[a-z0-9.-]+\.run\.app$/i.test(origin)) {
      return true;
    }
    if (!isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
      return true;
    }
    return false;
  };

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Vary', 'Origin');
    const origin = req.headers.origin;
    if (origin) {
      if (!isOriginAllowed(origin, req.headers.host)) {
        return res.status(403).json({
          success: false,
          error: 'Origin not permitted by CORS policy.',
        });
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Webhook-Secret');
    }
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    next();
  });

  app.use(express.json({ limit: '512kb' }));

  // Strip prototype pollution keys on parsed JSON request bodies
  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (req.body && typeof req.body === 'object') {
      req.body = stripUnsafeKeys(req.body);
    }
    next();
  });

  // -------------------------------------------------------------
  // SLIDING-WINDOW RATE LIMITING
  // -------------------------------------------------------------
  const rateBuckets = new Map<string, number[]>();
  const createRateLimiter = (maxRequests: number, windowMs: number, scope: string) => {
    return (req: Request, res: Response, next: NextFunction) => {
      const ipKey = `${scope}:${req.ip || 'unknown'}`;
      const now = Date.now();
      const cutoff = now - windowMs;
      const hits = (rateBuckets.get(ipKey) || []).filter((ts) => ts > cutoff);
      hits.push(now);
      rateBuckets.set(ipKey, hits);

      // Periodic bound check to prevent unbounded memory growth
      if (rateBuckets.size > 5000) {
        for (const [k, vals] of rateBuckets.entries()) {
          if (vals.every((t) => t <= cutoff)) {
            rateBuckets.delete(k);
          }
        }
      }

      const remaining = Math.max(0, maxRequests - hits.length);
      res.setHeader('RateLimit-Limit', String(maxRequests));
      res.setHeader('RateLimit-Remaining', String(remaining));

      if (hits.length > maxRequests) {
        const retryAfterSec = Math.max(1, Math.ceil((hits[0] + windowMs - now) / 1000));
        res.setHeader('Retry-After', String(retryAfterSec));
        return res.status(429).json({
          success: false,
          error: 'Too many requests. Please slow down and try again shortly.',
        });
      }
      next();
    };
  };

  const baselineApiLimiter = createRateLimiter(150, 15 * 60 * 1000, 'api-global');
  const strictApiLimiter = createRateLimiter(15, 15 * 60 * 1000, 'api-strict');
  const moderateApiLimiter = createRateLimiter(30, 15 * 60 * 1000, 'api-moderate');

  app.use('/api', baselineApiLimiter);

  // -------------------------------------------------------------
  // AUTHENTICATION & SERVER-SIDE RBAC MIDDLEWARES
  // -------------------------------------------------------------
  const requireVerifiedUser = async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required. Sign in with a verified Firebase account.',
      });
    }

    const result = await verifyFirebaseIdToken(match[1]);
    if (result.ok === false) {
      return res.status(401).json({
        success: false,
        error: result.reason,
      });
    }

    req.verifiedUser = result.user;
    req.idToken = match[1];
    next();
  };

  interface FirestoreRestDoc {
    fields?: Record<
      string,
      {
        stringValue?: string;
        booleanValue?: boolean;
        integerValue?: string;
        arrayValue?: { values?: Array<{ stringValue?: string }> };
      }
    >;
  }

  function getRestStr(doc: FirestoreRestDoc | null, key: string): string {
    const v = doc?.fields?.[key]?.stringValue;
    return typeof v === 'string' ? v.trim() : '';
  }

  function getRestStrList(doc: FirestoreRestDoc | null, key: string): string[] {
    const arr = doc?.fields?.[key]?.arrayValue?.values;
    if (!Array.isArray(arr)) return [];
    return arr.map((x) => (typeof x?.stringValue === 'string' ? x.stringValue.trim() : '')).filter(Boolean);
  }

  async function fetchFirestoreDoc(docPath: string, idToken: string): Promise<FirestoreRestDoc | null> {
    const segments = docPath.split('/').filter(Boolean);
    if (segments.length === 0 || segments.some((seg) => !/^[a-zA-Z0-9_@.-]+$/.test(seg))) {
      return null;
    }
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_PROJECT_ID)}/databases/${encodeURIComponent(FIRESTORE_DB_ID)}/documents/${segments.map(encodeURIComponent).join('/')}`;
    try {
      const resp = await fetch(url, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!resp.ok) return null;
      return (await resp.json()) as FirestoreRestDoc;
    } catch {
      return null;
    }
  }

  async function checkInstitutionsAdminViaQuery(email: string, idToken: string): Promise<string | null> {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_PROJECT_ID)}/databases/${encodeURIComponent(FIRESTORE_DB_ID)}/documents:runQuery`;
    for (const fieldPath of ['assignedAdminEmail', 'contactEmail']) {
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: 'institutions' }],
              where: {
                fieldFilter: {
                  field: { fieldPath },
                  op: 'EQUAL',
                  value: { stringValue: email },
                },
              },
              limit: 1,
            },
          }),
        });
        if (!resp.ok) continue;
        const rows = (await resp.json()) as Array<{ document?: FirestoreRestDoc & { name?: string } }>;
        const matchDoc = rows.find((r) => r.document);
        if (matchDoc?.document) {
          const status = getRestStr(matchDoc.document, 'status');
          const id = getRestStr(matchDoc.document, 'id');
          if (status === 'active' && id) return id;
        }
      } catch {
        // Continue checking fallback field
      }
    }
    return null;
  }

  interface CallerAccessContext {
    isSuperAdmin: boolean;
    isStaff: boolean;
    isAdmin: boolean;
    institutionId?: string;
    role: string;
  }

  async function resolveCallerAccess(
    req: AuthedRequest,
    hint?: { facilityId?: string; institutionId?: string }
  ): Promise<CallerAccessContext> {
    const user = req.verifiedUser;
    const idToken = req.idToken;
    if (!user || !idToken) {
      return { isSuperAdmin: false, isStaff: false, isAdmin: false, role: 'anonymous' };
    }

    if (BOOTSTRAPPED_SUPER_ADMINS.has(user.email)) {
      return { isSuperAdmin: true, isStaff: true, isAdmin: true, role: 'super_admin' };
    }

    const [adminDoc, regUserDoc, accessIdxDoc] = await Promise.all([
      fetchFirestoreDoc(`admins/${user.uid}`, idToken),
      fetchFirestoreDoc(`registeredUsers/${user.uid}`, idToken),
      fetchFirestoreDoc(`facilityAccessIndex/${user.email}`, idToken),
    ]);

    if (adminDoc) {
      return { isSuperAdmin: true, isStaff: true, isAdmin: true, role: 'super_admin' };
    }

    if (regUserDoc) {
      const regRole = getRestStr(regUserDoc, 'role');
      const regStatus = getRestStr(regUserDoc, 'status');
      const regInstId = getRestStr(regUserDoc, 'institutionId') || undefined;

      if (regStatus !== 'active') {
        return { isSuperAdmin: false, isStaff: false, isAdmin: false, institutionId: regInstId, role: 'suspended' };
      }
      if (regRole === 'super_admin') {
        return { isSuperAdmin: true, isStaff: true, isAdmin: true, role: 'super_admin' };
      }
      if (regRole === 'student' || regRole === 'faculty') {
        return { isSuperAdmin: false, isStaff: false, isAdmin: false, institutionId: regInstId, role: regRole };
      }
      if (regRole === 'university_admin' || regRole === 'admin' || regRole === 'facility_handler') {
        return {
          isSuperAdmin: false,
          isStaff: true,
          isAdmin: regRole === 'university_admin' || regRole === 'admin',
          institutionId: regInstId,
          role: regRole,
        };
      }
    }

    let resolvedInstId: string | undefined;
    if (hint?.institutionId) {
      const instDoc = await fetchFirestoreDoc(`institutions/${hint.institutionId}`, idToken);
      if (instDoc && getRestStr(instDoc, 'status') === 'active') {
        const assignedEmail = getRestStr(instDoc, 'assignedAdminEmail').toLowerCase();
        const contactEmail = getRestStr(instDoc, 'contactEmail').toLowerCase();
        if (assignedEmail === user.email || contactEmail === user.email) {
          return {
            isSuperAdmin: false,
            isStaff: true,
            isAdmin: true,
            institutionId: hint.institutionId,
            role: 'university_admin',
          };
        }
      }
    }

    if (hint?.facilityId) {
      const [facDoc, asgnEmailDoc, permEmailDoc] = await Promise.all([
        fetchFirestoreDoc(`facilities/${hint.facilityId}`, idToken),
        fetchFirestoreDoc(`facilityAssignments/${hint.facilityId}_${user.email}`, idToken),
        fetchFirestoreDoc(`facilityPermissions/${hint.facilityId}_${user.email}`, idToken),
      ]);
      const facInst = getRestStr(facDoc, 'institutionId') || undefined;
      resolvedInstId = facInst;

      if (facInst) {
        const instDoc = await fetchFirestoreDoc(`institutions/${facInst}`, idToken);
        if (instDoc && getRestStr(instDoc, 'status') === 'active') {
          const assignedEmail = getRestStr(instDoc, 'assignedAdminEmail').toLowerCase();
          const contactEmail = getRestStr(instDoc, 'contactEmail').toLowerCase();
          if (assignedEmail === user.email || contactEmail === user.email) {
            return {
              isSuperAdmin: false,
              isStaff: true,
              isAdmin: true,
              institutionId: facInst,
              role: 'university_admin',
            };
          }
        }
      }

      if (asgnEmailDoc && getRestStr(asgnEmailDoc, 'assignmentStatus') === 'active') {
        return {
          isSuperAdmin: false,
          isStaff: true,
          isAdmin: false,
          institutionId: getRestStr(asgnEmailDoc, 'institutionId') || facInst,
          role: 'facility_handler',
        };
      }
      if (permEmailDoc && getRestStr(permEmailDoc, 'status') === 'active') {
        return {
          isSuperAdmin: false,
          isStaff: true,
          isAdmin: false,
          institutionId: getRestStr(permEmailDoc, 'institutionId') || facInst,
          role: 'facility_handler',
        };
      }
    }

    if (accessIdxDoc && getRestStrList(accessIdxDoc, 'facilityIds').length > 0) {
      return {
        isSuperAdmin: false,
        isStaff: true,
        isAdmin: false,
        institutionId: getRestStr(accessIdxDoc, 'institutionId') || resolvedInstId,
        role: 'facility_handler',
      };
    }

    const queriedAdminInst = await checkInstitutionsAdminViaQuery(user.email, idToken);
    if (queriedAdminInst) {
      return {
        isSuperAdmin: false,
        isStaff: true,
        isAdmin: true,
        institutionId: queriedAdminInst,
        role: 'university_admin',
      };
    }

    return { isSuperAdmin: false, isStaff: false, isAdmin: false, role: 'student' };
  }

  const requireSuperAdmin = async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      return res.status(401).json({
        success: false,
        error: 'Super Admin authentication required.',
      });
    }

    const result = await verifyFirebaseIdToken(match[1]);
    if (result.ok === false) {
      return res.status(401).json({
        success: false,
        error: result.reason,
      });
    }

    if (!BOOTSTRAPPED_SUPER_ADMINS.has(result.user.email)) {
      recordAudit(result.user.email, 'UNAUTHORIZED_ADMIN_ROUTE_ACCESS', req.path, 'denied', req.ip);
      return res.status(403).json({
        success: false,
        error: 'Forbidden. Super Admin authorization is required for this endpoint.',
      });
    }

    req.verifiedUser = result.user;
    req.idToken = match[1];
    next();
  };

  const requireWebhookSecretOrSuperAdmin = async (
    req: AuthedRequest,
    res: Response,
    next: NextFunction
  ) => {
    const configuredSecret = process.env.OPAL_WEBHOOK_SECRET?.trim();
    const providedHeader =
      typeof req.headers['x-webhook-secret'] === 'string' ? req.headers['x-webhook-secret'].trim() : '';

    if (configuredSecret && providedHeader) {
      const expectedDigest = crypto.createHash('sha256').update(configuredSecret).digest();
      const providedDigest = crypto.createHash('sha256').update(providedHeader).digest();
      if (crypto.timingSafeEqual(expectedDigest, providedDigest)) {
        return next();
      }
      recordAudit('webhook_client', 'INVALID_WEBHOOK_SECRET', req.path, 'denied', req.ip);
      return res.status(401).json({ success: false, error: 'Invalid webhook secret.' });
    }

    return requireSuperAdmin(req, res, next);
  };

  // -------------------------------------------------------------
  // SECURE BACKEND API ENDPOINTS
  // -------------------------------------------------------------

  // 1. Legacy Super Admin Passwordless Endpoint (Disabled in favor of Firebase Authentication)
  app.post('/api/auth/superadmin-login', strictApiLimiter, (req: Request, res: Response) => {
    const cleanEmail = cleanStr(req.body?.email || '', 150).toLowerCase();
    recordAudit(cleanEmail || 'unknown', 'LEGACY_SUPERADMIN_LOGIN_BLOCKED', '/api/auth/superadmin-login', 'denied', req.ip);
    return res.status(410).json({
      success: false,
      error: 'Legacy passwordless login disabled. Authenticate using Firebase Authentication.',
    });
  });

  // 2. Record verified login/logout events from application portals
  app.post('/api/auth/record-activity', strictApiLimiter, requireVerifiedUser, (req: AuthedRequest, res: Response) => {
    const verified = req.verifiedUser!;
    const { role, status, eventType, institutionId, institutionName } = req.body || {};
    const allowedEvents: ServerLoginEvent['eventType'][] = [
      'LOGIN_SUCCESS',
      'INVALID_CREDENTIALS',
      'ACCOUNT_SUSPENDED',
      'LOGOUT',
      'SESSION_REVOKED',
    ];
    const safeEventType = allowedEvents.includes(eventType) ? eventType : 'LOGIN_SUCCESS';
    recordLoginEvent(
      verified.email,
      cleanStr(role || 'user', 40),
      status === 'failed' ? 'failed' : 'success',
      safeEventType,
      req.ip || '127.0.0.1',
      institutionId ? cleanStr(institutionId, 80) : undefined,
      institutionName ? cleanStr(institutionName, 160) : undefined
    );
    return res.json({ success: true });
  });

  // 3. Super Admin Security Status Summary
  app.get('/api/superadmin/security-status', requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
    const activeSessions = loginActivities.filter((a) => a.sessionActive).length;
    return res.json({
      authorizedAccountsCount: BOOTSTRAPPED_SUPER_ADMINS.size,
      activeSessionsCount: activeSessions,
      enforcementMode: 'FIREBASE_RS256_AND_FIRESTORE_RULES',
      auditEntriesCount: auditLogs.length,
      securityEventsCount: loginActivities.length,
    });
  });

  // 4. Super Admin Login & Security Activities
  app.get('/api/superadmin/login-activities', requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
    return res.json({
      success: true,
      activities: loginActivities,
    });
  });

  // 5. Super Admin Revoke Session
  app.post('/api/superadmin/revoke-session', moderateApiLimiter, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
    const activityId = cleanStr(req.body?.activityId || '', 80);
    const target = loginActivities.find((a) => a.id === activityId);
    if (target) {
      target.sessionActive = false;
      target.eventType = 'SESSION_REVOKED';
      revokedBeforeByEmail.set(target.accountEmail.toLowerCase(), Math.floor(Date.now() / 1000));
      recordAudit(req.verifiedUser!.email, 'REVOKE_SESSION', `/session/${activityId}`, 'success', req.ip);
      return res.json({ success: true, message: 'Session successfully terminated.' });
    }
    return res.status(404).json({ success: false, error: 'Session record not found.' });
  });

  // 6. Super Admin Audit Logs
  app.get('/api/superadmin/audit-logs', requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
    return res.json({
      logs: auditLogs.slice(0, 50),
    });
  });

  // -------------------------------------------------------------
  // FACILITY HANDLER PIN & ACCESS CODE SECURITY ENDPOINTS
  // -------------------------------------------------------------
  const handlerPinStore = new Map<string, string>();
  const handlerLockoutStore = new Map<string, { attempts: number; lockedUntil: number }>();
  const handlerServerLogs: Record<string, unknown>[] = [];

  app.post('/api/facility-handlers/set-access-code', moderateApiLimiter, requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    const { assignmentId, facilityId, handlerId, newAccessCode, institutionId: reqInstId } = req.body || {};
    const cleanAsgn = assignmentId ? cleanStr(assignmentId, 128) : '';
    const cleanFac = facilityId ? cleanStr(facilityId, 128) : '';
    const cleanHnd = handlerId ? cleanStr(handlerId, 128) : '';
    const targetInstId = reqInstId ? cleanStr(reqInstId, 80) : '';

    const access = await resolveCallerAccess(req, { facilityId: cleanFac, institutionId: targetInstId });
    if (!access.isStaff) {
      recordAudit(req.verifiedUser!.email, 'SET_HANDLER_PIN', cleanFac || cleanHnd, 'denied', req.ip);
      return res.status(403).json({
        success: false,
        error: 'Forbidden. Facility personnel or administrator access is required.',
      });
    }
    if (!access.isSuperAdmin && cleanFac && req.idToken) {
      const facDoc = await fetchFirestoreDoc(`facilities/${cleanFac}`, req.idToken);
      const facInstId = getRestStr(facDoc, 'institutionId');
      if (facInstId && access.institutionId && facInstId !== access.institutionId) {
        recordAudit(req.verifiedUser!.email, 'SET_HANDLER_PIN_CROSS_INST', cleanFac, 'denied', req.ip);
        return res.status(403).json({
          success: false,
          error: 'Forbidden. Cross-university facility PIN configuration is not permitted.',
        });
      }
    }

    const codeStr = cleanStr(newAccessCode, 64);
    if (codeStr.length < 4) {
      return res.status(400).json({ success: false, error: 'Access code must be at least 4 characters.' });
    }

    const hashed = hashAccessCodeScrypt(codeStr);
    if (cleanAsgn) handlerPinStore.set(cleanAsgn, hashed);
    if (cleanHnd && cleanFac) handlerPinStore.set(`${cleanHnd}:${cleanFac}`, hashed);
    if (cleanHnd) handlerPinStore.set(`handler:${cleanHnd}`, hashed);

    recordAudit(req.verifiedUser!.email, 'SET_HANDLER_PIN', cleanHnd || cleanAsgn, 'success', req.ip);
    return res.json({ success: true });
  });

  app.post('/api/facility-handlers/verify-access-code', strictApiLimiter, requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    const assignmentId = req.body?.assignmentId ? cleanStr(req.body.assignmentId, 128) : '';
    const facilityId = req.body?.facilityId ? cleanStr(req.body.facilityId, 128) : '';
    const handlerId = req.body?.handlerId ? cleanStr(req.body.handlerId, 128) : '';
    const reqInstId = req.body?.institutionId ? cleanStr(req.body.institutionId, 80) : '';
    const accessCode = cleanStr(req.body?.accessCode || '', 64);

    const access = await resolveCallerAccess(req, { facilityId, institutionId: reqInstId });
    if (!access.isStaff) {
      recordAudit(req.verifiedUser!.email, 'VERIFY_HANDLER_PIN_FORBIDDEN', facilityId || assignmentId, 'denied', req.ip);
      return res.status(403).json({
        success: false,
        error: 'Forbidden. Students and faculty cannot verify facility handler PINs.',
      });
    }
    if (!access.isSuperAdmin && facilityId && req.idToken) {
      const facDoc = await fetchFirestoreDoc(`facilities/${facilityId}`, req.idToken);
      const facInstId = getRestStr(facDoc, 'institutionId');
      if (facInstId && access.institutionId && facInstId !== access.institutionId) {
        recordAudit(req.verifiedUser!.email, 'VERIFY_HANDLER_PIN_CROSS_INST', facilityId, 'denied', req.ip);
        return res.status(403).json({
          success: false,
          error: 'Forbidden. Cross-university facility unlock is not permitted.',
        });
      }
    }

    const key = assignmentId || `${handlerId}:${facilityId}`;
    const lockout = handlerLockoutStore.get(key);
    const now = Date.now();

    if (lockout && lockout.lockedUntil > now) {
      return res.status(423).json({
        success: false,
        isLocked: true,
        remainingSeconds: Math.ceil((lockout.lockedUntil - now) / 1000),
        error: 'Too many invalid attempts. Access temporarily locked.',
      });
    }

    const storedHash =
      (assignmentId && handlerPinStore.get(assignmentId)) ||
      (handlerId && facilityId && handlerPinStore.get(`${handlerId}:${facilityId}`)) ||
      (handlerId && handlerPinStore.get(`handler:${handlerId}`));

    if (!storedHash) {
      return res.status(404).json({
        success: false,
        error: 'No facility access PIN has been configured for this assignment.',
      });
    }

    if (!verifyAccessCodeScrypt(accessCode, storedHash)) {
      const nextAttempts = (lockout?.attempts || 0) + 1;
      const lockedUntil = nextAttempts >= 5 ? now + 60 * 1000 : 0;
      handlerLockoutStore.set(key, { attempts: nextAttempts, lockedUntil });
      recordAudit(req.verifiedUser!.email, 'VERIFY_HANDLER_PIN', facilityId || key, 'denied', req.ip);
      return res.status(401).json({
        success: false,
        attemptsRemaining: Math.max(0, 5 - nextAttempts),
        isLocked: lockedUntil > now,
        remainingSeconds: lockedUntil > now ? 60 : undefined,
        error: lockedUntil > now
          ? '5 failed PIN attempts. Workspace locked for 60 seconds.'
          : `Invalid handler PIN. ${Math.max(0, 5 - nextAttempts)} attempt(s) remaining.`,
      });
    }

    handlerLockoutStore.delete(key);
    const expiresAt = now + 30 * 60 * 1000;
    const token = `hnd_tok_${now}_${crypto.randomBytes(12).toString('hex')}`;
    recordAudit(req.verifiedUser!.email, 'VERIFY_HANDLER_PIN', facilityId || key, 'success', req.ip);
    return res.json({ success: true, token, expiresAt });
  });

  app.post('/api/facility-handlers/revoke-assignment', moderateApiLimiter, requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    const assignmentId = req.body?.assignmentId ? cleanStr(req.body.assignmentId, 128) : '';
    const facilityId = req.body?.facilityId ? cleanStr(req.body.facilityId, 128) : '';
    const reqInstId = req.body?.institutionId ? cleanStr(req.body.institutionId, 80) : '';
    const access = await resolveCallerAccess(req, { facilityId, institutionId: reqInstId });
    if (!access.isAdmin && !access.isStaff) {
      recordAudit(req.verifiedUser!.email, 'REVOKE_HANDLER_ASSIGNMENT', assignmentId, 'denied', req.ip);
      return res.status(403).json({
        success: false,
        error: 'Forbidden. Administrator or facility handler authority is required.',
      });
    }
    if (!access.isSuperAdmin && reqInstId && access.institutionId && reqInstId !== access.institutionId) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden. Cross-university assignment revocation is not permitted.',
      });
    }
    if (assignmentId) handlerPinStore.delete(assignmentId);
    recordAudit(req.verifiedUser!.email, 'REVOKE_HANDLER_ASSIGNMENT', assignmentId, 'success', req.ip);
    return res.json({ success: true });
  });

  app.post('/api/facility-handlers/record-log', moderateApiLimiter, requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    const facilityId = cleanStr(req.body?.facilityId || '', 80);
    const reqInstId = cleanStr(req.body?.institutionId || '', 80);
    const access = await resolveCallerAccess(req, { facilityId, institutionId: reqInstId });
    if (!access.isStaff) {
      recordAudit(req.verifiedUser!.email, 'RECORD_HANDLER_LOG', facilityId, 'denied', req.ip);
      return res.status(403).json({
        success: false,
        error: 'Forbidden. Only authorized facility staff or administrators can record approval logs.',
      });
    }
    if (!access.isSuperAdmin && reqInstId && access.institutionId && reqInstId !== access.institutionId) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden. Cross-university audit log creation is not permitted.',
      });
    }

    if (req.body && typeof req.body === 'object') {
      const scopedInstId = access.isSuperAdmin
        ? reqInstId
        : access.institutionId || reqInstId;
      const logEntry = {
        id: cleanStr(req.body.id || `fac-log-${Date.now()}`, 80),
        institutionId: scopedInstId,
        facilityId,
        facilityName: cleanStr(req.body.facilityName || '', 150),
        bookingReference: cleanStr(req.body.bookingReference || '', 64),
        decision: cleanStr(req.body.decision || '', 40),
        actorEmail: req.verifiedUser!.email,
        timestamp: new Date().toISOString(),
      };
      handlerServerLogs.unshift(logEntry);
      if (handlerServerLogs.length > 200) handlerServerLogs.pop();
    }
    return res.json({ success: true });
  });

  app.get('/api/facility-handlers/logs', requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    const reqInstId = typeof req.query.institutionId === 'string' ? cleanStr(req.query.institutionId, 80) : '';
    const access = await resolveCallerAccess(req, { institutionId: reqInstId || undefined });
    if (!access.isStaff) {
      recordAudit(req.verifiedUser!.email, 'READ_HANDLER_LOGS', reqInstId || 'all', 'denied', req.ip);
      return res.status(403).json({
        success: false,
        error: 'Forbidden. Facility handler or administrator access is required to view approval logs.',
      });
    }
    const scopedLogs = access.isSuperAdmin
      ? handlerServerLogs
      : handlerServerLogs.filter((entry) => Boolean(access.institutionId) && entry.institutionId === access.institutionId);
    return res.json({ success: true, logs: scopedLogs });
  });

  // -------------------------------------------------------------
  // WORKBOOK SIGNING & INTEGRITY VERIFICATION ENDPOINTS
  // -------------------------------------------------------------
  app.post('/api/security/sign-workbook', moderateApiLimiter, requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    const reqInstId = req.body?.institutionId ? cleanStr(req.body.institutionId, 80) : undefined;
    const access = await resolveCallerAccess(req, { institutionId: reqInstId });
    if (!access.isStaff) {
      recordAudit(req.verifiedUser!.email, 'SIGN_WORKBOOK', 'unauthorized', 'denied', req.ip);
      return res.status(403).json({
        success: false,
        error: 'Forbidden. Administrative or facility staff privileges are required to sign institutional reports.',
      });
    }
    const content = typeof req.body?.content === 'string' ? req.body.content : '';
    const filename = cleanStr(req.body?.filename || 'workbook.csv', 120);
    if (!content || content.length > 400_000) {
      return res.status(400).json({
        success: false,
        error: 'Workbook content is missing or exceeds signing size limits.',
      });
    }

    const digestHex = crypto.createHash('sha256').update(content, 'utf8').digest('hex');
    const signatureHex = crypto
      .createHmac('sha256', WORKBOOK_SIGNING_SECRET)
      .update(`v1:${digestHex}`)
      .digest('hex');

    recordAudit(req.verifiedUser!.email, 'SIGN_WORKBOOK', filename, 'success', req.ip);
    return res.json({
      success: true,
      digestHex,
      signatureHex,
      signedAt: new Date().toISOString(),
      keyId: 'ss-wb-v1',
    });
  });

  app.post('/api/security/verify-workbook', moderateApiLimiter, requireVerifiedUser, (req: AuthedRequest, res: Response) => {
    const content = typeof req.body?.content === 'string' ? req.body.content : '';
    const signatureHex = cleanStr(req.body?.signatureHex || '', 128).toLowerCase();
    const declaredDigestHex = req.body?.declaredDigestHex
      ? cleanStr(req.body.declaredDigestHex, 128).toLowerCase()
      : undefined;

    if (!content || !signatureHex) {
      return res.status(400).json({
        success: false,
        valid: false,
        error: 'Workbook content and HMAC signature are required.',
      });
    }

    const computedDigestHex = crypto.createHash('sha256').update(content, 'utf8').digest('hex');
    if (declaredDigestHex && !timingSafeHexEqual(computedDigestHex, declaredDigestHex)) {
      return res.json({
        success: true,
        valid: false,
        error: 'Workbook SHA-256 digest mismatch. Contents were modified after export.',
      });
    }

    const expectedSig = crypto
      .createHmac('sha256', WORKBOOK_SIGNING_SECRET)
      .update(`v1:${computedDigestHex}`)
      .digest('hex');

    const valid = timingSafeHexEqual(expectedSig, signatureHex);
    recordAudit(req.verifiedUser!.email, 'VERIFY_WORKBOOK', valid ? 'valid' : 'tampered', valid ? 'success' : 'denied', req.ip);
    return res.json({
      success: true,
      valid,
      digestHex: computedDigestHex,
      ...(valid ? {} : { error: 'Invalid workbook HMAC signature.' }),
    });
  });

  // -------------------------------------------------------------
  // GEMINI AI WORKFLOW ENGINE & GOOGLE OPAL WEBHOOK BRIDGE
  // -------------------------------------------------------------
  interface OpalWebhookEvent {
    id: string;
    receivedAt: string;
    source: string;
    workflowId?: string;
    title: string;
    category: string;
    summary: string;
    payload: unknown;
  }

  const opalWebhookEvents: OpalWebhookEvent[] = [];

  app.get('/api/ai/status', requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
    return res.json({
      success: true,
      geminiConfigured: Boolean(aiClient),
      activeModel: 'gemini-4-hydrogen',
      fallbackModel: 'gemini-3.1-flash-lite',
      opalBridgeVersion: 'opal-workflow-v1',
      webhookEndpoint: '/api/webhooks/opal',
      webhookEventsCount: opalWebhookEvents.length,
    });
  });

  app.post('/api/ai/diagnostics', moderateApiLimiter, requireSuperAdmin, async (req: AuthedRequest, res: Response) => {
    const { institutionsCount, facilitiesCount, bookingsSummary } = req.body || {};
    if (!aiClient) {
      return res.status(503).json({
        success: false,
        error: 'AI diagnostics service is currently unavailable.',
      });
    }

    try {
      const safeInstCount = Number.isFinite(Number(institutionsCount)) ? Number(institutionsCount) : 0;
      const safeFacCount = Number.isFinite(Number(facilitiesCount)) ? Number(facilitiesCount) : 0;
      const prompt = [
        'You are the SmartSpace multi-university facility operations analyst.',
        `Active institutions: ${safeInstCount}. Registered venues: ${safeFacCount}.`,
        `Current reservation snapshot:\n${JSON.stringify(bookingsSummary || {}, null, 2).slice(0, 4000)}`,
        'Provide a concise 3-4 sentence executive diagnostics brief covering queue health, schedule conflict risk, and one recommended custodian action.',
      ].join('\n\n');

      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Keep the diagnostics brief under 110 words, factual to the supplied numbers only, and formatted cleanly in plain text.',
        },
      });

      recordAudit(req.verifiedUser!.email, 'AI_VENUE_DIAGNOSTICS', '/api/ai/diagnostics', 'success', req.ip);
      return res.json({
        success: true,
        model: 'gemini-4-hydrogen',
        summary: (response.text || '').trim(),
      });
    } catch (err: unknown) {
      console.error('AI diagnostics error:', safeErrorSummary(err));
      return res.status(500).json({
        success: false,
        error: isProd ? 'Failed to generate AI diagnostics brief.' : safeErrorSummary(err),
      });
    }
  });

  app.post('/api/ai/categorize-demo', strictApiLimiter, async (req: Request, res: Response) => {
    const institutionName = cleanStr(req.body?.institutionName || '', 200);
    const institutionType = cleanStr(req.body?.institutionType || 'Higher Education Institution', 100);
    const contactName = cleanStr(req.body?.contactName || 'Administrator', 150);
    const designation = cleanStr(req.body?.designation || 'Institutional Administrator', 100);
    const estimatedFacilities = cleanStr(req.body?.estimatedFacilities || 'Unspecified', 100);
    const message = cleanStr(req.body?.message || 'None', 1000, true);

    if (!institutionName) {
      return res.status(400).json({
        success: false,
        error: 'Institution name is required.',
      });
    }

    if (!aiClient) {
      return res.status(503).json({
        success: false,
        error: 'Automated concierge triage is currently unconfigured.',
      });
    }

    try {
      const systemPrompt = `You are the SmartSpace Enterprise Concierge AI, an automated institutional onboarding agent for SmartSpace—a SaaS facility booking and management platform built for higher education institutions in Cebu City (starting with CTU Main Campus).

OBJECTIVE: When a university administrator or student organization leader submits a demo request, analyze their input data, classify their tier, and draft a tailored, professional institutional response.

PRICING REFERENCE (Free 60-Day Pilot + Planned Monthly Institutional Rates):
- Free Pilot (₱0 for 60 days): Up to 2 shared venues, 1 administrator account, live availability schedule, and conflict detection.
- Basic Tier (₱1,500/mo planned rate): Essential digital facility profiles, conflict-checked booking, and core approvals for up to 10 shared venues.
- Professional Tier (₱3,000/mo planned rate): Multi-department and custodian routing, QR gate passes (Planned), immutable approval logs, and utilization reports for up to 30 shared venues.
- Enterprise Tier (₱6,000/mo planned rate): Unlimited venues, full cross-campus governance, audit logs, QR gate passes (Planned), and priority onboarding support.
- Student Organizations & Faculty: ₱0 per-booking fee access under institutional license.

OUTPUT RULES:
1. category must strictly be one of: Enterprise Onboarding, Public Pilot, Collegiate Competition, General Inquiry.
2. recommendedTier must specify the exact matching tier name and planned monthly pricing (or Free 60-day pilot).
3. leadWarmth must strictly be one of: Hot, Warm, Nurture.
4. summary: Generate an internal notification summary addressed to the core team (Rash, Karl, Angel, Krisha) highlighting lead warmth, campus context, and recommended subscription tier.
5. draftReply: Draft a polite, professional, and persuasive email response addressed to the administrator ({{applicant_name}}), acknowledging their specific campus needs, outlining the appropriate subscription tier, and offering a 15-minute live pilot walkthrough.
6. suggestedLead: Choose the primary owner from Rash, Karl, Angel, or Krisha.`;

      const userInputBlock = `INPUT DATA PROVIDED BY USER:
- Name: ${contactName}
- Designation: ${designation}
- Institution: ${institutionName}
- Sector: ${institutionType}
- Scope: ${estimatedFacilities}
- Additional Notes: ${message}`;

      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userInputBlock,
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              recommendedTier: { type: Type.STRING },
              leadWarmth: { type: Type.STRING },
              summary: { type: Type.STRING },
              draftReply: { type: Type.STRING },
              suggestedLead: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      recordAudit('public_intake', 'AI_DEMO_CATEGORIZE', institutionName, 'success', req.ip);
      return res.json({
        success: true,
        model: 'gemini-4-hydrogen',
        result: parsed,
      });
    } catch (err: unknown) {
      console.error('AI categorize-demo error:', safeErrorSummary(err));
      return res.status(500).json({
        success: false,
        error: isProd ? 'Failed to categorize demo request.' : safeErrorSummary(err),
      });
    }
  });

  app.post('/api/ai/run-workflow', moderateApiLimiter, requireSuperAdmin, async (req: AuthedRequest, res: Response) => {
    const workflowId = cleanStr(req.body?.workflowId || 'custom', 80);
    const workflowName = cleanStr(req.body?.workflowName || 'SmartSpace AI Workflow', 160);
    const steps = req.body?.steps;
    const initialInput = cleanStr(req.body?.initialInput || '', 8000, true);
    const inputVariables = req.body?.inputVariables;

    if (!aiClient) {
      return res.status(503).json({
        success: false,
        error: 'AI workflow engine is currently unavailable.',
      });
    }

    if (!Array.isArray(steps) || steps.length === 0 || steps.length > 10) {
      return res.status(400).json({
        success: false,
        error: 'Workflow must include between 1 and 10 AI steps.',
      });
    }

    const templateVars: Record<string, string> = {};
    if (initialInput) {
      try {
        const parsedJson = JSON.parse(initialInput);
        if (parsedJson && typeof parsedJson === 'object' && !Array.isArray(parsedJson)) {
          for (const [k, v] of Object.entries(parsedJson)) {
            if (v !== undefined && v !== null) templateVars[k] = cleanStr(v, 2000, true);
          }
        }
      } catch {
        // plain text initialInput is used as {{input}}
      }
    }
    if (inputVariables && typeof inputVariables === 'object' && !Array.isArray(inputVariables)) {
      for (const [k, v] of Object.entries(inputVariables)) {
        if (v !== undefined && v !== null) templateVars[k] = cleanStr(v, 2000, true);
      }
    }

    const totalStart = Date.now();
    const traces: {
      stepId: string;
      title: string;
      kind: string;
      model: string;
      output: string;
      durationMs: number;
      status: 'completed' | 'failed';
    }[] = [];

    let previousOutput = initialInput;

    try {
      for (const step of steps) {
        const stepStart = Date.now();
        const modelName =
          step.model === 'gemini-3.1-flash-lite' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';

        let compiledPrompt = cleanStr(step.promptTemplate || '{{input}}', 8000, true)
          .replace(/\{\{\s*input\s*\}\}/g, initialInput)
          .replace(/\{\{\s*prev_output\s*\}\}/g, previousOutput);

        for (const [varKey, varVal] of Object.entries(templateVars)) {
          const safeKey = varKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          compiledPrompt = compiledPrompt.replace(new RegExp(`\\{\\{\\s*${safeKey}\\s*\\}\\}`, 'g'), varVal);
        }

        const response = await aiClient.models.generateContent({
          model: modelName,
          contents: compiledPrompt,
          config: {
            ...(step.systemInstruction ? { systemInstruction: cleanStr(step.systemInstruction, 4000, true) } : {}),
            ...(step.outputFormat === 'json' ? { responseMimeType: 'application/json' } : {}),
          },
        });

        const outputText = (response.text || '').trim();
        traces.push({
          stepId: cleanStr(step.id || `step-${traces.length + 1}`, 80),
          title: cleanStr(step.title || `Step ${traces.length + 1}`, 120),
          kind: cleanStr(step.kind || 'gemini_generate', 60),
          model: modelName,
          output: outputText,
          durationMs: Date.now() - stepStart,
          status: 'completed',
        });

        previousOutput = outputText;
      }

      recordAudit(req.verifiedUser!.email, 'RUN_AI_WORKFLOW', workflowId, 'success', req.ip);
      return res.json({
        success: true,
        workflowId,
        workflowName,
        traces,
        finalOutput: previousOutput,
        totalDurationMs: Date.now() - totalStart,
      });
    } catch (err: unknown) {
      console.error('AI run-workflow error:', safeErrorSummary(err));
      return res.status(500).json({
        success: false,
        workflowId,
        workflowName,
        traces,
        finalOutput: previousOutput,
        totalDurationMs: Date.now() - totalStart,
        error: isProd ? 'Workflow execution failed.' : safeErrorSummary(err),
      });
    }
  });

  // External Webhook Bridge for Google Opal / Gemini Gems / Google Apps Script
  app.post('/api/webhooks/opal', strictApiLimiter, requireWebhookSecretOrSuperAdmin, async (req: AuthedRequest, res: Response) => {
    const body = req.body || {};
    const title = cleanStr(body.title || body.workflowName || 'External Opal / Gem Webhook Trigger', 200);
    const source = cleanStr(body.source || 'Google Opal / Gemini Gem', 120);
    const category = cleanStr(body.category || 'General Inquiry', 80);
    let summary = cleanStr(body.summary || body.message || '', 1500, true);

    if (!summary && aiClient) {
      try {
        const aiRes = await aiClient.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Summarize this incoming webhook payload for SmartSpace campus operations in 2 concise sentences:\n${JSON.stringify(body).slice(0, 3000)}`,
        });
        summary = (aiRes.text || '').trim();
      } catch {
        summary = `Webhook payload received from ${source}.`;
      }
    }

    const evt: OpalWebhookEvent = {
      id: `opal-${Date.now().toString(36)}`,
      receivedAt: new Date().toISOString(),
      source,
      workflowId: body.workflowId ? cleanStr(body.workflowId, 80) : undefined,
      title,
      category,
      summary: summary || `Inbound trigger from ${source}`,
      payload: body,
    };

    opalWebhookEvents.unshift(evt);
    if (opalWebhookEvents.length > 50) opalWebhookEvents.pop();
    recordAudit(req.verifiedUser?.email || source, 'OPAL_WEBHOOK_RECEIVED', evt.id, 'success', req.ip);

    return res.status(201).json({
      success: true,
      event: evt,
    });
  });

  app.get('/api/webhooks/opal/events', requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
    return res.json({
      success: true,
      events: opalWebhookEvents,
    });
  });

  // -------------------------------------------------------------
  // SEO & AI SEARCH READINESS STATIC ASSETS
  // -------------------------------------------------------------
  app.get('/sitemap.xml', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.sendFile(path.join(__dirname, 'public', 'sitemap.xml'));
  });

  app.get('/robots.txt', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.sendFile(path.join(__dirname, 'public', 'robots.txt'));
  });

  app.get('/llms.txt', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.sendFile(path.join(__dirname, 'public', 'llms.txt'));
  });

  app.get('/smartspace-og.png', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'image/png');
    res.sendFile(path.join(__dirname, 'public', 'smartspace-og.png'));
  });

  // -------------------------------------------------------------
  // VITE DEV MIDDLEWARE INTEGRATION
  // -------------------------------------------------------------
  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ...(disableHmr ? { ws: false as const, watch: null } : {}),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  const getArgValue = (flag: string): string | undefined => {
    const idx = process.argv.indexOf(flag);
    if (idx !== -1 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('-')) {
      return process.argv[idx + 1];
    }
    const prefix = `${flag}=`;
    const eqArg = process.argv.find((arg) => arg.startsWith(prefix));
    return eqArg ? eqArg.slice(prefix.length) : undefined;
  };

  const cliPort = getArgValue('--port');
  const cliHost = getArgValue('--host');
  const envPort =
    !isProd && process.env.NGINX_PORT && process.env.PORT === process.env.NGINX_PORT
      ? process.env.DEFAULT_APP_PORT || '3000'
      : process.env.PORT || process.env.DEFAULT_APP_PORT || '3000';

  const parsedPort = parseInt(cliPort || envPort, 10);
  const PORT = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000;
  const HOST = cliHost || process.env.HOST || '0.0.0.0';

  httpServer.on('error', (err) => {
    console.error(`SmartSpace HTTP server failed to bind ${HOST}:${PORT}:`, err);
    process.exit(1);
  });

  httpServer.listen(PORT, HOST, () => {
    console.log(`SmartSpace enterprise full-stack server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SmartSpace server:', err);
  process.exit(1);
});
