import React, { useState, useRef, useEffect, useLayoutEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { BookingRequest, Facility, Institution } from '../types';
import {
  CheckCircle2,
  Clock,
  XCircle,
  MapPin,
  Users,
  Calendar as CalendarIcon,
  Download,
  Trash2,
  Move,
  Building2,
  Globe,
  X,
  FileBadge,
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { formatTimeRange, formatTo12Hour } from '../utils/timeFormat';
import {
  CalendarRole,
  CalendarUser,
  STATUS_VISUALS,
  canViewReservationDetails,
  downloadBookingIcs,
  formatReadableDate,
  getBookingAriaLabel,
  getBookingDisplayTitle,
  isOwnBooking,
} from './calendarUtils';

export type EventRenderMode = 'chip' | 'block' | 'timeline' | 'list';

interface CalendarEventCardProps {
  booking: BookingRequest;
  facility?: Facility;
  institution?: Institution;
  viewerRole: CalendarRole;
  currentUser: CalendarUser | null;
  activeInstitutionId: string;
  authorizedFacilityIds?: string[];
  mode: EventRenderMode;
  compact?: boolean;
  showInstitutionBadge?: boolean;
  hasConflictWarning?: boolean;
  canUpdate?: boolean;
  onApprove?: (bookingId: string) => Promise<unknown> | void;
  onRequestReject?: (booking: BookingRequest) => void;
  onRequestCancel?: (booking: BookingRequest) => void;
  onRequestMove?: (booking: BookingRequest) => void;
  onDragStartBooking?: (booking: BookingRequest, e: React.DragEvent<HTMLButtonElement>) => void;
  onDragEndBooking?: () => void;
  isDragging?: boolean;
  onGridFocusRequest?: () => void;
  tabIndex?: number;
  className?: string;
  style?: React.CSSProperties;
}

const StatusIcon: React.FC<{ status: BookingRequest['status']; className?: string }> = ({
  status,
  className = 'w-3.5 h-3.5 shrink-0',
}) => {
  if (status === 'approved') return <CheckCircle2 className={className} aria-hidden="true" />;
  if (status === 'pending') return <Clock className={className} aria-hidden="true" />;
  return <XCircle className={className} aria-hidden="true" />;
};

export const CalendarEventCard: React.FC<CalendarEventCardProps> = ({
  booking,
  facility,
  institution,
  viewerRole: role,
  currentUser,
  activeInstitutionId,
  authorizedFacilityIds,
  mode,
  compact = false,
  showInstitutionBadge = false,
  hasConflictWarning = false,
  canUpdate = false,
  onApprove,
  onRequestReject,
  onRequestCancel,
  onRequestMove,
  onDragStartBooking,
  onDragEndBooking,
  isDragging = false,
  tabIndex = 0,
  className = '',
  style,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const titleId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const [isPinned, setIsPinned] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isDarkTheme, setIsDarkTheme] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placement: 'right' | 'left' | 'bottom' }>({
    top: 0,
    left: 0,
    placement: 'right',
  });

  const hoverTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const isOpen = isPinned || isHovered;
  const canSeeDetails = canViewReservationDetails(
    booking,
    role,
    currentUser,
    activeInstitutionId,
    authorizedFacilityIds
  );
  const isMine = isOwnBooking(booking, currentUser);
  const hasAdminAuthority =
    role === 'admin' &&
    (!authorizedFacilityIds || authorizedFacilityIds.includes(booking.facilityId));
  const displayTitle = getBookingDisplayTitle(booking, canSeeDetails);
  const statusVisual = STATUS_VISUALS[booking.status];
  const facilityLabel = facility?.name || booking.facilityName;
  const ariaLabel = getBookingAriaLabel(booking, canSeeDetails, facility);

  const canCancel =
    Boolean(onRequestCancel) &&
    ((role === 'end-user' && isMine && booking.status === 'pending') || hasAdminAuthority);
  const canAdminDecide = hasAdminAuthority && booking.status === 'pending';
  const canMoveBooking =
    Boolean(canUpdate && onRequestMove) &&
    (hasAdminAuthority || (role === 'end-user' && isMine && booking.status === 'pending'));
  const canDownloadIcs = booking.status === 'approved' && canSeeDetails;

  const clearTimers = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => () => clearTimers(), []);

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current) return;

    const updatePosition = () => {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      const cardWidth = Math.min(340, window.innerWidth - 24);
      const cardHeight = popoverRef.current?.offsetHeight || 290;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const gap = 10;

      let left = rect.right + gap;
      let top = rect.top;
      let placement: 'right' | 'left' | 'bottom' = 'right';

      if (left + cardWidth > vw - 12) {
        if (rect.left - gap - cardWidth >= 12) {
          left = rect.left - gap - cardWidth;
          placement = 'left';
        } else {
          left = Math.max(12, Math.min(vw - cardWidth - 12, rect.left));
          top = rect.bottom + gap;
          placement = 'bottom';
        }
      }

      if (top + cardHeight > vh - 12) {
        top = Math.max(12, vh - cardHeight - 12);
      }
      if (top < 12) top = 12;

      setCoords({ top, left, placement });
    };

    updatePosition();
    setIsDarkTheme(Boolean(triggerRef.current.closest('[data-theme="dark"], .dark')));
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isOpen]);

  // Keep hover popover alive cleanly while pointer is inside popover or trigger, without static div listeners
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsPinned(false);
        setIsHovered(false);
        triggerRef.current?.focus();
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setIsPinned(false);
      setIsHovered(false);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (isPinned || !isHovered) return;
      const target = e.target as Node | null;
      if (!target) return;
      const overTrigger = triggerRef.current?.contains(target) ?? false;
      const overPopover = popoverRef.current?.contains(target) ?? false;
      if (overTrigger || overPopover) {
        if (closeTimerRef.current !== null) {
          window.clearTimeout(closeTimerRef.current);
          closeTimerRef.current = null;
        }
      } else if (closeTimerRef.current === null) {
        closeTimerRef.current = window.setTimeout(() => {
          setIsHovered(false);
        }, 180);
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('pointermove', handlePointerMove);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('pointermove', handlePointerMove);
    };
  }, [isOpen, isPinned, isHovered]);

  const handleMouseEnter = () => {
    if (typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (!isHovered && !isPinned) {
      hoverTimerRef.current = window.setTimeout(() => {
        setIsHovered(true);
      }, 170);
    }
  };

  const handleMouseLeave = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (!isPinned && isHovered) {
      closeTimerRef.current = window.setTimeout(() => {
        setIsHovered(false);
      }, 190);
    }
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key.toLowerCase() === 'm' && canMoveBooking && onRequestMove) {
      e.preventDefault();
      e.stopPropagation();
      setIsPinned(false);
      setIsHovered(false);
      onRequestMove(booking);
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    clearTimers();
    setIsPinned((prev) => !prev);
    setIsHovered(false);
  };

  const renderButtonContent = () => {
    if (mode === 'chip') {
      return (
        <span className="flex items-center gap-1 min-w-0 w-full text-left">
          <StatusIcon status={booking.status} className="w-3 h-3 shrink-0" />
          <span className="font-mono text-[10px] font-bold shrink-0 opacity-95">
            {formatTo12Hour(booking.startTime).replace(':00 ', '').replace(' ', '')}
          </span>
          <span className="truncate font-semibold text-[11px] leading-tight">
            {displayTitle}
          </span>
        </span>
      );
    }

    if (mode === 'block') {
      return (
        <span className="flex flex-col h-full justify-between gap-0.5 text-left min-w-0 overflow-hidden">
          <span className="flex items-start justify-between gap-1 min-w-0">
            <span className="flex items-center gap-1 min-w-0">
              <StatusIcon status={booking.status} className="w-3 h-3 shrink-0 mt-0.5" />
              <span className="font-bold text-[11px] leading-tight truncate">{displayTitle}</span>
            </span>
          </span>
          {!compact && (
            <span className="text-[10px] font-medium opacity-90 truncate">
              {formatTimeRange(booking.startTime, booking.endTime)} · {facilityLabel}
            </span>
          )}
        </span>
      );
    }

    if (mode === 'timeline') {
      return (
        <span className="flex items-center gap-1.5 min-w-0 w-full text-left px-1">
          <StatusIcon status={booking.status} className="w-3 h-3 shrink-0" />
          <span className="truncate font-bold text-[11px] leading-tight">{displayTitle}</span>
          <span className="ml-auto font-mono text-[10px] opacity-90 shrink-0 hidden sm:inline">
            {formatTo12Hour(booking.startTime)}
          </span>
        </span>
      );
    }

    // List row card button
    return (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full text-left">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${statusVisual.badgeClass}`}
            >
              <StatusIcon status={booking.status} className="w-3 h-3" />
              {statusVisual.label}
            </span>
            <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-200 tabular-nums">
              {formatTimeRange(booking.startTime, booking.endTime)}
            </span>
            {showInstitutionBadge && institution && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200">
                {institution.shortName}
              </span>
            )}
            {booking.isExternalRequest && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-200 dark:border-indigo-400/30">
                <Globe className="w-3 h-3" aria-hidden="true" />
                External
              </span>
            )}
          </div>
          <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
            {displayTitle}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1 font-medium">
              <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {facilityLabel}
            </span>
            {canSeeDetails && (
              <>
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {booking.attendees} attendees
                </span>
                <span className="truncate">
                  {booking.requesterName} ({booking.requesterRole})
                </span>
              </>
            )}
          </div>
        </div>
        {canSeeDetails && (
          <div className="text-left sm:text-right shrink-0">
            <span className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300">
              {booking.referenceNumber}
            </span>
          </div>
        )}
      </div>
    );
  };

  const baseModeClass =
    mode === 'chip'
      ? `w-full px-1.5 py-1 rounded border text-xs transition-colors min-h-[26px] ${statusVisual.chipClass}`
      : mode === 'block'
      ? `rounded-lg px-2 py-1.5 transition-all cursor-pointer overflow-hidden ${statusVisual.blockClass} ${
          booking.status === 'pending' ? 'gantt-pattern-pending' : ''
        }`
      : mode === 'timeline'
      ? `h-full rounded-md px-1.5 py-1 transition-all cursor-pointer overflow-hidden ${statusVisual.blockClass}`
      : 'w-full p-3.5 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50/90 transition-colors cursor-pointer dark:bg-white/5 dark:border-white/15 dark:hover:bg-white/10';

  const popoverNode =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            <motion.div
              ref={popoverRef}
              role="dialog"
              aria-modal="false"
              aria-labelledby={titleId}
              data-theme={isDarkTheme ? 'dark' : 'light'}
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 4 }}
              transition={{ duration: 0.16 }}
              style={{
                position: 'fixed',
                top: coords.top,
                left: coords.left,
                width: 'min(340px, calc(100vw - 24px))',
                zIndex: 80,
              }}
              className="rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl p-4 space-y-3 dark:bg-[#1a1f2e] dark:border-white/15 dark:text-slate-100"
            >
              {/* Popover header */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${statusVisual.badgeClass}`}
                  >
                    <StatusIcon status={booking.status} className="w-3 h-3" />
                    {statusVisual.label}
                  </span>
                  {canSeeDetails && booking.permitReference && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                      <FileBadge className="w-3 h-3 text-[#0077C8]" aria-hidden="true" />
                      {booking.permitReference}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsPinned(false);
                    setIsHovered(false);
                    triggerRef.current?.focus();
                  }}
                  aria-label="Close reservation quick details"
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 min-w-[32px] min-h-[32px] inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Event title & facility */}
              <div className="space-y-1">
                <h4 id={titleId} className="text-sm font-extrabold leading-snug text-slate-950 dark:text-white">
                  {displayTitle}
                </h4>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0077C8] dark:text-[#60b5f7]">
                  <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{facilityLabel}</span>
                </div>
                {institution && showInstitutionBadge && (
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{institution.name}</span>
                  </div>
                )}
              </div>

              {/* Time & Key Metadata */}
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 text-xs space-y-1.5 text-slate-700 dark:bg-white/5 dark:border-white/10 dark:text-slate-200">
                <div className="flex items-center gap-2">
                  <CalendarIcon className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                  <span className="font-semibold">{formatReadableDate(booking.date)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                  <span className="font-mono font-bold tabular-nums">
                    {formatTimeRange(booking.startTime, booking.endTime)}
                  </span>
                </div>
                {canSeeDetails ? (
                  <>
                    <div className="flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                      <span>
                        <strong>{booking.attendees}</strong> attendees · {booking.requesterName} ({booking.requesterRole})
                      </span>
                    </div>
                    {booking.purpose && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-200/70 dark:border-white/10">
                        <span className="font-semibold text-slate-800 dark:text-white">Purpose:</span> {booking.purpose}
                      </div>
                    )}
                    {booking.status === 'rejected' && booking.rejectionReason && (
                      <div className="text-[11px] text-red-800 bg-red-50 border border-red-200 rounded-lg p-2 dark:bg-red-950/50 dark:text-red-200 dark:border-red-500/30">
                        <strong>Rejection note:</strong> {booking.rejectionReason}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-200/70 dark:border-white/10">
                    This slot is reserved. Personal and organizer details are kept private.
                  </p>
                )}
              </div>

              {hasConflictWarning && booking.status === 'pending' && role === 'admin' && (
                <div className="text-[11px] font-semibold text-red-900 bg-red-50 border border-red-200 rounded-lg p-2">
                  Overlaps with an existing approved reservation on this facility.
                </div>
              )}

              {/* Permitted Quick Actions */}
              {(canAdminDecide || canCancel || canMoveBooking || canDownloadIcs) && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                  {canAdminDecide && onApprove && (
                    <button
                      type="button"
                      disabled={hasConflictWarning || isApproving}
                      onClick={async () => {
                        if (isApproving) return;
                        setIsApproving(true);
                        try {
                          await onApprove(booking.id);
                          setIsPinned(false);
                          setIsHovered(false);
                        } finally {
                          setIsApproving(false);
                        }
                      }}
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0077C8] hover:bg-[#005F9E] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {isApproving ? 'Approving...' : 'Approve'}
                    </button>
                  )}

                  {canAdminDecide && onRequestReject && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPinned(false);
                        setIsHovered(false);
                        onRequestReject(booking);
                      }}
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-red-300 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      Reject
                    </button>
                  )}

                  {canDownloadIcs && (
                    <button
                      type="button"
                      onClick={() => downloadBookingIcs(booking, facility, institution)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Add to calendar (.ics)
                    </button>
                  )}

                  {canMoveBooking && onRequestMove && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPinned(false);
                        setIsHovered(false);
                        onRequestMove(booking);
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Move className="w-3.5 h-3.5" aria-hidden="true" />
                      Move
                    </button>
                  )}

                  {canCancel && onRequestCancel && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPinned(false);
                        setIsHovered(false);
                        onRequestCancel(booking);
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-red-300 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Cancel
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        tabIndex={tabIndex}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        draggable={canMoveBooking}
        onDragStart={(e) => {
          if (!canMoveBooking || !onDragStartBooking) {
            e.preventDefault();
            return;
          }
          onDragStartBooking(booking, e);
        }}
        onDragEnd={() => onDragEndBooking?.()}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={() => {
          if (typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches) {
            // Keep keyboard focus calm: open details on Enter/Space so screen readers aren't flooded on tabbing
          }
        }}
        onClick={handleClick}
        onKeyDown={handleTriggerKeyDown}
        style={style}
        className={`${baseModeClass} ${
          isDragging ? 'opacity-45 ring-2 ring-[#0077C8]' : ''
        } focus-visible:outline-2 focus-visible:outline-[#0077C8] focus-visible:outline-offset-2 ${className}`}
      >
        {renderButtonContent()}
      </button>
      {popoverNode}
    </>
  );
};
