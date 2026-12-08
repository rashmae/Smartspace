import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  CalendarClock,
  ShieldCheck,
  BarChart3,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Wrench,
  QrCode,
  Lock,
  Users,
  Sparkles,
} from 'lucide-react';
import { FACILITY_IMAGES } from '../../data/facilityImages';

export type ShowcaseTabId = 'directory' | 'calendar' | 'approval' | 'reports';

interface CampusPrecisionShowcaseProps {
  activeTab: ShowcaseTabId;
  onTabChange: (tab: ShowcaseTabId) => void;
  onRequestDemo: () => void;
  shouldReduceMotion: boolean;
}

const SAMPLE_VENUES = [
  {
    id: 'auditorium',
    category: 'Auditorium',
    name: 'Sample Cultural Auditorium',
    specs: '450 seats · Stage PA & Acoustic Rig',
    nextSlot: '2:00 PM – 5:00 PM',
    image: FACILITY_IMAGES.auditorium,
    accent: 'text-[#FDB813]',
  },
  {
    id: 'sports',
    category: 'Sports',
    name: 'Sample Sports Arena',
    specs: '800 seats · Hardwood Multi-Court',
    nextSlot: '3:30 PM – 7:00 PM',
    image: FACILITY_IMAGES.sportsArena,
    accent: 'text-[#FDB813]',
  },
  {
    id: 'lab',
    category: 'Computer Lab',
    name: 'Sample Computer Laboratory',
    specs: '30 Workstations · Gigabit Fiber',
    nextSlot: '1:00 PM – 4:00 PM',
    image: FACILITY_IMAGES.computingLab,
    accent: 'text-[#38BDF8]',
  },
] as const;

const TIME_SLOTS = [
  {
    id: '08:00',
    time: '8:00 AM – 10:00 AM',
    short: '8:00 AM',
    status: 'available' as const,
    note: 'Open window · Ready for reservation request',
  },
  {
    id: '10:00',
    time: '10:00 AM – 12:00 PM',
    short: '10:00 AM',
    status: 'available' as const,
    note: 'Open window · Zero schedule overlaps found',
  },
  {
    id: '12:00',
    time: '12:00 PM – 2:00 PM',
    short: '12:00 PM',
    status: 'conflict' as const,
    note: 'Conflict Lock Active · Reserved for University Convocation Rehearsal',
  },
  {
    id: '14:00',
    time: '2:00 PM – 4:00 PM',
    short: '2:00 PM',
    status: 'available' as const,
    note: 'Open window · Zero schedule overlaps found',
  },
  {
    id: '16:00',
    time: '4:00 PM – 6:00 PM',
    short: '4:00 PM',
    status: 'available' as const,
    note: 'Open window · Ready for reservation request',
  },
  {
    id: '18:00',
    time: '6:00 PM – 8:00 PM',
    short: '6:00 PM',
    status: 'maintenance' as const,
    note: 'Maintenance Block · Scheduled physical plant custodial inspection',
  },
] as const;

const UTILIZATION_BARS = [
  { label: '8 AM', range: '8:00 – 10:00 AM', heightPct: 38, peak: false },
  { label: '10 AM', range: '10:00 – 12:00 PM', heightPct: 62, peak: false },
  { label: '12 PM', range: '12:00 – 1:00 PM', heightPct: 54, peak: false },
  { label: '1 PM', range: '1:00 – 4:00 PM Peak', heightPct: 92, peak: true },
  { label: '3 PM', range: '1:00 – 4:00 PM Peak', heightPct: 88, peak: true },
  { label: '5 PM', range: '4:00 – 6:00 PM', heightPct: 48, peak: false },
] as const;

const PILLARS: {
  id: ShowcaseTabId;
  num: string;
  label: string;
  route: string;
  controlNote: string;
  summary: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'directory',
    num: '01',
    label: 'Venue Directory Search',
    route: '/user/dashboard/facilities',
    controlNote: 'Multi-Campus Catalog Scoping',
    summary: 'Filter auditoriums, gyms, and labs by capacity, equipment, and host clearance rules.',
    icon: <Search className="w-4 h-4" aria-hidden="true" />,
  },
  {
    id: 'calendar',
    num: '02',
    label: '12-Hour Availability Grid',
    route: '/schedule/conflict-engine',
    controlNote: 'Automated Overlap Lock',
    summary: 'Test hourly time windows interactively—conflicting and maintenance blocks stay locked.',
    icon: <CalendarClock className="w-4 h-4" aria-hidden="true" />,
  },
  {
    id: 'approval',
    num: '03',
    label: 'Administrative Approvals',
    route: '/university/dashboard/requests',
    controlNote: 'Custodian Sign-Off & QR Pass',
    summary: 'Verify adviser endorsements, enforce facility access codes, and issue QR Gate Passes.',
    icon: <ShieldCheck className="w-4 h-4" aria-hidden="true" />,
  },
  {
    id: 'reports',
    num: '04',
    label: 'Space Utilization Analytics',
    route: '/university/dashboard/reports',
    controlNote: 'Audit-Ready Export Logs',
    summary: 'Inspect peak venue demand windows and lead-time metrics designed to replace paper logs.',
    icon: <BarChart3 className="w-4 h-4" aria-hidden="true" />,
  },
];

