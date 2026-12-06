import { BookingRequest, BookingStatus, Facility, Institution } from '../types';
import { formatTimeRange, formatTo12Hour } from '../utils/timeFormat';

export interface CalendarUser {
  name?: string;
  email: string;
}

export type CalendarViewMode = 'month' | 'week' | 'day' | 'list' | 'timeline';
export type CalendarRole = 'end-user' | 'admin' | 'super-admin';

export interface CalendarSlotPrefill {
  facilityId: string;
  date: string;
  startTime: string;
  endTime: string;
}

export interface CalendarFilterState {
  statuses: BookingStatus[];
  venueType: string;
  institutionId: string;
  facilityId: string;
  onlyMine: boolean;
  onlyExternal: boolean;
  searchQuery: string;
}

export const CALENDAR_START_HOUR = 7;
export const CALENDAR_END_HOUR = 20;
export const CALENDAR_TOTAL_HOURS = CALENDAR_END_HOUR - CALENDAR_START_HOUR;
export const CALENDAR_HOUR_HEIGHT = 60; // 60px per hour (1px per minute)

export const DEFAULT_VISIBLE_STATUSES: BookingStatus[] = ['approved', 'pending'];

export function createDefaultFilters(): CalendarFilterState {
  return {
    statuses: [...DEFAULT_VISIBLE_STATUSES],
    venueType: 'all',
    institutionId: 'all',
    facilityId: 'all',
    onlyMine: false,
    onlyExternal: false,
    searchQuery: '',
  };
}

/**
 * Parses either "HH:mm" or normalized 12-hour strings like "1:30 PM" to minutes from midnight.
 */
export function parseTimeToMinutes(value: string): number {
  if (!value) return 0;
  const trimmed = value.trim();
  const twelveHourMatch = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(trimmed);
  if (twelveHourMatch) {
    let hour = Number(twelveHourMatch[1]);
    const minute = Number(twelveHourMatch[2]);
    const meridiem = twelveHourMatch[3].toUpperCase();
    if (meridiem === 'PM' && hour !== 12) hour += 12;
    if (meridiem === 'AM' && hour === 12) hour = 0;
    return hour * 60 + minute;
  }

  const twentyFourMatch = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(trimmed);
  if (twentyFourMatch) {
    const hour = Number(twentyFourMatch[1]);
    const minute = Number(twentyFourMatch[2]);
    return hour * 60 + minute;
  }

  return 0;
}

export function minutesToHHmm(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatHourLabel(hour24: number): string {
  if (hour24 === 0) return '12 AM';
  if (hour24 < 12) return `${hour24} AM`;
  if (hour24 === 12) return '12 PM';
  return `${hour24 - 12} PM`;
}

export function toLocalDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDateLocal(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  return next;
}

export function addMonths(date: Date, months: number): Date {
  const targetMonth = date.getMonth() + months;
  const candidate = new Date(date.getFullYear(), targetMonth, 1);
  const lastDay = new Date(candidate.getFullYear(), candidate.getMonth() + 1, 0).getDate();
  return new Date(candidate.getFullYear(), candidate.getMonth(), Math.min(date.getDate(), lastDay));
}

export function getStartOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0 = Sunday
  return addDays(d, -day);
}

export function getWeekDates(anchorDate: Date): Date[] {
  const start = getStartOfWeek(anchorDate);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/**
 * Always produces a 6 x 7 = 42 day grid starting on Sunday of the first week.
 */
export function getMonthGridDates(anchorDate: Date): Date[] {
  const firstOfMonth = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
  const startOffset = firstOfMonth.getDay();
  const gridStart = addDays(firstOfMonth, -startOffset);
  return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
}

export function formatReadableDate(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? parseIsoDateLocal(isoOrDate) : isoOrDate;
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

export function formatShortDayHeader(date: Date): { weekday: string; dayNumber: string; full: string } {
  return {
    weekday: date.toLocaleDateString('en-US', { weekday: 'short' }),
    dayNumber: String(date.getDate()),
    full: date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }),
  };
}

export function isOwnBooking(booking: BookingRequest, currentUser: CalendarUser | null): boolean {
  if (!currentUser?.email || !booking.requesterEmail) return false;
  return booking.requesterEmail.trim().toLowerCase() === currentUser.email.trim().toLowerCase();
}

