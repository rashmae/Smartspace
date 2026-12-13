export const CANONICAL_ORIGIN = 'https://smartspace-i7e5.vercel.app';
export const DEFAULT_OG_IMAGE = `${CANONICAL_ORIGIN}/smartspace-og.png`;

export interface RouteSeoEntry {
  title: string;
  description: string;
  canonicalPath: string;
  indexable: boolean;
}

const ROUTE_SEO_MAP: Record<string, RouteSeoEntry> = {
  '/': {
    title: 'SmartSpace | Campus Facility Booking & Management',
    description:
      'Reserve and manage university auditoriums, gyms, labs, and classrooms across Cebu City with conflict-checked scheduling, approvals, and digital entry permits.',
    canonicalPath: '/',
    indexable: true,
  },
  '/request-demo': {
    title: 'Request an Institutional Demo | SmartSpace',
    description:
      'Schedule a guided SmartSpace walkthrough for your university administration or physical plant office in Cebu City with conflict checks and digital entry permits.',
    canonicalPath: '/request-demo',
    indexable: true,
  },
  '/access': {
    title: 'Portal Access Gateway | SmartSpace',
    description:
      'Choose your SmartSpace role portal for university facility administrators, designated custodians, faculty members, and student organization officers.',
    canonicalPath: '/access',
    indexable: true,
  },
  '/privacy': {
    title: 'Privacy Policy | SmartSpace',
    description:
      'Read how SmartSpace protects institutional, requester, and administrator personal data in accordance with the Philippine Data Privacy Act of 2012.',
    canonicalPath: '/privacy',
    indexable: true,
  },
  '/terms': {
    title: 'Terms & Conditions | SmartSpace',
    description:
      'Review SmartSpace terms of service, campus booking governance responsibilities, acceptable use policies, and pilot-stage platform disclaimers.',
    canonicalPath: '/terms',
    indexable: true,
  },
  '/cookies': {
    title: 'Cookie & Browser Storage Policy | SmartSpace',
    description:
      'Learn how SmartSpace handles essential session state, consent preferences, and local browser storage safeguards across campus reservation portals.',
    canonicalPath: '/cookies',
    indexable: true,
  },
  '/refunds': {
    title: 'Refund & Cancellation Policy | SmartSpace',
    description:
      'Understand SmartSpace planned subscription cancellation terms, pilot program zero-fee status, and institutional billing fairness guarantees.',
    canonicalPath: '/refunds',
    indexable: true,
  },
  '/accessibility': {
    title: 'Accessibility Statement | SmartSpace',
    description:
      'Explore SmartSpace accessibility standards, keyboard navigation support, and how to report barriers for students, faculty, and campus staff.',
    canonicalPath: '/accessibility',
    indexable: true,
  },
  '/user/login': {
    title: 'End-User Sign In | SmartSpace',
    description: 'Sign in with a verified account to reserve campus facilities and manage event permits.',
    canonicalPath: '/user/login',
    indexable: false,
  },
  '/user/register': {
    title: 'Create Campus Account | SmartSpace',
    description: 'Register an authorized student organization or faculty account under an active campus.',
    canonicalPath: '/user/register',
    indexable: false,
  },
  '/user/dashboard': {
    title: 'User Booking Workspace | SmartSpace',
    description: 'Browse verified campus spaces, check availability, and track facility reservation permits.',
    canonicalPath: '/user/dashboard',
    indexable: false,
  },
  '/university/login': {
    title: 'University Admin Login | SmartSpace',
    description: 'Authorized institutional administrator and facility handler sign-in portal.',
    canonicalPath: '/university/login',
    indexable: false,
  },
  '/university/register': {
    title: 'Register Your Institution | SmartSpace',
    description: 'Submit an institutional onboarding request to configure campus spaces on SmartSpace.',
    canonicalPath: '/university/register',
    indexable: false,
  },
  '/university/dashboard': {
    title: 'University Operations Console | SmartSpace',
    description: 'Review reservation clearances, manage campus facilities, and oversee custodian permissions.',
    canonicalPath: '/university/dashboard',
    indexable: false,
  },
  '/superadmin/login': {
    title: 'Platform Operations Sign In | SmartSpace',
    description: 'Restricted authentication portal for authorized SmartSpace platform administrators.',
    canonicalPath: '/superadmin/login',
    indexable: false,
  },
  '/superadmin/dashboard': {
    title: 'Network & Governance Console | SmartSpace',
    description: 'Multi-university oversight, onboarding review, and platform security audit workspace.',
    canonicalPath: '/superadmin/dashboard',
    indexable: false,
  },
};

export function normalizePathname(pathname: string): string {
  const raw = (pathname || '/').split('?')[0].split('#')[0];
  const collapsed = raw.replace(/\/{2,}/g, '/');
  if (collapsed === '/' || collapsed === '') return '/';
  const withoutTrailing = collapsed.endsWith('/') ? collapsed.slice(0, -1) : collapsed;
  return withoutTrailing.toLowerCase();
}

function upsertMeta(attrName: 'name' | 'property', attrValue: string, content: string) {
  let el = document.querySelector(`meta[${attrName}="${attrValue}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLinkRel(rel: string, href: string) {
  let el = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function applyRouteSeo(pathname: string): void {
  if (typeof document === 'undefined') return;

  const normalized = normalizePathname(pathname);
  const entry = ROUTE_SEO_MAP[normalized] ?? {
    title: 'Page Not Found | SmartSpace',
    description: 'The requested SmartSpace route was not found. Return to the campus facility booking overview.',
    canonicalPath: '/',
    indexable: false,
  };

  const canonicalUrl = `${CANONICAL_ORIGIN}${entry.canonicalPath === '/' ? '/' : entry.canonicalPath}`;
  document.title = entry.title;

  upsertMeta('name', 'description', entry.description);
  upsertMeta('name', 'robots', entry.indexable ? 'index, follow' : 'noindex, nofollow');
  upsertLinkRel('canonical', canonicalUrl);

  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:site_name', 'SmartSpace');
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:title', entry.title);
  upsertMeta('property', 'og:description', entry.description);
  upsertMeta('property', 'og:image', DEFAULT_OG_IMAGE);
  upsertMeta('property', 'og:image:width', '1200');
  upsertMeta('property', 'og:image:height', '630');
  upsertMeta('property', 'og:image:type', 'image/png');
  upsertMeta(
    'property',
    'og:image:alt',
    'SmartSpace campus facility booking and multi-university governance platform preview'
  );

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', entry.title);
  upsertMeta('name', 'twitter:description', entry.description);
  upsertMeta('name', 'twitter:image', DEFAULT_OG_IMAGE);

  const gscCode = (import.meta.env.VITE_GOOGLE_SITE_VERIFICATION as string | undefined)?.trim();
  if (gscCode) {
    upsertMeta('name', 'google-site-verification', gscCode);
  }
}
