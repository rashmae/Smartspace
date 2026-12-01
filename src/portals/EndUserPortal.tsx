import React, { useRef, useState } from 'react';
import { useRouter } from '../router/RouterContext';
import { useApp } from '../context/AppContext';
import { useConsent } from '../context/ConsentContext';
import { BUSINESS_CONFIG } from '../config/business';
import { PrivacyFormConsent } from '../components/PrivacyFormConsent';
import SmartSpaceLogo from '../components/SmartSpaceLogo';
import { FacilityDirectory } from '../components/FacilityDirectory';
import { BookingForm, PrefilledBookingSlot } from '../components/BookingForm';
import { MyBookingsView } from '../components/MyBookingsView';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  FloatingPanelBody,
  FloatingPanelButton,
  FloatingPanelCloseButton,
  FloatingPanelContent,
  FloatingPanelFooter,
  FloatingPanelHeader,
  FloatingPanelRoot,
  FloatingPanelTrigger,
} from '../components/ui/floating-panel';
import {
  GlassyBadge,
  GlassyCounter,
  GlassyMetric,
  GlassyPanel,
  GlassyRingChart,
  GlassyShell,
  GlassyStackChart,
  saveGlassyCsv,
  type ChartTone,
  type GlassyNavItem,
  type GlassyNotificationItem,
} from '../components/ui/glassy-dashboard';
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Compass,
  Filter,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  User,
  Users,
  AlertCircle,
  ArrowLeft,
} from 'lucide-react';

interface EndUserPortalProps {
  initialSubRoute?: 'login' | 'register' | 'dashboard';
}

