import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookingRequest, Facility } from '../types';
import { useApp } from '../context/AppContext';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  RotateCcw,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { formatTo12Hour } from '../utils/timeFormat';

export interface AvailabilityScheduleProps {
  facility: Facility;
  selectedDate?: string;
  onSelectSlot?: (date: string, startTime: string, endTime: string) => void;
  isBlocked?: boolean;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  theme?: 'light' | 'dark';
}

const SLOT_START_HOUR = 7; // 7:00 AM
const SLOT_END_HOUR = 20; // 8:00 PM
const SLOT_STEP_MINS = 30;
const TOTAL_SLOTS = ((SLOT_END_HOUR - SLOT_START_HOUR) * 60) / SLOT_STEP_MINS; // 26 half-hour slots
const HOUR_COUNT = SLOT_END_HOUR - SLOT_START_HOUR; // 13 major hours (7 AM .. 7 PM)
const MORNING_END_SLOT = 9; // 11:30 AM - 12:00 PM (slots 0..9 = 7 AM - 12 PM)

function toMinutes(timeStr: string): number {
  const [hStr, mStr] = timeStr.split(':');
  const h = parseInt(hStr || '0', 10);
  const m = parseInt(mStr || '0', 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

function minutesToHHMM(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function slotIndexToStartTime(idx: number): string {
  return minutesToHHMM(SLOT_START_HOUR * 60 + idx * SLOT_STEP_MINS);
}

function slotIndexToEndTime(idx: number): string {
  return minutesToHHMM(SLOT_START_HOUR * 60 + (idx + 1) * SLOT_STEP_MINS);
}

function formatLocalDateISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseLocalDateISO(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDaysISO(dateStr: string, days: number): string {
  const d = parseLocalDateISO(dateStr);
  d.setDate(d.getDate() + days);
  return formatLocalDateISO(d);
}

function getMondayOfWeekISO(dateStr: string): string {
  const d = parseLocalDateISO(dateStr);
  const day = d.getDay(); // 0=Sun, 1=Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return formatLocalDateISO(d);
}

function formatDayShort(dateStr: string): { weekday: string; monthDay: string; dayNum: number; full: string } {
  const d = parseLocalDateISO(dateStr);
  const weekday = d.toLocaleDateString('en-US', { weekday: 'short' });
  const monthDay = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const full = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return { weekday, monthDay, dayNum: d.getDate(), full };
}

function formatWeekRangeLabel(weekStartISO: string): string {
  const start = parseLocalDateISO(weekStartISO);
  const end = parseLocalDateISO(addDaysISO(weekStartISO, 6));
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  if (sameMonth) {
    return `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${end.getDate()}, ${end.getFullYear()}`;
  }
  return `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

function formatDurationLabel(startIdx: number, endIdx: number): string {
  const totalMins = (endIdx - startIdx + 1) * SLOT_STEP_MINS;
  const hrs = totalMins / 60;
  if (Number.isInteger(hrs)) {
    return hrs === 1 ? '1 hour' : `${hrs} hours`;
  }
  return `${hrs} hours`;
}

function isFacilityOpenOnDay(daysSpec: string | undefined, dateStr: string): boolean {
  if (!daysSpec) return true;
  const normalized = daysSpec.toLowerCase();
  if (normalized.includes('daily') || (normalized.includes('mon') && normalized.includes('sun'))) {
    return true;
  }
  const day = parseLocalDateISO(dateStr).getDay(); // 0=Sun..6=Sat
  if (day === 0 && normalized.includes('mon') && (normalized.includes('sat') || normalized.includes('fri'))) {
    return false;
  }
  if (day === 6 && normalized.includes('mon') && normalized.includes('fri') && !normalized.includes('sat')) {
    return false;
  }
  return true;
}

interface RangeSelection {
  date: string;
  startIdx: number;
  endIdx: number;
}

interface BlockedSpan {
  startIdx: number;
  endIdx: number;
  startPct: number;
  sizePct: number;
  shortLabel: string;
  fullReason: string;
}

export const AvailabilitySchedule: React.FC<AvailabilityScheduleProps> = ({
  facility,
  selectedDate: initialDate,
  onSelectSlot,
  isBlocked = false,
  isLoading = false,
  error = null,
  onRetry,
  theme = 'light',
}) => {
  const {
    allBookings,
    checkTimeConflict,
    allInstitutions,
    currentInstitution,
    currentUser,
  } = useApp();

  const prefersReducedMotion = useReducedMotion();

  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  const todayISO = useMemo(() => formatLocalDateISO(nowDate), [nowDate]);
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();

  const [viewMode, setViewMode] = useState<'week' | 'day'>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 700) return 'day';
    return 'week';
  });
  const manualViewOverrideRef = useRef(false);

  const [weekStartISO, setWeekStartISO] = useState<string>(() =>
    getMondayOfWeekISO(initialDate || formatLocalDateISO(new Date()))
  );
  const [activeDayISO, setActiveDayISO] = useState<string>(
    () => initialDate || formatLocalDateISO(new Date())
  );
  const [slideDirection, setSlideDirection] = useState<number>(1);

  // Selection state
  const [selection, setSelection] = useState<RangeSelection | null>(null);
  const [pickingAnchor, setPickingAnchor] = useState<{ date: string; slotIdx: number } | null>(null);
  const [dragOrigin, setDragOrigin] = useState<{ date: string; slotIdx: number } | null>(null);
  const didDragMoveRef = useRef(false);
  const lastPointerTypeRef = useRef<string>('mouse');

  // Ghost preview state (pointer hover OR keyboard focus)
  const [hoveredCell, setHoveredCell] = useState<{ date: string; slotIdx: number } | null>(null);
  const [keyboardFocusActive, setKeyboardFocusActive] = useState(false);

  // Conflict shake state
  const [shakeTriggerKey, setShakeTriggerKey] = useState(0);
  const prevConflictRef = useRef(false);

  // Live screen-reader announcement
  const [announcement, setAnnouncement] = useState('');

  // Roving focus cell coordinate
  const [focusedCell, setFocusedCell] = useState<{ row: number; col: number }>({
    row: 0,
    col: 2, // 8:00 AM default focus
  });
  const cellRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  // Update "now" line every 60 seconds
  useEffect(() => {
    const id = window.setInterval(() => setNowDate(new Date()), 60000);
    return () => window.clearInterval(id);
  }, []);

  // Responsive breakpoint (< 700px defaults to Day view unless user toggled manually)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      if (manualViewOverrideRef.current) return;
      setViewMode(window.innerWidth < 700 ? 'day' : 'week');
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Global mouseup to complete desktop drag cleanly
  useEffect(() => {
    if (!dragOrigin) return;
    const handleMouseUp = () => {
      if (didDragMoveRef.current) {
        setPickingAnchor(null);
      }
      setDragOrigin(null);
      didDragMoveRef.current = false;
    };
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, [dragOrigin]);

  // Reset schedule focus/selection when facility changes
  useEffect(() => {
    setSelection(null);
    setPickingAnchor(null);
    setDragOrigin(null);
    setHoveredCell(null);
  }, [facility.id]);

  const hostInstitution = useMemo(() => {
    return (
      allInstitutions.find((i) => i.id === facility.institutionId) || {
        ...currentInstitution,
        shortName:
          facility.institutionId === 'public-he-inst'
            ? 'Public SUC'
            : facility.institutionId === 'private-he-inst'
            ? 'Private University'
            : currentInstitution.shortName,
      }
    );
  }, [allInstitutions, facility.institutionId, currentInstitution]);

  const openMins = useMemo(() => {
    const parsed = toMinutes(facility.operatingHours?.open || '07:00');
    return Number.isFinite(parsed) ? parsed : 420;
  }, [facility.operatingHours?.open]);

  const closeMins = useMemo(() => {
    const parsed = toMinutes(facility.operatingHours?.close || '20:00');
    return Number.isFinite(parsed) ? parsed : 1200;
  }, [facility.operatingHours?.close]);

  const hasInvalidHours = !facility?.id || openMins >= closeMins;

  // 7 days of active week
  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDaysISO(weekStartISO, i));
  }, [weekStartISO]);

  // Bookings for this facility indexed by date
  const facilityBookingsByDate = useMemo(() => {
    const map = new Map<string, BookingRequest[]>();
    for (const b of allBookings) {
      if (b.facilityId !== facility.id) continue;
      if (b.status !== 'approved' && b.status !== 'pending') continue;
      const list = map.get(b.date) || [];
      list.push(b);
      map.set(b.date, list);
    }
    return map;
  }, [allBookings, facility.id]);

  const weekHasAnyBookings = useMemo(() => {
    return weekDays.some((d) => (facilityBookingsByDate.get(d)?.length || 0) > 0);
  }, [weekDays, facilityBookingsByDate]);

  // Safe display label that never leaks another user's identity
  const getSafeBookingLabel = useCallback(
    (booking: BookingRequest): string => {
      const userEmail = currentUser?.email?.trim().toLowerCase();
      const requesterEmail = booking.requesterEmail?.trim().toLowerCase();
      if (userEmail && requesterEmail && userEmail === requesterEmail) {
        return booking.eventName || 'Your reservation';
      }
      return booking.status === 'approved' ? 'Reserved' : 'Pending review';
    },
    [currentUser?.email]
  );

  // Determine exact status of a single 30-min slot
  const getSlotStatus = useCallback(
    (dateStr: string, slotIdx: number) => {
      const slotStartM = SLOT_START_HOUR * 60 + slotIdx * SLOT_STEP_MINS;
      const slotEndM = slotStartM + SLOT_STEP_MINS;

      const dayOpen = isFacilityOpenOnDay(facility.operatingHours?.days, dateStr);
      const outsideHours = !dayOpen || slotStartM < openMins || slotEndM > closeMins;
      const isPastDate = dateStr < todayISO;
      const isPastToday = dateStr === todayISO && slotEndM <= nowMinutes;
      const isSlotBlocked = outsideHours || isPastDate || isPastToday;

      const dayBookings = facilityBookingsByDate.get(dateStr) || [];
      const approved = dayBookings.find((b) => {
        if (b.status !== 'approved') return false;
        return slotStartM < toMinutes(b.endTime) && slotEndM > toMinutes(b.startTime);
      });
      const pending = dayBookings.find((b) => {
        if (b.status !== 'pending') return false;
        return slotStartM < toMinutes(b.endTime) && slotEndM > toMinutes(b.startTime);
      });

      return {
        isBlocked: isSlotBlocked,
        blockedReason: !dayOpen
          ? 'Facility closed on this day'
          : outsideHours
          ? 'Outside operating hours'
          : 'Past time slot',
        shortBlockedLabel: !dayOpen ? 'Closed' : outsideHours ? 'Outside hours' : 'Past',
        approvedBooking: approved,
        pendingBooking: pending,
      };
    },
    [facility.operatingHours?.days, openMins, closeMins, todayISO, nowMinutes, facilityBookingsByDate]
  );

  // Compute exact available hours & ratio for a day (real bookings + operating hours)
  const getDayFreeStats = useCallback(
    (dateStr: string) => {
      if (isBlocked) {
        return { freeSlots: 0, freeHours: 0, label: '0 h free', ratio: 0 };
      }
      let freeSlots = 0;
      for (let idx = 0; idx < TOTAL_SLOTS; idx++) {
        const st = getSlotStatus(dateStr, idx);
        if (!st.isBlocked && !st.approvedBooking) {
          freeSlots += 1;
        }
      }
      const freeHours = freeSlots * 0.5;
      const formatted = Number.isInteger(freeHours) ? String(freeHours) : freeHours.toFixed(1);
      return {
        freeSlots,
        freeHours,
        label: `${formatted} h free`,
        ratio: freeSlots / TOTAL_SLOTS,
      };
    },
    [getSlotStatus, isBlocked]
  );

  // Compute contiguous blocked spans for cohesive rounded blocked cards
  const getDayBlockedSpans = useCallback(
    (dateStr: string): BlockedSpan[] => {
      const spans: BlockedSpan[] = [];
      let current: { startIdx: number; endIdx: number; shortLabel: string; fullReason: string } | null = null;

      for (let idx = 0; idx < TOTAL_SLOTS; idx++) {
        const st = getSlotStatus(dateStr, idx);
        const shouldRenderBlockedCard = st.isBlocked && !st.approvedBooking && !st.pendingBooking;
        if (shouldRenderBlockedCard) {
          if (current && current.shortLabel === st.shortBlockedLabel) {
            current.endIdx = idx;
          } else {
            if (current) {
              spans.push({
                ...current,
                startPct: (current.startIdx / TOTAL_SLOTS) * 100,
                sizePct: ((current.endIdx - current.startIdx + 1) / TOTAL_SLOTS) * 100,
              });
            }
            current = {
              startIdx: idx,
              endIdx: idx,
              shortLabel: st.shortBlockedLabel,
              fullReason: st.blockedReason,
            };
          }
        } else if (current) {
          spans.push({
            ...current,
            startPct: (current.startIdx / TOTAL_SLOTS) * 100,
            sizePct: ((current.endIdx - current.startIdx + 1) / TOTAL_SLOTS) * 100,
          });
          current = null;
        }
      }
      if (current) {
        spans.push({
          ...current,
          startPct: (current.startIdx / TOTAL_SLOTS) * 100,
          sizePct: ((current.endIdx - current.startIdx + 1) / TOTAL_SLOTS) * 100,
        });
      }
      return spans;
    },
    [getSlotStatus]
  );

  // Validate active selection against existing checkTimeConflict + operating hours / past time
  const selectionEvaluation = useMemo(() => {
    if (!selection) {
      return {
        hasConflict: false,
        hasPendingOverlap: false,
        reason: '',
        startTime: '',
        endTime: '',
      };
    }

    const minIdx = Math.min(selection.startIdx, selection.endIdx);
    const maxIdx = Math.max(selection.startIdx, selection.endIdx);
    const startTime = slotIndexToStartTime(minIdx);
    const endTime = slotIndexToEndTime(maxIdx);

    if (isBlocked) {
      return {
        hasConflict: true,
        hasPendingOverlap: false,
        reason: 'External bookings are restricted for this facility.',
        startTime,
        endTime,
      };
    }

    // Check blocked / past slots in range
    for (let idx = minIdx; idx <= maxIdx; idx++) {
      const info = getSlotStatus(selection.date, idx);
      if (info.isBlocked) {
        return {
          hasConflict: true,
          hasPendingOverlap: false,
          reason: `Conflict: ${info.blockedReason}`,
          startTime,
          endTime,
        };
      }
    }

    // Real AppContext conflict check against approved bookings
    const realConflict = checkTimeConflict(facility.id, selection.date, startTime, endTime);
    if (realConflict.hasConflict) {
      return {
        hasConflict: true,
        hasPendingOverlap: false,
        reason: 'Conflict: overlaps a confirmed reservation',
        startTime,
        endTime,
      };
    }

    // Check if selection touches any pending review booking (informational only)
    const dayList = facilityBookingsByDate.get(selection.date) || [];
    const sMin = toMinutes(startTime);
    const eMin = toMinutes(endTime);
    const hasPendingOverlap = dayList.some(
      (b) => b.status === 'pending' && sMin < toMinutes(b.endTime) && eMin > toMinutes(b.startTime)
    );

    return {
      hasConflict: false,
      hasPendingOverlap,
      reason: 'No conflicts',
      startTime,
      endTime,
    };
  }, [selection, isBlocked, getSlotStatus, checkTimeConflict, facility.id, facilityBookingsByDate]);

  // Trigger shake once whenever selection transitions into conflict
  useEffect(() => {
    const isNowConflict = Boolean(selection && selectionEvaluation.hasConflict);
    if (isNowConflict && !prevConflictRef.current) {
      setShakeTriggerKey((k) => k + 1);
    }
    prevConflictRef.current = isNowConflict;
  }, [selection, selectionEvaluation.hasConflict]);

  const clearSelection = useCallback(() => {
    setSelection(null);
    setPickingAnchor(null);
    setDragOrigin(null);
    setAnnouncement('Selection cleared.');
  }, []);

  const announceSelection = useCallback(
    (date: string, startIdx: number, endIdx: number, isAnchorOnly = false) => {
      const minIdx = Math.min(startIdx, endIdx);
      const maxIdx = Math.max(startIdx, endIdx);
      const startTime = slotIndexToStartTime(minIdx);
      const endTime = slotIndexToEndTime(maxIdx);
      const dayFmt = formatDayShort(date).full;
      const start12 = formatTo12Hour(startTime);
      const end12 = formatTo12Hour(endTime);
      const dur = formatDurationLabel(minIdx, maxIdx);

      // Compute conflict immediately for spoken feedback
      let conflictFound = isBlocked;
      let conflictNote = isBlocked ? 'External bookings restricted' : '';
      if (!conflictFound) {
        for (let i = minIdx; i <= maxIdx; i++) {
          const st = getSlotStatus(date, i);
          if (st.isBlocked) {
            conflictFound = true;
            conflictNote = st.blockedReason;
            break;
          }
        }
      }
      if (!conflictFound) {
        const c = checkTimeConflict(facility.id, date, startTime, endTime);
        if (c.hasConflict) {
          conflictFound = true;
          conflictNote = 'Overlaps confirmed booking';
        }
      }

      if (isAnchorOnly) {
        setAnnouncement(
          `Start selected: ${dayFmt}, ${start12}. Pick an end slot or press Enter again for ${start12} to ${end12}.`
        );
      } else {
        setAnnouncement(
          `${dayFmt}, ${start12} to ${end12}, ${dur}, ${conflictFound ? conflictNote : 'No conflicts'}.`
        );
      }
    },
    [isBlocked, getSlotStatus, checkTimeConflict, facility.id]
  );

  // Select/extend helper shared by mouse, touch tap, and keyboard
  const triggerSlotSelection = useCallback(
    (date: string, slotIdx: number) => {
      if (pickingAnchor && pickingAnchor.date === date) {
        const minIdx = Math.min(pickingAnchor.slotIdx, slotIdx);
        const maxIdx = Math.max(pickingAnchor.slotIdx, slotIdx);
        setSelection({ date, startIdx: minIdx, endIdx: maxIdx });
        setPickingAnchor(null);
        announceSelection(date, minIdx, maxIdx);
      } else {
        setSelection({ date, startIdx: slotIdx, endIdx: slotIdx });
        setPickingAnchor({ date, slotIdx });
        announceSelection(date, slotIdx, slotIdx, true);
      }
    },
    [pickingAnchor, announceSelection]
  );

  const handleCellPointerDown = (e: React.PointerEvent) => {
    lastPointerTypeRef.current = e.pointerType || 'mouse';
    setKeyboardFocusActive(false);
  };

  // Activate a cell by desktop mouse pointer (supports click-start/click-end AND drag)
  const handleCellMouseDown = (date: string, slotIdx: number, e: React.MouseEvent) => {
    if (lastPointerTypeRef.current === 'touch') return;
    if (e.button !== 0) return;
    didDragMoveRef.current = false;
    setDragOrigin({ date, slotIdx });
    triggerSlotSelection(date, slotIdx);
  };

  // Clean tap-start / tap-end for iPad & mobile touch without fighting scroll
  const handleCellClick = (date: string, slotIdx: number) => {
    if (lastPointerTypeRef.current !== 'touch') return;
    triggerSlotSelection(date, slotIdx);
  };

  const handleCellMouseEnter = (date: string, slotIdx: number) => {
    if (lastPointerTypeRef.current !== 'touch') {
      setHoveredCell({ date, slotIdx });
    }
    if (!dragOrigin) return;
    if (dragOrigin.date !== date) return;
    if (slotIdx !== dragOrigin.slotIdx) {
      didDragMoveRef.current = true;
    }
    const minIdx = Math.min(dragOrigin.slotIdx, slotIdx);
    const maxIdx = Math.max(dragOrigin.slotIdx, slotIdx);
    setSelection({ date, startIdx: minIdx, endIdx: maxIdx });
    if (didDragMoveRef.current) {
      announceSelection(date, minIdx, maxIdx);
    }
  };

  // Shared helper to focus and jump to a quick-pick result
  const applyQuickPickRange = useCallback(
    (dateStr: string, startIdx: number, endIdx: number) => {
      const targetWeek = getMondayOfWeekISO(dateStr);
      if (targetWeek !== weekStartISO) {
        setSlideDirection(targetWeek > weekStartISO ? 1 : -1);
      }
      setWeekStartISO(targetWeek);
      setActiveDayISO(dateStr);
      setSelection({ date: dateStr, startIdx, endIdx });
      setPickingAnchor(null);
      announceSelection(dateStr, startIdx, endIdx);

      const rowIdx =
        viewMode === 'week'
          ? Math.max(
              0,
              parseLocalDateISO(dateStr).getDay() === 0
                ? 6
                : parseLocalDateISO(dateStr).getDay() - 1
            )
          : startIdx;
      const colIdx = viewMode === 'week' ? startIdx : 0;
      setFocusedCell({ row: rowIdx, col: colIdx });
      setTimeout(() => {
        cellRefs.current.get(`${rowIdx}-${colIdx}`)?.focus();
      }, 0);
    },
    [weekStartISO, announceSelection, viewMode]
  );

  // Quick pick 1: Next free 2 hours (4 * 30m slots)
  const handleFindNextOpening = () => {
    if (isBlocked || hasInvalidHours) return;
    const neededSlots = 4; // 4 * 30m = 2 hours
    for (let dayOffset = 0; dayOffset < 30; dayOffset++) {
      const dateStr = addDaysISO(todayISO, dayOffset);
      for (let startIdx = 0; startIdx <= TOTAL_SLOTS - neededSlots; startIdx++) {
        let allClear = true;
        for (let k = 0; k < neededSlots; k++) {
          const st = getSlotStatus(dateStr, startIdx + k);
          if (st.isBlocked || st.approvedBooking) {
            allClear = false;
            break;
          }
        }
        if (!allClear) continue;

        const startT = slotIndexToStartTime(startIdx);
        const endT = slotIndexToEndTime(startIdx + neededSlots - 1);
        const res = checkTimeConflict(facility.id, dateStr, startT, endT);
        if (!res.hasConflict) {
          applyQuickPickRange(dateStr, startIdx, startIdx + neededSlots - 1);
          return;
        }
      }
    }
    setAnnouncement('No 2-hour opening found in the next 30 days.');
  };

  // Quick pick 2: Best morning block (real check across 7 AM - 12 PM, preferring 2h, fallback 1.5h / 1h)
  const handleBestMorningBlock = () => {
    if (isBlocked || hasInvalidHours) return;
    for (const neededSlots of [4, 3, 2]) {
      for (let dayOffset = 0; dayOffset < 30; dayOffset++) {
        const dateStr = addDaysISO(todayISO, dayOffset);
        const maxMorningStart = Math.min(MORNING_END_SLOT - neededSlots + 1, TOTAL_SLOTS - neededSlots);
        for (let startIdx = 0; startIdx <= maxMorningStart; startIdx++) {
          let allClear = true;
          for (let k = 0; k < neededSlots; k++) {
            const st = getSlotStatus(dateStr, startIdx + k);
            if (st.isBlocked || st.approvedBooking) {
              allClear = false;
              break;
            }
          }
          if (!allClear) continue;

          const startT = slotIndexToStartTime(startIdx);
          const endT = slotIndexToEndTime(startIdx + neededSlots - 1);
          const res = checkTimeConflict(facility.id, dateStr, startT, endT);
          if (!res.hasConflict) {
            applyQuickPickRange(dateStr, startIdx, startIdx + neededSlots - 1);
            return;
          }
        }
      }
    }
    setAnnouncement('No morning opening found in the next 30 days.');
  };

  // Keyboard navigation inside role="grid"
  const handleGridKeyDown = (
    e: React.KeyboardEvent<HTMLDivElement>,
    rowIdx: number,
    colIdx: number,
    dateStr: string,
    slotIdx: number
  ) => {
    const maxRow = viewMode === 'week' ? 6 : TOTAL_SLOTS - 1;
    const maxCol = viewMode === 'week' ? TOTAL_SLOTS - 1 : 0;

    let nextRow = rowIdx;
    let nextCol = colIdx;
    let handled = false;

    if (e.key === 'ArrowRight') {
      nextCol = Math.min(maxCol, colIdx + 1);
      handled = true;
    } else if (e.key === 'ArrowLeft') {
      nextCol = Math.max(0, colIdx - 1);
      handled = true;
    } else if (e.key === 'ArrowDown') {
      nextRow = Math.min(maxRow, rowIdx + 1);
      handled = true;
    } else if (e.key === 'ArrowUp') {
      nextRow = Math.max(0, rowIdx - 1);
      handled = true;
    } else if (e.key === 'Home') {
      if (viewMode === 'week') nextCol = 0;
      else nextRow = 0;
      handled = true;
    } else if (e.key === 'End') {
      if (viewMode === 'week') nextCol = maxCol;
      else nextRow = maxRow;
      handled = true;
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setKeyboardFocusActive(true);
      triggerSlotSelection(dateStr, slotIdx);
      return;
    } else if (e.key === 'Escape') {
      if (selection || pickingAnchor) {
        e.preventDefault();
        e.stopPropagation();
        e.nativeEvent.stopImmediatePropagation?.();
        clearSelection();
      }
      return;
    }

    if (handled) {
      e.preventDefault();
      setKeyboardFocusActive(true);
      setFocusedCell({ row: nextRow, col: nextCol });
      cellRefs.current.get(`${nextRow}-${nextCol}`)?.focus();

      // Live-preview end selection while arrowing along the anchor's day
      if (pickingAnchor) {
        const targetDate = viewMode === 'week' ? weekDays[nextRow] : activeDayISO;
        const targetSlot = viewMode === 'week' ? nextCol : nextRow;
        if (targetDate === pickingAnchor.date) {
          const minIdx = Math.min(pickingAnchor.slotIdx, targetSlot);
          const maxIdx = Math.max(pickingAnchor.slotIdx, targetSlot);
          setSelection({ date: targetDate, startIdx: minIdx, endIdx: maxIdx });
        }
      }
    }
  };

  // Navigation handlers
  const handlePrevPeriod = () => {
    setSlideDirection(-1);
    if (viewMode === 'week') {
      setWeekStartISO((w) => addDaysISO(w, -7));
    } else {
      const nextDay = addDaysISO(activeDayISO, -1);
      setActiveDayISO(nextDay);
      setWeekStartISO(getMondayOfWeekISO(nextDay));
    }
  };

  const handleNextPeriod = () => {
    setSlideDirection(1);
    if (viewMode === 'week') {
      setWeekStartISO((w) => addDaysISO(w, 7));
    } else {
      const nextDay = addDaysISO(activeDayISO, 1);
      setActiveDayISO(nextDay);
      setWeekStartISO(getMondayOfWeekISO(nextDay));
    }
  };

  const handleToday = () => {
    const targetWeek = getMondayOfWeekISO(todayISO);
    setSlideDirection(targetWeek < weekStartISO ? -1 : 1);
    setWeekStartISO(targetWeek);
    setActiveDayISO(todayISO);
  };

  const handleSwitchViewMode = (mode: 'week' | 'day') => {
    manualViewOverrideRef.current = true;
    setViewMode(mode);
    if (mode === 'day' && !weekDays.includes(activeDayISO)) {
      setActiveDayISO(weekDays.includes(todayISO) ? todayISO : weekStartISO);
    }
    setFocusedCell({ row: 0, col: mode === 'week' ? 2 : 0 });
  };

  const isDark = theme === 'dark';

  // "Now" indicator percentage along 7 AM .. 8 PM axis
  const nowPercent = useMemo(() => {
    const minM = SLOT_START_HOUR * 60;
    const maxM = SLOT_END_HOUR * 60;
    if (nowMinutes < minM || nowMinutes > maxM) return null;
    return ((nowMinutes - minM) / (maxM - minM)) * 100;
  }, [nowMinutes]);

  // Helper to compute booking bar overlays positioned horizontally (Week) or vertically (Day)
  const getDayBookingBars = useCallback(
    (dateStr: string) => {
      const dayBookings = facilityBookingsByDate.get(dateStr) || [];
      const minM = SLOT_START_HOUR * 60;
      const maxM = SLOT_END_HOUR * 60;
      const span = maxM - minM;

      return dayBookings
        .map((b) => {
          const bStart = Math.max(minM, toMinutes(b.startTime));
          const bEnd = Math.min(maxM, toMinutes(b.endTime));
          if (bEnd <= bStart) return null;
          const startPct = ((bStart - minM) / span) * 100;
          const sizePct = ((bEnd - bStart) / span) * 100;
          return {
            booking: b,
            startPct,
            sizePct,
            label: getSafeBookingLabel(b),
            timeRangeLabel: `${formatTo12Hour(b.startTime)} – ${formatTo12Hour(b.endTime)}`,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
    },
    [facilityBookingsByDate, getSafeBookingLabel]
  );

  // Compute active ghost preview cell (hover OR keyboard focus on available cell)
  const activePreviewCell = useMemo(() => {
    if (dragOrigin) return null;
    let candidate: { date: string; slotIdx: number } | null = hoveredCell;
    if (!candidate && keyboardFocusActive) {
      if (viewMode === 'week') {
        const d = weekDays[focusedCell.row];
        if (d) candidate = { date: d, slotIdx: focusedCell.col };
      } else {
        candidate = { date: activeDayISO, slotIdx: focusedCell.row };
      }
    }
    if (!candidate) return null;
    const st = getSlotStatus(candidate.date, candidate.slotIdx);
    if (st.isBlocked || st.approvedBooking) return null;
    return candidate;
  }, [
    dragOrigin,
    hoveredCell,
    keyboardFocusActive,
    viewMode,
    weekDays,
    focusedCell,
    activeDayISO,
    getSlotStatus,
  ]);

  // Error State
  if (error || hasInvalidHours) {
    return (
      <div
        role="alert"
        className={`rounded-2xl border p-6 text-center space-y-3 ${
          isDark
            ? 'bg-[#0F1E36] border-red-500/40 text-slate-100'
            : 'bg-red-50/70 border-red-200 text-slate-900'
        }`}
      >
        <div className="w-10 h-10 rounded-full bg-red-100 text-[#EE2726] flex items-center justify-center mx-auto">
          <AlertCircle className="w-5 h-5" aria-hidden="true" />
        </div>
        <h3 className="text-sm font-bold">Unable to load facility schedule</h3>
        <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
          {error || 'Facility operating hours are unavailable or could not be parsed for this schedule view.'}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0077C8] hover:bg-[#0060a3] text-white text-xs font-semibold cursor-pointer min-h-[36px]"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry Schedule</span>
          </button>
        )}
      </div>
    );
  }

  // Loading Skeleton State
  if (isLoading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading facility schedule">
        <div className="h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 motion-safe:animate-pulse" />
        <div className="h-80 rounded-2xl bg-slate-100 dark:bg-slate-800 motion-safe:animate-pulse" />
        <div className="h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 motion-safe:animate-pulse" />
      </div>
    );
  }

  const canSubmitSelection = Boolean(selection && !selectionEvaluation.hasConflict && onSelectSlot);
  const activeDayStats = getDayFreeStats(activeDayISO);

  return (
    <div
      className={`space-y-3.5 font-sans select-none ${
        isDark ? 'text-slate-100' : 'text-[#0B1528]'
      }`}
    >
      {/* Screen-reader live announcements */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* 1. HEADER: Facility Context, Navigation, Sliding Segmented Control & Quick Picks */}
      <div
        className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col gap-3 shadow-xs ${
          isDark
            ? 'bg-[#0F1E36]/90 border-slate-700/80'
            : 'bg-gradient-to-b from-white to-slate-50/70 border-slate-200/90'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className={`text-sm sm:text-base font-extrabold tracking-tight truncate ${isDark ? 'text-white' : 'text-[#0B1528]'}`}>
                {facility.name}
              </h3>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-mono font-semibold px-2 py-0.5 rounded-lg border ${
                  isDark
                    ? 'bg-slate-900/70 border-slate-700 text-slate-200'
                    : 'bg-white border-slate-200 text-slate-700 shadow-2xs'
                }`}
              >
                <Users className="w-3 h-3 text-[#0077C8]" aria-hidden="true" />
                {facility.capacity} cap
              </span>
            </div>
            <p className={`text-xs mt-0.5 truncate ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {hostInstitution.shortName} · {facility.building} · Open{' '}
              <span className="font-mono font-medium">
                {formatTo12Hour(facility.operatingHours.open)} – {formatTo12Hour(facility.operatingHours.close)}
              </span>
            </p>
          </div>

          {/* Date Navigation + Animated Segmented Week/Day Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Date navigation"
              className={`inline-flex items-center rounded-xl border p-0.5 shadow-2xs ${
                isDark ? 'bg-[#0B1528] border-slate-700' : 'bg-white border-slate-200/90'
              }`}
            >
              <button
                type="button"
                onClick={handlePrevPeriod}
                aria-label={viewMode === 'week' ? 'Previous week' : 'Previous day'}
                className={`min-w-[30px] min-h-[30px] px-1.5 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleToday}
                className={`min-h-[30px] px-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  isDark ? 'text-slate-100 hover:bg-slate-800' : 'text-slate-800 hover:bg-slate-100'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={handleNextPeriod}
                aria-label={viewMode === 'week' ? 'Next week' : 'Next day'}
                className={`min-w-[30px] min-h-[30px] px-1.5 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div
              role="group"
              aria-label="Schedule view mode"
              className={`relative inline-flex items-center rounded-xl border p-0.5 shadow-2xs ${
                isDark ? 'bg-[#0B1528] border-slate-700' : 'bg-slate-100/90 border-slate-200/90'
              }`}
            >
              {(['week', 'day'] as const).map((mode) => {
                const active = viewMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSwitchViewMode(mode)}
                    className={`relative z-10 min-h-[30px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer capitalize ${
                      active
                        ? 'text-white'
                        : isDark
                        ? 'text-slate-300 hover:text-white'
                        : 'text-slate-700 hover:text-[#0B1528]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="availability-view-thumb"
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 460, damping: 34 }
                        }
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg bg-[#0B1528] dark:bg-[#0077C8] shadow-xs -z-10"
                      />
                    )}
                    {mode}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sub-bar: Active Date Range + Quick Picks Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70">
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="w-6 h-6 rounded-lg bg-[#0077C8]/10 text-[#0077C8] flex items-center justify-center shrink-0">
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            <span className="font-mono tabular-nums tracking-tight">
              {viewMode === 'week'
                ? formatWeekRangeLabel(weekStartISO)
                : `${formatDayShort(activeDayISO).full}, ${parseLocalDateISO(activeDayISO).getFullYear()}`}
            </span>
          </div>

          {/* Quick Picks Row */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleFindNextOpening}
              disabled={isBlocked}
              className={`min-h-[30px] inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-xs font-semibold transition-all ${
                isBlocked
                  ? 'opacity-50 cursor-not-allowed border-slate-200 text-slate-400'
                  : 'bg-[#0077C8] border-[#0077C8] text-white hover:bg-[#0060a3] shadow-xs cursor-pointer'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Next free 2 hours</span>
            </button>

            <button
              type="button"
              onClick={handleBestMorningBlock}
              disabled={isBlocked}
              className={`min-h-[30px] inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-xs font-semibold transition-colors ${
                isBlocked
                  ? 'opacity-50 cursor-not-allowed border-slate-200 text-slate-400'
                  : isDark
                  ? 'bg-[#0B1528] border-slate-600 text-amber-200 hover:bg-slate-800 cursor-pointer'
                  : 'bg-white border-slate-200 text-[#0B1528] hover:bg-amber-50/70 hover:border-amber-300 cursor-pointer shadow-2xs'
              }`}
            >
              <Sun className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FDB813]" aria-hidden="true" />
              <span>Best morning block</span>
            </button>

            <button
              type="button"
              onClick={clearSelection}
              disabled={!selection}
              className={`min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-xs font-semibold transition-colors ${
                selection
                  ? isDark
                    ? 'bg-[#0B1528] border-slate-600 text-slate-200 hover:bg-slate-800 cursor-pointer'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer shadow-2xs'
                  : 'opacity-45 cursor-not-allowed border-slate-200 text-slate-500'
              }`}
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
        </div>
      </div>

      {/* Empty-week informational note */}
      {!weekHasAnyBookings && (
        <div
          className={`rounded-xl border px-3.5 py-2 text-xs flex items-center gap-2 ${
            isDark
              ? 'bg-[#0F1E36]/70 border-slate-700/70 text-slate-200'
              : 'bg-emerald-50/50 border-emerald-200/80 text-slate-700'
          }`}
        >
          <Clock className="w-3.5 h-3.5 text-[#4D7C0F] dark:text-[#8CC63F] shrink-0" aria-hidden="true" />
          <span>No confirmed or pending reservations yet for this week — all open operating hours are available.</span>
        </div>
      )}

      {/* 2. FLUID TIMELINE (WEEK LANES OR DAY LANE) */}
      {viewMode === 'week' ? (
        <div
          className={`rounded-2xl border overflow-hidden shadow-xs ${
            isDark
              ? 'bg-[#0B1528] border-slate-700/80'
              : 'bg-slate-50/50 border-slate-200/90'
          }`}
        >
          <div className="overflow-x-auto max-h-[440px]">
            <div
              role="grid"
              aria-label={`Weekly availability schedule for ${facility.name}`}
              className="min-w-[840px]"
            >
              {/* Sticky Glass Hour Ruler */}
              <div
                role="row"
                className={`sticky top-0 z-30 flex items-center backdrop-blur-md border-b ${
                  isDark
                    ? 'bg-[#0B1528]/80 border-slate-700/70'
                    : 'bg-white/80 border-slate-200/70'
                }`}
              >
                <div
                  role="columnheader"
                  className={`sticky left-0 z-30 w-[156px] shrink-0 px-3.5 py-2.5 text-[11px] font-bold tracking-wider uppercase backdrop-blur-md ${
                    isDark
                      ? 'bg-[#0B1528]/90 text-slate-300'
                      : 'bg-white/90 text-slate-600'
                  }`}
                >
                  Day &amp; Availability
                </div>
                <div className="relative flex-1 grid grid-cols-13 pr-3 py-2.5">
                  {Array.from({ length: HOUR_COUNT }, (_, hIdx) => {
                    const hr = SLOT_START_HOUR + hIdx;
                    const label =
                      hr === 12 ? '12 PM' : hr > 12 ? `${hr - 12} PM` : `${hr} AM`;
                    return (
                      <div
                        key={hr}
                        role="columnheader"
                        className={`pl-1.5 text-[11px] font-mono font-medium text-left tabular-nums ${
                          isDark ? 'text-slate-300' : 'text-slate-600'
                        }`}
                      >
                        {label}
                      </div>
                    );
                  })}
                  <span
                    aria-hidden="true"
                    className={`absolute right-2.5 top-2.5 text-[10px] font-mono tabular-nums ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    8 PM
                  </span>
                </div>
              </div>

              {/* 7 Fluid Day Lanes with Weekly Horizontal Slide */}
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={weekStartISO}
                  initial={
                    prefersReducedMotion
                      ? false
                      : { opacity: 0, x: slideDirection * 24 }
                  }
                  animate={{ opacity: 1, x: 0 }}
                  exit={
                    prefersReducedMotion
                      ? undefined
                      : { opacity: 0, x: slideDirection * -24 }
                  }
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { duration: 0.22, ease: [0.16, 1, 0.3, 1] }
                  }
                  className="pt-5 pb-3 pr-3 space-y-2.5"
                >
                  {weekDays.map((dateStr, rowIdx) => {
                    const isToday = dateStr === todayISO;
                    const dayFmt = formatDayShort(dateStr);
                    const bookingBars = getDayBookingBars(dateStr);
                    const blockedSpans = getDayBlockedSpans(dateStr);
                    const freeStats = getDayFreeStats(dateStr);
                    const previewOnThisRow =
                      activePreviewCell?.date === dateStr ? activePreviewCell : null;

                    return (
                      <motion.div
                        key={dateStr}
                        role="row"
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : {
                                duration: 0.28,
                                delay: rowIdx * 0.06,
                                ease: [0.16, 1, 0.3, 1],
                              }
                        }
                        className="flex items-center gap-2.5"
                      >
                        {/* Sticky Left Day Card + Free Hours Meter */}
                        <div
                          role="rowheader"
                          className={`sticky left-0 z-20 w-[156px] shrink-0 pl-3 pr-2 py-1 flex items-center gap-2.5 backdrop-blur-sm ${
                            isDark ? 'bg-[#0B1528]/95' : 'bg-white/90 sm:bg-slate-50/90'
                          }`}
                        >
                          {/* 46px Rounded Day Tile */}
                          <div
                            className={`w-[46px] h-[46px] rounded-[14px] shrink-0 flex flex-col items-center justify-center leading-none transition-shadow ${
                              isToday
                                ? 'bg-gradient-to-br from-[#0077C8] to-[#005696] text-white shadow-[0_6px_16px_-4px_rgba(0,119,200,0.45)]'
                                : isDark
                                ? 'bg-[#0F1E36] text-slate-100 border border-slate-700/80'
                                : 'bg-white text-[#0B1528] border border-slate-200/90 shadow-2xs'
                            }`}
                          >
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider ${
                                isToday
                                  ? 'text-blue-100'
                                  : isDark
                                  ? 'text-slate-400'
                                  : 'text-slate-500'
                              }`}
                            >
                              {dayFmt.weekday}
                            </span>
                            <span className="text-sm font-mono font-extrabold tabular-nums mt-0.5">
                              {dayFmt.dayNum}
                            </span>
                          </div>

                          {/* Free Hours + Animated Meter */}
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`text-[11px] font-semibold tabular-nums truncate ${
                                  isToday
                                    ? 'text-[#0077C8] dark:text-sky-300'
                                    : isDark
                                    ? 'text-slate-200'
                                    : 'text-[#0B1528]'
                                }`}
                              >
                                {freeStats.label}
                              </span>
                            </div>
                            <div
                              aria-hidden="true"
                              className={`h-1.5 w-full rounded-full overflow-hidden ${
                                isDark ? 'bg-slate-800' : 'bg-slate-200/80'
                              }`}
                            >
                              <motion.div
                                initial={
                                  prefersReducedMotion
                                    ? { width: `${Math.round(freeStats.ratio * 100)}%` }
                                    : { width: '0%' }
                                }
                                animate={{ width: `${Math.round(freeStats.ratio * 100)}%` }}
                                transition={
                                  prefersReducedMotion
                                    ? { duration: 0 }
                                    : { duration: 0.6, delay: 0.1 + rowIdx * 0.05, ease: [0.16, 1, 0.3, 1] }
                                }
                                className={`h-full rounded-full ${
                                  freeStats.freeSlots === 0
                                    ? 'bg-slate-400'
                                    : 'bg-gradient-to-r from-[#8CC63F] to-[#5EA814]'
                                }`}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Rounded 18px Soft Free-Time Lane */}
                        <div
                          className={`relative flex-1 h-[54px] rounded-[18px] border transition-colors ${
                            isDark
                              ? 'bg-gradient-to-b from-[#8CC63F]/14 to-[#8CC63F]/4 border-[#8CC63F]/20'
                              : 'bg-gradient-to-b from-[#8CC63F]/14 to-[#8CC63F]/4 border-[#8CC63F]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]'
                          }`}
                        >
                          {/* Faint 1px (~7% opacity) Hour Guide Lines Only */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 rounded-[18px] overflow-hidden grid grid-cols-13"
                          >
                            {Array.from({ length: HOUR_COUNT }, (_, hIdx) => (
                              <div
                                key={hIdx}
                                className={`h-full ${
                                  hIdx > 0
                                    ? isDark
                                      ? 'border-l border-white/[0.07]'
                                      : 'border-l border-slate-900/[0.07]'
                                    : ''
                                }`}
                              />
                            ))}
                          </div>

                          {/* Blocked Spans (Cohesive rounded 13px cards with diagonal pattern + icon + text) */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 rounded-[18px] overflow-hidden"
                          >
                            {blockedSpans.map((span) => (
                              <div
                                key={`blocked-${span.startIdx}`}
                                style={{
                                  left: `calc(${span.startPct}% + 3px)`,
                                  width: `calc(${span.sizePct}% - 6px)`,
                                }}
                                title={span.fullReason}
                                className="absolute inset-y-1.5 rounded-[13px] gantt-pattern-blocked border border-slate-300/70 dark:border-slate-600/60 px-2 flex items-center gap-1 overflow-hidden"
                              >
                                <Lock
                                  className="w-3 h-3 shrink-0 text-slate-600 dark:text-slate-300"
                                  aria-hidden="true"
                                />
                                {span.endIdx - span.startIdx >= 1 && (
                                  <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 truncate">
                                    {span.shortLabel}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>

                          {/* Booked Bars Overlay (Rounded 13px Spring Pop Cards) */}
                          {bookingBars.map(({ booking, startPct, sizePct, label, timeRangeLabel }, bIdx) => {
                            const isApproved = booking.status === 'approved';
                            return (
                              <motion.div
                                key={booking.id}
                                aria-hidden="true"
                                initial={
                                  prefersReducedMotion ? false : { opacity: 0, scale: 0.92 }
                                }
                                animate={{ opacity: 1, scale: 1 }}
                                transition={
                                  prefersReducedMotion
                                    ? { duration: 0 }
                                    : {
                                        type: 'spring',
                                        stiffness: 420,
                                        damping: 26,
                                        delay: rowIdx * 0.04 + bIdx * 0.03,
                                      }
                                }
                                style={{
                                  left: `calc(${startPct}% + 3px)`,
                                  width: `calc(${sizePct}% - 6px)`,
                                }}
                                title={`${label} (${timeRangeLabel})`}
                                className={`pointer-events-none absolute inset-y-1.5 rounded-[13px] px-2 flex items-center gap-1.5 overflow-hidden z-10 ${
                                  isApproved
                                    ? 'bg-gradient-to-br from-[#0077C8] to-[#005B9E] text-white border border-[#004A80]/40 shadow-[0_4px_12px_-3px_rgba(0,119,200,0.45)]'
                                    : 'gantt-pattern-pending text-[#0B1528] border border-[#D97706]/70 shadow-xs'
                                }`}
                              >
                                {isApproved ? (
                                  <Check className="w-3 h-3 shrink-0" />
                                ) : (
                                  <Clock className="w-3 h-3 shrink-0 text-[#92400E]" />
                                )}
                                <span className="text-[11px] font-semibold truncate leading-none">
                                  {label}
                                </span>
                                <span
                                  className={`hidden xl:inline text-[10px] font-mono truncate opacity-85 ${
                                    isApproved ? 'text-blue-100' : 'text-amber-900'
                                  }`}
                                >
                                  {timeRangeLabel}
                                </span>
                              </motion.div>
                            );
                          })}

                          {/* Ghost Preview Pill on Hover / Keyboard Focus */}
                          {previewOnThisRow && (
                            <div
                              aria-hidden="true"
                              style={{
                                left: `calc(${(previewOnThisRow.slotIdx / TOTAL_SLOTS) * 100}% + 2px)`,
                                width: `calc(${(1 / TOTAL_SLOTS) * 100}% - 4px)`,
                              }}
                              className="pointer-events-none absolute inset-y-1 rounded-[12px] border-2 border-dashed border-[#4D7C0F] dark:border-[#8CC63F] bg-[#8CC63F]/18 z-[15] flex justify-center"
                            >
                              <span className="absolute -top-5 px-1.5 py-0.5 rounded-md bg-[#0B1528] text-white dark:bg-white dark:text-[#0B1528] text-[10px] font-mono font-bold whitespace-nowrap shadow-xs">
                                {formatTo12Hour(slotIndexToStartTime(previewOnThisRow.slotIdx))}
                              </span>
                            </div>
                          )}

                          {/* Interactive 26 Invisible Half-Hour Hit Cells */}
                          <div className="relative grid grid-cols-26 h-full w-full rounded-[18px] overflow-hidden z-20">
                            {Array.from({ length: TOTAL_SLOTS }, (_, slotIdx) => {
                              const slotStart = slotIndexToStartTime(slotIdx);
                              const slotEnd = slotIndexToEndTime(slotIdx);
                              const status = getSlotStatus(dateStr, slotIdx);
                              const isSelected =
                                selection?.date === dateStr &&
                                slotIdx >= Math.min(selection.startIdx, selection.endIdx) &&
                                slotIdx <= Math.max(selection.startIdx, selection.endIdx);
                              const isConflictSel = isSelected && selectionEvaluation.hasConflict;
                              const isFocused =
                                focusedCell.row === rowIdx && focusedCell.col === slotIdx;

                              const statusDesc = status.approvedBooking
                                ? 'confirmed reservation'
                                : status.pendingBooking
                                ? 'pending review'
                                : status.isBlocked
                                ? status.blockedReason.toLowerCase()
                                : 'available';

                              const cellAriaLabel = `${dayFmt.full}, ${formatTo12Hour(
                                slotStart
                              )} to ${formatTo12Hour(slotEnd)}, ${statusDesc}${
                                isSelected ? (isConflictSel ? ', selected conflict' : ', selected') : ''
                              }`;

                              return (
                                <div
                                  key={slotIdx}
                                  ref={(el) => {
                                    if (el) cellRefs.current.set(`${rowIdx}-${slotIdx}`, el);
                                    else cellRefs.current.delete(`${rowIdx}-${slotIdx}`);
                                  }}
                                  role="gridcell"
                                  tabIndex={isFocused ? 0 : -1}
                                  aria-label={cellAriaLabel}
                                  aria-selected={isSelected}
                                  title={`${dayFmt.full} · ${formatTo12Hour(slotStart)} – ${formatTo12Hour(
                                    slotEnd
                                  )} (${statusDesc})`}
                                  onPointerDown={handleCellPointerDown}
                                  onMouseDown={(e) => handleCellMouseDown(dateStr, slotIdx, e)}
                                  onClick={() => handleCellClick(dateStr, slotIdx)}
                                  onMouseEnter={() => handleCellMouseEnter(dateStr, slotIdx)}
                                  onMouseLeave={() => {
                                    if (hoveredCell?.date === dateStr && hoveredCell?.slotIdx === slotIdx) {
                                      setHoveredCell(null);
                                    }
                                  }}
                                  onFocus={() => setFocusedCell({ row: rowIdx, col: slotIdx })}
                                  onKeyDown={(e) =>
                                    handleGridKeyDown(e, rowIdx, slotIdx, dateStr, slotIdx)
                                  }
                                  className="min-w-[24px] h-full cursor-pointer relative focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0077C8] focus-visible:ring-inset focus-visible:rounded-md focus-visible:z-30"
                                />
                              );
                            })}
                          </div>

                          {/* Glowing Green / Conflict Red Selection Pill with Grab Handles */}
                          {selection?.date === dateStr && (
                            <motion.div
                              key={`sel-overlay-${shakeTriggerKey}`}
                              aria-hidden="true"
                              initial={
                                prefersReducedMotion ? false : { opacity: 0.5, scale: 0.96 }
                              }
                              animate={{ opacity: 1, scale: 1 }}
                              transition={
                                prefersReducedMotion
                                  ? { duration: 0 }
                                  : { type: 'spring', stiffness: 460, damping: 30 }
                              }
                              style={{
                                left: `calc(${
                                  (Math.min(selection.startIdx, selection.endIdx) / TOTAL_SLOTS) * 100
                                }% + 2px)`,
                                width: `calc(${
                                  ((Math.max(selection.startIdx, selection.endIdx) -
                                    Math.min(selection.startIdx, selection.endIdx) +
                                    1) /
                                    TOTAL_SLOTS) *
                                  100
                                }% - 4px)`,
                              }}
                              className={`pointer-events-none absolute inset-y-1 rounded-[14px] border-2 z-[25] flex items-center justify-between px-1.5 ${
                                selectionEvaluation.hasConflict
                                  ? 'border-[#EE2726] bg-[#EE2726]/25 shadow-[0_6px_18px_-4px_rgba(238,39,38,0.45)] smartspace-conflict-shake'
                                  : 'border-[#4D7C0F] bg-gradient-to-r from-[#8CC63F]/40 via-[#8CC63F]/50 to-[#8CC63F]/40 shadow-[0_6px_20px_-4px_rgba(140,198,63,0.5)]'
                              }`}
                            >
                              <span
                                className={`w-1 h-5 rounded-full shrink-0 ${
                                  selectionEvaluation.hasConflict
                                    ? 'bg-[#EE2726]'
                                    : 'bg-[#3F6212] dark:bg-[#8CC63F]'
                                }`}
                              />
                              <span
                                className={`text-[10px] font-mono font-bold truncate px-1.5 py-0.5 rounded-md shadow-2xs ${
                                  selectionEvaluation.hasConflict
                                    ? 'bg-white/95 text-[#991B1B] dark:bg-[#0B1528]/95 dark:text-red-200'
                                    : 'bg-white/95 text-[#0B1528] dark:bg-[#0B1528]/95 dark:text-white'
                                }`}
                              >
                                {formatTo12Hour(
                                  slotIndexToStartTime(Math.min(selection.startIdx, selection.endIdx))
                                )}{' '}
                                –{' '}
                                {formatTo12Hour(
                                  slotIndexToEndTime(Math.max(selection.startIdx, selection.endIdx))
                                )}
                              </span>
                              <span
                                className={`w-1 h-5 rounded-full shrink-0 ${
                                  selectionEvaluation.hasConflict
                                    ? 'bg-[#EE2726]'
                                    : 'bg-[#3F6212] dark:bg-[#8CC63F]'
                                }`}
                              />
                            </motion.div>
                          )}

                          {/* Live Red "Now" Line on Today */}
                          {isToday && nowPercent !== null && (
                            <div
                              aria-hidden="true"
                              style={{ left: `${nowPercent}%` }}
                              className="pointer-events-none absolute -top-1 -bottom-1 w-0.5 bg-[#EE2726] z-30"
                            >
                              <span className="absolute -top-1 -left-1 w-2.5 h-2.5 rounded-full bg-[#EE2726] ring-2 ring-white dark:ring-[#0B1528]" />
                            </div>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      ) : (
        /* DAY VIEW (< 700px mobile default & Day toggle): Fluid Vertical Lane */
        <div className="space-y-3">
          {/* 7-Day Selector Strip */}
          <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Choose day in week">
            {weekDays.map((dateStr) => {
              const fmt = formatDayShort(dateStr);
              const isSelectedDay = dateStr === activeDayISO;
              const isToday = dateStr === todayISO;
              const dayCount = facilityBookingsByDate.get(dateStr)?.length || 0;

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => {
                    setSlideDirection(dateStr > activeDayISO ? 1 : -1);
                    setActiveDayISO(dateStr);
                  }}
                  aria-pressed={isSelectedDay}
                  className={`min-h-[48px] rounded-[14px] border px-1 py-1.5 flex flex-col items-center justify-center transition-all cursor-pointer ${
                    isSelectedDay
                      ? 'bg-gradient-to-br from-[#0077C8] to-[#005696] text-white border-[#005696] shadow-[0_6px_14px_-4px_rgba(0,119,200,0.45)]'
                      : isToday
                      ? 'bg-blue-50 text-[#005EA2] border-[#0077C8]/40 hover:bg-blue-100'
                      : isDark
                      ? 'bg-[#0F1E36] text-slate-200 border-slate-700 hover:bg-slate-800'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 shadow-2xs'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wide">{fmt.weekday}</span>
                  <span className="text-xs font-mono font-extrabold tabular-nums mt-0.5">
                    {fmt.dayNum}
                  </span>
                  {dayCount > 0 && (
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 w-1.5 h-1.5 rounded-full ${
                        isSelectedDay ? 'bg-[#8CC63F]' : 'bg-[#0077C8]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Day Header Summary + Animated Free Meter */}
          <div
            className={`rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3 ${
              isDark
                ? 'bg-[#0F1E36]/80 border-slate-700/80'
                : 'bg-white border-slate-200/90 shadow-2xs'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-[42px] h-[42px] rounded-[13px] shrink-0 flex flex-col items-center justify-center leading-none ${
                  activeDayISO === todayISO
                    ? 'bg-gradient-to-br from-[#0077C8] to-[#005696] text-white'
                    : isDark
                    ? 'bg-[#0B1528] text-slate-100 border border-slate-700'
                    : 'bg-slate-100 text-[#0B1528]'
                }`}
              >
                <span className="text-[10px] font-bold uppercase">
                  {formatDayShort(activeDayISO).weekday}
                </span>
                <span className="text-sm font-mono font-extrabold tabular-nums">
                  {formatDayShort(activeDayISO).dayNum}
                </span>
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">
                  {formatDayShort(activeDayISO).full}
                </div>
                <div className="text-[11px] font-mono text-[#4D7C0F] dark:text-[#8CC63F] font-semibold">
                  {activeDayStats.label}
                </div>
              </div>
            </div>

            <div className="w-28 sm:w-36 space-y-1">
              <div
                aria-hidden="true"
                className={`h-2 w-full rounded-full overflow-hidden ${
                  isDark ? 'bg-slate-800' : 'bg-slate-200/80'
                }`}
              >
                <motion.div
                  key={`day-meter-${activeDayISO}`}
                  initial={
                    prefersReducedMotion
                      ? { width: `${Math.round(activeDayStats.ratio * 100)}%` }
                      : { width: '0%' }
                  }
                  animate={{ width: `${Math.round(activeDayStats.ratio * 100)}%` }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { duration: 0.5, ease: [0.16, 1, 0.3, 1] }
                  }
                  className="h-full rounded-full bg-gradient-to-r from-[#8CC63F] to-[#5EA814]"
                />
              </div>
            </div>
          </div>

          {/* Fluid Vertical Day Lane */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeDayISO}
              initial={
                prefersReducedMotion
                  ? false
                  : { opacity: 0, x: slideDirection * 20 }
              }
              animate={{ opacity: 1, x: 0 }}
              exit={
                prefersReducedMotion
                  ? undefined
                  : { opacity: 0, x: slideDirection * -20 }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.22, ease: [0.16, 1, 0.3, 1] }
              }
              role="grid"
              aria-label={`Daily availability schedule for ${facility.name}, ${formatDayShort(activeDayISO).full}`}
              className={`rounded-2xl border p-2.5 sm:p-3 ${
                isDark
                  ? 'bg-[#0B1528] border-slate-700/80'
                  : 'bg-slate-50/50 border-slate-200/90 shadow-xs'
              }`}
            >
              <div className="flex gap-2.5">
                {/* Left Time Axis Labels (7 AM - 8 PM) */}
                <div
                  aria-hidden="true"
                  className="w-16 shrink-0 flex flex-col justify-between py-0.5 text-right pr-1"
                >
                  {Array.from({ length: HOUR_COUNT }, (_, hIdx) => {
                    const hr = SLOT_START_HOUR + hIdx;
                    const label =
                      hr === 12 ? '12 PM' : hr > 12 ? `${hr - 12} PM` : `${hr} AM`;
                    return (
                      <div
                        key={hr}
                        className={`h-[88px] text-[11px] font-mono font-medium tabular-nums leading-none pt-1 ${
                          isDark ? 'text-slate-300' : 'text-slate-600'
                        }`}
                      >
                        {label}
                      </div>
                    );
                  })}
                </div>

                {/* Single Rounded 18px Vertical Free-Time Lane */}
                <div
                  className={`relative flex-1 rounded-[18px] border ${
                    isDark
                      ? 'bg-gradient-to-b from-[#8CC63F]/14 to-[#8CC63F]/4 border-[#8CC63F]/20'
                      : 'bg-gradient-to-b from-[#8CC63F]/14 to-[#8CC63F]/4 border-[#8CC63F]/25'
                  }`}
                >
                  {/* Faint Horizontal Hour Guide Lines */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[18px] overflow-hidden flex flex-col"
                  >
                    {Array.from({ length: HOUR_COUNT }, (_, hIdx) => (
                      <div
                        key={hIdx}
                        className={`flex-1 ${
                          hIdx > 0
                            ? isDark
                              ? 'border-t border-white/[0.07]'
                              : 'border-t border-slate-900/[0.07]'
                            : ''
                        }`}
                      />
                    ))}
                  </div>

                  {/* Blocked Spans Vertical */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[18px] overflow-hidden"
                  >
                    {getDayBlockedSpans(activeDayISO).map((span) => (
                      <div
                        key={`day-blocked-${span.startIdx}`}
                        style={{
                          top: `calc(${span.startPct}% + 2px)`,
                          height: `calc(${span.sizePct}% - 4px)`,
                        }}
                        className="absolute inset-x-1.5 rounded-[13px] gantt-pattern-blocked border border-slate-300/70 dark:border-slate-600/60 px-3 flex items-center gap-2 overflow-hidden"
                      >
                        <Lock
                          className="w-3.5 h-3.5 shrink-0 text-slate-600 dark:text-slate-300"
                          aria-hidden="true"
                        />
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                          {span.fullReason}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Booked Bars Vertical */}
                  {getDayBookingBars(activeDayISO).map(({ booking, startPct, sizePct, label, timeRangeLabel }, bIdx) => {
                    const isApproved = booking.status === 'approved';
                    return (
                      <motion.div
                        key={booking.id}
                        aria-hidden="true"
                        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 420, damping: 28, delay: bIdx * 0.04 }
                        }
                        style={{
                          top: `calc(${startPct}% + 2px)`,
                          height: `calc(${sizePct}% - 4px)`,
                        }}
                        className={`pointer-events-none absolute inset-x-1.5 rounded-[13px] px-3 py-1.5 flex items-center justify-between gap-2 overflow-hidden z-10 ${
                          isApproved
                            ? 'bg-gradient-to-br from-[#0077C8] to-[#005B9E] text-white border border-[#004A80]/40 shadow-sm'
                            : 'gantt-pattern-pending text-[#0B1528] border border-[#D97706]/70'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isApproved ? (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 shrink-0 text-[#92400E]" />
                          )}
                          <span className="text-xs font-semibold truncate">{label}</span>
                        </div>
                        <span
                          className={`text-[11px] font-mono shrink-0 ${
                            isApproved ? 'text-blue-100' : 'text-amber-900'
                          }`}
                        >
                          {timeRangeLabel}
                        </span>
                      </motion.div>
                    );
                  })}

                  {/* Ghost Preview in Day View */}
                  {activePreviewCell?.date === activeDayISO && (
                    <div
                      aria-hidden="true"
                      style={{
                        top: `calc(${(activePreviewCell.slotIdx / TOTAL_SLOTS) * 100}% + 2px)`,
                        height: `calc(${(1 / TOTAL_SLOTS) * 100}% - 4px)`,
                      }}
                      className="pointer-events-none absolute inset-x-1.5 rounded-[12px] border-2 border-dashed border-[#4D7C0F] dark:border-[#8CC63F] bg-[#8CC63F]/18 z-[15] flex items-center justify-between px-3"
                    >
                      <span className="text-[11px] font-semibold text-[#3F6212] dark:text-[#8CC63F]">
                        Available
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md bg-[#0B1528] text-white dark:bg-white dark:text-[#0B1528] text-[10px] font-mono font-bold">
                        {formatTo12Hour(slotIndexToStartTime(activePreviewCell.slotIdx))} –{' '}
                        {formatTo12Hour(slotIndexToEndTime(activePreviewCell.slotIdx))}
                      </span>
                    </div>
                  )}

                  {/* 26 Interactive >=44px Touch Target Rows */}
                  <div className="relative z-20 flex flex-col">
                    {Array.from({ length: TOTAL_SLOTS }, (_, slotIdx) => {
                      const slotStart = slotIndexToStartTime(slotIdx);
                      const slotEnd = slotIndexToEndTime(slotIdx);
                      const status = getSlotStatus(activeDayISO, slotIdx);
                      const dayFmt = formatDayShort(activeDayISO);

                      const isSelected =
                        selection?.date === activeDayISO &&
                        slotIdx >= Math.min(selection.startIdx, selection.endIdx) &&
                        slotIdx <= Math.max(selection.startIdx, selection.endIdx);
                      const isConflictSel = isSelected && selectionEvaluation.hasConflict;
                      const isFocused = focusedCell.row === slotIdx && focusedCell.col === 0;

                      const statusDesc = status.approvedBooking
                        ? `confirmed reservation, ${getSafeBookingLabel(status.approvedBooking)}`
                        : status.pendingBooking
                        ? `pending review, ${getSafeBookingLabel(status.pendingBooking)}`
                        : status.isBlocked
                        ? status.blockedReason.toLowerCase()
                        : 'available';

                      const cellAriaLabel = `${dayFmt.full}, ${formatTo12Hour(
                        slotStart
                      )} to ${formatTo12Hour(slotEnd)}, ${statusDesc}${
                        isSelected ? (isConflictSel ? ', selected conflict' : ', selected') : ''
                      }`;

                      return (
                        <div key={slotIdx} role="row" className="flex">
                          <div role="rowheader" className="sr-only">
                            {formatTo12Hour(slotStart)}
                          </div>
                          <div
                            ref={(el) => {
                              if (el) cellRefs.current.set(`${slotIdx}-0`, el);
                              else cellRefs.current.delete(`${slotIdx}-0`);
                            }}
                            role="gridcell"
                            tabIndex={isFocused ? 0 : -1}
                            aria-label={cellAriaLabel}
                            aria-selected={isSelected}
                            onPointerDown={handleCellPointerDown}
                            onMouseDown={(e) => handleCellMouseDown(activeDayISO, slotIdx, e)}
                            onClick={() => handleCellClick(activeDayISO, slotIdx)}
                            onMouseEnter={() => handleCellMouseEnter(activeDayISO, slotIdx)}
                            onMouseLeave={() => {
                              if (hoveredCell?.date === activeDayISO && hoveredCell?.slotIdx === slotIdx) {
                                setHoveredCell(null);
                              }
                            }}
                            onFocus={() => setFocusedCell({ row: slotIdx, col: 0 })}
                            onKeyDown={(e) =>
                              handleGridKeyDown(e, slotIdx, 0, activeDayISO, slotIdx)
                            }
                            className="flex-1 min-h-[44px] px-3 flex items-center justify-end cursor-pointer focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0077C8] focus-visible:ring-inset focus-visible:rounded-lg"
                          >
                            {!status.isBlocked && !status.approvedBooking && !status.pendingBooking && !isSelected && (
                              <span
                                aria-hidden="true"
                                className="text-[10px] font-mono text-slate-600/65 dark:text-slate-300/60"
                              >
                                {formatTo12Hour(slotStart)}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Selection Pill Vertical Overlay */}
                  {selection?.date === activeDayISO && (
                    <motion.div
                      key={`day-sel-${shakeTriggerKey}`}
                      aria-hidden="true"
                      initial={prefersReducedMotion ? false : { opacity: 0.6, scale: 0.97 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 460, damping: 30 }
                      }
                      style={{
                        top: `calc(${
                          (Math.min(selection.startIdx, selection.endIdx) / TOTAL_SLOTS) * 100
                        }% + 2px)`,
                        height: `calc(${
                          ((Math.max(selection.startIdx, selection.endIdx) -
                            Math.min(selection.startIdx, selection.endIdx) +
                            1) /
                            TOTAL_SLOTS) *
                          100
                        }% - 4px)`,
                      }}
                      className={`pointer-events-none absolute inset-x-1.5 rounded-[14px] border-2 z-[25] flex flex-col items-center justify-between py-1 px-2.5 ${
                        selectionEvaluation.hasConflict
                          ? 'border-[#EE2726] bg-[#EE2726]/25 shadow-[0_6px_18px_-4px_rgba(238,39,38,0.45)] smartspace-conflict-shake'
                          : 'border-[#4D7C0F] bg-gradient-to-b from-[#8CC63F]/40 via-[#8CC63F]/50 to-[#8CC63F]/40 shadow-[0_6px_20px_-4px_rgba(140,198,63,0.45)]'
                      }`}
                    >
                      <span
                        className={`h-1 w-8 rounded-full shrink-0 ${
                          selectionEvaluation.hasConflict
                            ? 'bg-[#EE2726]'
                            : 'bg-[#3F6212] dark:bg-[#8CC63F]'
                        }`}
                      />
                      <span
                        className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md shadow-2xs ${
                          selectionEvaluation.hasConflict
                            ? 'bg-white/95 text-[#991B1B] dark:bg-[#0B1528]/95 dark:text-red-200'
                            : 'bg-white/95 text-[#0B1528] dark:bg-[#0B1528]/95 dark:text-white'
                        }`}
                      >
                        {formatTo12Hour(
                          slotIndexToStartTime(Math.min(selection.startIdx, selection.endIdx))
                        )}{' '}
                        –{' '}
                        {formatTo12Hour(
                          slotIndexToEndTime(Math.max(selection.startIdx, selection.endIdx))
                        )}
                      </span>
                      <span
                        className={`h-1 w-8 rounded-full shrink-0 ${
                          selectionEvaluation.hasConflict
                            ? 'bg-[#EE2726]'
                            : 'bg-[#3F6212] dark:bg-[#8CC63F]'
                        }`}
                      />
                    </motion.div>
                  )}

                  {/* Horizontal Red "Now" Indicator in Day View */}
                  {activeDayISO === todayISO && nowPercent !== null && (
                    <div
                      aria-hidden="true"
                      style={{ top: `${nowPercent}%` }}
                      className="pointer-events-none absolute -left-1 right-0 h-0.5 bg-[#EE2726] z-30 flex items-center"
                    >
                      <span className="w-2.5 h-2.5 rounded-full bg-[#EE2726] ring-2 ring-white dark:ring-[#0B1528]" />
                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#EE2726] text-white text-[10px] font-mono font-bold leading-none">
                        NOW
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      )}

      {/* 3. LEGEND (Color + Shape/Pattern + Label — never color alone) */}
      <div
        className={`flex flex-wrap items-center gap-x-4 gap-y-2 text-xs px-1 ${
          isDark ? 'text-slate-300' : 'text-slate-700'
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="w-3.5 h-3.5 rounded-md border border-[#8CC63F]/50 bg-gradient-to-b from-[#8CC63F]/25 to-[#8CC63F]/10 inline-block"
          />
          <span>Available</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="w-3.5 h-3.5 rounded-md bg-gradient-to-br from-[#0077C8] to-[#005B9E] inline-flex items-center justify-center text-white"
          >
            <Check className="w-2.5 h-2.5" />
          </span>
          <span>Confirmed</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="w-3.5 h-3.5 rounded-md gantt-pattern-pending border border-[#D97706] inline-flex items-center justify-center text-[#92400E]"
          >
            <Clock className="w-2.5 h-2.5" />
          </span>
          <span>Pending review</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="w-3.5 h-3.5 rounded-md gantt-pattern-blocked border border-slate-400 inline-flex items-center justify-center text-slate-600"
          >
            <Lock className="w-2.5 h-2.5" />
          </span>
          <span>Blocked</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="w-3.5 h-3.5 rounded-md bg-[#8CC63F]/45 border-2 border-[#4D7C0F] inline-block"
          />
          <span>Your selection</span>
        </span>
      </div>

      {/* 4. FLOATING GLASS DOCK AT BOTTOM */}
      <motion.div
        key={`dock-${selection ? 'active' : 'idle'}-${shakeTriggerKey}`}
        initial={prefersReducedMotion ? false : { opacity: 0.85, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { type: 'spring', stiffness: 420, damping: 32 }
        }
        className={`sticky bottom-0 z-30 rounded-2xl border backdrop-blur-md p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
          selection
            ? selectionEvaluation.hasConflict
              ? 'bg-red-50/92 border-[#EE2726] text-[#991B1B] dark:bg-red-950/88 dark:text-red-100 shadow-[0_10px_30px_-8px_rgba(238,39,38,0.28)] smartspace-conflict-shake'
              : 'bg-white/90 border-[#65A30D] text-[#0B1528] dark:bg-[#0B1528]/90 dark:border-[#8CC63F]/70 dark:text-slate-100 shadow-[0_10px_30px_-8px_rgba(101,163,13,0.28)]'
            : isDark
            ? 'bg-[#0F1E36]/85 border-slate-700/80 text-slate-200 shadow-[0_-4px_24px_-8px_rgba(0,0,0,0.45)]'
            : 'bg-white/85 border-slate-200/90 text-slate-700 shadow-[0_-4px_24px_-8px_rgba(11,21,40,0.1)]'
        }`}
      >
        <div className="min-w-0 flex-1">
          {selection ? (
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                {selectionEvaluation.hasConflict ? (
                  <span className="w-6 h-6 rounded-full bg-[#EE2726]/15 text-[#EE2726] flex items-center justify-center shrink-0">
                    <AlertCircle className="w-4 h-4" aria-hidden="true" />
                  </span>
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[#8CC63F]/25 text-[#3F6212] dark:text-[#8CC63F] flex items-center justify-center shrink-0">
                    <Check className="w-4 h-4" aria-hidden="true" />
                  </span>
                )}
                <span className="text-xs sm:text-sm font-bold tracking-tight">
                  {formatDayShort(selection.date).full}
                </span>
                <span className="text-xs sm:text-sm font-mono font-bold tabular-nums">
                  {formatTo12Hour(selectionEvaluation.startTime)} –{' '}
                  {formatTo12Hour(selectionEvaluation.endTime)}
                </span>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg ${
                    selectionEvaluation.hasConflict
                      ? 'bg-[#EE2726]/15 text-[#991B1B] dark:text-red-200'
                      : 'bg-[#8CC63F]/25 text-[#0B1528] dark:text-[#8CC63F]'
                  }`}
                >
                  {formatDurationLabel(
                    Math.min(selection.startIdx, selection.endIdx),
                    Math.max(selection.startIdx, selection.endIdx)
                  )}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pl-8 text-xs">
                <span
                  className={`font-semibold ${
                    selectionEvaluation.hasConflict
                      ? 'text-[#991B1B] dark:text-red-200'
                      : selectionEvaluation.hasPendingOverlap
                      ? 'text-amber-800 dark:text-amber-300'
                      : 'text-[#3F6212] dark:text-[#8CC63F]'
                  }`}
                >
                  {selectionEvaluation.hasConflict
                    ? selectionEvaluation.reason
                    : selectionEvaluation.hasPendingOverlap
                    ? 'No confirmed conflicts · Pending request overlaps'
                    : 'No conflicts'}
                </span>
                {pickingAnchor && (
                  <span className="opacity-75">
                    · Start locked — pick another slot to extend range
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 text-xs">
              <span className="w-6 h-6 rounded-lg bg-[#0077C8]/10 text-[#0077C8] flex items-center justify-center shrink-0">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              <span>
                Click, drag, or tap any available lane slot (30-min steps) to select a time range, or use Arrow keys + Enter.
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={!canSubmitSelection}
          onClick={() => {
            if (!selection || selectionEvaluation.hasConflict || !onSelectSlot) return;
            onSelectSlot(selection.date, selectionEvaluation.startTime, selectionEvaluation.endTime);
          }}
          className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-all ${
            canSubmitSelection
              ? 'bg-[#0077C8] hover:bg-[#0060a3] text-white cursor-pointer shadow-[0_6px_16px_-4px_rgba(0,119,200,0.45)]'
              : 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400 cursor-not-allowed'
          }`}
        >
          <span>Request to book</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </motion.div>
    </div>
  );
};
