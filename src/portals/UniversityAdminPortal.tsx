import React, { useRef, useState } from 'react';
import { useRouter } from '../router/RouterContext';
import { useApp } from '../context/AppContext';
import { useConsent } from '../context/ConsentContext';
import { BUSINESS_CONFIG } from '../config/business';
import { PrivacyFormConsent } from '../components/PrivacyFormConsent';
import SmartSpaceLogo from '../components/SmartSpaceLogo';
import { AdminRequestsView } from '../components/AdminRequestsView';
import { AdminFacilitiesView } from '../components/AdminFacilitiesView';
import { AdminRecordsView } from '../components/AdminRecordsView';
import { UtilizationReportsView } from '../components/UtilizationReportsView';
import { FacilityPersonnelManagementView } from '../components/FacilityPersonnelManagementView';
import { FacilityHandlerWorkspaceView } from '../components/FacilityHandlerWorkspaceView';
import { useWorkspaceBackground } from '../lib/workspaceBackground';
import {
  BackgroundThemeQuickPopover,
  WorkspaceBackgroundCustomizer,
} from '../components/WorkspaceBackgroundCustomizer';
import {
  ChartTone,
  GlassyBadge,
  GlassyCounter,
  GlassyMetric,
  GlassyNavItem,
  GlassyNotificationItem,
  GlassyPanel,
  GlassyRingChart,
  GlassyShell,
  GlassyStackChart,
  saveGlassyCsv,
} from '../components/ui/glassy-dashboard';
import {
  Building2,
  Clock,
  BarChart3,
  FileSpreadsheet,
  LogOut,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Settings,
  UserCheck,
  KeyRound,
  ShieldCheck,
  LayoutDashboard,
  Download,
  Filter,
  Search,
  CalendarCheck2,
  Users,
  Lock,
} from 'lucide-react';

type AdminTab =
  | 'overview'
  | 'requests'
  | 'facilities'
  | 'handlers'
  | 'handler-workspace'
  | 'records'
  | 'reports'
  | 'settings';

interface UniversityAdminPortalProps {
  initialSubRoute?: 'login' | 'register' | 'dashboard';
}