export const EndUserPortal: React.FC<EndUserPortalProps> = () => {
  const { navigate, currentPath } = useRouter();
  const {
    currentUser,
    signInWithGoogle,
    registerUserAccount,
    logout,
    currentInstitution,
    allInstitutions,
    allFacilities,
    userBookings,
    activeView,
    setActiveView,
    setSelectedFacility,
    platformSettings,
  } = useApp();

  const { recordFormConsent } = useConsent();

  // Internal dashboard sub-view
  const [activeTab, setActiveTab] = useState<'overview' | 'directory' | 'new-booking' | 'my-reservations' | 'profile'>(
    'overview'
  );
  const [prefilledBookingSlot, setPrefilledBookingSlot] = useState<PrefilledBookingSlot | null>(null);
  const [activitySearch, setActivitySearch] = useState('');
  const [activityStatusFilter, setActivityStatusFilter] = useState('All statuses');
  const prefersReducedMotion = useReducedMotion();

  // Synchronize internal tab when external components call setActiveView
  React.useEffect(() => {
    if (activeView === 'facilities') setActiveTab('directory');
    else if (activeView === 'new-booking') setActiveTab('new-booking');
    else if (activeView === 'my-bookings') setActiveTab('my-reservations');
  }, [activeView]);

  // Google Sign-In state
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  // Form states for registration
  const [fullName, setFullName] = useState('');
  const [verifiedEmailHint, setVerifiedEmailHint] = useState('');
  const [selectedInstId, setSelectedInstId] = useState(allInstitutions[0]?.id || 'ctu-main');
  const [userType, setUserType] = useState<
    'Student Organization Officer' | 'Faculty Member' | 'Department Representative' | 'Campus Office Representative' | 'Other Authorized User'
  >('Student Organization Officer');
  const [orgOrDept, setOrgOrDept] = useState('');
  const [regError, setRegError] = useState<string | null>(null);
  const [regFieldErrors, setRegFieldErrors] = useState<Record<string, string>>({});
  const [regPrivacyAgreed, setRegPrivacyAgreed] = useState(false);
  const [regMarketingOptIn, setRegMarketingOptIn] = useState(false);
  const [isRegisteringAccount, setIsRegisteringAccount] = useState(false);

  // Refs for focus movement
  const regNameRef = useRef<HTMLInputElement>(null);
  const regOrgRef = useRef<HTMLInputElement>(null);

  const isLoginPage = currentPath === '/user/login';
  const isRegisterPage = currentPath === '/user/register';

  // -------------------------------------------------------------
  // 1. LOGIN PAGE (/user/login)
  // -------------------------------------------------------------
  if (isLoginPage) {
    const handleGoogleUserLogin = async () => {
      setLoginError(null);
      setIsSigningIn(true);
      const res = await signInWithGoogle('user');
      setIsSigningIn(false);

      if (res.success) {
        navigate('/user/dashboard');
        return;
      }

      if (res.needsRegistration) {
        if (res.suggestedName && !fullName) setFullName(res.suggestedName);
        if (res.suggestedEmail) setVerifiedEmailHint(res.suggestedEmail);
        setRegError('No SmartSpace campus profile was found for your Google account. Complete the registration details below to create your account.');
        navigate('/user/register');
        return;
      }

      setLoginError(res.error || 'Unable to sign in with Google.');
    };

    return (
      <div className="min-h-screen bg-[#FAF9F6] flex flex-col font-sans text-slate-800 antialiased">
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="cursor-pointer hover:opacity-90 whitespace-nowrap shrink-0"
              aria-label="SmartSpace Home"
            >
              <SmartSpaceLogo size={30} compact={true} showTagline={false} />
            </a>
            <a
              href="/access"
              onClick={(e) => {
                e.preventDefault();
                navigate('/access');
              }}
              className="text-xs font-semibold text-slate-600 hover:text-[#0077C8] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to Access Gateway</span>
            </a>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 py-12">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xs p-8 space-y-6">
            <div className="text-center space-y-3">
              <div className="flex justify-center pb-1">
                <SmartSpaceLogo variant="mark-only" size={64} prominent={true} />
              </div>
              <h1 className="text-2xl font-extrabold text-slate-950 tracking-tight">
                End-User Sign In
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                Sign in with your verified Google account to inspect campus availability and submit facility reservation requests.
              </p>
            </div>

            {loginError && (
              <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{loginError}</span>
              </div>
            )}

            <div className="space-y-3">
              <button
                type="button"
                disabled={isSigningIn}
                onClick={handleGoogleUserLogin}
                className="w-full py-3.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>{isSigningIn ? 'Signing in with Google...' : 'Sign in with Google'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <p className="text-[11px] text-slate-600 text-center leading-relaxed bg-slate-50 border border-slate-200 rounded-xl p-3">
                First-time user? If your Google account does not have a campus profile yet, you will be guided to complete registration.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 text-center space-y-2 text-xs text-slate-500">
              <p>
                Don't have an account yet?{' '}
                <a
                  href="/user/register"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/user/register');
                  }}
                  className="font-bold text-[#0077C8] hover:underline cursor-pointer"
                >
                  Create End-User Account
                </a>
              </p>
              <p>
                Representing a university administration?{' '}
                <a
                  href="/university/login"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/university/login');
                  }}
                  className="text-slate-700 font-semibold hover:underline cursor-pointer"
                >
                  Go to University Admin Login
                </a>
              </p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // -------------------------------------------------------------
  // 2. REGISTRATION PAGE (/user/register)
  // -------------------------------------------------------------
  if (isRegisterPage) {
    const USER_REGISTER_CONSENT_TEXT =
      'I have read the Privacy Policy and Terms & Conditions, and I consent to SmartSpace processing my account registration details for campus facility booking access.';

    const handleRegisterSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setRegError(null);
      const errors: Record<string, string> = {};

      if (!fullName.trim()) {
        errors.fullName = 'Please enter your full name.';
      }
      if (!orgOrDept.trim()) {
        errors.orgOrDept = 'Please specify your organization or department.';
      }
      if (!regPrivacyAgreed) {
        errors.privacyAgreed = 'Please consent to the Privacy Policy before registering.';
      }

      if (Object.keys(errors).length > 0) {
        setRegFieldErrors(errors);
        setRegError('Please review the highlighted fields before continuing.');
        if (errors.fullName) regNameRef.current?.focus();
        else if (errors.orgOrDept) regOrgRef.current?.focus();
        else document.getElementById('enduser-register-privacy-consent')?.focus();
        return;
      }

      setRegFieldErrors({});
      setIsRegisteringAccount(true);

      recordFormConsent({
        formName: 'EndUserRegisterPage',
        consentText: USER_REGISTER_CONSENT_TEXT,
        marketingOptIn: regMarketingOptIn,
      });

      const res = await registerUserAccount({
        fullName,
        email: verifiedEmailHint || undefined,
        institutionId: selectedInstId,
        userType,
        organizationOrDept: orgOrDept,
      });

      setIsRegisteringAccount(false);

      if (res.success) {
        navigate('/user/dashboard');
      } else {
        setRegError(res.error || 'Failed to create account.');
      }
    };

    return (
      <div className="min-h-screen bg-[#FAF9F6] flex flex-col font-sans text-slate-800 antialiased">
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="cursor-pointer hover:opacity-90 whitespace-nowrap shrink-0"
              aria-label="SmartSpace Home"
            >
              <SmartSpaceLogo size={30} compact={true} showTagline={false} />
            </a>
            <a
              href="/access"
              onClick={(e) => {
                e.preventDefault();
                navigate('/access');
              }}
              className="text-xs font-semibold text-slate-600 hover:text-[#0077C8] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to Access Gateway</span>
            </a>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 py-12">
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-xs p-8 space-y-6">
            <div className="text-center space-y-3">
              <div className="flex justify-center pb-1">
                <SmartSpaceLogo variant="mark-only" size={64} prominent={true} />
              </div>
              <h1 className="text-2xl font-extrabold text-slate-950 tracking-tight">
                Create End-User Account
              </h1>
              <p className="text-xs text-slate-600">
                Register under an active SmartSpace university to book facilities and manage student org permits.
              </p>
            </div>

            {regError && (
              <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{regError}</span>
              </div>
            )}

            <form noValidate onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <label htmlFor="enduser-reg-fullname" className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name <span className="text-red-700" aria-hidden="true">*</span>
                </label>
                <input
                  ref={regNameRef}
                  id="enduser-reg-fullname"
                  type="text"
                  required
                  aria-required="true"
                  aria-invalid={regFieldErrors.fullName ? 'true' : 'false'}
                  aria-describedby={regFieldErrors.fullName ? 'enduser-reg-fullname-err' : undefined}
                  placeholder="e.g. Juan Dela Cruz"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={`w-full px-3 py-2 text-xs bg-slate-50 border rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0077C8] focus:bg-white ${
                    regFieldErrors.fullName ? 'border-red-500' : 'border-slate-200'
                  }`}
                />
                {regFieldErrors.fullName && (
                  <p id="enduser-reg-fullname-err" role="alert" className="text-xs font-semibold text-red-700 mt-1">
                    {regFieldErrors.fullName}
                  </p>
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
                {verifiedEmailHint ? (
                  <span>
                    Google account selected: <strong className="text-slate-900">{verifiedEmailHint}</strong>. Submitting will verify and bind this account.
                  </span>
                ) : (
                  <span>
                    Clicking <strong>Verify with Google &amp; Create Account</strong> will authenticate your institutional or personal Google email via Firebase Authentication.
                  </span>
                )}
              </div>

              <div>
                <label htmlFor="enduser-reg-inst" className="block text-xs font-semibold text-slate-700 mb-1">
                  University / Institution <span className="text-red-700" aria-hidden="true">*</span>
                </label>
                <select
                  id="enduser-reg-inst"
                  aria-describedby="enduser-reg-inst-hint"
                  value={selectedInstId}
                  onChange={(e) => setSelectedInstId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0077C8] focus:bg-white cursor-pointer"
                >
                  {allInstitutions.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name} ({inst.shortName}) — {inst.status === 'active' ? 'Active' : 'Pending'}
                    </option>
                  ))}
                </select>
                <p id="enduser-reg-inst-hint" className="text-[11px] text-slate-500 mt-1">
                  Users register under active partner institutions. If your university is missing, your physical plant admin can register first.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="enduser-reg-usertype" className="block text-xs font-semibold text-slate-700 mb-1">
                    Account Type <span className="text-red-700" aria-hidden="true">*</span>
                  </label>
                  <select
                    id="enduser-reg-usertype"
                    value={userType}
                    onChange={(e) => setUserType(e.target.value as typeof userType)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0077C8] focus:bg-white cursor-pointer"
                  >
                    <option value="Student Organization Officer">Student Organization Officer</option>
                    <option value="Faculty Member">Faculty Member</option>
                    <option value="Department Representative">Department Representative</option>
                    <option value="Campus Office Representative">Campus Office Representative</option>
                    <option value="Other Authorized User">Other Authorized User</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="enduser-reg-org" className="block text-xs font-semibold text-slate-700 mb-1">
                    Organization / Department <span className="text-red-700" aria-hidden="true">*</span>
                  </label>
                  <input
                    ref={regOrgRef}
                    id="enduser-reg-org"
                    type="text"
                    required
                    aria-required="true"
                    aria-invalid={regFieldErrors.orgOrDept ? 'true' : 'false'}
                    aria-describedby={regFieldErrors.orgOrDept ? 'enduser-reg-org-err' : undefined}
                    placeholder="e.g. Supreme Student Council"
                    value={orgOrDept}
                    onChange={(e) => setOrgOrDept(e.target.value)}
                    className={`w-full px-3 py-2 text-xs bg-slate-50 border rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0077C8] focus:bg-white ${
                      regFieldErrors.orgOrDept ? 'border-red-500' : 'border-slate-200'
                    }`}
                  />
                  {regFieldErrors.orgOrDept && (
                    <p id="enduser-reg-org-err" role="alert" className="text-xs font-semibold text-red-700 mt-1">
                      {regFieldErrors.orgOrDept}
                    </p>
                  )}
                </div>
              </div>

              <PrivacyFormConsent
                idPrefix="enduser-register"
                purpose="Create and verify your campus user account for facility booking and reservation tracking."
                recipients="Your selected institution's facility administrators and assigned custodians."
                retention={BUSINESS_CONFIG.retentionPeriods.accountProfiles}
                requiredConsentText={USER_REGISTER_CONSENT_TEXT}
                agreed={regPrivacyAgreed}
                onAgreedChange={setRegPrivacyAgreed}
                agreedError={regFieldErrors.privacyAgreed}
                includeMarketing={true}
                marketingOptIn={regMarketingOptIn}
                onMarketingChange={setRegMarketingOptIn}
              />

              <button
                type="submit"
                disabled={isRegisteringAccount}
                className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>{isRegisteringAccount ? 'Verifying with Google...' : 'Verify with Google & Create Account'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 text-center text-xs text-slate-500">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => navigate('/user/login')}
                className="font-bold text-[#0077C8] hover:underline cursor-pointer"
              >
                Log In
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // -------------------------------------------------------------
  // 3. SPATIAL GLASSY END-USER WORKSPACE (/user/dashboard)
  // -------------------------------------------------------------
  const navItems: GlassyNavItem<'overview' | 'directory' | 'new-booking' | 'my-reservations' | 'profile'>[] = [
    {
      id: 'overview',
      label: 'Command Center',
      shortLabel: 'Overview',
      description: 'Real-time reservation status, campus space availability, and recent requests.',
      prompt: 'Show my reservation status and available spaces.',
      icon: LayoutDashboard,
    },
    {
      id: 'directory',
      label: 'Facility Directory',
      shortLabel: 'Spaces',
      description: 'Inspect campus venues, 3D spatial layouts, and live Gantt availability schedules.',
      prompt: 'Find an available campus auditorium or lab.',
      icon: Compass,
    },
    {
      id: 'new-booking',
      label: 'Book a Space',
      shortLabel: 'Book',
      description: 'Submit a conflict-checked facility reservation request for administrative clearance.',
      prompt: 'Start a new campus reservation request.',
      icon: CalendarCheck,
    },
    {
      id: 'my-reservations',
      label: 'My Reservations',
      shortLabel: 'Bookings',
      description: 'Track submitted permits, review schedules, and download digital entry passes.',
      prompt: 'Check status of my pending permits.',
      icon: Clock,
      badge: userBookings.length > 0 ? userBookings.length : undefined,
    },
    {
      id: 'profile',
      label: 'Account Profile',
      shortLabel: 'Profile',
      description: 'Verified institutional identity, campus affiliation, and submission summary.',
      prompt: 'View my campus requester profile.',
      icon: User,
    },
  ];

  const approvedCount = userBookings.filter((b) => b.status === 'approved').length;
  const pendingCount = userBookings.filter((b) => b.status === 'pending').length;
  const rejectedCount = userBookings.filter((b) => b.status === 'rejected').length;
  const totalAttendees = userBookings.reduce((sum, b) => sum + (b.attendees || 0), 0);

  const venueCapacitySegments = (() => {
    const counts = new Map<string, number>();
    const relevantBookings = userBookings;
    if (relevantBookings.length > 0) {
      for (const b of relevantBookings) {
        const key = b.status === 'approved' ? 'Approved' : b.status === 'pending' ? 'Pending' : 'Rejected';
        counts.set(key, (counts.get(key) || 0) + 1);
      }
      return [
        { label: 'Approved', value: counts.get('Approved') || 0, tone: 'teal' as ChartTone },
        { label: 'Pending', value: counts.get('Pending') || 0, tone: 'ochre' as ChartTone },
        { label: 'Rejected', value: counts.get('Rejected') || 0, tone: 'coral' as ChartTone },
      ];
    }
    return [
      { label: 'Approved', value: 1, tone: 'teal' as ChartTone },
      { label: 'Pending', value: 0, tone: 'ochre' as ChartTone },
      { label: 'Rejected', value: 0, tone: 'coral' as ChartTone },
    ];
  })();

  const scheduleBars = (() => {
    const byDate = new Map<string, { approved: number; pending: number }>();
    for (const b of userBookings) {
      const entry = byDate.get(b.date) || { approved: 0, pending: 0 };
      if (b.status === 'approved') entry.approved += 1;
      else if (b.status === 'pending') entry.pending += 1;
      byDate.set(b.date, entry);
    }
    const sorted = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-7)
      .map(([date, vals]) => ({
        label: date.slice(5),
        lower: vals.approved,
        upper: vals.pending,
      }));

    if (sorted.length > 0) return sorted;
    return [
      { label: 'Mon', lower: 0, upper: 0 },
      { label: 'Tue', lower: 0, upper: 0 },
      { label: 'Wed', lower: 0, upper: 0 },
      { label: 'Thu', lower: 0, upper: 0 },
      { label: 'Fri', lower: 0, upper: 0 },
    ];
  })();

  const filteredActivity = userBookings.filter((b) => {
    const statusLabel =
      b.status === 'approved' ? 'Approved' : b.status === 'pending' ? 'Pending' : 'Rejected';
    const matchesStatus =
      activityStatusFilter === 'All statuses' || statusLabel === activityStatusFilter;
    const q = activitySearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      [b.eventName, b.facilityName, b.referenceNumber, b.date, statusLabel]
        .join(' ')
        .toLowerCase()
        .includes(q);
    return matchesStatus && matchesQuery;
  });

  const notifications: GlassyNotificationItem[] = userBookings.slice(0, 6).map((b) => ({
    id: b.id,
    title: `${b.eventName} · ${b.status.toUpperCase()}`,
    description: `${b.facilityName} on ${b.date} (${b.startTime}–${b.endTime})`,
    meta: `Ref: ${b.referenceNumber}`,
    onSelect: () => setActiveTab('my-reservations'),
  }));

  const exportUserBookingsCsv = () => {
    saveGlassyCsv(
      `smartspace-my-reservations-${currentInstitution.shortName.toLowerCase()}.csv`,
      [
        ['Reference', 'Event', 'Facility', 'Date', 'Start', 'End', 'Attendees', 'Status', 'Permit'],
        ...userBookings.map((b) => [
          b.referenceNumber,
          b.eventName,
          b.facilityName,
          b.date,
          b.startTime,
          b.endTime,
          b.attendees,
          b.status,
          b.permitReference || '',
        ]),
      ]
    );
  };

  return (
    <GlassyShell
      workspaceTitle="SMARTSPACE"
      workspaceSubtitle={`${currentInstitution.shortName} · ${currentInstitution.city}`}
      navItems={navItems}
      activeId={activeTab}
      onSelect={(id) => {
        setActiveTab(id);
        if (id === 'directory') setActiveView('facilities');
        else if (id === 'new-booking') setActiveView('new-booking');
        else if (id === 'my-reservations') setActiveView('my-bookings');
      }}
      userName={currentUser?.name || 'Authorized Requester'}
      userMeta={currentUser?.organization || 'Student Council'}
      onSignOut={() => {
        logout();
        navigate('/access');
      }}
      onHomeClick={() => setActiveTab('overview')}
      notifications={notifications}
      announcement={
        platformSettings.announcementActive && platformSettings.globalAnnouncement
          ? platformSettings.globalAnnouncement
          : null
      }
      viewKicker={
        <>
          <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{currentInstitution.name}</span>
        </>
      }
      viewActions={
        <>
          <FloatingPanelRoot align="right">
            <FloatingPanelTrigger
              title="Quick Workspace Jump"
              className="gd-secondary"
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Quick Jump</span>
            </FloatingPanelTrigger>
            <FloatingPanelContent className="w-64">
              <FloatingPanelHeader>Workspace Navigation</FloatingPanelHeader>
              <FloatingPanelBody className="space-y-1 p-2">
                <FloatingPanelButton onClick={() => setActiveTab('overview')}>
                  <LayoutDashboard className="w-3.5 h-3.5 text-[#0077C8]" aria-hidden="true" />
                  <span>Command Center</span>
                </FloatingPanelButton>
                <FloatingPanelButton onClick={() => setActiveTab('directory')}>
                  <Building2 className="w-3.5 h-3.5 text-[#0077C8]" aria-hidden="true" />
                  <span>Facility Directory</span>
                </FloatingPanelButton>
                <FloatingPanelButton onClick={() => setActiveTab('new-booking')}>
                  <Plus className="w-3.5 h-3.5 text-[#0077C8]" aria-hidden="true" />
                  <span>Submit Reservation</span>
                </FloatingPanelButton>
                <FloatingPanelButton onClick={() => setActiveTab('my-reservations')}>
                  <CalendarCheck className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  <span>My Bookings ({userBookings.length})</span>
                </FloatingPanelButton>
                <FloatingPanelButton onClick={() => setActiveTab('profile')}>
                  <User className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                  <span>Account Profile</span>
                </FloatingPanelButton>
              </FloatingPanelBody>
              <FloatingPanelFooter>
                <FloatingPanelCloseButton label="Close" />
              </FloatingPanelFooter>
            </FloatingPanelContent>
          </FloatingPanelRoot>

          {activeTab === 'overview' && userBookings.length > 0 && (
            <button type="button" className="gd-secondary gd-export" onClick={exportUserBookingsCsv}>
              <ArrowDownToLine aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          )}

          {activeTab !== 'new-booking' && (
            <button
              type="button"
              onClick={() => {
                setActiveView('new-booking');
                setActiveTab('new-booking');
              }}
              className="gd-primary"
            >
              <Plus aria-hidden="true" />
              <span>New Booking</span>
            </button>
          )}
        </>
      }
      footerLeft={
        <span>
          SmartSpace Workspace · <strong>{currentInstitution.name}</strong>
        </span>
      }
      footerRight={<span>Student organizations, faculty &amp; campus offices</span>}
      initialTheme="light"
    >
      <AnimatePresence mode="wait">
        {activeTab === 'overview' && (
          <motion.div
            key="eu-overview"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="gd-command-grid"
          >
            <GlassyPanel
              title="My reservation permits"
              className="gd-balance"
              action={<span className="gd-unit">{currentInstitution.shortName}</span>}
            >
              <div className="gd-balance-number">
                <GlassyCounter value={userBookings.length} />
              </div>
              <div className="gd-balance-change">
                <span className="gd-delta">
                  <ArrowUpRight aria-hidden="true" />
                  {approvedCount} approved
                </span>
                <span>{pendingCount} pending clearance</span>
              </div>
              <div className="gd-balance-actions">
                <button
                  type="button"
                  className="gd-primary"
                  onClick={() => {
                    setActiveView('facilities');
                    setActiveTab('directory');
                  }}
                >
                  Browse spaces <ArrowUpRight aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="gd-secondary"
                  onClick={() => {
                    setActiveView('my-bookings');
                    setActiveTab('my-reservations');
                  }}
                >
                  View bookings <ArrowRight aria-hidden="true" />
                </button>
              </div>
              <div className="gd-streams" aria-label="Reservation status breakdown">
                <div>
                  <span>Approved</span>
                  <strong>{approvedCount}</strong>
                </div>
                <div>
                  <span>Pending</span>
                  <strong>{pendingCount}</strong>
                </div>
                <div>
                  <span>Rejected</span>
                  <strong>{rejectedCount}</strong>
                </div>
              </div>
            </GlassyPanel>

            <div className="gd-summary">
              <GlassyMetric
                title="Confirmed permits"
                icon={<CheckCircle2 />}
                value={approvedCount}
                detail="ready for entry"
                tone="teal"
              />
              <GlassyMetric
                title="Pending review"
                icon={<Clock />}
                value={pendingCount}
                detail="awaiting admin"
              />
              <GlassyMetric
                title="Expected guests"
                icon={<Users />}
                value={totalAttendees}
                detail="across your events"
              />
              <GlassyMetric
                title="Needs attention"
                icon={<ListChecks />}
                value={rejectedCount}
                detail="declined requests"
                tone={rejectedCount > 0 ? 'coral' : undefined}
              />
            </div>

            <GlassyPanel
              title="Reservation timeline"
              subtitle="Confirmed and pending requests by scheduled date"
              className="gd-command-chart"
            >
              <GlassyStackChart
                items={scheduleBars}
                labels={['Approved', 'Pending']}
                tones={['teal', 'ochre']}
                title="Your reservation timeline"
              />
            </GlassyPanel>

            <div className="gd-command-side">
              <GlassyPanel title="Permit outcome mix" className="gd-capacity">
                <GlassyRingChart
                  segments={venueCapacitySegments}
                  totalValue={userBookings.length}
                  totalLabel="Requests"
                  ariaLabel="Reservation outcome distribution"
                />
              </GlassyPanel>

              <GlassyPanel title="Quick booking" subtitle="Reserve a venue with live conflict checks" className="gd-approvals">
                <div className="gd-approval-content">
                  <span className="gd-list-icon">
                    <CalendarCheck aria-hidden="true" />
                  </span>
                  <div>
                    <strong>Gantt Schedule Explorer</strong>
                    <small>Inspect 7 AM – 8 PM room availability</small>
                  </div>
                  <button
                    type="button"
                    className="gd-icon-button"
                    aria-label="Open Facility Directory"
                    onClick={() => {
                      setActiveView('facilities');
                      setActiveTab('directory');
                    }}
                  >
                    <ArrowUpRight aria-hidden="true" />
                  </button>
                </div>
              </GlassyPanel>
            </div>

            <GlassyPanel
              title="Recent reservation activity"
              className="gd-activity"
              action={
                <div className="gd-table-tools">
                  <label className="gd-search">
                    <Search aria-hidden="true" />
                    <input
                      type="search"
                      placeholder="Search bookings"
                      aria-label="Search bookings"
                      value={activitySearch}
                      onChange={(event) => setActivitySearch(event.target.value)}
                    />
                  </label>
                  <label className="gd-filter">
                    <Filter aria-hidden="true" />
                    <select
                      aria-label="Filter reservation status"
                      value={activityStatusFilter}
                      onChange={(event) => setActivityStatusFilter(event.target.value)}
                    >
                      {['All statuses', 'Approved', 'Pending', 'Rejected'].map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </label>
                </div>
              }
            >
              <div className="gd-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Event</th>
                      <th scope="col">Facility</th>
                      <th scope="col">Status</th>
                      <th scope="col">Schedule</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredActivity.slice(0, 6).map((b) => {
                      const statusText =
                        b.status === 'approved'
                          ? 'Approved'
                          : b.status === 'pending'
                          ? 'Pending'
                          : 'Rejected';
                      return (
                        <tr key={b.id}>
                          <td>{b.eventName}</td>
                          <td>{b.facilityName}</td>
                          <td>
                            <GlassyBadge status={statusText} />
                          </td>
                          <td>
                            {b.date} · {b.startTime}–{b.endTime}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {filteredActivity.length === 0 && (
                <p className="gd-empty" role="status">
                  No reservations match your filter. Click “New Booking” to reserve a campus space.
                </p>
              )}
            </GlassyPanel>
          </motion.div>
        )}

        {activeTab === 'directory' && (
          <motion.div
            key="eu-directory"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <FacilityDirectory
              onRequestBookingWithSlot={(facility, initialDate, startTime, endTime) => {
                setSelectedFacility(facility);
                if (initialDate && startTime && endTime) {
                  setPrefilledBookingSlot({
                    facilityId: facility.id,
                    date: initialDate,
                    startTime,
                    endTime,
                  });
                } else {
                  setPrefilledBookingSlot(null);
                }
                setActiveView('new-booking');
                setActiveTab('new-booking');
              }}
            />
          </motion.div>
        )}

        {activeTab === 'new-booking' && (
          <motion.div
            key="eu-new-booking"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <BookingForm prefilledSlot={prefilledBookingSlot} />
          </motion.div>
        )}

        {activeTab === 'my-reservations' && (
          <motion.div
            key="eu-my-reservations"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <MyBookingsView
              onRequestBookingWithSlot={(slot) => {
                const matchedFacility = allFacilities.find((f) => f.id === slot.facilityId) || null;
                setSelectedFacility(matchedFacility);
                setPrefilledBookingSlot(slot);
                setActiveView('new-booking');
                setActiveTab('new-booking');
              }}
            />
          </motion.div>
        )}

        {activeTab === 'profile' && (
          <motion.div
            key="eu-profile"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="max-w-2xl mx-auto"
          >
            <GlassyPanel
              title={currentUser?.name || 'End-User Account'}
              subtitle={`${currentUser?.email || 'user@university.edu.ph'} · ${
                currentUser?.role === 'faculty' ? 'Faculty Member' : 'Student Requester'
              }`}
              action={<GlassyBadge status="Active & Verified" tone="teal" />}
            >
              <div className="space-y-4">
                <div className="flex items-center gap-4 pb-4 border-b border-[var(--gd-line)]">
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center font-extrabold text-xl shrink-0"
                    style={{ background: 'var(--gd-primary)', color: 'var(--gd-primary-ink)' }}
                  >
                    {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : 'U'}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--gd-muted)' }}>
                    Authenticated via Firebase Google Sign-In under{' '}
                    <strong style={{ color: 'var(--gd-ink)' }}>{currentInstitution.name}</strong>.
                  </div>
                </div>

                <div className="divide-y divide-[var(--gd-line)] text-xs">
                  <div className="flex justify-between py-3 gap-4">
                    <span style={{ color: 'var(--gd-muted)' }}>Active Institution</span>
                    <span className="font-bold text-right">{currentInstitution.name}</span>
                  </div>
                  <div className="flex justify-between py-3 gap-4">
                    <span style={{ color: 'var(--gd-muted)' }}>Organization / Dept</span>
                    <span className="font-bold text-right">
                      {currentUser?.organization || 'Supreme Student Council'}
                    </span>
                  </div>
                  <div className="flex justify-between py-3 gap-4">
                    <span style={{ color: 'var(--gd-muted)' }}>Total Bookings Submitted</span>
                    <span className="font-bold tabular-nums">{userBookings.length} Requests</span>
                  </div>
                </div>

                <div className="pt-3 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveView('new-booking');
                      setActiveTab('new-booking');
                    }}
                    className="gd-primary flex-1"
                  >
                    Submit New Reservation
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      navigate('/access');
                    }}
                    className="gd-secondary"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            </GlassyPanel>
          </motion.div>
        )}
      </AnimatePresence>
    </GlassyShell>
  );
};
