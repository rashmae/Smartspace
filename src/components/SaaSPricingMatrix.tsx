import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Check,
  Minus,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  CornerUpLeft,
} from 'lucide-react';
import { useRouter } from '../router/RouterContext';
import { BUSINESS_CONFIG } from '../config/business';
import {
  BillingInterval,
  COMPARISON_CATEGORIES,
  ComparisonCellValue,
  PRICING_FAQS,
  PRICING_FOOTNOTES,
  PRICING_LAST_REVIEWED,
  PRICING_PLANS,
  PricingPlan,
  formatPHP,
  formatPHPSpoken,
} from '../data/pricingPlans';

interface SaaSPricingMatrixProps {
  showFaq?: boolean;
}

const PLAN_KICKERS: Record<PricingPlan['id'], string> = {
  'free-pilot': '01 · 60-Day Evaluation',
  basic: '02 · Single Campus',
  professional: '03 · Recommended · Full Workflow',
  enterprise: '04 · Multi-Campus System',
};

/** Smooth 200ms numeric transition when billing interval toggles (instant under reduced motion). */
function useAnimatedCurrency(target: number, disabled: boolean): number {
  const [displayValue, setDisplayValue] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    if (disabled || currentRef.current === target) {
      currentRef.current = target;
      setDisplayValue(target);
      return;
    }

    const startValue = currentRef.current;
    const delta = target - startValue;
    const durationMs = 200;
    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startValue + delta * eased);
      currentRef.current = next;
      setDisplayValue(next);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        currentRef.current = target;
        setDisplayValue(target);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [target, disabled]);

  return displayValue;
}

interface PlanPriceDisplayProps {
  plan: PricingPlan;
  billing: BillingInterval;
  isDarkCard: boolean;
  shouldReduceMotion: boolean;
  onJumpToFootnote: (footnoteNumber: number, originId: string) => void;
}

