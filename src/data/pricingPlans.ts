export type BillingInterval = 'monthly' | 'annual';

export type PlanId = 'free-pilot' | 'basic' | 'professional' | 'enterprise';

export interface PricingPlan {
  id: PlanId;
  name: string;
  description: string;
  /** Monthly rate in PHP (0 for Free Pilot) */
  monthlyPrice: number;
  /** Annual total rate in PHP = monthlyPrice * 10 (2 months free) */
  annualPrice: number;
  /** Monthly equivalent when billed annually = annualPrice / 12 */
  annualMonthlyEquivalent: number;
  /** Free pilot window summary when applicable */
  durationNote?: string;
  /** Effective monthly rate per facility at full capacity (PHP), when applicable */
  effectiveRatePerFacility?: number;
  maxFacilities: number | null;
  isHighlighted?: boolean;
  highlightLabel?: string;
  ctaLabel: string;
  limits: readonly string[];
  included: readonly string[];
  notIncluded: readonly string[];
  priceFootnotes: readonly number[];
  billingFootnotes: readonly number[];
  limitFootnotes: readonly number[];
}

export type ComparisonCellValue =
  | { type: 'included'; label?: string; footnote?: number }
  | { type: 'not-included'; label?: string; footnote?: number }
  | { type: 'text'; text: string; footnote?: number };

export interface ComparisonRow {
  id: string;
  feature: string;
  footnote?: number;
  values: Record<PlanId, ComparisonCellValue>;
}

export interface ComparisonCategory {
  id: string;
  title: string;
  rows: readonly ComparisonRow[];
}

export interface PricingFootnote {
  number: number;
  id: string;
  text: string;
  refundLink?: boolean;
}

export interface PricingFaqItem {
  id: string;
  question: string;
  answer: string;
  includePolicyLinks?: boolean;
}

const phpFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 0,
});

export function formatPHP(amount: number): string {
  return phpFormatter.format(amount);
}

export function formatPHPSpoken(amount: number): string {
  return `${amount.toLocaleString('en-PH')} pesos`;
}

export const PRICING_LAST_REVIEWED = 'November 2026';

export const PRICING_PLANS: readonly PricingPlan[] = [
  {
    id: 'free-pilot',
    name: 'Free Pilot',
    description: 'For one college or university office evaluating SmartSpace on shared campus venues.',
    monthlyPrice: 0,
    annualPrice: 0,
    annualMonthlyEquivalent: 0,
    durationNote: '60 days (one evaluation window)',
    maxFacilities: 2,
    isHighlighted: false,
    ctaLabel: 'Join the free pilot',
    limits: [
      'Up to 2 shared venues',
      '1 administrator account',
      '60-day evaluation window',
    ],
    included: [
      'Facility directory listing for your own campus',
      'Live availability schedule',
      'Conflict detection',
      'Basic booking requests',
    ],
    notIncluded: [
      'Multi-tier approval routing',
      'Conflict-override audit trail',
      'QR gate passes (Planned)',
      'Cross-university directory listing',
      'Utilization analytics',
    ],
    priceFootnotes: [1],
    billingFootnotes: [4],
    limitFootnotes: [4],
  },
  {
    id: 'basic',
    name: 'Basic',
    description: 'Planned tier for single-campus colleges managing up to 10 shared facilities.',
    monthlyPrice: 1500,
    annualPrice: 15000,
    annualMonthlyEquivalent: 1250,
    effectiveRatePerFacility: 150,
    maxFacilities: 10,
    isHighlighted: false,
    ctaLabel: 'Request a demo',
    limits: [
      'Up to 10 shared facilities',
      'Unlimited student organization and faculty requesters',
    ],
    included: [
      'Live availability schedule',
      'Conflict detection',
      'Core approval workflow',
    ],
    notIncluded: [],
    priceFootnotes: [1, 2],
    billingFootnotes: [3],
    limitFootnotes: [5],
  },
  {
    id: 'professional',
    name: 'Professional',
    description: 'Planned full workflow for campuses with custodian routing and QR gate passes (Planned).',
    monthlyPrice: 3000,
    annualPrice: 30000,
    annualMonthlyEquivalent: 2500,
    effectiveRatePerFacility: 100,
    maxFacilities: 30,
    isHighlighted: true,
    highlightLabel: 'Full workflow',
    ctaLabel: 'Request a demo',
    limits: [
      'Up to 30 shared facilities',
      'Unlimited student organization and faculty requesters',
    ],
    included: [
      'Everything in Basic',
      'Multi-department and custodian routing',
      'QR gate passes (Planned)',
      'Immutable approval logs',
      'Downloadable utilization analytics',
    ],
    notIncluded: [],
    priceFootnotes: [1, 2],
    billingFootnotes: [3],
    limitFootnotes: [5, 6],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    description: 'Planned tier for multi-campus universities needing custom institutional policies.',
    monthlyPrice: 6000,
    annualPrice: 60000,
    annualMonthlyEquivalent: 5000,
    maxFacilities: null,
    isHighlighted: false,
    ctaLabel: 'Request a demo',
    limits: [
      'Unlimited facilities',
      'Unlimited student organization and faculty requesters',
    ],
    included: [
      'Everything in Professional',
      'Multi-campus administration',
      'Cross-university directory permissions',
      'Custom institutional policies',
      'Priority onboarding support',
    ],
    notIncluded: [],
    priceFootnotes: [1, 2],
    billingFootnotes: [3],
    limitFootnotes: [6, 7],
  },
] as const;

