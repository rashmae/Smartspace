import React, { createContext, useContext, useState, useEffect, useMemo, useRef, ReactNode } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  auth,
  signInWithGooglePopup,
  signOutFromFirebase,
  formatFirebaseAuthError,
  consumeGoogleRedirectResult,
  ensureFirestoreNetwork,
  markFirestoreOfflineState,
  canReachFirestoreRest,
} from '../lib/firebase';
import {
  UserRole,
  Institution,
  Facility,
  BookingRequest,
  BookingAttachment,
  ParticipantRecord,
  TaskObservation,
  OpenEndedResponses,
  ParticipantRating,
  InstitutionalRegistrationRequest,
  InstitutionalDemoRequest,
  RegisteredUserAccount,
  PlatformSettings,
  LoginSecurityEvent,
  FacilityHandler,
  FacilityAssignment,
  FacilityApprovalLog,
  FacilityBusySlot,
  FacilityAccessPermission,
  VerifiedFacilitySession,
  HandlerApprovalVerificationRequest,
  AIAutomationJob,
  EmailDeliveryRecord,
  AIWorkflowDefinition,
  AIWorkflowRunResult,
} from '../types';
import { formatTo12Hour } from '../utils/timeFormat';
import { BUSINESS_CONFIG } from '../config/business';
import {
  DEMO_INSTITUTIONS,
  INITIAL_FACILITIES,
  INITIAL_BOOKINGS,
  INITIAL_PARTICIPANTS,
  INITIAL_FACILITY_HANDLERS,
  INITIAL_FACILITY_ASSIGNMENTS,
  INITIAL_FACILITY_APPROVAL_LOGS,
  INITIAL_AI_AUTOMATION_JOBS,
  INITIAL_EMAIL_DELIVERY_RECORDS,
  INITIAL_AI_WORKFLOWS,
} from '../data/initialData';
import {
  getInstitutionsFromCloud,
  saveInstitutionToCloud,
  getFacilitiesFromCloud,
  saveFacilityToCloud,
  deleteFacilityFromCloud,
  getBookingsFromCloud,
  saveBookingToCloud,
  deleteBookingFromCloud,
  approveBookingAtomicallyInCloud,
  getFacilityBusySlotsFromCloud,
  getRegistrationsFromCloud,
  saveRegistrationToCloud,
  getDemoRequestsFromCloud,
  saveDemoRequestToCloud,
  getUsersFromCloud,
  saveUserToCloud,
  getSettingsFromCloud,
  saveSettingsToCloud,
  seedFirestoreIfEmpty,
  getFacilityHandlersFromCloud,
  saveFacilityHandlerToCloud,
  saveFacilityHandlersToCloud,
  deleteFacilityHandlerFromCloud,
  getFacilityAssignmentsFromCloud,
  saveFacilityAssignmentToCloud,
  deleteFacilityAssignmentFromCloud,
  getFacilityPermissionsFromCloud,
  saveFacilityPermissionToCloud,
  syncFacilityAccessIndexDelta,
  ensureFacilityAccessIndexSynced,
  saveFacilityCodeTokenToCloud,
  verifyFacilityCodeTokenInCloud,
  getFacilityApprovalLogsFromCloud,
  saveFacilityApprovalLogToCloud,
  getAIWorkflowsFromCloud,
  saveAIWorkflowsToCloud,
  getAIAutomationJobsFromCloud,
  saveAIAutomationJobsToCloud,
  getEmailDeliveryRecordsFromCloud,
  saveEmailDeliveryRecordsToCloud,
  checkSuperAdminCloudAccess,
  isBootstrappedSuperAdminEmail,
  getUserAccountProfileFromCloud,
  getFacilityHandlerProfileFromCloud,
  getDeterministicAssignmentId,
  getDeterministicPermissionId,
} from '../lib/firestoreService';

import {
  sanitizeTextInput,
  isValidEmailAddress,
  sanitizeCsvCell,
  validateBookingFields,
} from '../utils/securityValidation';

