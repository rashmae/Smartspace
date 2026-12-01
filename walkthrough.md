# Security Summary

## Scope Reviewed
- **Server & API Layer:** `server.ts`, `.env.example`, `.gitignore`
- **Database Access Control:** `firestore.rules`
- **Client Auth, Session & Crypto Utilities:** `src/context/AppContext.tsx`, `src/utils/securityValidation.ts`, `src/portals/SuperAdminPortal.tsx`, `src/components/SuperAdminView.tsx`, `src/components/AIWorkflowBuilderPanel.tsx`
- **Records, Uploads & Exports:** `src/components/AdminRecordsView.tsx`, `src/components/ui/glassy-dashboard.tsx`
- **Hosting, Headers & Build Pipeline:** `vite.config.ts`, `vercel.json`, `firebase.json`, `package.json`, `bun.lock`
- **SEO, Routing & Core Web Vitals:** `index.html`, `public/robots.txt`, `public/sitemap.xml`, `src/utils/seo.ts`, `src/router/RouterContext.tsx`, `src/App.tsx`, and portal/landing UI components

---

## Resolved Security Vulnerabilities

| Area | Finding Prior to Hardening | Implemented Remediation | Verification Status |
| :--- | :--- | :--- | :--- |
| **Admin & AI Route Protection** | Legacy admin endpoints trusted client state or unverified payloads without cryptographic token validation. | Added `verifyFirebaseIdToken` in `server.ts` verifying RS256 signatures against Google X.509 certificates, project `aud`/`iss`, expiry, `email_verified === true`, and revocation timestamps. Protected all admin, workflow, diagnostics, and webhook log routes with `requireSuperAdmin` / `requireVerifiedUser`; disabled `/api/auth/superadmin-login` (`410 Gone`). | Verified (`401`/`403`/`410`) |
| **Client-Side Auth Token Storage** | Auth session metadata and facility handler unlock tokens were written to `sessionStorage`. | Removed all auth and facility unlock persistence from `sessionStorage` and `localStorage`; active sessions live exclusively in React memory and rehydrate from Firebase `onAuthStateChanged`. Added startup cleanup purging any legacy storage keys. | Verified via code audit & `grep` |
| **Credential & PIN Hashing** | Facility handler PINs required salted cryptographic key derivation on both server and client fallback paths. | Upgraded server handler PIN storage in `server.ts` to per-PIN random 16-byte salt + `crypto.scryptSync` (`N=16384, r=8, p=1`) verified with `crypto.timingSafeEqual`; client verification uses PBKDF2-SHA256 (`100,000` iterations). | Verified in code |
| **CORS Policy & Prototype Pollution** | Broad header/origin handling risked unauthorized cross-origin calls and `__proto__` object pollution. | Enforced explicit CORS origin allowlist (`smartspace-i7e5.vercel.app`, Firebase Hosting domains, `APP_URL`, same host, and dev localhost only) returning `403` on untrusted origins + `Vary: Origin`. Added `512kb` body cap and recursive `stripUnsafeKeys` middleware. | Verified (`403` on untrusted origin) |
| **Workbook Exports & File Uploads** | Exported CSV workbooks lacked tamper-evident signatures, formula-injection escaping, or magic-byte upload checks. | Added `/api/security/sign-workbook` & `/api/security/verify-workbook` using server-held `WORKBOOK_SIGNING_SECRET` HMAC-SHA256 signatures + SHA-256 digests, neutralized leading `=`, `+`, `-`, `@`, `\t`, `\r` cells, and added `validateUploadedFile` extension + binary magic-byte inspection. | Verified in code & build |
| **Production Debugging & Transport** | Production builds and hosting headers needed explicit HTTPS upgrades and stripped debug artifacts. | Disabled production sourcemaps, stripped `debugger` and `console.debug` in `vite.config.ts`, added HSTS (`max-age=31536000; includeSubDomains; preload`) + CSP `upgrade-insecure-requests` across `server.ts`, `vercel.json`, and `firebase.json`, and enforced HTTP-to-HTTPS `301` redirect in production. | Verified in config & headers |
| **Direct Dependencies** | Direct runtime/lint dependencies lagged behind current patched releases. | Upgraded `firebase` to `13.4.0` and `eslint` to `10.16.0` in `package.json` and `bun.lock`. | Verified in `package.json` |

---

## Verified Baseline Safeguards

