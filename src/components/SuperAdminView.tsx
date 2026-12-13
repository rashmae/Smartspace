import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { auth } from '../lib/firebase';
import { Institution, UserRole, LoginSecurityEvent } from '../types';
import { 
  Building2, 
  ShieldCheck, 
  PlusCircle, 
  Users, 
  CheckCircle2, 
  Search, 
  Settings, 
  Mail, 
  MapPin, 
  Sparkles,
  Activity,
  Layers,
  X,
  CalendarCheck2,
  ShieldAlert,
  Globe,
  Lock,
  Sliders,
  RefreshCw,
  Bot,
  Send,
  Trash2,
  Plus,
} from 'lucide-react';
import { formatDateTime12Hour } from '../utils/timeFormat';
import { AIWorkflowBuilderPanel } from './AIWorkflowBuilderPanel';
import { ReservationCalendar } from './ReservationCalendar';
import { WorkspaceBackgroundCustomizer } from './WorkspaceBackgroundCustomizer';

export type SuperAdminSectionId =
  | 'institutions'
  | 'calendar'
  | 'onboarding'
  | 'users-security'
  | 'platform-settings'
  | 'ai-automation'
  | 'pending-registrations'
  | 'demo-inquiries'
  | 'login-security'
  | 'user-management';

export interface SuperAdminViewProps {
  activeSection?: SuperAdminSectionId;
  onSectionChange?: (section: SuperAdminSectionId) => void;
  hideShellChrome?: boolean;
  openEnrollModalSignal?: number;
}