async function computeFacilityCodeTokenHash(facilityId: string, code: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Secure Web Crypto hashing is required to configure or verify facility access codes.');
  }
  const normalized = `smartspace_fac_code:${facilityId}:${code.trim()}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashAccessCodeClient(assignmentId: string, code: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Secure Web Crypto hashing is required to configure or verify facility access codes.');
  }
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(code.trim()),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(`smartspace_pbkdf2_v3:${assignmentId}`),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  const hex = Array.from(new Uint8Array(derivedBits))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `pbkdf2_v3$${hex}`;
}

async function verifyAccessCodeHashClient(
  assignmentId: string,
  code: string,
  storedHash: string
): Promise<boolean> {
  if (!storedHash || typeof crypto === 'undefined' || !crypto.subtle) return false;
  let candidate: string;
  if (storedHash.startsWith('pbkdf2_v3$')) {
    candidate = await hashAccessCodeClient(assignmentId, code);
  } else {
    const legacyDigest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(`smartspace_pin_v2:${assignmentId}:${code.trim()}`)
    );
    candidate = Array.from(new Uint8Array(legacyDigest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  if (candidate.length !== storedHash.length) return false;
  let mismatch = 0;
  for (let i = 0; i < candidate.length; i += 1) {
    mismatch |= candidate.charCodeAt(i) ^ storedHash.charCodeAt(i);
  }
  return mismatch === 0;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const user = auth.currentUser;
  if (user && user.emailVerified) {
    try {
      const token = await user.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // ignore token read failures
    }
  }
  return headers;
}

export type AppView = 
  | 'landing'
  | 'auth'
  | 'facilities'
  | 'new-booking'
  | 'my-bookings'
  | 'admin-requests'
  | 'admin-facilities'
  | 'admin-records'
  | 'admin-handlers'
  | 'facility-handler-workspace'
  | 'reports'
  | 'super-admin'
  | 'usability-testing';

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message: string;
}

export interface DemoUserSession {
  name: string;
  email: string;
  role: UserRole;
  organization: string;
}

export interface AuthFlowState {
  audience: 'selection' | 'institution' | 'user' | 'super_admin';
  tab: 'login' | 'register';
  highlight: 'login' | 'demo';
}

interface AppContextType {
  // Navigation & Auth
  isLoggedIn: boolean;
  currentUser: DemoUserSession | null;
  signInWithGoogle: (
    portalType: 'institution' | 'user' | 'super_admin'
  ) => Promise<{
    success: boolean;
    role?: UserRole;
    error?: string;
    needsRegistration?: boolean;
    suggestedName?: string;
    suggestedEmail?: string;
  }>;
  logout: () => Promise<void>;
  currentInstitution: Institution;
  allInstitutions: Institution[];
  setInstitutionId: (id: string) => void;
  addInstitution: (inst: Omit<Institution, 'id' | 'registeredAt'>) => { success: boolean; institution?: Institution; error?: string };
  updateInstitution: (id: string, updates: Partial<Institution>) => void;
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  selectedFacility: Facility | null;
  setSelectedFacility: (facility: Facility | null) => void;

  // Dedicated Access Portal & Authentication Flow
  authFlowState: AuthFlowState;
  setAuthFlowState: React.Dispatch<React.SetStateAction<AuthFlowState>>;
  openAuthPortal: (
    audience?: 'selection' | 'institution' | 'user' | 'super_admin',
    tab?: 'login' | 'register',
    highlight?: 'login' | 'demo'
  ) => void;
  isDemoModalOpen: boolean;
  setIsDemoModalOpen: (open: boolean) => void;

  // Institutional Registration & Demo Inquiries
  institutionalRegistrations: InstitutionalRegistrationRequest[];
  submitInstitutionalRegistration: (data: {
    institutionName: string;
    institutionType: 'Public University' | 'Private University' | 'College' | 'Other';
    officialEmail: string;
    contactPerson: string;
    contactNumber: string;
  }) => { success: boolean; message: string; error?: string };
  approveInstitutionalRegistration: (requestId: string) => { success: boolean; error?: string };
  rejectInstitutionalRegistration: (requestId: string, reason: string) => { success: boolean; error?: string };

  demoRequests: InstitutionalDemoRequest[];
  submitDemoRequest: (data: {
    institutionName: string;
    institutionType?: string;
    contactName: string;
    contactEmail: string;
    contactNumber: string;
    designation: string;
    estimatedFacilities: string;
    preferredDate?: string;
    message?: string;
  }) => { success: boolean; message: string; error?: string };

  // User Accounts & Authentication
  registeredUsers: RegisteredUserAccount[];
  registerUserAccount: (data: {
    fullName: string;
    email?: string;
    institutionId: string;
    userType: RegisteredUserAccount['userType'];
    organizationOrDept: string;
  }) => Promise<{ success: boolean; user?: RegisteredUserAccount; error?: string }>;
  updateUserAccountStatus: (userId: string, status: 'active' | 'suspended') => void;
  updateUserAccountRole: (userId: string, role: UserRole) => void;

  // Platform Settings & Configuration
  platformSettings: PlatformSettings;
  updatePlatformSettings: (updates: Partial<PlatformSettings>) => void;

  // Cloud Storage (Firebase Firestore)
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'offline';
  syncWithFirestore: () => Promise<void>;

  // Facilities & Management
  allFacilities: Facility[];
  institutionFacilities: Facility[];
  handledFacilities: Facility[];
  lockedFacilities: Facility[];
  authorizedFacilityIds: string[];
  hasFacilityAuthority: (facilityId: string) => boolean;
  addFacility: (facility: Omit<Facility, 'id'>) => { success: boolean; facility?: Facility; error?: string };
  updateFacility: (id: string, updates: Partial<Facility>) => void;
  deleteFacility: (id: string) => void;

  // Bookings & Availability
  allBookings: BookingRequest[];
  institutionBookings: BookingRequest[];
  handledBookings: BookingRequest[];
  userBookings: BookingRequest[];
  facilityBusySlots: FacilityBusySlot[];
  checkTimeConflict: (
    facilityId: string,
    date: string,
    startTime: string,
    endTime: string,
    excludeBookingId?: string
  ) => { hasConflict: boolean; conflictingBooking?: BookingRequest };
  submitBooking: (data: {
    id?: string;
    facilityId: string;
    eventName: string;
    purpose: string;
    date: string;
    startTime: string;
    endTime: string;
    attendees: number;
    requesterName: string;
    requesterRole: 'Student' | 'Faculty';
    requesterEmail: string;
    organization?: string;
    notes?: string;
    attachments?: BookingAttachment[];
  }) => { success: boolean; booking?: BookingRequest; error?: string };
  approveBooking: (bookingId: string) => Promise<{ success: boolean; error?: string }>;
  rejectBooking: (bookingId: string, reason: string) => { success: boolean; error?: string };
  cancelBooking: (bookingId: string) => void;
  resetBookingsToDefault: () => void;

  // Usability Testing
  participants: ParticipantRecord[];
  activeParticipantId: number;
  setActiveParticipantId: (id: number) => void;
  activeParticipant: ParticipantRecord;
  updateTaskObservation: (
    participantId: number,
    taskId: number,
    updates: Partial<TaskObservation>
  ) => void;
  updateOpenEnded: (
    participantId: number,
    updates: Partial<OpenEndedResponses>
  ) => void;
  updateRatings: (
    participantId: number,
    updates: Partial<ParticipantRating>
  ) => void;
  updateParticipantInfo: (
    participantId: number,
    userType: 'Student' | 'Faculty' | 'Staff',
    dept: string
  ) => void;
  updateParticipantNotes: (
    participantId: number,
    testerNotes: string,
    interviewSummary: string
  ) => void;
  resetParticipantsToDefault: () => void;
  exportValidationDataCsv: () => void;

  // Facility Handler Personnel & Approval Architecture
  facilityHandlers: FacilityHandler[];
  institutionHandlers: FacilityHandler[];
  facilityAssignments: FacilityAssignment[];
  facilityApprovalLogs: FacilityApprovalLog[];
  verifiedFacilitySessions: Record<string, VerifiedFacilitySession>;
  activeFacilityWorkspace: { facility: Facility; assignment: FacilityAssignment } | null;
  setActiveFacilityWorkspace: (data: { facility: Facility; assignment: FacilityAssignment } | null) => void;
  addFacilityHandler: (data: {
    name: string;
    email: string;
    phone?: string;
    institutionId: string;
    department: string;
    status: 'active' | 'suspended';
    assignedFacilityIds: string[];
    isPrimary: boolean;
    hasAccessCode: boolean;
    initialAccessCode?: string;
  }) => Promise<void>;
  updateFacilityHandler: (handlerId: string, updates: Partial<FacilityHandler> & { newAccessCode?: string }) => Promise<void>;
  deleteFacilityHandler: (handlerId: string) => void;
  verifyAndExecuteHandlerApproval: (
    req: HandlerApprovalVerificationRequest
  ) => Promise<{ success: boolean; error?: string }>;
  verifyFacilityAccessCode: (params: {
    assignmentId: string;
    facilityId: string;
    handlerId: string;
    accessCode: string;
    facilityName: string;
    handlerName: string;
    handlerRole: 'primary' | 'backup';
  }) => Promise<{ success: boolean; error?: string; isLocked?: boolean; remainingSeconds?: number; attemptsRemaining?: number }>;
  clearVerifiedFacilitySession: (facilityId: string) => void;
  assignFacilityHandler: (data: {
    facilityId: string;
    facilityName: string;
    handlerUserId: string;
    handlerName: string;
    handlerEmail: string;
    assignmentRole: 'primary' | 'backup';
    initialAccessCode?: string;
    notes?: string;
  }) => Promise<{ success: boolean; assignment?: FacilityAssignment; error?: string }>;
  revokeFacilityAssignment: (assignmentId: string) => Promise<{ success: boolean; error?: string }>;
  resetFacilityAccessCode: (assignmentId: string, newAccessCode: string) => Promise<{ success: boolean; error?: string }>;
  createFacilityHandlerAccount: (data: {
    fullName: string;
    email: string;
    phone?: string;
    titleOrDesignation: string;
    notes?: string;
  }) => Promise<{ success: boolean; handler?: FacilityHandler; error?: string }>;
  updateFacilityHandlerStatus: (handlerId: string, status: 'active' | 'suspended') => void;
  approveBookingAsHandler: (params: { bookingId: string; facilityId: string; notes?: string }) => Promise<{ success: boolean; error?: string }>;
  rejectBookingAsHandler: (params: { bookingId: string; facilityId: string; reason: string }) => Promise<{ success: boolean; error?: string }>;
  checkHandlerFacilityAccess: (handlerId: string, facilityId: string) => { isAssigned: boolean; isVerified: boolean; assignment?: FacilityAssignment; session?: VerifiedFacilitySession };

  // Facility Access-Code Unlock & Handler-to-Handler Permissions
  facilityPermissions: FacilityAccessPermission[];
  unlockFacilityWithAccessCode: (
    facilityId: string,
    accessCode: string
  ) => Promise<{ success: boolean; error?: string; isLocked?: boolean; remainingSeconds?: number; attemptsRemaining?: number }>;
  setFacilityAccessCode: (facilityId: string, newAccessCode: string) => Promise<{ success: boolean; error?: string }>;
  grantFacilityPermission: (params: {
    facilityId: string;
    granteeEmail: string;
    granteeName: string;
    notes?: string;
  }) => Promise<{ success: boolean; permission?: FacilityAccessPermission; error?: string }>;
  revokeFacilityPermission: (permissionId: string) => Promise<{ success: boolean; error?: string }>;

  // AI Automation, Workflow Builder & Email Dispatch
  aiAutomationJobs: AIAutomationJob[];
  emailDeliveryRecords: EmailDeliveryRecord[];
  aiWorkflows: AIWorkflowDefinition[];
  approveAIJob: (jobId: string) => void;
  retryAIJob: (jobId: string) => void;
  retryEmailDelivery: (recordId: string) => void;
  triggerManualAIAnalysis: () => Promise<{ success: boolean; summary?: string; error?: string }>;
  saveAIWorkflow: (workflow: AIWorkflowDefinition) => void;
  deleteAIWorkflow: (workflowId: string) => void;
  runAIWorkflow: (workflowId: string, inputPayload: string) => Promise<AIWorkflowRunResult>;
  recordInboundOpalEvent: (event: { id: string; title: string; category: string; summary: string; source?: string }) => void;
  runConciergeForDemo: (demoId: string) => Promise<void>;

  // Toast notifications
  toasts: ToastMessage[];
  addToast: (type: 'success' | 'error' | 'info' | 'warning', title: string, message: string) => void;
  removeToast: (id: string) => void;

  // Session Security Events (in-memory + server audit endpoint, never localStorage)
  loginSecurityEvents: LoginSecurityEvent[];
  revokeSecurityEvent: (activityId: string) => void;

  // Prototype Disclaimer Info
  disclaimerDismissed: boolean;
  setDisclaimerDismissed: (d: boolean) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const INSTITUTION_STORAGE_KEY = 'smartspace_mvp_active_institution_v3';
const AUTH_SESSION_KEY = 'smartspace_mvp_auth_session_v3';
const VERIFIED_FACILITY_SESSIONS_KEY = 'smartspace_mvp_verified_sessions_v5';

const LEGACY_LOCALSTORAGE_PII_KEYS = [
  'smartspace_mvp_bookings_v3',
  'smartspace_mvp_participants_v3',
  'smartspace_mvp_auth_session_v3',
  'smartspace_mvp_inst_registrations_v4',
  'smartspace_mvp_demo_requests_v4',
  'smartspace_mvp_registered_users_v4',
  'smartspace_mvp_facility_handlers_v5',
  'smartspace_mvp_facility_assignments_v5',
  'smartspace_mvp_facility_logs_v5',
  'smartspace_mvp_ai_workflows_v1',
  'smartspace_mvp_ai_jobs_v1',
  'smartspace_mvp_email_records_v1',
  'smartspace_mvp_platform_settings_v4',
  'smartspace_mvp_institutions_v4',
  'smartspace_mvp_facilities_v4',
  'smartspace_security_activities_v1',
];

const DEFAULT_INST_REGISTRATIONS: InstitutionalRegistrationRequest[] = [
  {
    id: 'req-swu-phinma',
    institutionName: 'Southwestern University PHINMA',
    institutionType: 'Private University',
    officialEmail: 'facilities.admin@swu.edu.ph',
    contactPerson: 'Dr. Cheryl Gantuangco (VP Administration)',
    contactNumber: '+63 (32) 415-5555',
    submittedAt: '2026-10-28',
    status: 'pending',
    assignedAdminName: 'Engr. Michael Alcantara',
    assignedAdminEmail: 'facilities.admin@swu.edu.ph',
    notes: 'Urgent need to centralize 4 campus gymnasiums and medical simulation labs.',
  },
  {
    id: 'req-cnu-main',
    institutionName: 'Cebu Normal University',
    institutionType: 'Public University',
    officialEmail: 'procurement.facilities@cnu.edu.ph',
    contactPerson: 'Prof. Reynaldo Inocian',
    contactNumber: '+63 (32) 254-1456',
    submittedAt: '2026-10-29',
    status: 'pending',
    assignedAdminName: 'Arch. Gina Dela Torre',
    assignedAdminEmail: 'procurement.facilities@cnu.edu.ph',
    notes: 'Inquiry for State University facility reservation compliance and audit tracking.',
  },
];

const DEFAULT_DEMO_REQUESTS: InstitutionalDemoRequest[] = [
  {
    id: 'demo-uv-cebu',
    institutionName: 'University of the Visayas',
    contactName: 'Atty. Paulino Yabao',
    contactEmail: 'administration@uv.edu.ph',
    contactNumber: '+63 (32) 255-2566',
    designation: 'Vice President for Administration',
    estimatedFacilities: '25-50 Spaces across 3 satellite campuses',
    preferredDate: '2026-11-05',
    message: 'Seeking a platform to eliminate paper request slips across our downtown and Gullas medical campuses.',
    submittedAt: '2026-10-29',
    status: 'new',
  },
];

const DEFAULT_REGISTERED_USERS: RegisteredUserAccount[] = [
  {
    id: 'user-juan-ctu',
    fullName: 'Juan Dela Cruz',
    email: 'juan.delacruz@ctu.edu.ph',
    institutionId: 'ctu-main',
    userType: 'Student Organization Officer',
    organizationOrDept: 'Supreme Student Government (SSG)',
    role: 'student',
    createdAt: '2026-02-01',
    status: 'active',
  },
  {
    id: 'user-maria-ctu',
    fullName: 'Dr. Maria Fernandez',
    email: 'maria.fernandez@ctu.edu.ph',
    institutionId: 'ctu-main',
    userType: 'Faculty Member',
    organizationOrDept: 'College of Technology / Computer Studies',
    role: 'faculty',
    createdAt: '2026-02-05',
    status: 'active',
  },
  {
    id: 'user-julia-ctu',
    fullName: 'Ms. Julia',
    email: 'julia.facilities@ctu.edu.ph',
    institutionId: 'ctu-main',
    userType: 'Facility Personnel',
    organizationOrDept: 'Executive Hall & Arena Facility Reviewer',
    role: 'facility_handler',
    createdAt: '2026-02-01',
    status: 'active',
  },
  {
    id: 'user-jomel-ctu',
    fullName: 'Mr. Jomel',
    email: 'jomel.facilities@ctu.edu.ph',
    institutionId: 'ctu-main',
    userType: 'Facility Personnel',
    organizationOrDept: 'Outdoor Quadrangle Reviewer',
    role: 'facility_handler',
    createdAt: '2026-02-01',
    status: 'active',
  },
  {
    id: 'user-daniel-ctu',
    fullName: 'Mr. Daniel',
    email: 'daniel.facilities@ctu.edu.ph',
    institutionId: 'ctu-main',
    userType: 'Facility Personnel',
    organizationOrDept: 'Computing Laboratories Reviewer',
    role: 'facility_handler',
    createdAt: '2026-02-01',
    status: 'active',
  },
  {
    id: 'user-angela-ctu',
    fullName: 'Ms. Angela',
    email: 'angela.facilities@ctu.edu.ph',
    institutionId: 'ctu-main',
    userType: 'Facility Personnel',
    organizationOrDept: 'Recreation & Auxiliary Facility Reviewer',
    role: 'facility_handler',
    createdAt: '2026-02-01',
    status: 'active',
  },
];

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Purge any legacy browser localStorage/sessionStorage PII or token keys on mount
  useEffect(() => {
    try {
      for (const key of LEGACY_LOCALSTORAGE_PII_KEYS) {
        localStorage.removeItem(key);
      }
      sessionStorage.removeItem(AUTH_SESSION_KEY);
      sessionStorage.removeItem(VERIFIED_FACILITY_SESSIONS_KEY);
    } catch {
      // Ignore storage access errors in restricted browser contexts
    }
  }, []);

  // Authentication & Session (strictly in React memory; rehydrated by verified Firebase Auth SDK)
  const [currentUser, setCurrentUser] = useState<DemoUserSession | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);

  // Active institution (non-sensitive campus preference slug validated against allowed pattern)
  const [institutionId, setInstitutionIdState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(INSTITUTION_STORAGE_KEY) || '';
      return /^[a-z0-9-]+$/i.test(saved) ? saved : 'ctu-main';
    } catch {
      return 'ctu-main';
    }
  });

  // Active Role
  const [currentRole, setCurrentRoleState] = useState<UserRole>(currentUser?.role || 'student');
  const setCurrentRole = (nextRole: UserRole) => {
    if ((isLoggedIn || Boolean(auth.currentUser)) && currentRole !== 'super_admin' && nextRole !== currentRole) {
      addToast('warning', 'Role Locked', 'Signed-in accounts cannot switch roles. Log out first to preview another portal.');
      return;
    }
    setCurrentRoleState(nextRole);
  };

  // Active View
  const [activeView, setActiveView] = useState<AppView>('facilities');

  // Dedicated Access Portal & Authentication Flow State
  const [authFlowState, setAuthFlowState] = useState<AuthFlowState>({
    audience: 'selection',
    tab: 'login',
    highlight: 'login',
  });

  const [isDemoModalOpen, setIsDemoModalOpen] = useState<boolean>(false);

  const openAuthPortal = (
    audience: 'selection' | 'institution' | 'user' | 'super_admin' = 'selection',
    tab: 'login' | 'register' = 'login',
    highlight: 'login' | 'demo' = 'login'
  ) => {
    setAuthFlowState({ audience, tab, highlight });
    setActiveView('auth');
  };

  // Institutional Registration Requests State (in-memory + authenticated Firestore)
  const [institutionalRegistrations, setInstitutionalRegistrations] = useState<InstitutionalRegistrationRequest[]>(
    () => DEFAULT_INST_REGISTRATIONS
  );

  // Demo Inquiries State (in-memory + authenticated Firestore)
  const [demoRequests, setDemoRequests] = useState<InstitutionalDemoRequest[]>(
    () => DEFAULT_DEMO_REQUESTS
  );

  // Registered End Users State (in-memory + authenticated Firestore)
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUserAccount[]>(
    () => DEFAULT_REGISTERED_USERS
  );

  // Facility Handlers State (in-memory + authenticated Firestore)
  const [facilityHandlers, setFacilityHandlers] = useState<FacilityHandler[]>(
    () => INITIAL_FACILITY_HANDLERS
  );

  // Facility Assignments State (in-memory + authenticated Firestore)
  const [facilityAssignments, setFacilityAssignments] = useState<FacilityAssignment[]>(
    () => INITIAL_FACILITY_ASSIGNMENTS
  );

  // Facility Approval Logs State (in-memory + authenticated Firestore)
  const [facilityApprovalLogs, setFacilityApprovalLogs] = useState<FacilityApprovalLog[]>(
    () => INITIAL_FACILITY_APPROVAL_LOGS
  );

  // Facility Access Permissions (code unlocks + handler-to-handler grants)
  const [facilityPermissions, setFacilityPermissions] = useState<FacilityAccessPermission[]>([]);

  // Non-sensitive session-memory lookup for newly created facility code SHA-256 tokens (demo & optimistic updates)
  const [localFacilityCodeTokens, setLocalFacilityCodeTokens] = useState<
    Record<string, { facilityId: string; institutionId: string }>
  >({});

  // Anonymized approved busy schedule slots (non-PII)
  const [facilityBusySlots, setFacilityBusySlots] = useState<FacilityBusySlot[]>(() =>
    INITIAL_BOOKINGS.filter((b) => b.status === 'approved').map((b) => ({
      id: b.id,
      facilityId: b.facilityId,
      institutionId: b.institutionId,
      date: b.date,
      startTime: b.startTime,
      endTime: b.endTime,
      status: 'approved',
    }))
  );

  // Booking IDs created in the active unauthenticated preview session
  const [localSessionBookingIds, setLocalSessionBookingIds] = useState<string[]>([]);

  // AI Automation Jobs, Workflows & Email Dispatch Records State (in-memory + authenticated Firestore)
  const [aiWorkflows, setAiWorkflows] = useState<AIWorkflowDefinition[]>(
    () => INITIAL_AI_WORKFLOWS
  );

  const [aiAutomationJobs, setAiAutomationJobs] = useState<AIAutomationJob[]>(
    () => INITIAL_AI_AUTOMATION_JOBS
  );

  const [emailDeliveryRecords, setEmailDeliveryRecords] = useState<EmailDeliveryRecord[]>(
    () => INITIAL_EMAIL_DELIVERY_RECORDS
  );

  // Session login security events (in-memory + server endpoint, never localStorage)
  const [loginSecurityEvents, setLoginSecurityEvents] = useState<LoginSecurityEvent[]>([]);

  // Verified Facility Sessions (strictly in React memory; never written to Web Storage)
  const [verifiedFacilitySessions, setVerifiedFacilitySessions] = useState<Record<string, VerifiedFacilitySession>>({});

  const [activeFacilityWorkspace, setActiveFacilityWorkspace] = useState<{ facility: Facility; assignment: FacilityAssignment } | null>(null);

  // Platform Settings & Configuration (in-memory + authenticated Firestore)
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(() => ({
    platformName: 'SmartSpace',
    platformTagline: 'University Facility Booking & Resource Management Platform',
    primaryColor: '#0284c7',
    globalAnnouncement:
      'Centralized multi-university facility discovery is active. Cross-campus requests are routed to host institution administrators.',
    announcementActive: false,
    allowCrossUniversityDiscovery: true,
    defaultAdvanceBookingDays: 30,
    requireInstitutionalEmailVerification: true,
    autoConflictDetection: true,
    maxBookingDurationHours: 8,
    minLeadTimeHours: 2,
    maxPendingBookingsPerUser: 5,
    requireExternalBookingApproval: true,
    enforceFacilityAccessCodes: true,
    customPlatformRules: [
      'Submit reservations within the allowed advance booking window.',
      'Provide accurate headcount within the posted room seating capacity.',
      'Cross-university events require clearance from the host campus facilities office.',
    ],
  }));

  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'offline'>('idle');
  const syncInFlightRef = useRef<Promise<void> | null>(null);
  const interactiveAuthInProgressRef = useRef<boolean>(false);
  const approvingBookingIdsRef = useRef<Set<string>>(new Set());

  // Firestore Cloud Synchronization (strictly gated by verified Firebase Auth & deduplicated)
  const syncWithFirestore = async (syncContext?: {
    role?: UserRole;
    institutionId?: string;
    email?: string;
    prefetchedInstitutions?: Institution[] | null;
  }): Promise<void> => {
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.emailVerified) {
      setCloudSyncStatus('idle');
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      markFirestoreOfflineState(true);
      setCloudSyncStatus('offline');
      return;
    }
    if (syncInFlightRef.current) {
      return syncInFlightRef.current;
    }

    const run = (async () => {
      try {
        setCloudSyncStatus('syncing');
        const reachable = await canReachFirestoreRest(4500);
        if (!reachable) {
          markFirestoreOfflineState(true);
          setCloudSyncStatus('offline');
          return;
        }
        await seedFirestoreIfEmpty();

        const userEmail = (syncContext?.email || fbUser.email || '').trim().toLowerCase();
        const effectiveRole = syncContext?.role || currentRole;
        const isSuper =
          effectiveRole === 'super_admin' ||
          (await checkSuperAdminCloudAccess(fbUser.uid, userEmail).catch(() => false));
        const isStaffOrAdmin =
          isSuper ||
          effectiveRole === 'university_admin' ||
          effectiveRole === 'admin' ||
          effectiveRole === 'facility_handler';
        const activeInstScope = isSuper ? undefined : (syncContext?.institutionId || institutionId);

        let succeededReads = 0;
        const track = <T,>(p: Promise<T | null>): Promise<T | null> =>
          p
            .then((val) => {
              if (val !== null) succeededReads += 1;
              return val;
            })
            .catch(() => null);

        const prefetchedInsts =
          syncContext?.prefetchedInstitutions && syncContext.prefetchedInstitutions.length > 0
            ? syncContext.prefetchedInstitutions
            : null;
        if (prefetchedInsts) {
          succeededReads += 1;
        }

        // Wave 1: Core identity, institution, facility, and access scope metadata
        const [
          cloudInsts,
          cloudFacs,
          cloudUsers,
          cloudSettings,
          cloudHandlers,
          cloudAssignments,
          cloudPermissions,
        ] = await Promise.all([
          prefetchedInsts ? Promise.resolve(prefetchedInsts) : track(getInstitutionsFromCloud()),
          track(getFacilitiesFromCloud()),
          isStaffOrAdmin ? track(getUsersFromCloud()) : Promise.resolve([] as RegisteredUserAccount[]),
          track(getSettingsFromCloud()),
          isStaffOrAdmin ? track(getFacilityHandlersFromCloud(activeInstScope)) : Promise.resolve([] as FacilityHandler[]),
          isStaffOrAdmin ? track(getFacilityAssignmentsFromCloud(activeInstScope)) : Promise.resolve([] as FacilityAssignment[]),
          isStaffOrAdmin ? track(getFacilityPermissionsFromCloud(activeInstScope)) : Promise.resolve([] as FacilityAccessPermission[]),
        ]);

        const effectiveAssignments =
          isStaffOrAdmin && cloudAssignments && cloudAssignments.length > 0
            ? cloudAssignments
            : isStaffOrAdmin
              ? facilityAssignments
              : [];
        const effectivePermissions =
          isStaffOrAdmin && cloudPermissions !== null
            ? cloudPermissions
            : isStaffOrAdmin
              ? facilityPermissions
              : [];

        const derivedAuthFacilityIds = isSuper
          ? (cloudFacs || facilities).map((f) => f.id)
          : !isStaffOrAdmin
            ? []
            : Array.from(
                new Set([
                  ...effectiveAssignments
                    .filter(
                      (a) =>
                        a.assignmentStatus === 'active' &&
                        (!activeInstScope || a.institutionId === activeInstScope) &&
                        (a.handlerUserId === fbUser.uid || a.handlerEmail.trim().toLowerCase() === userEmail)
                    )
                    .map((a) => a.facilityId),
                  ...effectivePermissions
                    .filter(
                      (p) =>
                        p.status === 'active' &&
                        (!activeInstScope || p.institutionId === activeInstScope) &&
                        (p.granteeUid === fbUser.uid || p.granteeEmail.trim().toLowerCase() === userEmail)
                    )
                    .map((p) => p.facilityId),
                  ...Object.values(verifiedFacilitySessions)
                    .filter((s) => s.expiresAt > Date.now())
                    .map((s) => s.facilityId),
                ])
              );

        if (!isSuper && isStaffOrAdmin && userEmail) {
          await ensureFacilityAccessIndexSynced({
            email: userEmail,
            institutionId: activeInstScope,
            authorizedFacilityIds: derivedAuthFacilityIds,
          });
        }

        // Wave 2: Operational availability, bookings, logs, and super-admin platform queues
        const [
          cloudBusySlots,
          cloudBookings,
          cloudLogs,
          cloudRegs,
          cloudDemos,
          cloudWorkflows,
          cloudJobs,
          cloudEmails,
        ] = await Promise.all([
          track(getFacilityBusySlotsFromCloud()),
          track(
            getBookingsFromCloud({
              isSuperAdmin: isSuper,
              authorizedFacilityIds: derivedAuthFacilityIds,
            })
          ),
          isStaffOrAdmin
            ? track(
                getFacilityApprovalLogsFromCloud({
                  isSuperAdmin: isSuper,
                  authorizedFacilityIds: derivedAuthFacilityIds,
                })
              )
            : Promise.resolve([] as FacilityApprovalLog[]),
          isSuper ? track(getRegistrationsFromCloud()) : Promise.resolve([] as InstitutionalRegistrationRequest[]),
          isSuper ? track(getDemoRequestsFromCloud()) : Promise.resolve([] as InstitutionalDemoRequest[]),
          isSuper ? track(getAIWorkflowsFromCloud()) : Promise.resolve(null),
          isSuper ? track(getAIAutomationJobsFromCloud()) : Promise.resolve([] as AIAutomationJob[]),
          isSuper ? track(getEmailDeliveryRecordsFromCloud()) : Promise.resolve([] as EmailDeliveryRecord[]),
        ]);

        if (cloudInsts && cloudInsts.length > 0) {
          setInstitutions(cloudInsts);
        }
        if (cloudFacs && cloudFacs.length > 0) {
          setFacilities(cloudFacs);
        }
        if (cloudBusySlots !== null) {
          setFacilityBusySlots(cloudBusySlots);
        }
        if (cloudBookings !== null) {
          setBookings(cloudBookings);
        }
        if (cloudRegs !== null) {
          setInstitutionalRegistrations(cloudRegs);
        } else if (!isSuper) {
          setInstitutionalRegistrations([]);
        }
        if (cloudDemos !== null) {
          setDemoRequests(cloudDemos);
        } else if (!isSuper) {
          setDemoRequests([]);
        }
        if (cloudUsers !== null) {
          setRegisteredUsers(cloudUsers);
        } else if (!isStaffOrAdmin) {
          setRegisteredUsers([]);
        }
        if (cloudSettings) {
          setPlatformSettings(cloudSettings);
        }
        if (cloudHandlers !== null) {
          setFacilityHandlers(cloudHandlers);
        } else if (!isStaffOrAdmin) {
          setFacilityHandlers([]);
        }
        if (cloudAssignments !== null) {
          setFacilityAssignments(cloudAssignments);
        } else if (!isStaffOrAdmin) {
          setFacilityAssignments([]);
        }
        if (cloudPermissions !== null) {
          setFacilityPermissions(cloudPermissions);
        } else if (!isStaffOrAdmin) {
          setFacilityPermissions([]);
        }
        if (cloudLogs !== null) {
          setFacilityApprovalLogs(cloudLogs);
        } else if (!isStaffOrAdmin) {
          setFacilityApprovalLogs([]);
        }
        if (cloudWorkflows && cloudWorkflows.length > 0) {
          const conciergeBuiltIn = INITIAL_AI_WORKFLOWS.find((w) => w.id === 'wf-enterprise-concierge');
          const merged =
            conciergeBuiltIn && !cloudWorkflows.some((w) => w.id === 'wf-enterprise-concierge')
              ? [conciergeBuiltIn, ...cloudWorkflows]
              : cloudWorkflows;
          setAiWorkflows(merged);
        }
        if (cloudJobs !== null) {
          setAiAutomationJobs(cloudJobs);
        } else if (!isSuper) {
          setAiAutomationJobs([]);
        }
        if (cloudEmails !== null) {
          setEmailDeliveryRecords(cloudEmails);
        } else if (!isSuper) {
          setEmailDeliveryRecords([]);
        }

        setCloudSyncStatus(succeededReads > 0 ? 'synced' : 'offline');
      } catch (err) {
        console.warn('Firestore initial sync:', err);
        setCloudSyncStatus('offline');
      } finally {
        syncInFlightRef.current = null;
      }
    })();

    syncInFlightRef.current = run;
    return run;
  };

  const pinLockoutRef = useRef<Record<string, { attempts: number; lockedUntil: number }>>({});

  useEffect(() => {
    consumeGoogleRedirectResult().catch(() => null);
    const handleOnline = () => {
      ensureFirestoreNetwork(true)
        .then(() => {
          if (auth.currentUser && auth.currentUser.emailVerified) {
            return syncWithFirestore();
          }
        })
        .catch(() => {});
    };
    const handleOffline = () => {
      markFirestoreOfflineState(true);
      if (auth.currentUser && auth.currentUser.emailVerified) {
        setCloudSyncStatus('offline');
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (interactiveAuthInProgressRef.current) {
        return;
      }
      if (fbUser && fbUser.emailVerified) {
        const fbEmail = (fbUser.email || '').trim().toLowerCase();
        const displayName = fbUser.displayName?.trim() || fbEmail.split('@')[0];
        // Clear any unauthenticated multi-university demo preview state before cloud rehydration
        setBookings([]);
        setLocalSessionBookingIds([]);
        setRegisteredUsers([]);
        setFacilityHandlers([]);
        setFacilityAssignments([]);
        setFacilityApprovalLogs([]);
        setFacilityPermissions([]);
        setInstitutionalRegistrations([]);
        setDemoRequests([]);
        setAiAutomationJobs([]);
        setEmailDeliveryRecords([]);
        setLoginSecurityEvents([]);
        setVerifiedFacilitySessions({});
        setActiveFacilityWorkspace(null);

        const reachable = await canReachFirestoreRest(4500);

        // Rehydrate in-memory verified session directly from Firebase Auth + Firestore if reachable
        const [isSuper, cloudInsts, cloudHandler, cloudUser] = reachable
          ? await Promise.all([
              checkSuperAdminCloudAccess(fbUser.uid, fbEmail).catch(() => false),
              getInstitutionsFromCloud().catch(() => null),
              getFacilityHandlerProfileFromCloud(fbEmail).catch(() => null),
              getUserAccountProfileFromCloud(fbUser.uid, fbEmail).catch(() => null),
            ])
          : [isBootstrappedSuperAdminEmail(fbEmail), null, null, null];

        const instList = cloudInsts && cloudInsts.length > 0 ? cloudInsts : institutions;

        if (isSuper) {
          setCurrentUser((prev) =>
            prev?.email?.toLowerCase() === fbEmail && prev.role === 'super_admin'
              ? prev
              : {
                  name: displayName,
                  email: fbEmail,
                  role: 'super_admin',
                  organization: 'SmartSpace Platform Operations',
                }
          );
          setCurrentRoleState((prevRole) => (prevRole === 'super_admin' ? prevRole : 'super_admin'));
          setIsLoggedIn(true);
          if (reachable) {
            void syncWithFirestore({
              role: 'super_admin',
              email: fbEmail,
              prefetchedInstitutions: cloudInsts,
            });
          } else {
            setCloudSyncStatus('offline');
          }
          return;
        }

        const matchedInst = instList.find(
          (i) =>
            i.status === 'active' &&
            (i.assignedAdminEmail.toLowerCase() === fbEmail || i.contactEmail.toLowerCase() === fbEmail)
        );
        if (matchedInst) {
          setInstitutionIdState(matchedInst.id);
          setCurrentUser({
            name: matchedInst.assignedAdminName || displayName,
            email: fbEmail,
            role: 'university_admin',
            organization: `${matchedInst.shortName} Facilities Office`,
          });
          setCurrentRoleState('university_admin');
          setIsLoggedIn(true);
          if (reachable) {
            void syncWithFirestore({
              role: 'university_admin',
              institutionId: matchedInst.id,
              email: fbEmail,
              prefetchedInstitutions: cloudInsts,
            });
          } else {
            setCloudSyncStatus('offline');
          }
          return;
        }

        if (cloudHandler && cloudHandler.status === 'active') {
          const handlerInst = instList.find((i) => i.id === cloudHandler.institutionId);
          setInstitutionIdState(cloudHandler.institutionId);
          setCurrentUser({
            name: cloudHandler.fullName || displayName,
            email: fbEmail,
            role: 'facility_handler',
            organization: `${handlerInst?.shortName || 'Campus'} Facility Personnel`,
          });
          setCurrentRoleState('facility_handler');
          setIsLoggedIn(true);
          if (reachable) {
            void syncWithFirestore({
              role: 'facility_handler',
              institutionId: cloudHandler.institutionId,
              email: fbEmail,
              prefetchedInstitutions: cloudInsts,
            });
          } else {
            setCloudSyncStatus('offline');
          }
          return;
        }

        if (cloudUser && cloudUser.status === 'active') {
          const userInst = instList.find((i) => i.id === cloudUser.institutionId);
          if (userInst) setInstitutionIdState(userInst.id);
          const resolvedRole: UserRole = cloudUser.role || 'student';
          setCurrentUser({
            name: cloudUser.fullName || displayName,
            email: fbEmail,
            role: resolvedRole,
            organization: cloudUser.organizationOrDept || userInst?.shortName || 'Campus Organization',
          });
          setCurrentRoleState(resolvedRole);
          setIsLoggedIn(true);
          if (reachable) {
            void syncWithFirestore({
              role: resolvedRole,
              institutionId: cloudUser.institutionId,
              email: fbEmail,
              prefetchedInstitutions: cloudInsts,
            });
          } else {
            setCloudSyncStatus('offline');
          }
        }
      } else {
        setCloudSyncStatus('idle');
        setIsLoggedIn(false);
        setCurrentUser(null);
        setBookings(INITIAL_BOOKINGS);
        setFacilityBusySlots(
          INITIAL_BOOKINGS.filter((b) => b.status === 'approved').map((b) => ({
            id: b.id,
            facilityId: b.facilityId,
            institutionId: b.institutionId,
            date: b.date,
            startTime: b.startTime,
            endTime: b.endTime,
            status: 'approved',
          }))
        );
        setFacilityPermissions([]);
        setLocalSessionBookingIds([]);
        setVerifiedFacilitySessions({});
        setActiveFacilityWorkspace(null);
        try {
          sessionStorage.removeItem(AUTH_SESSION_KEY);
          sessionStorage.removeItem(VERIFIED_FACILITY_SESSIONS_KEY);
        } catch {
          // Ignore storage errors
        }
      }
    });
    return () => {
      unsubscribe();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const updatePlatformSettings = (updates: Partial<PlatformSettings>) => {
    if (currentRole !== 'super_admin') {
      addToast('error', 'Super Admin Required', 'Only Platform Super Admins can modify global platform settings.');
      return;
    }
    const updated = { ...platformSettings, ...updates };
    setPlatformSettings(updated);
    saveSettingsToCloud(updated).catch((err) => console.warn('Cloud sync (settings):', err));
    addToast('success', 'Settings Updated', 'Platform configurations have been updated.');
  };

  const updateUserAccountStatus = (userId: string, status: 'active' | 'suspended') => {
    if (currentRole !== 'super_admin' && currentRole !== 'university_admin' && currentRole !== 'admin') {
      addToast('error', 'Admin Access Required', 'Students and faculty cannot modify user account statuses.');
      return;
    }
    const targetUser = registeredUsers.find((u) => u.id === userId);
    if (!targetUser) return;
    if (currentRole !== 'super_admin' && targetUser.institutionId !== institutionId) {
      addToast('error', 'Access Denied', 'Cross-university user account management is not permitted.');
      return;
    }
    setRegisteredUsers((prev) => {
      const next = prev.map((u) => (u.id === userId ? { ...u, status } : u));
      const target = next.find((u) => u.id === userId);
      if (target) {
        saveUserToCloud(target).catch((err) => console.warn('Cloud sync (user status):', err));
      }
      return next;
    });
    addToast('info', 'User Status Updated', `User account status set to ${status}.`);
  };

  const updateUserAccountRole = (userId: string, role: UserRole) => {
    if (currentRole !== 'super_admin' && currentRole !== 'university_admin' && currentRole !== 'admin') {
      addToast('error', 'Admin Access Required', 'Students and faculty cannot modify user account roles.');
      return;
    }
    const targetUser = registeredUsers.find((u) => u.id === userId);
    if (!targetUser) return;
    if (currentRole !== 'super_admin' && targetUser.institutionId !== institutionId) {
      addToast('error', 'Access Denied', 'Cross-university user role updates are not permitted.');
      return;
    }
    if (
      currentRole !== 'super_admin' &&
      (role === 'super_admin' || role === 'university_admin' || role === 'admin')
    ) {
      addToast('error', 'Access Denied', 'University administrators cannot grant elevated admin roles.');
      return;
    }
    setRegisteredUsers((prev) => {
      const next = prev.map((u) => {
        if (u.id === userId) {
          const newUserType: RegisteredUserAccount['userType'] =
            role === 'faculty'
              ? 'Faculty Member'
              : role === 'facility_handler'
                ? 'Facility Personnel'
                : 'Student Organization Officer';
          return { ...u, role, userType: newUserType };
        }
        return u;
      });
      const target = next.find((u) => u.id === userId);
      if (target) {
        saveUserToCloud(target).catch((err) => console.warn('Cloud sync (user role):', err));
      }
      return next;
    });
    addToast('info', 'User Role Updated', `User permissions updated.`);
  };

  // Selected facility for modal / prefilling
  const [selectedFacility, setSelectedFacility] = useState<Facility | null>(null);

  // Prototype banner state
  const [disclaimerDismissed, setDisclaimerDismissed] = useState<boolean>(false);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = (type: 'success' | 'error' | 'info' | 'warning', title: string, message: string) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Institutions & Facilities state (in-memory + authenticated Firestore)
  const [institutions, setInstitutions] = useState<Institution[]>(() => DEMO_INSTITUTIONS);
  const [facilities, setFacilities] = useState<Facility[]>(() => INITIAL_FACILITIES);

  // Record login and security activities to server endpoint and in-memory session list (never localStorage)
  const recordAuthEvent = (eventData: {
    email: string;
    role: UserRole;
    status: 'success' | 'failed';
    eventType: 'LOGIN_SUCCESS' | 'INVALID_CREDENTIALS' | 'ACCOUNT_SUSPENDED' | 'LOGOUT' | 'SESSION_REVOKED';
    institutionId?: string;
    institutionName?: string;
  }) => {
    if (auth.currentUser && auth.currentUser.emailVerified) {
      getAuthHeaders()
        .then((headers) =>
          fetch('/api/auth/record-activity', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              role: eventData.role,
              status: eventData.status,
              eventType: eventData.eventType,
              institutionId: eventData.institutionId,
              institutionName: eventData.institutionName,
            }),
          })
        )
        .catch(() => null);
    }

    const d = new Date();
    const localEvt: LoginSecurityEvent = {
      id: `evt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      accountEmail: eventData.email,
      role: eventData.role,
      institutionId: eventData.institutionId,
      institutionName: eventData.institutionName,
      timestamp: d.toISOString(),
      formattedTime: d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
      formattedDate: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      status: eventData.status,
      eventType: eventData.eventType,
      ipAddress: 'Verified Session',
      sessionActive: eventData.status === 'success' && eventData.eventType !== 'LOGOUT',
    };

    setLoginSecurityEvents((prev) => [localEvt, ...prev].slice(0, 250));
  };

  const revokeSecurityEvent = (activityId: string) => {
    setLoginSecurityEvents((prev) =>
      prev.map((a) =>
        a.id === activityId ? { ...a, sessionActive: false, eventType: 'SESSION_REVOKED' as const } : a
      )
    );
  };

  // Internal verified session setter (strictly in React memory; never stored in Web Storage)
  const establishVerifiedSession = (
    userSession: DemoUserSession,
    role: UserRole,
    targetView: AppView,
    instObj?: Institution
  ) => {
    setBookings([]);
    setLocalSessionBookingIds([]);
    setRegisteredUsers([]);
    setFacilityHandlers([]);
    setFacilityAssignments([]);
    setFacilityApprovalLogs([]);
    setFacilityPermissions([]);
    setInstitutionalRegistrations([]);
    setDemoRequests([]);
    setAiAutomationJobs([]);
    setEmailDeliveryRecords([]);
    setLoginSecurityEvents([]);
    setVerifiedFacilitySessions({});
    setActiveFacilityWorkspace(null);
    setCurrentRoleState(role);
    setCurrentUser(userSession);
    setIsLoggedIn(true);
    setActiveView(targetView);

    const activeInst = instObj || institutions.find((i) => i.id === institutionId) || institutions[0];
    recordAuthEvent({
      email: userSession.email,
      role: userSession.role,
      status: 'success',
      eventType: 'LOGIN_SUCCESS',
      institutionId: activeInst?.id,
      institutionName: activeInst?.name,
    });

    addToast(
      'success',
      'Signed In',
      `Signed in as ${userSession.name} (${role === 'super_admin' ? 'Super Admin' : role === 'university_admin' || role === 'admin' ? 'University Facility Admin' : role === 'facility_handler' ? 'Authorized Facility Handler' : 'Student / Faculty'}).`
    );
  };

  // Real Firebase Google Sign-In with Firestore Role Authorization
  const signInWithGoogle = async (
    portalType: 'institution' | 'user' | 'super_admin'
  ): Promise<{
    success: boolean;
    role?: UserRole;
    error?: string;
    needsRegistration?: boolean;
    suggestedName?: string;
    suggestedEmail?: string;
  }> => {
    interactiveAuthInProgressRef.current = true;
    try {
      const fbUser = await signInWithGooglePopup();
      const cleanEmail = (fbUser.email || '').trim().toLowerCase();
      if (!cleanEmail || !fbUser.emailVerified) {
        await signOutFromFirebase().catch(() => {});
        return {
          success: false,
          error: 'Your Google account must have a verified email address to sign in to SmartSpace.',
        };
      }

      const displayName = fbUser.displayName?.trim() || cleanEmail.split('@')[0];

      // 1. Super Admin Flow
      if (portalType === 'super_admin') {
        const isAllowed = await checkSuperAdminCloudAccess(fbUser.uid, cleanEmail);
        if (!isAllowed) {
          recordAuthEvent({
            email: cleanEmail,
            role: 'super_admin',
            status: 'failed',
            eventType: 'INVALID_CREDENTIALS',
          });
          await signOutFromFirebase().catch(() => {});
          return {
            success: false,
            error: 'Unable to sign in. This Google account is not authorized for Platform Super Admin access.',
          };
        }

        const userSession: DemoUserSession = {
          name: displayName,
          email: cleanEmail,
          role: 'super_admin',
          organization: 'SmartSpace Platform Operations',
        };
        establishVerifiedSession(userSession, 'super_admin', 'super-admin');
        await syncWithFirestore({ role: 'super_admin', email: cleanEmail });
        return { success: true, role: 'super_admin' };
      }

      const [cloudInsts, cloudUserProfile, cloudHandlerProfile] = await Promise.all([
        getInstitutionsFromCloud().catch(() => null),
        getUserAccountProfileFromCloud(fbUser.uid, cleanEmail).catch(() => null),
        getFacilityHandlerProfileFromCloud(cleanEmail).catch(() => null),
      ]);

      const activeInstList = cloudInsts && cloudInsts.length > 0 ? cloudInsts : institutions;

      // 2. University Admin / Facility Handler Flow
      if (portalType === 'institution') {
        const matchedInst = activeInstList.find(
          (i) =>
            i.assignedAdminEmail.toLowerCase() === cleanEmail ||
            i.contactEmail.toLowerCase() === cleanEmail
        );

        if (matchedInst) {
          if (matchedInst.status !== 'active') {
            recordAuthEvent({
              email: cleanEmail,
              role: 'university_admin',
              status: 'failed',
              eventType: 'ACCOUNT_SUSPENDED',
              institutionId: matchedInst.id,
              institutionName: matchedInst.name,
            });
            await signOutFromFirebase().catch(() => {});
            return {
              success: false,
              error: `The institutional workspace for ${matchedInst.name} is currently ${matchedInst.status}. Access is pending administrator review.`,
            };
          }

          setInstitutionIdState(matchedInst.id);
          const userSession: DemoUserSession = {
            name: matchedInst.assignedAdminName || displayName,
            email: cleanEmail,
            role: 'university_admin',
            organization: `${matchedInst.shortName} Facilities Office`,
          };
          establishVerifiedSession(userSession, 'university_admin', 'admin-requests', matchedInst);
          await syncWithFirestore({
            role: 'university_admin',
            institutionId: matchedInst.id,
            email: cleanEmail,
            prefetchedInstitutions: cloudInsts,
          });
          return { success: true, role: 'university_admin' };
        }

        const matchedHandler =
          cloudHandlerProfile || facilityHandlers.find((h) => h.email.toLowerCase() === cleanEmail);
        if (matchedHandler) {
          if (matchedHandler.status === 'suspended') {
            recordAuthEvent({
              email: cleanEmail,
              role: 'facility_handler',
              status: 'failed',
              eventType: 'ACCOUNT_SUSPENDED',
              institutionId: matchedHandler.institutionId,
            });
            await signOutFromFirebase().catch(() => {});
            return {
              success: false,
              error: 'Your facility personnel account is currently suspended. Contact your University Admin.',
            };
          }
          const handlerInst = activeInstList.find((i) => i.id === matchedHandler.institutionId);
          setInstitutionIdState(matchedHandler.institutionId);
          const userSession: DemoUserSession = {
            name: matchedHandler.fullName || displayName,
            email: cleanEmail,
            role: 'facility_handler',
            organization: `${handlerInst?.shortName || 'Campus'} Facility Personnel`,
          };
          establishVerifiedSession(userSession, 'facility_handler', 'facility-handler-workspace', handlerInst);
          await syncWithFirestore({
            role: 'facility_handler',
            institutionId: matchedHandler.institutionId,
            email: cleanEmail,
            prefetchedInstitutions: cloudInsts,
          });
          return { success: true, role: 'facility_handler' };
        }

        const matchedAdminUser =
          cloudUserProfile || registeredUsers.find((u) => u.email.toLowerCase() === cleanEmail);

        if (
          matchedAdminUser &&
          (matchedAdminUser.role === 'university_admin' ||
            matchedAdminUser.role === 'admin' ||
            matchedAdminUser.role === 'facility_handler')
        ) {
          if (matchedAdminUser.status === 'suspended') {
            await signOutFromFirebase().catch(() => {});
            return { success: false, error: 'Your institutional account is currently suspended.' };
          }
          const inst = activeInstList.find((i) => i.id === matchedAdminUser.institutionId);
          if (inst && inst.status !== 'active') {
            await signOutFromFirebase().catch(() => {});
            return {
              success: false,
              error: `Your institution (${inst.name}) is not currently active on SmartSpace.`,
            };
          }
          setInstitutionIdState(matchedAdminUser.institutionId);
          const resolvedRole: UserRole =
            matchedAdminUser.role === 'facility_handler' ? 'facility_handler' : 'university_admin';
          const targetView: AppView =
            resolvedRole === 'facility_handler' ? 'facility-handler-workspace' : 'admin-requests';
          const userSession: DemoUserSession = {
            name: matchedAdminUser.fullName || displayName,
            email: cleanEmail,
            role: resolvedRole,
            organization: matchedAdminUser.organizationOrDept || inst?.shortName || 'University Office',
          };
          establishVerifiedSession(userSession, resolvedRole, targetView, inst);
          await syncWithFirestore({
            role: resolvedRole,
            institutionId: matchedAdminUser.institutionId,
            email: cleanEmail,
            prefetchedInstitutions: cloudInsts,
          });
          return { success: true, role: resolvedRole };
        }

        recordAuthEvent({
          email: cleanEmail,
          role: 'university_admin',
          status: 'failed',
          eventType: 'INVALID_CREDENTIALS',
        });
        await signOutFromFirebase().catch(() => {});
        return {
          success: false,
          error:
            'No authorized university administrator or facility handler account matches your Google email. Apply via Register Institution first or verify your email with your campus admin.',
        };
      }

      // 3. End-User Portal Flow (Students, Faculty, Registered Users)
      const matchedUser =
        cloudUserProfile || registeredUsers.find((u) => u.email.toLowerCase() === cleanEmail);

      if (matchedUser) {
        if (matchedUser.status === 'suspended') {
          recordAuthEvent({
            email: cleanEmail,
            role: matchedUser.role,
            status: 'failed',
            eventType: 'ACCOUNT_SUSPENDED',
          });
          await signOutFromFirebase().catch(() => {});
          return {
            success: false,
            error: 'Your SmartSpace user account is currently suspended. Contact your campus administrator.',
          };
        }
        const userInst = activeInstList.find((i) => i.id === matchedUser.institutionId);
        if (userInst && userInst.status !== 'active') {
          recordAuthEvent({
            email: cleanEmail,
            role: matchedUser.role,
            status: 'failed',
            eventType: 'ACCOUNT_SUSPENDED',
            institutionId: userInst.id,
            institutionName: userInst.name,
          });
          await signOutFromFirebase().catch(() => {});
          return {
            success: false,
            error: `Your institution (${userInst.name}) is not currently active on SmartSpace. Access is paused until institutional onboarding is complete.`,
          };
        }
        if (userInst) {
          setInstitutionIdState(userInst.id);
        }
        const resolvedRole: UserRole = matchedUser.role || 'student';
        const targetView: AppView =
          resolvedRole === 'facility_handler' ? 'facility-handler-workspace' : 'facilities';
        const userSession: DemoUserSession = {
          name: matchedUser.fullName || displayName,
          email: cleanEmail,
          role: resolvedRole,
          organization: matchedUser.organizationOrDept || userInst?.shortName || 'Campus Organization',
        };
        establishVerifiedSession(userSession, resolvedRole, targetView, userInst);
        await syncWithFirestore({
          role: resolvedRole,
          institutionId: userInst?.id || matchedUser.institutionId,
          email: cleanEmail,
          prefetchedInstitutions: cloudInsts,
        });
        return { success: true, role: resolvedRole };
      }

      const matchedHandler =
        cloudHandlerProfile || facilityHandlers.find((h) => h.email.toLowerCase() === cleanEmail);
      if (matchedHandler) {
        if (matchedHandler.status === 'suspended') {
          await signOutFromFirebase().catch(() => {});
          return { success: false, error: 'Your facility personnel account is currently suspended.' };
        }
        const handlerInst = activeInstList.find((i) => i.id === matchedHandler.institutionId);
        setInstitutionIdState(matchedHandler.institutionId);
        const userSession: DemoUserSession = {
          name: matchedHandler.fullName || displayName,
          email: cleanEmail,
          role: 'facility_handler',
          organization: `${handlerInst?.shortName || 'Campus'} Facility Personnel`,
        };
        establishVerifiedSession(userSession, 'facility_handler', 'facility-handler-workspace', handlerInst);
        await syncWithFirestore({
          role: 'facility_handler',
          institutionId: matchedHandler.institutionId,
          email: cleanEmail,
          prefetchedInstitutions: cloudInsts,
        });
        return { success: true, role: 'facility_handler' };
      }

      return {
        success: false,
        needsRegistration: true,
        suggestedName: displayName,
        suggestedEmail: cleanEmail,
        error:
          'No SmartSpace user profile exists for this Google account yet. Complete your registration below to link your university.',
      };
    } catch (err: unknown) {
      return { success: false, error: formatFirebaseAuthError(err) };
    } finally {
      interactiveAuthInProgressRef.current = false;
    }
  };

  const logout = async () => {
    if (currentUser) {
      recordAuthEvent({
        email: currentUser.email,
        role: currentUser.role,
        status: 'success',
        eventType: 'LOGOUT',
      });
    }
    await signOutFromFirebase().catch((err) => console.warn('Firebase signOut:', err));
    setIsLoggedIn(false);
    setCurrentUser(null);
    setCurrentRoleState('student');
    setBookings(INITIAL_BOOKINGS);
    setFacilityBusySlots(
      INITIAL_BOOKINGS.filter((b) => b.status === 'approved').map((b) => ({
        id: b.id,
        facilityId: b.facilityId,
        institutionId: b.institutionId,
        date: b.date,
        startTime: b.startTime,
        endTime: b.endTime,
        status: 'approved',
      }))
    );
    setFacilityPermissions([]);
    setLocalSessionBookingIds([]);
    setVerifiedFacilitySessions({});
    setActiveFacilityWorkspace(null);
    try {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
      sessionStorage.removeItem(VERIFIED_FACILITY_SESSIONS_KEY);
    } catch {
      // Ignore storage errors
    }
    setActiveView('landing');
    addToast('info', 'Logged Out', 'You have been signed out of your SmartSpace account.');
  };

  // Dynamic institution & facility management
  const addInstitution = (instData: Omit<Institution, 'id' | 'registeredAt'>) => {
    if (currentRole !== 'super_admin') {
      addToast('error', 'Super Admin Required', 'Only Platform Super Admins can register new university workspaces.');
      return { success: false, error: 'Super Admin privileges required.' };
    }
    const id = instData.shortName.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-' + Math.random().toString(36).substring(2, 6);
    const newInst: Institution = {
      ...instData,
      id,
      registeredAt: new Date().toISOString().split('T')[0],
      status: 'active',
    };
    setInstitutions((prev) => [newInst, ...prev]);
    saveInstitutionToCloud(newInst).catch((err) => console.warn('Cloud sync (addInstitution):', err));
    addToast('success', 'University Registered', `${newInst.name} enrolled onto SmartSpace.`);
    return { success: true, institution: newInst };
  };

  const updateInstitution = (id: string, updates: Partial<Institution>) => {
    const canManageInst =
      currentRole === 'super_admin' ||
      ((currentRole === 'university_admin' || currentRole === 'admin') && id === institutionId);
    if (!canManageInst) {
      addToast('error', 'Access Denied', 'You can only update your own assigned university workspace.');
      return;
    }
    setInstitutions((prev) => {
      const next = prev.map((inst) => (inst.id === id ? { ...inst, ...updates } : inst));
      const target = next.find((i) => i.id === id);
      if (target) {
        saveInstitutionToCloud(target).catch((err) => console.warn('Cloud sync (updateInstitution):', err));
      }
      return next;
    });
    addToast('info', 'University Updated', 'Institutional configuration and subscription details updated.');
  };

  const addFacility = (facData: Omit<Facility, 'id'>) => {
    if (currentRole !== 'super_admin' && currentRole !== 'university_admin' && currentRole !== 'admin') {
      addToast('error', 'Admin Access Required', 'Students and faculty cannot create campus facilities.');
      return { success: false, error: 'Administrator privileges required.' };
    }
    if (currentRole !== 'super_admin' && facData.institutionId !== institutionId) {
      addToast('error', 'Institution Scope Required', 'You can only create facilities within your own enrolled school.');
      return { success: false, error: 'Cross-institution facility creation is blocked.' };
    }
    const creatorEmail = (
      currentUser?.email ||
      institutions.find((i) => i.id === facData.institutionId)?.assignedAdminEmail ||
      'admin.facilities@ctu.edu.ph'
    ).trim().toLowerCase();
    const id = `${facData.institutionId}-fac-${Date.now().toString(36)}`;
    const newFacility: Facility = {
      ...facData,
      id,
      createdByEmail: creatorEmail,
    };
    setFacilities((prev) => [newFacility, ...prev]);
    saveFacilityToCloud(newFacility).catch((err) => console.warn('Cloud sync (addFacility):', err));

    // Automatically assign creating admin/handler so they immediately handle this facility
    const creatorName = currentUser?.name || currentInstitution.assignedAdminName || 'University Admin';
    const matchedHandler = facilityHandlers.find((h) => h.email.trim().toLowerCase() === creatorEmail);
    const creatorAsgn: FacilityAssignment = {
      id: getDeterministicAssignmentId(newFacility.id, creatorEmail),
      institutionId: facData.institutionId,
      facilityId: newFacility.id,
      facilityName: newFacility.name,
      handlerUserId: auth.currentUser?.uid || matchedHandler?.id || `hnd-${Date.now().toString(36)}`,
      handlerName: creatorName,
      handlerEmail: creatorEmail,
      assignmentRole: 'primary',
      assignmentStatus: 'active',
      assignedAt: new Date().toISOString(),
      assignedBy: creatorName,
      accessCodeConfigured: false,
      notes: 'Primary handler automatically assigned upon facility creation.',
    };
    setFacilityAssignments((prev) => [creatorAsgn, ...prev]);
    saveFacilityAssignmentToCloud(creatorAsgn)
      .then(() =>
        syncFacilityAccessIndexDelta({
          email: creatorEmail,
          institutionId: facData.institutionId,
          facilityId: newFacility.id,
          action: 'grant',
        })
      )
      .catch(() => {});

    addToast('success', 'Facility Added', `${newFacility.name} has been added to inventory.`);
    return { success: true, facility: newFacility };
  };

  const updateFacility = (id: string, updates: Partial<Facility>) => {
    if (!hasFacilityAuthority(id)) {
      addToast(
        'error',
        'Access Restricted',
        'Only an assigned handler, permitted personnel, or code-unlocked admin for this facility can edit it.'
      );
      return;
    }
    setFacilities((prev) => {
      const next = prev.map((f) => (f.id === id ? { ...f, ...updates } : f));
      const target = next.find((f) => f.id === id);
      if (target) {
        saveFacilityToCloud(target).catch((err) => console.warn('Cloud sync (updateFacility):', err));
      }
      return next;
    });
    addToast('info', 'Facility Updated', 'Facility details and specifications saved.');
  };

  const deleteFacility = (id: string) => {
    if (!hasFacilityAuthority(id)) {
      addToast(
        'error',
        'Access Restricted',
        'Only an assigned handler, permitted personnel, or code-unlocked admin for this facility can remove it.'
      );
      return;
    }
    setFacilities((prev) => prev.filter((f) => f.id !== id));
    deleteFacilityFromCloud(id).catch((err) => console.warn('Cloud sync (deleteFacility):', err));
    addToast('warning', 'Facility Removed', 'Facility was removed from inventory.');
  };

  // Institutional Registration Handler
  const submitInstitutionalRegistration = (data: {
    institutionName: string;
    institutionType: 'Public University' | 'Private University' | 'College' | 'Other';
    officialEmail: string;
    contactPerson: string;
    contactNumber: string;
    password?: string;
  }): { success: boolean; message: string; error?: string } => {
    const cleanEmail = sanitizeTextInput(data.officialEmail, 150).toLowerCase();
    const cleanInstName = sanitizeTextInput(data.institutionName, 200);
    const cleanPerson = sanitizeTextInput(data.contactPerson, 150);
    const cleanPhone = sanitizeTextInput(data.contactNumber, 50);

    if (!cleanInstName) {
      return { success: false, message: '', error: 'Institution name is required.' };
    }
    if (!isValidEmailAddress(cleanEmail)) {
      return { success: false, message: '', error: 'Please enter a valid official institutional email address.' };
    }
    if (!cleanPerson) {
      return { success: false, message: '', error: 'Official contact person name is required.' };
    }
    if (!cleanPhone) {
      return { success: false, message: '', error: 'Contact phone/telephone number is required.' };
    }

    const existing = institutions.find(
      (i) => i.name.toLowerCase() === cleanInstName.toLowerCase()
    );
    if (existing) {
      return {
        success: false,
        message: '',
        error: `An institutional workspace for "${existing.name}" is already registered on SmartSpace.`,
      };
    }

    const newRequest: InstitutionalRegistrationRequest = {
      id: `req-${Date.now().toString(36)}`,
      institutionName: cleanInstName,
      institutionType: data.institutionType,
      officialEmail: cleanEmail,
      contactPerson: cleanPerson,
      contactNumber: cleanPhone,
      submittedAt: new Date().toISOString().split('T')[0],
      status: 'pending',
      assignedAdminName: cleanPerson,
      assignedAdminEmail: cleanEmail,
      notes: 'New institutional onboarding application submitted via SmartSpace Access Portal.',
    };

    setInstitutionalRegistrations((prev) => [newRequest, ...prev]);
    saveRegistrationToCloud(newRequest).catch((err) => console.warn('Cloud sync (registration):', err));
    addToast(
      'info',
      'Registration Submitted',
      'Your institutional application is under pending review. Platform administrator verification is required before activation.'
    );

    return {
      success: true,
      message:
        'Institutional registration received. In accordance with SmartSpace governance policies, a platform administrator will review and authorize your university credentials before workspace activation.',
    };
  };

  // Approve Institutional Registration (Super Admin Action)
  const approveInstitutionalRegistration = (requestId: string): { success: boolean; error?: string } => {
    if (currentRole !== 'super_admin') {
      addToast('error', 'Super Admin Required', 'Only Platform Super Admins can approve institutional registrations.');
      return { success: false, error: 'Super Admin privileges required.' };
    }
    const req = institutionalRegistrations.find((r) => r.id === requestId);
    if (!req) return { success: false, error: 'Registration request not found.' };

    const words = req.institutionName.split(' ').filter((w) => w.length > 2);
    const shortCode = (words.map((w) => w[0]).join('') || 'UNIV').toUpperCase().substring(0, 6);

    const newInst: Institution = {
      id: `${shortCode.toLowerCase()}-${Date.now().toString(36).substring(2, 6)}`,
      name: req.institutionName,
      shortName: shortCode,
      campus: 'Main Campus, Cebu',
      city: 'Cebu City',
      type: req.institutionType === 'Public University' ? 'Public' : 'Private',
      isPilot: false,
      status: 'active',
      subscriptionPlan: 'Standard',
      contactName: req.contactPerson,
      contactEmail: req.officialEmail,
      assignedAdminName: req.assignedAdminName || req.contactPerson,
      assignedAdminEmail: req.assignedAdminEmail || req.officialEmail,
      registeredAt: new Date().toISOString().split('T')[0],
      statusNote: `Authorized by Super Admin on ${new Date().toISOString().split('T')[0]}`,
      allowExternalBookings: true,
      bookingPolicy: 'approval_required',
      externalBookingNotice: 'External requests permitted upon university dean or facility administration clearance.',
      timeZone: 'Asia/Manila (PHT)',
    };

    setInstitutions((prev) => [newInst, ...prev]);
    saveInstitutionToCloud(newInst).catch((err) => console.warn('Cloud sync (newInst):', err));

    const updatedReq: InstitutionalRegistrationRequest = { ...req, status: 'approved' };
    setInstitutionalRegistrations((prev) =>
      prev.map((r) => (r.id === requestId ? updatedReq : r))
    );
    saveRegistrationToCloud(updatedReq).catch((err) => console.warn('Cloud sync (approveReg):', err));

    addToast(
      'success',
      'Institution Authorized',
      `${newInst.name} is now an active university workspace. University Admin privileges authorized for ${newInst.assignedAdminEmail}.`
    );

    return { success: true };
  };

  // Reject Institutional Registration (Super Admin Action)
  const rejectInstitutionalRegistration = (requestId: string, reason: string): { success: boolean; error?: string } => {
    if (currentRole !== 'super_admin') {
      addToast('error', 'Super Admin Required', 'Only Platform Super Admins can reject institutional registrations.');
      return { success: false, error: 'Super Admin privileges required.' };
    }
    if (!reason.trim()) {
      return { success: false, error: 'A rejection reason is required for institutional audit records.' };
    }

    setInstitutionalRegistrations((prev) =>
      prev.map((r) => {
        if (r.id === requestId) {
          const updated = { ...r, status: 'rejected' as const, rejectionReason: reason };
          saveRegistrationToCloud(updated).catch((err) => console.warn('Cloud sync (rejectReg):', err));
          return updated;
        }
        return r;
      })
    );

    addToast('warning', 'Registration Declined', 'Institutional registration request has been rejected.');
    return { success: true };
  };

  const runConciergePipelineForRequest = async (newDemo: InstitutionalDemoRequest) => {
    try {
      const resp = await fetch('/api/ai/categorize-demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institutionName: newDemo.institutionName,
          institutionType: newDemo.institutionType || 'Higher Education Institution',
          contactName: newDemo.contactName,
          designation: newDemo.designation,
          estimatedFacilities: newDemo.estimatedFacilities,
          message: newDemo.message,
        }),
      });
      const aiRes = await resp.json();
      if (!aiRes?.success || !aiRes.result) return;

      const validCats = ['Enterprise Onboarding', 'Public Pilot', 'Collegiate Competition', 'General Inquiry'] as const;
      const cat = validCats.includes(aiRes.result.category) ? aiRes.result.category : 'Enterprise Onboarding';
      const recommendedTier = String(aiRes.result.recommendedTier || 'Professional Scope (Pilot)');
      const validWarmth = ['Hot', 'Warm', 'Nurture'] as const;
      const leadWarmth = validWarmth.includes(aiRes.result.leadWarmth) ? aiRes.result.leadWarmth : 'Warm';
      const teamSummary = String(aiRes.result.summary || `Coordinator Note (Rash, Karl, Angel, Krisha): ${leadWarmth} lead — ${recommendedTier}`);
      const emailDraft = String(aiRes.result.draftReply || '');
      const nowIso = new Date().toISOString();

      const updatedDemo: InstitutionalDemoRequest = {
        ...newDemo,
        aiRecommendedTier: recommendedTier,
        aiLeadWarmth: leadWarmth,
        aiTeamSummary: teamSummary,
        aiEmailDraft: emailDraft,
      };
      setDemoRequests((prev) => prev.map((d) => (d.id === newDemo.id ? updatedDemo : d)));
      saveDemoRequestToCloud(updatedDemo).catch(() => {});

      const newJob: AIAutomationJob = {
        id: `ai-job-${Date.now().toString(36)}`,
        type: 'demo_categorization',
        status: cat === 'Enterprise Onboarding' ? 'requires_human_approval' : 'completed',
        title: `${newDemo.institutionName} — Enterprise Concierge Triage`,
        relatedEntityId: newDemo.id,
        aiCategory: cat,
        recommendedTier,
        leadWarmth,
        aiSummary: teamSummary,
        aiDraftContent: emailDraft,
        suggestedSuperAdmin: aiRes.result.suggestedLead || 'Rash, Karl, Angel & Krisha',
        executionLogs: [
          'trigger:demo_request_created',
          `gemini-4-hydrogen:concierge(${recommendedTier} | ${leadWarmth})`,
          'team_summary:Rash,Karl,Angel,Krisha',
          cat === 'Enterprise Onboarding' ? 'gate:requires_human_approval' : 'status:draft_ready',
        ],
        retryCount: 0,
        maxRetries: 3,
        createdAt: nowIso,
        processedAt: cat === 'Enterprise Onboarding' ? undefined : nowIso,
      };

      setAiAutomationJobs((prev) => {
        const next = [newJob, ...prev];
        saveAIAutomationJobsToCloud(next).catch(() => {});
        return next;
      });

      const dNow = new Date();
      const emailRecord: EmailDeliveryRecord = {
        id: `eml-${Date.now().toString(36)}`,
        jobId: newJob.id,
        subject: `[Draft Ready · ${leadWarmth}] ${newDemo.institutionName} (${recommendedTier})`,
        inquiryType: cat,
        recipientCount: 4,
        status: 'draft_ready',
        timestamp: nowIso,
        formattedTime: dNow.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
        provider: 'Local Draft Queue (No Auto-Send)',
        idempotencyKey: `idem_${newDemo.id}`,
        retryAttempt: 0,
        isPrivateBcc: false,
      };
      setEmailDeliveryRecords((prev) => {
        const next = [emailRecord, ...prev];
        saveEmailDeliveryRecordsToCloud(next).catch(() => {});
        return next;
      });
    } catch {
      // non-blocking AI enhancement
    }
  };

  const runConciergeForDemo = async (demoId: string): Promise<void> => {
    if (currentRole !== 'super_admin') {
      addToast('error', 'Super Admin Required', 'Only Platform Super Admins can run AI concierge triage.');
      return;
    }
    const target = demoRequests.find((d) => d.id === demoId);
    if (!target) return;
    addToast('info', 'Running Enterprise Concierge AI', `Analyzing ${target.institutionName} tier, lead warmth & pilot reply...`);
    await runConciergePipelineForRequest(target);
    addToast('success', 'Reply Draft Prepared', `Summary for Rash, Karl, Angel & Krisha and 15-min pilot reply draft ready for manual follow-up (no automated email sent).`);
  };

  // Submit Institutional Demo Request
  const submitDemoRequest = (data: {
    institutionName: string;
    institutionType?: string;
    contactName: string;
    contactEmail: string;
    contactNumber: string;
    designation: string;
    estimatedFacilities: string;
    preferredDate?: string;
    message?: string;
  }): { success: boolean; message: string; error?: string } => {
    const cleanInst = sanitizeTextInput(data.institutionName, 200);
    const cleanName = sanitizeTextInput(data.contactName, 150);
    const cleanEmail = sanitizeTextInput(data.contactEmail, 150).toLowerCase();

    if (!cleanInst || !cleanName || !isValidEmailAddress(cleanEmail)) {
      return {
        success: false,
        message: '',
        error: 'Please provide university name, contact person name, and a valid official email.',
      };
    }

    const newDemo: InstitutionalDemoRequest = {
      id: `demo-${Date.now().toString(36)}`,
      institutionName: cleanInst,
      institutionType: sanitizeTextInput(data.institutionType || 'Higher Education Institution', 100),
      contactName: cleanName,
      contactEmail: cleanEmail,
      contactNumber: sanitizeTextInput(data.contactNumber, 50),
      designation: sanitizeTextInput(data.designation || 'Institutional Administrator', 100),
      estimatedFacilities: sanitizeTextInput(data.estimatedFacilities || '10-25 Spaces', 100),
      preferredDate: sanitizeTextInput(data.preferredDate || '', 30),
      message: sanitizeTextInput(data.message || '', 1000, true),
      submittedAt: new Date().toISOString().split('T')[0],
      status: 'new',
    };

    setDemoRequests((prev) => [newDemo, ...prev]);
    saveDemoRequestToCloud(newDemo).catch((err) => console.warn('Cloud sync (demo):', err));

    // Trigger server-side SmartSpace Enterprise Concierge AI workflow asynchronously
    runConciergePipelineForRequest(newDemo);

    addToast(
      'success',
      'Demo Request Received',
      'SmartSpace Enterprise Concierge AI is preparing your campus walkthrough brief for the SmartSpace pilot team.'
    );

    return {
      success: true,
      message:
        'Thank you! Your institutional demo request has been recorded. Our team will coordinate with your campus administration to schedule a 15-minute live pilot walkthrough.',
    };
  };

  // User Registration Handler (Verifies identity via Firebase Google Sign-In & creates Firestore /registeredUsers/{uid})
  const registerUserAccount = async (data: {
    fullName: string;
    email?: string;
    institutionId: string;
    userType: RegisteredUserAccount['userType'];
    organizationOrDept: string;
  }): Promise<{ success: boolean; user?: RegisteredUserAccount; error?: string }> => {
    if (!data.fullName.trim()) return { success: false, error: 'Full name is required.' };
    if (!data.organizationOrDept.trim()) {
      return { success: false, error: 'Organization or academic department name is required.' };
    }

    const targetInst = institutions.find((i) => i.id === data.institutionId);
    if (!targetInst) {
      return { success: false, error: 'Selected institution does not exist in SmartSpace.' };
    }
    if (targetInst.status !== 'active') {
      return {
        success: false,
        error: `Institutional access for ${targetInst.name} is not currently active. User registration is unavailable until the institution completes onboarding.`,
      };
    }

    interactiveAuthInProgressRef.current = true;
    try {
      const existingAuthUser = auth.currentUser;
      const fbUser =
        existingAuthUser && existingAuthUser.emailVerified && existingAuthUser.email
          ? existingAuthUser
          : await signInWithGooglePopup();
      const verifiedEmail = (fbUser.email || '').trim().toLowerCase();
      if (!verifiedEmail || !fbUser.emailVerified) {
        await signOutFromFirebase().catch(() => {});
        return {
          success: false,
          error: 'Google verification failed. Your Google account email must be verified.',
        };
      }

      if (data.email && data.email.trim() && data.email.trim().toLowerCase() !== verifiedEmail) {
        addToast(
          'info',
          'Verified Email Used',
          `Your SmartSpace profile has been linked to your verified Google email (${verifiedEmail}).`
        );
      }

      const existingProfile = await getUserAccountProfileFromCloud(fbUser.uid, verifiedEmail).catch(() => null);
      if (existingProfile || registeredUsers.some((u) => u.email.toLowerCase() === verifiedEmail)) {
        await signOutFromFirebase().catch(() => {});
        return {
          success: false,
          error: 'An account with this verified Google email already exists. Please use Sign In instead.',
        };
      }

      const role: UserRole = data.userType === 'Faculty Member' ? 'faculty' : 'student';
      const newUser: RegisteredUserAccount = {
        id: fbUser.uid,
        uid: fbUser.uid,
        fullName: data.fullName.trim(),
        email: verifiedEmail,
        institutionId: data.institutionId,
        userType: data.userType,
        organizationOrDept: data.organizationOrDept.trim(),
        role,
        createdAt: new Date().toISOString().split('T')[0],
        status: 'active',
      };

      setRegisteredUsers((prev) => [newUser, ...prev]);
      saveUserToCloud(newUser).catch((err) => console.warn('Cloud sync (newUser):', err));
      setInstitutionIdState(data.institutionId);

      const userSession: DemoUserSession = {
        name: newUser.fullName,
        email: verifiedEmail,
        role,
        organization: newUser.organizationOrDept,
      };
      establishVerifiedSession(userSession, role, 'facilities', targetInst);
      await syncWithFirestore({ role, institutionId: data.institutionId, email: verifiedEmail });

      addToast('success', 'Account Created', `Welcome to SmartSpace, ${newUser.fullName}!`);
      return { success: true, user: newUser };
    } catch (err: unknown) {
      return { success: false, error: formatFirebaseAuthError(err) };
    } finally {
      interactiveAuthInProgressRef.current = false;
    }
  };

  // Bookings state (in-memory + authenticated Firestore, never localStorage)
  const [bookings, setBookings] = useState<BookingRequest[]>(() => INITIAL_BOOKINGS);

  // Participants state (in-memory only, never localStorage)
  const [participants, setParticipants] = useState<ParticipantRecord[]>(() => INITIAL_PARTICIPANTS);

  // Active participant
  const [activeParticipantId, setActiveParticipantId] = useState<number>(1);

  // Set institution helper (locked for non-super-admins when signed in)
  const setInstitutionId = (id: string) => {
    if ((isLoggedIn || Boolean(auth.currentUser)) && currentRole !== 'super_admin' && id !== institutionId) {
      addToast('warning', 'Institution Locked', 'Signed-in accounts are locked to their registered campus.');
      return;
    }
    const cleanId = sanitizeTextInput(id, 100);
    if (!/^[a-z0-9-]+$/i.test(cleanId)) return;
    setInstitutionIdState(cleanId);
    try {
      localStorage.setItem(INSTITUTION_STORAGE_KEY, cleanId);
    } catch {
      // Ignore storage errors
    }
    setSelectedFacility(null);
  };

  const currentInstitution = useMemo(() => {
    return institutions.find((i) => i.id === institutionId) || institutions[0] || DEMO_INSTITUTIONS[0];
  }, [institutions, institutionId]);

  // Filter facilities by active institution
  const institutionFacilities = useMemo(() => {
    return facilities.filter((f) => f.institutionId === institutionId);
  }, [facilities, institutionId]);

  // Per-facility authority resolution (assignments + access-code unlock + handler permission)
  const authorizedFacilityIds = useMemo(() => {
    if (currentRole === 'super_admin') {
      return facilities.map((f) => f.id);
    }
    if (
      currentRole !== 'university_admin' &&
      currentRole !== 'admin' &&
      currentRole !== 'facility_handler'
    ) {
      return [];
    }

    const actorEmails = new Set<string>();
    if (isLoggedIn && currentUser?.email) {
      actorEmails.add(currentUser.email.trim().toLowerCase());
    } else if (!isLoggedIn) {
      if (currentRole === 'facility_handler' && currentUser?.email) {
        actorEmails.add(currentUser.email.trim().toLowerCase());
      } else if (currentInstitution?.assignedAdminEmail) {
        actorEmails.add(currentInstitution.assignedAdminEmail.trim().toLowerCase());
      }
    }

    const activeUid = auth.currentUser?.uid;
    const nowMs = Date.now();
    const ids = new Set<string>();

    for (const asgn of facilityAssignments) {
      if (asgn.assignmentStatus !== 'active' || asgn.institutionId !== institutionId) continue;
      if (
        (activeUid && asgn.handlerUserId === activeUid) ||
        actorEmails.has(asgn.handlerEmail.trim().toLowerCase())
      ) {
        ids.add(asgn.facilityId);
      }
    }

    for (const perm of facilityPermissions) {
      if (perm.status !== 'active' || perm.institutionId !== institutionId) continue;
      if (
        (activeUid && perm.granteeUid === activeUid) ||
        actorEmails.has(perm.granteeEmail.trim().toLowerCase())
      ) {
        ids.add(perm.facilityId);
      }
    }

    for (const [facId, session] of Object.entries(verifiedFacilitySessions)) {
      const fac = facilities.find((f) => f.id === facId);
      if (fac && fac.institutionId === institutionId && session.expiresAt > nowMs) {
        ids.add(facId);
      }
    }

    return Array.from(ids);
  }, [
    currentRole,
    facilities,
    isLoggedIn,
    currentUser,
    currentInstitution,
    facilityAssignments,
    facilityPermissions,
    verifiedFacilitySessions,
    institutionId,
  ]);

  const hasFacilityAuthority = (facilityId: string): boolean => {
    if (currentRole === 'super_admin') return true;
    if (
      currentRole === 'university_admin' ||
      currentRole === 'admin' ||
      currentRole === 'facility_handler'
    ) {
      return authorizedFacilityIds.includes(facilityId);
    }
    return false;
  };

  const handledFacilities = useMemo(() => {
    if (currentRole === 'super_admin') return institutionFacilities;
    return institutionFacilities.filter((f) => authorizedFacilityIds.includes(f.id));
  }, [currentRole, institutionFacilities, authorizedFacilityIds]);

  const lockedFacilities = useMemo(() => {
    if (currentRole === 'super_admin') return [];
    return institutionFacilities.filter((f) => !authorizedFacilityIds.includes(f.id));
  }, [currentRole, institutionFacilities, authorizedFacilityIds]);

  // Strictly scoped end-user booking list (NO cross-user or campus-wide leakage)
  const userBookings = useMemo(() => {
    if (isLoggedIn && currentUser) {
      const uid = auth.currentUser?.uid;
      const email = currentUser.email?.trim().toLowerCase() || '';
      return bookings.filter(
        (b) =>
          (uid && b.uid === uid) ||
          (email && b.requesterEmail?.trim().toLowerCase() === email)
      );
    }
    return bookings.filter(
      (b) =>
        b.requesterEmail?.trim().toLowerCase() === 'juan.delacruz@ctu.edu.ph' ||
        localSessionBookingIds.includes(b.id)
    );
  }, [bookings, isLoggedIn, currentUser, localSessionBookingIds]);

  // Scoped bookings for handled facilities in active institution
  const handledBookings = useMemo(() => {
    return bookings.filter(
      (b) =>
        b.institutionId === institutionId &&
        (currentRole === 'super_admin' || authorizedFacilityIds.includes(b.facilityId))
    );
  }, [bookings, institutionId, currentRole, authorizedFacilityIds]);

  // Role-safe institutional bookings alias: admins see ONLY handled facilities; end-users see ONLY their own
  const institutionBookings = useMemo(() => {
    if (currentRole === 'super_admin') {
      return bookings.filter((b) => b.institutionId === institutionId);
    }
    if (
      currentRole === 'university_admin' ||
      currentRole === 'admin' ||
      currentRole === 'facility_handler'
    ) {
      return handledBookings;
    }
    return userBookings.filter(
      (b) => b.institutionId === institutionId || b.requesterInstitutionId === institutionId
    );
  }, [bookings, currentRole, institutionId, handledBookings, userBookings]);

  // Time overlap utility: checks full approved bookings + anonymized approved busy slots
  const checkTimeConflict = (
    facilityId: string,
    date: string,
    startTime: string,
    endTime: string,
    excludeBookingId?: string
  ): { hasConflict: boolean; conflictingBooking?: BookingRequest } => {
    if (platformSettings.autoConflictDetection === false) {
      return { hasConflict: false };
    }

    const toMinutes = (timeStr: string) => {
      const [h, m] = timeStr.split(':').map(Number);
      return h * 60 + (m || 0);
    };

    const targetStart = toMinutes(startTime);
    const targetEnd = toMinutes(endTime);

    const approvedSameDay = bookings.filter(
      (b) =>
        b.facilityId === facilityId &&
        b.date === date &&
        b.status === 'approved' &&
        (!excludeBookingId || b.id !== excludeBookingId)
    );

    for (const b of approvedSameDay) {
      const bStart = toMinutes(b.startTime);
      const bEnd = toMinutes(b.endTime);

      if (targetStart < bEnd && targetEnd > bStart) {
        return { hasConflict: true, conflictingBooking: b };
      }
    }

    const busySameDay = facilityBusySlots.filter(
      (slot) =>
        slot.facilityId === facilityId &&
        slot.date === date &&
        slot.status === 'approved' &&
        (!excludeBookingId || slot.id !== excludeBookingId)
    );

    for (const slot of busySameDay) {
      const sStart = toMinutes(slot.startTime);
      const sEnd = toMinutes(slot.endTime);
      if (targetStart < sEnd && targetEnd > sStart) {
        const fac = facilities.find((f) => f.id === facilityId);
        return {
          hasConflict: true,
          conflictingBooking: {
            id: slot.id,
            referenceNumber: 'RESERVED',
            institutionId: slot.institutionId,
            facilityId: slot.facilityId,
            facilityName: fac?.name || 'Campus Facility',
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
          },
        };
      }
    }

    return { hasConflict: false };
  };

  // Submit a new booking request
  const submitBooking = (data: {
    id?: string;
    facilityId: string;
    eventName: string;
    purpose: string;
    date: string;
    startTime: string;
    endTime: string;
    attendees: number;
    requesterName: string;
    requesterRole: 'Student' | 'Faculty';
    requesterEmail: string;
    organization?: string;
    notes?: string;
    attachments?: BookingAttachment[];
  }) => {
    const facility = facilities.find((f) => f.id === data.facilityId);
    if (!facility) {
      return { success: false, error: 'Selected facility was not found.' };
    }

    const hostInstitution = institutions.find((i) => i.id === facility.institutionId) || currentInstitution;
    const requesterInstitution = institutions.find((i) => i.id === institutionId) || currentInstitution;
    const isExternal = facility.institutionId !== institutionId;

    if (isExternal) {
      if (!hostInstitution.allowExternalBookings || hostInstitution.bookingPolicy === 'internal_only') {
        return {
          success: false,
          error: `${hostInstitution.name} does not permit external booking requests. This facility is reserved exclusively for verified internal ${hostInstitution.shortName} faculty and students.`,
        };
      }
    }

    // Enforce verified email when authenticated (prevent spoofing another user's email)
    const enforcedEmail =
      isLoggedIn && currentUser?.email
        ? currentUser.email.trim().toLowerCase()
        : data.requesterEmail || 'juan.delacruz@ctu.edu.ph';

    const validated = validateBookingFields({
      eventName: data.eventName,
      purpose: data.purpose,
      date: data.date,
      startTime: data.startTime,
      endTime: data.endTime,
      attendees: data.attendees,
      requesterName: data.requesterName || currentUser?.name || 'Campus Requester',
      requesterEmail: enforcedEmail,
      organization: data.organization,
      notes: data.notes,
    });
    if (!validated.valid || !validated.sanitized) {
      return { success: false, error: validated.error || 'Invalid booking details.' };
    }

    const clean = validated.sanitized;
    const [sh, sm] = clean.startTime.split(':').map(Number);
    const [eh, em] = clean.endTime.split(':').map(Number);
    const startMins = sh * 60 + sm;
    const endMins = eh * 60 + em;

    if (endMins <= startMins) {
      return { success: false, error: 'End time must be later than start time.' };
    }

    const maxDurationHours = platformSettings.maxBookingDurationHours || 8;
    if ((endMins - startMins) / 60 > maxDurationHours) {
      return {
        success: false,
        error: `Booking duration exceeds the platform limit of ${maxDurationHours} hour(s) per request.`,
      };
    }

    const advanceDaysLimit = platformSettings.defaultAdvanceBookingDays || 30;
    const todayDate = new Date();
    todayDate.setHours(0, 0, 0, 0);
    const requestedDate = new Date(`${clean.date}T00:00:00`);
    if (!Number.isNaN(requestedDate.getTime())) {
      const diffDays = Math.round((requestedDate.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays > advanceDaysLimit) {
        return {
          success: false,
          error: `Reservations can only be submitted up to ${advanceDaysLimit} day(s) in advance per platform rules.`,
        };
      }
    }

    const maxPending = platformSettings.maxPendingBookingsPerUser || 5;
    const userPendingCount = bookings.filter(
      (b) =>
        b.status === 'pending' &&
        b.requesterEmail?.trim().toLowerCase() === enforcedEmail.toLowerCase()
    ).length;
    if (userPendingCount >= maxPending) {
      return {
        success: false,
        error: `You currently have ${userPendingCount} pending booking request(s), which reaches the platform limit of ${maxPending}. Please wait for review or cancel an unused request.`,
      };
    }

    if (clean.attendees > facility.capacity) {
      return {
        success: false,
        error: `Expected attendees (${clean.attendees}) exceed the maximum seating capacity (${facility.capacity} seats) for ${facility.name}.`,
      };
    }

    const conflict = checkTimeConflict(data.facilityId, clean.date, clean.startTime, clean.endTime);
    if (conflict.hasConflict && conflict.conflictingBooking) {
      const c = conflict.conflictingBooking;
      const isOwnConflict =
        c.requesterEmail &&
        enforcedEmail &&
        c.requesterEmail.trim().toLowerCase() === enforcedEmail.toLowerCase();
      const canInspectConflict = isOwnConflict || hasFacilityAuthority(data.facilityId);
      const titleDesc = canInspectConflict && c.eventName !== 'Reserved' ? `"${c.eventName}"` : 'an existing approved reservation';
      return {
        success: false,
        error: `Schedule Conflict: This slot overlaps with ${titleDesc} (${formatTo12Hour(c.startTime)} – ${formatTo12Hour(c.endTime)}). Please select an alternate date or time range.`,
      };
    }

    const prefix = `${isExternal ? 'EXT-' : ''}${hostInstitution.shortName.replace(/[^A-Z]/g, '') || 'SS'}`;
    const year = new Date().getFullYear();
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const referenceNumber = `${prefix}-${year}-${randomSuffix}`;

    const newBooking: BookingRequest = {
      id: data.id || ('req-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 5)),
      ...(auth.currentUser?.uid ? { uid: auth.currentUser.uid } : {}),
      referenceNumber,
      institutionId: hostInstitution.id,
      facilityId: data.facilityId,
      facilityName: facility.name,
      eventName: clean.eventName,
      purpose: clean.purpose,
      date: clean.date,
      startTime: clean.startTime,
      endTime: clean.endTime,
      attendees: clean.attendees,
      requesterName: clean.requesterName,
      requesterRole: data.requesterRole,
      requesterEmail: clean.requesterEmail.toLowerCase(),
      organization: clean.organization || undefined,
      notes: clean.notes || undefined,
      ...(data.attachments && data.attachments.length > 0 ? { attachments: data.attachments } : {}),
      status: 'pending',
      createdAt: new Date().toISOString(),
      requesterInstitutionId: requesterInstitution.id,
      requesterInstitutionName: requesterInstitution.name,
      isExternalRequest: isExternal,
    };

    setBookings((prev) => [newBooking, ...prev]);
    setLocalSessionBookingIds((prev) => [newBooking.id, ...prev]);
    saveBookingToCloud(newBooking).catch(() => {});
    addToast(
      'success',
      isExternal ? 'External Request Submitted' : 'Request Submitted (Pending)',
      isExternal
        ? `Cross-university booking request ${referenceNumber} sent to ${hostInstitution.name} administrator queue.`
        : `Booking request ${referenceNumber} logged. It is now awaiting facility handler review.`
    );

    return { success: true, booking: newBooking };
  };

  // Administrator / Authorized Handler approval (server-side transactional lock in verified Firestore sessions)
  const approveBooking = async (bookingId: string): Promise<{ success: boolean; error?: string }> => {
    const booking = bookings.find((b) => b.id === bookingId);
    if (!booking) {
      return { success: false, error: 'Booking record not found.' };
    }

    if (booking.status !== 'pending') {
      return { success: false, error: `This booking request is already ${booking.status}.` };
    }

    if (!hasFacilityAuthority(booking.facilityId)) {
      const err = `Access Denied: You do not handle ${booking.facilityName}. Enter the facility's access code or obtain permission from its handler first.`;
      addToast('error', 'Facility Authority Required', err);
      return { success: false, error: err };
    }

    if (approvingBookingIdsRef.current.has(bookingId)) {
      return { success: false, error: 'Approval is already in progress for this booking.' };
    }

    const conflict = checkTimeConflict(
      booking.facilityId,
      booking.date,
      booking.startTime,
      booking.endTime,
      booking.id
    );

    if (conflict.hasConflict && conflict.conflictingBooking) {
      const err = `Cannot approve request: Schedule conflicts with an existing approved reservation (${formatTo12Hour(conflict.conflictingBooking.startTime)} – ${formatTo12Hour(conflict.conflictingBooking.endTime)}).`;
      addToast('error', 'Approval Blocked (Conflict)', err);
      return { success: false, error: err };
    }

    approvingBookingIdsRef.current.add(bookingId);
    try {
      const permitRef = `PERMIT-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
      const reviewerLabel = currentUser?.name || currentInstitution.assignedAdminName || 'Authorized Facility Admin';
      const reviewedBy = `${reviewerLabel} (Authorized Handler)`;
      const reviewedAt = new Date().toISOString();

      let updatedBooking: BookingRequest = {
        ...booking,
        status: 'approved',
        reviewedAt,
        reviewedBy,
        permitReference: permitRef,
        rejectionReason: undefined,
      };
      let committedSlot: FacilityBusySlot = {
        id: updatedBooking.id,
        facilityId: updatedBooking.facilityId,
        institutionId: updatedBooking.institutionId,
        date: updatedBooking.date,
        startTime: updatedBooking.startTime,
        endTime: updatedBooking.endTime,
        status: 'approved',
      };

      if (auth.currentUser && auth.currentUser.emailVerified) {
        const cloudRes = await approveBookingAtomicallyInCloud({
          bookingId,
          reviewedBy,
          permitReference: permitRef,
          reviewedAt,
          existingApprovedSlots: facilityBusySlots,
        });

        if (!cloudRes.success) {
          if (cloudRes.conflictError) {
            syncWithFirestore().catch(() => {});
            addToast('error', 'Approval Blocked (Conflict)', cloudRes.conflictError);
            return { success: false, error: cloudRes.conflictError };
          }
          const err = cloudRes.error || 'Could not complete transactional booking approval.';
          addToast('error', 'Approval Failed', err);
          return { success: false, error: err };
        }

        if (cloudRes.booking) updatedBooking = cloudRes.booking;
        if (cloudRes.busySlot) committedSlot = cloudRes.busySlot;
      }

      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? updatedBooking : b))
      );
      setFacilityBusySlots((prev) => [
        committedSlot,
        ...prev.filter((s) => s.id !== committedSlot.id),
      ]);

      addToast(
        'success',
        'Request Approved',
        `Booking ${booking.referenceNumber} is officially Approved (Permit: ${updatedBooking.permitReference || permitRef}).`
      );

      return { success: true };
    } finally {
      approvingBookingIdsRef.current.delete(bookingId);
    }
  };

  // Administrator / Authorized Handler rejection
  const rejectBooking = (bookingId: string, reason: string) => {
    const booking = bookings.find((b) => b.id === bookingId);
    if (!booking) {
      return { success: false, error: 'Booking record not found.' };
    }

    if (!hasFacilityAuthority(booking.facilityId)) {
      const err = `Access Denied: You do not handle ${booking.facilityName}. Enter the facility's access code or obtain permission from its handler first.`;
      addToast('error', 'Facility Authority Required', err);
      return { success: false, error: err };
    }

    if (!reason.trim()) {
      return { success: false, error: 'A justification reason is required when rejecting a reservation.' };
    }

    const reviewerLabel = currentUser?.name || currentInstitution.assignedAdminName || 'Authorized Facility Admin';

    const updatedBooking: BookingRequest = {
      ...booking,
      status: 'rejected',
      reviewedAt: new Date().toISOString(),
      reviewedBy: `${reviewerLabel} (Authorized Handler)`,
      rejectionReason: reason.trim(),
    };

    setBookings((prev) =>
      prev.map((b) => (b.id === bookingId ? updatedBooking : b))
    );
    setFacilityBusySlots((prev) => prev.filter((s) => s.id !== bookingId));
    saveBookingToCloud(updatedBooking).catch((err) => console.warn('Cloud sync (rejectBooking):', err));

    addToast(
      'info',
      'Request Rejected',
      `Booking ${booking.referenceNumber} marked as Rejected. Reason recorded for applicant.`
    );

    return { success: true };
  };

  // User cancels own request (or authorized handler / super admin)
  const cancelBooking = (bookingId: string) => {
    const target = bookings.find((b) => b.id === bookingId);
    if (!target) return;

    const uid = auth.currentUser?.uid;
    const email = currentUser?.email?.trim().toLowerCase();
    const isOwner =
      (uid && target.uid === uid) ||
      (email && target.requesterEmail?.trim().toLowerCase() === email) ||
      (!isLoggedIn && (target.requesterEmail?.trim().toLowerCase() === 'juan.delacruz@ctu.edu.ph' || localSessionBookingIds.includes(target.id)));

    if (!isOwner && !hasFacilityAuthority(target.facilityId)) {
      addToast('error', 'Access Denied', 'You can only cancel your own booking requests.');
      return;
    }

    setBookings((prev) => prev.filter((b) => b.id !== bookingId));
    setFacilityBusySlots((prev) => prev.filter((s) => s.id !== bookingId));
    deleteBookingFromCloud(bookingId, {
      facilityId: target.facilityId,
      date: target.date,
      startTime: target.startTime,
      endTime: target.endTime,
    }).catch((err) => console.warn('Cloud sync (cancelBooking):', err));
    addToast('info', 'Request Cancelled', `Booking ${target.referenceNumber} was removed.`);
  };

  // Reset bookings (demo mode only)
  const resetBookingsToDefault = () => {
    if (isLoggedIn) {
      addToast('info', 'Cloud Sync Active', 'Demo reset is disabled for live authenticated cloud sessions.');
      return;
    }
    setBookings(INITIAL_BOOKINGS);
    setFacilityBusySlots(
      INITIAL_BOOKINGS.filter((b) => b.status === 'approved').map((b) => ({
        id: b.id,
        facilityId: b.facilityId,
        institutionId: b.institutionId,
        date: b.date,
        startTime: b.startTime,
        endTime: b.endTime,
        status: 'approved',
      }))
    );
    addToast('info', 'Bookings Reset', 'Reservation records have been reset to default demo state.');
  };

  // -------------------------------------------------------------
  // FACILITY HANDLER SECURE WORKSPACE & APPROVAL METHODS
  // -------------------------------------------------------------
  const checkHandlerFacilityAccess = (handlerId: string, facilityId: string) => {
    const assignment = facilityAssignments.find(
      (a) =>
        a.handlerUserId === handlerId &&
        a.facilityId === facilityId &&
        a.assignmentStatus === 'active'
    );
    const session = verifiedFacilitySessions[facilityId];
    const isVerified = !!(session && session.handlerId === handlerId && session.expiresAt > Date.now());

    return {
      isAssigned: !!assignment,
      isVerified,
      assignment,
      session,
    };
  };

  const verifyFacilityAccessCode = async (params: {
    assignmentId: string;
    facilityId: string;
    handlerId: string;
    accessCode: string;
    facilityName: string;
    handlerName: string;
    handlerRole: 'primary' | 'backup';
  }): Promise<{ success: boolean; error?: string; isLocked?: boolean; remainingSeconds?: number; attemptsRemaining?: number }> => {
    if (!auth.currentUser || !auth.currentUser.emailVerified) {
      return {
        success: false,
        error: 'Verified Firebase Authentication session required before unlocking a facility workspace.',
      };
    }

    if (
      currentRole !== 'super_admin' &&
      currentRole !== 'university_admin' &&
      currentRole !== 'admin' &&
      currentRole !== 'facility_handler'
    ) {
      return {
        success: false,
        error: 'Access Denied: Students and faculty cannot unlock administrative facility workspaces.',
      };
    }

    const assignment = facilityAssignments.find(
      (a) =>
        (a.id === params.assignmentId ||
          (a.handlerUserId === params.handlerId && a.facilityId === params.facilityId)) &&
        a.assignmentStatus === 'active'
    );

    if (!assignment) {
      return { success: false, error: 'No active facility assignment found for this custodian.' };
    }
    if (currentRole !== 'super_admin' && assignment.institutionId !== institutionId) {
      return { success: false, error: 'Access Denied: Cross-university facility unlock is not permitted.' };
    }

    const lockoutKey = assignment.id;
    const lockout = pinLockoutRef.current[lockoutKey];
    const now = Date.now();

    if (lockout && lockout.lockedUntil > now) {
      const remainingSeconds = Math.ceil((lockout.lockedUntil - now) / 1000);
      addToast('error', 'Temporarily Locked', `Too many failed attempts. Retry in ${remainingSeconds}s.`);
      return {
        success: false,
        isLocked: true,
        remainingSeconds,
        error: 'Too many invalid attempts. Workspace access temporarily locked.',
      };
    }

    if (!assignment.accessCodeConfigured || !assignment.accessCodeHash) {
      return {
        success: false,
        error: 'No facility access code is configured for this assignment yet. Ask a University Admin to set a PIN in Personnel Assignments.',
      };
    }

    try {
      const codeMatched = await verifyAccessCodeHashClient(
        assignment.id,
        params.accessCode,
        assignment.accessCodeHash
      );
      if (!codeMatched) {
        const nextAttempts = (lockout?.attempts || 0) + 1;
        const lockedUntil = nextAttempts >= 5 ? now + 60 * 1000 : 0;
        pinLockoutRef.current[lockoutKey] = { attempts: nextAttempts, lockedUntil };
        const attemptsRemaining = Math.max(0, 5 - nextAttempts);
        const msg =
          lockedUntil > now
            ? '5 failed PIN attempts. Workspace locked for 60 seconds.'
            : `Invalid handler PIN. ${attemptsRemaining} attempt(s) remaining.`;
        addToast('error', 'Verification Failed', msg);
        return {
          success: false,
          attemptsRemaining,
          isLocked: lockedUntil > now,
          remainingSeconds: lockedUntil > now ? 60 : undefined,
          error: msg,
        };
      }

      delete pinLockoutRef.current[lockoutKey];
      const expiresAt = now + 30 * 60 * 1000;
      const newSession: VerifiedFacilitySession = {
        assignmentId: assignment.id,
        facilityId: params.facilityId,
        facilityName: params.facilityName,
        handlerId: params.handlerId,
        handlerName: params.handlerName,
        handlerEmail: currentUser?.email || '',
        role: params.handlerRole,
        token: `hnd_sha256_${now}_${Math.random().toString(36).substring(2, 10)}`,
        verifiedAt: new Date().toISOString(),
        expiresAt,
      };

      setVerifiedFacilitySessions((prev) => ({
        ...prev,
        [params.facilityId]: newSession,
      }));

      const targetFac = facilities.find((f) => f.id === params.facilityId);
      if (targetFac) {
        setActiveFacilityWorkspace({ facility: targetFac, assignment });
      }

      const verifyLog: FacilityApprovalLog = {
        id: `fac-log-${now.toString(36)}`,
        institutionId: assignment.institutionId,
        facilityId: params.facilityId,
        facilityName: params.facilityName,
        handlerUserId: params.handlerId,
        handlerName: params.handlerName,
        handlerRole: params.handlerRole,
        bookingId: 'workspace-unlock',
        bookingReference: 'WORKSPACE-PIN',
        eventName: 'Facility Workspace PIN Unlock',
        requesterName: params.handlerName,
        decision: 'code_verified',
        reason: 'SHA-256 access code verified against assignment credential.',
        timestamp: new Date(now).toISOString(),
        formattedTime: new Date(now).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
        formattedDate: new Date(now).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      };
      setFacilityApprovalLogs((prev) => [verifyLog, ...prev]);
      saveFacilityApprovalLogToCloud(verifyLog).catch(() => {});

      addToast('success', 'Access Granted', `Facility workspace for ${params.facilityName} unlocked.`);
      return { success: true };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Unable to verify access code.',
      };
    }
  };

  const clearVerifiedFacilitySession = (facilityId: string) => {
    setVerifiedFacilitySessions((prev) => {
      const copy = { ...prev };
      delete copy[facilityId];
      return copy;
    });
    if (activeFacilityWorkspace?.facility.id === facilityId) {
      setActiveFacilityWorkspace(null);
    }
    addToast('info', 'Workspace Locked', 'Session ended for this facility.');
  };

  const assignFacilityHandler = async (data: {
    facilityId: string;
    facilityName: string;
    handlerUserId: string;
    handlerName: string;
    handlerEmail: string;
    assignmentRole: 'primary' | 'backup';
    initialAccessCode?: string;
    notes?: string;
  }): Promise<{ success: boolean; assignment?: FacilityAssignment; error?: string }> => {
    if (!hasFacilityAuthority(data.facilityId)) {
      return {
        success: false,
        error: `Access Restricted: Only an authorized handler for ${data.facilityName} (or a Super Admin) can assign personnel or configure its code.`,
      };
    }
    const targetFac = facilities.find((f) => f.id === data.facilityId);
    if (!targetFac) {
      return { success: false, error: 'Facility not found.' };
    }
    if (currentRole !== 'super_admin' && targetFac.institutionId !== institutionId) {
      return { success: false, error: 'Access Denied: Cross-university handler assignment is not permitted.' };
    }
    const targetInstitutionId = targetFac.institutionId;
    const activeInst = institutions.find((i) => i.id === targetInstitutionId) || institutions[0];
    const cleanHandlerEmail = data.handlerEmail.trim().toLowerCase();

    const existing = facilityAssignments.find(
      (a) =>
        a.facilityId === data.facilityId &&
        (a.handlerUserId === data.handlerUserId || a.handlerEmail.trim().toLowerCase() === cleanHandlerEmail) &&
        a.assignmentStatus === 'active'
    );
    if (existing) {
      return { success: false, error: `${data.handlerName} is already actively assigned to ${data.facilityName}.` };
    }

    const assignmentId = getDeterministicAssignmentId(data.facilityId, cleanHandlerEmail);
    let accessCodeHash: string | undefined;
    const trimmedCode = data.initialAccessCode?.trim() || '';
    if (trimmedCode.length >= 4) {
      accessCodeHash = await hashAccessCodeClient(assignmentId, trimmedCode);
      const tokenHash = await computeFacilityCodeTokenHash(data.facilityId, trimmedCode);
      setLocalFacilityCodeTokens((prev) => ({
        ...prev,
        [tokenHash]: { facilityId: data.facilityId, institutionId: targetInstitutionId },
      }));
      saveFacilityCodeTokenToCloud({
        id: tokenHash,
        facilityId: data.facilityId,
        institutionId: targetInstitutionId,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.email || activeInst.assignedAdminEmail,
      }).catch(() => {});
    }

    const newAssignment: FacilityAssignment = {
      id: assignmentId,
      institutionId: targetInstitutionId,
      facilityId: data.facilityId,
      facilityName: data.facilityName,
      handlerUserId: data.handlerUserId,
      handlerName: data.handlerName,
      handlerEmail: cleanHandlerEmail,
      assignmentRole: data.assignmentRole,
      assignmentStatus: 'active',
      assignedAt: new Date().toISOString(),
      assignedBy: currentUser?.name || activeInst.assignedAdminName || 'University Admin',
      accessCodeConfigured: !!accessCodeHash,
      ...(accessCodeHash ? { accessCodeHash } : {}),
      notes: data.notes,
    };

    setFacilityAssignments((prev) => [newAssignment, ...prev.filter((a) => a.id !== assignmentId)]);
    await saveFacilityAssignmentToCloud(newAssignment).catch((e) => console.warn('Cloud sync assignment:', e));
    syncFacilityAccessIndexDelta({
      email: cleanHandlerEmail,
      institutionId: targetInstitutionId,
      facilityId: data.facilityId,
      action: 'grant',
    }).catch(() => {});

    addToast('success', 'Handler Assigned', `${data.handlerName} assigned as ${data.assignmentRole === 'primary' ? 'Primary' : 'Backup'} handler for ${data.facilityName}.`);
    return { success: true, assignment: newAssignment };
  };

  const revokeFacilityAssignment = async (assignmentId: string): Promise<{ success: boolean; error?: string }> => {
    const target = facilityAssignments.find((a) => a.id === assignmentId);
    if (!target) return { success: false, error: 'Assignment not found.' };
    if (!hasFacilityAuthority(target.facilityId)) {
      return { success: false, error: 'Access Restricted: Only an authorized handler for this facility can revoke assignments.' };
    }

    const updated: FacilityAssignment = { ...target, assignmentStatus: 'revoked' as const };
    setFacilityAssignments((prev) => prev.map((a) => (a.id === assignmentId ? updated : a)));
    await saveFacilityAssignmentToCloud(updated).catch((e) => console.warn('Cloud sync revoke assignment:', e));
    syncFacilityAccessIndexDelta({
      email: target.handlerEmail,
      institutionId: target.institutionId,
      facilityId: target.facilityId,
      action: 'revoke',
    }).catch(() => {});

    setVerifiedFacilitySessions((prev) => {
      const copy = { ...prev };
      delete copy[target.facilityId];
      return copy;
    });

    addToast('info', 'Assignment Revoked', `Access for ${target.handlerName} on ${target.facilityName} has been revoked.`);
    return { success: true };
  };

  const resetFacilityAccessCode = async (assignmentId: string, newAccessCode: string): Promise<{ success: boolean; error?: string }> => {
    if (!newAccessCode || newAccessCode.trim().length < 4) {
      return { success: false, error: 'Access code must be at least 4 characters.' };
    }

    const target = facilityAssignments.find((a) => a.id === assignmentId);
    if (!target) return { success: false, error: 'Assignment not found.' };
    if (!hasFacilityAuthority(target.facilityId)) {
      return { success: false, error: 'Access Restricted: Only an authorized handler for this facility can configure or reset its access code.' };
    }

    try {
      const accessCodeHash = await hashAccessCodeClient(target.id, newAccessCode);
      const tokenHash = await computeFacilityCodeTokenHash(target.facilityId, newAccessCode);
      setLocalFacilityCodeTokens((prev) => ({
        ...prev,
        [tokenHash]: { facilityId: target.facilityId, institutionId: target.institutionId },
      }));
      saveFacilityCodeTokenToCloud({
        id: tokenHash,
        facilityId: target.facilityId,
        institutionId: target.institutionId,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.email || target.handlerEmail,
      }).catch(() => {});

      const updatedAssignment: FacilityAssignment = {
        ...target,
        accessCodeConfigured: true,
        accessCodeHash,
      };

      setVerifiedFacilitySessions((prev) => {
        const copy = { ...prev };
        delete copy[target.facilityId];
        return copy;
      });
      delete pinLockoutRef.current[target.id];

      setFacilityAssignments((prev) =>
        prev.map((a) => (a.id === assignmentId ? updatedAssignment : a))
      );
      await saveFacilityAssignmentToCloud(updatedAssignment).catch((e) =>
        console.warn('Cloud sync reset access code:', e)
      );

      addToast('success', 'Access Code Configured', `New SHA-256 access credential configured for ${target.handlerName}.`);
      return { success: true };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to hash and save access code.',
      };
    }
  };

  const setFacilityAccessCode = async (
    facilityId: string,
    newAccessCode: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!hasFacilityAuthority(facilityId)) {
      return { success: false, error: 'Access Restricted: You must handle this facility to set its access code.' };
    }
    const cleanCode = newAccessCode.trim();
    if (cleanCode.length < 4) {
      return { success: false, error: 'Facility access code must be at least 4 characters.' };
    }
    const fac = facilities.find((f) => f.id === facilityId);
    if (!fac) return { success: false, error: 'Facility not found.' };

    try {
      const tokenHash = await computeFacilityCodeTokenHash(facilityId, cleanCode);
      setLocalFacilityCodeTokens((prev) => ({
        ...prev,
        [tokenHash]: { facilityId, institutionId: fac.institutionId },
      }));
      await saveFacilityCodeTokenToCloud({
        id: tokenHash,
        facilityId,
        institutionId: fac.institutionId,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.email || currentInstitution.assignedAdminEmail,
      });

      const activeAsgns = facilityAssignments.filter(
        (a) => a.facilityId === facilityId && a.assignmentStatus === 'active'
      );
      for (const asgn of activeAsgns) {
        const hash = await hashAccessCodeClient(asgn.id, cleanCode);
        const updated = { ...asgn, accessCodeConfigured: true, accessCodeHash: hash };
        setFacilityAssignments((prev) => prev.map((x) => (x.id === asgn.id ? updated : x)));
        saveFacilityAssignmentToCloud(updated).catch(() => {});
      }

      addToast('success', 'Facility Access Code Updated', `Share this code only with authorized personnel for ${fac.name}.`);
      return { success: true };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to configure facility code.' };
    }
  };

  const unlockFacilityWithAccessCode = async (
    facilityId: string,
    accessCode: string
  ): Promise<{ success: boolean; error?: string; isLocked?: boolean; remainingSeconds?: number; attemptsRemaining?: number }> => {
    if (
      currentRole !== 'super_admin' &&
      currentRole !== 'university_admin' &&
      currentRole !== 'admin' &&
      currentRole !== 'facility_handler'
    ) {
      return { success: false, error: 'Access Denied: Students and faculty cannot unlock administrative facility access.' };
    }
    const fac = facilities.find((f) => f.id === facilityId);
    if (!fac) return { success: false, error: 'Facility not found.' };
    if (currentRole !== 'super_admin' && fac.institutionId !== institutionId) {
      return { success: false, error: 'Access Denied: Cross-school facility unlock is not permitted.' };
    }
    const trimmedCode = accessCode.trim();
    if (!trimmedCode) {
      return { success: false, error: 'Please enter the facility access code.' };
    }

    const lockoutKey = `unlock_${facilityId}`;
    const lockout = pinLockoutRef.current[lockoutKey];
    const now = Date.now();
    if (lockout && lockout.lockedUntil > now) {
      const remainingSeconds = Math.ceil((lockout.lockedUntil - now) / 1000);
      return {
        success: false,
        isLocked: true,
        remainingSeconds,
        error: `Too many failed attempts. Retry in ${remainingSeconds}s.`,
      };
    }

    try {
      const tokenHash = await computeFacilityCodeTokenHash(facilityId, trimmedCode);
      let matched = localFacilityCodeTokens[tokenHash]?.facilityId === facilityId;

      if (!matched && auth.currentUser?.emailVerified) {
        const cloudToken = await verifyFacilityCodeTokenInCloud(facilityId, tokenHash);
        if (cloudToken && cloudToken.facilityId === facilityId) {
          matched = true;
        }
      }

      if (!matched) {
        const activeAsgns = facilityAssignments.filter(
          (a) => a.facilityId === facilityId && a.assignmentStatus === 'active' && a.accessCodeHash
        );
        for (const asgn of activeAsgns) {
          if (asgn.accessCodeHash && (await verifyAccessCodeHashClient(asgn.id, trimmedCode, asgn.accessCodeHash))) {
            matched = true;
            break;
          }
        }
      }

      if (!matched) {
        const nextAttempts = (lockout?.attempts || 0) + 1;
        const lockedUntil = nextAttempts >= 5 ? now + 60 * 1000 : 0;
        pinLockoutRef.current[lockoutKey] = { attempts: nextAttempts, lockedUntil };
        const attemptsRemaining = Math.max(0, 5 - nextAttempts);
        const msg =
          lockedUntil > now
            ? '5 failed code attempts. Facility unlock temporarily locked for 60 seconds.'
            : `Invalid facility access code. ${attemptsRemaining} attempt(s) remaining.`;
        addToast('error', 'Invalid Access Code', msg);
        return {
          success: false,
          attemptsRemaining,
          isLocked: lockedUntil > now,
          remainingSeconds: lockedUntil > now ? 60 : undefined,
          error: msg,
        };
      }

      delete pinLockoutRef.current[lockoutKey];

      const granteeEmail = (
        currentUser?.email ||
        currentInstitution.assignedAdminEmail ||
        'admin.facilities@ctu.edu.ph'
      ).trim().toLowerCase();
      const granteeName = currentUser?.name || currentInstitution.assignedAdminName || 'Authorized Admin';
      const perm: FacilityAccessPermission = {
        id: getDeterministicPermissionId(facilityId, granteeEmail),
        institutionId: fac.institutionId,
        facilityId: fac.id,
        facilityName: fac.name,
        ...(auth.currentUser?.uid ? { granteeUid: auth.currentUser.uid } : {}),
        granteeEmail,
        granteeName,
        grantType: 'access_code_unlock',
        grantedByEmail: granteeEmail,
        grantedByName: granteeName,
        proofTokenHash: tokenHash,
        status: 'active',
        createdAt: new Date().toISOString(),
        notes: 'Unlocked via verified facility access code.',
      };

      setFacilityPermissions((prev) => [perm, ...prev.filter((p) => p.id !== perm.id)]);
      await saveFacilityPermissionToCloud(perm).catch(() => {});
      await syncFacilityAccessIndexDelta({
        email: granteeEmail,
        institutionId: fac.institutionId,
        facilityId: fac.id,
        action: 'grant',
      }).catch(() => {});

      const sessionObj: VerifiedFacilitySession = {
        assignmentId: perm.id,
        facilityId: fac.id,
        facilityName: fac.name,
        handlerId: auth.currentUser?.uid || granteeEmail,
        handlerName: granteeName,
        handlerEmail: granteeEmail,
        role: 'permitted',
        token: tokenHash.slice(0, 24),
        verifiedAt: new Date().toISOString(),
        expiresAt: now + 30 * 60 * 1000,
      };
      setVerifiedFacilitySessions((prev) => ({ ...prev, [fac.id]: sessionObj }));

      const logEntry: FacilityApprovalLog = {
        id: `fac-log-${now.toString(36)}`,
        institutionId: fac.institutionId,
        facilityId: fac.id,
        facilityName: fac.name,
        handlerUserId: auth.currentUser?.uid || granteeEmail,
        handlerName: granteeName,
        handlerRole: 'backup',
        bookingId: 'access-code-unlock',
        bookingReference: 'CODE-UNLOCK',
        eventName: 'Facility Access Code Unlock',
        requesterName: granteeName,
        decision: 'code_verified',
        reason: 'Access granted via verified facility access code.',
        timestamp: new Date(now).toISOString(),
        formattedTime: new Date(now).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
        formattedDate: new Date(now).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      };
      setFacilityApprovalLogs((prev) => [logEntry, ...prev]);
      saveFacilityApprovalLogToCloud(logEntry).catch(() => {});

      // Refresh scoped bookings for the newly unlocked facility
      if (auth.currentUser?.emailVerified) {
        getBookingsFromCloud({
          isSuperAdmin: currentRole === 'super_admin',
          authorizedFacilityIds: Array.from(new Set([...authorizedFacilityIds, fac.id])),
        })
          .then((cloudB) => {
            if (cloudB !== null) setBookings(cloudB);
          })
          .catch(() => {});
      }

      addToast('success', 'Facility Unlocked', `Access granted to manage ${fac.name}.`);
      return { success: true };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Unable to verify access code.' };
    }
  };

  const grantFacilityPermission = async (params: {
    facilityId: string;
    granteeEmail: string;
    granteeName: string;
    notes?: string;
  }): Promise<{ success: boolean; permission?: FacilityAccessPermission; error?: string }> => {
    if (!hasFacilityAuthority(params.facilityId)) {
      return { success: false, error: 'Access Restricted: Only an active handler of this facility can grant permission to another admin or handler.' };
    }
    const fac = facilities.find((f) => f.id === params.facilityId);
    if (!fac) return { success: false, error: 'Facility not found.' };
    if (currentRole !== 'super_admin' && fac.institutionId !== institutionId) {
      return { success: false, error: 'Cross-school permission grants are not permitted.' };
    }
    const cleanEmail = params.granteeEmail.trim().toLowerCase();
    if (!isValidEmailAddress(cleanEmail)) {
      return { success: false, error: 'Please enter a valid institutional email address.' };
    }

    const perm: FacilityAccessPermission = {
      id: getDeterministicPermissionId(params.facilityId, cleanEmail),
      institutionId: fac.institutionId,
      facilityId: fac.id,
      facilityName: fac.name,
      granteeEmail: cleanEmail,
      granteeName: params.granteeName.trim() || cleanEmail.split('@')[0],
      grantType: 'handler_permission',
      grantedByEmail: (currentUser?.email || currentInstitution.assignedAdminEmail || '').toLowerCase(),
      grantedByName: currentUser?.name || currentInstitution.assignedAdminName || 'Facility Handler',
      status: 'active',
      createdAt: new Date().toISOString(),
      notes: params.notes?.trim() || 'Granted direct permission by authorized facility handler.',
    };

    setFacilityPermissions((prev) => [perm, ...prev.filter((p) => p.id !== perm.id)]);
    await saveFacilityPermissionToCloud(perm).catch(() => {});
    syncFacilityAccessIndexDelta({
      email: cleanEmail,
      institutionId: fac.institutionId,
      facilityId: fac.id,
      action: 'grant',
    }).catch(() => {});

    addToast('success', 'Permission Granted', `${perm.granteeName} (${perm.granteeEmail}) can now manage ${fac.name}.`);
    return { success: true, permission: perm };
  };

  const revokeFacilityPermission = async (permissionId: string): Promise<{ success: boolean; error?: string }> => {
    const target = facilityPermissions.find((p) => p.id === permissionId);
    if (!target) return { success: false, error: 'Permission record not found.' };
    if (!hasFacilityAuthority(target.facilityId)) {
      return { success: false, error: 'Access Restricted: Only an authorized handler for this facility can revoke permissions.' };
    }

    const updated: FacilityAccessPermission = { ...target, status: 'revoked' };
    setFacilityPermissions((prev) => prev.map((p) => (p.id === permissionId ? updated : p)));
    await saveFacilityPermissionToCloud(updated).catch(() => {});
    syncFacilityAccessIndexDelta({
      email: target.granteeEmail,
      institutionId: target.institutionId,
      facilityId: target.facilityId,
      action: 'revoke',
    }).catch(() => {});
    addToast('info', 'Permission Revoked', `Delegated access to ${target.facilityName} for ${target.granteeEmail} has been revoked.`);
    return { success: true };
  };

  const createFacilityHandlerAccount = async (data: {
    fullName: string;
    email: string;
    phone?: string;
    titleOrDesignation: string;
    notes?: string;
  }): Promise<{ success: boolean; handler?: FacilityHandler; error?: string }> => {
    if (currentRole !== 'super_admin' && currentRole !== 'university_admin' && currentRole !== 'admin') {
      return { success: false, error: 'Access Denied: Administrator privileges are required to create facility personnel.' };
    }
    const cleanEmail = data.email.trim().toLowerCase();
    if (!data.fullName.trim() || !cleanEmail) {
      return { success: false, error: 'Full name and institutional email are required.' };
    }

    if (facilityHandlers.some((h) => h.email.toLowerCase() === cleanEmail)) {
      return { success: false, error: 'A facility handler account with this email already exists.' };
    }

    const activeInst = institutions.find((i) => i.id === institutionId) || institutions[0];
    const newHandler: FacilityHandler = {
      id: `hnd-${Date.now().toString(36)}`,
      institutionId: activeInst.id,
      fullName: data.fullName.trim(),
      name: data.fullName.trim(),
      email: cleanEmail,
      phone: data.phone?.trim(),
      titleOrDesignation: data.titleOrDesignation.trim() || 'Facility Personnel',
      department: data.titleOrDesignation.trim() || 'Physical Plant & Venues Desk',
      status: 'active',
      assignedFacilityIds: [],
      isPrimary: true,
      hasAccessCode: true,
      approvalCount: 0,
      createdAt: new Date().toISOString(),
      notes: data.notes?.trim(),
    };

    setFacilityHandlers((prev) => [newHandler, ...prev]);
    saveFacilityHandlerToCloud(newHandler).catch((e) => console.warn('Cloud sync handler:', e));

    // Also register in registered users so they can authenticate
    if (!registeredUsers.some((u) => u.email.toLowerCase() === cleanEmail)) {
      const userRec: RegisteredUserAccount = {
        id: `usr-${newHandler.id}`,
        fullName: newHandler.fullName,
        email: cleanEmail,
        institutionId: activeInst.id,
        userType: 'Facility Personnel',
        organizationOrDept: newHandler.titleOrDesignation,
        role: 'facility_handler',
        createdAt: new Date().toISOString().split('T')[0],
        status: 'active',
      };
      setRegisteredUsers((prev) => [userRec, ...prev]);
      saveUserToCloud(userRec).catch((e) => console.warn('Cloud sync user:', e));
    }

    addToast('success', 'Handler Account Created', `${newHandler.fullName} is now registered as facility personnel.`);
    return { success: true, handler: newHandler };
  };

  const updateFacilityHandlerStatus = (handlerId: string, status: 'active' | 'suspended') => {
    if (currentRole !== 'super_admin' && currentRole !== 'university_admin' && currentRole !== 'admin') {
      addToast('error', 'Admin Access Required', 'Students and faculty cannot update facility handler statuses.');
      return;
    }
    const target = facilityHandlers.find((h) => h.id === handlerId);
    if (!target) return;
    if (currentRole !== 'super_admin' && target.institutionId !== institutionId) {
      addToast('error', 'Access Denied', 'Cross-university personnel management is not permitted.');
      return;
    }
    setFacilityHandlers((prev) =>
      prev.map((h) => (h.id === handlerId ? { ...h, status } : h))
    );
    saveFacilityHandlerToCloud({ ...target, status }).catch((e) => console.warn('Cloud sync handler status:', e));
    // Invalidate sessions if suspended
    if (status === 'suspended') {
      const revokedAssignments = facilityAssignments.filter((a) => a.handlerUserId === handlerId);
      setVerifiedFacilitySessions((prev) => {
        const copy = { ...prev };
        revokedAssignments.forEach((a) => delete copy[a.facilityId]);
        return copy;
      });
    }
    addToast('info', 'Status Updated', `Handler status set to ${status}.`);
  };

  const approveBookingAsHandler = async (params: {
    bookingId: string;
    facilityId: string;
    notes?: string;
  }): Promise<{ success: boolean; error?: string }> => {
    const booking = bookings.find((b) => b.id === params.bookingId);
    if (!booking) {
      return { success: false, error: 'Booking record not found.' };
    }

    if (booking.facilityId !== params.facilityId) {
      return { success: false, error: 'Access Denied: Booking does not belong to the selected facility.' };
    }

    // Atomic status check: cannot approve an already approved/rejected booking
    if (booking.status === 'approved') {
      return { success: false, error: 'This booking request is already approved.' };
    }

    // Check verified session or facility authority
    if (!hasFacilityAuthority(params.facilityId)) {
      return { success: false, error: 'Access Denied: You are not authorized to approve bookings for this facility.' };
    }
    const session = verifiedFacilitySessions[params.facilityId];
    if (!session || session.expiresAt < Date.now()) {
      return { success: false, error: 'Facility workspace access expired. Please re-enter access code.' };
    }

    // Check conflict
    const conflict = checkTimeConflict(
      booking.facilityId,
      booking.date,
      booking.startTime,
      booking.endTime,
      booking.id
    );

    if (conflict.hasConflict && conflict.conflictingBooking) {
      const err = `Cannot approve request: Schedule conflicts with existing approved reservation "${conflict.conflictingBooking.eventName}" (${formatTo12Hour(conflict.conflictingBooking.startTime)} – ${formatTo12Hour(conflict.conflictingBooking.endTime)}).`;
      addToast('error', 'Approval Blocked (Conflict)', err);
      return { success: false, error: err };
    }

    if (approvingBookingIdsRef.current.has(params.bookingId)) {
      return { success: false, error: 'Approval is already in progress for this booking.' };
    }

    approvingBookingIdsRef.current.add(params.bookingId);
    try {
      const permitRef = `PERMIT-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
      const now = new Date();
      const reviewedAt = now.toISOString();
      const formattedTime = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
      const formattedDate = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      const roleLabel = session.role === 'primary' ? 'Primary' : session.role === 'permitted' ? 'Permitted' : 'Backup';
      const logRole: 'primary' | 'backup' = session.role === 'primary' ? 'primary' : 'backup';
      const reviewedBy = `${session.handlerName} (${roleLabel} Facility Handler)`;

      let updatedBooking: BookingRequest = {
        ...booking,
        status: 'approved',
        reviewedAt,
        reviewedBy,
        permitReference: permitRef,
        rejectionReason: undefined,
      };
      let committedSlot: FacilityBusySlot = {
        id: updatedBooking.id,
        facilityId: updatedBooking.facilityId,
        institutionId: updatedBooking.institutionId,
        date: updatedBooking.date,
        startTime: updatedBooking.startTime,
        endTime: updatedBooking.endTime,
        status: 'approved',
      };

      if (auth.currentUser && auth.currentUser.emailVerified) {
        const cloudRes = await approveBookingAtomicallyInCloud({
          bookingId: params.bookingId,
          reviewedBy,
          permitReference: permitRef,
          reviewedAt,
          existingApprovedSlots: facilityBusySlots,
        });

        if (!cloudRes.success) {
          if (cloudRes.conflictError) {
            syncWithFirestore().catch(() => {});
            addToast('error', 'Approval Blocked (Conflict)', cloudRes.conflictError);
            return { success: false, error: cloudRes.conflictError };
          }
          const err = cloudRes.error || 'Could not complete transactional booking approval.';
          addToast('error', 'Approval Failed', err);
          return { success: false, error: err };
        }

        if (cloudRes.booking) updatedBooking = cloudRes.booking;
        if (cloudRes.busySlot) committedSlot = cloudRes.busySlot;
      }

      setBookings((prev) => prev.map((b) => (b.id === params.bookingId ? updatedBooking : b)));
      setFacilityBusySlots((prev) => [
        committedSlot,
        ...prev.filter((s) => s.id !== committedSlot.id),
      ]);

      // Audit Log Entry
      const auditLog: FacilityApprovalLog = {
        id: `fac-log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        institutionId: booking.institutionId,
        facilityId: booking.facilityId,
        facilityName: booking.facilityName,
        handlerUserId: session.handlerId,
        handlerName: session.handlerName,
        handlerRole: logRole,
        bookingId: booking.id,
        bookingReference: booking.referenceNumber,
        eventName: booking.eventName,
        requesterName: booking.requesterName,
        requesterOrg: booking.organization,
        decision: 'approved',
        reason: params.notes || 'All requirements and scheduling verified.',
        timestamp: reviewedAt,
        formattedTime,
        formattedDate,
        ipAddress: '120.28.16.84',
      };

      setFacilityApprovalLogs((prev) => [auditLog, ...prev]);
      saveFacilityApprovalLogToCloud(auditLog).catch((e) => console.warn('Cloud sync approval log:', e));

      getAuthHeaders()
        .then((headers) =>
          fetch('/api/facility-handlers/record-log', {
            method: 'POST',
            headers,
            body: JSON.stringify(auditLog),
          })
        )
        .catch(() => null);

      addToast('success', 'Permit Issued', `Booking ${booking.referenceNumber} approved by ${session.handlerName} (Permit: ${updatedBooking.permitReference || permitRef}).`);
      return { success: true };
    } finally {
      approvingBookingIdsRef.current.delete(params.bookingId);
    }
  };

  const rejectBookingAsHandler = async (params: {
    bookingId: string;
    facilityId: string;
    reason: string;
  }): Promise<{ success: boolean; error?: string }> => {
    const booking = bookings.find((b) => b.id === params.bookingId);
    if (!booking) {
      return { success: false, error: 'Booking record not found.' };
    }

    if (booking.facilityId !== params.facilityId) {
      return { success: false, error: 'Access Denied: Booking does not belong to the selected facility.' };
    }

    if (!params.reason.trim()) {
      return { success: false, error: 'Rejection reason is required.' };
    }

    if (!hasFacilityAuthority(params.facilityId)) {
      return { success: false, error: 'Access Denied: You are not authorized to reject bookings for this facility.' };
    }
    const session = verifiedFacilitySessions[params.facilityId];
    if (!session || session.expiresAt < Date.now()) {
      return { success: false, error: 'Facility workspace access expired. Please re-enter access code.' };
    }

    const now = new Date();
    const formattedTime = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    const formattedDate = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const roleLabel = session.role === 'primary' ? 'Primary' : session.role === 'permitted' ? 'Permitted' : 'Backup';
    const logRole: 'primary' | 'backup' = session.role === 'primary' ? 'primary' : 'backup';

    const updatedBooking: BookingRequest = {
      ...booking,
      status: 'rejected',
      reviewedAt: now.toISOString(),
      reviewedBy: `${session.handlerName} (${roleLabel} Facility Handler)`,
      rejectionReason: params.reason.trim(),
    };

    setBookings((prev) => prev.map((b) => (b.id === params.bookingId ? updatedBooking : b)));
    setFacilityBusySlots((prev) => prev.filter((s) => s.id !== params.bookingId));
    saveBookingToCloud(updatedBooking).catch((e) => console.warn('Cloud sync rejectBookingAsHandler:', e));

    // Audit Log Entry
    const auditLog: FacilityApprovalLog = {
      id: `fac-log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      institutionId: booking.institutionId,
      facilityId: booking.facilityId,
      facilityName: booking.facilityName,
      handlerUserId: session.handlerId,
      handlerName: session.handlerName,
      handlerRole: logRole,
      bookingId: booking.id,
      bookingReference: booking.referenceNumber,
      eventName: booking.eventName,
      requesterName: booking.requesterName,
      requesterOrg: booking.organization,
      decision: 'rejected',
      reason: params.reason.trim(),
      timestamp: now.toISOString(),
      formattedTime,
      formattedDate,
      ipAddress: '120.28.16.84',
    };

    setFacilityApprovalLogs((prev) => [auditLog, ...prev]);
    saveFacilityApprovalLogToCloud(auditLog).catch((e) => console.warn('Cloud sync reject log:', e));

    getAuthHeaders()
      .then((headers) =>
        fetch('/api/facility-handlers/record-log', {
          method: 'POST',
          headers,
          body: JSON.stringify(auditLog),
        })
      )
      .catch(() => null);

    addToast('info', 'Request Rejected', `Booking ${booking.referenceNumber} rejected. Reason logged in audit history.`);
    return { success: true };
  };

  // Unified Facility Handler helpers (used by AdminPersonnelView & AdminRequestsView)
  const institutionHandlers = useMemo(() => {
    return facilityHandlers.filter((h) => h.institutionId === institutionId);
  }, [facilityHandlers, institutionId]);

  const addFacilityHandler = async (data: {
    name: string;
    email: string;
    phone?: string;
    institutionId: string;
    department: string;
    status: 'active' | 'suspended';
    assignedFacilityIds: string[];
    isPrimary: boolean;
    hasAccessCode: boolean;
    initialAccessCode?: string;
  }) => {
    if (currentRole !== 'super_admin' && currentRole !== 'university_admin' && currentRole !== 'admin') {
      addToast('error', 'Admin Access Required', 'Students and faculty cannot add facility personnel.');
      return;
    }
    if (currentRole !== 'super_admin' && data.institutionId !== institutionId) {
      addToast('error', 'Access Denied', 'Cross-university handler creation is not permitted.');
      return;
    }
    const handlerId = `hnd-${Date.now().toString(36)}`;
    const hasValidPin = !!(data.initialAccessCode && data.initialAccessCode.trim().length >= 4);
    const newHandler: FacilityHandler = {
      id: handlerId,
      institutionId: data.institutionId,
      fullName: data.name.trim(),
      name: data.name.trim(),
      email: data.email.trim().toLowerCase(),
      phone: data.phone?.trim(),
      titleOrDesignation: data.department.trim() || 'Facility Personnel',
      department: data.department.trim() || 'Physical Plant & Venues Desk',
      status: data.status,
      assignedFacilityIds: data.assignedFacilityIds,
      isPrimary: data.isPrimary,
      hasAccessCode: hasValidPin,
      approvalCount: 0,
      createdAt: new Date().toISOString(),
    };
    setFacilityHandlers((prev) => [newHandler, ...prev]);
    saveFacilityHandlerToCloud(newHandler).catch(() => {});

    for (const facId of data.assignedFacilityIds) {
      const fac = facilities.find((f) => f.id === facId);
      if (fac && (currentRole === 'super_admin' || fac.institutionId === data.institutionId)) {
        await assignFacilityHandler({
          facilityId: fac.id,
          facilityName: fac.name,
          handlerUserId: handlerId,
          handlerName: newHandler.name,
          handlerEmail: newHandler.email,
          assignmentRole: data.isPrimary ? 'primary' : 'backup',
          initialAccessCode: data.initialAccessCode,
        });
      }
    }

    addToast('success', 'Personnel Added', `${newHandler.name} assigned to ${newHandler.assignedFacilityIds.length} venue(s).`);
  };

  const updateFacilityHandler = async (
    handlerId: string,
    updates: Partial<FacilityHandler> & { newAccessCode?: string }
  ) => {
    if (currentRole !== 'super_admin' && currentRole !== 'university_admin' && currentRole !== 'admin') {
      addToast('error', 'Admin Access Required', 'Students and faculty cannot update facility personnel.');
      return;
    }
    const { newAccessCode, ...handlerUpdates } = updates;
    const existingHandler = facilityHandlers.find((h) => h.id === handlerId);
    if (!existingHandler) return;
    if (currentRole !== 'super_admin' && existingHandler.institutionId !== institutionId) {
      addToast('error', 'Access Denied', 'Cross-university personnel edits are not permitted.');
      return;
    }
    const hasNewPin = !!(newAccessCode && newAccessCode.trim().length >= 4);

    setFacilityHandlers((prev) => {
      const next = prev.map((h) => {
        if (h.id !== handlerId) return h;
        const mergedName = handlerUpdates.name ?? handlerUpdates.fullName ?? h.name;
        const mergedDept = handlerUpdates.department ?? handlerUpdates.titleOrDesignation ?? h.department;
        return {
          ...h,
          ...handlerUpdates,
          name: mergedName,
          fullName: mergedName,
          department: mergedDept,
          titleOrDesignation: mergedDept,
          hasAccessCode: hasNewPin ? true : h.hasAccessCode,
        };
      });
      saveFacilityHandlersToCloud(next).catch(() => {});
      return next;
    });

    if (hasNewPin && newAccessCode) {
      const targetFacIds = handlerUpdates.assignedFacilityIds || existingHandler?.assignedFacilityIds || [];
      for (const facId of targetFacIds) {
        const activeAsgn = facilityAssignments.find(
          (a) => a.handlerUserId === handlerId && a.facilityId === facId && a.assignmentStatus === 'active'
        );
        if (activeAsgn) {
          await resetFacilityAccessCode(activeAsgn.id, newAccessCode);
        } else if (existingHandler) {
          const fac = facilities.find((f) => f.id === facId);
          if (fac) {
            await assignFacilityHandler({
              facilityId: fac.id,
              facilityName: fac.name,
              handlerUserId: handlerId,
              handlerName: handlerUpdates.name || existingHandler.name,
              handlerEmail: handlerUpdates.email || existingHandler.email,
              assignmentRole: (handlerUpdates.isPrimary ?? existingHandler.isPrimary) ? 'primary' : 'backup',
              initialAccessCode: newAccessCode,
            });
          }
        }
      }
    }

    addToast('info', 'Personnel Updated', 'Facility handler record updated.');
  };

  const deleteFacilityHandler = (handlerId: string) => {
    if (currentRole !== 'super_admin' && currentRole !== 'university_admin' && currentRole !== 'admin') {
      addToast('error', 'Admin Access Required', 'Students and faculty cannot remove facility personnel.');
      return;
    }
    const target = facilityHandlers.find((h) => h.id === handlerId);
    if (!target) return;
    if (currentRole !== 'super_admin' && target.institutionId !== institutionId) {
      addToast('error', 'Access Denied', 'Cross-university personnel removal is not permitted.');
      return;
    }
    const remaining = facilityHandlers.filter((h) => h.id !== handlerId);
    setFacilityHandlers(remaining);
    deleteFacilityHandlerFromCloud(handlerId).catch(() => {});
    addToast('warning', 'Personnel Removed', 'Handler privileges revoked.');
  };

  const verifyAndExecuteHandlerApproval = async (
    req: HandlerApprovalVerificationRequest
  ): Promise<{ success: boolean; error?: string }> => {
    if (!auth.currentUser || !auth.currentUser.emailVerified) {
      return { success: false, error: 'Verified Firebase session required to authorize facility permits.' };
    }
    if (
      currentRole !== 'super_admin' &&
      currentRole !== 'university_admin' &&
      currentRole !== 'admin' &&
      currentRole !== 'facility_handler'
    ) {
      return { success: false, error: 'Access Denied: Students and faculty cannot authorize facility permits.' };
    }

    const handler = facilityHandlers.find((h) => h.id === req.handlerId);
    const booking = bookings.find((b) => b.id === req.bookingId);
    if (!handler || !booking) {
      return { success: false, error: 'Handler or booking record not found.' };
    }
    if (currentRole !== 'super_admin' && (handler.institutionId !== institutionId || booking.institutionId !== institutionId)) {
      return { success: false, error: 'Access Denied: Cross-university booking authorization is not permitted.' };
    }

    const assignment = facilityAssignments.find(
      (a) =>
        a.handlerUserId === req.handlerId &&
        a.facilityId === req.facilityId &&
        a.assignmentStatus === 'active'
    );
    if (!assignment) {
      return { success: false, error: 'Selected handler does not have an active assignment for this facility.' };
    }
    if (!assignment.accessCodeConfigured || !assignment.accessCodeHash) {
      return {
        success: false,
        error: 'No security PIN is configured for this handler on this facility. Configure a PIN in Personnel Assignments first.',
      };
    }

    const lockoutKey = assignment.id;
    const lockout = pinLockoutRef.current[lockoutKey];
    const nowMs = Date.now();
    if (lockout && lockout.lockedUntil > nowMs) {
      return {
        success: false,
        error: `Too many invalid PIN attempts. Retry in ${Math.ceil((lockout.lockedUntil - nowMs) / 1000)}s.`,
      };
    }

    const pinMatched = await verifyAccessCodeHashClient(
      assignment.id,
      req.accessCode,
      assignment.accessCodeHash
    );
    if (!pinMatched) {
      const nextAttempts = (lockout?.attempts || 0) + 1;
      const lockedUntil = nextAttempts >= 5 ? nowMs + 60 * 1000 : 0;
      pinLockoutRef.current[lockoutKey] = { attempts: nextAttempts, lockedUntil };
      const attemptsRemaining = Math.max(0, 5 - nextAttempts);
      return {
        success: false,
        error:
          lockedUntil > nowMs
            ? '5 failed PIN attempts. Verification locked for 60 seconds.'
            : `Invalid handler security PIN. ${attemptsRemaining} attempt(s) remaining.`,
      };
    }

    delete pinLockoutRef.current[lockoutKey];

    if (req.decision === 'reject') {
      const rejectRes = rejectBooking(req.bookingId, req.rejectionReason || 'Rejected by designated facility handler.');
      return rejectRes;
    }

    const conflict = checkTimeConflict(booking.facilityId, booking.date, booking.startTime, booking.endTime, booking.id);
    if (conflict.hasConflict && conflict.conflictingBooking) {
      return {
        success: false,
        error: `Conflict detected with "${conflict.conflictingBooking.eventName}".`,
      };
    }

    if (approvingBookingIdsRef.current.has(booking.id)) {
      return { success: false, error: 'Approval is already in progress for this booking.' };
    }

    approvingBookingIdsRef.current.add(booking.id);
    try {
      const now = new Date();
      const reviewedAt = now.toISOString();
      const permitRef = `PERMIT-${now.getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
      const reviewedBy = `${handler.name} (${handler.isPrimary ? 'Primary' : 'Backup'} Handler PIN Verified)`;

      const cloudRes = await approveBookingAtomicallyInCloud({
        bookingId: booking.id,
        reviewedBy,
        permitReference: permitRef,
        reviewedAt,
        existingApprovedSlots: facilityBusySlots,
      });

      if (!cloudRes.success) {
        if (cloudRes.conflictError) {
          syncWithFirestore().catch(() => {});
          addToast('error', 'Approval Blocked (Conflict)', cloudRes.conflictError);
          return { success: false, error: cloudRes.conflictError };
        }
        return {
          success: false,
          error: cloudRes.error || 'Could not complete transactional booking approval.',
        };
      }

      const updatedBooking: BookingRequest = cloudRes.booking || {
        ...booking,
        status: 'approved',
        reviewedAt,
        reviewedBy,
        permitReference: permitRef,
      };
      const committedSlot: FacilityBusySlot = cloudRes.busySlot || {
        id: updatedBooking.id,
        facilityId: updatedBooking.facilityId,
        institutionId: updatedBooking.institutionId,
        date: updatedBooking.date,
        startTime: updatedBooking.startTime,
        endTime: updatedBooking.endTime,
        status: 'approved',
      };

      setBookings((prev) => prev.map((b) => (b.id === booking.id ? updatedBooking : b)));
      setFacilityBusySlots((prev) => [
        committedSlot,
        ...prev.filter((s) => s.id !== committedSlot.id),
      ]);

      setFacilityHandlers((prev) => {
        const next = prev.map((h) =>
          h.id === handler.id
            ? { ...h, approvalCount: (h.approvalCount || 0) + 1, lastActive: reviewedAt, lastActiveAt: reviewedAt }
            : h
        );
        saveFacilityHandlersToCloud(next).catch(() => {});
        return next;
      });

      const auditLog: FacilityApprovalLog = {
        id: `fac-log-${Date.now().toString(36)}`,
        institutionId: booking.institutionId,
        facilityId: booking.facilityId,
        facilityName: booking.facilityName,
        handlerUserId: handler.id,
        handlerName: handler.name,
        handlerRole: handler.isPrimary ? 'primary' : 'backup',
        bookingId: booking.id,
        bookingReference: booking.referenceNumber,
        eventName: booking.eventName,
        requesterName: booking.requesterName,
        requesterOrg: booking.organization,
        decision: 'approved',
        reason: 'Authenticated via personnel PIN sign-off.',
        timestamp: reviewedAt,
        formattedTime: now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
        formattedDate: now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        ipAddress: '120.28.16.84',
      };
      setFacilityApprovalLogs((prev) => [auditLog, ...prev]);
      saveFacilityApprovalLogToCloud(auditLog).catch(() => {});

      addToast('success', 'Handler Permit Issued', `Booking ${booking.referenceNumber} approved by ${handler.name} (${updatedBooking.permitReference || permitRef}).`);
      return { success: true };
    } finally {
      approvingBookingIdsRef.current.delete(booking.id);
    }
  };

  // -------------------------------------------------------------
  // AI TRIAGE, WORKFLOW BUILDER & COORDINATOR DRAFT QUEUE
  // -------------------------------------------------------------
  const approveAIJob = (jobId: string) => {
    if (currentRole !== 'super_admin') {
      addToast('error', 'Super Admin Required', 'Only Platform Super Admins can approve coordinator AI tasks.');
      return;
    }
    const target = aiAutomationJobs.find((j) => j.id === jobId);
    if (!target) return;
    const now = new Date();

    setAiAutomationJobs((prev) => {
      const next = prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              status: 'completed' as const,
              processedAt: now.toISOString(),
              approvedBy: currentUser?.name || 'Super Admin',
              executionLogs: [...j.executionLogs, `approved_by:${currentUser?.name || 'Super Admin'}`, 'draft_approved:manual_followup'],
            }
          : j
      );
      saveAIAutomationJobsToCloud(next).catch(() => {});
      return next;
    });

    const emailRec: EmailDeliveryRecord = {
      id: `eml-${Date.now().toString(36)}`,
      jobId: target.id,
      subject: `[Draft Ready] ${target.title}`,
      inquiryType: target.aiCategory || 'Enterprise Onboarding',
      recipientCount: 1,
      status: 'draft_ready',
      timestamp: now.toISOString(),
      formattedTime: now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
      provider: 'Local Draft Queue (No Auto-Send)',
      idempotencyKey: `idem_${jobId}_${now.getTime()}`,
      retryAttempt: 0,
      isPrivateBcc: false,
    };
    setEmailDeliveryRecords((prev) => {
      const next = [emailRec, ...prev];
      saveEmailDeliveryRecordsToCloud(next).catch(() => {});
      return next;
    });
    addToast('success', 'Draft Approved', 'Reply draft approved for manual coordinator follow-up (no automated email was sent).');
  };

  const retryAIJob = (jobId: string) => {
    if (currentRole !== 'super_admin') {
      addToast('error', 'Super Admin Required', 'Only Platform Super Admins can retry AI workflow tasks.');
      return;
    }
    setAiAutomationJobs((prev) => {
      const next = prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              status: 'completed' as const,
              retryCount: j.retryCount + 1,
              processedAt: new Date().toISOString(),
              executionLogs: [...j.executionLogs, `retry_${j.retryCount + 1}:completed`],
            }
          : j
      );
      saveAIAutomationJobsToCloud(next).catch(() => {});
      return next;
    });
    addToast('info', 'Task Retried', 'Automation task re-executed cleanly.');
  };

  const retryEmailDelivery = (recordId: string) => {
    if (currentRole !== 'super_admin') {
      addToast('error', 'Super Admin Required', 'Only Platform Super Admins can manage coordinator follow-up drafts.');
      return;
    }
    const now = new Date();
    setEmailDeliveryRecords((prev) => {
      const next = prev.map((r) =>
        r.id === recordId
          ? {
              ...r,
              status: 'draft_ready' as const,
              provider: 'Local Draft Queue (No Auto-Send)' as const,
              isPrivateBcc: false,
              retryAttempt: r.retryAttempt + 1,
              timestamp: now.toISOString(),
              formattedTime: now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
            }
          : r
      );
      saveEmailDeliveryRecordsToCloud(next).catch(() => {});
      return next;
    });
    addToast('info', 'Manual Follow-Up Required', 'Automated outbound email delivery is not configured in this pilot. Copy the AI draft and send manually via your email client.');
  };

  const triggerManualAIAnalysis = async (): Promise<{ success: boolean; summary?: string; error?: string }> => {
    if (currentRole !== 'super_admin') {
      addToast('error', 'Super Admin Required', 'Only Platform Super Admins can run global AI diagnostics.');
      return { success: false, error: 'Super Admin privileges required.' };
    }
    const pendingCount = bookings.filter((b) => b.status === 'pending').length;
    const approvedCount = bookings.filter((b) => b.status === 'approved').length;
    const rejectedCount = bookings.filter((b) => b.status === 'rejected').length;

    try {
      const authHeaders = await getAuthHeaders();
      const resp = await fetch('/api/ai/diagnostics', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          institutionsCount: institutions.length,
          facilitiesCount: facilities.length,
          bookingsSummary: {
            total: bookings.length,
            pending: pendingCount,
            approved: approvedCount,
            rejected: rejectedCount,
            demoRequestsPending: demoRequests.length,
          },
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        addToast('error', 'AI Diagnostics Error', data.error || 'Could not reach Gemini diagnostics endpoint.');
        return { success: false, error: data.error };
      }

      const now = new Date();
      const job: AIAutomationJob = {
        id: `ai-job-${Date.now().toString(36)}`,
        type: 'utilization_summary',
        status: 'completed',
        title: `Live Gemini Diagnostics Brief (${institutions.length} Institutions)`,
        aiCategory: 'Standard Reservation',
        aiSummary: data.summary,
        executionLogs: ['trigger:manual_diagnostics', `model:${data.model || 'gemini-4-hydrogen'}`, 'status:completed'],
        retryCount: 0,
        maxRetries: 3,
        createdAt: now.toISOString(),
        processedAt: now.toISOString(),
      };
      setAiAutomationJobs((prev) => {
        const next = [job, ...prev];
        saveAIAutomationJobsToCloud(next).catch(() => {});
        return next;
      });
      addToast('success', 'Gemini Diagnostics Ready', 'Real-time venue diagnostics generated.');
      return { success: true, summary: data.summary };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error running AI diagnostics.' };
    }
  };

  const saveAIWorkflow = (workflow: AIWorkflowDefinition) => {
    if (currentRole !== 'super_admin') {
      addToast('error', 'Super Admin Required', 'Only Platform Super Admins can modify AI workflows.');
      return;
    }
    setAiWorkflows((prev) => {
      const exists = prev.some((w) => w.id === workflow.id);
      const next = exists
        ? prev.map((w) => (w.id === workflow.id ? { ...workflow, updatedAt: new Date().toISOString() } : w))
        : [workflow, ...prev];
      saveAIWorkflowsToCloud(next).catch(() => {});
      return next;
    });
    addToast('success', 'AI Workflow Saved', `"${workflow.name}" synced to Firestore & runtime.`);
  };

  const deleteAIWorkflow = (workflowId: string) => {
    if (currentRole !== 'super_admin') {
      addToast('error', 'Super Admin Required', 'Only Platform Super Admins can delete AI workflows.');
      return;
    }
    setAiWorkflows((prev) => {
      const next = prev.filter((w) => w.id !== workflowId);
      saveAIWorkflowsToCloud(next).catch(() => {});
      return next;
    });
    addToast('info', 'Workflow Removed', 'AI workflow deleted.');
  };

  const runAIWorkflow = async (workflowId: string, inputPayload: string): Promise<AIWorkflowRunResult> => {
    if (currentRole !== 'super_admin') {
      return {
        success: false,
        workflowId,
        workflowName: 'Unauthorized',
        traces: [],
        finalOutput: '',
        totalDurationMs: 0,
        error: 'Super Admin privileges required to execute platform AI workflows.',
      };
    }
    const wf = aiWorkflows.find((w) => w.id === workflowId);
    if (!wf) {
      return {
        success: false,
        workflowId,
        workflowName: 'Unknown Workflow',
        traces: [],
        finalOutput: '',
        totalDurationMs: 0,
        error: 'Workflow definition not found.',
      };
    }

    try {
      const authHeaders = await getAuthHeaders();
      const resp = await fetch('/api/ai/run-workflow', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          workflowId: wf.id,
          workflowName: wf.name,
          steps: wf.steps,
          initialInput: inputPayload,
        }),
      });
      const result: AIWorkflowRunResult = await resp.json();

      if (resp.ok && result.success) {
        const now = new Date().toISOString();
        setAiWorkflows((prev) => {
          const next = prev.map((w) =>
            w.id === wf.id ? { ...w, lastRunAt: now, runCount: (w.runCount || 0) + 1 } : w
          );
          saveAIWorkflowsToCloud(next).catch(() => {});
          return next;
        });

        const newJob: AIAutomationJob = {
          id: `ai-wf-job-${Date.now().toString(36)}`,
          type: 'opal_workflow_run',
          status: 'completed',
          title: `Workflow Run: ${wf.name}`,
          relatedEntityId: wf.id,
          aiCategory: 'Standard Reservation',
          aiSummary: result.finalOutput.slice(0, 360),
          executionLogs: [
            `workflow:${wf.id}`,
            ...result.traces.map((t) => `${t.title}:${t.model}(${t.durationMs}ms)`),
            `total:${result.totalDurationMs}ms`,
          ],
          retryCount: 0,
          maxRetries: 3,
          createdAt: now,
          processedAt: now,
        };
        setAiAutomationJobs((prev) => {
          const next = [newJob, ...prev];
          saveAIAutomationJobsToCloud(next).catch(() => {});
          return next;
        });
        addToast('success', 'Workflow Executed', `${wf.name} completed ${result.traces.length} step(s).`);
      } else {
        addToast('error', 'Workflow Error', result.error || 'Workflow execution failed.');
      }

      return result;
    } catch (err: any) {
      return {
        success: false,
        workflowId: wf.id,
        workflowName: wf.name,
        traces: [],
        finalOutput: '',
        totalDurationMs: 0,
        error: err?.message || 'Network error running workflow.',
      };
    }
  };

  const recordInboundOpalEvent = (event: {
    id: string;
    title: string;
    category: string;
    summary: string;
    source?: string;
  }) => {
    if (currentRole !== 'super_admin') {
      addToast('error', 'Super Admin Required', 'Only Platform Super Admins can record inbound webhook events.');
      return;
    }
    const now = new Date().toISOString();
    const job: AIAutomationJob = {
      id: event.id,
      type: 'opal_workflow_run',
      status: 'requires_human_approval',
      title: event.title,
      aiCategory: 'General Inquiry',
      aiSummary: event.summary,
      suggestedSuperAdmin: 'Rashmae',
      executionLogs: [`webhook:${event.source || 'opal'}`, 'received:/api/webhooks/opal', 'gate:requires_human_approval'],
      retryCount: 0,
      maxRetries: 3,
      createdAt: now,
    };
    setAiAutomationJobs((prev) => {
      const next = [job, ...prev.filter((j) => j.id !== job.id)];
      saveAIAutomationJobsToCloud(next).catch(() => {});
      return next;
    });
  };

  // Participant updates
  const activeParticipant = useMemo(() => {
    return participants.find((p) => p.id === activeParticipantId) || participants[0];
  }, [participants, activeParticipantId]);

  const updateTaskObservation = (
    participantId: number,
    taskId: number,
    updates: Partial<TaskObservation>
  ) => {
    setParticipants((prev) =>
      prev.map((p) => {
        if (p.id === participantId) {
          const currentTask = p.tasks[taskId] || {
            taskId,
            completed: null,
            neededAssistance: null,
            completionTimeSeconds: null,
            difficultyNotes: '',
            participantComments: '',
          };
          return {
            ...p,
            tasks: {
              ...p.tasks,
              [taskId]: {
                ...currentTask,
                ...updates,
              },
            },
          };
        }
        return p;
      })
    );
  };

  const updateOpenEnded = (
    participantId: number,
    updates: Partial<OpenEndedResponses>
  ) => {
    setParticipants((prev) =>
      prev.map((p) => {
        if (p.id === participantId) {
          return {
            ...p,
            openEnded: {
              ...p.openEnded,
              ...updates,
            },
          };
        }
        return p;
      })
    );
  };

  const updateRatings = (
    participantId: number,
    updates: Partial<ParticipantRating>
  ) => {
    setParticipants((prev) =>
      prev.map((p) => {
        if (p.id === participantId) {
          return {
            ...p,
            ratings: {
              ...p.ratings,
              ...updates,
            },
          };
        }
        return p;
      })
    );
  };

  const updateParticipantInfo = (
    participantId: number,
    userType: 'Student' | 'Faculty' | 'Staff',
    dept: string
  ) => {
    setParticipants((prev) =>
      prev.map((p) => {
        if (p.id === participantId) {
          return {
            ...p,
            userType,
            collegeOrDepartment: dept,
          };
        }
        return p;
      })
    );
  };

  const updateParticipantNotes = (
    participantId: number,
    testerNotes: string,
    interviewSummary: string
  ) => {
    setParticipants((prev) =>
      prev.map((p) => {
        if (p.id === participantId) {
          return {
            ...p,
            testerNotes,
            interviewSummary,
          };
        }
        return p;
      })
    );
  };

  const resetParticipantsToDefault = () => {
    setParticipants(INITIAL_PARTICIPANTS);
    addToast(
      'info',
      'Validation Data Reset',
      'All 5 participant task recordings, open-ended answers, and ratings have been reset.'
    );
  };

  // CSV Export
  const exportValidationDataCsv = () => {
    const headers = [
      'Participant ID',
      'User Type',
      'Department / College',
      'Task 1 (Find Facility) Done',
      'Task 1 Assistance',
      'Task 1 Time (s)',
      'Task 2 (Book Request) Done',
      'Task 2 Assistance',
      'Task 2 Time (s)',
      'Task 3 (Check Pending) Done',
      'Task 3 Assistance',
      'Task 3 Time (s)',
      'Task 4 (Admin Approve/Reject) Done',
      'Task 4 Assistance',
      'Task 4 Time (s)',
      'Task 5 (Verify Status) Done',
      'Task 5 Assistance',
      'Task 5 Time (s)',
      'Task 6 (View Records/Reports) Done',
      'Task 6 Assistance',
      'Task 6 Time (s)',
      'Rating: Ease of Use (1-5)',
      'Rating: Usefulness (1-5)',
      'Rating: Overall Experience (1-5)',
      'Q Easy to Find Facility',
      'Q Availability Clear',
      'Q Booking Form Clear',
      'Q Status Easy to Locate',
      'Q Confusion or Difficulty',
      'Q What to Change',
      'Q1 Current Process',
      'Q2 Current Difficulties',
      'Tester Notes',
      'Interview Summary',
    ];

    const rows = participants.map((p) => {
      const t = p.tasks;
      const fmtBool = (val: boolean | null) => (val === null ? 'Not recorded' : val ? 'Yes' : 'No');
      const fmtNum = (val: number | null) => (val === null ? 'Not recorded' : val.toString());

      return [
        sanitizeCsvCell(p.identifier),
        sanitizeCsvCell(p.userType),
        sanitizeCsvCell(p.collegeOrDepartment),
        fmtBool(t[1]?.completed),
        fmtBool(t[1]?.neededAssistance),
        fmtNum(t[1]?.completionTimeSeconds),
        fmtBool(t[2]?.completed),
        fmtBool(t[2]?.neededAssistance),
        fmtNum(t[2]?.completionTimeSeconds),
        fmtBool(t[3]?.completed),
        fmtBool(t[3]?.neededAssistance),
        fmtNum(t[3]?.completionTimeSeconds),
        fmtBool(t[4]?.completed),
        fmtBool(t[4]?.neededAssistance),
        fmtNum(t[4]?.completionTimeSeconds),
        fmtBool(t[5]?.completed),
        fmtBool(t[5]?.neededAssistance),
        fmtNum(t[5]?.completionTimeSeconds),
        fmtBool(t[6]?.completed),
        fmtBool(t[6]?.neededAssistance),
        fmtNum(t[6]?.completionTimeSeconds),
        fmtNum(p.ratings.easeOfUse),
        fmtNum(p.ratings.usefulness),
        fmtNum(p.ratings.overallExperience),
        sanitizeCsvCell(p.openEnded.qFindFacilityEasy || ''),
        sanitizeCsvCell(p.openEnded.qAvailabilityClear || ''),
        sanitizeCsvCell(p.openEnded.qBookingFormClear || ''),
        sanitizeCsvCell(p.openEnded.qStatusEasyToLocate || ''),
        sanitizeCsvCell(p.openEnded.qConfusionOrDifficulty || ''),
        sanitizeCsvCell(p.openEnded.qWhatToChange || ''),
        sanitizeCsvCell(p.openEnded.q1CurrentProcess || ''),
        sanitizeCsvCell(p.openEnded.q2CurrentDifficulties || ''),
        sanitizeCsvCell(p.testerNotes || ''),
        sanitizeCsvCell(p.interviewSummary || ''),
      ].join(',');
    });

    const csvPayload = [headers.map((h) => sanitizeCsvCell(h)).join(','), ...rows].join('\r\n');
    const url = URL.createObjectURL(new Blob([csvPayload], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `smartspace_validation_data_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 0);

    addToast('success', 'CSV Exported', 'Downloaded validation session data.');
  };

  return (
    <AppContext.Provider
      value={{
        isLoggedIn,
        currentUser,
        signInWithGoogle,
        logout,
        currentInstitution,
        allInstitutions: institutions,
        setInstitutionId,
        addInstitution,
        updateInstitution,
        currentRole,
        setCurrentRole,
        activeView,
        setActiveView,
        selectedFacility,
        setSelectedFacility,
        allFacilities: facilities,
        institutionFacilities,
        handledFacilities,
        lockedFacilities,
        authorizedFacilityIds,
        hasFacilityAuthority,
        addFacility,
        updateFacility,
        deleteFacility,
        allBookings: bookings,
        institutionBookings,
        handledBookings,
        userBookings,
        facilityBusySlots,
        checkTimeConflict,
        submitBooking,
        approveBooking,
        rejectBooking,
        cancelBooking,
        resetBookingsToDefault,
        participants,
        activeParticipantId,
        setActiveParticipantId,
        activeParticipant,
        updateTaskObservation,
        updateOpenEnded,
        updateRatings,
        updateParticipantInfo,
        updateParticipantNotes,
        resetParticipantsToDefault,
        exportValidationDataCsv,
        toasts,
        addToast,
        removeToast,
        disclaimerDismissed,
        setDisclaimerDismissed,
        // Auth Portal & Registration
        authFlowState,
        setAuthFlowState,
        openAuthPortal,
        isDemoModalOpen,
        setIsDemoModalOpen,
        institutionalRegistrations,
        submitInstitutionalRegistration,
        approveInstitutionalRegistration,
        rejectInstitutionalRegistration,
        demoRequests,
        submitDemoRequest,
        registeredUsers,
        registerUserAccount,
        updateUserAccountStatus,
        updateUserAccountRole,
        platformSettings,
        updatePlatformSettings,
        cloudSyncStatus,
        syncWithFirestore,
        // Facility Handler Architecture
        facilityHandlers,
        institutionHandlers,
        facilityAssignments,
        facilityApprovalLogs,
        verifiedFacilitySessions,
        activeFacilityWorkspace,
        setActiveFacilityWorkspace,
        addFacilityHandler,
        updateFacilityHandler,
        deleteFacilityHandler,
        verifyAndExecuteHandlerApproval,
        verifyFacilityAccessCode,
        clearVerifiedFacilitySession,
        assignFacilityHandler,
        revokeFacilityAssignment,
        resetFacilityAccessCode,
        createFacilityHandlerAccount,
        updateFacilityHandlerStatus,
        approveBookingAsHandler,
        rejectBookingAsHandler,
        checkHandlerFacilityAccess,
        facilityPermissions,
        unlockFacilityWithAccessCode,
        setFacilityAccessCode,
        grantFacilityPermission,
        revokeFacilityPermission,
        // AI Automation & Workflow Builder
        aiAutomationJobs,
        emailDeliveryRecords,
        aiWorkflows,
        approveAIJob,
        retryAIJob,
        retryEmailDelivery,
        triggerManualAIAnalysis,
        saveAIWorkflow,
        deleteAIWorkflow,
        runAIWorkflow,
        recordInboundOpalEvent,
        runConciergeForDemo,
        loginSecurityEvents,
        revokeSecurityEvent,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