const PlanPriceDisplay: React.FC<PlanPriceDisplayProps> = ({
  plan,
  billing,
  isDarkCard,
  shouldReduceMotion,
  onJumpToFootnote,
}) => {
  const isFree = plan.monthlyPrice === 0;
  const targetMonthly =
    billing === 'annual' ? plan.annualMonthlyEquivalent : plan.monthlyPrice;
  const animatedMonthly = useAnimatedCurrency(targetMonthly, shouldReduceMotion);

  const spokenSummary = isFree
    ? `${formatPHPSpoken(0)}, free for ${plan.durationNote}.`
    : billing === 'annual'
      ? `${formatPHPSpoken(plan.annualMonthlyEquivalent)} per month, billed ${formatPHPSpoken(plan.annualPrice)} once a year (2 months free).`
      : `${formatPHPSpoken(plan.monthlyPrice)} per month, planned rate.`;

  const fnLinkClass = isDarkCard
    ? 'inline-flex items-center justify-center min-w-[20px] min-h-[20px] px-0.5 text-[11px] font-bold text-[#FDE68A] hover:text-white hover:underline rounded'
    : 'inline-flex items-center justify-center min-w-[20px] min-h-[20px] px-0.5 text-[11px] font-bold text-[#0077C8] hover:text-[#005a99] hover:underline rounded';

  return (
    <div
      className={`pt-5 border-t space-y-2.5 ${
        isDarkCard ? 'border-white/12' : 'border-slate-200/75'
      }`}
    >
      <div className="flex items-baseline gap-1.5 flex-wrap">
        <span className="sr-only">{spokenSummary}</span>
        <span
          aria-hidden="true"
          className={`text-[2.35rem] xl:text-[2.5rem] leading-none font-bold tracking-[-0.03em] tabular-nums ${
            isDarkCard ? 'text-white' : 'text-[#0B1528]'
          }`}
        >
          {formatPHP(animatedMonthly)}
        </span>
        {!isFree && (
          <span
            aria-hidden="true"
            className={`text-xs font-medium ${
              isDarkCard ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            / mo
          </span>
        )}
        <span className="inline-flex items-center gap-0.5 self-start -mt-0.5">
          {plan.priceFootnotes.map((fnNum, idx) => {
            const originId = `fn-ref-${plan.id}-price-${fnNum}`;
            return (
              <React.Fragment key={fnNum}>
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className={`text-[11px] ${isDarkCard ? 'text-slate-400' : 'text-slate-500'}`}
                  >
                    ,
                  </span>
                )}
                <a
                  id={originId}
                  href={`#fn-${fnNum}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onJumpToFootnote(fnNum, originId);
                  }}
                  aria-label={`Footnote ${fnNum} for ${plan.name} pricing`}
                  className={fnLinkClass}
                >
                  <sup>{fnNum}</sup>
                </a>
              </React.Fragment>
            );
          })}
        </span>
      </div>

      <div className="min-h-[44px] flex flex-col justify-start">
        {isFree ? (
          <div className="flex items-center gap-1 flex-wrap text-xs font-medium text-amber-800">
            <span>{plan.durationNote}</span>
            <a
              id={`fn-ref-${plan.id}-window-4`}
              href="#fn-4"
              onClick={(e) => {
                e.preventDefault();
                onJumpToFootnote(4, `fn-ref-${plan.id}-window-4`);
              }}
              aria-label="Footnote 4 for Free Pilot window"
              className={fnLinkClass}
            >
              <sup>4</sup>
            </a>
          </div>
        ) : billing === 'annual' ? (
          <div className="space-y-1">
            <div className="flex items-center flex-wrap gap-1.5 text-xs tabular-nums">
              <span className={isDarkCard ? 'text-slate-200 font-medium' : 'text-slate-700 font-medium'}>
                Planned rate · Billed {formatPHP(plan.annualPrice)}/yr
              </span>
              <span aria-hidden="true" className={isDarkCard ? 'text-white/30' : 'text-slate-300'}>
                ·
              </span>
              <span className={isDarkCard ? 'text-[#FDE68A] font-semibold' : 'text-[#0077C8] font-semibold'}>
                2 months free
              </span>
              <a
                id={`fn-ref-${plan.id}-annual-3`}
                href="#fn-3"
                onClick={(e) => {
                  e.preventDefault();
                  onJumpToFootnote(3, `fn-ref-${plan.id}-annual-3`);
                }}
                aria-label={`Footnote 3 for ${plan.name} annual billing`}
                className={fnLinkClass}
              >
                <sup>3</sup>
              </a>
            </div>
            {plan.effectiveRatePerFacility && (
              <p
                className={`text-[11px] font-medium tabular-nums ${
                  isDarkCard ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {formatPHP(plan.effectiveRatePerFacility)}/venue at {plan.maxFacilities}-venue cap
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-1">
            <p className={`text-xs font-medium ${isDarkCard ? 'text-[#FDE68A]' : 'text-amber-800'}`}>
              Planned rate · Free 60-day pilot available
            </p>
            {plan.effectiveRatePerFacility && (
              <p
                className={`text-[11px] font-medium tabular-nums ${
                  isDarkCard ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {formatPHP(plan.effectiveRatePerFacility)}/venue at {plan.maxFacilities}-venue cap
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const SaaSPricingMatrix: React.FC<SaaSPricingMatrixProps> = ({ showFaq = true }) => {
  const { navigate } = useRouter();
  const shouldReduceMotion = !!useReducedMotion();
  const [billing, setBilling] = useState<BillingInterval>('monthly');
  const [showPilotExclusions, setShowPilotExclusions] = useState<boolean>(false);
  const [compareCategory, setCompareCategory] = useState<string>('all');
  const [mobileTableOpen, setMobileTableOpen] = useState<boolean>(true);
  const [openFaqId, setOpenFaqId] = useState<string | null>(PRICING_FAQS[0]?.id ?? null);
  const [disclosuresOpen, setDisclosuresOpen] = useState<boolean>(false);
  const [highlightedFootnote, setHighlightedFootnote] = useState<number | null>(null);
  const [footnoteOriginMap, setFootnoteOriginMap] = useState<Record<number, string>>({});

  const monthlyRadioRef = useRef<HTMLButtonElement>(null);
  const annualRadioRef = useRef<HTMLButtonElement>(null);
  const radioGroupId = useId();
  const toggleThumbId = useId();
  const filterThumbId = useId();

  const visibleComparisonCategories = useMemo(() => {
    if (compareCategory === 'all') return COMPARISON_CATEGORIES;
    return COMPARISON_CATEGORIES.filter((c) => c.id === compareCategory);
  }, [compareCategory]);

  const scrollToElement = (elementId: string) => {
    const el = document.getElementById(elementId);
    if (!el) return;
    el.scrollIntoView({
      behavior: shouldReduceMotion ? 'auto' : 'smooth',
      block: 'center',
    });
    if (typeof (el as HTMLElement).focus === 'function') {
      if (!el.hasAttribute('tabindex') && el.tagName !== 'A' && el.tagName !== 'BUTTON') {
        el.setAttribute('tabindex', '-1');
      }
      (el as HTMLElement).focus({ preventScroll: true });
    }
  };

  const handleJumpToFootnote = (fnNum: number, originId: string) => {
    setFootnoteOriginMap((prev) => ({ ...prev, [fnNum]: originId }));
    setHighlightedFootnote(fnNum);
    setDisclosuresOpen(true);
    window.setTimeout(() => scrollToElement(`fn-${fnNum}`), 60);
  };

  const handleBackToPlan = (fnNum: number) => {
    const originId = footnoteOriginMap[fnNum] || 'pricing-cards';
    setHighlightedFootnote(null);
    scrollToElement(originId);
  };

  const handleToggleKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    current: BillingInterval
  ) => {
    if (
      e.key === 'ArrowRight' ||
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowDown' ||
      e.key === 'ArrowUp'
    ) {
      e.preventDefault();
      const next: BillingInterval = current === 'monthly' ? 'annual' : 'monthly';
      setBilling(next);
      if (next === 'monthly') {
        monthlyRadioRef.current?.focus();
      } else {
        annualRadioRef.current?.focus();
      }
    }
  };

  const renderComparisonCell = (
    planName: string,
    cell: ComparisonCellValue,
    rowId: string,
    planId: string,
    isPro: boolean
  ) => {
    const fnButton = cell.footnote ? (
      <a
        id={`fn-ref-table-${rowId}-${planId}`}
        href={`#fn-${cell.footnote}`}
        onClick={(e) => {
          e.preventDefault();
          handleJumpToFootnote(cell.footnote!, `fn-ref-table-${rowId}-${planId}`);
        }}
        aria-label={`Footnote ${cell.footnote} for ${planName}`}
        className="inline-flex items-center justify-center min-w-[20px] min-h-[20px] text-[11px] font-bold text-[#0077C8] hover:underline rounded"
      >
        <sup>{cell.footnote}</sup>
      </a>
    ) : null;

    if (cell.type === 'included') {
      return (
        <span className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#0B1528]">
          <span
            className={`w-5 h-5 rounded-full inline-flex items-center justify-center shrink-0 ${
              isPro ? 'bg-[#0077C8]/12 text-[#0077C8]' : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />
          </span>
          <span className="sr-only">{cell.label || 'Included'}</span>
          {fnButton}
        </span>
      );
    }

    if (cell.type === 'not-included') {
      return (
        <span className="inline-flex items-center justify-center gap-1 text-xs text-slate-400">
          <Minus className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
          <span className="sr-only">{cell.label || 'Not included'}</span>
          {fnButton}
        </span>
      );
    }

    return (
      <span
        className={`inline-flex items-center justify-center gap-0.5 text-xs tabular-nums ${
          isPro ? 'font-bold text-[#0077C8]' : 'font-semibold text-[#0B1528]'
        }`}
      >
        <span>{cell.text}</span>
        {fnButton}
      </span>
    );
  };

  return (
    <div className="space-y-14">
      {/* ASYMMETRIC ARCHITECTURAL HEADER + BILLING SWITCHER */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
        <div className="lg:col-span-7 space-y-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0077C8]">
            {BUSINESS_CONFIG.stage} · Institutional Pricing Matrix
          </p>
          <h2 className="text-[clamp(2rem,3.6vw,3.1rem)] font-bold text-[#0B1528] tracking-[-0.03em] leading-[1.06]">
            Transparent campus pricing,{' '}
            <span className="font-editorial italic font-normal text-[#0077C8]">
              built to scale.
            </span>
          </h2>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
            Planned monthly rates (Basic ₱1,500, Professional ₱3,000, Enterprise ₱6,000) designed for colleges and multi-campus university systems. Billing is not open yet—start with a free 60-day pilot.
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600 pt-1">
            <span className="font-medium text-amber-800">
              No online payments collected during pilot
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <a
              href={BUSINESS_CONFIG.supportMailto}
              className="font-semibold text-[#0077C8] hover:underline whitespace-nowrap"
            >
              {BUSINESS_CONFIG.supportEmailLabel}
            </a>
          </div>
        </div>

        {/* Sculpted Billing Interval Switcher */}
        <div className="lg:col-span-5 flex lg:justify-end">
          <div className="inline-flex flex-col items-start lg:items-end gap-2">
            <div
              role="radiogroup"
              aria-labelledby={radioGroupId}
              className="inline-flex p-1.5 bg-white rounded-2xl border border-slate-200/90 shadow-2xs gap-1"
            >
              <span id={radioGroupId} className="sr-only">
                Billing frequency
              </span>

              <button
                ref={monthlyRadioRef}
                type="button"
                role="radio"
                aria-checked={billing === 'monthly'}
                tabIndex={billing === 'monthly' ? 0 : -1}
                onClick={() => setBilling('monthly')}
                onKeyDown={(e) => handleToggleKeyDown(e, 'monthly')}
                className={`relative min-h-[40px] px-5 py-2 rounded-xl text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  billing === 'monthly'
                    ? 'text-white'
                    : 'text-slate-600 hover:text-[#0B1528]'
                }`}
              >
                {billing === 'monthly' && (
                  <motion.span
                    layoutId={`billing-thumb-${toggleThumbId}`}
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 460, damping: 34 }
                    }
                    aria-hidden="true"
                    className="absolute inset-0 bg-[#0B1528] rounded-xl"
                  />
                )}
                <span className="relative z-10">Monthly</span>
              </button>

              <button
                ref={annualRadioRef}
                type="button"
                role="radio"
                aria-checked={billing === 'annual'}
                tabIndex={billing === 'annual' ? 0 : -1}
                onClick={() => setBilling('annual')}
                onKeyDown={(e) => handleToggleKeyDown(e, 'annual')}
                className={`relative min-h-[40px] px-5 py-2 rounded-xl text-xs font-semibold transition-colors duration-150 cursor-pointer inline-flex items-center gap-2 whitespace-nowrap ${
                  billing === 'annual'
                    ? 'text-white'
                    : 'text-slate-600 hover:text-[#0B1528]'
                }`}
              >
                {billing === 'annual' && (
                  <motion.span
                    layoutId={`billing-thumb-${toggleThumbId}`}
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 460, damping: 34 }
                    }
                    aria-hidden="true"
                    className="absolute inset-0 bg-[#0B1528] rounded-xl"
                  />
                )}
                <span className="relative z-10">Annual</span>
                <span
                  className={`relative z-10 text-[11px] font-semibold ${
                    billing === 'annual' ? 'text-[#FDE68A]' : 'text-[#0077C8]'
                  }`}
                >
                  2 months free
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4 TIER CARDS GRID */}
      <div
        id="pricing-cards"
        tabIndex={-1}
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch focus:outline-none"
      >
        {PRICING_PLANS.map((plan, idx) => {
          const isPro = Boolean(plan.isHighlighted);
          const isPilot = plan.id === 'free-pilot';
          const isEnterprise = plan.id === 'enterprise';
          const headingId = `plan-title-${plan.id}`;

          const cardSurfaceClass = isPro
            ? 'bg-[#0B1528] text-white border border-[#1E3A63] shadow-[0_28px_60px_-24px_rgba(11,21,40,0.55)]'
            : isEnterprise
              ? 'bg-[#F3F5F9] text-[#0B1528] border border-slate-200/90 hover:border-slate-300'
              : isPilot
                ? 'bg-white/90 text-[#0B1528] border border-dashed border-slate-300 hover:border-slate-400'
                : 'bg-white text-[#0B1528] border border-slate-200/90 hover:border-slate-300 hover:shadow-[0_20px_44px_-28px_rgba(11,21,40,0.22)]';

          return (
            <motion.article
              key={plan.id}
              id={`plan-${plan.id}`}
              tabIndex={-1}
              aria-labelledby={headingId}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.12 }}
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : {
                      duration: 0.4,
                      delay: idx * 0.06,
                      ease: [0.16, 1, 0.3, 1],
                    }
              }
              className={`rounded-[24px] p-6 sm:p-7 flex flex-col justify-between transition-all duration-200 relative overflow-hidden focus:outline-none ${cardSurfaceClass}`}
            >
              {/* Subtle top architectural sheen on featured dark tier */}
              {isPro && (
                <>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#38BDF8]/80 to-transparent"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-24 -right-24 w-56 h-56 rounded-full bg-[#0077C8]/20 blur-3xl"
                  />
                </>
              )}

              <div className="relative z-10 space-y-5 flex-1 flex flex-col">
                {/* Plan Header */}
                <div className="space-y-2.5">
                  <p
                    className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${
                      isPro ? 'text-[#FDE68A]' : 'text-[#0077C8]'
                    }`}
                  >
                    {PLAN_KICKERS[plan.id]}
                  </p>
                  <h3
                    id={headingId}
                    className={`text-2xl font-bold tracking-[-0.02em] ${
                      isPro ? 'text-white' : 'text-[#0B1528]'
                    }`}
                  >
                    {plan.name}
                  </h3>
                  <p
                    className={`text-xs leading-relaxed min-h-[48px] ${
                      isPro ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {plan.description}
                  </p>
                </div>

                {/* Price Block */}
                <PlanPriceDisplay
                  plan={plan}
                  billing={billing}
                  isDarkCard={isPro}
                  shouldReduceMotion={shouldReduceMotion}
                  onJumpToFootnote={handleJumpToFootnote}
                />

                {/* Primary CTA */}
                <div>
                  <a
                    href="/request-demo"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/request-demo');
                    }}
                    aria-label={
                      isPilot
                        ? 'Join the free pilot — Free Pilot plan'
                        : `Request a demo for the ${plan.name} plan`
                    }
                    className={`group w-full min-h-[46px] py-3 px-4 rounded-xl text-xs font-semibold transition-all duration-150 flex items-center justify-between gap-2 cursor-pointer active:scale-[0.985] whitespace-nowrap ${
                      isPro
                        ? 'bg-[#0077C8] hover:bg-[#1086D8] text-white shadow-[0_12px_28px_-10px_rgba(0,119,200,0.75)]'
                        : isPilot
                          ? 'bg-[#0B1528] hover:bg-[#162744] text-white'
                          : 'bg-white hover:bg-[#0B1528] text-[#0B1528] hover:text-white border border-slate-300/90 hover:border-[#0B1528]'
                    }`}
                  >
                    <span>{plan.ctaLabel}</span>
                    <ArrowRight
                      className="w-4 h-4 shrink-0 group-hover:translate-x-0.5 transition-transform duration-150"
                      aria-hidden="true"
                    />
                  </a>
                </div>

                {/* Included Features */}
                <div
                  className={`pt-5 border-t flex-1 space-y-3 ${
                    isPro ? 'border-white/12' : 'border-slate-200/75'
                  }`}
                >
                  <p
                    className={`text-[11px] font-semibold uppercase tracking-[0.12em] ${
                      isPro ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    Included
                  </p>
                  <ul className="space-y-2.5 text-xs leading-snug">
                    {plan.included.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <span
                          className={`w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 mt-0.5 ${
                            isPro
                              ? 'bg-[#8CC63F]/20 text-[#8CC63F]'
                              : 'bg-[#0077C8]/10 text-[#0077C8]'
                          }`}
                        >
                          <Check className="w-2.5 h-2.5 stroke-[2.75]" aria-hidden="true" />
                        </span>
                        <span className={isPro ? 'text-slate-200' : 'text-slate-700'}>
                          {item}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {plan.notIncluded.length > 0 && (
                    <div className="pt-2">
                      <button
                        type="button"
                        aria-expanded={showPilotExclusions}
                        onClick={() => setShowPilotExclusions((v) => !v)}
                        className="text-[11px] font-semibold text-slate-500 hover:text-[#0077C8] inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>
                          {showPilotExclusions
                            ? 'Hide pilot exclusions'
                            : `View ${plan.notIncluded.length} excluded enterprise features`}
                        </span>
                        {showPilotExclusions ? (
                          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>

                      <AnimatePresence initial={false}>
                        {showPilotExclusions && (
                          <motion.ul
                            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
                            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
                            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
                            className="overflow-hidden space-y-1.5 text-xs leading-snug mt-2.5 pt-2.5 border-t border-slate-200/70"
                          >
                            {plan.notIncluded.map((item) => (
                              <li key={item} className="flex items-start gap-2">
                                <Minus
                                  className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400"
                                  aria-hidden="true"
                                />
                                <span className="text-slate-500">
                                  <span className="sr-only">Not included: </span>
                                  {item}
                                </span>
                              </li>
                            ))}
                          </motion.ul>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </div>
              </div>

              {/* Scope & Capacity Limits Footer */}
              <div
                className={`relative z-10 pt-4 mt-6 border-t space-y-1.5 ${
                  isPro ? 'border-white/12' : 'border-slate-200/75'
                }`}
              >
                {plan.limits.map((limit, limitIdx) => {
                  const primaryFn = plan.limitFootnotes[0];
                  const showRefOnFirst = limitIdx === 0 && primaryFn;
                  const originId = `fn-ref-${plan.id}-limit-${primaryFn}`;
                  return (
                    <p
                      key={limit}
                      className={`text-xs leading-relaxed ${
                        isPro ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {limit}
                      {showRefOnFirst && (
                        <a
                          id={originId}
                          href={`#fn-${primaryFn}`}
                          onClick={(e) => {
                            e.preventDefault();
                            handleJumpToFootnote(primaryFn, originId);
                          }}
                          aria-label={`Footnote ${primaryFn} for ${plan.name} limits`}
                          className={`inline-flex items-center justify-center min-w-[20px] min-h-[20px] ml-0.5 text-[11px] font-bold hover:underline rounded align-baseline ${
                            isPro ? 'text-[#FDE68A]' : 'text-[#0077C8]'
                          }`}
                        >
                          <sup>{primaryFn}</sup>
                        </a>
                      )}
                    </p>
                  );
                })}
              </div>
            </motion.article>
          );
        })}
      </div>

      {/* FILTERABLE ARCHITECTURAL COMPARISON MATRIX */}
      <section
        aria-labelledby="compare-plans-heading"
        className="bg-white rounded-[24px] border border-slate-200/90 overflow-hidden shadow-2xs"
      >
        {/* Matrix Header & Segmented Filter */}
        <div className="p-6 sm:p-8 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1">
            <h3
              id="compare-plans-heading"
              className="text-xl sm:text-2xl font-bold text-[#0B1528] tracking-[-0.02em]"
            >
              Compare plans by capability
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Filter by operational domain or inspect all planned campus capabilities side by side.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter comparison categories"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100/90 rounded-xl border border-slate-200/70"
          >
            {[
              { id: 'all', label: 'All capabilities' },
              ...COMPARISON_CATEGORIES.map((c) => ({ id: c.id, label: c.title })),
            ].map((filter) => {
              const active = compareCategory === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCompareCategory(filter.id)}
                  className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    active ? 'text-[#0B1528]' : 'text-slate-600 hover:text-[#0B1528]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={`compare-filter-${filterThumbId}`}
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 460, damping: 34 }
                      }
                      aria-hidden="true"
                      className="absolute inset-0 bg-white rounded-lg shadow-2xs border border-slate-200/80"
                    />
                  )}
                  <span className="relative z-10">{filter.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mobile Table Toggle */}
        <div className="p-4 sm:hidden border-b border-slate-100">
          <button
            type="button"
            aria-expanded={mobileTableOpen}
            aria-controls="compare-plans-table-wrap"
            onClick={() => setMobileTableOpen((v) => !v)}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B1528] hover:bg-slate-100 cursor-pointer"
          >
            <span>{mobileTableOpen ? 'Hide comparison matrix' : 'Show comparison matrix'}</span>
            {mobileTableOpen ? (
              <ChevronUp className="w-4 h-4 text-[#0077C8]" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#0077C8]" aria-hidden="true" />
            )}
          </button>
        </div>

        <div
          id="compare-plans-table-wrap"
          className={`${mobileTableOpen ? 'block' : 'hidden'} sm:block overflow-x-auto sm:overflow-visible`}
        >
          <table className="w-full min-w-[700px] text-xs text-left border-collapse">
            <thead className="sm:sticky sm:top-[68px] sm:z-20 bg-white/95 sm:backdrop-blur-md">
              <tr className="border-b border-slate-200 text-slate-600">
                <th
                  scope="col"
                  className="py-4 px-6 font-semibold text-[11px] uppercase tracking-[0.12em] text-slate-500 sticky left-0 z-10 bg-white sm:bg-transparent min-w-[240px]"
                >
                  Capability
                </th>
                {PRICING_PLANS.map((plan) => (
                  <th
                    key={plan.id}
                    scope="col"
                    className={`py-4 px-4 text-center min-w-[125px] ${
                      plan.isHighlighted
                        ? 'bg-[#0077C8]/[0.05] text-[#0077C8]'
                        : 'text-[#0B1528]'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold tracking-tight">{plan.name}</div>
                      <div className="text-[11px] font-medium text-slate-500 tabular-nums">
                        {plan.monthlyPrice === 0
                          ? `${formatPHP(0)} · 60-day pilot`
                          : `${formatPHP(
                              billing === 'annual'
                                ? plan.annualMonthlyEquivalent
                                : plan.monthlyPrice
                            )} / mo · Planned`}
                      </div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {visibleComparisonCategories.map((category) => (
                <React.Fragment key={category.id}>
                  <tr className="bg-[#FAF9F6]">
                    <th
                      scope="colgroup"
                      colSpan={5}
                      className="py-2.5 px-6 font-semibold text-[#0B1528] uppercase tracking-[0.12em] text-[10px]"
                    >
                      {category.title}
                    </th>
                  </tr>
                  {category.rows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                      <th
                        scope="row"
                        className="py-3.5 px-6 font-medium text-slate-700 sticky left-0 bg-white z-10"
                      >
                        <span>{row.feature}</span>
                        {row.footnote && (
                          <a
                            id={`fn-ref-table-row-${row.id}`}
                            href={`#fn-${row.footnote}`}
                            onClick={(e) => {
                              e.preventDefault();
                              handleJumpToFootnote(
                                row.footnote!,
                                `fn-ref-table-row-${row.id}`
                              );
                            }}
                            aria-label={`Footnote ${row.footnote} for ${row.feature}`}
                            className="inline-flex items-center justify-center min-w-[20px] min-h-[20px] ml-0.5 text-[11px] font-bold text-[#0077C8] hover:underline rounded"
                          >
                            <sup>{row.footnote}</sup>
                          </a>
                        )}
                      </th>
                      {PRICING_PLANS.map((plan) => (
                        <td
                          key={plan.id}
                          className={`py-3.5 px-4 text-center ${
                            plan.isHighlighted ? 'bg-[#0077C8]/[0.035]' : ''
                          }`}
                        >
                          {renderComparisonCell(
                            plan.name,
                            row.values[plan.id],
                            row.id,
                            plan.id,
                            Boolean(plan.isHighlighted)
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Compact Billing & Pilot FAQ (when enabled) */}
      {showFaq && (
        <section
          aria-labelledby="pricing-faq-heading"
          className="bg-white rounded-[24px] border border-slate-200/90 p-6 sm:p-8 shadow-2xs space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h3 id="pricing-faq-heading" className="text-lg sm:text-xl font-bold text-[#0B1528]">
                Billing &amp; Pilot Clarifications
              </h3>
              <p className="text-xs text-slate-600">
                Everything regarding planned PHP rates, RA 10173 privacy alignment, and zero-cost campus pilots.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(BUSINESS_CONFIG.legalRoutes.privacy)}
              className="text-xs font-semibold text-[#0077C8] hover:underline text-left sm:text-right cursor-pointer"
            >
              Data Privacy Act (RA 10173) Notice →
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {PRICING_FAQS.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id} className="py-3.5 first:pt-1 last:pb-1">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    className="w-full min-h-[38px] flex items-center justify-between gap-4 text-left font-semibold text-[#0B1528] text-xs sm:text-sm hover:text-[#0077C8] transition-colors cursor-pointer"
                  >
                    <span>{faq.question}</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#0077C8] shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                    )}
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        key={`${faq.id}-body`}
                        initial={
                          shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }
                        }
                        animate={
                          shouldReduceMotion ? { opacity: 1 } : { opacity: 1, height: 'auto' }
                        }
                        exit={
                          shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }
                        }
                        transition={
                          shouldReduceMotion
                            ? { duration: 0 }
                            : { duration: 0.22, ease: [0.16, 1, 0.3, 1] }
                        }
                        className="overflow-hidden"
                      >
                        <div className="text-xs sm:text-sm text-slate-600 pt-2 leading-relaxed space-y-2">
                          <p>{faq.answer}</p>
                          {faq.includePolicyLinks && (
                            <div className="flex flex-wrap items-center gap-4 pt-1">
                              <a
                                href={BUSINESS_CONFIG.legalRoutes.privacy}
                                onClick={(e) => {
                                  e.preventDefault();
                                  navigate(BUSINESS_CONFIG.legalRoutes.privacy);
                                }}
                                className="inline-flex items-center min-h-[24px] text-xs font-semibold text-[#0077C8] underline hover:text-[#005a99]"
                              >
                                Read Privacy Policy
                              </a>
                              <a
                                href={BUSINESS_CONFIG.legalRoutes.refunds}
                                onClick={(e) => {
                                  e.preventDefault();
                                  navigate(BUSINESS_CONFIG.legalRoutes.refunds);
                                }}
                                className="inline-flex items-center min-h-[24px] text-xs font-semibold text-[#0077C8] underline hover:text-[#005a99]"
                              >
                                Read Refund &amp; Cancellation Policy
                              </a>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Expandable Billing Disclosures & Footnotes */}
      <footer
        aria-labelledby="pricing-footnotes-heading"
        className="pt-5 border-t border-slate-200/80 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <h3
              id="pricing-footnotes-heading"
              className="font-semibold uppercase tracking-[0.12em] text-[#0B1528]"
            >
              Notes &amp; billing disclosures ({PRICING_FOOTNOTES.length})
            </h3>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-slate-500">
              Last reviewed {PRICING_LAST_REVIEWED}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => navigate(BUSINESS_CONFIG.legalRoutes.privacy)}
              className="text-xs font-medium text-slate-600 hover:text-[#0077C8] hover:underline cursor-pointer"
            >
              RA 10173 Privacy Notice
            </button>
            <button
              type="button"
              aria-expanded={disclosuresOpen}
              onClick={() => setDisclosuresOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0077C8] hover:underline cursor-pointer"
            >
              <span>{disclosuresOpen ? 'Hide disclosures' : 'Read billing disclosures'}</span>
              {disclosuresOpen ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {disclosuresOpen && (
            <motion.ol
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
              animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden space-y-2.5 text-[13px] leading-[1.55] text-slate-600 list-decimal pl-5 pt-2"
            >
              {PRICING_FOOTNOTES.map((note) => {
                const isHighlighted = highlightedFootnote === note.number;
                return (
                  <li
                    key={note.id}
                    id={note.id}
                    tabIndex={-1}
                    className={`rounded-lg px-2 py-1 -mx-2 transition-colors focus:outline-none ${
                      isHighlighted
                        ? 'bg-blue-50 ring-2 ring-[#0077C8]/40 text-[#0B1528]'
                        : ''
                    }`}
                  >
                    <span>{note.text}</span>
                    {note.refundLink && (
                      <>
                        {' '}
                        <a
                          href={BUSINESS_CONFIG.legalRoutes.refunds}
                          onClick={(e) => {
                            e.preventDefault();
                            navigate(BUSINESS_CONFIG.legalRoutes.refunds);
                          }}
                          className="font-semibold text-[#0077C8] underline hover:text-[#005a99]"
                        >
                          Refund &amp; Cancellation Policy
                        </a>
                        .
                      </>
                    )}{' '}
                    <a
                      href={`#${footnoteOriginMap[note.number] || 'pricing-cards'}`}
                      onClick={(e) => {
                        e.preventDefault();
                        handleBackToPlan(note.number);
                      }}
                      aria-label={`Back to plan from footnote ${note.number}`}
                      className="inline-flex items-center gap-1 min-h-[24px] px-1.5 ml-1 font-semibold text-[#0077C8] hover:text-[#005a99] underline rounded"
                    >
                      <CornerUpLeft className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Back to plan</span>
                    </a>
                  </li>
                );
              })}
            </motion.ol>
          )}
        </AnimatePresence>
      </footer>
    </div>
  );
};