export function canViewReservationDetails(
  booking: BookingRequest,
  role: CalendarRole,
  currentUser: CalendarUser | null,
  institutionId: string,
  authorizedFacilityIds?: string[]
): boolean {
  if (role === 'super-admin') return true;
  if (role === 'admin') {
    const matchesFacilityAuthority =
      !authorizedFacilityIds || authorizedFacilityIds.includes(booking.facilityId);
    return (
      matchesFacilityAuthority &&
      (booking.institutionId === institutionId || booking.requesterInstitutionId === institutionId)
    );
  }
  return isOwnBooking(booking, currentUser);
}

export function getBookingDisplayTitle(booking: BookingRequest, canSeeDetails: boolean): string {
  return canSeeDetails ? booking.eventName : 'Reserved';
}

export function getBookingAriaLabel(
  booking: BookingRequest,
  canSeeDetails: boolean,
  facility?: Facility
): string {
  const statusLabel =
    booking.status === 'approved'
      ? 'Approved'
      : booking.status === 'pending'
      ? 'Pending review'
      : 'Rejected';
  const facilityLabel = facility?.name || booking.facilityName;
  const dateLabel = formatReadableDate(booking.date);
  const startLabel = formatTo12Hour(booking.startTime);
  const endLabel = formatTo12Hour(booking.endTime);
  const titleLabel = canSeeDetails ? booking.eventName : 'Reserved';
  return `${statusLabel}: ${facilityLabel}, ${dateLabel}, ${startLabel} to ${endLabel}, ${titleLabel}`;
}

export function matchesCalendarFilters(
  booking: BookingRequest,
  facility: Facility | undefined,
  filters: CalendarFilterState,
  canSeeDetails: boolean,
  currentUser: CalendarUser | null
): boolean {
  if (!filters.statuses.includes(booking.status)) return false;

  if (filters.institutionId !== 'all' && booking.institutionId !== filters.institutionId) {
    return false;
  }

  if (filters.facilityId !== 'all' && booking.facilityId !== filters.facilityId) {
    return false;
  }

  if (filters.venueType !== 'all') {
    if (!facility || facility.type !== filters.venueType) return false;
  }

  if (filters.onlyMine && !isOwnBooking(booking, currentUser)) {
    return false;
  }

  if (filters.onlyExternal && !booking.isExternalRequest) {
    return false;
  }

  const q = filters.searchQuery.trim().toLowerCase();
  if (q) {
    const timeText = formatTimeRange(booking.startTime, booking.endTime).toLowerCase();
    const facilityText = (facility?.name || booking.facilityName || '').toLowerCase();
    const buildingText = (facility?.building || '').toLowerCase();
    const publicMatched =
      facilityText.includes(q) ||
      buildingText.includes(q) ||
      booking.date.toLowerCase().includes(q) ||
      timeText.includes(q);

    if (!canSeeDetails) {
      return publicMatched || 'reserved'.includes(q);
    }

    const privateMatched =
      booking.eventName.toLowerCase().includes(q) ||
      booking.requesterName.toLowerCase().includes(q) ||
      booking.referenceNumber.toLowerCase().includes(q) ||
      (booking.organization || '').toLowerCase().includes(q) ||
      (booking.permitReference || '').toLowerCase().includes(q);

    return publicMatched || privateMatched;
  }

  return true;
}

export interface PositionedBookingEvent {
  booking: BookingRequest;
  startMin: number;
  endMin: number;
  col: number;
  totalCols: number;
}

/**
 * Interval layout algorithm so overlapping reservations sit side-by-side cleanly.
 */
export function assignOverlapColumns(dayBookings: BookingRequest[]): PositionedBookingEvent[] {
  if (dayBookings.length === 0) return [];

  const sorted = [...dayBookings]
    .map((booking) => {
      const rawStart = parseTimeToMinutes(booking.startTime);
      const rawEnd = parseTimeToMinutes(booking.endTime);
      const startMin = Math.max(CALENDAR_START_HOUR * 60, Math.min(CALENDAR_END_HOUR * 60 - 15, rawStart));
      const endMin = Math.max(startMin + 30, Math.min(CALENDAR_END_HOUR * 60, rawEnd));
      return { booking, startMin, endMin };
    })
    .sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

  const clusters: Array<typeof sorted> = [];
  let currentCluster: typeof sorted = [];
  let clusterMaxEnd = -1;

  for (const item of sorted) {
    if (currentCluster.length === 0 || item.startMin < clusterMaxEnd) {
      currentCluster.push(item);
      clusterMaxEnd = Math.max(clusterMaxEnd, item.endMin);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterMaxEnd = item.endMin;
    }
  }
  if (currentCluster.length > 0) clusters.push(currentCluster);

  const result: PositionedBookingEvent[] = [];

  for (const cluster of clusters) {
    const colEndTimes: number[] = [];
    const placed: Array<{ item: (typeof sorted)[number]; col: number }> = [];

    for (const item of cluster) {
      let colIndex = colEndTimes.findIndex((endTime) => endTime <= item.startMin);
      if (colIndex === -1) {
        colIndex = colEndTimes.length;
        colEndTimes.push(item.endMin);
      } else {
        colEndTimes[colIndex] = item.endMin;
      }
      placed.push({ item, col: colIndex });
    }

    const totalCols = Math.max(1, colEndTimes.length);
    for (const entry of placed) {
      result.push({
        booking: entry.item.booking,
        startMin: entry.item.startMin,
        endMin: entry.item.endMin,
        col: entry.col,
        totalCols,
      });
    }
  }

  return result;
}