export const UniversityAdminPortal: React.FC<UniversityAdminPortalProps> = () => {
  const { navigate, currentPath } = useRouter();
  const {
    currentUser,
    signInWithGoogle,
    submitInstitutionalRegistration,
    logout,
    currentInstitution,
    handledFacilities,
    lockedFacilities,
    institutionBookings,
    activeView,
    platformSettings,
    unlockFacilityWithAccessCode,
  } = useApp();

  const { recordFormConsent } = useConsent();
  const { backgroundImageUrl, backgroundScrimOpacity } = useWorkspaceBackground(
    'university_admin',
    currentUser?.email || currentInstitution.id
  );

  // Internal dashboard tab
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [bookingSearch, setBookingSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [unlockTargetFacilityId, setUnlockTargetFacilityId] = useState<string | null>(null);
  const [unlockCodeInput, setUnlockCodeInput] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);

  // Synchronize internal tab when external components call setActiveView
  React.useEffect(() => {
    if (activeView === 'admin-requests') setActiveTab('requests');
    else if (activeView === 'admin-facilities') setActiveTab('facilities');
    else if (activeView === 'admin-records') setActiveTab('records');
    else if (activeView === 'reports') setActiveTab('reports');
    else if (activeView === 'admin-handlers') setActiveTab('handlers');
    else if (activeView === 'facility-handler-workspace') setActiveTab('handler-workspace');
  }, [activeView]);

  // Google Sign-In state
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  // Form states for institutional registration
  const [instName, setInstName] = useState('');
  const [instType, setInstType] = useState<'Public University' | 'Private University' | 'College' | 'Other'>(
    'Public University'
  );
  const [instEmail, setInstEmail] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [regError, setRegError] = useState<string | null>(null);
  const [regFieldErrors, setRegFieldErrors] = useState<Record<string, string>>({});
  const [instPrivacyAgreed, setInstPrivacyAgreed] = useState(false);
  const [instMarketingOptIn, setInstMarketingOptIn] = useState(false);
  const [pendingNotice, setPendingNotice] = useState<string | null>(null);

  // Refs for focus movement
  const instNameRef = useRef<HTMLInputElement>(null);
  const instEmailRef = useRef<HTMLInputElement>(null);
  const contactPersonRef = useRef<HTMLInputElement>(null);

  const pendingBookings = institutionBookings.filter((b) => b.status === 'pending');
  const pendingCount = pendingBookings.length;
  const approvedCount = institutionBookings.filter((b) => b.status === 'approved').length;
  const rejectedCount = institutionBookings.filter((b) => b.status === 'rejected').length;

  const isLoginPage = currentPath === '/university/login';
  const isRegisterPage = currentPath === '/university/register';

  // -------------------------------------------------------------
  // 1. UNIVERSITY ADMIN LOGIN (/university/login)
  // -------------------------------------------------------------
  if (isLoginPage) {
    const handleGoogleInstitutionLogin = async () => {
      setLoginError(null);
      setIsSigningIn(true);
      const res = await signInWithGoogle('institution');
      setIsSigningIn(false);
      if (res.success) {
        navigate('/university/dashboard');
      } else {
        setLoginError(
          res.error ||
            'Your Google account is not linked to an active institutional administrator or facility handler profile.'
        );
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
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xs p-8 space-y-6">
            <div className="text-center space-y-3">
              <div className="flex justify-center pb-1">
                <SmartSpaceLogo variant="mark-only" size={64} prominent={true} />
              </div>
              <h1 className="text-2xl font-extrabold text-slate-950 tracking-tight">
                University Admin Login
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                Sign in with your authorized institutional Google account to manage facility catalogs, review requests, or access your handler workspace.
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
                onClick={handleGoogleInstitutionLogin}
                className="w-full py-3.5 px-4 rounded-xl bg-[#0077C8] hover:bg-[#0060a3] disabled:opacity-50 text-white font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>{isSigningIn ? 'Signing in with Google...' : 'Sign in with Google'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <p className="text-[11px] text-slate-600 text-center leading-relaxed bg-slate-50 border border-slate-200 rounded-xl p-3">
                Verified via Firebase Authentication. Your Google email must match an active institution administrator or assigned facility handler record.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 text-center space-y-2 text-xs text-slate-500">
              <p>
                Need to onboard your campus?{' '}
                <a
                  href="/university/register"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/university/register');
                  }}
                  className="font-bold text-[#0077C8] hover:underline cursor-pointer"
                >
                  Register Your Institution
                </a>
              </p>
              <p>
                Student or faculty requester?{' '}
                <a
                  href="/user/login"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/user/login');
                  }}
                  className="text-slate-700 font-semibold hover:underline cursor-pointer"
                >
                  Go to End-User Login
                </a>
              </p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // -------------------------------------------------------------
  // 2. INSTITUTIONAL REGISTRATION (/university/register)
  // -------------------------------------------------------------
  if (isRegisterPage) {
    const UNI_REGISTER_CONSENT_TEXT =
      'I have read the Privacy Policy and Terms & Conditions, and I consent to SmartSpace processing my institutional registration and contact details for onboarding verification.';

    const handleRegisterSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      setRegError(null);
      setPendingNotice(null);
      const errors: Record<string, string> = {};

      if (!instName.trim()) {
        errors.instName = 'Please enter your institution name.';
      }
      if (!instEmail.trim() || !instEmail.includes('@') || !instEmail.includes('.')) {
        errors.instEmail = 'Please enter a valid official institutional email.';
      }
      if (!contactPerson.trim()) {
        errors.contactPerson = 'Please provide an official contact person name.';
      }
      if (!instPrivacyAgreed) {
        errors.privacyAgreed = 'Please consent to the Privacy Policy before submitting.';
      }

      if (Object.keys(errors).length > 0) {
        setRegFieldErrors(errors);
        setRegError('Please review the highlighted fields below.');
        if (errors.instName) instNameRef.current?.focus();
        else if (errors.instEmail) instEmailRef.current?.focus();
        else if (errors.contactPerson) contactPersonRef.current?.focus();
        else document.getElementById('uni-register-privacy-consent')?.focus();
        return;
      }

      setRegFieldErrors({});

      recordFormConsent({
        formName: 'UniversityRegisterPage',
        consentText: UNI_REGISTER_CONSENT_TEXT,
        marketingOptIn: instMarketingOptIn,
      });

      const res = submitInstitutionalRegistration({
        institutionName: instName,
        institutionType: instType,
        officialEmail: instEmail,
        contactPerson,
        contactNumber: contactNumber.trim() || 'Not provided',
      });

      if (res.success) {
        setPendingNotice(res.message);
        setInstName('');
        setInstEmail('');
        setContactPerson('');
        setContactNumber('');
        setInstPrivacyAgreed(false);
        setInstMarketingOptIn(false);
      } else {
        setRegError(res.error || 'Failed to submit registration.');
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
                Register Your Institution
              </h1>
              <p className="text-xs text-slate-600">
                Institutional onboarding enters a pending authorization state for platform verification.
              </p>
            </div>

            {regError && (
              <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{regError}</span>
              </div>
            )}

            {pendingNotice && (
              <div role="status" className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs text-slate-900 space-y-2">
                <div className="font-bold flex items-center gap-1.5 text-blue-900">
                  <CheckCircle2 className="w-5 h-5 text-[#0077C8] shrink-0" aria-hidden="true" />
                  <span>Onboarding Application Logged (Pending Status)</span>
                </div>
                <p className="text-[11px] text-blue-800 leading-relaxed">{pendingNotice}</p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => navigate('/university/login')}
                    className="w-full py-2 px-3 rounded-xl bg-[#0077C8] text-white font-bold text-xs cursor-pointer"
                  >
                    Return to University Login
                  </button>
                </div>
              </div>
            )}

            {!pendingNotice && (
              <form noValidate onSubmit={handleRegisterSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="uni-reg-name" className="block text-xs font-semibold text-slate-700 mb-1">
                      Institution Name <span className="text-red-700" aria-hidden="true">*</span>
                    </label>
                    <input
                      ref={instNameRef}
                      id="uni-reg-name"
                      type="text"
                      required
                      aria-required="true"
                      aria-invalid={regFieldErrors.instName ? 'true' : 'false'}
                      aria-describedby={regFieldErrors.instName ? 'uni-reg-name-err' : undefined}
                      placeholder="e.g. Cebu State College"
                      value={instName}
                      onChange={(e) => setInstName(e.target.value)}
                      className={`w-full px-3 py-2 text-xs bg-slate-50 border rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0077C8] focus:bg-white ${
                        regFieldErrors.instName ? 'border-red-500' : 'border-slate-200'
                      }`}
                    />
                    {regFieldErrors.instName && (
                      <p id="uni-reg-name-err" role="alert" className="text-xs font-semibold text-red-700 mt-1">
                        {regFieldErrors.instName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="uni-reg-type" className="block text-xs font-semibold text-slate-700 mb-1">
                      Institution Type <span className="text-red-700" aria-hidden="true">*</span>
                    </label>
                    <select
                      id="uni-reg-type"
                      value={instType}
                      onChange={(e) => setInstType(e.target.value as typeof instType)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0077C8] focus:bg-white cursor-pointer"
                    >
                      <option value="Public University">Public / State University</option>
                      <option value="Private University">Private University</option>
                      <option value="College">College / Institute</option>
                      <option value="Other">Other Higher Education</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="uni-reg-email" className="block text-xs font-semibold text-slate-700 mb-1">
                    Official Institutional Email <span className="text-red-700" aria-hidden="true">*</span>
                  </label>
                  <input
                    ref={instEmailRef}
                    id="uni-reg-email"
                    type="email"
                    required
                    aria-required="true"
                    aria-invalid={regFieldErrors.instEmail ? 'true' : 'false'}
                    aria-describedby={regFieldErrors.instEmail ? 'uni-reg-email-err' : undefined}
                    placeholder="e.g. facilities.office@university.edu.ph"
                    value={instEmail}
                    onChange={(e) => setInstEmail(e.target.value)}
                    className={`w-full px-3 py-2 text-xs bg-slate-50 border rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0077C8] focus:bg-white ${
                      regFieldErrors.instEmail ? 'border-red-500' : 'border-slate-200'
                    }`}
                  />
                  {regFieldErrors.instEmail && (
                    <p id="uni-reg-email-err" role="alert" className="text-xs font-semibold text-red-700 mt-1">
                      {regFieldErrors.instEmail}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="uni-reg-contact" className="block text-xs font-semibold text-slate-700 mb-1">
                      Contact Person <span className="text-red-700" aria-hidden="true">*</span>
                    </label>
                    <input
                      ref={contactPersonRef}
                      id="uni-reg-contact"
                      type="text"
                      required
                      aria-required="true"
                      aria-invalid={regFieldErrors.contactPerson ? 'true' : 'false'}
                      aria-describedby={regFieldErrors.contactPerson ? 'uni-reg-contact-err' : undefined}
                      placeholder="e.g. Engr. David Reyes"
                      value={contactPerson}
                      onChange={(e) => setContactPerson(e.target.value)}
                      className={`w-full px-3 py-2 text-xs bg-slate-50 border rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0077C8] focus:bg-white ${
                        regFieldErrors.contactPerson ? 'border-red-500' : 'border-slate-200'
                      }`}
                    />
                    {regFieldErrors.contactPerson && (
                      <p id="uni-reg-contact-err" role="alert" className="text-xs font-semibold text-red-700 mt-1">
                        {regFieldErrors.contactPerson}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="uni-reg-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                      Contact Number <span className="text-slate-500 font-normal">(Optional)</span>
                    </label>
                    <input
                      id="uni-reg-phone"
                      type="tel"
                      aria-describedby="uni-reg-phone-hint"
                      placeholder="+63 ..."
                      value={contactNumber}
                      onChange={(e) => setContactNumber(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0077C8] focus:bg-white"
                    />
                    <p id="uni-reg-phone-hint" className="text-[11px] text-slate-500 mt-1">
                      Optional — institutional email is sufficient.
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
                  <strong>Governance Policy:</strong> Submitting this registration requires platform Super Admin authorization. Once approved, the registered official administrator email signs in via Google Authentication.
                </div>

                <PrivacyFormConsent
                  idPrefix="uni-register"
                  purpose="Verify institutional authorization and provision your university facilities administrator workspace."
                  recipients="Authorized SmartSpace platform administrators during onboarding review."
                  retention={BUSINESS_CONFIG.retentionPeriods.accountProfiles}
                  requiredConsentText={UNI_REGISTER_CONSENT_TEXT}
                  agreed={instPrivacyAgreed}
                  onAgreedChange={setInstPrivacyAgreed}
                  agreedError={regFieldErrors.privacyAgreed}
                  includeMarketing={true}
                  marketingOptIn={instMarketingOptIn}
                  onMarketingChange={setInstMarketingOptIn}
                />

                <button
                  type="submit"
                  className="w-full py-3 px-4 rounded-xl bg-[#0077C8] hover:bg-[#0060a3] text-white font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
                >
                  <span>Submit Institutional Registration</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            )}

            <div className="pt-4 border-t border-slate-100 text-center text-xs text-slate-500">
              Already have an authorized account?{' '}
              <button
                type="button"
                onClick={() => navigate('/university/login')}
                className="font-bold text-[#0077C8] hover:underline cursor-pointer"
              >
                University Admin Sign In
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // -------------------------------------------------------------
  // 3. SPATIAL GLASS UNIVERSITY ADMIN WORKSPACE (/university/dashboard)
  // -------------------------------------------------------------
  const navItems: GlassyNavItem<AdminTab>[] = [
    {
      id: 'overview',
      label: 'Command Center',
      shortLabel: 'Home',
      description: `Clearance velocity, venue demand, and live reservation stream for ${currentInstitution.name}.`,
      prompt: 'Inspect campus clearance rate and active queue.',
      icon: LayoutDashboard,
    },
    {
      id: 'requests',
      label: 'Pending Requests',
      shortLabel: 'Queue',
      description: 'Review submitted campus permits, inspect automated conflict flags, and approve or reject bookings.',
      prompt: 'Open the administrative clearance queue.',
      icon: Clock,
      badge: pendingCount > 0 ? pendingCount : undefined,
    },
    {
      id: 'facilities',
      label: 'Facilities Inventory',
      shortLabel: 'Spaces',
      description: 'Manage campus rooms, capacity limits, equipment amenities, and maintenance schedule locks.',
      prompt: 'Manage campus venues and maintenance holds.',
      icon: Building2,
    },
    {
      id: 'handlers',
      label: 'Facility Personnel',
      shortLabel: 'Staff',
      description: 'Assign authorized facility handlers, coordinators, and department signatories per venue.',
      prompt: 'Configure delegated venue coordinators.',
      icon: UserCheck,
    },
    {
      id: 'handler-workspace',
      label: 'Handler Workspace',
      shortLabel: 'Desk',
      description: 'Dedicated check-in and handover desk for assigned venue personnel and campus events.',
      prompt: 'Open delegated handler workspace.',
      icon: KeyRound,
    },
    {
      id: 'records',
      label: 'Reservation Records',
      shortLabel: 'Ledger',
      description: 'Complete filterable audit log of all approved, pending, and rejected institutional bookings.',
      prompt: 'Audit historical reservation records.',
      icon: FileSpreadsheet,
    },
    {
      id: 'reports',
      label: 'Utilization Analytics',
      shortLabel: 'Reports',
      description: 'Dynamic booking demand charts, calendar date activity, and honest operational scope notes.',
      prompt: 'Inspect facility utilization charts and exports.',
      icon: BarChart3,
    },
    {
      id: 'settings',
      label: 'Workspace Settings',
      shortLabel: 'Config',
      description: 'Institutional tenancy scope, subscription tier, and signatory identity details.',
      prompt: 'Inspect campus tenant configuration.',
      icon: Settings,
    },
  ];

  const notifications: GlassyNotificationItem[] = pendingBookings.slice(0, 6).map((b) => ({
    id: b.id,
    title: `${b.facilityName} · ${b.requesterName}`,
    description: `${b.eventName} (${b.date} · ${b.startTime}–${b.endTime})`,
    meta: 'Awaiting administrative clearance',
    onSelect: () => setActiveTab('requests'),
  }));

  const approvalRate =
    institutionBookings.length > 0 ? (approvedCount / institutionBookings.length) * 100 : 0;

  const facilityDemandBars = (() => {
    const items = handledFacilities.slice(0, 7).map((fac) => {
      const bookingsForFac = institutionBookings.filter((b) => b.facilityId === fac.id);
      return {
        label: fac.name.length > 10 ? `${fac.name.slice(0, 9)}…` : fac.name,
        lower: bookingsForFac.filter((b) => b.status === 'approved').length,
        upper: bookingsForFac.filter((b) => b.status === 'pending').length,
      };
    });
    if (items.length === 0) {
      return [{ label: 'No spaces', lower: 0, upper: 0 }];
    }
    return items;
  })();

  const activeVenuesCount = handledFacilities.filter((f) => f.status !== 'maintenance').length;
  const venueActivePct =
    handledFacilities.length > 0
      ? Math.round((activeVenuesCount / handledFacilities.length) * 100)
      : 0;

  const outcomeSegments: { label: string; value: number; tone: ChartTone }[] =
    institutionBookings.length > 0
      ? [
          { label: 'Approved', value: approvedCount, tone: 'teal' },
          { label: 'Pending', value: pendingCount, tone: 'ochre' },
          { label: 'Rejected', value: rejectedCount, tone: 'coral' },
        ]
      : [
          { label: 'Approved', value: 1, tone: 'teal' },
          { label: 'Pending', value: 0, tone: 'ochre' },
          { label: 'Rejected', value: 0, tone: 'coral' },
        ];

  const filteredOverviewBookings = institutionBookings.filter((b) => {
    if (statusFilter !== 'all' && b.status !== statusFilter) return false;
    const q = bookingSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      b.eventName.toLowerCase().includes(q) ||
      b.facilityName.toLowerCase().includes(q) ||
      b.requesterName.toLowerCase().includes(q) ||
      b.date.toLowerCase().includes(q)
    );
  });

  const handleExportAdminCsv = () => {
    saveGlassyCsv(`smartspace-${currentInstitution.shortName.toLowerCase()}-bookings.csv`, [
      ['Event', 'Facility', 'Requester', 'Date', 'Start', 'End', 'Attendees', 'Status'],
      ...filteredOverviewBookings.map((b) => [
        b.eventName,
        b.facilityName,
        b.requesterName,
        b.date,
        b.startTime,
        b.endTime,
        b.attendees,
        b.status,
      ]),
    ]);
  };

  const quickJumpAction = (
    <div className="flex items-center gap-2 flex-wrap">
      {activeTab === 'overview' && (
        <button type="button" className="gd-secondary" onClick={handleExportAdminCsv}>
          <Download aria-hidden="true" />
          Export CSV
        </button>
      )}
      <BackgroundThemeQuickPopover
        portalRole="university_admin"
        userKey={currentUser?.email || currentInstitution.id}
        onOpenAppearanceSettings={() => setActiveTab('settings')}
      />
    </div>
  );

  return (
    <GlassyShell
      workspaceTitle="SmartSpace Admin"
      workspaceSubtitle={`${currentInstitution.shortName} · Campus Console`}
      backgroundImage={backgroundImageUrl}
      backgroundScrim={backgroundScrimOpacity}
      navItems={navItems}
      activeId={activeTab}
      onSelect={setActiveTab}
      userName={currentUser?.name || currentInstitution.assignedAdminName || 'University Admin'}
      userMeta="Physical Plant Office"
      onSignOut={async () => {
        await logout();
        navigate('/access');
      }}
      onHomeClick={() => setActiveTab('overview')}
      notifications={notifications}
      viewKicker={
        <>
          <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{currentInstitution.name}</span>
          <span aria-hidden="true">·</span>
          <span>{pendingCount} pending clearance</span>
        </>
      }
      viewActions={quickJumpAction}
      announcement={platformSettings.announcementActive ? platformSettings.globalAnnouncement : null}
      footerLeft={
        <span>
          SmartSpace Admin Console · <strong>{currentInstitution.name}</strong>
        </span>
      }
      footerRight={<span>Multi-tenant isolation · {BUSINESS_CONFIG.legalEntityName}</span>}
    >
      {activeTab === 'overview' && (
        <div className="gd-command-grid">
          <div className="gd-command-side">
            <GlassyPanel
              title="Campus clearance rate"
              className="gd-balance"
              action={<span className="gd-unit">{currentInstitution.shortName}</span>}
            >
              <div className="gd-balance-number">
                <GlassyCounter value={approvalRate} format="percent" />
              </div>
              <div className="gd-balance-change">
                <span className="gd-delta" data-attention={pendingCount > 0}>
                  <CalendarCheck2 aria-hidden="true" />
                  {pendingCount} waiting
                </span>
                <span>of {institutionBookings.length} total institutional submissions</span>
              </div>

              <div className="gd-balance-actions">
                <button
                  type="button"
                  className="gd-primary"
                  onClick={() => setActiveTab('requests')}
                >
                  Review queue ({pendingCount})
                </button>
                <button
                  type="button"
                  className="gd-secondary"
                  onClick={() => setActiveTab('facilities')}
                >
                  Manage spaces
                </button>
              </div>

              <div className="gd-streams">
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
                title="Handled venues"
                icon={<Building2 />}
                value={handledFacilities.length}
                detail={
                  lockedFacilities.length > 0
                    ? `${lockedFacilities.length} locked in school`
                    : 'assigned or unlocked'
                }
              />
              <GlassyMetric
                title="Active status"
                icon={<CheckCircle2 />}
                value={activeVenuesCount}
                detail="open for requests"
                tone="teal"
              />
              <GlassyMetric
                title="Pending review"
                icon={<Clock />}
                value={pendingCount}
                detail="needs decision"
                tone={pendingCount > 0 ? 'coral' : undefined}
              />
              <GlassyMetric
                title="Total attendees"
                icon={<Users />}
                value={institutionBookings.reduce((sum, b) => sum + (b.attendees || 0), 0)}
                detail="planned guests"
              />
            </div>

            <GlassyPanel title="Venue availability readiness" className="gd-capacity">
              <span className="gd-capacity-track" aria-hidden="true">
                <span className="gd-fill" style={{ width: `${venueActivePct}%` }} />
              </span>
              <div className="gd-capacity-label">
                <span>
                  <strong>{activeVenuesCount}</strong> of {handledFacilities.length} handled venues active
                </span>
                <span>{venueActivePct}% operational</span>
              </div>
            </GlassyPanel>

            {lockedFacilities.length > 0 && (
              <GlassyPanel
                title="Other school facilities (locked)"
                subtitle="Enter a venue's access code or request handler permission to manage it"
              >
                <div className="space-y-2 text-xs">
                  {lockedFacilities.slice(0, 4).map((fac) => (
                    <div
                      key={fac.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border"
                      style={{ borderColor: 'var(--gd-line)', background: 'var(--gd-inner)' }}
                    >
                      <div className="min-w-0">
                        <strong className="block truncate">{fac.name}</strong>
                        <small className="block opacity-75 truncate">{fac.building} · {fac.type}</small>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setUnlockTargetFacilityId(fac.id);
                          setUnlockCodeInput('');
                          setUnlockError(null);
                        }}
                        className="gd-secondary shrink-0"
                      >
                        <KeyRound aria-hidden="true" />
                        <span>Unlock</span>
                      </button>
                    </div>
                  ))}
                  {lockedFacilities.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('facilities')}
                      className="text-[11px] font-bold text-[#0077C8] hover:underline cursor-pointer"
                    >
                      View all {lockedFacilities.length} locked facilities in Manage Spaces →
                    </button>
                  )}
                </div>
              </GlassyPanel>
            )}
          </div>

          <div className="gd-activity space-y-3">
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
              <div className="xl:col-span-7">
                <GlassyPanel
                  title="Top requested campus venues"
                  subtitle="Approved vs pending reservations per facility"
                  className="gd-command-chart h-full"
                >
                  <GlassyStackChart
                    title="Facility reservation breakdown"
                    labels={['Approved', 'Pending']}
                    tones={['teal', 'ochre']}
                    items={facilityDemandBars}
                  />
                </GlassyPanel>
              </div>

              <div className="xl:col-span-5">
                <GlassyPanel
                  title="Clearance outcome mix"
                  subtitle="Status distribution across campus logs"
                  className="h-full"
                >
                  <GlassyRingChart
                    totalValue={institutionBookings.length}
                    totalLabel="Bookings"
                    segments={outcomeSegments}
                    ariaLabel="Institutional reservation status distribution"
                  />
                </GlassyPanel>
              </div>
            </div>

            {pendingCount > 0 && (
              <GlassyPanel title="Action required in clearance queue" className="gd-approvals">
                <div className="gd-approval-content">
                  <span className="gd-list-icon">
                    <Clock aria-hidden="true" />
                  </span>
                  <div>
                    <strong>{pendingCount} reservation request(s) awaiting review</strong>
                    <small>
                      Inspect scheduling conflicts, organizer details, and facility capacity in the queue.
                    </small>
                  </div>
                  <button
                    type="button"
                    className="gd-primary shrink-0"
                    onClick={() => setActiveTab('requests')}
                  >
                    Open queue
                    <ArrowRight aria-hidden="true" />
                  </button>
                </div>
              </GlassyPanel>
            )}

            <GlassyPanel
              title="Recent institutional reservation stream"
              subtitle="Live facility requests filtered by venue, organizer, or status"
              action={
                <div className="gd-table-tools">
                  <label className="gd-search">
                    <Search aria-hidden="true" />
                    <input
                      type="search"
                      aria-label="Filter campus reservations"
                      placeholder="Filter bookings"
                      value={bookingSearch}
                      onChange={(e) => setBookingSearch(e.target.value)}
                    />
                  </label>
                  <label className="gd-filter">
                    <Filter aria-hidden="true" />
                    <select
                      aria-label="Filter by reservation status"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                    >
                      <option value="all">All statuses</option>
                      <option value="pending">Pending</option>
                      <option value="approved">Approved</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </label>
                </div>
              }
            >
              <div className="gd-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Facility</th>
                      <th>Requester</th>
                      <th>Date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOverviewBookings.slice(0, 8).map((b) => (
                      <tr key={b.id}>
                        <td>{b.eventName}</td>
                        <td>{b.facilityName}</td>
                        <td>{b.requesterName}</td>
                        <td>{b.date}</td>
                        <td>
                          <GlassyBadge status={b.status} />
                        </td>
                      </tr>
                    ))}
                    {filteredOverviewBookings.length === 0 && (
                      <tr>
                        <td colSpan={5} className="gd-empty">
                          No matching reservations in the current workspace.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </GlassyPanel>
          </div>
        </div>
      )}

      {activeTab === 'requests' && <AdminRequestsView />}
      {activeTab === 'facilities' && <AdminFacilitiesView />}
      {activeTab === 'handlers' && <FacilityPersonnelManagementView />}
      {activeTab === 'handler-workspace' && <FacilityHandlerWorkspaceView />}
      {activeTab === 'records' && <AdminRecordsView />}
      {activeTab === 'reports' && <UtilizationReportsView />}

      {activeTab === 'settings' && (
        <div className="max-w-3xl mx-auto space-y-4">
          <GlassyPanel
            title={currentInstitution.name}
            subtitle={`Institution ID: ${currentInstitution.id} · Plan: ${currentInstitution.subscriptionPlan || 'Standard'}`}
            action={<Building2 className="w-5 h-5 opacity-75" aria-hidden="true" />}
          >
            <div className="space-y-4 text-xs">
              <p className="opacity-85 leading-relaxed">
                As a University Facility Administrator, your view is strictly scoped to{' '}
                <strong>{currentInstitution.name}</strong>.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  className="p-4 rounded-xl border space-y-1"
                  style={{ borderColor: 'var(--gd-line)', background: 'var(--gd-inner)' }}
                >
                  <span className="text-[10px] font-bold uppercase opacity-70 block">
                    Authorized &amp; Unlocked Spaces
                  </span>
                  <p className="text-lg font-extrabold tabular-nums">
                    {handledFacilities.length} Facilities
                  </p>
                </div>
                <div
                  className="p-4 rounded-xl border space-y-1"
                  style={{ borderColor: 'var(--gd-line)', background: 'var(--gd-inner)' }}
                >
                  <span className="text-[10px] font-bold uppercase opacity-70 block">
                    Scoped Bookings Visible
                  </span>
                  <p className="text-lg font-extrabold tabular-nums">
                    {institutionBookings.length} Bookings
                  </p>
                </div>
              </div>

              <div
                className="p-4 rounded-xl border space-y-1"
                style={{ borderColor: 'var(--gd-line)', background: 'var(--gd-inner)' }}
              >
                <span className="text-[10px] font-bold uppercase opacity-70 block">
                  Assigned Physical Plant Signatory
                </span>
                <p className="text-xs font-bold">{currentInstitution.assignedAdminName}</p>
                <p className="text-xs opacity-75">{currentInstitution.assignedAdminEmail}</p>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    navigate('/access');
                  }}
                  className="gd-secondary"
                >
                  <LogOut aria-hidden="true" />
                  Sign Out from Campus Console
                </button>
              </div>
            </div>
          </GlassyPanel>

          <GlassyPanel
            title="Appearance & Workspace Background"
            subtitle="Personalize your console backdrop using curated campus photos, album images, or camera capture"
          >
            <WorkspaceBackgroundCustomizer
              portalRole="university_admin"
              userKey={currentUser?.email || currentInstitution.id}
            />
          </GlassyPanel>
        </div>
      )}

      {/* Unlock Another School Facility Modal */}
      {unlockTargetFacilityId && (() => {
        const targetFac = lockedFacilities.find((f) => f.id === unlockTargetFacilityId);
        if (!targetFac) return null;
        return (
          <div
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setUnlockTargetFacilityId(null);
            }}
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="portal-unlock-fac-title"
              className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-slate-900"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#0077C8] flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="portal-unlock-fac-title" className="text-sm font-black text-slate-950">
                    Unlock {targetFac.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {targetFac.building} · {currentInstitution.shortName}
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                This facility is managed by another handler at your school. Enter the facility’s access code to unlock review and management permissions.
              </p>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setUnlockError(null);
                  setIsUnlocking(true);
                  const res = await unlockFacilityWithAccessCode(targetFac.id, unlockCodeInput);
                  setIsUnlocking(false);
                  if (res.success) {
                    setUnlockTargetFacilityId(null);
                    setUnlockCodeInput('');
                  } else {
                    setUnlockError(res.error || 'Invalid facility access code.');
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <label htmlFor="portal-unlock-code" className="block text-xs font-bold text-slate-700 mb-1">
                    Facility Access Code
                  </label>
                  <input
                    id="portal-unlock-code"
                    type="password"
                    required
                    placeholder="Enter access code..."
                    value={unlockCodeInput}
                    onChange={(e) => setUnlockCodeInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0077C8]"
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
                    onClick={() => setUnlockTargetFacilityId(null)}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isUnlocking || !unlockCodeInput.trim()}
                    className="px-4 py-2 bg-[#0077C8] hover:bg-[#0060a3] disabled:opacity-50 text-white text-xs font-bold rounded-lg cursor-pointer"
                  >
                    {isUnlocking ? 'Verifying...' : 'Verify & Unlock'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </GlassyShell>
  );
};
