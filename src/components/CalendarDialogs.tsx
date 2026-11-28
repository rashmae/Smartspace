import React, { useState, useEffect, useRef, useId } from 'react';
import { createPortal } from 'react-dom';
import { BookingRequest, Facility } from '../types';
import { BookingForm, PrefilledBookingSlot } from './BookingForm';
import { formatTimeRange } from '../utils/timeFormat';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Keyboard,
  Move,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  CALENDAR_END_HOUR,
  CALENDAR_START_HOUR,
  formatHourLabel,
  formatReadableDate,
  minutesToHHmm,
  parseTimeToMinutes,
} from './calendarUtils';

function useModalDialogBehavior(isOpen: boolean, onClose: () => void) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;

    const timer = window.setTimeout(() => {
      const container = containerRef.current;
      if (!container) return;
      const focusables = container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        container.focus();
      }
    }, 10);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'Tab' && containerRef.current) {
        const focusables = Array.from(
          containerRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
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

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', handleKeyDown, true);
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
    };
  }, [isOpen, onClose]);

  return containerRef;
}

/* -------------------------------------------------------------------------- */
/* 1. CANCEL RESERVATION CONFIRMATION DIALOG                                  */
/* -------------------------------------------------------------------------- */
interface CancelBookingDialogProps {
  booking: BookingRequest | null;
  onClose: () => void;
  onConfirm: (bookingId: string, reason?: string) => void;
}

