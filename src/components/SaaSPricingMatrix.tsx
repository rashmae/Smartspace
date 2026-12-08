import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  X,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  CornerUpLeft,
  Info,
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
    ? 'inline-flex items-center justify-center min-w-[22px] min-h-[22px] px-1 text-[11px] font-bold text-[#FDB813] hover:text-amber-300 hover:underline rounded'
    : 'inline-flex items-center justify-center min-w-[22px] min-h-[22px] px-1 text-[11px] font-bold text-[#0077C8] hover:text-[#005a99] hover:underline rounded';

  return (
    <div className={`pt-4 border-t ${isDarkCard ? 'border-slate-800' : 'border-slate-100'} space-y-2`}>
      <div className="flex items-baseline gap-1.5 flex-wrap">
        <span className="sr-only">{spokenSummary}</span>
        <span
          aria-hidden="true"
          className={`text-4xl leading-none font-black tracking-tight tabular-nums ${
            isDarkCard ? 'text-white' : 'text-[#0B1528]'
          }`}
        >
          {formatPHP(animatedMonthly)}
        </span>
        {!isFree && (
          <span
            aria-hidden="true"
            className={`text-xs font-semibold ${
              isDarkCard ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            / month
          </span>
        )}
        <span className="inline-flex items-center gap-0.5 self-start">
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

      <div className="min-h-[42px] flex flex-col justify-start">
        {isFree ? (
          <div className="flex items-center gap-1 flex-wrap text-xs font-semibold text-amber-800">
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
            <div className="flex items-center flex-wrap gap-1.5 text-xs">
              <span className={isDarkCard ? 'text-slate-200 font-medium' : 'text-slate-700 font-medium'}>
                Billed {formatPHP(plan.annualPrice)} / yr
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                  isDarkCard
                    ? 'bg-[#FDB813] text-[#0B1528]'
                    : 'bg-blue-50 text-[#0077C8] border border-blue-200'
                }`}
              >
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
              <p className={`text-[11px] font-medium ${isDarkCard ? 'text-[#FDB813]' : 'text-slate-600'}`}>
                {formatPHP(plan.effectiveRatePerFacility)}/venue at {plan.maxFacilities}-venue cap
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-1">
            <p className={`text-xs font-medium ${isDarkCard ? 'text-[#FDB813]' : 'text-amber-800'}`}>
              Planned monthly rate · Billing not open yet
            </p>
            {plan.effectiveRatePerFacility && (
              <p className={`text-[11px] font-medium ${isDarkCard ? 'text-slate-300' : 'text-slate-600'}`}>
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
  const [billing, setBilling] = useState<BillingInterval>('annual');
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
        className="inline-flex items-center justify-center min-w-[24px] min-h-[24px] text-[11px] font-bold text-[#0077C8] hover:underline rounded"
      >
        <sup>{cell.footnote}</sup>
      </a>
    ) : null;

    if (cell.type === 'included') {
      return (
        <span className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800">
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${isPro ? 'text-[#0077C8]' : 'text-[#3f7d0a]'}`}
            aria-hidden="true"
          />
          <span>{cell.label || 'Included'}</span>
          {fnButton}
        </span>
      );
    }

    if (cell.type === 'not-included') {
      return (
        <span className="inline-flex items-center justify-center gap-1.5 text-xs text-slate-500">
          <X className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
          <span>{cell.label || 'Not included'}</span>
          {fnButton}
        </span>
      );
    }

    return (
      <span
        className={`inline-flex items-center justify-center gap-0.5 text-xs ${
          isPro ? 'font-bold text-[#0077C8]' : 'font-semibold text-slate-800'
        }`}
      >
        <span>{cell.text}</span>
        {fnButton}
      </span>
    );
  };

  return (
    <div className="space-y-12">
      {/* Header + Billing Toggle */}
      <div className="text-center max-w-3xl mx-auto space-y-5">
        <p className="text-xs font-extrabold uppercase tracking-widest text-[#0077C8]">
          {BUSINESS_CONFIG.stage} · Planned Institutional Pricing
        </p>
        <h2 className="text-3xl sm:text-5xl font-black text-slate-950 tracking-tight leading-tight">
          Simple Pricing for Campus Facilities
        </h2>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed font-normal">
          Transparent planned Philippine Peso (PHP) tiers for colleges and universities. Billing is not open yet—join the free 60-day pilot to evaluate SmartSpace on campus.
        </p>

        {/* Explicit Pilot Notice + Direct Support Link */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <div className="inline-flex items-center gap-2 bg-amber-50 px-4 py-2 rounded-xl border border-amber-200 text-xs font-semibold text-amber-900">
            <Info className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
            <span>Free 60-day pilot · No online payments accepted yet</span>
          </div>
          <a
            href={BUSINESS_CONFIG.supportMailto}
            className="inline-flex items-center gap-2 bg-white px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-[#0077C8] hover:border-[#0077C8] hover:bg-blue-50 transition-colors"
          >
            <span>{BUSINESS_CONFIG.supportEmailLabel}</span>
          </a>
        </div>

        {/* Monthly / Annual Segmented Radiogroup Toggle */}
        <div className="pt-2 flex flex-col items-center gap-2">
          <div
            role="radiogroup"
            aria-labelledby={radioGroupId}
            className="inline-flex p-1.5 bg-white rounded-2xl border border-slate-200 gap-1 shadow-xs"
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
              className={`relative min-h-[40px] px-5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                billing === 'monthly'
                  ? 'text-slate-950'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {billing === 'monthly' && (
                <motion.span
                  layoutId={`billing-thumb-${toggleThumbId}`}
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 420, damping: 32 }
                  }
                  aria-hidden="true"
                  className="absolute inset-0 bg-slate-100 rounded-xl border border-slate-200/80"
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
              className={`relative min-h-[40px] px-5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-2 ${
                billing === 'annual'
                  ? 'text-slate-950'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {billing === 'annual' && (
                <motion.span
                  layoutId={`billing-thumb-${toggleThumbId}`}
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 420, damping: 32 }
                  }
                  aria-hidden="true"
                  className="absolute inset-0 bg-slate-100 rounded-xl border border-slate-200/80"
                />
              )}
              <span className="relative z-10">Annual</span>
              <span className="relative z-10 px-2 py-0.5 rounded-md bg-[#0077C8] text-white text-[10px] font-bold">
                2 months free
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Plan Cards Grid */}
      <div
        id="pricing-cards"
        tabIndex={-1}
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch focus:outline-none"
      >
        {PRICING_PLANS.map((plan, idx) => {
          const isPro = Boolean(plan.isHighlighted);
          const headingId = `plan-title-${plan.id}`;

          return (
            <motion.article
              key={plan.id}
              id={`plan-${plan.id}`}
              tabIndex={-1}
              aria-labelledby={headingId}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 28 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.12 }}
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : {
                      duration: 0.45,
                      delay: idx * 0.08,
                      ease: [0.16, 1, 0.3, 1],
                    }
              }
              className={`rounded-3xl p-6 sm:p-7 flex flex-col justify-between transition-all duration-300 relative focus:outline-none ${
                isPro
                  ? 'bg-[#0B1528] text-white border-2 border-[#0077C8] shadow-2xl'
                  : 'bg-white text-slate-900 border border-slate-200 shadow-xs hover:shadow-md hover:-translate-y-0.5'
              }`}
            >
              {plan.highlightLabel && (
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-[#0077C8] text-white">
                    {plan.highlightLabel}
                  </span>
                </div>
              )}

              <div className="space-y-5 flex-1">
                <div>
                  <h3
                    id={headingId}
                    className={`text-xl font-black tracking-tight ${
                      isPro ? 'text-white' : 'text-[#0B1528]'
                    }`}
                  >
                    {plan.name}
                  </h3>
                  <p
                    className={`text-xs mt-2 leading-relaxed min-h-[38px] ${
                      isPro ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {plan.description}
                  </p>
                </div>

                <PlanPriceDisplay
                  plan={plan}
                  billing={billing}
                  isDarkCard={isPro}
                  shouldReduceMotion={shouldReduceMotion}
                  onJumpToFootnote={handleJumpToFootnote}
                />

                <div>
                  <a
                    href="/request-demo"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/request-demo');
                    }}
                    aria-label={
                      plan.id === 'free-pilot'
                        ? 'Join the free pilot — Free Pilot plan'
                        : `Request a demo for the ${plan.name} plan`
                    }
                    className={`w-full min-h-[44px] py-3 px-4 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98 ${
                      isPro
                        ? 'bg-[#0077C8] hover:bg-[#0060a3] text-white shadow-blue-900/30'
                        : 'bg-slate-900 hover:bg-[#0B1528] text-white'
                    }`}
                  >
                    <span>{plan.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </a>
                </div>

                <div className={`pt-4 border-t ${isPro ? 'border-slate-800' : 'border-slate-100'} space-y-3`}>
                  <p
                    className={`text-[11px] font-bold uppercase tracking-wider ${
                      isPro ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    Includes
                  </p>
                  <ul className="space-y-2.5 text-xs leading-snug">
                    {plan.included.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            isPro ? 'text-[#8CC63F]' : 'text-[#0077C8]'
                          }`}
                          aria-hidden="true"
                        />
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
                        className="text-[11px] font-bold text-slate-500 hover:text-[#0077C8] inline-flex items-center gap-1 cursor-pointer"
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
                      {showPilotExclusions && (
                        <ul className="space-y-1.5 text-xs leading-snug mt-2.5 pt-2.5 border-t border-slate-100">
                          {plan.notIncluded.map((item) => (
                            <li key={item} className="flex items-start gap-2">
                              <X
                                className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400"
                                aria-hidden="true"
                              />
                              <span className="text-slate-500">
                                <span className="sr-only">Not included: </span>
                                {item}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div
                className={`pt-5 mt-6 border-t space-y-1.5 ${
                  isPro ? 'border-slate-800' : 'border-slate-100'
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
                          className={`inline-flex items-center justify-center min-w-[22px] min-h-[22px] ml-0.5 text-[11px] font-bold hover:underline rounded align-baseline ${
                            isPro ? 'text-[#FDB813]' : 'text-[#0077C8]'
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

      {/* Filterable Side-by-Side Comparison Matrix */}
      <section
        aria-labelledby="compare-plans-heading"
        className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3
              id="compare-plans-heading"
              className="text-xl sm:text-2xl font-black text-slate-950 tracking-tight"
            >
              Compare plans by capability
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Filter by category or inspect every planned institutional capability side-by-side.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'All capabilities' },
              ...COMPARISON_CATEGORIES.map((c) => ({ id: c.id, label: c.title })),
            ].map((filter) => (
              <button
                key={filter.id}
                type="button"
                onClick={() => setCompareCategory(filter.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  compareCategory === filter.id
                    ? 'bg-[#0B1528] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          aria-expanded={mobileTableOpen}
          aria-controls="compare-plans-table-wrap"
          onClick={() => setMobileTableOpen((v) => !v)}
          className="sm:hidden w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-900 hover:bg-slate-100 cursor-pointer"
        >
          <span>{mobileTableOpen ? 'Hide comparison table' : 'Show comparison table'}</span>
          {mobileTableOpen ? (
            <ChevronUp className="w-4 h-4 text-[#0077C8]" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#0077C8]" aria-hidden="true" />
          )}
        </button>

        <div
          id="compare-plans-table-wrap"
          className={`${mobileTableOpen ? 'block' : 'hidden'} sm:block overflow-x-auto sm:overflow-visible`}
        >
          <table className="w-full min-w-[680px] text-xs text-left border-collapse">
            <thead className="sm:sticky sm:top-[68px] sm:z-20 bg-white/95 sm:backdrop-blur-md">
              <tr className="border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
                <th
                  scope="col"
                  className="py-3.5 px-4 font-bold text-slate-800 sticky left-0 z-10 bg-white sm:bg-transparent min-w-[220px]"
                >
                  Capability
                </th>
                {PRICING_PLANS.map((plan) => (
                  <th
                    key={plan.id}
                    scope="col"
                    className={`py-3.5 px-4 text-center font-bold min-w-[115px] ${
                      plan.isHighlighted
                        ? 'text-[#0077C8] bg-blue-50/40 rounded-t-xl'
                        : 'text-slate-800'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div>{plan.name}</div>
                      <div className="text-[11px] font-semibold normal-case text-slate-600 tabular-nums">
                        {plan.monthlyPrice === 0
                          ? `${formatPHP(0)} / 60d`
                          : `${formatPHP(
                              billing === 'annual'
                                ? plan.annualMonthlyEquivalent
                                : plan.monthlyPrice
                            )}/mo`}
                      </div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {visibleComparisonCategories.map((category) => (
                <React.Fragment key={category.id}>
                  <tr className="bg-slate-50/90">
                    <th
                      scope="colgroup"
                      colSpan={5}
                      className="py-2.5 px-4 font-black text-slate-800 uppercase tracking-wider text-[10px]"
                    >
                      {category.title}
                    </th>
                  </tr>
                  {category.rows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/60 transition-colors">
                      <th
                        scope="row"
                        className="py-3.5 px-4 font-medium text-slate-800 sticky left-0 bg-white z-10"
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
                            className="inline-flex items-center justify-center min-w-[22px] min-h-[22px] ml-0.5 text-[11px] font-bold text-[#0077C8] hover:underline rounded"
                          >
                            <sup>{row.footnote}</sup>
                          </a>
                        )}
                      </th>
                      {PRICING_PLANS.map((plan) => (
                        <td
                          key={plan.id}
                          className={`py-3.5 px-4 text-center ${
                            plan.isHighlighted ? 'bg-blue-50/30' : ''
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

      {/* Compact Billing & Pilot FAQ */}
      {showFaq && (
        <section
          aria-labelledby="pricing-faq-heading"
          className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h3 id="pricing-faq-heading" className="text-lg sm:text-xl font-black text-slate-950">
                Billing &amp; Pilot Clarifications
              </h3>
              <p className="text-xs text-slate-600">
                Everything regarding planned PHP rates, RA 10173 privacy alignment, and zero-cost campus pilots.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(BUSINESS_CONFIG.legalRoutes.privacy)}
              className="text-xs font-bold text-[#0077C8] hover:underline text-left sm:text-right cursor-pointer"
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
                    className="w-full min-h-[38px] flex items-center justify-between gap-4 text-left font-bold text-slate-900 text-xs sm:text-sm hover:text-[#0077C8] transition-colors cursor-pointer"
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
                                className="inline-flex items-center min-h-[24px] text-xs font-bold text-[#0077C8] underline hover:text-[#005a99]"
                              >
                                Read Privacy Policy
                              </a>
                              <a
                                href={BUSINESS_CONFIG.legalRoutes.refunds}
                                onClick={(e) => {
                                  e.preventDefault();
                                  navigate(BUSINESS_CONFIG.legalRoutes.refunds);
                                }}
                                className="inline-flex items-center min-h-[24px] text-xs font-bold text-[#0077C8] underline hover:text-[#005a99]"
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
        className="pt-4 border-t border-slate-200 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3
              id="pricing-footnotes-heading"
              className="text-xs font-extrabold uppercase tracking-wider text-slate-700"
            >
              Notes and billing disclosures ({PRICING_FOOTNOTES.length})
            </h3>
            <span className="text-xs text-slate-500">
              Pricing last reviewed: {PRICING_LAST_REVIEWED}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => navigate(BUSINESS_CONFIG.legalRoutes.privacy)}
              className="text-xs font-semibold text-slate-600 hover:text-[#0077C8] hover:underline cursor-pointer"
            >
              RA 10173 Privacy Notice
            </button>
            <button
              type="button"
              aria-expanded={disclosuresOpen}
              onClick={() => setDisclosuresOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0077C8] hover:underline cursor-pointer"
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

        {disclosuresOpen && (
          <ol className="space-y-2.5 text-[13px] leading-[1.5] text-slate-600 list-decimal pl-5 pt-2">
            {PRICING_FOOTNOTES.map((note) => {
              const isHighlighted = highlightedFootnote === note.number;
              return (
                <li
                  key={note.id}
                  id={note.id}
                  tabIndex={-1}
                  className={`rounded-lg px-2 py-1 -mx-2 transition-colors focus:outline-none ${
                    isHighlighted
                      ? 'bg-blue-50 ring-2 ring-[#0077C8]/40 text-slate-950'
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
          </ol>
        )}
      </footer>
    </div>
  );
};