export const CampusPrecisionShowcase: React.FC<CampusPrecisionShowcaseProps> = ({
  activeTab,
  onTabChange,
  onRequestDemo,
  shouldReduceMotion,
}) => {
  const [directoryFilter, setDirectoryFilter] = useState<'All' | 'Auditorium' | 'Sports' | 'Computer Lab'>('All');
  const [selectedVenueName, setSelectedVenueName] = useState<string>('Sample Cultural Auditorium');
  const [selectedSlotId, setSelectedSlotId] = useState<string>('14:00');
  const [isPassApproved, setIsPassApproved] = useState<boolean>(true);
  const [focusedBarIdx, setFocusedBarIdx] = useState<number>(3);

  const activePillar = PILLARS.find((p) => p.id === activeTab) || PILLARS[0];
  const visibleVenues =
    directoryFilter === 'All'
      ? SAMPLE_VENUES
      : SAMPLE_VENUES.filter((v) => v.category === directoryFilter);
  const activeSlot = TIME_SLOTS.find((s) => s.id === selectedSlotId) || TIME_SLOTS[3];

  return (
    <div className="space-y-6">
      {/* Top Interactive Pillar Strip (Mobile & Quick Jump) */}
      <div className="flex justify-center">
        <div
          role="tablist"
          aria-label="Campus platform capabilities"
          className="inline-flex p-1.5 bg-slate-100 rounded-2xl border border-slate-200 max-w-full overflow-x-auto gap-1 shadow-xs"
        >
          {PILLARS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange(tab.id)}
                className={`relative px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-2 ${
                  isActive ? 'text-slate-950' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="landing-showcase-tab-bg"
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 420, damping: 32 }
                    }
                    className="absolute inset-0 bg-white rounded-xl shadow-sm border border-slate-200/70"
                  />
                )}
                <span className={`relative z-10 ${isActive ? 'text-[#0077C8]' : 'text-slate-400'}`}>
                  {tab.icon}
                </span>
                <span className="relative z-10">
                  {tab.num}. {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Obsidian Split-Frame Workbench */}
      <div className="bg-[#0B1528] rounded-[2rem] text-white shadow-2xl border border-slate-800 overflow-hidden">
        {/* Top Enterprise Route & Security Bar */}
        <div className="px-5 sm:px-7 py-3.5 bg-[#08101F] border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700/80 text-slate-300 font-semibold">
              <Lock className="w-3 h-3 text-[#0077C8]" aria-hidden="true" />
              <span>Workspace Sandbox</span>
            </span>
            <span className="font-mono text-slate-400 truncate">{activePillar.route}</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[11px] font-bold text-[#8CC63F]">
              Illustrative Workspace Preview
            </span>
          </div>
        </div>

        {/* Split Content Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Interactive Navigation & Control Rail */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-800/90 p-5 sm:p-7 bg-[#091223] flex flex-col justify-between gap-6">
            <div className="space-y-2.5">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 px-1 pb-1">
                Operating Architecture
              </p>
              {PILLARS.map((pillar) => {
                const isActive = activeTab === pillar.id;
                return (
                  <button
                    key={pillar.id}
                    type="button"
                    onClick={() => onTabChange(pillar.id)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                      isActive
                        ? 'bg-[#0F213E] border-[#0077C8]/70 shadow-md'
                        : 'bg-transparent border-transparent hover:bg-slate-900/70 hover:border-slate-800'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
                        isActive
                          ? 'bg-[#0077C8] text-white border-[#0077C8]'
                          : 'bg-slate-900 text-slate-400 border-slate-800'
                      }`}
                    >
                      {pillar.icon}
                    </span>
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold text-[#FDB813]">
                          {pillar.num}
                        </span>
                        <span
                          className={`text-xs font-bold truncate ${
                            isActive ? 'text-white' : 'text-slate-300'
                          }`}
                        >
                          {pillar.label}
                        </span>
                      </div>
                      {isActive && (
                        <p className="text-[11px] text-slate-300 leading-relaxed font-normal">
                          {pillar.summary}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-800/90 space-y-3">
              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#FDB813] block">
                  Active Safeguard
                </span>
                <p className="text-xs font-bold text-white">{activePillar.controlNote}</p>
              </div>
              <button
                type="button"
                onClick={onRequestDemo}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0077C8] hover:bg-[#0063a8] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Walk through live portal</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Right Interactive Live Workspace Panel */}
          <div className="lg:col-span-8 p-5 sm:p-8 bg-gradient-to-br from-[#0B1528] via-[#0E1C34] to-[#0B1528] min-h-[420px] flex flex-col justify-between">
            <AnimatePresence mode="wait">
              {activeTab === 'directory' && (
                <motion.div
                  key="showcase-directory"
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -10 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base sm:text-lg font-black text-white">
                        Campus Venue Directory
                      </h3>
                      <p className="text-xs text-slate-400">
                        Filter shared spaces and jump directly into live 12-hour availability checks.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['All', 'Auditorium', 'Sports', 'Computer Lab'] as const).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setDirectoryFilter(cat)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                            directoryFilter === cat
                              ? 'bg-[#0077C8] text-white'
                              : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {visibleVenues.map((venue) => (
                      <div
                        key={venue.id}
                        className="bg-slate-900/90 rounded-2xl border border-slate-800 overflow-hidden flex flex-col justify-between hover:border-[#0077C8]/60 transition-colors group"
                      >
                        <div>
                          <div className="relative h-28 overflow-hidden bg-slate-950">
                            <img
                              src={venue.image}
                              alt={venue.name}
                              className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-500"
                              loading="lazy"
                            />
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 bg-gradient-to-t from-slate-900 via-transparent to-transparent"
                            />
                            <span
                              className={`absolute bottom-2 left-3 text-[10px] font-extrabold uppercase tracking-wider ${venue.accent}`}
                            >
                              {venue.category} (Sample)
                            </span>
                          </div>
                          <div className="p-4 space-y-1.5">
                            <h4 className="font-bold text-sm text-white leading-snug">
                              {venue.name}
                            </h4>
                            <p className="text-[11px] text-slate-400">{venue.specs}</p>
                          </div>
                        </div>
                        <div className="px-4 pb-4 space-y-2.5">
                          <div className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-500/15 text-[#8CC63F] border border-emerald-500/30">
                            Next Slot: {venue.nextSlot}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedVenueName(venue.name);
                              onTabChange('calendar');
                            }}
                            className="w-full py-2 rounded-lg bg-slate-800 hover:bg-[#0077C8] text-slate-200 hover:text-white text-[11px] font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            <span>Check 12-hr slots</span>
                            <ArrowRight className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {activeTab === 'calendar' && (
                <motion.div
                  key="showcase-calendar"
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -10 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base sm:text-lg font-black text-white">
                        {selectedVenueName} — Interactive Schedule Grid
                      </h3>
                      <p className="text-xs text-slate-400">
                        Click any time block below to inspect how SmartSpace validates schedule conflicts.
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-[#FDB813] text-[11px] font-bold">
                      12-Hour Continuous Lock Active
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {TIME_SLOTS.map((slot) => {
                      const isSelected = selectedSlotId === slot.id;
                      const isConflict = slot.status === 'conflict';
                      const isMaint = slot.status === 'maintenance';
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => setSelectedSlotId(slot.id)}
                          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer space-y-1.5 ${
                            isSelected
                              ? isConflict
                                ? 'bg-red-950 border-[#EE2726] ring-2 ring-[#EE2726]/30'
                                : isMaint
                                  ? 'bg-slate-800 border-slate-500 ring-2 ring-slate-500/30'
                                  : 'bg-[#0077C8]/25 border-[#0077C8] ring-2 ring-[#0077C8]/40'
                              : isConflict
                                ? 'bg-red-950/60 border-red-900/80 hover:border-red-700'
                                : isMaint
                                  ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
                                  : 'bg-emerald-950/60 border-emerald-900/70 hover:border-emerald-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono font-bold text-slate-300">
                              {slot.short}
                            </span>
                            {isConflict ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-[#EE2726]" aria-hidden="true" />
                            ) : isMaint ? (
                              <Wrench className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#8CC63F]" aria-hidden="true" />
                            )}
                          </div>
                          <span
                            className={`block text-[11px] font-extrabold uppercase tracking-wider ${
                              isConflict
                                ? 'text-[#EE2726]'
                                : isMaint
                                  ? 'text-slate-400'
                                  : 'text-[#8CC63F]'
                            }`}
                          >
                            {isConflict
                              ? 'CONFLICT / LOCKED'
                              : isMaint
                                ? 'MAINTENANCE'
                                : 'AVAILABLE'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Interactive Slot Inspection Output */}
                  <div
                    className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      activeSlot.status === 'conflict'
                        ? 'bg-red-950/50 border-red-800/80 text-red-100'
                        : activeSlot.status === 'maintenance'
                          ? 'bg-slate-900 border-slate-700 text-slate-200'
                          : 'bg-blue-950/50 border-[#0077C8]/60 text-blue-50'
                    }`}
                  >
                    <div className="space-y-1">
                      <span className="text-[10px] font-extrabold uppercase tracking-widest opacity-80 block">
                        Selected Window · {activeSlot.time}
                      </span>
                      <p className="text-xs sm:text-sm font-bold">{activeSlot.note}</p>
                    </div>
                    {activeSlot.status === 'available' && (
                      <button
                        type="button"
                        onClick={() => onTabChange('approval')}
                        className="px-4 py-2 rounded-xl bg-[#0077C8] hover:bg-[#0063a8] text-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
                      >
                        Preview Approval Step →
                      </button>
                    )}
                  </div>
                </motion.div>
              )}

              {activeTab === 'approval' && (
                <motion.div
                  key="showcase-approval"
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -10 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base sm:text-lg font-black text-white">
                        Physical Plant Approval Queue &amp; QR Gate Pass
                      </h3>
                      <p className="text-xs text-slate-400">
                        Toggle decision state below to preview instant QR permit generation.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsPassApproved((prev) => !prev)}
                      className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer transition-colors"
                    >
                      {isPassApproved ? 'Reset to Pending Review' : 'Approve & Issue QR Pass'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
                    <div className="md:col-span-7 p-5 bg-slate-900/90 rounded-2xl border border-slate-800 flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <span className="text-[10px] font-mono text-slate-400 block">
                              REQ #SS-2026-048
                            </span>
                            <h4 className="font-bold text-sm sm:text-base text-white">
                              General Assembly &amp; Academic Symposium
                            </h4>
                            <p className="text-xs text-slate-400 flex items-center gap-1.5">
                              <Users className="w-3.5 h-3.5 text-[#0077C8]" aria-hidden="true" />
                              Supreme Student Government · 120 Expected
                            </p>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider shrink-0 border ${
                              isPassApproved
                                ? 'bg-emerald-500/20 text-[#8CC63F] border-emerald-500/40'
                                : 'bg-amber-500/20 text-[#FDB813] border-amber-500/40'
                            }`}
                          >
                            {isPassApproved ? 'APPROVED' : 'PENDING REVIEW'}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2 pt-3 border-t border-slate-800 text-xs">
                        <div className="flex items-center justify-between text-slate-300">
                          <span>Adviser Signature</span>
                          <span className="font-bold text-white">Verified ✓</span>
                        </div>
                        <div className="flex items-center justify-between text-slate-300">
                          <span>Dean Clearance</span>
                          <span className="font-bold text-white">Attached ✓</span>
                        </div>
                        <div className="flex items-center justify-between text-slate-300">
                          <span>Facility Access Code Scope</span>
                          <span className="font-bold text-[#38BDF8]">Authorized Handler ✓</span>
                        </div>
                      </div>
                    </div>

                    {/* Digital QR Gate Pass Preview Card */}
                    <div className="md:col-span-5 p-5 rounded-2xl bg-white text-[#0B1528] flex flex-col justify-between gap-3 shadow-lg">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                        <div className="flex items-center gap-1.5">
                          <QrCode className="w-4 h-4 text-[#0077C8]" aria-hidden="true" />
                          <span className="text-[11px] font-black uppercase tracking-wider">
                            QR Gate Pass
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-extrabold uppercase ${
                            isPassApproved ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {isPassApproved ? 'Active' : 'Awaiting Approval'}
                        </span>
                      </div>

                      <div className="flex items-center justify-center py-2">
                        {isPassApproved ? (
                          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                            <svg
                              viewBox="0 0 64 64"
                              className="w-20 h-20 text-[#0B1528]"
                              aria-label="Sample digital QR gate pass code"
                            >
                              <rect x="4" y="4" width="18" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="4" />
                              <rect x="10" y="10" width="6" height="6" fill="#0077C8" />
                              <rect x="42" y="4" width="18" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="4" />
                              <rect x="48" y="10" width="6" height="6" fill="#0077C8" />
                              <rect x="4" y="42" width="18" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="4" />
                              <rect x="10" y="48" width="6" height="6" fill="#0077C8" />
                              <path
                                d="M28 6h6v6h-6zm0 12h10v6H28zm-22 10h8v6H6zm14 0h10v8H20zm16 0h12v6H36zm16 0h8v8h-8zM28 40h8v8h-8zm12 4h8v6h-8zm12-2h8v8h-8zm-18 12h10v6H34zm14 0h12v6H48z"
                                fill="currentColor"
                              />
                            </svg>
                          </div>
                        ) : (
                          <div className="h-24 flex items-center justify-center text-center px-3 text-xs font-semibold text-slate-500">
                            Approve the request on the left to generate a custodian QR permit.
                          </div>
                        )}
                      </div>

                      <div className="text-[11px] text-slate-600 border-t border-slate-200 pt-2 flex items-center justify-between font-mono">
                        <span>REF #SS-048</span>
                        <span className="font-sans font-bold text-[#0077C8]">2:00–4:00 PM</span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {activeTab === 'reports' && (
                <motion.div
                  key="showcase-reports"
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -10 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base sm:text-lg font-black text-white">
                        Campus Utilization &amp; Demand View
                      </h3>
                      <p className="text-xs text-slate-400">
                        Illustrative hourly demand pattern designed to replace paper facility logbooks.
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#8CC63F]">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      Sample View (Illustrative)
                    </span>
                  </div>

                  {/* Interactive Hourly Demand Bar Graph */}
                  <div className="p-5 bg-slate-900/90 rounded-2xl border border-slate-800 space-y-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-200">
                        Hourly Campus Venue Demand Curve
                      </span>
                      <span className="font-mono text-[#FDB813] text-[11px]">
                        {UTILIZATION_BARS[focusedBarIdx].range}
                      </span>
                    </div>

                    <div className="grid grid-cols-6 gap-3 items-end h-32 pt-2">
                      {UTILIZATION_BARS.map((bar, idx) => {
                        const isFocused = focusedBarIdx === idx;
                        return (
                          <button
                            key={bar.label}
                            type="button"
                            onClick={() => setFocusedBarIdx(idx)}
                            onMouseEnter={() => setFocusedBarIdx(idx)}
                            aria-label={`Inspect ${bar.range}`}
                            className="h-full flex flex-col items-center justify-end gap-2 group cursor-pointer"
                          >
                            <div className="w-full max-w-[44px] flex-1 flex items-end">
                              <div
                                style={{ height: `${bar.heightPct}%` }}
                                className={`w-full rounded-t-lg transition-all duration-300 ${
                                  bar.peak
                                    ? isFocused
                                      ? 'bg-[#0077C8] shadow-[0_0_20px_rgba(0,119,200,0.45)]'
                                      : 'bg-[#0077C8]/80'
                                    : isFocused
                                      ? 'bg-[#8CC63F]'
                                      : 'bg-slate-700 group-hover:bg-slate-600'
                                }`}
                              />
                            </div>
                            <span
                              className={`text-[10px] font-mono ${
                                isFocused ? 'text-white font-bold' : 'text-slate-400'
                              }`}
                            >
                              {bar.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 bg-slate-900 rounded-2xl border border-slate-800">
                      <span className="text-slate-400 text-xs block">Sample Lead Time Metric</span>
                      <strong className="text-xl font-black text-white">Sample View</strong>
                      <p className="text-[11px] text-[#8CC63F] font-semibold pt-1">
                        Tracks submission vs event date
                      </p>
                    </div>
                    <div className="p-4 bg-slate-900 rounded-2xl border border-slate-800">
                      <span className="text-slate-400 text-xs block">Peak Utilization Window</span>
                      <strong className="text-xl font-black text-white">1:00 PM – 4:00 PM</strong>
                      <p className="text-[11px] text-[#38BDF8] font-semibold pt-1">
                        Illustrative demand breakdown
                      </p>
                    </div>
                    <div className="p-4 bg-slate-900 rounded-2xl border border-slate-800">
                      <span className="text-slate-400 text-xs block">Workflow Goal</span>
                      <strong className="text-xl font-black text-[#8CC63F]">Digital Records</strong>
                      <p className="text-[11px] text-[#8CC63F] font-semibold pt-1">
                        Designed to replace manual logbooks
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CampusPrecisionShowcase;
