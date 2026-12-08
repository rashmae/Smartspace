import * as React from 'react';
import Timeline, { TimelineEntry } from './timeline-01-utils/timeline';
import { Badge } from './badge';

export interface TimelineBlockProps {
  id?: string;
  eyebrow?: string;
  title: string;
  subtitle: string;
  items: TimelineEntry[];
}

export const TimelineBlock01: React.FC<TimelineBlockProps> = ({
  id,
  eyebrow = 'Workflow Timeline',
  title,
  subtitle,
  items,
}) => {
  return (
    <section
      id={id}
      className="overflow-hidden bg-white border-b border-border"
    >
      <div className="max-w-7xl mx-auto px-4 md:px-8 lg:px-16">
        <div className="border-x border-b border-border px-6 py-12 md:px-10 md:py-16 lg:px-16 lg:py-20 bg-white">
          <div className="max-w-2xl space-y-4">
            <Badge
              variant="outline"
              className="rounded-lg px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[#0077C8] border-blue-200 bg-blue-50/50"
            >
              {eyebrow}
            </Badge>
            <div className="space-y-3">
              <h2 className="text-3xl md:text-4xl lg:text-5xl font-black tracking-tight text-foreground leading-tight">
                {title}
              </h2>
              <p className="md:text-lg text-base text-muted-foreground leading-relaxed font-normal">
                {subtitle}
              </p>
            </div>
          </div>
        </div>

        <div className="border-x border-border bg-white">
          <Timeline items={items} />
        </div>

        <div className="border-x border-t border-border bg-white h-12 md:h-20" />
      </div>
    </section>
  );
};

export default TimelineBlock01;
