import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { BookingRequest, BookingStatus, Facility, Institution } from '../types';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Search,
  Plus,
  X,
  HelpCircle,
  AlertTriangle,
  SlidersHorizontal,
  Building2,
  Clock,
  Globe,
  UserCheck,
  RefreshCw,
} from 'lucide-react';
import { formatTimeRange, formatTo12Hour } from '../utils/timeFormat';
import { CalendarEventCard } from './CalendarEventCard';
import {
  CancelBookingDialog,
  MoveBookingDialog,
  RejectBookingDialog,
  ShortcutsHelpDialog,
} from './CalendarDialogs';
import {
  CALENDAR_END_HOUR,
  CALENDAR_HOUR_HEIGHT,
  CALENDAR_START_HOUR,
  CALENDAR_TOTAL_HOURS,
  CalendarFilterState,
  CalendarRole,
  CalendarSlotPrefill,
  CalendarUser,
  CalendarViewMode,
  STATUS_VISUALS,
  addDays,
  addMonths,
  assignOverlapColumns,
  canViewReservationDetails,
  createDefaultFilters,
  formatHourLabel,
  formatReadableDate,
  formatShortDayHeader,
  getMonthGridDates,
  getWeekDates,
  isSameDay,
  matchesCalendarFilters,
  minutesToHHmm,
  parseIsoDateLocal,
  parseTimeToMinutes,
  toLocalDateIso,
} from './calendarUtils';

export interface ReservationCalendarProps {
  bookings: BookingRequest[];
  facilities: Facility[];
  institutions?: Institution[];
  viewerRole?: CalendarRole;
  role?: CalendarRole;
  currentUser: CalendarUser | null;
  institutionId: string;
  authorizedFacilityIds?: string[];
  onCreate?: (prefill: CalendarSlotPrefill) => void;
  onUpdate?: (
    bookingId: string,
    updates: { date: string; startTime: string; endTime: string; facilityId?: string }
  ) => Promise<void> | void;
  onCancel?: (bookingId: string, reason?: string) => void;
  onApprove?: (bookingId: string) => Promise<unknown> | void;
  onReject?: (bookingId: string, reason: string) => void;
  checkConflict?: (
    facilityId: string,
    date: string,
    startTime: string,
    endTime: string,
    excludeBookingId?: string
  ) => { hasConflict: boolean; conflictingBooking?: BookingRequest };
  defaultView?: CalendarViewMode;
  allowCreate?: boolean;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS_LIST = Array.from(
  { length: CALENDAR_TOTAL_HOURS },
  (_, i) => CALENDAR_START_HOUR + i
);
const HALF_HOUR_SLOTS = Array.from(
  { length: CALENDAR_TOTAL_HOURS * 2 },
  (_, i) => CALENDAR_START_HOUR * 60 + i * 30
);

export const ReservationCalendar: React.FC<ReservationCalendarProps> = ({
  bookings,
  facilities,
  institutions = [],
  viewerRole,
  role: legacyRoleProp,
  currentUser,
  institutionId,
  authorizedFacilityIds,
  onCreate,
  onUpdate,
  onCancel,
  onApprove,
  onReject,
  checkConflict,
  defaultView = 'month',
  allowCreate = true,
  isLoading = false,
  error = null,
  onRetry,
}) => {
  const role: CalendarRole = viewerRole ?? legacyRoleProp ?? 'end-user';
  const prefersReducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);