export const SuperAdminView: React.FC<SuperAdminViewProps> = ({
  activeSection,
  onSectionChange,
  hideShellChrome = false,
  openEnrollModalSignal = 0,
}) => {
  const { 
    allInstitutions, 
    addInstitution, 
    updateInstitution, 
    setInstitutionId, 
    setCurrentRole, 
    setActiveView, 
    allFacilities, 
    allBookings,
    currentUser,
    checkTimeConflict,
    addToast,
    institutionalRegistrations,
    approveInstitutionalRegistration,
    rejectInstitutionalRegistration,
    demoRequests,
    registeredUsers,
    updateUserAccountStatus,
    updateUserAccountRole,
    platformSettings,
    updatePlatformSettings,
    aiAutomationJobs,
    emailDeliveryRecords,
    approveAIJob,
    retryAIJob,
    retryEmailDelivery,
    triggerManualAIAnalysis,
    runConciergeForDemo,
    loginSecurityEvents,
    revokeSecurityEvent,
  } = useApp();

  const [internalSection, setInternalSection] = useState<SuperAdminSectionId>('institutions');
  const rawSection = activeSection ?? internalSection;
  const adminSection =
    rawSection === 'pending-registrations' || rawSection === 'demo-inquiries'
      ? 'onboarding'
      : rawSection === 'login-security' || rawSection === 'user-management'
      ? 'users-security'
      : rawSection;

  const setAdminSection = (section: SuperAdminSectionId) => {
    setInternalSection(section);
    onSectionChange?.(section);
  };

  const [onboardingSubTab, setOnboardingSubTab] = useState<'registrations' | 'demos'>(
    rawSection === 'demo-inquiries' ? 'demos' : 'registrations'
  );
  const [usersSecuritySubTab, setUsersSecuritySubTab] = useState<'users' | 'security'>(
    rawSection === 'login-security' ? 'security' : 'users'
  );

  useEffect(() => {
    if (rawSection === 'demo-inquiries') setOnboardingSubTab('demos');
    else if (rawSection === 'pending-registrations') setOnboardingSubTab('registrations');
    else if (rawSection === 'login-security') setUsersSecuritySubTab('security');
    else if (rawSection === 'user-management') setUsersSecuritySubTab('users');
  }, [rawSection]);

  const [declineTargetId, setDeclineTargetId] = useState<string | null>(null);
  const [declineReasonInput, setDeclineReasonInput] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [isGeneratingAiSummary, setIsGeneratingAiSummary] = useState(false);
  const [aiAnalysisResult, setAiAnalysisResult] = useState<string | null>(null);
  const [editingInst, setEditingInst] = useState<Institution | null>(null);

  useEffect(() => {
    if (openEnrollModalSignal > 0) {
      setShowAddModal(true);
    }
  }, [openEnrollModalSignal]);

  // Security Monitoring state
  const [securityActivities, setSecurityActivities] = useState<LoginSecurityEvent[]>([]);
  const [securityFilterRole, setSecurityFilterRole] = useState<string>('all');
  const [securityFilterStatus, setSecurityFilterStatus] = useState<string>('all');
  const [securitySearch, setSecuritySearch] = useState<string>('');
  const [securityLoading, setSecurityLoading] = useState(false);
  const [securitySummary, setSecuritySummary] = useState({
    authorizedAccountsCount: 0,
    activeSessionsCount: 0,
    enforcementMode: 'FIREBASE_AUTH_AND_FIRESTORE_RULES',
    auditEntriesCount: 0,
    securityEventsCount: 0,
  });

  // User Management state
  const [userSearch, setUserSearch] = useState('');
  const [userInstFilter, setUserInstFilter] = useState('all');
  const [userRoleFilter, setUserRoleFilter] = useState('all');

  // Form states for adding a university
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [campus, setCampus] = useState('');
  const [city, setCity] = useState('Cebu City');
  const [instType, setInstType] = useState<'Public' | 'Private'>('Private');
  const [plan, setPlan] = useState<'Pilot' | 'Standard' | 'Enterprise'>('Standard');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [allowExternal, setAllowExternal] = useState(true);
  const [policy, setPolicy] = useState<'internal_only' | 'external_allowed' | 'approval_required'>('approval_required');

  // Platform Customization & Rules Form state
  const [customPlatformName, setCustomPlatformName] = useState(platformSettings.platformName);
  const [customTagline, setCustomTagline] = useState(platformSettings.platformTagline);
  const [customAnnouncement, setCustomAnnouncement] = useState(platformSettings.globalAnnouncement);
  const [customAnnouncementActive, setCustomAnnouncementActive] = useState(Boolean(platformSettings.announcementActive));
  const [customAllowCrossUniv, setCustomAllowCrossUniv] = useState(platformSettings.allowCrossUniversityDiscovery);
  const [customMaxAdvanceDays, setCustomMaxAdvanceDays] = useState(platformSettings.defaultAdvanceBookingDays);
  const [customAutoConflict, setCustomAutoConflict] = useState(platformSettings.autoConflictDetection);
  const [customRequireEmailVerify, setCustomRequireEmailVerify] = useState(platformSettings.requireInstitutionalEmailVerification);
  const [customMaxDurationHours, setCustomMaxDurationHours] = useState(platformSettings.maxBookingDurationHours ?? 8);
  const [customMinLeadHours, setCustomMinLeadHours] = useState(platformSettings.minLeadTimeHours ?? 2);
  const [customMaxPendingPerUser, setCustomMaxPendingPerUser] = useState(platformSettings.maxPendingBookingsPerUser ?? 5);
  const [customRequireExtApproval, setCustomRequireExtApproval] = useState(platformSettings.requireExternalBookingApproval ?? true);
  const [customEnforceAccessCodes, setCustomEnforceAccessCodes] = useState(platformSettings.enforceFacilityAccessCodes ?? true);
  const [customRulesList, setCustomRulesList] = useState<string[]>(platformSettings.customPlatformRules || []);
  const [newRuleInput, setNewRuleInput] = useState('');

  useEffect(() => {
    setCustomPlatformName(platformSettings.platformName);
    setCustomTagline(platformSettings.platformTagline);
    setCustomAnnouncement(platformSettings.globalAnnouncement);
    setCustomAnnouncementActive(Boolean(platformSettings.announcementActive));
    setCustomAllowCrossUniv(platformSettings.allowCrossUniversityDiscovery);
    setCustomMaxAdvanceDays(platformSettings.defaultAdvanceBookingDays);
    setCustomAutoConflict(platformSettings.autoConflictDetection);
    setCustomRequireEmailVerify(platformSettings.requireInstitutionalEmailVerification);
    setCustomMaxDurationHours(platformSettings.maxBookingDurationHours ?? 8);
    setCustomMinLeadHours(platformSettings.minLeadTimeHours ?? 2);
    setCustomMaxPendingPerUser(platformSettings.maxPendingBookingsPerUser ?? 5);
    setCustomRequireExtApproval(platformSettings.requireExternalBookingApproval ?? true);
    setCustomEnforceAccessCodes(platformSettings.enforceFacilityAccessCodes ?? true);
    setCustomRulesList(platformSettings.customPlatformRules || []);
  }, [platformSettings]);

  // Platform metrics
  const totalUniversities = allInstitutions.length;
  const totalFacilities = allFacilities.length;
  const totalBookingsCount = allBookings.length;
  const approvedBookingsCount = allBookings.filter((b) => b.status === 'approved').length;

  // Fetch security activities from server and merge with local audit cache
  const fetchSecurityActivities = async () => {
    setSecurityLoading(true);
    try {
      const token = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => null) : null;
      const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      const [resActs, resStat] = await Promise.all([
        fetch('/api/superadmin/login-activities', { headers: authHeaders }).catch(() => null),
        fetch('/api/superadmin/security-status', { headers: authHeaders }).catch(() => null),
      ]);

      let serverActivities: LoginSecurityEvent[] = [];
      if (resActs && resActs.ok) {
        const data = await resActs.json();
        if (data.activities && Array.isArray(data.activities)) {
          serverActivities = data.activities;
        }
      }

      // Combine and deduplicate in-memory session events + server audit records (never localStorage)
      const seen = new Set<string>();
      const deduplicated: LoginSecurityEvent[] = [];

      for (const act of [...loginSecurityEvents, ...serverActivities]) {
        const key = act.id || `${act.accountEmail}-${act.timestamp}-${act.eventType}`;
        if (!seen.has(key)) {
          seen.add(key);
          deduplicated.push(act);
        }
      }

      // Sort newest first
      deduplicated.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      setSecurityActivities(deduplicated);

      const liveSessions = deduplicated.filter((a) => a.sessionActive).length;

      if (resStat && resStat.ok) {
        const statData = await resStat.json();
        setSecuritySummary({
          ...statData,
          activeSessionsCount: Math.max(liveSessions, statData.activeSessionsCount || 1),
          securityEventsCount: deduplicated.length,
        });
      } else {
        setSecuritySummary((prev) => ({
          ...prev,
          activeSessionsCount: Math.max(1, liveSessions),
          securityEventsCount: deduplicated.length,
        }));
      }
    } catch {
      // Fall back silently to in-memory session events
    } finally {
      setSecurityLoading(false);
    }
  };

  useEffect(() => {
    if (adminSection === 'users-security' && usersSecuritySubTab === 'security') {
      fetchSecurityActivities();
    }
  }, [adminSection, usersSecuritySubTab]);

  const handleRevokeSession = async (activityId: string) => {
    try {
      const token = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => null) : null;
      await fetch('/api/superadmin/revoke-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ activityId }),
      }).catch(() => null);

      revokeSecurityEvent(activityId);
      setSecurityActivities((prev) =>
        prev.map((a) =>
          a.id === activityId ? { ...a, sessionActive: false, eventType: 'SESSION_REVOKED' as const } : a
        )
      );

      addToast('success', 'Session Terminated', 'The user session was successfully revoked.');
    } catch {
      addToast('error', 'Revoke Failed', 'Network error while revoking session.');
    }
  };

  const filteredInstitutions = useMemo(() => {
    return allInstitutions.filter((inst) => {
      const matchesSearch = 
        inst.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        inst.shortName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        inst.campus.toLowerCase().includes(searchQuery.toLowerCase()) ||
        inst.assignedAdminName.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesType = filterType === 'all' || inst.type.toLowerCase() === filterType.toLowerCase();
      return matchesSearch && matchesType;
    });
  }, [allInstitutions, searchQuery, filterType]);

  const filteredSecurityActivities = useMemo(() => {
    return securityActivities.filter((act) => {
      if (securityFilterRole !== 'all' && act.role !== securityFilterRole) return false;
      if (securityFilterStatus !== 'all' && act.status !== securityFilterStatus) return false;
      if (securitySearch.trim()) {
        const q = securitySearch.toLowerCase();
        return (
          act.accountEmail.toLowerCase().includes(q) ||
          act.ipAddress.includes(q) ||
          (act.institutionName && act.institutionName.toLowerCase().includes(q)) ||
          act.eventType.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [securityActivities, securityFilterRole, securityFilterStatus, securitySearch]);

  const filteredUsers = useMemo(() => {
    return registeredUsers.filter((u) => {
      if (userInstFilter !== 'all' && u.institutionId !== userInstFilter) return false;
      if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
      if (userSearch.trim()) {
        const q = userSearch.toLowerCase();
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.organizationOrDept.toLowerCase().includes(q) ||
          u.userType.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [registeredUsers, userInstFilter, userRoleFilter, userSearch]);

  const handleRegisterUniversity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !shortName.trim() || !campus.trim()) {
      addToast('error', 'Missing Information', 'Please complete university name, code, and campus.');
      return;
    }

    addInstitution({
      name: name.trim(),
      shortName: shortName.trim().toUpperCase(),
      campus: campus.trim(),
      city: city.trim() || 'Cebu City',
      type: instType,
      isPilot: false,
      status: 'active',
      subscriptionPlan: plan,
      contactName: contactName.trim() || 'Institutional Representative',
      contactEmail: contactEmail.trim() || `contact@${shortName.toLowerCase().replace(/[^a-z]/g, '')}.edu.ph`,
      assignedAdminName: adminName.trim() || 'Facilities Coordinator',
      assignedAdminEmail: adminEmail.trim() || `facilities@${shortName.toLowerCase().replace(/[^a-z]/g, '')}.edu.ph`,
      statusNote: `${plan} Institutional Subscription · Active Workspace`,
      allowExternalBookings: allowExternal,
      bookingPolicy: policy,
      externalBookingNotice: allowExternal
        ? 'External reservations permitted subject to host dean / facility administrator approval.'
        : 'Internal Bookings Only: Reserved strictly for enrolled students and university personnel.',
    });

    // Reset form
    setName('');
    setShortName('');
    setCampus('');
    setContactName('');
    setContactEmail('');
    setAdminName('');
    setAdminEmail('');
    setShowAddModal(false);
  };

  const handleUpdateUniversity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInst) return;

    updateInstitution(editingInst.id, {
      name: editingInst.name,
      shortName: editingInst.shortName,
      campus: editingInst.campus,
      type: editingInst.type,
      subscriptionPlan: editingInst.subscriptionPlan,
      status: editingInst.status,
      contactName: editingInst.contactName,
      contactEmail: editingInst.contactEmail,
      assignedAdminName: editingInst.assignedAdminName,
      assignedAdminEmail: editingInst.assignedAdminEmail,
      allowExternalBookings: editingInst.allowExternalBookings,
      bookingPolicy: editingInst.bookingPolicy,
      externalBookingNotice: editingInst.externalBookingNotice,
    });

    setEditingInst(null);
  };

  const handleSavePlatformSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updatePlatformSettings({
      platformName: customPlatformName.trim() || 'SmartSpace',
      platformTagline: customTagline.trim(),
      globalAnnouncement: customAnnouncement.trim(),
      announcementActive: customAnnouncementActive,
      allowCrossUniversityDiscovery: customAllowCrossUniv,
      defaultAdvanceBookingDays: Math.max(1, Math.min(365, Number(customMaxAdvanceDays) || 30)),
      autoConflictDetection: customAutoConflict,
      requireInstitutionalEmailVerification: customRequireEmailVerify,
      maxBookingDurationHours: Math.max(1, Math.min(24, Number(customMaxDurationHours) || 8)),
      minLeadTimeHours: Math.max(0, Math.min(72, Number(customMinLeadHours) || 0)),
      maxPendingBookingsPerUser: Math.max(1, Math.min(20, Number(customMaxPendingPerUser) || 5)),
      requireExternalBookingApproval: customRequireExtApproval,
      enforceFacilityAccessCodes: customEnforceAccessCodes,
      customPlatformRules: customRulesList.map((r) => r.trim()).filter(Boolean).slice(0, 20),
    });
  };

  const handleAddPlatformRule = () => {
    const trimmed = newRuleInput.trim();
    if (!trimmed) return;
    if (customRulesList.length >= 20) {
      addToast('warning', 'Rule Limit Reached', 'You can add up to 20 custom platform rules.');
      return;
    }
    setCustomRulesList((prev) => [...prev, trimmed]);
    setNewRuleInput('');
  };

  const handleSwitchToUniversity = (instId: string, roleToAssume: 'university_admin' | 'student') => {
    setInstitutionId(instId);
    setCurrentRole(roleToAssume);
    if (roleToAssume === 'university_admin') {
      setActiveView('admin-requests');
    } else {
      setActiveView('facilities');
    }
  };

  return (
    <div className="space-y-8 py-2">
      {!hideShellChrome && (
        <>
          {/* Super Admin Executive Header */}
      <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-xl relative overflow-hidden">
        <div className="relative z-10 max-w-4xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-semibold border border-indigo-400/30">
            <ShieldCheck className="w-4 h-4 text-indigo-400" />
            <span>SmartSpace Platform Super Administrator</span>
          </div>

          <div className="space-y-1">
            <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
              Institutional Network & Security Console
            </h2>
            <p className="text-sm sm:text-base text-slate-300">
              Manage participating higher education institutions, audit real-time login security activities, configure user account roles, and enforce cross-university reservation governance.
            </p>
          </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              onClick={() => setShowAddModal(true)}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg transition-all flex items-center gap-2 cursor-pointer active:scale-98"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Enroll University</span>
            </button>
          </div>
        </div>
      </div>

      {/* Platform Network KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Universities</span>
            <Building2 className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">{totalUniversities}</div>
          <p className="text-[11px] text-slate-500">Active schools</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Active Spaces</span>
            <Layers className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">{totalFacilities}</div>
          <p className="text-[11px] text-slate-500">Across all campuses</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Bookings</span>
            <CalendarCheck2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">{totalBookingsCount}</div>
          <p className="text-[11px] text-slate-500">{approvedBookingsCount} approved</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Security</span>
            <Lock className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-600">Active</div>
          <p className="text-[11px] text-slate-500 tabular-nums">{securitySummary.activeSessionsCount} live session(s)</p>
        </div>
      </div>

      {/* Super Admin Section Navigation Bar */}
      <div className="flex border-b border-slate-200 gap-1 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setAdminSection('institutions')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 ${
            adminSection === 'institutions'
              ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Universities ({allInstitutions.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setAdminSection('calendar')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 ${
            adminSection === 'calendar'
              ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <CalendarCheck2 className="w-4 h-4 text-indigo-600" />
          <span>Network Calendar</span>
        </button>

        <button
          type="button"
          onClick={() => setAdminSection('onboarding')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 ${
            adminSection === 'onboarding'
              ? 'border-purple-600 text-purple-700 bg-white rounded-t-lg'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShieldAlert className="w-4 h-4 text-purple-600" />
          <span>Onboarding &amp; Demos</span>
          {institutionalRegistrations.filter((r) => r.status === 'pending').length > 0 && (
            <span className="ml-1 px-1.5 py-0.2 rounded-full bg-purple-600 text-white text-[10px] font-black">
              {institutionalRegistrations.filter((r) => r.status === 'pending').length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setAdminSection('users-security')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 ${
            adminSection === 'users-security'
              ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-4 h-4 text-indigo-600" />
          <span>Users &amp; Security ({registeredUsers.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setAdminSection('ai-automation')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 ${
            adminSection === 'ai-automation'
              ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Bot className="w-4 h-4 text-indigo-600" />
          <span>Automation &amp; Email</span>
        </button>

        <button
          type="button"
          onClick={() => setAdminSection('platform-settings')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 ${
            adminSection === 'platform-settings'
              ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Sliders className="w-4 h-4 text-indigo-600" />
          <span>Rules &amp; Settings</span>
        </button>
      </div>
        </>
      )}


      {/* SECTION: NETWORK RESERVATION CALENDAR (Read-only overview) */}
      {adminSection === 'calendar' && (
        <ReservationCalendar
          bookings={allBookings}
          facilities={allFacilities}
          institutions={allInstitutions}
          viewerRole="super-admin"
          currentUser={currentUser}
          institutionId={allInstitutions[0]?.id || ''}
          checkConflict={checkTimeConflict}
          allowCreate={false}
          defaultView="week"
        />
      )}

      {/* SECTION: UNIFIED USERS & SECURITY */}
      {adminSection === 'users-security' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-5 h-5 text-indigo-600" />
                  <span>Users &amp; Login Security</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage campus user roles and review sign-in activity across participating schools.
                </p>
              </div>

              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setUsersSecuritySubTab('users')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    usersSecuritySubTab === 'users'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  User Accounts ({registeredUsers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setUsersSecuritySubTab('security')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    usersSecuritySubTab === 'security'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Login Activity
                </button>
              </div>
            </div>

            {usersSecuritySubTab === 'users' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Search by name, email, or department..."
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                    />
                  </div>

                  <select
                    value={userInstFilter}
                    onChange={(e) => setUserInstFilter(e.target.value)}
                    className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">All Universities</option>
                    {allInstitutions.map((i) => (
                      <option key={i.id} value={i.id}>{i.shortName} · {i.name}</option>
                    ))}
                  </select>

                  <select
                    value={userRoleFilter}
                    onChange={(e) => setUserRoleFilter(e.target.value)}
                    className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">All Roles</option>
                    <option value="student">Student / Org Officer</option>
                    <option value="faculty">Faculty Member</option>
                  </select>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                        <th className="py-3 px-4">Full Name</th>
                        <th className="py-3 px-4">Email</th>
                        <th className="py-3 px-4">Campus</th>
                        <th className="py-3 px-4">Organization / Dept</th>
                        <th className="py-3 px-4">Role</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredUsers.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-center py-8 text-slate-400">
                            No user accounts found matching your filter.
                          </td>
                        </tr>
                      ) : (
                        filteredUsers.map((u) => {
                          const inst = allInstitutions.find((i) => i.id === u.institutionId);
                          return (
                            <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 px-4 font-bold text-slate-900">{u.fullName}</td>
                              <td className="py-3 px-4 text-slate-600 font-mono text-[11px]">{u.email}</td>
                              <td className="py-3 px-4 font-medium text-slate-800">
                                {inst ? inst.shortName : u.institutionId}
                              </td>
                              <td className="py-3 px-4 text-slate-600">{u.organizationOrDept}</td>
                              <td className="py-3 px-4">
                                <select
                                  value={u.role}
                                  onChange={(e) => updateUserAccountRole(u.id, e.target.value as UserRole)}
                                  className="px-2 py-1 text-[11px] font-semibold bg-white border border-slate-200 rounded"
                                >
                                  <option value="student">Student</option>
                                  <option value="faculty">Faculty</option>
                                </select>
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                    u.status === 'active'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-red-100 text-red-800'
                                  }`}
                                >
                                  {u.status}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                {u.status === 'active' ? (
                                  <button
                                    type="button"
                                    onClick={() => updateUserAccountStatus(u.id, 'suspended')}
                                    className="px-2.5 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold text-[11px] border border-amber-200 transition-colors cursor-pointer"
                                  >
                                    Suspend
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => updateUserAccountStatus(u.id, 'active')}
                                    className="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-[11px] border border-emerald-200 transition-colors cursor-pointer"
                                  >
                                    Activate
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {usersSecuritySubTab === 'security' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Filter by email, IP address, or university..."
                      value={securitySearch}
                      onChange={(e) => setSecuritySearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                    />
                  </div>

                  <select
                    value={securityFilterRole}
                    onChange={(e) => setSecurityFilterRole(e.target.value)}
                    className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">All Roles</option>
                    <option value="super_admin">Super Admin</option>
                    <option value="university_admin">University Admin</option>
                    <option value="faculty">Faculty</option>
                    <option value="student">Student</option>
                  </select>

                  <select
                    value={securityFilterStatus}
                    onChange={(e) => setSecurityFilterStatus(e.target.value)}
                    className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">All Statuses</option>
                    <option value="success">Successful Login</option>
                    <option value="failed">Failed Attempt</option>
                  </select>

                  <button
                    type="button"
                    onClick={fetchSecurityActivities}
                    disabled={securityLoading}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${securityLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                        <th className="py-3 px-4">Account</th>
                        <th className="py-3 px-4">Role</th>
                        <th className="py-3 px-4">Campus</th>
                        <th className="py-3 px-4">Time</th>
                        <th className="py-3 px-4">Event</th>
                        <th className="py-3 px-4 text-right">Session</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredSecurityActivities.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="text-center py-8 text-slate-400">
                            No recent login events match your filter.
                          </td>
                        </tr>
                      ) : (
                        filteredSecurityActivities.map((act) => (
                          <tr key={act.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 px-4 font-medium text-slate-900">{act.accountEmail}</td>
                            <td className="py-3 px-4">
                              <span className="capitalize px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                                {act.role.replace('_', ' ')}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              {act.institutionName || 'Platform'}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap text-slate-800 font-medium tabular-nums">
                              {act.formattedDate} · <span className="font-bold text-indigo-700">{act.formattedTime}</span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              {act.status === 'success' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  {act.eventType}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-800 text-[10px] font-bold">
                                  <ShieldAlert className="w-3 h-3 text-red-600" />
                                  {act.eventType}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {act.sessionActive ? (
                                <button
                                  type="button"
                                  onClick={() => handleRevokeSession(act.id)}
                                  className="px-2.5 py-1 rounded bg-red-50 hover:bg-red-100 text-red-700 font-semibold text-[11px] border border-red-200 transition-colors cursor-pointer"
                                >
                                  Revoke
                                </button>
                              ) : (
                                <span className="text-[11px] text-slate-400">Ended</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION: PLATFORM RULES, SETTINGS & WORKSPACE APPEARANCE */}
      {adminSection === 'platform-settings' && (
        <div className="space-y-5">
          <form onSubmit={handleSavePlatformSettings} className="space-y-5">
            {/* Card 1: Booking Rules & Limits */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-6">
              <div className="pb-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <Sliders className="w-5 h-5 text-indigo-600" />
                    <span>Platform Rules &amp; Booking Governance</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Set clear scheduling limits, conflict checks, and campus access rules applied across the network.
                  </p>
                </div>
              </div>

              {/* Numeric Limits Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-1">
                  <label htmlFor="sa-advance-days" className="text-xs font-bold text-slate-700 block">
                    Advance Booking Window (Days)
                  </label>
                  <input
                    id="sa-advance-days"
                    type="number"
                    min={1}
                    max={365}
                    value={customMaxAdvanceDays}
                    onChange={(e) => setCustomMaxAdvanceDays(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 tabular-nums"
                  />
                  <span className="text-[11px] text-slate-500 block">How far ahead users can book</span>
                </div>

                <div className="space-y-1">
                  <label htmlFor="sa-max-duration" className="text-xs font-bold text-slate-700 block">
                    Max Hours Per Booking
                  </label>
                  <input
                    id="sa-max-duration"
                    type="number"
                    min={1}
                    max={24}
                    value={customMaxDurationHours}
                    onChange={(e) => setCustomMaxDurationHours(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 tabular-nums"
                  />
                  <span className="text-[11px] text-slate-500 block">Maximum duration per request</span>
                </div>

                <div className="space-y-1">
                  <label htmlFor="sa-min-lead" className="text-xs font-bold text-slate-700 block">
                    Minimum Lead Time (Hours)
                  </label>
                  <input
                    id="sa-min-lead"
                    type="number"
                    min={0}
                    max={72}
                    value={customMinLeadHours}
                    onChange={(e) => setCustomMinLeadHours(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 tabular-nums"
                  />
                  <span className="text-[11px] text-slate-500 block">Notice needed before event</span>
                </div>

                <div className="space-y-1">
                  <label htmlFor="sa-max-pending" className="text-xs font-bold text-slate-700 block">
                    Max Pending Per User
                  </label>
                  <input
                    id="sa-max-pending"
                    type="number"
                    min={1}
                    max={20}
                    value={customMaxPendingPerUser}
                    onChange={(e) => setCustomMaxPendingPerUser(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 tabular-nums"
                  />
                  <span className="text-[11px] text-slate-500 block">Active unreviewed cap</span>
                </div>
              </div>

              {/* Policy Toggles */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={customAutoConflict}
                    onChange={(e) => setCustomAutoConflict(e.target.checked)}
                    className="w-4 h-4 mt-0.5 text-indigo-600 rounded shrink-0"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    Block Overlapping Bookings
                    <span className="block text-[11px] font-normal text-slate-600 mt-0.5">
                      Automatically prevents double-booking the same room and time slot.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={customAllowCrossUniv}
                    onChange={(e) => setCustomAllowCrossUniv(e.target.checked)}
                    className="w-4 h-4 mt-0.5 text-indigo-600 rounded shrink-0"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    Allow Cross-University Discovery
                    <span className="block text-[11px] font-normal text-slate-600 mt-0.5">
                      Lets users browse partner campus spaces when allowed by host policy.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={customRequireExtApproval}
                    onChange={(e) => setCustomRequireExtApproval(e.target.checked)}
                    className="w-4 h-4 mt-0.5 text-indigo-600 rounded shrink-0"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    Require Host Approval for External Users
                    <span className="block text-[11px] font-normal text-slate-600 mt-0.5">
                      External school requests stay pending until the host facility handler approves.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={customEnforceAccessCodes}
                    onChange={(e) => setCustomEnforceAccessCodes(e.target.checked)}
                    className="w-4 h-4 mt-0.5 text-indigo-600 rounded shrink-0"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    Enforce Facility Handler Access Codes
                    <span className="block text-[11px] font-normal text-slate-600 mt-0.5">
                      School admins can only manage another school&apos;s space if permitted or unlocked by code.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer md:col-span-2">
                  <input
                    type="checkbox"
                    checked={customRequireEmailVerify}
                    onChange={(e) => setCustomRequireEmailVerify(e.target.checked)}
                    className="w-4 h-4 mt-0.5 text-indigo-600 rounded shrink-0"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    Require Verified Institutional Email
                    <span className="block text-[11px] font-normal text-slate-600 mt-0.5">
                      Users must sign in with a verified Google account to submit or manage reservations.
                    </span>
                  </span>
                </label>
              </div>

              {/* Custom Rule Clauses */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Custom Rules Shown on Reservation Forms ({customRulesList.length}/20)
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Add or remove plain-language rules displayed to every requester before submitting a booking.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newRuleInput}
                    onChange={(e) => setNewRuleInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddPlatformRule();
                      }
                    }}
                    placeholder="e.g. Upload dean endorsement for events exceeding 150 attendees."
                    className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddPlatformRule}
                    disabled={!newRuleInput.trim()}
                    className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Rule</span>
                  </button>
                </div>

                {customRulesList.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-2">No custom rules configured yet.</p>
                ) : (
                  <div className="space-y-2">
                    {customRulesList.map((rule, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                      >
                        <span className="text-[11px] font-bold text-slate-400 tabular-nums w-5 text-center shrink-0">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          value={rule}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCustomRulesList((prev) => prev.map((r, i) => (i === idx ? val : r)));
                          }}
                          className="flex-1 text-xs font-medium text-slate-800 bg-transparent focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setCustomRulesList((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={`Remove rule ${idx + 1}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Branding & Announcement Banner */}
              <div className="space-y-4 pt-3 border-t border-slate-100">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Platform Identity &amp; Announcement Banner
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label htmlFor="sa-platform-name" className="text-xs font-bold text-slate-700">Platform Name</label>
                    <input
                      id="sa-platform-name"
                      type="text"
                      value={customPlatformName}
                      onChange={(e) => setCustomPlatformName(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="sa-platform-tagline" className="text-xs font-bold text-slate-700">Tagline</label>
                    <input
                      id="sa-platform-tagline"
                      type="text"
                      value={customTagline}
                      onChange={(e) => setCustomTagline(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="sa-announcement-banner" className="text-xs font-bold text-slate-700">
                      Announcement Banner Text
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={customAnnouncementActive}
                        onChange={(e) => setCustomAnnouncementActive(e.target.checked)}
                        className="w-3.5 h-3.5 text-indigo-600 rounded"
                      />
                      <span>Show banner across portals</span>
                    </label>
                  </div>
                  <textarea
                    id="sa-announcement-banner"
                    rows={2}
                    value={customAnnouncement}
                    onChange={(e) => setCustomAnnouncement(e.target.value)}
                    placeholder="Optional notice shown at the top of user and admin dashboards..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  Save Rules &amp; Settings
                </button>
              </div>
            </div>
          </form>

          {/* Card 2: Super Admin Workspace Background Customization */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
            <WorkspaceBackgroundCustomizer
              portalRole="super_admin"
              userKey={currentUser?.email}
            />
          </div>
        </div>
      )}

      {/* SECTION: UNIFIED ONBOARDING & DEMO INQUIRIES */}
      {adminSection === 'onboarding' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden space-y-5 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-purple-600" />
                <span>School Onboarding &amp; Demo Inquiries</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Review university registration applications and follow up on pilot demo requests.
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setOnboardingSubTab('registrations')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  onboardingSubTab === 'registrations'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                School Applications ({institutionalRegistrations.filter((r) => r.status === 'pending').length} pending)
              </button>
              <button
                type="button"
                onClick={() => setOnboardingSubTab('demos')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  onboardingSubTab === 'demos'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Demo Inquiries ({demoRequests.length})
              </button>
            </div>
          </div>

          {onboardingSubTab === 'registrations' && (
            <div className="space-y-4">
              {institutionalRegistrations.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-500">
                  No institutional applications submitted yet.
                </div>
              ) : (
                institutionalRegistrations.map((req) => (
                  <div
                    key={req.id}
                    className={`p-5 rounded-2xl border transition-all space-y-3 ${
                      req.status === 'pending'
                        ? 'border-purple-200 bg-purple-50/30'
                        : req.status === 'approved'
                        ? 'border-emerald-200 bg-emerald-50/20'
                        : 'border-red-200 bg-red-50/20 opacity-75'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-bold text-slate-900">
                            {req.institutionName}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700">
                            {req.institutionType}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              req.status === 'pending'
                                ? 'bg-amber-100 text-amber-800'
                                : req.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {req.status}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-600">
                          <div>
                            <span className="text-slate-400 block text-[10px]">Contact Person</span>
                            <strong>{req.contactPerson}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">Official Email</span>
                            <span>{req.officialEmail}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">Contact Number</span>
                            <span>{req.contactNumber}</span>
                          </div>
                        </div>

                        {req.rejectionReason && (
                          <p className="text-xs text-red-700 bg-red-50 p-2 rounded-lg border border-red-200">
                            <strong>Decline Reason:</strong> {req.rejectionReason}
                          </p>
                        )}
                      </div>

                      {req.status === 'pending' && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => approveInstitutionalRegistration(req.id)}
                            className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Approve &amp; Activate</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeclineTargetId(req.id);
                              setDeclineReasonInput('');
                            }}
                            className="px-3 py-2 rounded-xl border border-red-200 hover:bg-red-50 text-red-700 text-xs font-bold transition-colors cursor-pointer"
                          >
                            Decline
                          </button>
                        </div>
                      )}
                    </div>

                    {declineTargetId === req.id && (
                      <div className="pt-3 border-t border-purple-200/70 flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={declineReasonInput}
                          onChange={(e) => setDeclineReasonInput(e.target.value)}
                          placeholder="Enter brief reason for declining this application..."
                          className="flex-1 px-3 py-2 text-xs bg-white border border-red-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-400"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={!declineReasonInput.trim()}
                            onClick={() => {
                              rejectInstitutionalRegistration(req.id, declineReasonInput.trim());
                              setDeclineTargetId(null);
                              setDeclineReasonInput('');
                            }}
                            className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                          >
                            Confirm Decline
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeclineTargetId(null)}
                            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {onboardingSubTab === 'demos' && (
            <div className="space-y-3">
              {demoRequests.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-500">
                  No pilot demo inquiries received yet.
                </div>
              ) : (
                demoRequests.map((d) => (
                  <div key={d.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">{d.institutionName}</span>
                        {d.institutionType && (
                          <span className="px-2 py-0.5 rounded bg-slate-200/70 text-slate-700 text-[10px] font-semibold">
                            {d.institutionType}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                          {d.estimatedFacilities}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-400">Submitted: {d.submittedAt}</span>
                        <button
                          type="button"
                          onClick={() => runConciergeForDemo(d.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#0077C8] hover:bg-[#0060a3] text-white font-bold text-[10px] flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>{d.aiTeamSummary ? 'Update Draft Reply' : 'Draft Reply'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-slate-600">
                      <div>Contact: <strong>{d.contactName}</strong> ({d.designation})</div>
                      <div>Email: <strong>{d.contactEmail}</strong></div>
                      <div>Phone: <strong>{d.contactNumber}</strong></div>
                    </div>

                    {d.message && (
                      <p className="text-[11px] text-slate-600 bg-white p-2.5 rounded-xl border border-slate-200">
                        &ldquo;{d.message}&rdquo;
                      </p>
                    )}

                    {(d.aiTeamSummary || d.aiEmailDraft) && (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
                        {d.aiTeamSummary && (
                          <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-900">
                              Summary
                            </div>
                            <p className="text-[11px] text-slate-700 leading-relaxed">{d.aiTeamSummary}</p>
                          </div>
                        )}
                        {d.aiEmailDraft && (
                          <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0077C8]">
                              Draft Reply
                            </div>
                            <p className="text-[11px] text-slate-700 whitespace-pre-line leading-relaxed">{d.aiEmailDraft}</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION: ACTIVE UNIVERSITIES MANAGEMENT */}
      {adminSection === 'institutions' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Table Header Controls */}
          <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Registered Higher Education Institutions
                </h2>
                <p className="text-xs text-slate-500">
                  Configure institution accounts, subscription tiers, external reservation policies, and authorized facility administrators.
                </p>
              </div>

              <button
                onClick={() => setShowAddModal(true)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 self-start sm:self-auto"
              >
                <PlusCircle className="w-3.5 h-3.5 text-indigo-400" />
                <span>Enroll University</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search by university name, short code, or admin..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                />
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <button
                  onClick={() => setFilterType('all')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                    filterType === 'all' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  All Institutions ({allInstitutions.length})
                </button>
                <button
                  onClick={() => setFilterType('public')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                    filterType === 'public' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Public
                </button>
                <button
                  onClick={() => setFilterType('private')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                    filterType === 'private' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Private
                </button>
              </div>
            </div>
          </div>

          {/* Institutions List */}
          <div className="divide-y divide-slate-100">
            {filteredInstitutions.map((inst) => {
              const instFacilitiesCount = allFacilities.filter((f) => f.institutionId === inst.id).length;
              const instBookingsCount = allBookings.filter((b) => b.institutionId === inst.id).length;

              return (
                <div key={inst.id} className="p-5 sm:p-6 hover:bg-slate-50/70 transition-colors">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-2 max-w-xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-black text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                          {inst.shortName}
                        </span>
                        <h3 className="text-base font-bold text-slate-900">
                          {inst.name}
                        </h3>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700">
                          {inst.type}
                        </span>
                        {inst.bookingPolicy === 'internal_only' ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            Internal Bookings Only
                          </span>
                        ) : inst.bookingPolicy === 'approval_required' ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                            Approval Required
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            External Bookings Allowed
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          {inst.campus}, {inst.city}
                        </span>
                        <span>·</span>
                        <span>{instFacilitiesCount} bookable spaces</span>
                        <span>·</span>
                        <span>{instBookingsCount} reservation records</span>
                      </div>

                      <div className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-200/80">
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Assigned Campus Facility Admin</span>
                        <strong>{inst.assignedAdminName}</strong> · <span className="font-mono text-[11px] text-slate-500">{inst.assignedAdminEmail}</span>
                      </div>
                    </div>

                    {/* Quick Access Switch Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleSwitchToUniversity(inst.id, 'university_admin')}
                        className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                        title={`Manage ${inst.shortName} as Facility Admin`}
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        <span>Manage Campus</span>
                      </button>

                      <button
                        onClick={() => setEditingInst(inst)}
                        className="p-2 border border-slate-200 hover:bg-slate-100 rounded-xl text-slate-600 transition-colors cursor-pointer"
                        title="Edit Institution Configuration"
                      >
                        <Settings className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION: AUTOMATION & EMAIL DISPATCH MONITOR */}
      {adminSection === 'ai-automation' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Bot className="w-5 h-5 text-indigo-600" />
                <span>AI Triage &amp; Coordinator Follow-Up</span>
              </h2>
              <p className="text-xs text-slate-500">
                Manage Gemini workflow drafts, review items waiting for sign-off, and track coordinator follow-up notes (no automated emails are sent in this pilot).
              </p>
            </div>

            <button
              type="button"
              onClick={async () => {
                setIsGeneratingAiSummary(true);
                const res = await triggerManualAIAnalysis();
                setIsGeneratingAiSummary(false);
                if (res.summary) {
                  setAiAnalysisResult(res.summary);
                }
              }}
              disabled={isGeneratingAiSummary}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-60 shrink-0 self-start sm:self-auto"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isGeneratingAiSummary ? 'Generating Summary...' : 'Run Network Summary'}</span>
            </button>
          </div>

          {/* Live AI Analysis Banner if generated */}
          {aiAnalysisResult && (
            <div className="p-4 sm:p-5 rounded-2xl bg-indigo-50 border border-indigo-200 text-slate-900 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  Gemini Model Diagnostics Brief
                </span>
                <button
                  onClick={() => setAiAnalysisResult(null)}
                  className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed font-medium">
                {aiAnalysisResult}
              </p>
            </div>
          )}

          {/* Visual AI Workflow Builder & Opal Webhook Bridge */}
          <AIWorkflowBuilderPanel />

          {/* Human-in-the-Loop Review Queue */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-amber-500" />
                  <span>Human-in-the-Loop Governance Queue</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Actions paused for Super Admin review prior to manual coordinator follow-up.
                </p>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                {aiAutomationJobs.filter((j) => j.status === 'requires_human_approval').length} Awaiting Approval
              </span>
            </div>

            {aiAutomationJobs.filter((j) => j.status === 'requires_human_approval').length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 italic bg-slate-50 rounded-xl border border-dashed border-slate-200">
                All high-priority AI automation tasks are currently approved and processed.
              </div>
            ) : (
              <div className="space-y-3">
                {aiAutomationJobs
                  .filter((j) => j.status === 'requires_human_approval')
                  .map((job) => (
                    <div
                      key={job.id}
                      className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 space-y-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 max-w-2xl">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-amber-200 text-amber-900">
                            {job.aiCategory || 'Enterprise Onboarding'}
                          </span>
                          {job.recommendedTier && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#0077C8]/10 text-[#0077C8] border border-[#0077C8]/20">
                              {job.recommendedTier}
                            </span>
                          )}
                          {job.leadWarmth && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                              {job.leadWarmth} Lead
                            </span>
                          )}
                          <span className="font-bold text-sm text-slate-900">{job.title}</span>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed font-medium">
                          {job.aiSummary}
                        </p>
                        {job.aiDraftContent && (
                          <div className="text-[11px] text-slate-600 bg-white/80 p-2.5 rounded-lg border border-amber-200/80 italic whitespace-pre-line">
                            "{job.aiDraftContent}"
                          </div>
                        )}
                        <div className="text-[10px] text-slate-500 flex items-center gap-3">
                          <span>Suggested Lead: <strong>{job.suggestedSuperAdmin || 'Rash, Karl, Angel & Krisha'}</strong></span>
                          <span>·</span>
                          <span>Logged: {formatDateTime12Hour(job.createdAt)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => approveAIJob(job.id)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Approve Draft</span>
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* Automation Jobs Queue */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Activity className="w-5 h-5 text-indigo-600" />
                  <span>Agent Task Execution Queue</span>
                </h3>
                <p className="text-xs text-slate-500">AI categorization, permit reference summaries, and draft generation flows</p>
              </div>
              <span className="text-xs text-slate-500 font-medium">
                {aiAutomationJobs.length} Tasks Recorded
              </span>
            </div>

            <div className="space-y-3">
              {aiAutomationJobs.map((job) => (
                <div
                  key={job.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2 hover:bg-slate-50 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                        job.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : job.status === 'requires_human_approval'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}>
                        {job.status.replace(/_/g, ' ')}
                      </span>
                      <span className="text-xs font-bold text-slate-900">{job.title}</span>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <span>{formatDateTime12Hour(job.createdAt)}</span>
                      {job.status === 'failed' && (
                        <button
                          onClick={() => retryAIJob(job.id)}
                          className="px-2.5 py-1 rounded bg-indigo-600 text-white font-bold text-[10px] hover:bg-indigo-700 cursor-pointer"
                        >
                          Retry Task
                        </button>
                      )}
                    </div>
                  </div>

                  {job.aiSummary && (
                    <p className="text-xs text-slate-600 leading-relaxed font-medium">
                      {job.aiSummary}
                    </p>
                  )}

                  {/* Execution Logs */}
                  <div className="pt-2 border-t border-slate-200/70 space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Execution Trace &amp; Verification Logs:
                    </span>
                    <div className="flex flex-wrap gap-2 text-[10px] font-mono text-slate-600">
                      {job.executionLogs.map((log, idx) => (
                        <span key={idx} className="bg-white px-2 py-0.5 rounded border border-slate-200">
                          {log}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Coordinator Follow-Up & Draft Queue (No Automated Outbound Email) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Send className="w-5 h-5 text-indigo-600" />
                  <span>Coordinator Follow-Up &amp; Draft Queue</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Prepared triage drafts for manual team follow-up. Automated outbound emails are not sent in this pilot—use your campus email client to send replies.
                </p>
              </div>
              <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200">
                Manual Email Only
              </span>
            </div>

            {emailDeliveryRecords.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 italic bg-slate-50 rounded-xl border border-dashed border-slate-200">
                No follow-up drafts logged yet. When demo inquiries are triaged, draft follow-up items appear here for manual coordinator review.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                      <th className="py-2.5 px-3">Subject &amp; Draft Note</th>
                      <th className="py-2.5 px-3">Inquiry Type</th>
                      <th className="py-2.5 px-3">Target Reviewers</th>
                      <th className="py-2.5 px-3">Logged</th>
                      <th className="py-2.5 px-3">Draft Status</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {emailDeliveryRecords.map((del) => (
                      <tr key={del.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-3 font-semibold text-slate-900 max-w-xs truncate">
                          {del.subject}
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold text-[10px] border border-indigo-200">
                            {del.inquiryType || 'General'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-600">
                          <span className="font-medium">
                            {del.recipientCount} Provisioned Super Admins
                          </span>
                          <span className="block text-[10px] text-slate-500 font-medium">
                            Local queue · manual follow-up
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                          {del.formattedTime} ({formatDateTime12Hour(del.timestamp).split(',')[0]})
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800">
                            {del.status === 'delivered' ? 'Legacy Draft' : 'Draft Ready'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <button
                            onClick={() => retryEmailDelivery(del.id)}
                            className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[10px] transition-colors cursor-pointer"
                          >
                            Mark for Manual Send
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADD UNIVERSITY MODAL */}
      {showAddModal && (

        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sa-add-univ-title"
            className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="p-6 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 id="sa-add-univ-title" className="text-base font-bold">Register New Higher Education Institution</h3>
                <p className="text-xs text-slate-300 mt-0.5">Enroll an accredited university onto SmartSpace multi-tenant network.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close register institution modal"
                className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleRegisterUniversity} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="space-y-1">
                <label htmlFor="sa-add-inst-name" className="text-xs font-bold text-slate-700">Official Institution Name *</label>
                <input
                  id="sa-add-inst-name"
                  type="text"
                  required
                  placeholder="e.g. Southwestern University PHINMA"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="sa-add-inst-short" className="text-xs font-bold text-slate-700">Acronym / Code *</label>
                  <input
                    id="sa-add-inst-short"
                    type="text"
                    required
                    placeholder="e.g. SWU"
                    value={shortName}
                    onChange={(e) => setShortName(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 uppercase font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="sa-add-inst-campus" className="text-xs font-bold text-slate-700">Campus Location *</label>
                  <input
                    id="sa-add-inst-campus"
                    type="text"
                    required
                    placeholder="e.g. Urgello Campus"
                    value={campus}
                    onChange={(e) => setCampus(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="sa-add-inst-type" className="text-xs font-bold text-slate-700">Institution Type</label>
                  <select
                    id="sa-add-inst-type"
                    value={instType}
                    onChange={(e) => setInstType(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="Private">Private University</option>
                    <option value="Public">Public State University</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="sa-add-inst-policy" className="text-xs font-bold text-slate-700">External Booking Policy</label>
                  <select
                    id="sa-add-inst-policy"
                    value={policy}
                    onChange={(e) => {
                      const p = e.target.value as any;
                      setPolicy(p);
                      setAllowExternal(p !== 'internal_only');
                    }}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="approval_required">Approval Required for External</option>
                    <option value="external_allowed">External Bookings Allowed</option>
                    <option value="internal_only">Internal Bookings Only</option>
                  </select>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <span className="text-[11px] font-bold text-slate-700 block">Initial Facility Administrator Account</span>
                <input
                  type="text"
                  placeholder="Admin Full Name (e.g. Dr. Cheryl Gantuangco)"
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg mb-2"
                />
                <input
                  type="email"
                  placeholder="Official Admin Email (e.g. facilities.admin@swu.edu.ph)"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  Confirm & Provision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT UNIVERSITY MODAL */}
      {editingInst && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingInst(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sa-edit-univ-title"
            className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="p-6 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 id="sa-edit-univ-title" className="text-base font-bold">Edit University Configuration</h3>
                <p className="text-xs text-slate-300 mt-0.5">Configure institutional workspace, policies, and credentials.</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingInst(null)}
                aria-label="Close edit university modal"
                className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleUpdateUniversity} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="space-y-1">
                <label htmlFor="sa-edit-inst-name" className="text-xs font-bold text-slate-700">University Name</label>
                <input
                  id="sa-edit-inst-name"
                  type="text"
                  value={editingInst.name}
                  onChange={(e) => setEditingInst({ ...editingInst, name: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="sa-edit-inst-tier" className="text-xs font-bold text-slate-700">Subscription Tier</label>
                  <select
                    id="sa-edit-inst-tier"
                    value={editingInst.subscriptionPlan || 'Standard'}
                    onChange={(e) => setEditingInst({ ...editingInst, subscriptionPlan: e.target.value as any })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="Pilot">Pilot Agreement</option>
                    <option value="Standard">Standard Campus</option>
                    <option value="Enterprise">Enterprise Multi-Campus</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="sa-edit-inst-status" className="text-xs font-bold text-slate-700">Account Status</label>
                  <select
                    id="sa-edit-inst-status"
                    value={editingInst.status}
                    onChange={(e) => setEditingInst({ ...editingInst, status: e.target.value as any })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="active">Active Subscription</option>
                    <option value="trial">Evaluation Trial</option>
                    <option value="inactive">Suspended</option>
                  </select>
                </div>
              </div>

              {/* Cross-University Booking Policy Controls */}
              <div className="p-3 bg-blue-50/70 rounded-xl border border-blue-200 space-y-2">
                <span className="text-[11px] font-bold text-blue-900 block flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                  Cross-University Booking Policy
                </span>
                
                <div className="space-y-1">
                  <label htmlFor="sa-edit-inst-policy" className="text-[10px] font-semibold text-slate-700">Policy Mode</label>
                  <select
                    id="sa-edit-inst-policy"
                    value={editingInst.bookingPolicy}
                    onChange={(e) => {
                      const pol = e.target.value as any;
                      setEditingInst({
                        ...editingInst,
                        bookingPolicy: pol,
                        allowExternalBookings: pol !== 'internal_only'
                      });
                    }}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="external_allowed">External Bookings Allowed</option>
                    <option value="approval_required">Approval Required for External</option>
                    <option value="internal_only">Internal Bookings Only (Strict)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="sa-edit-inst-notice" className="text-[10px] font-semibold text-slate-700">Notice Shown to External Requesters</label>
                  <textarea
                    id="sa-edit-inst-notice"
                    rows={2}
                    value={editingInst.externalBookingNotice || ''}
                    onChange={(e) => setEditingInst({ ...editingInst, externalBookingNotice: e.target.value })}
                    placeholder="Instructions or conditions for external requesters..."
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <span className="text-[11px] font-bold text-slate-700 block">Assigned University Administrator</span>
                <input
                  type="text"
                  placeholder="Admin Name"
                  value={editingInst.assignedAdminName}
                  onChange={(e) => setEditingInst({ ...editingInst, assignedAdminName: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg mb-2"
                />
                <input
                  type="email"
                  placeholder="Admin Email"
                  value={editingInst.assignedAdminEmail}
                  onChange={(e) => setEditingInst({ ...editingInst, assignedAdminEmail: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingInst(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