| Control | Implementation Details | Location |
| :--- | :--- | :--- |
| **Row-Level Security (Firestore)** | Default-deny fallback rule, mandatory `request.auth.token.email_verified == true` (`isVerified()`), field allowlists (`hasOnly` / `affectedKeys().hasOnly`), immutable approval/audit logs, and strict campus/user tenant isolation across all 10 collections. | `firestore.rules` |
| **Server-Side Secrets & Repo Hygiene** | `GEMINI_API_KEY`, `OPAL_WEBHOOK_SECRET`, `WORKBOOK_SIGNING_SECRET`, and `SUPER_ADMIN_EMAILS` remain strictly server-side (`process.env`); `.gitignore` excludes `.env*` while keeping sanitized `.env.example` placeholders only. | `.env.example`, `.gitignore`, `server.ts` |
| **Redacted Logging** | Server error logs pass through `safeErrorSummary` (single-line truncated summaries without stack dumps, secrets, or tokens); client `localStorage` holds only non-PII UI consent preferences and active campus ID. | `server.ts`, `src/context/AppContext.tsx`, `src/context/ConsentContext.tsx` |
| **Rate Limiting** | Sliding-window per-IP rate limiters (`150/15m` global `/api`, `30/15m` moderate admin/signing/diagnostics routes, `15/15m` strict auth/intake/PIN verification routes) emitting standard `RateLimit-*` and `Retry-After` headers. | `server.ts` |
| **Query & Input Safety** | No raw string SQL execution exists in the application (parameterized Firestore SDK queries only). All inputs pass length/control-character sanitization (`cleanStr`, `validateBookingFields`), URL scheme validation, and React safe bindings (zero raw unescaped HTML injection). | `server.ts`, `src/utils/securityValidation.ts` |
| **SEO & Crawl Hygiene** | Public indexable routes carry canonical tags, meta titles/descriptions, `index, follow`, Schema.org JSON-LD (`Organization` + `SoftwareApplication`), `sitemap.xml`, `robots.txt` blocking `/user/`, `/university/`, `/superadmin/`, `/api/`, and private portal routes marked `noindex, nofollow`. | `index.html`, `public/robots.txt`, `public/sitemap.xml`, `src/utils/seo.ts`, `src/App.tsx` |

---

## PoC Verification

### 1. Unauthenticated Admin & AI Route Rejection (`401 Unauthorized`)
**Procedure:** Send a direct request to any Super Admin or verified-user API route without a Firebase `Authorization: Bearer <idToken>` header:
```bash
curl -i http://localhost:3000/api/superadmin/security-status
```
**Observed Behavior:** Server responds with HTTP `401` and JSON error `"Super Admin authentication required."`, denying access before any security metadata, audit logs, or AI workflows are disclosed.

### 2. Legacy Passwordless Admin Endpoint Blocked (`410 Gone`)
**Procedure:** Attempt to authenticate via the retired passwordless endpoint:
```bash
curl -i -X POST http://localhost:3000/api/auth/superadmin-login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@institution.edu.ph"}'
```
**Observed Behavior:** Returns HTTP `410` (`"Legacy passwordless login disabled. Authenticate using Firebase Authentication."`) and records a denied audit entry.

### 3. Untrusted Cross-Origin Request Blocked (`403 Forbidden`)
**Procedure:** Issue an API request carrying an unauthorized `Origin` header:
```bash
curl -i -X POST http://localhost:3000/api/ai/categorize-demo \
  -H "Origin: https://untrusted.invalid" \
  -H "Content-Type: application/json" \
  -d '{"institutionName":"Test Campus"}'
```
**Observed Behavior:** CORS middleware rejects the request with HTTP `403` (`"Origin not permitted by CORS policy."`) and omits `Access-Control-Allow-Origin`.

### 4. Workbook HMAC-SHA256 Signing & Tamper Detection
**Procedure:**
1. Export a reservation workbook from `AdminRecordsView` or `GlassyDashboard` while authenticated. The client neutralizes formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) and submits the CSV payload to `POST /api/security/sign-workbook`, appending `#SMARTSPACE_SIGNATURE_V1` with SHA-256 digest and HMAC-SHA256 signature.
2. Upload the unmodified file via **Verify Workbook**: `POST /api/security/verify-workbook` validates both the SHA-256 digest and timing-safe HMAC signature (`valid: true`).
3. Modify any single character in the CSV body and re-upload: `POST /api/security/verify-workbook` rejects the file (`valid: false`, `"Workbook SHA-256 digest mismatch. Contents were modified after export."`).

### 5. File Upload Magic-Byte Validation & Prototype Pollution Stripping
**Procedure:**
- Renaming an executable or arbitrary text payload to `.png` fails `validateUploadedFile` in `src/utils/securityValidation.ts` because binary header magic bytes (`89 50 4E 47`) do not match PNG.
- Submitting JSON containing `"__proto__"`, `"constructor"`, or `"prototype"` keys to any `/api/*` endpoint strips those keys via `stripUnsafeKeys` before route handlers inspect `req.body`.

### 6. Memory-Only Auth & Facility Sessions
**Procedure:** Sign in to any portal, unlock a facility custodian workspace, and inspect `window.localStorage` and `window.sessionStorage` in browser DevTools.
**Observed Behavior:** Neither storage area contains Firebase ID tokens, passwords, handler PIN hashes, or facility unlock tokens; legacy keys are explicitly removed on mount and sign-out.
