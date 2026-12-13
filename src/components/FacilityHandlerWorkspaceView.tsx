import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { Facility, FacilityAssignment, FacilityAccessPermission, BookingRequest } from '../types';
import { formatTo12Hour, formatDateTime12Hour } from '../utils/timeFormat';
import {
  ShieldCheck,
  Building2,
  KeyRound,
  Lock,
  Unlock,
  Clock,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Users,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import { BookingAttachmentsList } from './BookingAttachmentsList';

interface WorkspaceVenueItem {
  facility: Facility;
  assignment?: FacilityAssignment;
  permission?: FacilityAccessPermission;
  accessSource: 'assignment' | 'access_code_unlock' | 'handler_permission';
  roleLabel: string;
}

export const FacilityHandlerWorkspaceView: React.FC = () => {
  const {
    currentUser,
    currentRole,
    hasFacilityAuthority,
    currentInstitution,
    institutionFacilities,
    lockedFacilities,
    institutionBookings,
    facilityHandlers,
    facilityAssignments,
    facilityPermissions,
    facilityApprovalLogs,
    verifiedFacilitySessions,
    verifyFacilityAccessCode,
    clearVerifiedFacilitySession,
    approveBookingAsHandler,
    rejectBookingAsHandler,
    approveBooking,
    rejectBooking,
    unlockFacilityWithAccessCode,
    setFacilityAccessCode,
    grantFacilityPermission,
    revokeFacilityPermission,
    checkTimeConflict,
    addToast,
    setActiveView,
  } = useApp();

  const userEmail = (currentUser?.email || '').trim().toLowerCase();

  // Find currently authenticated handler (strictly matched to verified user email; no fallback impersonation)
  const currentHandler = facilityHandlers.find(
    (h) => h.institutionId === currentInstitution.id && h.email.toLowerCase() === userEmail
  );

  // Active facility tab in workspace
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>('');

  // Access Code Modal state (for assigned facilities)
  const [isCodeModalOpen, setIsCodeModalOpen] = useState(false);
  const [targetFacilityForCode, setTargetFacilityForCode] = useState<Facility | null>(null);
  const [targetAssignmentForCode, setTargetAssignmentForCode] = useState<FacilityAssignment | null>(null);
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState<number | null>(null);
  const [attemptsRemaining, setAttemptsRemaining] = useState<number | null>(null);

  // Unlock Other School Facility Modal state
  const [isUnlockOtherOpen, setIsUnlockOtherOpen] = useState(false);
  const [unlockTargetFacilityId, setUnlockTargetFacilityId] = useState('');
  const [unlockOtherCode, setUnlockOtherCode] = useState('');
  const [showUnlockOtherCode, setShowUnlockOtherCode] = useState(false);
  const [isUnlockingOther, setIsUnlockingOther] = useState(false);

  // Share Access / Set Facility Code Modal state
  const [isShareAccessOpen, setIsShareAccessOpen] = useState(false);
  const [shareCodeInput, setShareCodeInput] = useState('');
  const [showShareCode, setShowShareCode] = useState(false);
  const [isSavingShareCode, setIsSavingShareCode] = useState(false);
  const [permitNameInput, setPermitNameInput] = useState('');
  const [permitEmailInput, setPermitEmailInput] = useState('');
  const [permitNotesInput, setPermitNotesInput] = useState('');
  const [isGrantingPermit, setIsGrantingPermit] = useState(false);

  // Rejection modal state
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectingBooking, setRejectingBooking] = useState<BookingRequest | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');
  const [isSubmittingRejection, setIsSubmittingRejection] = useState(false);

  // Approval notes modal state
  const [isApproveModalOpen, setIsApproveModalOpen] = useState(false);
  const [approvingBooking, setApprovingBooking] = useState<BookingRequest | null>(null);
  const [approvalNotesInput, setApprovalNotesInput] = useState('');
  const [isSubmittingApproval, setIsSubmittingApproval] = useState(false);

  // Status Filter in Queue
  const [queueStatusFilter, setQueueStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');

  // Unified authorized venues for current user in currentInstitution (assigned + code-unlocked + handler-permitted)
  const workspaceVenues: WorkspaceVenueItem[] = useMemo(() => {
    const map = new Map<string, WorkspaceVenueItem>();

    for (const asgn of facilityAssignments) {
      if (asgn.institutionId !== currentInstitution.id || asgn.assignmentStatus !== 'active') continue;
      const matchesActor =
        (currentHandler && asgn.handlerUserId === currentHandler.id) ||
        (userEmail && asgn.handlerEmail.trim().toLowerCase() === userEmail);
      if (!matchesActor) continue;
      const fac = institutionFacilities.find((f) => f.id === asgn.facilityId);
      if (!fac) continue;
      map.set(fac.id, {
        facility: fac,
        assignment: asgn,
        accessSource: 'assignment',
        roleLabel: `${asgn.assignmentRole === 'primary' ? 'Primary' : 'Backup'} Reviewer`,
      });
    }

    for (const perm of facilityPermissions) {
      if (perm.institutionId !== currentInstitution.id || perm.status !== 'active') continue;
      if (!userEmail || perm.granteeEmail.trim().toLowerCase() !== userEmail) continue;
      if (map.has(perm.facilityId)) continue;
      const fac = institutionFacilities.find((f) => f.id === perm.facilityId);
      if (!fac) continue;
      map.set(fac.id, {
        facility: fac,
        permission: perm,
        accessSource: perm.grantType === 'access_code_unlock' ? 'access_code_unlock' : 'handler_permission',
        roleLabel: perm.grantType === 'access_code_unlock' ? 'Code Unlocked' : 'Permitted Handler',
      });
    }

    return Array.from(map.values());
  }, [
    facilityAssignments,
    facilityPermissions,
    currentInstitution.id,
    currentHandler,
    userEmail,
    institutionFacilities,
  ]);

  // Initial selection of facility
  useEffect(() => {
    if (workspaceVenues.length > 0 && (!selectedFacilityId || !workspaceVenues.some((v) => v.facility.id === selectedFacilityId))) {
      setSelectedFacilityId(workspaceVenues[0].facility.id);
    }
  }, [workspaceVenues, selectedFacilityId]);

  // Lockout countdown timer
  useEffect(() => {
    if (lockoutSeconds && lockoutSeconds > 0) {
      const timer = setInterval(() => {
        setLockoutSeconds((prev) => {
          if (!prev || prev <= 1) {
            clearInterval(timer);
            return null;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [lockoutSeconds]);

  // Active facility object & authorization record
  const activeItem = workspaceVenues.find((item) => item.facility.id === selectedFacilityId);
  const activeFacility = activeItem?.facility;
  const activeAssignment = activeItem?.assignment;

  // Active verified session check (assignments require active code session; active permissions are directly authorized)
  const activeSession = activeFacility ? verifiedFacilitySessions[activeFacility.id] : null;
  const hasActiveVerifiedSession = !!(
    activeSession &&
    activeSession.expiresAt > Date.now() &&
    ((currentHandler && activeSession.handlerId === currentHandler.id) ||
      (userEmail && activeSession.handlerEmail?.toLowerCase() === userEmail))
  );
  const isWorkspaceUnlocked = Boolean(
    activeItem && (hasActiveVerifiedSession || activeItem.accessSource !== 'assignment')
  );

  // Remaining minutes in verified session
  const remainingMinutes = activeSession
    ? Math.max(0, Math.ceil((activeSession.expiresAt - Date.now()) / (1000 * 60)))
    : 0;

  // Bookings specifically for the currently active facility (STRICT ISOLATION)
  const facilityBookings = activeFacility
    ? institutionBookings.filter((b) => {
        if (b.facilityId !== activeFacility.id) return false;
        if (queueStatusFilter !== 'all' && b.status !== queueStatusFilter) return false;
        return true;
      })
    : [];

  // Audit logs & delegated permissions specifically for this facility
  const facilityLogs = activeFacility
    ? facilityApprovalLogs.filter((l) => l.facilityId === activeFacility.id)
    : [];
  const activeFacilityPermissions = activeFacility
    ? facilityPermissions.filter((p) => p.facilityId === activeFacility.id && p.status === 'active')
    : [];

  // Handle open access code prompt
  const openCodeChallenge = (fac: Facility, asgn: FacilityAssignment) => {
    setTargetFacilityForCode(fac);
    setTargetAssignmentForCode(asgn);
    setAccessCodeInput('');
    setVerificationError(null);
    setLockoutSeconds(null);
    setAttemptsRemaining(null);
    setIsCodeModalOpen(true);
  };

  // Submit code verification
  const handleVerifyCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentHandler || !targetFacilityForCode || !targetAssignmentForCode || !accessCodeInput.trim()) {
      setVerificationError('Please enter the facility-specific access code.');
      return;
    }

    setIsVerifying(true);
    setVerificationError(null);

    const res = await verifyFacilityAccessCode({
      assignmentId: targetAssignmentForCode.id,
      facilityId: targetFacilityForCode.id,
      handlerId: currentHandler.id,
      accessCode: accessCodeInput.trim(),
      facilityName: targetFacilityForCode.name,
      handlerName: currentHandler.fullName,
      handlerRole: targetAssignmentForCode.assignmentRole,
    });

    setIsVerifying(false);

    if (res.success) {
      setIsCodeModalOpen(false);
      setSelectedFacilityId(targetFacilityForCode.id);
    } else {
      setVerificationError(res.error || 'Access code verification failed.');
      if (res.isLocked && res.remainingSeconds) {
        setLockoutSeconds(res.remainingSeconds);
      }
      if (res.attemptsRemaining !== undefined) {
        setAttemptsRemaining(res.attemptsRemaining);
      }
    }
  };

  // Handle Booking Approval
  const handleConfirmApproval = async () => {
    if (!approvingBooking || !activeFacility) return;
    setIsSubmittingApproval(true);

    const res = hasActiveVerifiedSession
      ? await approveBookingAsHandler({
          bookingId: approvingBooking.id,
          facilityId: activeFacility.id,
          notes: approvalNotesInput.trim() || undefined,
        })
      : await approveBooking(approvingBooking.id);

    setIsSubmittingApproval(false);
    if (res.success) {
      setIsApproveModalOpen(false);
      setApprovingBooking(null);
      setApprovalNotesInput('');
    }
  };

  // Handle Booking Rejection
  const handleConfirmRejection = async () => {
    if (!rejectingBooking || !activeFacility) return;
    if (!rejectionReasonInput.trim()) {
      addToast('error', 'Reason Required', 'Please provide a clear justification for rejecting the booking.');
      return;
    }

    setIsSubmittingRejection(true);

    const res = hasActiveVerifiedSession
      ? await rejectBookingAsHandler({
          bookingId: rejectingBooking.id,
          facilityId: activeFacility.id,
          reason: rejectionReasonInput.trim(),
        })
      : rejectBooking(rejectingBooking.id, rejectionReasonInput.trim());

    setIsSubmittingRejection(false);
    if (res.success) {
      setIsRejectModalOpen(false);
      setRejectingBooking(null);
      setRejectionReasonInput('');
    }
  };

  const openUnlockOtherModal = () => {
    if (lockedFacilities.length === 0) return;
    setUnlockTargetFacilityId(lockedFacilities[0].id);
    setUnlockOtherCode('');
    setIsUnlockOtherOpen(true);
  };

  const handleUnlockOtherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockTargetFacilityId || !unlockOtherCode.trim()) return;
    setIsUnlockingOther(true);
    const res = await unlockFacilityWithAccessCode(unlockTargetFacilityId, unlockOtherCode.trim());
    setIsUnlockingOther(false);
    if (res.success) {
      setIsUnlockOtherOpen(false);
      setUnlockOtherCode('');
      setSelectedFacilityId(unlockTargetFacilityId);
    }
  };

  const handleSaveShareCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFacility || shareCodeInput.trim().length < 4) {
      addToast('error', 'Invalid Code', 'Facility access code must be at least 4 characters.');
      return;
    }
    setIsSavingShareCode(true);
    const res = await setFacilityAccessCode(activeFacility.id, shareCodeInput.trim());
    setIsSavingShareCode(false);
    if (res.success) {
      setShareCodeInput('');
    } else if (res.error) {
      addToast('error', 'Failed', res.error);
    }
  };

  const handleGrantPermitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFacility || !permitEmailInput.trim()) return;
    setIsGrantingPermit(true);
    const res = await grantFacilityPermission({
      facilityId: activeFacility.id,
      granteeEmail: permitEmailInput.trim(),
      granteeName: permitNameInput.trim() || permitEmailInput.trim().split('@')[0],
      notes: permitNotesInput.trim() || undefined,
    });
    setIsGrantingPermit(false);
    if (res.success) {
      setPermitNameInput('');
      setPermitEmailInput('');
      setPermitNotesInput('');
    } else if (res.error) {
      addToast('error', 'Permission Denied', res.error);
    }
  };

  if (!currentHandler && workspaceVenues.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-8 sm:p-12 text-center space-y-4 shadow-xs max-w-2xl mx-auto">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-black text-slate-900">No Facility Handler Assignment Linked</h2>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          The signed-in account ({currentUser?.email || 'unauthenticated'}) has no assigned or delegated {currentInstitution.shortName} facilities yet. Unlock a school facility using its access code, or ask an active handler of that facility to grant you permission.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          {lockedFacilities.length > 0 && (
            <button
              type="button"
              onClick={openUnlockOtherModal}
              className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer inline-flex items-center gap-2"
            >
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span>Unlock a {currentInstitution.shortName} Facility with Code</span>
            </button>
          )}
          {(currentRole === 'university_admin' || currentRole === 'admin') && (
            <button
              type="button"
              onClick={() => setActiveView('admin-handlers')}
              className="px-5 py-2.5 bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer inline-flex items-center gap-2"
            >
              <span>Open Facility Personnel Management</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner: Handler Authentication Status */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-xs font-bold uppercase tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Facility Handler Authenticated Workspace</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white">
              Welcome, {currentHandler?.fullName || currentUser?.name || 'Authorized Handler'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              {currentHandler?.titleOrDesignation || `${currentInstitution.shortName} Authorized Personnel`} · Authorized for {workspaceVenues.length} {currentInstitution.shortName} Venue{workspaceVenues.length !== 1 ? 's' : ''}.
            </p>
          </div>
          {lockedFacilities.length > 0 && (
            <button
              type="button"
              onClick={openUnlockOtherModal}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-colors cursor-pointer inline-flex items-center gap-2 shrink-0"
            >
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span>Unlock Another {currentInstitution.shortName} Facility</span>
            </button>
          )}
        </div>

        {/* Access Restrictions Reminder */}
        <div className="mt-5 pt-4 border-t border-white/10 text-xs text-purple-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Zero Cross-Facility Leaks:</strong> You only hold permit review authority for your assigned, code-unlocked, or handler-permitted {currentInstitution.shortName} venues.
            </span>
          </div>
          {(currentRole === 'university_admin' || currentRole === 'admin') && (
            <button
              type="button"
              onClick={() => setActiveView('admin-handlers')}
              className="text-xs font-bold text-amber-300 hover:underline cursor-pointer flex items-center gap-1 shrink-0"
            >
              <span>University Admin Personnel Settings</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Authorized Venues Selector & Security Badges */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {workspaceVenues.map(({ facility, assignment, accessSource, roleLabel }) => {
          const isSelected = selectedFacilityId === facility.id;
          const session = verifiedFacilitySessions[facility.id];
          const isSessionActive = !!(
            session &&
            session.expiresAt > Date.now() &&
            ((currentHandler && session.handlerId === currentHandler.id) ||
              (userEmail && session.handlerEmail?.toLowerCase() === userEmail))
          );
          const isUnlocked = isSessionActive || accessSource !== 'assignment';
          const pendingCount = institutionBookings.filter(
            (b) => b.facilityId === facility.id && b.status === 'pending'
          ).length;

          return (
            <div
              key={facility.id}
              className={`rounded-2xl p-5 border transition-all relative ${
                isSelected
                  ? 'bg-white border-purple-500 shadow-md ring-2 ring-purple-500/20'
                  : 'bg-white border-slate-200 hover:border-slate-300 shadow-xs'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedFacilityId(facility.id)}
                className="w-full text-left flex items-start justify-between gap-2 cursor-pointer"
                aria-pressed={isSelected}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-slate-900">{facility.name}</h3>
                  </div>
                  <p className="text-xs text-slate-600">{facility.building}</p>
                </div>

                <span
                  className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                    assignment?.assignmentRole === 'primary'
                      ? 'bg-purple-100 text-purple-800 border border-purple-200'
                      : accessSource === 'assignment'
                      ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  }`}
                >
                  {roleLabel}
                </span>
              </button>

              {/* Status and Pending Counters */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  {isUnlocked ? (
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                      <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {isSessionActive
                          ? `Unlocked (${Math.max(1, Math.ceil((session.expiresAt - Date.now()) / (1000 * 60)))}m)`
                          : 'Authorized'}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-bold text-amber-800">
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Locked (Code Required)</span>
                    </span>
                  )}
                </div>

                <span
                  className={`font-black px-2 py-0.5 rounded-full text-[11px] ${
                    pendingCount > 0 ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {pendingCount} Pending
                </span>
              </div>

              {/* Action Prompt */}
              <div className="mt-3">
                {!isUnlocked && assignment ? (
                  <button
                    type="button"
                    onClick={() => openCodeChallenge(facility, assignment)}
                    className="w-full py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Enter Access Code</span>
                  </button>
                ) : isSessionActive ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => clearVerifiedFacilitySession(facility.id)}
                      className="w-full py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                    >
                      Lock Workspace
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedFacilityId(facility.id)}
                    className="w-full py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                  >
                    Open Venue Queue
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Workspace Area for Selected Facility */}
      {activeFacility && activeItem && (
        <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
          {/* Workspace Header */}
          <div className="p-6 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/70">
            <div className="space-y-1">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-slate-900 flex items-center gap-2 flex-wrap">
                    <span>{activeFacility.name} — Review Queue</span>
                    {isWorkspaceUnlocked ? (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>
                          {hasActiveVerifiedSession ? `Authenticated (${remainingMinutes}m)` : activeItem.roleLabel}
                        </span>
                      </span>
                    ) : (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        <span>Code Required</span>
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Role: <strong>{activeItem.roleLabel}</strong> · Max Capacity: {activeFacility.capacity} · {activeFacility.building}
                  </p>
                </div>
              </div>
            </div>

            {/* Filter buttons, Share/Permit button, & Lock button */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-slate-200/80 p-1 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setQueueStatusFilter('pending')}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    queueStatusFilter === 'pending' ? 'bg-white text-purple-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Pending
                </button>
                <button
                  type="button"
                  onClick={() => setQueueStatusFilter('approved')}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    queueStatusFilter === 'approved' ? 'bg-white text-emerald-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Approved
                </button>
                <button
                  type="button"
                  onClick={() => setQueueStatusFilter('rejected')}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    queueStatusFilter === 'rejected' ? 'bg-white text-rose-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Rejected
                </button>
                <button
                  type="button"
                  onClick={() => setQueueStatusFilter('all')}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    queueStatusFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  All
                </button>
              </div>

              {isWorkspaceUnlocked && (
                <button
                  type="button"
                  onClick={() => {
                    setShareCodeInput('');
                    setPermitNameInput('');
                    setPermitEmailInput('');
                    setPermitNotesInput('');
                    setIsShareAccessOpen(true);
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Share Access / Code</span>
                </button>
              )}

              {hasActiveVerifiedSession && (
                <button
                  type="button"
                  onClick={() => clearVerifiedFacilitySession(activeFacility.id)}
                  className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Lock
                </button>
              )}
            </div>
          </div>

          {/* Locked Overlay or Queue Content */}
          {!isWorkspaceUnlocked && activeAssignment ? (
            <div className="p-12 text-center max-w-md mx-auto space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto shadow-inner">
                <KeyRound className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black text-slate-900">Facility Security Code Challenge</h3>
                <p className="text-xs text-slate-500">
                  To view and process booking requests for <strong>{activeFacility.name}</strong>, enter your designated access code.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openCodeChallenge(activeFacility, activeAssignment)}
                className="px-6 py-2.5 bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer inline-flex items-center gap-2"
              >
                <Unlock className="w-4 h-4" />
                <span>Verify Access Code & Open Queue</span>
              </button>
            </div>
          ) : (
            <div className="p-6 space-y-6">
              {/* Queue List */}
              {facilityBookings.length === 0 ? (
                <div className="text-center py-12 text-slate-400 space-y-2">
                  <CheckCircle2 className="w-10 h-10 mx-auto text-slate-300" />
                  <p className="text-sm font-bold text-slate-700">No {queueStatusFilter} requests for this facility</p>
                  <p className="text-xs text-slate-400">All student and faculty requests for this venue are up to date.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {facilityBookings.map((req) => {
                    // Check conflicts with approved bookings
                    const conflict = req.status === 'pending'
                      ? checkTimeConflict(req.facilityId, req.date, req.startTime, req.endTime, req.id)
                      : { hasConflict: false };

                    return (
                      <div
                        key={req.id}
                        className={`rounded-2xl border p-5 shadow-xs transition-all ${
                          req.status === 'pending'
                            ? 'bg-white border-slate-200 hover:border-purple-300'
                            : req.status === 'approved'
                            ? 'bg-emerald-50/40 border-emerald-200'
                            : 'bg-rose-50/40 border-rose-200'
                        }`}
                      >
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                          {/* Left: Request details */}
                          <div className="space-y-2 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-black text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                                {req.referenceNumber}
                              </span>
                              <span
                                className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                  req.status === 'pending'
                                    ? 'bg-amber-100 text-amber-900 border border-amber-200'
                                    : req.status === 'approved'
                                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                                    : 'bg-rose-100 text-rose-900 border border-rose-200'
                                }`}
                              >
                                {req.status}
                              </span>
                              {req.permitReference && (
                                <span className="font-mono text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold">
                                  Permit: {req.permitReference}
                                </span>
                              )}
                            </div>

                            <h4 className="text-sm font-black text-slate-900">{req.eventName}</h4>
                            <p className="text-xs text-slate-600">{req.purpose}</p>

                            {/* Schedule & Requester */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs pt-1">
                              <div className="flex items-center gap-1.5 text-slate-600">
                                <Clock className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                                <span>
                                  {req.date} · <strong>{formatTo12Hour(req.startTime)} – {formatTo12Hour(req.endTime)}</strong>
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 text-slate-600">
                                <Users className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                <span>{req.attendees} attendees</span>
                              </div>
                              <div className="text-slate-600 truncate">
                                Requester: <strong>{req.requesterName}</strong> ({req.requesterRole})
                                {req.organization && <span className="block text-[11px] text-slate-400 truncate">{req.organization}</span>}
                              </div>
                            </div>

                            {req.notes && (
                              <p className="text-xs bg-slate-50 p-2 rounded-lg text-slate-600 border border-slate-100">
                                <em>Notes:</em> {req.notes}
                              </p>
                            )}

                            {req.attachments && req.attachments.length > 0 && (
                              <BookingAttachmentsList
                                attachments={req.attachments}
                                canView={
                                  isWorkspaceUnlocked ||
                                  currentRole === 'super_admin' ||
                                  hasFacilityAuthority(req.facilityId) ||
                                  Boolean(
                                    currentUser?.email &&
                                      req.requesterEmail?.toLowerCase() ===
                                        currentUser.email.toLowerCase()
                                  )
                                }
                              />
                            )}

                            {/* Conflict Warning */}
                            {conflict.hasConflict && conflict.conflictingBooking && (
                              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
                                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                                <div>
                                  <strong className="block">Schedule Conflict Detected</strong>
                                  <span>
                                    Overlaps with approved event "{conflict.conflictingBooking.eventName}" ({formatTo12Hour(conflict.conflictingBooking.startTime)} – {formatTo12Hour(conflict.conflictingBooking.endTime)}). Approval is strictly blocked until reschedule.
                                  </span>
                                </div>
                              </div>
                            )}

                            {/* Rejection reason if already rejected */}
                            {req.rejectionReason && (
                              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                                <strong>Rejection Reason:</strong> {req.rejectionReason}
                              </div>
                            )}
                          </div>

                          {/* Right: Decision Actions */}
                          {req.status === 'pending' && (
                            <div className="flex sm:flex-col items-center justify-end gap-2 shrink-0 pt-2 lg:pt-0">
                              <button
                                disabled={conflict.hasConflict}
                                onClick={() => {
                                  setApprovingBooking(req);
                                  setApprovalNotesInput('');
                                  setIsApproveModalOpen(true);
                                }}
                                className={`px-4 py-2 font-bold text-xs rounded-xl shadow-sm transition-all flex items-center gap-1.5 cursor-pointer ${
                                  conflict.hasConflict
                                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Approve Request</span>
                              </button>

                              <button
                                onClick={() => {
                                  setRejectingBooking(req);
                                  setRejectionReasonInput('');
                                  setIsRejectModalOpen(true);
                                }}
                                className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Reject Request</span>
                              </button>
                            </div>
                          )}

                          {req.status !== 'pending' && req.reviewedBy && (
                            <div className="text-right text-[11px] text-slate-500 space-y-0.5">
                              <span className="block font-bold text-slate-700">Reviewed By:</span>
                              <span className="block">{req.reviewedBy}</span>
                              {req.reviewedAt && (
                                <span className="block text-slate-400 font-mono text-[10px]">
                                  {formatDateTime12Hour(req.reviewedAt)}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Facility Audit History Sub-table */}
              <div className="pt-6 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                    Decision & Access Audit History for {activeFacility.name}
                  </h3>
                  <span className="text-[11px] text-slate-400">{facilityLogs.length} events logged</span>
                </div>

                <div className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-left text-xs text-slate-600">
                    <thead className="bg-slate-100/80 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3">Timestamp (12-Hour)</th>
                        <th className="py-2.5 px-3">Reviewer</th>
                        <th className="py-2.5 px-3">Action</th>
                        <th className="py-2.5 px-3">Event / Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {facilityLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-100/50">
                          <td className="py-2.5 px-3 font-mono text-[10px]">
                            {log.formattedTime} · {log.formattedDate}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-800">
                            {log.handlerName} ({log.handlerRole})
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                                log.decision === 'approved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : log.decision === 'rejected'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-purple-100 text-purple-800'
                              }`}
                            >
                              {log.decision.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 truncate max-w-xs">
                            {log.reason || log.eventName || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: FACILITY ACCESS CODE CHALLENGE                         */}
      {/* ------------------------------------------------------------- */}
      {isCodeModalOpen && targetFacilityForCode && targetAssignmentForCode && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsCodeModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="handler-code-modal-title"
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 space-y-5 shadow-2xl border border-slate-200"
          >
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center mx-auto">
                <KeyRound className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3 id="handler-code-modal-title" className="text-lg font-black text-slate-900">
                Unlock {targetFacilityForCode.name}
              </h3>
              <p className="text-xs text-slate-600">
                Enter your designated security credential for this venue.
              </p>
            </div>

            {/* Error & Lockout Display */}
            {verificationError && (
              <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-0.5">
                  <span className="block font-bold">{verificationError}</span>
                  {attemptsRemaining !== null && attemptsRemaining > 0 && (
                    <span className="block text-[11px] text-rose-700">
                      Remaining attempts before temporary lockout: <strong>{attemptsRemaining}</strong>
                    </span>
                  )}
                  {lockoutSeconds && (
                    <span className="block text-[11px] font-black text-rose-900">
                      Security Lockout active: Retry in {lockoutSeconds}s
                    </span>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={handleVerifyCodeSubmit} className="space-y-4">
              <div>
                <label htmlFor="handler-workspace-code" className="block text-xs font-bold text-slate-700 mb-1">
                  Facility-Specific Access Code
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    id="handler-workspace-code"
                    type={showCode ? 'text' : 'password'}
                    required
                    disabled={!!lockoutSeconds}
                    placeholder="Enter assigned code..."
                    value={accessCodeInput}
                    onChange={(e) => setAccessCodeInput(e.target.value)}
                    className="w-full pl-9 pr-9 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-600 disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCode(!showCode)}
                    aria-label={showCode ? 'Hide access code' : 'Show access code'}
                    aria-pressed={showCode}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    {showCode ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCodeModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-700 hover:text-slate-950 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isVerifying || !!lockoutSeconds}
                  className="px-5 py-2 bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isVerifying ? 'Verifying Access Code...' : 'Verify & Unlock Workspace'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: APPROVE BOOKING WITH NOTES                             */}
      {/* ------------------------------------------------------------- */}
      {isApproveModalOpen && approvingBooking && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsApproveModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="handler-approve-modal-title"
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 space-y-5 shadow-2xl border border-slate-200"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold shrink-0">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h3 id="handler-approve-modal-title" className="text-base font-black text-slate-900">Approve Booking Request</h3>
                <p className="text-xs text-slate-600">{approvingBooking.referenceNumber} · {approvingBooking.eventName}</p>
              </div>
            </div>

            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-900 space-y-1">
              <p className="font-bold">Permit Issuance Confirmation</p>
              <p className="text-[11px] text-emerald-800">
                Approving this request will generate an official digital venue permit and log your authenticated approval with a 12-hour AM/PM timestamp in the audit record.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="handler-approval-notes" className="block text-xs font-bold text-slate-700 mb-1">
                  Approval Endorsement Notes (Optional)
                </label>
                <textarea
                  id="handler-approval-notes"
                  rows={2}
                  placeholder="e.g. Verified adviser endorsement slip. Projector test cleared."
                  value={approvalNotesInput}
                  onChange={(e) => setApprovalNotesInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsApproveModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-700 hover:text-slate-950 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmittingApproval}
                  onClick={handleConfirmApproval}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer"
                >
                  {isSubmittingApproval ? 'Issuing Permit...' : 'Confirm & Issue Permit'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: REJECT BOOKING WITH MANDATORY REASON                   */}
      {/* ------------------------------------------------------------- */}
      {isRejectModalOpen && rejectingBooking && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsRejectModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="handler-reject-modal-title"
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 space-y-5 shadow-2xl border border-slate-200"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold shrink-0">
                <AlertTriangle className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h3 id="handler-reject-modal-title" className="text-base font-black text-slate-900">Reject Booking Request</h3>
                <p className="text-xs text-slate-600">{rejectingBooking.referenceNumber} · {rejectingBooking.eventName}</p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="handler-rejection-reason" className="block text-xs font-bold text-slate-700 mb-1">
                  Justification Reason (Mandatory)
                </label>
                <textarea
                  id="handler-rejection-reason"
                  rows={3}
                  required
                  placeholder="State clearly why this reservation is rejected (e.g. Venue maintenance scheduled, non-academic event, or missing departmental endorsement)..."
                  value={rejectionReasonInput}
                  onChange={(e) => setRejectionReasonInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-600"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsRejectModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-700 hover:text-slate-950 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmittingRejection || !rejectionReasonInput.trim()}
                  onClick={handleConfirmRejection}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer"
                >
                  {isSubmittingRejection ? 'Rejecting...' : 'Confirm Rejection'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: UNLOCK ANOTHER SCHOOL FACILITY WITH ACCESS CODE        */}
      {/* ------------------------------------------------------------- */}
      {isUnlockOtherOpen && lockedFacilities.length > 0 && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsUnlockOtherOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="workspace-unlock-other-title"
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 space-y-5 shadow-2xl border border-slate-200"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                  <Unlock className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="workspace-unlock-other-title" className="text-base font-black text-slate-900">
                    Unlock Another School Facility
                  </h3>
                  <p className="text-xs text-slate-600">{currentInstitution.shortName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsUnlockOtherOpen(false)}
                aria-label="Close unlock facility modal"
                className="text-slate-600 hover:text-slate-900 cursor-pointer font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUnlockOtherSubmit} className="space-y-4">
              <div>
                <label htmlFor="workspace-unlock-select" className="block text-xs font-bold text-slate-700 mb-1">
                  Locked Facility at {currentInstitution.shortName}
                </label>
                <select
                  id="workspace-unlock-select"
                  value={unlockTargetFacilityId}
                  onChange={(e) => setUnlockTargetFacilityId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {lockedFacilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.building})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="workspace-unlock-code" className="block text-xs font-bold text-slate-700 mb-1">
                  Facility Access Code
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    id="workspace-unlock-code"
                    type={showUnlockOtherCode ? 'text' : 'password'}
                    required
                    placeholder="Enter facility access code..."
                    value={unlockOtherCode}
                    onChange={(e) => setUnlockOtherCode(e.target.value)}
                    className="w-full pl-9 pr-9 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowUnlockOtherCode(!showUnlockOtherCode)}
                    aria-label={showUnlockOtherCode ? 'Hide code' : 'Show code'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    {showUnlockOtherCode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsUnlockOtherOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-700 hover:text-slate-950 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUnlockingOther || !unlockOtherCode.trim()}
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer"
                >
                  {isUnlockingOther ? 'Verifying...' : 'Verify & Unlock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: SHARE ACCESS / PERMIT COLLEAGUE & SET FACILITY CODE    */}
      {/* ------------------------------------------------------------- */}
      {isShareAccessOpen && activeFacility && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsShareAccessOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="workspace-share-access-title"
            className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <UserPlus className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="workspace-share-access-title" className="text-base font-black text-slate-900">
                    Access &amp; Permissions — {activeFacility.name}
                  </h3>
                  <p className="text-xs text-slate-600">Permit another {currentInstitution.shortName} handler or set the venue code</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsShareAccessOpen(false)}
                aria-label="Close share access modal"
                className="text-slate-600 hover:text-slate-900 cursor-pointer font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleGrantPermitSubmit} className="space-y-3 p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200">
              <div>
                <h4 className="text-xs font-black text-emerald-950 uppercase tracking-wider">Permit Another {currentInstitution.shortName} Handler or Admin</h4>
                <p className="text-[11px] text-emerald-900/80 mt-0.5">
                  Allows the permitted colleague at your school to review and approve bookings for {activeFacility.name}.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Colleague Full Name"
                  value={permitNameInput}
                  onChange={(e) => setPermitNameInput(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-emerald-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <input
                  type="email"
                  required
                  placeholder="Institutional Email"
                  value={permitEmailInput}
                  onChange={(e) => setPermitEmailInput(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-emerald-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <input
                type="text"
                placeholder="Notes (optional)"
                value={permitNotesInput}
                onChange={(e) => setPermitNotesInput(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-emerald-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isGrantingPermit || !permitEmailInput.trim()}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl cursor-pointer"
                >
                  {isGrantingPermit ? 'Granting...' : 'Grant Permission'}
                </button>
              </div>
            </form>

            <form onSubmit={handleSaveShareCode} className="space-y-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div>
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">Set Facility Access Code</h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Update the SHA-256 access code required to unlock {activeFacility.name}.
                </p>
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Lock className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showShareCode ? 'text' : 'password'}
                    placeholder="New facility code (min. 4 chars)"
                    value={shareCodeInput}
                    onChange={(e) => setShareCodeInput(e.target.value)}
                    className="w-full pl-8 pr-8 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowShareCode(!showShareCode)}
                    aria-label={showShareCode ? 'Hide code' : 'Show code'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    {showShareCode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={isSavingShareCode || shareCodeInput.trim().length < 4}
                  className="px-4 py-2 bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl cursor-pointer shrink-0"
                >
                  {isSavingShareCode ? 'Saving...' : 'Save Code'}
                </button>
              </div>
            </form>

            {activeFacilityPermissions.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider">Active Permitted Personnel</h4>
                <div className="space-y-1.5">
                  {activeFacilityPermissions.map((perm) => (
                    <div key={perm.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                      <div>
                        <span className="font-bold text-slate-900">{perm.granteeName}</span>
                        <span className="text-slate-500 ml-1.5">({perm.granteeEmail})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => revokeFacilityPermission(perm.id)}
                        className="text-rose-600 hover:text-rose-800 font-bold cursor-pointer"
                      >
                        Revoke
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
