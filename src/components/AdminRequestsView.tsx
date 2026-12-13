import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { BookingRequest } from '../types';
import { 
  ClipboardCheck, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  AlertTriangle, 
  Building, 
  Calendar, 
  Users, 
  ShieldAlert, 
  FileText,
  User,
  ArrowRight,
  Filter,
  Globe,
  KeyRound,
  ShieldCheck,
  Lock,
  CalendarDays,
  List as ListIcon,
} from 'lucide-react';
import { formatDateTime12Hour, formatTimeRange, formatTo12Hour } from '../utils/timeFormat';
import { ReservationCalendar } from './ReservationCalendar';
import { BookingFormModal } from './CalendarDialogs';
import { PrefilledBookingSlot } from './BookingForm';
import { BookingAttachmentsList } from './BookingAttachmentsList';

export const AdminRequestsView: React.FC = () => {
  const { 
    institutionBookings, 
    handledFacilities,
    lockedFacilities,
    authorizedFacilityIds,
    currentRole,
    hasFacilityAuthority,
    allInstitutions,
    currentUser,
    approveBooking, 
    rejectBooking, 
    cancelBooking,
    checkTimeConflict,
    currentInstitution,
    institutionHandlers,
    verifyAndExecuteHandlerApproval,
    unlockFacilityWithAccessCode,
  } = useApp();

  const [displayMode, setDisplayMode] = useState<'list' | 'calendar'>('list');
  const [calendarPrefillSlot, setCalendarPrefillSlot] = useState<PrefilledBookingSlot | null>(null);
  const [rejectingBooking, setRejectingBooking] = useState<BookingRequest | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [selectedPresetReason, setSelectedPresetReason] = useState('');
  const [activeTab, setActiveTab] = useState<'pending' | 'all'>('pending');

  // Handler PIN Verification Modal State
  const [handlerPinBooking, setHandlerPinBooking] = useState<BookingRequest | null>(null);
  const [selectedHandlerId, setSelectedHandlerId] = useState<string>('');
  const [enteredPin, setEnteredPin] = useState<string>('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [isVerifyingPin, setIsVerifyingPin] = useState<boolean>(false);

  // Unlock another school facility modal state
  const [isUnlockModalOpen, setIsUnlockModalOpen] = useState(false);
  const [unlockFacilityId, setUnlockFacilityId] = useState('');
  const [unlockCode, setUnlockCode] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [approvingBookingId, setApprovingBookingId] = useState<string | null>(null);

  const handleDirectApprove = async (bookingId: string) => {
    if (approvingBookingId) return;
    setApprovingBookingId(bookingId);
    try {
      return await approveBooking(bookingId);
    } finally {
      setApprovingBookingId((prev) => (prev === bookingId ? null : prev));
    }
  };

  const pendingRequests = institutionBookings.filter((b) => b.status === 'pending');
  const allRequests = institutionBookings;

  const displayList = activeTab === 'pending' ? pendingRequests : allRequests;

  const presetReasons = [
    'Facility unavailable due to scheduled campus maintenance or physical plant inspection.',
    'Administrative priority: Venue reserved for official university academic council / dean function.',
    'Expected attendee count exceeds safety limits or physical seating capacity of this room.',
    'Incomplete documentation: Missing faculty adviser endorsement or student affairs clearance.',
    'Proposed activity falls outside authorized student curfew or building operating hours.',
  ];

  const handleOpenReject = (booking: BookingRequest) => {
    setRejectingBooking(booking);
    setRejectionReason('');
    setSelectedPresetReason('');
  };

  const handleConfirmReject = () => {
    if (!rejectingBooking) return;
    const finalReason = selectedPresetReason || rejectionReason;
    if (!finalReason.trim()) return;

    rejectBooking(rejectingBooking.id, finalReason);
    setRejectingBooking(null);
  };

  return (
    <div className="space-y-5">
      {/* Compact Clearance Status & Action Strip */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="px-2.5 py-1 rounded-md bg-amber-100 text-amber-900 font-bold uppercase tracking-wider text-[10px]">
            {pendingRequests.length} Needs Review
          </span>
          <span className="font-semibold text-slate-900">{currentInstitution.name}</span>
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span className="text-slate-600">
            Automated schedule conflict detection active across all venues
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {lockedFacilities.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setUnlockFacilityId(lockedFacilities[0]?.id || '');
                setUnlockCode('');
                setUnlockError(null);
                setIsUnlockModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span>Unlock School Facility ({lockedFacilities.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs & View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Clearance requests display mode"
            className="inline-flex p-0.5 rounded-xl bg-slate-100 border border-slate-200 mr-1"
          >
            <button
              type="button"
              aria-pressed={displayMode === 'list'}
              onClick={() => setDisplayMode('list')}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                displayMode === 'list'
                  ? 'bg-white text-slate-950 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <ListIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>List</span>
            </button>
            <button
              type="button"
              aria-pressed={displayMode === 'calendar'}
              onClick={() => setDisplayMode('calendar')}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                displayMode === 'calendar'
                  ? 'bg-[#0077C8] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Calendar</span>
            </button>
          </div>

          {displayMode === 'list' && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('pending')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  activeTab === 'pending'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Pending Requests ({pendingRequests.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  activeTab === 'all'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                All Actioned Requests ({allRequests.length})
              </button>
            </>
          )}
        </div>

        <div className="text-xs text-slate-500">
          {displayMode === 'calendar' ? (
            <span>Calendar showing <strong>{institutionBookings.length}</strong> campus reservation(s)</span>
          ) : (
            <span>Showing <strong className="text-slate-800">{displayList.length}</strong> record(s)</span>
          )}
        </div>
      </div>

      {displayMode === 'calendar' ? (
        <ReservationCalendar
          bookings={institutionBookings}
          facilities={handledFacilities}
          institutions={allInstitutions.length > 0 ? allInstitutions : [currentInstitution]}
          viewerRole="admin"
          currentUser={currentUser}
          institutionId={currentInstitution.id}
          authorizedFacilityIds={currentRole === 'super_admin' ? undefined : authorizedFacilityIds}
          onCreate={(prefill) => setCalendarPrefillSlot(prefill)}
          onCancel={(bookingId) => cancelBooking(bookingId)}
          onApprove={(bookingId) => handleDirectApprove(bookingId)}
          onReject={(bookingId, reason) => rejectBooking(bookingId, reason)}
          checkConflict={checkTimeConflict}
          defaultView="week"
        />
      ) : (
        <>
      {/* Requests Queue */}
      <div className="space-y-4">
        {displayList.map((booking) => {
          // Perform live conflict check for pending requests
          const conflict = checkTimeConflict(
            booking.facilityId,
            booking.date,
            booking.startTime,
            booking.endTime,
            booking.id
          );

          const isPending = booking.status === 'pending';

          return (
            <div
              key={booking.id}
              className={`bg-white rounded-xl border p-5 shadow-xs transition-all space-y-4 ${
                isPending
                  ? conflict.hasConflict
                    ? 'border-red-300 bg-red-50/20'
                    : 'border-amber-300/80 bg-white'
                  : 'border-slate-200'
              }`}
            >
              {/* Request Metadata Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs font-mono font-bold text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
                    {booking.referenceNumber}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    Submitted: {formatDateTime12Hour(booking.createdAt)}
                  </span>
                  {booking.isExternalRequest && (
                    <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[11px] font-semibold flex items-center gap-1 border border-indigo-200">
                      <Globe className="w-3 h-3 text-indigo-600" />
                      External: {booking.requesterInstitutionName || booking.requesterInstitutionId}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {booking.status === 'pending' && (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold flex items-center gap-1 border border-amber-200">
                      <Clock className="w-3.5 h-3.5 text-amber-600" /> Pending Administrator Action
                    </span>
                  )}
                  {booking.status === 'approved' && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold flex items-center gap-1 border border-emerald-200">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Approved ({booking.permitReference})
                    </span>
                  )}
                  {booking.status === 'rejected' && (
                    <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-xs font-semibold flex items-center gap-1 border border-red-200">
                      <XCircle className="w-3.5 h-3.5 text-red-600" /> Rejected
                    </span>
                  )}
                </div>
              </div>

              {/* Event & Requester Details */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 space-y-2">
                  <h3 className="text-base font-bold text-slate-900">
                    {booking.eventName}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span className="flex items-center gap-1 font-semibold text-slate-900">
                      <Building className="w-3.5 h-3.5 text-blue-600" />
                      {booking.facilityName}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                      Purpose: {booking.purpose}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1 pt-1">
                    <div className="flex items-center gap-2">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        Requester: <strong>{booking.requesterName}</strong> ({booking.requesterRole}) · {booking.requesterEmail}
                      </span>
                    </div>
                    {booking.organization && (
                      <div className="text-[11px] text-slate-500 pl-5">
                        Organization: {booking.organization}
                      </div>
                    )}
                    {booking.notes && (
                      <div className="text-[11px] text-slate-500 pl-5 italic">
                        Special Notes: "{booking.notes}"
                      </div>
                    )}
                    {booking.attachments && booking.attachments.length > 0 && (
                      <div className="pl-5 pt-1">
                        <BookingAttachmentsList
                          attachments={booking.attachments}
                          canView={
                            currentRole === 'super_admin' ||
                            hasFacilityAuthority(booking.facilityId) ||
                            Boolean(
                              currentUser?.email &&
                                booking.requesterEmail?.toLowerCase() ===
                                  currentUser.email.toLowerCase()
                            )
                          }
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Schedule & Capacity Details */}
                <div className="space-y-2 text-xs bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                  <div className="flex items-center gap-2 font-medium text-slate-800">
                    <Calendar className="w-3.5 h-3.5 text-blue-600" />
                    <span>Date: <strong>{booking.date}</strong></span>
                  </div>
                  <div className="flex items-center gap-2 font-medium text-slate-800">
                    <Clock className="w-3.5 h-3.5 text-blue-600" />
                    <span>Time: <strong>{formatTimeRange(booking.startTime, booking.endTime)}</strong></span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-700">
                    <Users className="w-3.5 h-3.5 text-slate-500" />
                    <span>Expected: <strong>{booking.attendees} attendees</strong></span>
                  </div>
                </div>
              </div>

              {/* Conflict Verification Warning */}
              {isPending && (
                <div>
                  {conflict.hasConflict && conflict.conflictingBooking ? (
                    <div className="p-3 rounded-lg bg-red-100 border border-red-300 text-xs text-red-950 flex items-start gap-2.5">
                      <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block font-bold text-red-900">
                          CONFLICTING APPROVED RESERVATION DETECTED
                        </strong>
                        <span className="text-red-800">
                          This facility is already reserved by "{conflict.conflictingBooking.eventName}" ({formatTo12Hour(conflict.conflictingBooking.startTime)} – {formatTo12Hour(conflict.conflictingBooking.endTime)}). You CANNOT approve this request without modifying schedules or rejecting.
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        <strong>Clear for Approval:</strong> No conflicting approved bookings exist for this facility on {booking.date} during {formatTimeRange(booking.startTime, booking.endTime)}.
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Decision Actions for Pending Requests */}
              {isPending && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                  <span className="text-[11px] text-slate-500">
                    Actions will immediately update the applicant’s booking status and issue permits or feedback.
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleOpenReject(booking)}
                      className="px-3.5 py-1.5 rounded-lg border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      <XCircle className="w-4 h-4 text-red-600" />
                      <span>Reject</span>
                    </button>

                    <button
                      onClick={() => {
                        setHandlerPinBooking(booking);
                        const assignedHandler = institutionHandlers.find((h) =>
                          h.assignedFacilityIds.includes(booking.facilityId)
                        ) || institutionHandlers[0];
                        setSelectedHandlerId(assignedHandler ? assignedHandler.id : '');
                        setEnteredPin('');
                        setPinError(null);
                      }}
                      disabled={conflict.hasConflict}
                      className={`px-3.5 py-1.5 rounded-lg border border-purple-300 text-purple-800 bg-purple-50 hover:bg-purple-100 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs ${
                        conflict.hasConflict ? 'opacity-50 cursor-not-allowed' : ''
                      }`}
                      title="Authenticate approval using designated facility custodian PIN"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-purple-600" />
                      <span>Handler PIN Sign-Off</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDirectApprove(booking.id)}
                      disabled={conflict.hasConflict || approvingBookingId === booking.id}
                      className={`px-4 py-1.5 rounded-lg text-xs font-bold text-white shadow-xs transition-colors flex items-center gap-1.5 ${
                        conflict.hasConflict || approvingBookingId === booking.id
                          ? 'bg-slate-600 cursor-not-allowed'
                          : 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer'
                      }`}
                      title={
                        conflict.hasConflict
                          ? 'Cannot approve due to conflicting reservation'
                          : approvingBookingId === booking.id
                          ? 'Locking time slot and approving...'
                          : 'Approve reservation'
                      }
                    >
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>{approvingBookingId === booking.id ? 'Locking Slot...' : 'Direct Approve'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Recorded Rejection Reason display if already rejected */}
              {booking.status === 'rejected' && booking.rejectionReason && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                  <span className="font-semibold text-red-700 block mb-0.5">Rejection Reason Provided:</span>
                  <span className="italic">"{booking.rejectionReason}"</span>
                </div>
              )}
            </div>
          );
        })}

        {/* Empty state */}
        {displayList.length === 0 && (
          <div className="bg-white rounded-xl border border-dashed border-slate-300 p-12 text-center space-y-3">
            <ClipboardCheck className="w-10 h-10 text-slate-400 mx-auto" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-800">No Pending Requests</h3>
            <p className="text-xs text-slate-600 max-w-sm mx-auto">
              All submitted facility requests for {currentInstitution.shortName} have been reviewed.
            </p>
            {activeTab === 'pending' && allRequests.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
              >
                View All Actioned Requests
              </button>
            )}
          </div>
        )}
      </div>
        </>
      )}

      <BookingFormModal
        prefilledSlot={calendarPrefillSlot}
        onClose={() => setCalendarPrefillSlot(null)}
      />

      {/* Rejection Reason Modal */}
      {rejectingBooking && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRejectingBooking(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-req-modal-title"
            className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4 border border-slate-200"
          >
            <div className="flex items-center gap-2 text-red-700 border-b border-slate-100 pb-3">
              <XCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h3 id="reject-req-modal-title" className="text-base font-bold text-slate-900">
                Reject Reservation Request
              </h3>
            </div>

            <p className="text-xs text-slate-600">
              Provide an administrative explanation for rejecting request <strong>{rejectingBooking.referenceNumber}</strong> ("{rejectingBooking.eventName}"). This reason will be displayed directly to the applicant.
            </p>

            {/* Quick Presets */}
            <div role="group" aria-labelledby="reject-preset-label">
              <span id="reject-preset-label" className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Select Common Reason Preset:
              </span>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {presetReasons.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setSelectedPresetReason(preset);
                      setRejectionReason(preset);
                    }}
                    className={`w-full text-left p-2 rounded text-xs transition-colors cursor-pointer border ${
                      selectedPresetReason === preset
                        ? 'bg-red-50 border-red-300 text-red-900 font-medium'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Reason */}
            <div>
              <label htmlFor="admin-reject-custom-reason" className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                Or Write Custom Justification <span className="text-red-700" aria-hidden="true">*</span>:
              </label>
              <textarea
                id="admin-reject-custom-reason"
                rows={3}
                placeholder="Enter specific administrative reasons for denying this booking..."
                value={rejectionReason}
                onChange={(e) => {
                  setRejectionReason(e.target.value);
                  setSelectedPresetReason('');
                }}
                className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
              />
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRejectingBooking(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                disabled={!rejectionReason.trim()}
                className={`px-4 py-2 rounded-lg text-xs font-bold text-white transition-colors ${
                  !rejectionReason.trim()
                    ? 'bg-slate-600 cursor-not-allowed'
                    : 'bg-red-600 hover:bg-red-700 cursor-pointer'
                }`}
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Handler PIN Verification Modal */}
      {handlerPinBooking && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHandlerPinBooking(null);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="handler-pin-modal-title"
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5 animate-in fade-in zoom-in-95 duration-200"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center">
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="handler-pin-modal-title" className="text-sm font-black text-slate-900">Personnel PIN Verification</h3>
                  <p className="text-[11px] text-slate-600">Atomic attribution for permit issuance</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHandlerPinBooking(null)}
                aria-label="Close PIN verification modal"
                className="text-slate-600 hover:text-slate-900 text-lg font-bold px-2 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-1">
              <div className="font-bold text-slate-800">{handlerPinBooking.eventName}</div>
              <div className="text-slate-600 flex items-center justify-between">
                <span>{handlerPinBooking.facilityName}</span>
                <span className="font-semibold">{handlerPinBooking.date}</span>
              </div>
              <div className="text-[11px] text-purple-700 font-medium">
                {formatTo12Hour(handlerPinBooking.startTime)} – {formatTo12Hour(handlerPinBooking.endTime)} ({handlerPinBooking.requesterName})
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPinError(null);
                setIsVerifyingPin(true);

                const res = await verifyAndExecuteHandlerApproval({
                  handlerId: selectedHandlerId,
                  facilityId: handlerPinBooking.facilityId,
                  bookingId: handlerPinBooking.id,
                  accessCode: enteredPin,
                  decision: 'approve',
                });

                setIsVerifyingPin(false);
                if (res.success) {
                  setHandlerPinBooking(null);
                } else {
                  setPinError(res.error || 'Invalid credentials.');
                }
              }}
              className="space-y-4"
            >
              <div>
                <label htmlFor="admin-req-handler-select" className="block text-xs font-bold text-slate-700 mb-1">
                  Designated Facility Handler *
                </label>
                <select
                  id="admin-req-handler-select"
                  value={selectedHandlerId}
                  onChange={(e) => setSelectedHandlerId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-600 font-medium"
                >
                  {institutionHandlers.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.isPrimary ? 'Primary' : 'Backup'} · {h.department})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="admin-req-handler-pin" className="block text-xs font-bold text-slate-700 mb-1">
                  Handler Security PIN Code *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="admin-req-handler-pin"
                    type="password"
                    required
                    placeholder="Enter 6-digit access code"
                    value={enteredPin}
                    onChange={(e) => setEnteredPin(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-600 font-mono tracking-widest text-center"
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-600 mt-1">
                  <span>Authorized custodian verification</span>
                  <span className="text-slate-600 font-medium">SHA-256 verified against assignment PIN</span>
                </div>
              </div>

              {pinError && (
                <div role="alert" className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
                  <span>{pinError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setHandlerPinBooking(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isVerifyingPin}
                  className="px-4 py-2 text-xs font-bold text-white bg-purple-700 hover:bg-purple-800 rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>{isVerifyingPin ? 'Verifying PIN...' : 'Authenticate & Issue Permit'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Unlock Another School Facility Modal */}
      {isUnlockModalOpen && lockedFacilities.length > 0 && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsUnlockModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="req-unlock-fac-title"
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h3 id="req-unlock-fac-title" className="text-sm font-black text-slate-900">
                  Unlock Another {currentInstitution.shortName} Facility
                </h3>
                <p className="text-xs text-slate-500">
                  Enter its access code to handle requests for that venue
                </p>
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setUnlockError(null);
                setIsUnlocking(true);
                const res = await unlockFacilityWithAccessCode(unlockFacilityId, unlockCode);
                setIsUnlocking(false);
                if (res.success) {
                  setIsUnlockModalOpen(false);
                  setUnlockCode('');
                } else {
                  setUnlockError(res.error || 'Invalid access code.');
                }
              }}
              className="space-y-3"
            >
              <div>
                <label htmlFor="req-unlock-fac-select" className="block text-xs font-bold text-slate-700 mb-1">
                  Locked Facility in {currentInstitution.shortName}
                </label>
                <select
                  id="req-unlock-fac-select"
                  value={unlockFacilityId}
                  onChange={(e) => setUnlockFacilityId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
                >
                  {lockedFacilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.building})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="req-unlock-fac-code" className="block text-xs font-bold text-slate-700 mb-1">
                  Facility Access Code
                </label>
                <input
                  id="req-unlock-fac-code"
                  type="password"
                  required
                  placeholder="Enter access code..."
                  value={unlockCode}
                  onChange={(e) => setUnlockCode(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
                />
              </div>

              {unlockError && (
                <p role="alert" className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
                  {unlockError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsUnlockModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUnlocking || !unlockCode.trim()}
                  className="px-4 py-2 bg-[#0077C8] hover:bg-[#0060a3] disabled:opacity-50 text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  {isUnlocking ? 'Verifying...' : 'Unlock Facility'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>

  );
};
