import React, { useState } from 'react';
import {
  HelpCircle,
  Pause,
  Play,
  ArrowRight,
  CalendarCheck2,
  Users,
  FileCheck2,
  SlidersHorizontal,
  Building2,
} from 'lucide-react';
import { useReducedMotion } from 'motion/react';

export type FaqIconKey = 'calendar' | 'users' | 'permit' | 'sliders' | 'building' | 'help';

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  topic?: string;
  icon?: FaqIconKey;
}

export interface FaqRow {
  id: string;
  speed?: string;
  direction?: 'left' | 'right';
  faqItems: FaqItem[];
}

export interface FaqSectionData {
  eyebrow?: string;
  mainTitle: string;
  mainSubtitle: string;
  rows: FaqRow[];
  ctaLabel?: string;
}

const FAQ_ICONS: Record<FaqIconKey, React.ReactNode> = {
  calendar: <CalendarCheck2 className="w-4 h-4" aria-hidden="true" />,
  users: <Users className="w-4 h-4" aria-hidden="true" />,
  permit: <FileCheck2 className="w-4 h-4" aria-hidden="true" />,
  sliders: <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />,
  building: <Building2 className="w-4 h-4" aria-hidden="true" />,
  help: <HelpCircle className="w-4 h-4" aria-hidden="true" />,
};

/**
 * FaqCard
 * Reusable editorial card for a single FAQ item styled to match SmartSpace.
 */
export const FaqCard: React.FC<{
  question: string;
  answer: string;
  topic?: string;
  icon?: FaqIconKey;
}> = ({ question, answer, topic, icon = 'help' }) => {
  return (
    <article className="flex flex-col justify-between gap-4 p-6 sm:p-7 bg-white rounded-2xl border border-slate-200/90 shadow-sm hover:shadow-xl hover:border-[#0077C8]/40 transition-all duration-300 w-[21rem] sm:w-[25rem] flex-shrink-0 faq-card">
      <div className="space-y-3.5">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-blue-50 text-[#0077C8] border border-blue-100 flex items-center justify-center shrink-0">
            {FAQ_ICONS[icon]}
          </span>
          {topic && (
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0077C8]">
              {topic}
            </span>
          )}
        </div>
        <h3 className="text-base sm:text-lg font-extrabold text-[#0B1528] leading-snug faq-title">
          {question}
        </h3>
      </div>
      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-normal faq-answer">
        {answer}
      </p>
    </article>
  );
};

/**
 * HorizontalScroller
 * Wraps FAQ cards in a seamless dual-track infinite marquee loop that pauses on hover.
 */
export const HorizontalScroller: React.FC<{
  children: React.ReactNode;
  speed?: string;
  direction?: 'left' | 'right';
  paused?: boolean;
}> = ({ children, speed = '48s', direction = 'left', paused = false }) => {
  const animationClass =
    direction === 'right' ? 'animate-scroll-horizontal-reverse' : 'animate-scroll-horizontal';

  const style = {
    '--scroll-duration': speed,
    animationPlayState: paused ? 'paused' : undefined,
  } as React.CSSProperties;

  return (
    <div className="w-full overflow-hidden group/scroller relative scroller-mask py-2">
      <div
        className={`flex w-max ${animationClass} group-hover/scroller:[animation-play-state:paused]`}
        style={style}
      >
        <div className="flex items-stretch flex-shrink-0 gap-6 pr-6">{children}</div>
        <div className="flex items-stretch flex-shrink-0 gap-6 pr-6" aria-hidden="true">
          {children}
        </div>
      </div>
    </div>
  );
};

/**
 * FaqSection
 * Assembles eyebrow, title, subtitle, motion controls, and dual horizontal scrolling FAQ rows.
 * Automatically degrades to a static responsive grid when prefers-reduced-motion is active.
 */
export const FaqSection: React.FC<{
  data: FaqSectionData;
  onContactClick?: () => void;
}> = ({ data, onContactClick }) => {
  const [isPaused, setIsPaused] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  // Deduplicate unique items for the static reduced-motion grid
  const uniqueItems = React.useMemo(() => {
    const seen = new Set<string>();
    const items: FaqItem[] = [];
    for (const row of data.rows) {
      for (const item of row.faqItems) {
        if (!seen.has(item.question)) {
          seen.add(item.question);
          items.push(item);
        }
      }
    }
    return items;
  }, [data.rows]);

  return (
    <div className="relative flex flex-col items-center gap-10 sm:gap-12 w-full">
      <div className="flex flex-col items-center gap-4 text-center z-10 max-w-3xl px-4 sm:px-6 lg:px-8">
        {data.eyebrow && (
          <p
            className="text-xs font-extrabold uppercase tracking-widest text-[#0077C8]"
            style={
              shouldReduceMotion
                ? undefined
                : { opacity: 0, animation: 'fadeInUp 0.6s ease-out 0.1s forwards' }
            }
          >
            {data.eyebrow}
          </p>
        )}
        <h2
          className="text-3xl sm:text-5xl font-black text-slate-950 tracking-tight leading-tight"
          style={
            shouldReduceMotion
              ? undefined
              : { opacity: 0, animation: 'fadeInUp 0.7s ease-out 0.2s forwards' }
          }
        >
          {data.mainTitle}
        </h2>
        <p
          className="text-sm sm:text-base text-slate-600 leading-relaxed font-normal max-w-2xl"
          style={
            shouldReduceMotion
              ? undefined
              : { opacity: 0, animation: 'fadeInUp 0.7s ease-out 0.35s forwards' }
          }
        >
          {data.mainSubtitle}
        </p>
      </div>

      {shouldReduceMotion ? (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 w-full">
          {uniqueItems.map((item) => (
            <div key={item.id} className="flex">
              <FaqCard
                question={item.question}
                answer={item.answer}
                topic={item.topic}
                icon={item.icon}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-5 z-10 w-full max-w-[1600px] mx-auto px-2 sm:px-6">
          {data.rows.map((row) => (
            <HorizontalScroller
              key={row.id}
              speed={row.speed}
              direction={row.direction}
              paused={isPaused}
            >
              {row.faqItems.map((item) => (
                <FaqCard
                  key={item.id}
                  question={item.question}
                  answer={item.answer}
                  topic={item.topic}
                  icon={item.icon}
                />
              ))}
            </HorizontalScroller>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-4 px-4 z-10">
        {!shouldReduceMotion && (
          <button
            type="button"
            onClick={() => setIsPaused((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
            aria-pressed={isPaused}
          >
            {isPaused ? (
              <>
                <Play className="w-3.5 h-3.5 text-[#0077C8]" aria-hidden="true" />
                Resume scrolling
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5 text-[#0077C8]" aria-hidden="true" />
                Pause to read
              </>
            )}
          </button>
        )}

        {onContactClick && (
          <button
            type="button"
            onClick={onContactClick}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0077C8] hover:bg-[#005fa3] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            <span>{data.ctaLabel || 'Request institutional walkthrough'}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};

export default FaqSection;