export const COMPARISON_CATEGORIES: readonly ComparisonCategory[] = [
  {
    id: 'facilities',
    title: 'Facilities',
    rows: [
      {
        id: 'shared-venues-limit',
        feature: 'Shared facilities included',
        footnote: 5,
        values: {
          'free-pilot': { type: 'text', text: 'Up to 2', footnote: 4 },
          basic: { type: 'text', text: 'Up to 10', footnote: 5 },
          professional: { type: 'text', text: 'Up to 30', footnote: 5 },
          enterprise: { type: 'text', text: 'Unlimited' },
        },
      },
      {
        id: 'effective-rate',
        feature: 'Effective monthly rate per facility at full capacity',
        footnote: 5,
        values: {
          'free-pilot': { type: 'text', text: `${formatPHP(0)} (pilot)` },
          basic: { type: 'text', text: formatPHP(150), footnote: 5 },
          professional: { type: 'text', text: formatPHP(100), footnote: 5 },
          enterprise: { type: 'text', text: 'Custom scale' },
        },
      },
      {
        id: 'campus-directory',
        feature: 'Facility directory listing for your own campus',
        values: {
          'free-pilot': { type: 'included', label: 'Included' },
          basic: { type: 'included', label: 'Included' },
          professional: { type: 'included', label: 'Included' },
          enterprise: { type: 'included', label: 'Included' },
        },
      },
      {
        id: 'live-schedule',
        feature: 'Live availability schedule',
        values: {
          'free-pilot': { type: 'included', label: 'Included' },
          basic: { type: 'included', label: 'Included' },
          professional: { type: 'included', label: 'Included' },
          enterprise: { type: 'included', label: 'Included' },
        },
      },
    ],
  },
  {
    id: 'requests-approvals',
    title: 'Requests and approvals',
    rows: [
      {
        id: 'requesters-cap',
        feature: 'Student organization and faculty requesters',
        values: {
          'free-pilot': { type: 'text', text: '1 administrator account', footnote: 4 },
          basic: { type: 'text', text: 'Unlimited' },
          professional: { type: 'text', text: 'Unlimited' },
          enterprise: { type: 'text', text: 'Unlimited' },
        },
      },
      {
        id: 'booking-requests',
        feature: 'Basic booking requests',
        values: {
          'free-pilot': { type: 'included', label: 'Included' },
          basic: { type: 'included', label: 'Included' },
          professional: { type: 'included', label: 'Included' },
          enterprise: { type: 'included', label: 'Included' },
        },
      },
      {
        id: 'conflict-detection',
        feature: 'Automated conflict detection',
        values: {
          'free-pilot': { type: 'included', label: 'Included' },
          basic: { type: 'included', label: 'Included' },
          professional: { type: 'included', label: 'Included' },
          enterprise: { type: 'included', label: 'Included' },
        },
      },
      {
        id: 'core-approval-workflow',
        feature: 'Core multi-user approval workflow',
        values: {
          'free-pilot': { type: 'not-included', label: 'Not included' },
          basic: { type: 'included', label: 'Included' },
          professional: { type: 'included', label: 'Included' },
          enterprise: { type: 'included', label: 'Included' },
        },
      },
      {
        id: 'multi-tier-routing',
        feature: 'Multi-department and custodian routing',
        footnote: 6,
        values: {
          'free-pilot': { type: 'not-included', label: 'Not included' },
          basic: { type: 'not-included', label: 'Not included' },
          professional: { type: 'included', label: 'Included' },
          enterprise: { type: 'included', label: 'Included' },
        },
      },
    ],
  },
  {
    id: 'access-records',
    title: 'Access and records',
    rows: [
      {
        id: 'qr-gate-passes',
        feature: 'QR gate passes (Planned)',
        footnote: 6,
        values: {
          'free-pilot': { type: 'not-included', label: 'Not included' },
          basic: { type: 'not-included', label: 'Not included' },
          professional: { type: 'included', label: 'Included' },
          enterprise: { type: 'included', label: 'Included' },
        },
      },
      {
        id: 'immutable-logs',
        feature: 'Immutable approval logs & conflict-override audit trail',
        footnote: 6,
        values: {
          'free-pilot': { type: 'not-included', label: 'Not included' },
          basic: { type: 'not-included', label: 'Not included' },
          professional: { type: 'included', label: 'Included' },
          enterprise: { type: 'included', label: 'Included' },
        },
      },
      {
        id: 'utilization-analytics',
        feature: 'Downloadable utilization analytics',
        footnote: 6,
        values: {
          'free-pilot': { type: 'not-included', label: 'Not included' },
          basic: { type: 'not-included', label: 'Not included' },
          professional: { type: 'included', label: 'Included' },
          enterprise: { type: 'included', label: 'Included' },
        },
      },
    ],
  },
  {
    id: 'multi-campus',
    title: 'Multi-campus',
    rows: [
      {
        id: 'multi-campus-admin',
        feature: 'Multi-campus administration',
        footnote: 6,
        values: {
          'free-pilot': { type: 'not-included', label: 'Not included' },
          basic: { type: 'not-included', label: 'Not included' },
          professional: { type: 'not-included', label: 'Not included' },
          enterprise: { type: 'included', label: 'Included' },
        },
      },
      {
        id: 'cross-university-directory',
        feature: 'Cross-university directory permissions',
        footnote: 6,
        values: {
          'free-pilot': { type: 'not-included', label: 'Not included' },
          basic: { type: 'not-included', label: 'Not included' },
          professional: { type: 'not-included', label: 'Not included' },
          enterprise: { type: 'included', label: 'Included' },
        },
      },
      {
        id: 'custom-policies',
        feature: 'Custom institutional policies & priority onboarding support',
        footnote: 7,
        values: {
          'free-pilot': { type: 'not-included', label: 'Not included' },
          basic: { type: 'not-included', label: 'Not included' },
          professional: { type: 'not-included', label: 'Not included' },
          enterprise: { type: 'included', label: 'Included' },
        },
      },
    ],
  },
] as const;

