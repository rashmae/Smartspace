import * as React from 'react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import { cn } from '../../../lib/utils';

export interface TimelineEntry {
  step?: string;
  title: string;
  description: string;
  date: string;
  image: string;
  imageAlt?: string;
}

interface TimelineProps {
  items: TimelineEntry[];
  className?: string;
}

export const Timeline: React.FC<TimelineProps> = ({ items, className }) => {
  const shouldReduceMotion = useReducedMotion();
  const trackRef = React.useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start 65%', 'end 75%'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 30,
    restDelta: 0.001,
  });
  const beamHeight = useTransform(smoothProgress, [0, 1], ['0%', '100%']);

  return (
    <div className={cn('bg-white px-6 md:px-10 lg:px-16 py-8 md:py-12', className)}>
      <div ref={trackRef} className="relative">
        {/* Continuous vertical architectural spine: left rail on mobile, dead-center on desktop */}
        <div
          aria-hidden="true"
          className="absolute left-2 md:left-1/2 md:-translate-x-1/2 top-4 bottom-4 w-px bg-border"
        >
          {!shouldReduceMotion && (
            <motion.div
              style={{ height: beamHeight }}
              className="w-full bg-gradient-to-b from-[#0077C8] via-[#0077C8] to-[#8CC63F] origin-top"
            />
          )}
        </div>

        <div className="divide-y divide-border/60">
          {items.map((item, idx) => {
            const stepLabel = item.step || String(idx + 1).padStart(2, '0');
            const isPhotoLeft = idx % 2 === 1;

            return (
              <motion.article
                key={item.title + stepLabel}
                initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: 0.5,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="relative py-12 md:py-16 lg:py-20 first:pt-8 last:pb-10 grid grid-cols-1 md:grid-cols-2 items-center gap-7 md:gap-12 lg:gap-16 group"
              >
                {/* Centered structural diamond node anchored cleanly on the spine */}
                <span
                  aria-hidden="true"
                  className="absolute left-2 md:left-1/2 top-14 md:top-1/2 -translate-x-1/2 md:-translate-y-1/2 w-3 h-3 rotate-45 border-2 border-[#0077C8] bg-white group-hover:bg-[#0077C8] transition-colors duration-300 z-10 shadow-2xs"
                />

                {/* Editorial text block — always first on mobile, alternates left/right on desktop */}
                <div
                  className={cn(
                    'pl-8 md:pl-0 space-y-4',
                    isPhotoLeft
                      ? 'md:order-2 md:pl-4 lg:pl-8'
                      : 'md:order-1 md:pr-4 lg:pr-8'
                  )}
                >
                  <div className="inline-flex items-center gap-3">
                    <span className="text-xs font-mono font-extrabold text-[#0077C8] tabular-nums tracking-wider px-2.5 py-1 rounded-md bg-blue-50/80 border border-blue-200/80">
                      {stepLabel}
                    </span>
                    <span className="text-xs font-bold uppercase tracking-widest text-slate-500 group-hover:text-[#0B1528] transition-colors">
                      {item.date}
                    </span>
                  </div>

                  <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1528] group-hover:text-[#0077C8] transition-colors leading-snug">
                    {item.title}
                  </h3>

                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed font-normal max-w-lg">
                    {item.description}
                  </p>
                </div>

                {/* Unobstructed editorial photography — alternates right/left on desktop */}
                <div
                  className={cn(
                    'pl-8 md:pl-0',
                    isPhotoLeft
                      ? 'md:order-1 md:pr-4 lg:pr-8'
                      : 'md:order-2 md:pl-4 lg:pl-8'
                  )}
                >
                  <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-100 shadow-sm group-hover:shadow-lg transition-shadow duration-500">
                    <img
                      src={item.image}
                      alt={item.imageAlt || item.title}
                      loading="lazy"
                      className="w-full aspect-[16/10] object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                    />
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default Timeline;