export const CancelBookingDialog: React.FC<CancelBookingDialogProps> = ({
  booking,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const titleId = useId();
  const reasonId = useId();
  const containerRef = useModalDialogBehavior(Boolean(booking), onClose);

  useEffect(() => {
    setReason('');
  }, [booking]);

  if (!booking || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2 text-red-700">
            <Trash2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h3 id={titleId} className="text-base font-extrabold text-slate-950">
              Cancel Reservation?
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cancel reservation dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 min-w-[36px] min-h-[36px] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
          <div className="font-bold text-slate-950">{booking.eventName}</div>
          <div className="text-slate-600">{booking.facilityName}</div>
          <div className="text-slate-700 font-semibold">
            {formatReadableDate(booking.date)} · {formatTimeRange(booking.startTime, booking.endTime)}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={reasonId} className="block text-xs font-bold text-slate-700">
            Optional note (for your reference before removing)
          </label>
          <textarea
            id={reasonId}
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Event moved to another date or no longer needed..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0077C8]"
          />
          <p className="text-[11px] text-slate-600">
            Confirming cancels and removes this reservation from the active schedule.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            Keep Reservation
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm(booking.id, reason.trim() || undefined);
              onClose();
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#EE2726] hover:bg-[#D11D1C] text-white text-xs font-bold cursor-pointer"
          >
            Confirm Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* -------------------------------------------------------------------------- */
/* 2. ADMIN QUICK REJECT DIALOG                                               */
/* -------------------------------------------------------------------------- */
interface RejectBookingDialogProps {
  booking: BookingRequest | null;
  onClose: () => void;
  onConfirmReject: (bookingId: string, reason: string) => void;
}

const REJECT_PRESETS = [
  'Facility unavailable due to scheduled maintenance or inspection.',
  'Venue reserved for official institutional academic function.',
  'Expected attendee count exceeds facility seating capacity.',
  'Incomplete clearance documentation or adviser endorsement.',
];

export const RejectBookingDialog: React.FC<RejectBookingDialogProps> = ({
  booking,
  onClose,
  onConfirmReject,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const textareaId = useId();
  const errorId = useId();
  const containerRef = useModalDialogBehavior(Boolean(booking), onClose);

  useEffect(() => {
    setReason('');
    setError(null);
  }, [booking]);

  if (!booking || typeof document === 'undefined') return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('Please select a preset or provide a rejection reason.');
      return;
    }
    onConfirmReject(booking.id, reason.trim());
    onClose();
  };

  return createPortal(
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2 text-red-700">
            <XCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h3 id={titleId} className="text-base font-extrabold text-slate-950">
              Decline Reservation Request
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rejection dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 min-w-[36px] min-h-[36px] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
          <div className="font-bold text-slate-950">{booking.eventName}</div>
          <div className="text-slate-600">
            {booking.facilityName} · {booking.requesterName}
          </div>
          <div className="text-slate-700 font-semibold">
            {formatReadableDate(booking.date)} · {formatTimeRange(booking.startTime, booking.endTime)}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-slate-700">Quick rationale presets</span>
            <div className="space-y-1.5">
              {REJECT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setReason(preset);
                    setError(null);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl border text-xs transition-colors cursor-pointer ${
                    reason === preset
                      ? 'border-[#0077C8] bg-[#EFF7FD] text-slate-950 font-semibold'
                      : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor={textareaId} className="block text-xs font-bold text-slate-700">
              Rejection Reason *
            </label>
            <textarea
              id={textareaId}
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError(null);
              }}
              aria-describedby={error ? errorId : undefined}
              placeholder="Explain why this facility request cannot be approved..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0077C8]"
            />
            {error && (
              <p id={errorId} role="alert" className="text-xs text-red-700 font-semibold">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#EE2726] hover:bg-[#D11D1C] text-white text-xs font-bold cursor-pointer"
            >
              Confirm Rejection
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

/* -------------------------------------------------------------------------- */
/* 3. MOVE / RESCHEDULE CONFIRMATION DIALOG (active only when onUpdate exists) */
/* -------------------------------------------------------------------------- */
interface MoveBookingDialogProps {
  proposal: {
    booking: BookingRequest;
    date: string;
    startTime: string;
    endTime: string;
    facilityId: string;
  } | null;
  facilities: Facility[];
  checkConflict?: (
    facilityId: string,
    date: string,
    startTime: string,
    endTime: string,
    excludeBookingId?: string
  ) => { hasConflict: boolean; conflictingBooking?: BookingRequest };
  onClose: () => void;
  onConfirm: (
    bookingId: string,
    updates: { date: string; startTime: string; endTime: string; facilityId?: string }
  ) => Promise<void> | void;
}

export const MoveBookingDialog: React.FC<MoveBookingDialogProps> = ({
  proposal,
  facilities,
  checkConflict,
  onClose,
  onConfirm,
}) => {
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [facilityId, setFacilityId] = useState('');
  const [saving, setSaving] = useState(false);

  const titleId = useId();
  const dateId = useId();
  const startId = useId();
  const endId = useId();
  const facilitySelectId = useId();
  const containerRef = useModalDialogBehavior(Boolean(proposal), onClose);

  useEffect(() => {
    if (proposal) {
      setDate(proposal.date);
      setStartTime(proposal.startTime);
      setEndTime(proposal.endTime);
      setFacilityId(proposal.facilityId);
      setSaving(false);
    }
  }, [proposal]);

  if (!proposal || typeof document === 'undefined') return null;

  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  const validOrder = endMin > startMin;
  const conflict =
    validOrder && checkConflict
      ? checkConflict(facilityId, date, startTime, endTime, proposal.booking.id)
      : { hasConflict: false };

  const slotOptions: string[] = [];
  for (let m = CALENDAR_START_HOUR * 60; m <= CALENDAR_END_HOUR * 60; m += 30) {
    slotOptions.push(minutesToHHmm(m));
  }

  return createPortal(
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2 text-[#0077C8]">
            <Move className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h3 id={titleId} className="text-base font-extrabold text-slate-950">
              Confirm Reschedule
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reschedule confirmation dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 min-w-[36px] min-h-[36px] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
          <div className="font-bold text-slate-950">{proposal.booking.eventName}</div>
          <div className="text-slate-600">
            Current: {formatReadableDate(proposal.booking.date)} ·{' '}
            {formatTimeRange(proposal.booking.startTime, proposal.booking.endTime)}
          </div>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label htmlFor={facilitySelectId} className="block font-bold text-slate-700 mb-1">
              Facility
            </label>
            <select
              id={facilitySelectId}
              value={facilityId}
              onChange={(e) => setFacilityId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            >
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={dateId} className="block font-bold text-slate-700 mb-1">
              New Date
            </label>
            <input
              id={dateId}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={startId} className="block font-bold text-slate-700 mb-1">
                Start Time
              </label>
              <select
                id={startId}
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {slotOptions.slice(0, -1).map((opt) => {
                  const [hh, mm] = opt.split(':').map(Number);
                  return (
                    <option key={opt} value={opt}>
                      {formatHourLabel(hh).replace(' ', `:${String(mm).padStart(2, '0')} `)}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label htmlFor={endId} className="block font-bold text-slate-700 mb-1">
                End Time
              </label>
              <select
                id={endId}
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {slotOptions.slice(1).map((opt) => {
                  const [hh, mm] = opt.split(':').map(Number);
                  return (
                    <option key={opt} value={opt}>
                      {formatHourLabel(hh).replace(' ', `:${String(mm).padStart(2, '0')} `)}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {!validOrder && (
            <div role="alert" className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>End time must be after start time.</span>
            </div>
          )}

          {validOrder && conflict.hasConflict && (
            <div role="alert" className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Conflict with {conflict.conflictingBooking?.status || 'existing'} reservation on this schedule.
              </span>
            </div>
          )}

          {validOrder && !conflict.hasConflict && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>No schedule conflict detected for the target slot.</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!validOrder || conflict.hasConflict || saving}
            onClick={async () => {
              setSaving(true);
              await onConfirm(proposal.booking.id, { date, startTime, endTime, facilityId });
              setSaving(false);
              onClose();
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0077C8] hover:bg-[#005E9E] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
          >
            {saving ? 'Saving...' : 'Confirm Move'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* -------------------------------------------------------------------------- */
/* 4. KEYBOARD SHORTCUTS HELP DIALOG                                          */
/* -------------------------------------------------------------------------- */
interface ShortcutsHelpDialogProps {
  isOpen: boolean;
  canUpdate: boolean;
  onClose: () => void;
}

export const ShortcutsHelpDialog: React.FC<ShortcutsHelpDialogProps> = ({
  isOpen,
  canUpdate,
  onClose,
}) => {
  const titleId = useId();
  const containerRef = useModalDialogBehavior(isOpen, onClose);

  if (!isOpen || typeof document === 'undefined') return null;

  const shortcuts = [
    { key: 'M', desc: 'Switch to Month view' },
    { key: 'W', desc: 'Switch to Week view' },
    { key: 'D', desc: 'Switch to Day view' },
    { key: 'L', desc: 'Switch to List agenda view' },
    { key: 'T', desc: 'Jump to Today' },
    { key: 'N', desc: 'Start a new reservation' },
    { key: 'Arrows', desc: 'Move focus across calendar grid cells' },
    { key: 'Enter / Space', desc: 'Open reservation details or select slot' },
    ...(canUpdate ? [{ key: 'M (on event)', desc: 'Move focused reservation to another slot' }] : []),
    { key: 'Esc', desc: 'Close popover, dialog, or active selection' },
    { key: '?', desc: 'Toggle this shortcuts guide' },
  ];

  return createPortal(
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2 text-[#0077C8]">
            <Keyboard className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h3 id={titleId} className="text-base font-extrabold text-slate-950">
              Calendar Keyboard Shortcuts
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts help"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 min-w-[36px] min-h-[36px] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <dl className="divide-y divide-slate-200 text-xs">
          {shortcuts.map((item) => (
            <div key={item.key} className="flex items-center justify-between py-2 gap-3">
              <dt className="text-slate-700 font-medium">{item.desc}</dt>
              <dd>
                <kbd className="px-2 py-0.5 rounded-md border border-slate-300 bg-slate-100 font-mono text-[11px] font-bold text-slate-900">
                  {item.key}
                </kbd>
              </dd>
            </div>
          ))}
        </dl>

        <div className="flex justify-end pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* -------------------------------------------------------------------------- */
/* 5. PRE-FILLED BOOKING FORM MODAL WRAPPER (for admin/calendar direct open)  */
/* -------------------------------------------------------------------------- */
interface BookingFormModalProps {
  prefilledSlot: PrefilledBookingSlot | null;
  onClose: () => void;
}

export const BookingFormModal: React.FC<BookingFormModalProps> = ({
  prefilledSlot,
  onClose,
}) => {
  const titleId = useId();
  const containerRef = useModalDialogBehavior(Boolean(prefilledSlot), onClose);

  if (!prefilledSlot || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[85] flex items-center justify-center p-3 sm:p-6 bg-slate-950/65 backdrop-blur-xs"
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0077C8]" aria-hidden="true" />
            <h2 id={titleId} className="text-sm font-extrabold text-slate-950">
              Request Campus Facility Reservation
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking request form"
            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 min-w-[36px] min-h-[36px] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 sm:p-6">
          <BookingForm prefilledSlot={prefilledSlot} onBack={onClose} backLabel="Return to Calendar" />
        </div>
      </div>
    </div>,
    document.body
  );
};