export const PRICING_FOOTNOTES: readonly PricingFootnote[] = [
  {
    number: 1,
    id: 'fn-1',
    text: 'Planned prices only. SmartSpace is currently in a free pilot phase; billing is not open yet and no online payment or checkout form is active. Commercial rates will be confirmed in writing before any paid subscription begins.',
  },
  {
    number: 2,
    id: 'fn-2',
    text: 'Philippine tax treatment: [TO BE CONFIRMED: VAT / percentage tax status]. Any applicable taxes will be stated explicitly on official quotes and invoices prior to billing.',
  },
  {
    number: 3,
    id: 'fn-3',
    text: 'Annual billing reflects 10 months paid once a year (2 months free compared to 12 monthly payments): ₱15,000/year for Basic (₱1,250/month equivalent), ₱30,000/year for Professional (₱2,500/month equivalent), and ₱60,000/year for Enterprise (₱5,000/month equivalent). Refunds for future paid subscriptions follow our',
    refundLink: true,
  },
  {
    number: 4,
    id: 'fn-4',
    text: 'Free Pilot provides 60 days (one evaluation window per institution) with up to 2 shared venues, 1 administrator account, live availability schedule, and automated conflict detection. Multi-tier approval routing, conflict-override audit trails, QR gate passes (Planned), cross-university directory listings, and utilization analytics are not included in Free Pilot.',
  },
  {
    number: 5,
    id: 'fn-5',
    text: 'Facility limits apply per campus workspace: Basic includes up to 10 shared facilities (effective rate of ₱150/month per facility at full capacity) and Professional includes up to 30 shared facilities (effective rate of ₱100/month per facility at full capacity). Basic, Professional, and Enterprise include unlimited student organization and faculty requesters.',
  },
  {
    number: 6,
    id: 'fn-6',
    text: 'Multi-department and custodian routing, QR gate passes (Planned), immutable approval logs, and downloadable utilization analytics require Professional or Enterprise. Multi-campus administration, cross-university directory permissions, and custom institutional policies require Enterprise.',
  },
  {
    number: 7,
    id: 'fn-7',
    text: 'Pilot onboarding and walkthrough schedules are coordinated directly with your campus facility coordinator. No unverified uptime SLA or third-party certification claims are made during the pilot phase.',
  },
] as const;

export const PRICING_FAQS: readonly PricingFaqItem[] = [
  {
    id: 'faq-pilot',
    question: 'How do colleges and universities join the Free Pilot?',
    answer:
      'Use any "Join the free pilot" or "Request a demo" button to submit your campus details. Our team coordinates with your facility coordinator to open a 60-day evaluation window covering up to 2 shared venues and 1 administrator account.',
  },
  {
    id: 'faq-billing-status',
    question: 'Are paid plans open for billing or checkout right now?',
    answer:
      'No. All Philippine Peso rates shown for Basic, Professional, and Enterprise are planned prices only. Billing is not open yet and no payment card or checkout details are collected online during the pilot.',
  },
  {
    id: 'faq-annual',
    question: 'How does annual billing compare with monthly billing?',
    answer:
      'Planned annual billing charges 10 monthly installments once a year (2 months free). For example, Basic is ₱15,000 per year (₱1,250 per month equivalent) compared to ₱1,500 per month.',
  },
  {
    id: 'faq-requesters',
    question: 'Are student organizations or faculty charged per user seat?',
    answer:
      'No. Basic, Professional, and Enterprise include unlimited student organization and faculty requesters with no per-user charges.',
  },
  {
    id: 'faq-privacy-refunds',
    question: 'Where can I review data privacy and refund terms?',
    answer:
      'SmartSpace is built with the Philippine Data Privacy Act (RA 10173) principles in mind. You can review our full Privacy Policy and Refund & Cancellation Policy before requesting an institutional walkthrough.',
    includePolicyLinks: true,
  },
] as const;
