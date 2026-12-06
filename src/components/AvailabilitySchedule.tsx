import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookingRequest, Facility } from '../types';
import { useApp } from '../context/AppContext';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  RotateCcw,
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
const HOUR_COUNT = SLOT_END_HOUR - SLOT_START_HOUR; // 13 hours (7 AM .. 7 PM)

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
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return formatLocalDateISO(d);
}

function formatDayParts(dateStr: string): {
  weekday: string;
  monthDay: string;
  dayNum: number;
  full: string;
  fullWithYear: string;
} {
  const d = parseLocalDateISO(dateStr);
  return {
    weekday: d.toLocaleDateString('en-US', { weekday: 'short' }),
    monthDay: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    dayNum: d.getDate(),
    full: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
    fullWithYear: d.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
  };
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
  if (totalMins === 30) return '30 mins';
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
  const day = parseLocalDateISO(dateStr).getDay();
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

const QUICK_DURATIONS = [
  { slots: 1, label: '30m' },
  { slots: 2, label: '1 hr' },
  { slots: 3, label: '1.5 hrs' },
  { slots: 4, label: '2 hrs' },
  { slots: 6, label: '3 hrs' },
];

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
    userBookings,
    facilityBusySlots,
    handledBookings,
    currentRole,
    hasFacilityAuthority,
    checkTimeConflict,
    allInstitutions,
    currentInstitution,
    currentUser,
  } = useApp();

  const prefersReducedMotion = useReducedMotion();
  const isDark = theme === 'dark';

  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  const todayISO = useMemo(() => formatLocalDateISO(nowDate), [nowDate]);
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();

  const findSmartInitialDate = useCallback(
    (explicitDate?: string): string => {
      if (explicitDate) return explicitDate;
      const now = new Date();
      const baseToday = formatLocalDateISO(now);
      const currentMins = now.getHours() * 60 + now.getMinutes();
      const facOpenM = toMinutes(facility.operatingHours?.open || '07:00');
      const facCloseM = toMinutes(facility.operatingHours?.close || '20:00');
      const maxWindowClose = Math.min(facCloseM, SLOT_END_HOUR * 60);

      for (let offset = 0; offset < 14; offset++) {
        const candidate = addDaysISO(baseToday, offset);
        if (!isFacilityOpenOnDay(facility.operatingHours?.days, candidate)) continue;
        if (offset === 0) {
          // Ensure at least one 30-min open slot remains today
          if (currentMins + SLOT_STEP_MINS <= maxWindowClose && maxWindowClose > facOpenM) {
            return candidate;
          }
        } else {
          return candidate;
        }
      }
      return baseToday;
    },
    [facility.operatingHours?.days, facility.operatingHours?.open, facility.operatingHours?.close]
  );

  const [viewMode, setViewMode] = useState<'day' | 'week'>('day');
  const [weekStartISO, setWeekStartISO] = useState<string>(() =>
    getMondayOfWeekISO(findSmartInitialDate(initialDate))
  );
  const [activeDayISO, setActiveDayISO] = useState<string>(() =>
    findSmartInitialDate(initialDate)
  );

  // Selection state
  const [selection, setSelection] = useState<RangeSelection | null>(null);
  const [pickingAnchor, setPickingAnchor] = useState<{ date: string; slotIdx: number } | null>(null);
  const [shakeTriggerKey, setShakeTriggerKey] = useState(0);
  const prevConflictRef = useRef(false);
  const [announcement, setAnnouncement] = useState('');

  // Roving keyboard refs for day slots grid
  const slotButtonRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const [focusedSlotIdx, setFocusedSlotIdx] = useState<number>(2); // 8:00 AM default

  useEffect(() => {
    const id = window.setInterval(() => setNowDate(new Date()), 60000);
    return () => window.clearInterval(id);
  }, []);

  // Reset state when switching facility
  useEffect(() => {
    const baseDate = findSmartInitialDate(initialDate);
    setSelection(null);
    setPickingAnchor(null);
    setActiveDayISO(baseDate);
    setWeekStartISO(getMondayOfWeekISO(baseDate));
  }, [facility.id, initialDate, findSmartInitialDate]);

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

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDaysISO(weekStartISO, i));
  }, [weekStartISO]);

  const canInspectFacilityBookings =
    currentRole === 'super_admin' ||
    ((currentRole === 'university_admin' || currentRole === 'admin' || currentRole === 'facility_handler') &&
      hasFacilityAuthority(facility.id));

  // Bookings for this facility grouped by date (privacy-scoped)
  const facilityBookingsByDate = useMemo(() => {
    const map = new Map<string, BookingRequest[]>();
    if (canInspectFacilityBookings) {
      for (const b of handledBookings) {
        if (b.facilityId !== facility.id) continue;
        if (b.status !== 'approved' && b.status !== 'pending') continue;
        const list = map.get(b.date) || [];
        list.push(b);
        map.set(b.date, list);
      }
    } else {
      const seenSlots = new Set<string>();
      for (const b of userBookings) {
        if (b.facilityId !== facility.id) continue;
        if (b.status !== 'approved' && b.status !== 'pending') continue;
        const list = map.get(b.date) || [];
        list.push(b);
        map.set(b.date, list);
        if (b.status === 'approved') {
          seenSlots.add(`${b.date}_${b.startTime}_${b.endTime}`);
        }
      }
      for (const slot of facilityBusySlots) {
        if (slot.facilityId !== facility.id) continue;
        const slotKey = `${slot.date}_${slot.startTime}_${slot.endTime}`;
        if (seenSlots.has(slotKey)) continue;
        const syntheticBooking: BookingRequest = {
          id: `busy-${slot.id}`,
          referenceNumber: 'RESERVED',
          institutionId: slot.institutionId,
          facilityId: slot.facilityId,
          facilityName: facility.name,
          eventName: 'Reserved',
          purpose: 'Reserved',
          date: slot.date,
          startTime: slot.startTime,
          endTime: slot.endTime,
          attendees: 0,
          requesterName: '',
          requesterRole: 'Student',
          requesterEmail: '',
          status: 'approved',
          createdAt: '',
        };
        const list = map.get(slot.date) || [];
        list.push(syntheticBooking);
        map.set(slot.date, list);
      }
    }
    for (const [k, list] of map.entries()) {
      list.sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
      map.set(k, list);
    }
    return map;
  }, [canInspectFacilityBookings, handledBookings, userBookings, facilityBusySlots, facility.id, facility.name]);

  // Privacy-safe label
  const getSafeBookingLabel = useCallback(
    (booking: BookingRequest): string => {
      if (canInspectFacilityBookings) {
        return booking.eventName || (booking.status === 'approved' ? 'Reserved' : 'Pending review');
      }
      const userEmail = currentUser?.email?.trim().toLowerCase();
      const requesterEmail = booking.requesterEmail?.trim().toLowerCase();
      const isOwn =
        userBookings.some((u) => u.id === booking.id) ||
        (Boolean(userEmail) && Boolean(requesterEmail) && userEmail === requesterEmail);
      if (isOwn) {
        return booking.eventName || 'Your reservation';
      }
      return booking.status === 'approved' ? 'Reserved' : 'Pending review';
    },
    [canInspectFacilityBookings, currentUser?.email, userBookings]
  );

  // Status of a single 30-min slot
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
        dayOpen,
        outsideHours,
        isPast: isPastDate || isPastToday,
        isBlocked: isSlotBlocked,
        blockedReason: !dayOpen
          ? 'Facility closed on this day'
          : outsideHours
          ? 'Outside operating hours'
          : 'Past time slot',
        shortBlockedLabel: !dayOpen ? 'Closed' : outsideHours ? 'Closed' : 'Past',
        approvedBooking: approved,
        pendingBooking: pending,
      };
    },
    [facility.operatingHours?.days, openMins, closeMins, todayISO, nowMinutes, facilityBookingsByDate]
  );

  // Free stats for a day
  const getDayFreeStats = useCallback(
    (dateStr: string) => {
      const dayOpen = isFacilityOpenOnDay(facility.operatingHours?.days, dateStr);
      if (isBlocked) {
        return { dayOpen, freeSlots: 0, operatingSlots: 0, freeHours: 0, label: 'Restricted', ratio: 0 };
      }
      if (!dayOpen) {
        return { dayOpen, freeSlots: 0, operatingSlots: 0, freeHours: 0, label: 'Closed', ratio: 0 };
      }
      let freeSlots = 0;
      let operatingSlots = 0;
      for (let idx = 0; idx < TOTAL_SLOTS; idx++) {
        const st = getSlotStatus(dateStr, idx);
        if (!st.outsideHours) operatingSlots += 1;
        if (!st.isBlocked && !st.approvedBooking) freeSlots += 1;
      }
      const freeHours = freeSlots * 0.5;
      const formatted = Number.isInteger(freeHours) ? String(freeHours) : freeHours.toFixed(1);
      const label =
        dateStr < todayISO
          ? 'Past'
          : freeSlots === 0
          ? 'Full'
          : `${formatted}h open`;
      return {
        dayOpen,
        freeSlots,
        operatingSlots,
        freeHours,
        label,
        ratio: operatingSlots > 0 ? freeSlots / operatingSlots : 0,
      };
    },
    [facility.operatingHours?.days, getSlotStatus, isBlocked, todayISO]
  );

  // Validate active selection against operating hours + checkTimeConflict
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

    for (let idx = minIdx; idx <= maxIdx; idx++) {
      const info = getSlotStatus(selection.date, idx);
      if (info.isBlocked) {
        return {
          hasConflict: true,
          hasPendingOverlap: false,
          reason: `Unavailable: ${info.blockedReason}`,
          startTime,
          endTime,
        };
      }
    }

    const realConflict = checkTimeConflict(facility.id, selection.date, startTime, endTime);
    if (realConflict.hasConflict) {
      return {
        hasConflict: true,
        hasPendingOverlap: false,
        reason: 'Conflicts with a confirmed reservation during these hours.',
        startTime,
        endTime,
      };
    }

    const dayList = facilityBookingsByDate.get(selection.date) || [];
    const sMin = toMinutes(startTime);
    const eMin = toMinutes(endTime);
    const hasPendingOverlap = dayList.some(
      (b) => b.status === 'pending' && sMin < toMinutes(b.endTime) && eMin > toMinutes(b.startTime)
    );

    return {
      hasConflict: false,
      hasPendingOverlap,
      reason: 'Available — No conflicts',
      startTime,
      endTime,
    };
  }, [selection, isBlocked, getSlotStatus, checkTimeConflict, facility.id, facilityBookingsByDate]);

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
    setAnnouncement('Selection cleared.');
  }, []);

  const announceSelection = useCallback(
    (date: string, startIdx: number, endIdx: number, isAnchorOnly = false) => {
      const minIdx = Math.min(startIdx, endIdx);
      const maxIdx = Math.max(startIdx, endIdx);
      const startTime = slotIndexToStartTime(minIdx);
      const endTime = slotIndexToEndTime(maxIdx);
      const dayFmt = formatDayParts(date).full;
      const start12 = formatTo12Hour(startTime);
      const end12 = formatTo12Hour(endTime);
      const dur = formatDurationLabel(minIdx, maxIdx);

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
          conflictNote = 'Conflicts with confirmed reservation';
        }
      }

      if (isAnchorOnly) {
        setAnnouncement(
          `Start time set: ${dayFmt}, ${start12}. Click an end slot or choose a duration.`
        );
      } else {
        setAnnouncement(
          `${dayFmt}, ${start12} to ${end12}, ${dur}. ${conflictFound ? conflictNote : 'No conflicts'}.`
        );
      }
    },
    [isBlocked, getSlotStatus, checkTimeConflict, facility.id]
  );

  // Two-step slot click selection: click start -> click end (or click outside to start fresh)
  const handleSlotActivate = useCallback(
    (date: string, slotIdx: number) => {
      const slotStatus = getSlotStatus(date, slotIdx);
      // Do not initiate a start pick on a blocked or confirmed slot unless extending/showing feedback
      if (!pickingAnchor && (slotStatus.isBlocked || slotStatus.approvedBooking)) {
        return;
      }

      if (pickingAnchor && pickingAnchor.date === date) {
        if (pickingAnchor.slotIdx === slotIdx) {
          // Clicking the anchor again finalizes a single 30-minute block
          setSelection({ date, startIdx: slotIdx, endIdx: slotIdx });
          setPickingAnchor(null);
          announceSelection(date, slotIdx, slotIdx, false);
          return;
        }
        const minIdx = Math.min(pickingAnchor.slotIdx, slotIdx);
        const maxIdx = Math.max(pickingAnchor.slotIdx, slotIdx);
        setSelection({ date, startIdx: minIdx, endIdx: maxIdx });
        setPickingAnchor(null);
        announceSelection(date, minIdx, maxIdx, false);
      } else {
        setSelection({ date, startIdx: slotIdx, endIdx: slotIdx });
        setPickingAnchor({ date, slotIdx });
        announceSelection(date, slotIdx, slotIdx, true);
      }
    },
    [pickingAnchor, getSlotStatus, announceSelection]
  );

  // Apply quick duration from current selection start
  const handleApplyDuration = (slotCount: number) => {
    if (!selection) return;
    const startIdx = Math.min(selection.startIdx, selection.endIdx);
    const endIdx = Math.min(TOTAL_SLOTS - 1, startIdx + slotCount - 1);
    setSelection({ date: selection.date, startIdx, endIdx });
    setPickingAnchor(null);
    announceSelection(selection.date, startIdx, endIdx, false);
  };

  // Find next 2-hour opening across next 30 days
  const handleFindNextOpening = () => {
    if (isBlocked || hasInvalidHours) return;
    const neededSlots = 4; // 2 hours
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
          setWeekStartISO(getMondayOfWeekISO(dateStr));
          setActiveDayISO(dateStr);
          setViewMode('day');
          setSelection({ date: dateStr, startIdx, endIdx: startIdx + neededSlots - 1 });
          setPickingAnchor(null);
          setFocusedSlotIdx(startIdx);
          announceSelection(dateStr, startIdx, startIdx + neededSlots - 1, false);
          return;
        }
      }
    }
    setAnnouncement('No 2-hour opening found in the next 30 days.');
  };

  const handleJumpNextOpenDay = () => {
    for (let offset = 1; offset <= 14; offset++) {
      const candidate = addDaysISO(activeDayISO, offset);
      if (isFacilityOpenOnDay(facility.operatingHours?.days, candidate) && candidate >= todayISO) {
        setActiveDayISO(candidate);
        setWeekStartISO(getMondayOfWeekISO(candidate));
        return;
      }
    }
  };

  // Navigation handlers
  const handlePrevPeriod = () => {
    if (viewMode === 'week') {
      const prevWeek = addDaysISO(weekStartISO, -7);
      setWeekStartISO(prevWeek);
      setActiveDayISO(prevWeek);
    } else {
      const prevDay = addDaysISO(activeDayISO, -1);
      setActiveDayISO(prevDay);
      setWeekStartISO(getMondayOfWeekISO(prevDay));
    }
  };

  const handleNextPeriod = () => {
    if (viewMode === 'week') {
      const nextWeek = addDaysISO(weekStartISO, 7);
      setWeekStartISO(nextWeek);
      setActiveDayISO(nextWeek);
    } else {
      const nextDay = addDaysISO(activeDayISO, 1);
      setActiveDayISO(nextDay);
      setWeekStartISO(getMondayOfWeekISO(nextDay));
    }
  };

  const handleToday = () => {
    setWeekStartISO(getMondayOfWeekISO(todayISO));
    setActiveDayISO(todayISO);
  };

  // Visible slots on activeDayISO grouped into Morning / Afternoon / Evening
  const slotPeriods = useMemo(() => {
    const periods: {
      id: 'morning' | 'afternoon' | 'evening';
      title: string;
      range: string;
      indices: number[];
    }[] = [
      { id: 'morning', title: 'Morning', range: '7:00 AM – 12:00 PM', indices: [] },
      { id: 'afternoon', title: 'Afternoon', range: '12:00 PM – 5:00 PM', indices: [] },
      { id: 'evening', title: 'Evening', range: '5:00 PM – 8:00 PM', indices: [] },
    ];

    for (let idx = 0; idx < TOTAL_SLOTS; idx++) {
      const slotStartM = SLOT_START_HOUR * 60 + idx * SLOT_STEP_MINS;
      const slotEndM = slotStartM + SLOT_STEP_MINS;
      if (slotStartM < openMins || slotEndM > closeMins) continue;

      if (slotStartM < 12 * 60) {
        periods[0].indices.push(idx);
      } else if (slotStartM < 17 * 60) {
        periods[1].indices.push(idx);
      } else {
        periods[2].indices.push(idx);
      }
    }

    return periods.filter((p) => p.indices.length > 0);
  }, [openMins, closeMins]);

  const visibleIndicesFlat = useMemo(
    () => slotPeriods.flatMap((p) => p.indices),
    [slotPeriods]
  );

  // Keyboard navigation across visible slot buttons
  const handleSlotKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, slotIdx: number) => {
    const pos = visibleIndicesFlat.indexOf(slotIdx);
    if (pos === -1) return;

    let nextPos: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextPos = Math.min(visibleIndicesFlat.length - 1, pos + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextPos = Math.max(0, pos - 1);
    } else if (e.key === 'Home') {
      nextPos = 0;
    } else if (e.key === 'End') {
      nextPos = visibleIndicesFlat.length - 1;
    } else if (e.key === 'Escape' && (selection || pickingAnchor)) {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation?.();
      clearSelection();
      return;
    }

    if (nextPos !== null) {
      e.preventDefault();
      const targetIdx = visibleIndicesFlat[nextPos];
      setFocusedSlotIdx(targetIdx);
      slotButtonRefs.current.get(targetIdx)?.focus();
    }
  };

  if (error || hasInvalidHours) {
    return (
      <div
        role="alert"
        className={`rounded-xl border p-6 text-center space-y-3 ${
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
          {error || 'Facility operating hours are unavailable for this schedule view.'}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0077C8] hover:bg-[#0060a3] text-white text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry Schedule</span>
          </button>
        )}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading facility schedule">
        <div className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 motion-safe:animate-pulse" />
        <div className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800 motion-safe:animate-pulse" />
        <div className="h-64 rounded-xl bg-slate-100 dark:bg-slate-800 motion-safe:animate-pulse" />
      </div>
    );
  }

  const activeDayFmt = formatDayParts(activeDayISO);
  const activeDayOpen = isFacilityOpenOnDay(facility.operatingHours?.days, activeDayISO);
  const activeDayBookings = facilityBookingsByDate.get(activeDayISO) || [];
  const canSubmitSelection = Boolean(selection && !selectionEvaluation.hasConflict && onSelectSlot);

  return (
    <div className={`space-y-5 font-sans ${isDark ? 'text-slate-100' : 'text-[#0B1528]'}`}>
      {/* Screen-reader announcements */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* 1. CLEAN SCHEDULE HEADER & CONTROLS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-700">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-bold tracking-tight">
            <Calendar className="w-4 h-4 text-[#0077C8] shrink-0" aria-hidden="true" />
            <span className="tabular-nums">
              {viewMode === 'week'
                ? formatWeekRangeLabel(weekStartISO)
                : activeDayFmt.fullWithYear}
            </span>
          </div>
          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            {hostInstitution.shortName} · Open{' '}
            <span className="font-mono font-medium tabular-nums">
              {formatTo12Hour(facility.operatingHours.open)} –{' '}
              {formatTo12Hour(facility.operatingHours.close)}
            </span>{' '}
            ({facility.operatingHours.days})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date Navigation */}
          <div
            role="group"
            aria-label="Date navigation"
            className={`inline-flex items-center rounded-lg border p-0.5 ${
              isDark ? 'bg-[#0B1528] border-slate-700' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={handlePrevPeriod}
              aria-label={viewMode === 'week' ? 'Previous week' : 'Previous day'}
              className="w-8 h-8 rounded-md flex items-center justify-center hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleToday}
              className="h-8 px-2.5 text-xs font-semibold rounded-md hover:bg-white dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 cursor-pointer transition-colors whitespace-nowrap"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleNextPeriod}
              aria-label={viewMode === 'week' ? 'Next week' : 'Next day'}
              className="w-8 h-8 rounded-md flex items-center justify-center hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Quick Find Next 2h Slot */}
          <button
            type="button"
            onClick={handleFindNextOpening}
            disabled={isBlocked}
            className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
              isBlocked
                ? 'opacity-50 cursor-not-allowed border-slate-200 text-slate-400'
                : isDark
                ? 'bg-[#0B1528] border-slate-600 text-sky-300 hover:bg-slate-800 cursor-pointer'
                : 'bg-white border-slate-300 text-[#005A9C] hover:bg-blue-50/70 cursor-pointer'
            }`}
          >
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Next 2h Slot</span>
          </button>

          {/* View Mode Segmented Switch */}
          <div
            role="group"
            aria-label="Schedule display mode"
            className={`inline-flex items-center rounded-lg border p-0.5 ${
              isDark ? 'bg-[#0B1528] border-slate-700' : 'bg-slate-100 border-slate-200'
            }`}
          >
            <button
              type="button"
              aria-pressed={viewMode === 'day'}
              onClick={() => setViewMode('day')}
              className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'day'
                  ? 'bg-white text-[#0B1528] shadow-2xs dark:bg-[#0077C8] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              Day Slots
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'week'}
              onClick={() => setViewMode('week')}
              className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'week'
                  ? 'bg-white text-[#0B1528] shadow-2xs dark:bg-[#0077C8] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              Week Overview
            </button>
          </div>
        </div>
      </div>

      {/* 2. 7-DAY WEEK STRIP (Clear One-Click Date Selection) */}
      <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Select date in week">
        {weekDays.map((dateStr) => {
          const fmt = formatDayParts(dateStr);
          const stats = getDayFreeStats(dateStr);
          const isSelectedDay = dateStr === activeDayISO;
          const isToday = dateStr === todayISO;
          const isPastDay = dateStr < todayISO;

          return (
            <button
              key={dateStr}
              type="button"
              onClick={() => {
                setActiveDayISO(dateStr);
                if (viewMode === 'week') setViewMode('day');
              }}
              aria-pressed={isSelectedDay}
              aria-label={`${fmt.full}, ${stats.label}`}
              className={`min-w-0 rounded-xl border px-1.5 py-2 flex flex-col items-center text-center transition-all cursor-pointer ${
                isSelectedDay
                  ? 'bg-[#0077C8] text-white border-[#0060a3] shadow-sm'
                  : isToday
                  ? 'bg-blue-50/80 text-[#0B1528] border-[#0077C8]/40 hover:bg-blue-100/70'
                  : isPastDay || !stats.dayOpen
                  ? isDark
                    ? 'bg-slate-900/50 text-slate-400 border-slate-800 hover:bg-slate-800/60'
                    : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                  : isDark
                  ? 'bg-[#0F1E36] text-slate-100 border-slate-700 hover:bg-slate-800'
                  : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  isSelectedDay
                    ? 'text-blue-100'
                    : isToday
                    ? 'text-[#0077C8]'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {fmt.weekday}
              </span>
              <span className="text-sm font-mono font-bold tabular-nums mt-0.5">
                {fmt.dayNum}
              </span>
              <span
                className={`mt-1 text-[10px] font-medium truncate max-w-full ${
                  isSelectedDay
                    ? 'text-white/95'
                    : stats.freeSlots > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {stats.label}
              </span>
              <span
                aria-hidden="true"
                className={`mt-1.5 h-1 w-full rounded-full overflow-hidden ${
                  isSelectedDay ? 'bg-white/25' : 'bg-slate-200 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`block h-full rounded-full ${
                    isSelectedDay
                      ? 'bg-white'
                      : stats.freeSlots > 0
                      ? 'bg-emerald-600'
                      : 'bg-slate-400'
                  }`}
                  style={{ width: `${Math.round(stats.ratio * 100)}%` }}
                />
              </span>
            </button>
          );
        })}
      </div>

      {/* 3. MAIN SCHEDULE WORKSPACE */}
      {viewMode === 'day' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Clear Half-Hour Slot Picker Grouped by Period */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={`text-xs font-medium ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {pickingAnchor && pickingAnchor.date === activeDayISO ? (
                  <span className="text-[#0077C8] font-semibold">
                    Start set at {formatTo12Hour(slotIndexToStartTime(pickingAnchor.slotIdx))} — click an end slot or pick a duration.
                  </span>
                ) : (
                  <span>
                    1. Click a start time · 2. Click an end time or select a duration
                  </span>
                )}
              </p>
              {selection && (
                <button
                  type="button"
                  onClick={clearSelection}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-950 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear selection</span>
                </button>
              )}
            </div>

            {!activeDayOpen ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-6 text-center space-y-3">
                <Lock className="w-6 h-6 text-slate-400 mx-auto" aria-hidden="true" />
                <div className="space-y-1">
                  <h4 className="text-sm font-bold">
                    Closed on {activeDayFmt.full}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    This facility operates {facility.operatingHours.days} ({formatTo12Hour(facility.operatingHours.open)} – {formatTo12Hour(facility.operatingHours.close)}).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleJumpNextOpenDay}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0077C8] hover:bg-[#0060a3] text-white text-xs font-semibold cursor-pointer"
                >
                  <span>Jump to Next Open Day</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div
                role="grid"
                aria-label={`Available time slots for ${activeDayFmt.fullWithYear}`}
                className="space-y-4"
              >
                {slotPeriods.map((period) => (
                  <div key={period.id} className="space-y-2">
                    <div className="flex items-center justify-between text-xs border-b border-slate-100 dark:border-slate-800 pb-1">
                      <span className="font-bold text-slate-800 dark:text-slate-100">
                        {period.title}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {period.range}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {period.indices.map((slotIdx) => {
                        const slotStart = slotIndexToStartTime(slotIdx);
                        const slotEnd = slotIndexToEndTime(slotIdx);
                        const status = getSlotStatus(activeDayISO, slotIdx);

                        const minSel = selection ? Math.min(selection.startIdx, selection.endIdx) : -1;
                        const maxSel = selection ? Math.max(selection.startIdx, selection.endIdx) : -1;
                        const isSelected = selection?.date === activeDayISO && slotIdx >= minSel && slotIdx <= maxSel;
                        const isConflictSel = isSelected && selectionEvaluation.hasConflict;
                        const isAnchorOnly = Boolean(
                          pickingAnchor && pickingAnchor.date === activeDayISO && pickingAnchor.slotIdx === slotIdx
                        );
                        const isFocused = focusedSlotIdx === slotIdx;

                        const isApproved = Boolean(status.approvedBooking);
                        const isPending = Boolean(status.pendingBooking);
                        const isUnavailable = status.isBlocked || isApproved || isBlocked;

                        let slotBadgeText = 'Open';
                        if (isSelected) {
                          if (isConflictSel) slotBadgeText = 'Conflict';
                          else if (isAnchorOnly) slotBadgeText = 'Start';
                          else if (slotIdx === minSel) slotBadgeText = 'Start';
                          else if (slotIdx === maxSel) slotBadgeText = 'End';
                          else slotBadgeText = 'Selected';
                        } else if (isApproved) {
                          slotBadgeText = 'Reserved';
                        } else if (isPending) {
                          slotBadgeText = 'Pending';
                        } else if (status.isBlocked) {
                          slotBadgeText = status.shortBlockedLabel;
                        } else if (isBlocked) {
                          slotBadgeText = 'Restricted';
                        }

                        const buttonStyle = isSelected
                          ? isConflictSel
                            ? 'border-red-600 bg-red-50 text-red-900 dark:bg-red-950/60 dark:text-red-100'
                            : 'border-[#0060a3] bg-[#0077C8] text-white shadow-xs'
                          : isApproved
                          ? isDark
                            ? 'border-slate-700 bg-slate-800/90 text-slate-400 cursor-not-allowed'
                            : 'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed'
                          : status.isBlocked || isBlocked
                          ? isDark
                            ? 'border-slate-800 bg-slate-900/60 text-slate-500 cursor-not-allowed'
                            : 'border-slate-200/80 bg-slate-50 text-slate-400 cursor-not-allowed'
                          : isPending
                          ? isDark
                            ? 'border-amber-500/50 bg-amber-950/30 text-amber-200 hover:border-amber-400 cursor-pointer'
                            : 'border-amber-300 bg-amber-50/70 text-amber-950 hover:border-amber-400 cursor-pointer'
                          : isDark
                          ? 'border-slate-700 bg-[#0F1E36] text-slate-100 hover:border-[#0077C8] hover:bg-slate-800 cursor-pointer'
                          : 'border-slate-200 bg-white text-slate-900 hover:border-[#0077C8] hover:bg-blue-50/40 cursor-pointer';

                        return (
                          <button
                            key={slotIdx}
                            ref={(el) => {
                              if (el) slotButtonRefs.current.set(slotIdx, el);
                              else slotButtonRefs.current.delete(slotIdx);
                            }}
                            type="button"
                            role="gridcell"
                            tabIndex={isFocused ? 0 : -1}
                            disabled={!pickingAnchor && isUnavailable}
                            aria-selected={isSelected}
                            aria-label={`${activeDayFmt.full}, ${formatTo12Hour(slotStart)} to ${formatTo12Hour(slotEnd)}, ${slotBadgeText}`}
                            onClick={() => handleSlotActivate(activeDayISO, slotIdx)}
                            onFocus={() => setFocusedSlotIdx(slotIdx)}
                            onKeyDown={(e) => handleSlotKeyDown(e, slotIdx)}
                            className={`rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#0077C8] ${buttonStyle}`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-mono font-bold tabular-nums">
                                {formatTo12Hour(slotStart)}
                              </span>
                              {isSelected && !isConflictSel ? (
                                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              ) : isConflictSel ? (
                                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-600" aria-hidden="true" />
                              ) : isApproved || status.isBlocked || isBlocked ? (
                                <Lock className="w-3 h-3 shrink-0 opacity-60" aria-hidden="true" />
                              ) : isPending ? (
                                <Clock className="w-3 h-3 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                              ) : null}
                            </div>
                            <div
                              className={`text-[10px] font-semibold mt-0.5 truncate ${
                                isSelected && !isConflictSel
                                  ? 'text-blue-100'
                                  : isConflictSel
                                  ? 'text-red-700 dark:text-red-200'
                                  : isPending
                                  ? 'text-amber-800 dark:text-amber-300'
                                  : isUnavailable
                                  ? 'opacity-75'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {slotBadgeText}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT: Selected Time Range Summary + Existing Day Reservations */}
          <div className="lg:col-span-5 space-y-4">
            {/* Selected Slot Card */}
            <motion.div
              key={`summary-${shakeTriggerKey}`}
              animate={
                shakeTriggerKey > 0 && !prefersReducedMotion
                  ? { x: [0, -4, 4, -3, 3, 0] }
                  : undefined
              }
              transition={{ duration: 0.3 }}
              className={`rounded-xl border p-4 space-y-3.5 ${
                selection
                  ? selectionEvaluation.hasConflict
                    ? 'border-red-300 bg-red-50/70 dark:border-red-500/50 dark:bg-red-950/30'
                    : 'border-[#0077C8]/40 bg-blue-50/50 dark:border-[#0077C8]/50 dark:bg-[#0F1E36]'
                  : isDark
                  ? 'border-slate-700 bg-[#0F1E36]/70'
                  : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Selected Time Range
                </h4>
                {selection && (
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                    {formatDurationLabel(
                      Math.min(selection.startIdx, selection.endIdx),
                      Math.max(selection.startIdx, selection.endIdx)
                    )}
                  </span>
                )}
              </div>

              {selection ? (
                <>
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-slate-950 dark:text-white">
                      {formatDayParts(selection.date).fullWithYear}
                    </div>
                    <div className="text-base font-mono font-bold text-[#0077C8] dark:text-sky-300 tabular-nums">
                      {formatTo12Hour(selectionEvaluation.startTime)} –{' '}
                      {formatTo12Hour(selectionEvaluation.endTime)}
                    </div>
                  </div>

                  {/* Quick Duration Adjustment Buttons */}
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Quick duration from {formatTo12Hour(selectionEvaluation.startTime)}:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_DURATIONS.map((dur) => {
                        const startIdx = Math.min(selection.startIdx, selection.endIdx);
                        const currentCount =
                          Math.max(selection.startIdx, selection.endIdx) - startIdx + 1;
                        const endM =
                          SLOT_START_HOUR * 60 + (startIdx + dur.slots) * SLOT_STEP_MINS;
                        const exceedsClose = endM > closeMins || startIdx + dur.slots > TOTAL_SLOTS;
                        const isActiveDur = currentCount === dur.slots;

                        return (
                          <button
                            key={dur.slots}
                            type="button"
                            disabled={exceedsClose}
                            onClick={() => handleApplyDuration(dur.slots)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                              exceedsClose
                                ? 'opacity-40 cursor-not-allowed border-slate-200 text-slate-400'
                                : isActiveDur
                                ? 'bg-[#0077C8] border-[#0077C8] text-white cursor-pointer'
                                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer dark:bg-slate-800 dark:border-slate-600 dark:text-slate-200'
                            }`}
                          >
                            {dur.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Validation Status */}
                  <div
                    className={`rounded-lg px-3 py-2 text-xs font-semibold flex items-start gap-2 ${
                      selectionEvaluation.hasConflict
                        ? 'bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-200'
                        : selectionEvaluation.hasPendingOverlap
                        ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'
                        : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200'
                    }`}
                  >
                    {selectionEvaluation.hasConflict ? (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : selectionEvaluation.hasPendingOverlap ? (
                      <Clock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <Check className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <span>
                      {selectionEvaluation.hasConflict
                        ? selectionEvaluation.reason
                        : selectionEvaluation.hasPendingOverlap
                        ? 'Open, though a pending request overlaps these hours.'
                        : 'Available — No scheduling conflicts'}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={!canSubmitSelection}
                    onClick={() => {
                      if (!selection || selectionEvaluation.hasConflict || !onSelectSlot) return;
                      onSelectSlot(
                        selection.date,
                        selectionEvaluation.startTime,
                        selectionEvaluation.endTime
                      );
                    }}
                    className={`w-full min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                      canSubmitSelection
                        ? 'bg-[#0077C8] hover:bg-[#0060a3] text-white cursor-pointer shadow-xs'
                        : 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <span>Continue with Selected Time</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </>
              ) : (
                <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
                  <p className="leading-relaxed">
                    Select any <strong>Open</strong> slot on the schedule grid to set your start time, or click <strong>Next 2h Slot</strong> above to jump to the earliest open window.
                  </p>
                  <button
                    type="button"
                    disabled
                    className="w-full min-h-[38px] px-4 py-2 rounded-lg bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400 text-xs font-semibold cursor-not-allowed"
                  >
                    Select a time slot first
                  </button>
                </div>
              )}
            </motion.div>

            {/* Existing Reservations List for Active Day */}
            <div
              className={`rounded-xl border p-4 space-y-3 ${
                isDark ? 'border-slate-700 bg-[#0F1E36]/60' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Bookings on {activeDayFmt.monthDay}
                </h4>
                <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                  {activeDayBookings.length} scheduled
                </span>
              </div>

              {activeDayBookings.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  No confirmed or pending reservations on this date. All open hours are currently available.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeDayBookings.map((booking) => {
                    const isApproved = booking.status === 'approved';
                    return (
                      <li key={booking.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {getSafeBookingLabel(booking)}
                          </div>
                          <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 tabular-nums mt-0.5">
                            {formatTo12Hour(booking.startTime)} – {formatTo12Hour(booking.endTime)}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            isApproved
                              ? 'bg-blue-50 text-[#005A9C] border-blue-200 dark:bg-blue-950/60 dark:text-sky-300 dark:border-blue-800'
                              : 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800'
                          }`}
                        >
                          {isApproved ? 'Confirmed' : 'Pending'}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* WEEK OVERVIEW MODE: Clean Structured 7-Day Hourly Matrix */
        <div
          className={`rounded-xl border overflow-hidden ${
            isDark ? 'border-slate-700 bg-[#0F1E36]' : 'border-slate-200 bg-white'
          }`}
        >
          {/* Hour Ruler Header */}
          <div className="hidden md:grid grid-cols-[148px_1fr_92px] items-center border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            <span>Day</span>
            <div className="grid grid-cols-13 text-center font-mono tabular-nums">
              {Array.from({ length: HOUR_COUNT }, (_, hIdx) => {
                const hr = SLOT_START_HOUR + hIdx;
                const label = hr === 12 ? '12p' : hr > 12 ? `${hr - 12}p` : `${hr}a`;
                return <span key={hr}>{label}</span>;
              })}
            </div>
            <span className="text-right">Action</span>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {weekDays.map((dateStr) => {
              const fmt = formatDayParts(dateStr);
              const stats = getDayFreeStats(dateStr);
              const isToday = dateStr === todayISO;
              const isActive = dateStr === activeDayISO;

              return (
                <div
                  key={dateStr}
                  className={`grid grid-cols-1 md:grid-cols-[148px_1fr_92px] items-center gap-2.5 px-3 py-2.5 transition-colors ${
                    isActive
                      ? 'bg-blue-50/50 dark:bg-blue-950/20'
                      : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                  }`}
                >
                  {/* Day Name + Open Count */}
                  <div className="flex md:block items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-bold ${
                          isToday ? 'text-[#0077C8] dark:text-sky-300' : ''
                        }`}
                      >
                        {fmt.full}
                      </span>
                      {isToday && (
                        <span className="text-[10px] font-bold text-[#0077C8] dark:text-sky-300">
                          Today
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {stats.label}
                    </span>
                  </div>

                  {/* 13 Clean Hourly Blocks (7 AM - 8 PM) */}
                  <div className="grid grid-cols-13 gap-1" role="group" aria-label={`Hourly availability for ${fmt.full}`}>
                    {Array.from({ length: HOUR_COUNT }, (_, hIdx) => {
                      const slotA = getSlotStatus(dateStr, hIdx * 2);
                      const slotB = getSlotStatus(dateStr, hIdx * 2 + 1);
                      const hourLabel = formatTo12Hour(slotIndexToStartTime(hIdx * 2));

                      const allBlocked =
                        (slotA.isBlocked && slotB.isBlocked) || isBlocked;
                      const anyApproved = Boolean(slotA.approvedBooking || slotB.approvedBooking);
                      const anyPending = Boolean(slotA.pendingBooking || slotB.pendingBooking);
                      const isHourFree = !allBlocked && !anyApproved;

                      let blockClass =
                        'bg-emerald-100 border-emerald-300 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:border-emerald-700';
                      let blockTitle = `${fmt.full} ${hourLabel} · Open`;
                      if (anyApproved) {
                        blockClass =
                          'bg-[#0077C8] border-[#005A9C] dark:bg-[#0077C8]';
                        blockTitle = `${fmt.full} ${hourLabel} · Reserved`;
                      } else if (allBlocked) {
                        blockClass =
                          'bg-slate-200 border-slate-300 dark:bg-slate-800 dark:border-slate-700';
                        blockTitle = `${fmt.full} ${hourLabel} · Closed / Past`;
                      } else if (anyPending) {
                        blockClass =
                          'bg-amber-200 border-amber-400 hover:bg-amber-300 dark:bg-amber-900/60 dark:border-amber-600';
                        blockTitle = `${fmt.full} ${hourLabel} · Pending review`;
                      }

                      return (
                        <button
                          key={hIdx}
                          type="button"
                          disabled={!isHourFree}
                          title={blockTitle}
                          aria-label={blockTitle}
                          onClick={() => {
                            setActiveDayISO(dateStr);
                            setViewMode('day');
                            const firstSlot = !slotA.isBlocked && !slotA.approvedBooking ? hIdx * 2 : hIdx * 2 + 1;
                            const endSlot = !slotB.isBlocked && !slotB.approvedBooking ? hIdx * 2 + 1 : firstSlot;
                            setSelection({ date: dateStr, startIdx: firstSlot, endIdx: endSlot });
                            setPickingAnchor(null);
                            announceSelection(dateStr, firstSlot, endSlot, false);
                          }}
                          className={`h-7 rounded border transition-colors ${
                            isHourFree ? 'cursor-pointer' : 'cursor-not-allowed'
                          } ${blockClass}`}
                        />
                      );
                    })}
                  </div>

                  {/* Jump to Day Slots */}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDayISO(dateStr);
                        setViewMode('day');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      <CalendarDays className="w-3 h-3 text-[#0077C8]" aria-hidden="true" />
                      <span>Pick slots</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. CLEAR STATUS LEGEND */}
      <div
        className={`flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs ${
          isDark ? 'text-slate-300' : 'text-slate-600'
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="w-3.5 h-3.5 rounded border border-slate-300 bg-white dark:bg-[#0F1E36] dark:border-slate-600 inline-block"
          />
          <span>Open slot</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="w-3.5 h-3.5 rounded bg-[#0077C8] text-white inline-flex items-center justify-center"
          >
            <Check className="w-2.5 h-2.5" />
          </span>
          <span>Selected</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="w-3.5 h-3.5 rounded border border-slate-300 bg-slate-200 text-slate-600 inline-flex items-center justify-center"
          >
            <Lock className="w-2.5 h-2.5" />
          </span>
          <span>Reserved / Closed</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="w-3.5 h-3.5 rounded border border-amber-400 bg-amber-100 text-amber-900 inline-flex items-center justify-center"
          >
            <Clock className="w-2.5 h-2.5" />
          </span>
          <span>Pending review</span>
        </span>
      </div>
    </div>
  );
};