export const STATUS_VISUALS: Record<
  BookingStatus,
  {
    label: string;
    shortLabel: string;
    chipClass: string;
    blockClass: string;
    badgeClass: string;
    dotColor: string;
  }
> = {
  approved: {
    label: 'Approved',
    shortLabel: 'Approved',
    chipClass:
      'bg-[#0077C8] text-white border-[#005E9E] hover:bg-[#0066AD]',
    blockClass:
      'bg-[#0077C8] text-white border border-[#005591] shadow-xs hover:bg-[#0066AD]',
    badgeClass:
      'bg-[#0077C8] text-white border border-[#005591]',
    dotColor: '#0077C8',
  },
  pending: {
    label: 'Pending Review',
    shortLabel: 'Pending',
    chipClass:
      'bg-[#FDB813] text-[#0B1528] border-[#C98B00] hover:bg-[#F0AA04]',
    blockClass:
      'bg-[#FDB813] text-[#0B1528] border border-[#B87D00] shadow-xs hover:bg-[#F0AA04]',
    badgeClass:
      'bg-[#FDB813] text-[#0B1528] border border-[#B87D00]',
    dotColor: '#D99300',
  },
  rejected: {
    label: 'Rejected',
    shortLabel: 'Rejected',
    chipClass:
      'bg-[#FEE2E2] text-[#991B1B] border-[#EE2726]/60 hover:bg-[#FECACA] dark:bg-[#451214] dark:text-[#FECACA] dark:border-[#EE2726]/70',
    blockClass:
      'bg-[#FEF2F2] text-[#991B1B] border border-[#EE2726]/70 line-through decoration-[#EE2726]/50 dark:bg-[#451214] dark:text-[#FECACA]',
    badgeClass:
      'bg-[#FEE2E2] text-[#991B1B] border border-[#EE2726]/60 dark:bg-[#451214] dark:text-[#FECACA]',
    dotColor: '#EE2726',
  },
};

function escapeIcsText(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function formatIcsLocalDateTime(dateIso: string, minutesFromMidnight: number): string {
  const compactDate = dateIso.replace(/-/g, '');
  const hh = String(Math.floor(minutesFromMidnight / 60)).padStart(2, '0');
  const mm = String(minutesFromMidnight % 60).padStart(2, '0');
  return `${compactDate}T${hh}${mm}00`;
}

export function downloadBookingIcs(
  booking: BookingRequest,
  facility?: Facility,
  institution?: Institution
): void {
  const startMin = parseTimeToMinutes(booking.startTime);
  const endMin = parseTimeToMinutes(booking.endTime);
  const nowUtc = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const location = [
    facility?.name || booking.facilityName,
    facility?.building,
    institution?.campus,
    institution?.name,
  ]
    .filter(Boolean)
    .join(', ');

  const descriptionLines = [
    `Reference: ${booking.referenceNumber}`,
    booking.permitReference ? `Permit Code: ${booking.permitReference}` : '',
    `Purpose: ${booking.purpose}`,
    `Attendees: ${booking.attendees}`,
    booking.organization ? `Organization: ${booking.organization}` : '',
  ].filter(Boolean);

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SmartSpace//Campus Facility Reservation Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${booking.id}@smartspace`,
    `DTSTAMP:${nowUtc}`,
    `DTSTART:${formatIcsLocalDateTime(booking.date, startMin)}`,
    `DTEND:${formatIcsLocalDateTime(booking.date, Math.max(startMin + 30, endMin))}`,
    `SUMMARY:${escapeIcsText(`${booking.eventName} — ${facility?.name || booking.facilityName}`)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `DESCRIPTION:${escapeIcsText(descriptionLines.join('\n'))}`,
    `STATUS:${booking.status === 'approved' ? 'CONFIRMED' : 'TENTATIVE'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${booking.referenceNumber.toLowerCase()}-${booking.date}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