  // Responsive breakpoint tracking
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1200
  );

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      const handleResize = () => setContainerWidth(window.innerWidth);
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isMobile = containerWidth > 0 && containerWidth < 700;
  const isTablet = containerWidth >= 700 && containerWidth < 1000;

  // View & Date State (strictly component state, never URL)
  const [view, setView] = useState<CalendarViewMode>(defaultView);
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [focusedDateIso, setFocusedDateIso] = useState<string>(() => toLocalDateIso(new Date()));
  const [tabletDayOffset, setTabletDayOffset] = useState<number>(0);
  const [filters, setFilters] = useState<CalendarFilterState>(() => createDefaultFilters());
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');
  const [nowTick, setNowTick] = useState<Date>(() => new Date());

  // Popover & Dialog state
  const [overflowDayIso, setOverflowDayIso] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<BookingRequest | null>(null);
  const [rejectTarget, setRejectTarget] = useState<BookingRequest | null>(null);
  const [moveProposal, setMoveProposal] = useState<{
    booking: BookingRequest;
    date: string;
    startTime: string;
    endTime: string;
    facilityId: string;
  } | null>(null);
  const [showShortcutsHelp, setShowShortcutsHelp] = useState(false);

  // Interactive slot-range selection (Week / Day)
  const [slotFacilityId, setSlotFacilityId] = useState<string>(() => facilities[0]?.id || '');
  const [selectionState, setSelectionState] = useState<{
    dateIso: string;
    startMin: number;
    endMin: number;
    isDragging: boolean;
    awaitingEndClick: boolean;
    facilityId: string;
  } | null>(null);
  const [draggedBookingId, setDraggedBookingId] = useState<string | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);

  const canUpdate = Boolean(onUpdate);
  const canCreateSlots = Boolean(allowCreate && onCreate && role !== 'super-admin');

  // Keep live clock updated once per minute for the red "now" line
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(new Date()), 60000);
    return () => window.clearInterval(id);
  }, []);

  // Ensure default target facility stays synced when facility filter changes
  useEffect(() => {
    if (filters.facilityId !== 'all') {
      setSlotFacilityId(filters.facilityId);
    } else if (!facilities.some((f) => f.id === slotFacilityId)) {
      setSlotFacilityId(facilities[0]?.id || '');
    }
  }, [filters.facilityId, facilities, slotFacilityId]);

  // Enforce mobile/tablet view eligibility gracefully
  const effectiveView: CalendarViewMode = useMemo(() => {
    if (isMobile && (view === 'week' || view === 'timeline')) return 'day';
    if (view === 'timeline' && role === 'end-user' && filters.facilityId === 'all') return 'week';
    return view;
  }, [isMobile, view, role, filters.facilityId]);

  const timelineEligible = !isMobile && (role !== 'end-user' || filters.facilityId !== 'all');

  const facilityMap = useMemo(() => {
    const map = new Map<string, Facility>();
    for (const f of facilities) map.set(f.id, f);
    return map;
  }, [facilities]);

  const institutionMap = useMemo(() => {
    const map = new Map<string, Institution>();
    for (const inst of institutions) map.set(inst.id, inst);
    return map;
  }, [institutions]);

  const availableVenueTypes = useMemo(() => {
    const types = new Set<string>();
    for (const f of facilities) {
      if (f.type) types.add(f.type);
    }
    return Array.from(types).sort();
  }, [facilities]);

  const scopedFacilities = useMemo(() => {
    return facilities.filter((f) => {
      if (filters.institutionId !== 'all' && f.institutionId !== filters.institutionId) return false;
      if (filters.venueType !== 'all' && f.type !== filters.venueType) return false;
      if (filters.facilityId !== 'all' && f.id !== filters.facilityId) return false;
      return true;
    });
  }, [facilities, filters.institutionId, filters.venueType, filters.facilityId]);

  // Filtered bookings with strict privacy masking preserved
  const filteredBookings = useMemo(() => {
    return bookings.filter((booking) => {
      const facility = facilityMap.get(booking.facilityId);
      const canSee = canViewReservationDetails(
        booking,
        role,
        currentUser,
        institutionId,
        authorizedFacilityIds
      );
      return matchesCalendarFilters(booking, facility, filters, canSee, currentUser);
    });
  }, [bookings, facilityMap, role, currentUser, institutionId, authorizedFacilityIds, filters]);

  const bookingsByDate = useMemo(() => {
    const map = new Map<string, BookingRequest[]>();
    for (const b of filteredBookings) {
      const arr = map.get(b.date);
      if (arr) arr.push(b);
      else map.set(b.date, [b]);
    }
    for (const list of map.values()) {
      list.sort((a, b) => parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime));
    }
    return map;
  }, [filteredBookings]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (
      filters.statuses.length !== 2 ||
      !filters.statuses.includes('approved') ||
      !filters.statuses.includes('pending')
    ) {
      count += 1;
    }
    if (filters.venueType !== 'all') count += 1;
    if (filters.institutionId !== 'all') count += 1;
    if (filters.facilityId !== 'all') count += 1;
    if (filters.onlyMine) count += 1;
    if (filters.onlyExternal) count += 1;
    if (filters.searchQuery.trim()) count += 1;
    return count;
  }, [filters]);

  const announce = useCallback((text: string) => {
    setLiveAnnouncement(text);
  }, []);

  // Navigation Handlers
  const handleNavigatePrev = useCallback(() => {
    setSelectionState(null);
    if (effectiveView === 'month') {
      const next = addMonths(anchorDate, -1);
      setAnchorDate(next);
      setFocusedDateIso(toLocalDateIso(next));
      announce(`Showing ${next.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`);
    } else if (effectiveView === 'week') {
      if (isTablet && tabletDayOffset > 0) {
        setTabletDayOffset((o) => Math.max(0, o - 3));
        return;
      }
      const next = addDays(anchorDate, -7);
      setAnchorDate(next);
      setFocusedDateIso(toLocalDateIso(next));
      setTabletDayOffset(isTablet ? 4 : 0);
      announce(`Week of ${formatReadableDate(getWeekDates(next)[0])}`);
    } else if (effectiveView === 'day' || effectiveView === 'timeline') {
      const next = addDays(anchorDate, -1);
      setAnchorDate(next);
      setFocusedDateIso(toLocalDateIso(next));
      announce(formatReadableDate(next));
    } else {
      const next = addMonths(anchorDate, -1);
      setAnchorDate(next);
      announce(`Agenda for ${next.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`);
    }
  }, [effectiveView, anchorDate, isTablet, tabletDayOffset, announce]);

  const handleNavigateNext = useCallback(() => {
    setSelectionState(null);
    if (effectiveView === 'month') {
      const next = addMonths(anchorDate, 1);
      setAnchorDate(next);
      setFocusedDateIso(toLocalDateIso(next));
      announce(`Showing ${next.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`);
    } else if (effectiveView === 'week') {
      if (isTablet && tabletDayOffset < 4) {
        setTabletDayOffset((o) => Math.min(4, o + 3));
        return;
      }
      const next = addDays(anchorDate, 7);
      setAnchorDate(next);
      setFocusedDateIso(toLocalDateIso(next));
      setTabletDayOffset(0);
      announce(`Week of ${formatReadableDate(getWeekDates(next)[0])}`);
    } else if (effectiveView === 'day' || effectiveView === 'timeline') {
      const next = addDays(anchorDate, 1);
      setAnchorDate(next);
      setFocusedDateIso(toLocalDateIso(next));
      announce(formatReadableDate(next));
    } else {
      const next = addMonths(anchorDate, 1);
      setAnchorDate(next);
      announce(`Agenda for ${next.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`);
    }
  }, [effectiveView, anchorDate, isTablet, tabletDayOffset, announce]);

  const handleGoToday = useCallback(() => {
    const today = new Date();
    setSelectionState(null);
    setAnchorDate(today);
    setFocusedDateIso(toLocalDateIso(today));
    if (isTablet) {
      const dow = today.getDay();
      setTabletDayOffset(Math.min(4, Math.max(0, dow - 1)));
    }
    announce(`Jumped to today, ${formatReadableDate(today)}`);
  }, [isTablet, announce]);

  const switchView = useCallback(
    (nextView: CalendarViewMode) => {
      if (isMobile && (nextView === 'week' || nextView === 'timeline')) return;
      if (nextView === 'timeline' && !timelineEligible) return;
      setSelectionState(null);
      setOverflowDayIso(null);
      setView(nextView);
      announce(`Switched to ${nextView} view`);
    },
    [isMobile, timelineEligible, announce]
  );

  // Global keyboard shortcuts (disabled when typing or inside modals)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (cancelTarget || rejectTarget || moveProposal || showShortcutsHelp) {
        return;
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'm') {
        e.preventDefault();
        switchView('month');
      } else if (key === 'w' && !isMobile) {
        e.preventDefault();
        switchView('week');
      } else if (key === 'd') {
        e.preventDefault();
        switchView('day');
      } else if (key === 'l') {
        e.preventDefault();
        switchView('list');
      } else if (key === 't') {
        e.preventDefault();
        handleGoToday();
      } else if (key === 'n' && canCreateSlots && onCreate) {
        e.preventDefault();
        onCreate({
          facilityId: slotFacilityId || facilities[0]?.id || '',
          date: focusedDateIso || toLocalDateIso(anchorDate),
          startTime: '09:00',
          endTime: '11:00',
        });
      } else if (e.key === '?') {
        e.preventDefault();
        setShowShortcutsHelp((prev) => !prev);
      } else if (e.key === 'Escape') {
        setOverflowDayIso(null);
        setSelectionState(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    switchView,
    isMobile,
    handleGoToday,
    canCreateSlots,
    onCreate,
    slotFacilityId,
    facilities,
    focusedDateIso,
    anchorDate,
    cancelTarget,
    rejectTarget,
    moveProposal,
    showShortcutsHelp,
  ]);

  // Conflict check for active range selection
  const selectionConflict = useMemo(() => {
    if (!selectionState) return { hasConflict: false as const };
    const startMin = Math.min(selectionState.startMin, selectionState.endMin);
    const endMin = Math.max(selectionState.startMin, selectionState.endMin) + 30;
    const startTime = minutesToHHmm(startMin);
    const endTime = minutesToHHmm(Math.min(CALENDAR_END_HOUR * 60, endMin));
    const facId = selectionState.facilityId;
    if (!facId) return { hasConflict: false as const };

    if (checkConflict) {
      return checkConflict(facId, selectionState.dateIso, startTime, endTime);
    }

    const dayList = bookings.filter(
      (b) => b.facilityId === facId && b.date === selectionState.dateIso && b.status === 'approved'
    );
    const conflictingBooking = dayList.find((b) => {
      const bStart = parseTimeToMinutes(b.startTime);
      const bEnd = parseTimeToMinutes(b.endTime);
      return startMin < bEnd && Math.min(CALENDAR_END_HOUR * 60, endMin) > bStart;
    });
    return { hasConflict: Boolean(conflictingBooking), conflictingBooking };
  }, [selectionState, checkConflict, bookings]);

  // Complete mouse drag selection on pointerup anywhere
  useEffect(() => {
    if (!selectionState?.isDragging) return;
    const handlePointerUp = () => {
      setSelectionState((prev) => {
        if (!prev) return null;
        return { ...prev, isDragging: false, awaitingEndClick: false };
      });
    };
    window.addEventListener('pointerup', handlePointerUp);
    return () => window.removeEventListener('pointerup', handlePointerUp);
  }, [selectionState?.isDragging]);

  const handleOpenSelectedRangeInForm = () => {
    if (!selectionState || !onCreate || selectionConflict.hasConflict) return;
    const startMin = Math.min(selectionState.startMin, selectionState.endMin);
    const endMin = Math.min(
      CALENDAR_END_HOUR * 60,
      Math.max(selectionState.startMin, selectionState.endMin) + 30
    );
    onCreate({
      facilityId: selectionState.facilityId || slotFacilityId || facilities[0]?.id || '',
      date: selectionState.dateIso,
      startTime: minutesToHHmm(startMin),
      endTime: minutesToHHmm(endMin),
    });
    setSelectionState(null);
  };

  const handleSlotActivate = (dateIso: string, slotMin: number, explicitFacilityId?: string) => {
    if (!canCreateSlots) return;
    const targetFac = explicitFacilityId || slotFacilityId || facilities[0]?.id || '';

    // Two-step click/tap/keyboard selection on same date
    if (
      selectionState &&
      selectionState.awaitingEndClick &&
      selectionState.dateIso === dateIso &&
      selectionState.facilityId === targetFac
    ) {
      setSelectionState({
        dateIso,
        startMin: Math.min(selectionState.startMin, slotMin),
        endMin: Math.max(selectionState.startMin, slotMin),
        isDragging: false,
        awaitingEndClick: false,
        facilityId: targetFac,
      });
      announce(`Range selected: ${formatTo12Hour(minutesToHHmm(Math.min(selectionState.startMin, slotMin)))} to ${formatTo12Hour(minutesToHHmm(Math.min(CALENDAR_END_HOUR * 60, Math.max(selectionState.startMin, slotMin) + 30)))}`);
      return;
    }

    setSelectionState({
      dateIso,
      startMin: slotMin,
      endMin: Math.min(CALENDAR_END_HOUR * 60 - 30, slotMin + 30),
      isDragging: false,
      awaitingEndClick: true,
      facilityId: targetFac,
    });
    announce(`Start time selected at ${formatTo12Hour(minutesToHHmm(slotMin))}. Pick an end slot or confirm.`);
  };

  const handleSlotPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    dateIso: string,
    slotMin: number,
    explicitFacilityId?: string
  ) => {
    if (!canCreateSlots || e.pointerType !== 'mouse' || e.button !== 0) return;
    const targetFac = explicitFacilityId || slotFacilityId || facilities[0]?.id || '';
    if (
      selectionState &&
      selectionState.awaitingEndClick &&
      selectionState.dateIso === dateIso
    ) {
      return; // Let second click finalize clean click-click flow
    }
    setSelectionState({
      dateIso,
      startMin: slotMin,
      endMin: slotMin,
      isDragging: true,
      awaitingEndClick: false,
      facilityId: targetFac,
    });
  };

  const handleSlotPointerEnter = (dateIso: string, slotMin: number) => {
    if (!selectionState?.isDragging || selectionState.dateIso !== dateIso) return;
    setSelectionState((prev) => (prev ? { ...prev, endMin: slotMin } : null));
  };

  // Drag-and-drop reschedule handlers (only active when onUpdate is provided)
  const handleDragStartBooking = (
    booking: BookingRequest,
    e: React.DragEvent<HTMLButtonElement>
  ) => {
    if (!canUpdate) {
      e.preventDefault();
      return;
    }
    setDraggedBookingId(booking.id);
    e.dataTransfer.setData('text/plain', booking.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropOnTarget = (dateIso: string, targetStartMinutes?: number, targetFacilityId?: string) => {
    if (!canUpdate || !draggedBookingId) return;
    const booking = bookings.find((b) => b.id === draggedBookingId);
    setDraggedBookingId(null);
    setDropTargetKey(null);
    if (!booking) return;

    const origStart = parseTimeToMinutes(booking.startTime);
    const origEnd = parseTimeToMinutes(booking.endTime);
    const duration = Math.max(30, origEnd - origStart);
    const newStartMin = targetStartMinutes ?? origStart;
    const clampedStart = Math.max(
      CALENDAR_START_HOUR * 60,
      Math.min(CALENDAR_END_HOUR * 60 - duration, newStartMin)
    );
    const newEndMin = clampedStart + duration;

    setMoveProposal({
      booking,
      date: dateIso,
      startTime: minutesToHHmm(clampedStart),
      endTime: minutesToHHmm(newEndMin),
      facilityId: targetFacilityId || booking.facilityId,
    });
  };

  // Dates for active views
  const monthDates = useMemo(() => getMonthGridDates(anchorDate), [anchorDate]);
  const fullWeekDates = useMemo(() => getWeekDates(anchorDate), [anchorDate]);
  const visibleWeekDates = useMemo(() => {
    if (isTablet) return fullWeekDates.slice(tabletDayOffset, tabletDayOffset + 3);
    return fullWeekDates;
  }, [fullWeekDates, isTablet, tabletDayOffset]);

  const headerTitle = useMemo(() => {
    if (effectiveView === 'month') {
      return anchorDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    }
    if (effectiveView === 'week') {
      const first = visibleWeekDates[0];
      const last = visibleWeekDates[visibleWeekDates.length - 1];
      const sameMonth = first.getMonth() === last.getMonth();
      if (sameMonth) {
        return `${first.toLocaleDateString('en-US', { month: 'short' })} ${first.getDate()} – ${last.getDate()}, ${last.getFullYear()}`;
      }
      return `${first.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${last.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    }
    if (effectiveView === 'day' || effectiveView === 'timeline') {
      return anchorDate.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
    return `Agenda · ${anchorDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`;
  }, [effectiveView, anchorDate, visibleWeekDates]);

  // List View grouped dates for anchor month (plus any upcoming dates if month is empty)
  const listGroups = useMemo(() => {
    const monthPrefix = `${anchorDate.getFullYear()}-${String(anchorDate.getMonth() + 1).padStart(2, '0')}`;
    const inMonth = filteredBookings.filter((b) => b.date.startsWith(monthPrefix));
    const grouped = new Map<string, BookingRequest[]>();
    for (const b of inMonth) {
      const existing = grouped.get(b.date);
      if (existing) existing.push(b);
      else grouped.set(b.date, [b]);
    }
    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateIso, items]) => ({
        dateIso,
        items: [...items].sort((a, b) => parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime)),
      }));
  }, [filteredBookings, anchorDate]);

  // Red "now" timeline offset
  const todayIso = toLocalDateIso(nowTick);
  const nowMinutes = nowTick.getHours() * 60 + nowTick.getMinutes();
  const isNowInScheduleHours =
    nowMinutes >= CALENDAR_START_HOUR * 60 && nowMinutes <= CALENDAR_END_HOUR * 60;
  const nowOffsetPx = ((nowMinutes - CALENDAR_START_HOUR * 60) / 60) * CALENDAR_HOUR_HEIGHT;

  // Toggle status filter helper
  const toggleStatusFilter = (status: BookingStatus) => {
    setFilters((prev) => {
      const exists = prev.statuses.includes(status);
      const next = exists
        ? prev.statuses.filter((s) => s !== status)
        : [...prev.statuses, status];
      return { ...prev, statuses: next };
    });
  };

  // Loading Skeleton View
  if (isLoading) {
    return (
      <div ref={rootRef} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:bg-white/5 dark:border-white/15">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="h-9 w-56 rounded-xl bg-slate-200 dark:bg-white/10 motion-safe:animate-pulse" />
          <div className="h-9 w-72 rounded-xl bg-slate-200 dark:bg-white/10 motion-safe:animate-pulse" />
        </div>
        <div className="h-9 w-full rounded-xl bg-slate-100 dark:bg-white/5 motion-safe:animate-pulse" />
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 14 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 rounded-xl bg-slate-100 dark:bg-white/5 motion-safe:animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  // Error State View
  if (error) {
    return (
      <div
        ref={rootRef}
        role="alert"
        className="rounded-2xl border border-red-300 bg-red-50/70 p-8 text-center space-y-3 dark:bg-red-950/30 dark:border-red-500/30"
      >
        <AlertTriangle className="w-8 h-8 text-[#EE2726] mx-auto" aria-hidden="true" />
        <h3 className="text-base font-extrabold text-slate-950 dark:text-white">
          Unable to load calendar schedule
        </h3>
        <p className="text-xs text-slate-700 dark:text-slate-300 max-w-md mx-auto">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0077C8] hover:bg-[#005F9E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Try Again
          </button>
        )}
      </div>
    );
  }

  // Helper to render Week or Day multi-column time grid
  const renderTimeGrid = (dates: Date[], isSingleDay: boolean) => {
    const colCount = dates.length;
    const totalHeight = CALENDAR_TOTAL_HOURS * CALENDAR_HOUR_HEIGHT;

    const selStartMin = selectionState
      ? Math.min(selectionState.startMin, selectionState.endMin)
      : 0;
    const selEndMin = selectionState
      ? Math.min(CALENDAR_END_HOUR * 60, Math.max(selectionState.startMin, selectionState.endMin) + 30)
      : 0;
    const selTopPx = ((selStartMin - CALENDAR_START_HOUR * 60) / 60) * CALENDAR_HOUR_HEIGHT;
    const selHeightPx = Math.max(30, ((selEndMin - selStartMin) / 60) * CALENDAR_HOUR_HEIGHT);

    return (
      <div className="space-y-3">
        {/* Interactive Slot Creation Guide Bar */}
        {canCreateSlots && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/90 px-3.5 py-2 text-xs dark:bg-white/5 dark:border-white/15">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Click or drag time slots to reserve:
              </span>
              <label htmlFor="cal-slot-facility" className="sr-only">
                Facility for slot selection
              </label>
              <select
                id="cal-slot-facility"
                value={slotFacilityId}
                onChange={(e) => {
                  setSlotFacilityId(e.target.value);
                  setSelectionState(null);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 dark:bg-[#1a1f2e] dark:border-white/20 dark:text-white"
              >
                {facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.capacity} cap)
                  </option>
                ))}
              </select>
            </div>

            {selectionState ? (
              <div className="flex flex-wrap items-center gap-2">
                {selectionConflict.hasConflict ? (
                  <span
                    role="alert"
                    className="inline-flex items-center gap-1.5 font-bold text-[#991B1B] bg-red-100 border border-[#EE2726]/60 px-2.5 py-1 rounded-lg smartspace-conflict-shake dark:bg-red-950/60 dark:text-red-200"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Conflict with {selectionConflict.conflictingBooking?.status || 'existing'} reservation
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenSelectedRangeInForm}
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-[#8CC63F] hover:bg-[#7BB630] text-[#0B1528] font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Request {formatTo12Hour(minutesToHHmm(selStartMin))} – {formatTo12Hour(minutesToHHmm(selEndMin))}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectionState(null)}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer dark:border-white/20 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  Clear
                </button>
              </div>
            ) : (
              <span className="text-[11px] text-slate-600 dark:text-slate-300">
                7:00 AM – 8:00 PM · 30-min steps
              </span>
            )}
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden dark:bg-[#131926]/80 dark:border-white/15">
          <div className="overflow-x-auto">
            <div style={{ minWidth: isSingleDay ? '320px' : isTablet ? '540px' : '760px' }}>
              {/* Sticky Day Headers */}
              <div
                className="sticky top-0 z-20 grid border-b border-slate-200 bg-slate-50/95 backdrop-blur-sm dark:bg-[#1a2234]/95 dark:border-white/15"
                style={{ gridTemplateColumns: `68px repeat(${colCount}, minmax(0, 1fr))` }}
              >
                <div className="p-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-end justify-end pr-2 dark:text-slate-400">
                  Time
                </div>
                {dates.map((d) => {
                  const iso = toLocalDateIso(d);
                  const isToday = iso === todayIso;
                  const meta = formatShortDayHeader(d);
                  return (
                    <div
                      key={iso}
                      className="border-l border-slate-200 p-2.5 text-center dark:border-white/10"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setAnchorDate(d);
                          setFocusedDateIso(iso);
                          if (!isSingleDay) switchView('day');
                        }}
                        aria-label={meta.full}
                        className="inline-flex flex-col items-center gap-0.5 cursor-pointer rounded-lg px-2 py-1 hover:bg-slate-200/60 dark:hover:bg-white/10"
                      >
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {meta.weekday}
                        </span>
                        <span
                          className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-sm font-extrabold tabular-nums ${
                            isToday
                              ? 'bg-[#0077C8] text-white'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {meta.dayNumber}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Scrollable Timeline Canvas */}
              <div className="max-h-[620px] overflow-y-auto relative">
                <div
                  className="grid relative"
                  style={{
                    gridTemplateColumns: `68px repeat(${colCount}, minmax(0, 1fr))`,
                    height: `${totalHeight}px`,
                  }}
                >
                  {/* Hour Labels Column */}
                  <div className="relative border-r border-slate-200 bg-slate-50/40 select-none dark:border-white/10 dark:bg-white/[0.02]">
                    {HOURS_LIST.map((hr, idx) => (
                      <div
                        key={hr}
                        style={{ height: `${CALENDAR_HOUR_HEIGHT}px` }}
                        className="relative pr-2 text-right"
                      >
                        <span
                          className={`text-[10px] font-mono font-semibold text-slate-500 dark:text-slate-400 ${
                            idx === 0 ? 'top-1' : '-top-2'
                          } relative`}
                        >
                          {formatHourLabel(hr)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Day Columns */}
                  {dates.map((d) => {
                    const iso = toLocalDateIso(d);
                    const isToday = iso === todayIso;
                    const dayBookings = bookingsByDate.get(iso) || [];
                    const positioned = assignOverlapColumns(dayBookings);
                    const isSelectedDay = selectionState?.dateIso === iso;

                    return (
                      <div
                        key={iso}
                        role="gridcell"
                        aria-label={formatReadableDate(d)}
                        className="relative border-l border-slate-200 dark:border-white/10"
                      >
                        {/* 30-min Interactive Grid Slots */}
                        {HALF_HOUR_SLOTS.map((slotMin, idx) => {
                          const isTopOfHour = idx % 2 === 0;
                          const slotKey = `${iso}-${slotMin}`;
                          const isDropOver = dropTargetKey === slotKey;
                          return (
                            <button
                              key={slotKey}
                              type="button"
                              aria-label={`${formatReadableDate(d)}, ${formatTo12Hour(minutesToHHmm(slotMin))}`}
                              onPointerDown={(e) => handleSlotPointerDown(e, iso, slotMin)}
                              onPointerEnter={() => handleSlotPointerEnter(iso, slotMin)}
                              onClick={() => handleSlotActivate(iso, slotMin)}
                              onDragOver={(e) => {
                                if (!canUpdate) return;
                                e.preventDefault();
                                setDropTargetKey(slotKey);
                              }}
                              onDragLeave={() => {
                                if (dropTargetKey === slotKey) setDropTargetKey(null);
                              }}
                              onDrop={(e) => {
                                if (!canUpdate) return;
                                e.preventDefault();
                                handleDropOnTarget(iso, slotMin);
                              }}
                              style={{ height: `${CALENDAR_HOUR_HEIGHT / 2}px` }}
                              className={`block w-full text-left transition-colors focus-visible:z-10 ${
                                isTopOfHour
                                  ? 'border-t border-slate-200/90 dark:border-white/10'
                                  : 'border-t border-dashed border-slate-100 dark:border-white/5'
                              } ${
                                isDropOver
                                  ? 'bg-[#0077C8]/20'
                                  : canCreateSlots
                                  ? 'hover:bg-[#0077C8]/[0.06] cursor-crosshair'
                                  : 'cursor-default'
                              }`}
                            />
                          );
                        })}

                        {/* Active User Selection Overlay */}
                        {isSelectedDay && (
                          <div
                            style={{
                              top: `${selTopPx}px`,
                              height: `${selHeightPx}px`,
                              left: '4px',
                              right: '4px',
                            }}
                            className={`pointer-events-none absolute z-10 rounded-lg border-2 px-2 py-1 text-xs font-extrabold flex flex-col justify-between ${
                              selectionConflict.hasConflict
                                ? 'border-[#EE2726] bg-[#EE2726]/20 text-[#991B1B] dark:text-red-100 smartspace-conflict-shake'
                                : 'border-[#4D7C0F] bg-[#8CC63F]/30 text-[#0B1528] dark:text-white'
                            }`}
                          >
                            <span className="truncate">
                              {selectionConflict.hasConflict ? 'Conflict' : 'Your selection'}
                            </span>
                            <span className="font-mono text-[10px]">
                              {formatTo12Hour(minutesToHHmm(selStartMin))} – {formatTo12Hour(minutesToHHmm(selEndMin))}
                            </span>
                          </div>
                        )}

                        {/* Live Red "Now" Line (Only real-time indicator allowed a pulsing dot) */}
                        {isToday && isNowInScheduleHours && (
                          <div
                            aria-hidden="true"
                            style={{ top: `${nowOffsetPx}px` }}
                            className="pointer-events-none absolute left-0 right-0 z-20 flex items-center"
                          >
                            <span className="w-2.5 h-2.5 -ml-1.5 rounded-full bg-[#EE2726] motion-safe:animate-pulse ring-2 ring-white dark:ring-[#131926]" />
                            <span className="h-[2px] flex-1 bg-[#EE2726]" />
                          </div>
                        )}

                        {/* Positioned Reservation Blocks */}
                        {positioned.map((item) => {
                          const topPx =
                            ((item.startMin - CALENDAR_START_HOUR * 60) / 60) *
                            CALENDAR_HOUR_HEIGHT;
                          const heightPx = Math.max(
                            26,
                            ((item.endMin - item.startMin) / 60) * CALENDAR_HOUR_HEIGHT
                          );
                          const widthPct = 100 / item.totalCols;
                          const leftPct = item.col * widthPct;
                          const fac = facilityMap.get(item.booking.facilityId);
                          const inst = institutionMap.get(item.booking.institutionId);

                          const conflictWarning =
                            item.booking.status === 'pending' && checkConflict
                              ? checkConflict(
                                  item.booking.facilityId,
                                  item.booking.date,
                                  item.booking.startTime,
                                  item.booking.endTime,
                                  item.booking.id
                                ).hasConflict
                              : false;

                          return (
                            <CalendarEventCard
                              key={item.booking.id}
                              booking={item.booking}
                              facility={fac}
                              institution={inst}
                              viewerRole={role}
                              currentUser={currentUser}
                              activeInstitutionId={institutionId}
                              authorizedFacilityIds={authorizedFacilityIds}
                              mode="block"
                              compact={heightPx < 48}
                              showInstitutionBadge={institutions.length > 1}
                              hasConflictWarning={conflictWarning}
                              canUpdate={canUpdate}
                              onApprove={onApprove}
                              onRequestReject={onReject ? (b) => setRejectTarget(b) : undefined}
                              onRequestCancel={onCancel ? (b) => setCancelTarget(b) : undefined}
                              onRequestMove={
                                canUpdate
                                  ? (b) =>
                                      setMoveProposal({
                                        booking: b,
                                        date: b.date,
                                        startTime: b.startTime,
                                        endTime: b.endTime,
                                        facilityId: b.facilityId,
                                      })
                                  : undefined
                              }
                              onDragStartBooking={handleDragStartBooking}
                              onDragEndBooking={() => setDraggedBookingId(null)}
                              isDragging={draggedBookingId === item.booking.id}
                              style={{
                                position: 'absolute',
                                top: `${topPx + 1}px`,
                                height: `${heightPx - 2}px`,
                                left: `calc(${leftPct}% + 2px)`,
                                width: `calc(${widthPct}% - 4px)`,
                                zIndex: 15,
                              }}
                            />
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      ref={rootRef}
      className="space-y-4 rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 sm:p-5 text-slate-900 shadow-xs dark:bg-[#101624]/85 dark:border-white/15 dark:text-slate-100"
    >
      {/* Accessibility live status region */}
      <div role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* TOP TOOLBAR */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Left: Navigation & Range Title */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:bg-white/5 dark:border-white/15">
            <button
              type="button"
              onClick={handleNavigatePrev}
              aria-label="Previous date range"
              className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-white hover:text-slate-950 cursor-pointer transition-colors dark:text-slate-200 dark:hover:bg-white/10"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleGoToday}
              className="min-h-[38px] px-3 rounded-lg text-xs font-bold text-slate-800 hover:bg-white cursor-pointer transition-colors dark:text-white dark:hover:bg-white/10"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleNavigateNext}
              aria-label="Next date range"
              className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-white hover:text-slate-950 cursor-pointer transition-colors dark:text-slate-200 dark:hover:bg-white/10"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <h2 className="font-editorial text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white px-1">
            {headerTitle}
          </h2>
        </div>

        {/* Center: Search */}
        <div className="relative flex-1 lg:max-w-xs">
          <Search
            className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="cal-search-input" className="sr-only">
            Search reservations
          </label>
          <input
            id="cal-search-input"
            type="search"
            value={filters.searchQuery}
            onChange={(e) => setFilters((prev) => ({ ...prev, searchQuery: e.target.value }))}
            placeholder={
              role === 'end-user'
                ? 'Search facility, your events, or time...'
                : 'Search event, facility, requester, ref...'
            }
            className="w-full min-h-[40px] pl-8 pr-8 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0077C8] focus:bg-white dark:bg-white/5 dark:border-white/15 dark:text-white dark:placeholder:text-slate-400"
          />
          {filters.searchQuery && (
            <button
              type="button"
              onClick={() => setFilters((prev) => ({ ...prev, searchQuery: '' }))}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Right: View Switcher + Shortcuts + New CTA */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Calendar view mode"
            className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100/90 p-0.5 dark:bg-white/5 dark:border-white/15"
          >
            {(
              [
                { id: 'month' as const, label: 'Month', show: true },
                { id: 'week' as const, label: 'Week', show: !isMobile },
                { id: 'day' as const, label: 'Day', show: true },
                { id: 'list' as const, label: 'List', show: true },
                { id: 'timeline' as const, label: 'Timeline', show: timelineEligible },
              ] as const
            )
              .filter((item) => item.show)
              .map((item) => {
                const isActive = effectiveView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => switchView(item.id)}
                    className={`relative min-h-[36px] px-2.5 sm:px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      isActive
                        ? 'text-white'
                        : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="smartspace-cal-view-indicator"
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 450, damping: 34 }
                        }
                        className="absolute inset-0 rounded-lg bg-[#0077C8]"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
          </div>

          <button
            type="button"
            onClick={() => setShowShortcutsHelp(true)}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
            className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer dark:bg-white/5 dark:border-white/15 dark:text-slate-200"
          >
            <HelpCircle className="w-4 h-4" aria-hidden="true" />
          </button>

          {canCreateSlots && onCreate && (
            <button
              type="button"
              onClick={() =>
                onCreate({
                  facilityId: slotFacilityId || facilities[0]?.id || '',
                  date: focusedDateIso || toLocalDateIso(anchorDate),
                  startTime: '09:00',
                  endTime: '11:00',
                })
              }
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#0077C8] hover:bg-[#005F9E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>New reservation</span>
            </button>
          )}
        </div>
      </div>

      {/* HORIZONTAL FILTER BAR WITH EDGE FADES */}
      <div className="relative">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 pr-6">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400 shrink-0 pr-1">
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            Filters
          </span>

          {/* Status Toggles */}
          {(['approved', 'pending', 'rejected'] as BookingStatus[]).map((status) => {
            const active = filters.statuses.includes(status);
            const vis = STATUS_VISUALS[status];
            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                onClick={() => toggleStatusFilter(status)}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-all ${
                  active
                    ? vis.badgeClass
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:bg-white/5 dark:border-white/15 dark:text-slate-300'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: active ? 'currentColor' : vis.dotColor }}
                />
                <span>{vis.shortLabel}</span>
              </button>
            );
          })}

          {/* Mine & External Toggles */}
          <button
            type="button"
            aria-pressed={filters.onlyMine}
            onClick={() => setFilters((prev) => ({ ...prev, onlyMine: !prev.onlyMine }))}
            className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
              filters.onlyMine
                ? 'bg-[#0B1528] text-white border-[#0B1528] dark:bg-[#0077C8] dark:border-[#0077C8]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:bg-white/5 dark:border-white/15 dark:text-slate-200'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mine</span>
          </button>

          <button
            type="button"
            aria-pressed={filters.onlyExternal}
            onClick={() => setFilters((prev) => ({ ...prev, onlyExternal: !prev.onlyExternal }))}
            className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
              filters.onlyExternal
                ? 'bg-indigo-700 text-white border-indigo-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:bg-white/5 dark:border-white/15 dark:text-slate-200'
            }`}
          >
            <Globe className="w-3.5 h-3.5" aria-hidden="true" />
            <span>External</span>
          </button>

          {/* Venue Type Select */}
          {availableVenueTypes.length > 0 && (
            <div className="shrink-0">
              <label htmlFor="cal-filter-venue-type" className="sr-only">
                Filter by venue type
              </label>
              <select
                id="cal-filter-venue-type"
                value={filters.venueType}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, venueType: e.target.value }))
                }
                className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 dark:bg-white/5 dark:border-white/15 dark:text-slate-100"
              >
                <option value="all">All venue types</option>
                {availableVenueTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Institution / Campus Select */}
          {institutions.length > 1 && (
            <div className="shrink-0">
              <label htmlFor="cal-filter-institution" className="sr-only">
                Filter by campus or institution
              </label>
              <select
                id="cal-filter-institution"
                value={filters.institutionId}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    institutionId: e.target.value,
                    facilityId: 'all',
                  }))
                }
                className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 dark:bg-white/5 dark:border-white/15 dark:text-slate-100"
              >
                <option value="all">All campuses ({institutions.length})</option>
                {institutions.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.shortName} · {inst.campus}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Facility Select */}
          <div className="shrink-0">
            <label htmlFor="cal-filter-facility" className="sr-only">
              Filter by facility
            </label>
            <select
              id="cal-filter-facility"
              value={filters.facilityId}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, facilityId: e.target.value }))
              }
              className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 max-w-[210px] dark:bg-white/5 dark:border-white/15 dark:text-slate-100"
            >
              <option value="all">All facilities ({facilities.length})</option>
              {facilities
                .filter(
                  (f) => filters.institutionId === 'all' || f.institutionId === filters.institutionId
                )
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
            </select>
          </div>

          {/* Active count & Clear */}
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={() => setFilters(createDefaultFilters())}
              className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold text-[#0077C8] hover:bg-[#0077C8]/10 inline-flex items-center gap-1 shrink-0 cursor-pointer dark:text-[#60b5f7]"
            >
              <span>Clear filters ({activeFilterCount})</span>
            </button>
          )}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-white/95 to-transparent dark:from-[#101624]/85"
        />
      </div>

      {/* VIEW BODY WITH MOTION TRANSITION */}
      <AnimatePresence mode="wait">
        <motion.div
          key={effectiveView}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
        >
          {/* ============================================================== */}
          {/* 1. MONTH VIEW (6x7 Grid + Mobile Compact Dots Agenda)          */}
          {/* ============================================================== */}
          {effectiveView === 'month' && (
            <div className="space-y-3">
              <div
                role="grid"
                aria-label={`${headerTitle} reservation month calendar`}
                className="rounded-2xl border border-slate-200 overflow-hidden bg-white dark:bg-[#131926]/80 dark:border-white/15"
              >
                {/* Weekday Header */}
                <div role="row" className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 dark:bg-white/5 dark:border-white/15">
                  {WEEKDAY_LABELS.map((wd) => (
                    <div
                      key={wd}
                      role="columnheader"
                      className="py-2 text-center text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                    >
                      {isMobile ? wd.slice(0, 1) : wd}
                    </div>
                  ))}
                </div>

                {/* 6 Weeks x 7 Days */}
                <div className="grid grid-cols-7">
                  {monthDates.map((date, idx) => {
                    const iso = toLocalDateIso(date);
                    const isCurrentMonth = date.getMonth() === anchorDate.getMonth();
                    const isToday = iso === todayIso;
                    const isFocused = iso === focusedDateIso;
                    const dayBookings = bookingsByDate.get(iso) || [];
                    const maxChips = 3;
                    const visibleChips = dayBookings.slice(0, maxChips);
                    const hiddenCount = Math.max(0, dayBookings.length - maxChips);

                    const handleCellKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
                      let nextDate: Date | null = null;
                      if (e.key === 'ArrowRight') nextDate = addDays(date, 1);
                      else if (e.key === 'ArrowLeft') nextDate = addDays(date, -1);
                      else if (e.key === 'ArrowDown') nextDate = addDays(date, 7);
                      else if (e.key === 'ArrowUp') nextDate = addDays(date, -7);
                      else if (e.key === 'Enter' && e.target === e.currentTarget) {
                        e.preventDefault();
                        setAnchorDate(date);
                        switchView('day');
                        return;
                      }
                      if (nextDate) {
                        e.preventDefault();
                        const nextIso = toLocalDateIso(nextDate);
                        setFocusedDateIso(nextIso);
                        if (nextDate.getMonth() !== anchorDate.getMonth()) {
                          setAnchorDate(nextDate);
                        }
                        const el = rootRef.current?.querySelector<HTMLElement>(
                          `[data-cal-day="${nextIso}"]`
                        );
                        el?.focus();
                      }
                    };

                    return (
                      <div
                        key={iso}
                        role="gridcell"
                        data-cal-day={iso}
                        tabIndex={isFocused ? 0 : -1}
                        aria-selected={isFocused}
                        aria-label={`${formatReadableDate(date)}, ${dayBookings.length} reservation${dayBookings.length === 1 ? '' : 's'}`}
                        onFocus={() => setFocusedDateIso(iso)}
                        onKeyDown={handleCellKeyDown}
                        onDragOver={(e) => {
                          if (!canUpdate) return;
                          e.preventDefault();
                          setDropTargetKey(iso);
                        }}
                        onDragLeave={() => {
                          if (dropTargetKey === iso) setDropTargetKey(null);
                        }}
                        onDrop={(e) => {
                          if (!canUpdate) return;
                          e.preventDefault();
                          handleDropOnTarget(iso);
                        }}
                        className={`relative border-t border-l border-slate-200/80 p-1.5 flex flex-col gap-1 transition-colors dark:border-white/10 ${
                          idx < 7 ? 'border-t-0' : ''
                        } ${idx % 7 === 0 ? 'border-l-0' : ''} ${
                          isMobile ? 'min-h-[64px]' : 'min-h-[112px]'
                        } ${
                          !isCurrentMonth
                            ? 'bg-slate-50/75 text-slate-400 dark:bg-white/[0.02] dark:text-slate-500'
                            : 'bg-white dark:bg-transparent'
                        } ${
                          dropTargetKey === iso ? 'ring-2 ring-inset ring-[#0077C8] bg-[#0077C8]/10' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setFocusedDateIso(iso);
                              setAnchorDate(date);
                              if (!isMobile) {
                                switchView('day');
                              }
                            }}
                            aria-label={`View ${formatReadableDate(date)}`}
                            className={`w-7 h-7 rounded-full text-xs font-extrabold tabular-nums inline-flex items-center justify-center cursor-pointer transition-colors ${
                              isToday
                                ? 'bg-[#0077C8] text-white'
                                : isFocused && isMobile
                                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                                : isCurrentMonth
                                ? 'text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/10'
                                : 'text-slate-400 hover:bg-slate-100 dark:text-slate-500'
                            }`}
                          >
                            {date.getDate()}
                          </button>

                          {!isMobile && canCreateSlots && onCreate && (
                            <button
                              type="button"
                              onClick={() =>
                                onCreate({
                                  facilityId: slotFacilityId || facilities[0]?.id || '',
                                  date: iso,
                                  startTime: '09:00',
                                  endTime: '11:00',
                                })
                              }
                              aria-label={`Request reservation on ${formatReadableDate(date)}`}
                              className="opacity-0 hover:opacity-100 focus:opacity-100 w-6 h-6 rounded-md text-slate-500 hover:text-[#0077C8] hover:bg-[#0077C8]/10 inline-flex items-center justify-center cursor-pointer transition-opacity"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>

                        {/* Mobile compact dots vs Desktop event chips */}
                        {isMobile ? (
                          <div className="flex flex-wrap items-center justify-center gap-1 pt-1">
                            {dayBookings.slice(0, 4).map((b) => (
                              <span
                                key={b.id}
                                aria-hidden="true"
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ backgroundColor: STATUS_VISUALS[b.status].dotColor }}
                              />
                            ))}
                            {dayBookings.length > 4 && (
                              <span className="text-[9px] font-bold text-slate-500">
                                +{dayBookings.length - 4}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-1">
                            {visibleChips.map((b) => {
                              const fac = facilityMap.get(b.facilityId);
                              const inst = institutionMap.get(b.institutionId);
                              return (
                                <CalendarEventCard
                                  key={b.id}
                                  booking={b}
                                  facility={fac}
                                  institution={inst}
                                  viewerRole={role}
                                  currentUser={currentUser}
                                  activeInstitutionId={institutionId}
                                  authorizedFacilityIds={authorizedFacilityIds}
                                  mode="chip"
                                  showInstitutionBadge={institutions.length > 1}
                                  canUpdate={canUpdate}
                                  onApprove={onApprove}
                                  onRequestReject={onReject ? (bk) => setRejectTarget(bk) : undefined}
                                  onRequestCancel={onCancel ? (bk) => setCancelTarget(bk) : undefined}
                                  onRequestMove={
                                    canUpdate
                                      ? (bk) =>
                                          setMoveProposal({
                                            booking: bk,
                                            date: bk.date,
                                            startTime: bk.startTime,
                                            endTime: bk.endTime,
                                            facilityId: bk.facilityId,
                                          })
                                      : undefined
                                  }
                                  onDragStartBooking={handleDragStartBooking}
                                  onDragEndBooking={() => setDraggedBookingId(null)}
                                  isDragging={draggedBookingId === b.id}
                                />
                              );
                            })}

                            {hiddenCount > 0 && (
                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOverflowDayIso((prev) => (prev === iso ? null : iso))
                                  }
                                  className="w-full text-left px-1.5 py-0.5 rounded text-[11px] font-bold text-[#0077C8] hover:bg-[#0077C8]/10 cursor-pointer dark:text-[#60b5f7]"
                                >
                                  +{hiddenCount} more
                                </button>

                                {overflowDayIso === iso && (
                                  <div
                                    role="dialog"
                                    aria-label={`All reservations for ${formatReadableDate(date)}`}
                                    className="absolute left-0 top-full mt-1 z-30 w-64 rounded-xl border border-slate-200 bg-white shadow-xl p-2.5 space-y-1.5 dark:bg-[#1a2234] dark:border-white/20"
                                  >
                                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 dark:border-white/10">
                                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                                        {formatReadableDate(date)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setOverflowDayIso(null)}
                                        aria-label="Close day list"
                                        className="p-1 rounded text-slate-500 hover:text-slate-900 cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                                      </button>
                                    </div>
                                    <div className="max-h-52 overflow-y-auto space-y-1">
                                      {dayBookings.map((b) => (
                                        <CalendarEventCard
                                          key={b.id}
                                          booking={b}
                                          facility={facilityMap.get(b.facilityId)}
                                          institution={institutionMap.get(b.institutionId)}
                                          viewerRole={role}
                                          currentUser={currentUser}
                                          activeInstitutionId={institutionId}
                                          authorizedFacilityIds={authorizedFacilityIds}
                                          mode="chip"
                                          canUpdate={canUpdate}
                                          onApprove={onApprove}
                                          onRequestReject={onReject ? (bk) => setRejectTarget(bk) : undefined}
                                          onRequestCancel={onCancel ? (bk) => setCancelTarget(bk) : undefined}
                                        />
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Mobile tapped-day agenda panel under compact Month dot grid */}
              {isMobile && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5 dark:bg-white/5 dark:border-white/15">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {formatReadableDate(focusedDateIso)}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setAnchorDate(parseIsoDateLocal(focusedDateIso));
                        switchView('day');
                      }}
                      className="text-xs font-bold text-[#0077C8] hover:underline cursor-pointer dark:text-[#60b5f7]"
                    >
                      Open Day View
                    </button>
                  </div>
                  {(bookingsByDate.get(focusedDateIso) || []).length === 0 ? (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      No reservations on this date.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {(bookingsByDate.get(focusedDateIso) || []).map((b) => (
                        <CalendarEventCard
                          key={b.id}
                          booking={b}
                          facility={facilityMap.get(b.facilityId)}
                          institution={institutionMap.get(b.institutionId)}
                          viewerRole={role}
                          currentUser={currentUser}
                          activeInstitutionId={institutionId}
                          authorizedFacilityIds={authorizedFacilityIds}
                          mode="list"
                          showInstitutionBadge={institutions.length > 1}
                          onApprove={onApprove}
                          onRequestReject={onReject ? (bk) => setRejectTarget(bk) : undefined}
                          onRequestCancel={onCancel ? (bk) => setCancelTarget(bk) : undefined}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* 2. WEEK VIEW (7-col desktop / 3-day sliding tablet)            */}
          {/* ============================================================== */}
          {effectiveView === 'week' && renderTimeGrid(visibleWeekDates, false)}

          {/* ============================================================== */}
          {/* 3. DAY VIEW (Mini Month Picker + Single Day Schedule)          */}
          {/* ============================================================== */}
          {effectiveView === 'day' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Compact Mini Month Picker */}
              <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5 dark:bg-white/5 dark:border-white/15">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {anchorDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setAnchorDate((d) => addMonths(d, -1))}
                      aria-label="Previous month in mini picker"
                      className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnchorDate((d) => addMonths(d, 1))}
                      aria-label="Next month in mini picker"
                      className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-0.5 text-center">
                  {WEEKDAY_LABELS.map((wd) => (
                    <span key={wd} className="text-[10px] font-bold text-slate-500 py-1 dark:text-slate-400">
                      {wd.slice(0, 1)}
                    </span>
                  ))}
                  {monthDates.map((d) => {
                    const iso = toLocalDateIso(d);
                    const isSelected = isSameDay(d, anchorDate);
                    const isToday = iso === todayIso;
                    const inMonth = d.getMonth() === anchorDate.getMonth();
                    const hasEvents = (bookingsByDate.get(iso) || []).length > 0;
                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => {
                          setAnchorDate(d);
                          setFocusedDateIso(iso);
                        }}
                        aria-label={formatReadableDate(d)}
                        className={`relative h-8 rounded-lg text-[11px] font-bold tabular-nums flex flex-col items-center justify-center cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#0077C8] text-white'
                            : isToday
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                            : inMonth
                            ? 'text-slate-800 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-white/10'
                            : 'text-slate-400 dark:text-slate-600'
                        }`}
                      >
                        <span>{d.getDate()}</span>
                        {hasEvents && (
                          <span
                            aria-hidden="true"
                            className={`w-1 h-1 rounded-full ${
                              isSelected ? 'bg-white' : 'bg-[#0077C8]'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Single Day Timed Grid */}
              <div className="lg:col-span-9">{renderTimeGrid([anchorDate], true)}</div>
            </div>
          )}

          {/* ============================================================== */}
          {/* 4. LIST / AGENDA VIEW                                          */}
          {/* ============================================================== */}
          {effectiveView === 'list' && (
            <div className="space-y-4">
              {listGroups.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-10 text-center space-y-2.5 dark:bg-white/5 dark:border-white/15">
                  <CalendarIcon className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    No reservations in this range.
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                    Try adjusting the active filters or switching to another month to inspect other campus reservations.
                  </p>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setFilters(createDefaultFilters())}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer dark:bg-white dark:text-slate-900"
                    >
                      Reset filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {listGroups.map(({ dateIso, items }) => (
                    <section key={dateIso} aria-label={formatReadableDate(dateIso)} className="space-y-2">
                      <div className="sticky top-0 z-10 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/95 backdrop-blur-sm px-3.5 py-2 dark:bg-[#1a2234]/95 dark:border-white/15">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                            {formatReadableDate(dateIso)}
                          </span>
                          {dateIso === todayIso && (
                            <span className="px-2 py-0.5 rounded-md bg-[#0077C8] text-white text-[10px] font-bold">
                              Today
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                          {items.length} booking{items.length === 1 ? '' : 's'}
                        </span>
                      </div>

                      <div className="space-y-2 pl-1">
                        {items.map((b) => (
                          <CalendarEventCard
                            key={b.id}
                            booking={b}
                            facility={facilityMap.get(b.facilityId)}
                            institution={institutionMap.get(b.institutionId)}
                            viewerRole={role}
                            currentUser={currentUser}
                            activeInstitutionId={institutionId}
                            authorizedFacilityIds={authorizedFacilityIds}
                            mode="list"
                            showInstitutionBadge={institutions.length > 1}
                            hasConflictWarning={
                              b.status === 'pending' && checkConflict
                                ? checkConflict(b.facilityId, b.date, b.startTime, b.endTime, b.id).hasConflict
                                : false
                            }
                            onApprove={onApprove}
                            onRequestReject={onReject ? (bk) => setRejectTarget(bk) : undefined}
                            onRequestCancel={onCancel ? (bk) => setCancelTarget(bk) : undefined}
                          />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* 5. TIMELINE VIEW (Facilities as Rows x Hours as Columns)       */}
          {/* ============================================================== */}
          {effectiveView === 'timeline' && (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto dark:bg-[#131926]/80 dark:border-white/15">
              {scopedFacilities.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-600 dark:text-slate-300">
                  No facilities match the selected filters.
                </div>
              ) : (
                <div className="min-w-[840px]">
                  {/* Timeline Header */}
                  <div
                    className="grid border-b border-slate-200 bg-slate-50 dark:bg-white/5 dark:border-white/15"
                    style={{ gridTemplateColumns: `210px repeat(${CALENDAR_TOTAL_HOURS}, minmax(52px, 1fr))` }}
                  >
                    <div className="sticky left-0 z-10 bg-slate-50 p-3 text-xs font-extrabold text-slate-800 border-r border-slate-200 dark:bg-[#1a2234] dark:text-white dark:border-white/15">
                      Facility ({scopedFacilities.length})
                    </div>
                    {HOURS_LIST.map((hr) => (
                      <div
                        key={hr}
                        className="p-2 text-center text-[10px] font-mono font-bold text-slate-600 border-l border-slate-200/80 dark:text-slate-300 dark:border-white/10"
                      >
                        {formatHourLabel(hr)}
                      </div>
                    ))}
                  </div>

                  {/* Facility Rows */}
                  {scopedFacilities.map((fac) => {
                    const dayDateIso = toLocalDateIso(anchorDate);
                    const facBookings = (bookingsByDate.get(dayDateIso) || []).filter(
                      (b) => b.facilityId === fac.id
                    );

                    return (
                      <div
                        key={fac.id}
                        className="grid border-t border-slate-200/80 dark:border-white/10"
                        style={{ gridTemplateColumns: `210px 1fr` }}
                      >
                        {/* Sticky Left Facility Label */}
                        <div className="sticky left-0 z-10 bg-white border-r border-slate-200 p-3 flex flex-col justify-center dark:bg-[#151c2c] dark:border-white/15">
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {fac.name}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {fac.building} · {fac.capacity} cap
                          </span>
                        </div>

                        {/* Horizontal Hours Track */}
                        <div className="relative h-14">
                          <div
                            className="grid h-full"
                            style={{
                              gridTemplateColumns: `repeat(${CALENDAR_TOTAL_HOURS}, minmax(52px, 1fr))`,
                            }}
                          >
                            {HOURS_LIST.map((hr) => (
                              <button
                                key={hr}
                                type="button"
                                disabled={!canCreateSlots || !onCreate}
                                onClick={() =>
                                  onCreate?.({
                                    facilityId: fac.id,
                                    date: dayDateIso,
                                    startTime: minutesToHHmm(hr * 60),
                                    endTime: minutesToHHmm(Math.min(CALENDAR_END_HOUR * 60, (hr + 1) * 60)),
                                  })
                                }
                                aria-label={`Select ${fac.name} at ${formatHourLabel(hr)} on ${formatReadableDate(dayDateIso)}`}
                                className={`h-full border-l border-slate-200/80 dark:border-white/10 ${
                                  canCreateSlots && onCreate
                                    ? 'hover:bg-[#0077C8]/10 cursor-pointer'
                                    : 'cursor-default'
                                }`}
                              />
                            ))}
                          </div>

                          {/* Event Bars */}
                          {facBookings.map((b) => {
                            const startMin = Math.max(
                              CALENDAR_START_HOUR * 60,
                              parseTimeToMinutes(b.startTime)
                            );
                            const endMin = Math.min(
                              CALENDAR_END_HOUR * 60,
                              Math.max(startMin + 30, parseTimeToMinutes(b.endTime))
                            );
                            const totalMinutes = CALENDAR_TOTAL_HOURS * 60;
                            const leftPct =
                              ((startMin - CALENDAR_START_HOUR * 60) / totalMinutes) * 100;
                            const widthPct = ((endMin - startMin) / totalMinutes) * 100;

                            return (
                              <CalendarEventCard
                                key={b.id}
                                booking={b}
                                facility={fac}
                                institution={institutionMap.get(b.institutionId)}
                                viewerRole={role}
                                currentUser={currentUser}
                                activeInstitutionId={institutionId}
                                authorizedFacilityIds={authorizedFacilityIds}
                                mode="timeline"
                                canUpdate={canUpdate}
                                onApprove={onApprove}
                                onRequestReject={onReject ? (bk) => setRejectTarget(bk) : undefined}
                                onRequestCancel={onCancel ? (bk) => setCancelTarget(bk) : undefined}
                                style={{
                                  position: 'absolute',
                                  top: '6px',
                                  bottom: '6px',
                                  left: `calc(${leftPct}% + 2px)`,
                                  width: `calc(${widthPct}% - 4px)`,
                                  zIndex: 12,
                                }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Legend & Role Privacy Footnote */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 text-[11px] text-slate-600 dark:border-white/15 dark:text-slate-300">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <span className="w-3 h-3 rounded-sm bg-[#0077C8]" aria-hidden="true" />
            Approved
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <span className="w-3 h-3 rounded-sm bg-[#FDB813] border border-[#B87D00]" aria-hidden="true" />
            Pending review
          </span>
          {filters.statuses.includes('rejected') && (
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-3 h-3 rounded-sm bg-[#FEE2E2] border border-[#EE2726]" aria-hidden="true" />
              Rejected
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {role === 'end-user' && (
            <span>Other users&apos; reservations are displayed as &ldquo;Reserved&rdquo; for privacy.</span>
          )}
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3 h-3" aria-hidden="true" />
            7:00 AM – 8:00 PM
          </span>
          {institutions.length > 1 && (
            <span className="inline-flex items-center gap-1">
              <Building2 className="w-3 h-3" aria-hidden="true" />
              {institutions.length} campuses
            </span>
          )}
        </div>
      </div>

      {/* Dialogs */}
      <CancelBookingDialog
        booking={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onConfirm={(id, reason) => onCancel?.(id, reason)}
      />

      <RejectBookingDialog
        booking={rejectTarget}
        onClose={() => setRejectTarget(null)}
        onConfirmReject={(id, reason) => onReject?.(id, reason)}
      />

      {canUpdate && onUpdate && (
        <MoveBookingDialog
          proposal={moveProposal}
          facilities={facilities}
          checkConflict={checkConflict}
          onClose={() => setMoveProposal(null)}
          onConfirm={onUpdate}
        />
      )}

      <ShortcutsHelpDialog
        isOpen={showShortcutsHelp}
        canUpdate={canUpdate}
        onClose={() => setShowShortcutsHelp(false)}
      />
    </div>
  );
};

export default ReservationCalendar;
