import React, { useEffect, useRef, useState } from 'react';
import { Facility } from '../types';
import { useApp } from '../context/AppContext';
import { AvailabilitySchedule } from './AvailabilitySchedule';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  X,
  Users,
  MapPin,
  Clock,
  CheckSquare,
  FileText,
  ShieldCheck,
  CalendarDays,
  ArrowRight,
  ShieldAlert,
  Globe,
} from 'lucide-react';
import { formatTimeRange } from '../utils/timeFormat';
import { ResilientImage } from './ResilientImage';

interface FacilityDetailModalProps {
  facility: Facility | null;
  initialTab?: 'details' | 'availability';
  actionLabel?: string;
  onClose: () => void;
  onBookNow: (facility: Facility, initialDate?: string, startTime?: string, endTime?: string) => void;
}

export const FacilityDetailModal: React.FC<FacilityDetailModalProps> = ({
  facility,
  initialTab = 'details',
  actionLabel,
  onClose,
  onBookNow,
}) => {
  const { allInstitutions, currentInstitution } = useApp();
  const [activeTab, setActiveTab] = useState<'details' | 'availability'>(initialTab);
  const prefersReducedMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Reset active tab whenever modal opens for a facility or initialTab changes
  useEffect(() => {
    if (!facility) return;
    setActiveTab(initialTab);
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [facility?.id, initialTab]);

  // Reset body scroll when switching tabs
  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  useEffect(() => {
    if (!facility) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    setTimeout(() => closeBtnRef.current?.focus(), 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previousFocusRef.current) {
        previousFocusRef.current.focus();
        previousFocusRef.current = null;
      }
    };
  }, [facility, onClose]);

  const matchedInstitution = facility
    ? allInstitutions.find((i) => i.id === facility.institutionId)
    : undefined;
  const hostInstitution = facility
    ? matchedInstitution || {
        ...currentInstitution,
        id: facility.institutionId,
        name:
          facility.institutionId === 'public-he-inst'
            ? 'Public Higher Education Institution'
            : facility.institutionId === 'private-he-inst'
            ? 'Private Higher Education University'
            : 'Participating Higher Education Campus',
        shortName:
          facility.institutionId === 'public-he-inst'
            ? 'Public SUC'
            : facility.institutionId === 'private-he-inst'
            ? 'Private University'
            : 'Campus Venue',
        allowExternalBookings: true,
        bookingPolicy: 'external_allowed' as const,
      }
    : currentInstitution;
  const isExternal = Boolean(
    facility &&
      facility.institutionId &&
      currentInstitution.id &&
      facility.institutionId !== currentInstitution.id &&
      matchedInstitution
  );
  const isBlocked =
    isExternal &&
    (!hostInstitution.allowExternalBookings || hostInstitution.bookingPolicy === 'internal_only');

  return (
    <AnimatePresence>
      {facility && (
        <motion.div
          key="facility-detail-backdrop"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.1 : 0.18 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-slate-950/65 backdrop-blur-xs"
        >
          <motion.div
            key={facility.id}
            ref={dialogRef}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 14 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.97, y: 10 }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0.12 }
                : { type: 'spring', stiffness: 400, damping: 32, bounce: 0.1 }
            }
            className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200"
            role="dialog"
            aria-modal="true"
            aria-labelledby="facility-detail-title"
          >
            {/* Clean Architectural Photo Banner (Zero Floating Pill Clutter) */}
            <div className="relative h-40 sm:h-48 w-full shrink-0 bg-slate-900 overflow-hidden">
              <ResilientImage
                src={facility.imageUrl}
                alt={facility.name}
                className="w-full h-full object-cover opacity-85"
                loading="eager"
                fallbackLabel={facility.name}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/15" />

              {/* Accessible Close Button */}
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                className="absolute top-3.5 right-3.5 w-9 h-9 rounded-lg bg-slate-950/75 hover:bg-slate-950 text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Close facility details modal"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>

              {/* Clean Unboxed Header Lockup */}
              <div className="absolute bottom-4 left-5 right-14 sm:left-7 sm:right-16 text-white">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300 truncate">
                  {facility.type} · {hostInstitution.name} ({hostInstitution.shortName})
                </p>
                <h2
                  id="facility-detail-title"
                  className="text-xl sm:text-2xl font-bold tracking-tight text-white mt-0.5 truncate"
                >
                  {facility.name}
                </h2>
                <p className="text-xs text-slate-200 mt-1 flex items-center gap-1.5 truncate">
                  <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {facility.building} · {facility.floor}
                  </span>
                </p>
              </div>
            </div>

            {/* Clean Tab Navigation */}
            <div
              role="tablist"
              aria-label="Facility information sections"
              className="shrink-0 flex items-center gap-6 border-b border-slate-200 bg-white px-5 sm:px-7"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'details'}
                onClick={() => setActiveTab('details')}
                className={`relative py-3 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  activeTab === 'details'
                    ? 'text-[#0077C8]'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <span>Quick Specs &amp; Rules</span>
                {activeTab === 'details' && (
                  <motion.span
                    layoutId="facility-modal-tab-line"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#0077C8]"
                  />
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'availability'}
                onClick={() => setActiveTab('availability')}
                className={`relative flex items-center gap-1.5 py-3 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  activeTab === 'availability'
                    ? 'text-[#0077C8]'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Check Availability Schedule</span>
                {activeTab === 'availability' && (
                  <motion.span
                    layoutId="facility-modal-tab-line"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#0077C8]"
                  />
                )}
              </button>
            </div>

            {/* Single Clean Scrollable Body */}
            <div ref={bodyRef} className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 sm:py-6">
              <AnimatePresence mode="wait">
                {activeTab === 'details' ? (
                  <motion.div
                    key="details-tab"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-6"
                  >
                    {/* Institutional Booking Policy Callout */}
                    {isBlocked ? (
                      <div className="border-l-4 border-red-600 bg-red-50/70 rounded-r-lg px-4 py-3 text-xs text-red-950 flex items-start gap-2.5">
                        <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <div>
                          <span className="font-bold block text-red-900">
                            Internal Bookings Only · {hostInstitution.name}
                          </span>
                          <p className="mt-0.5 text-red-800 leading-relaxed">
                            {hostInstitution.externalBookingNotice ||
                              `This facility is reserved exclusively for enrolled students and faculty of ${hostInstitution.name}. External cross-university reservation requests cannot be processed.`}
                          </p>
                        </div>
                      </div>
                    ) : isExternal ? (
                      <div className="border-l-4 border-[#0077C8] bg-blue-50/70 rounded-r-lg px-4 py-3 text-xs text-slate-900 flex items-start gap-2.5">
                        <Globe className="w-4 h-4 text-[#0077C8] shrink-0 mt-0.5" aria-hidden="true" />
                        <div>
                          <span className="font-bold block text-[#005A9C]">
                            Cross-University Bookings Permitted
                          </span>
                          <p className="mt-0.5 text-slate-700 leading-relaxed">
                            {hostInstitution.externalBookingNotice ||
                              `External organizations and collegiate delegates from other participating universities may request reservations subject to ${hostInstitution.shortName} administrator review.`}
                          </p>
                        </div>
                      </div>
                    ) : null}

                    {/* Unified 3-Column Specs Strip (Single Surface, Zero Nested Cards) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border border-slate-200 rounded-xl bg-slate-50/50">
                      <div className="p-4">
                        <div className="flex items-center gap-1.5 text-slate-500 text-xs font-medium mb-1">
                          <Users className="w-3.5 h-3.5 text-[#0077C8]" aria-hidden="true" />
                          <span>Seating Capacity</span>
                        </div>
                        <div className="text-lg font-bold text-slate-950 tabular-nums">
                          {facility.capacity}{' '}
                          <span className="text-xs font-normal text-slate-600">attendees max</span>
                        </div>
                      </div>

                      <div className="p-4">
                        <div className="flex items-center gap-1.5 text-slate-500 text-xs font-medium mb-1">
                          <Clock className="w-3.5 h-3.5 text-[#0077C8]" aria-hidden="true" />
                          <span>Operating Hours</span>
                        </div>
                        <div className="text-sm font-bold text-slate-950 tabular-nums">
                          {formatTimeRange(facility.operatingHours.open, facility.operatingHours.close)}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {facility.operatingHours.days}
                        </div>
                      </div>

                      <div className="p-4">
                        <div className="flex items-center gap-1.5 text-slate-500 text-xs font-medium mb-1">
                          <MapPin className="w-3.5 h-3.5 text-[#0077C8]" aria-hidden="true" />
                          <span>Campus Location</span>
                        </div>
                        <div className="text-sm font-bold text-slate-950 truncate">
                          {facility.building}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                          {facility.floor} · {hostInstitution.shortName}
                        </div>
                      </div>
                    </div>

                    {/* Description */}
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        About This Space
                      </h3>
                      <p className="text-sm text-slate-700 leading-relaxed">
                        {facility.description}
                      </p>
                    </div>

                    {/* Equipment & Resources */}
                    <div className="border-t border-slate-100 pt-5">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                        Available Equipment &amp; Infrastructure
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {facility.equipment.map((item, idx) => (
                          <div key={idx} className="flex items-center gap-2 text-xs text-slate-700">
                            <CheckSquare className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                            <span>{item}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Usage Rules & Booking Requirements */}
                    <div className="border-t border-slate-100 pt-5 grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="border-l-2 border-slate-300 pl-4">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2.5 flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-[#0077C8]" aria-hidden="true" />
                          Facility Usage Regulations
                        </h3>
                        <ul className="space-y-1.5 text-xs text-slate-700 list-disc list-outside ml-4">
                          {facility.rules.map((rule, idx) => (
                            <li key={idx} className="leading-relaxed">{rule}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="border-l-2 border-amber-500 pl-4">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900 mb-2.5 flex items-center gap-1.5">
                          <FileText className="w-4 h-4 text-amber-700" aria-hidden="true" />
                          Reservation Requirements
                        </h3>
                        <ul className="space-y-1.5 text-xs text-slate-700 list-disc list-outside ml-4">
                          {facility.bookingRequirements.map((req, idx) => (
                            <li key={idx} className="leading-relaxed">{req}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="availability-tab"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                  >
                    <AvailabilitySchedule
                      facility={facility}
                      isBlocked={isBlocked}
                      onSelectSlot={(date, start, end) => {
                        onClose();
                        onBookNow(facility, date, start, end);
                      }}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Modal Footer */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 sm:px-7 py-3.5">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
              >
                Close
              </button>

              <div className="flex items-center gap-2.5">
                {activeTab === 'details' ? (
                  <button
                    type="button"
                    onClick={() => setActiveTab('availability')}
                    className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Check Availability Schedule
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveTab('details')}
                    className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    View Quick Specs
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (isBlocked) return;
                    onClose();
                    onBookNow(facility);
                  }}
                  disabled={isBlocked}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-white text-xs font-semibold shadow-xs transition-colors whitespace-nowrap ${
                    isBlocked
                      ? 'bg-slate-500 cursor-not-allowed'
                      : 'bg-[#0077C8] hover:bg-[#0060a3] cursor-pointer'
                  }`}
                >
                  <span>
                    {isBlocked
                      ? 'External Bookings Restricted'
                      : actionLabel || 'Book Facility Request'}
                  </span>
                  {!isBlocked && <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
