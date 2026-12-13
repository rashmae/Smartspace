import React, { useState, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { useApp } from '../context/AppContext';
import { auth } from '../lib/firebase';
import { BUSINESS_CONFIG } from '../config/business';
import SmartSpaceLogo from '../components/SmartSpaceLogo';
import { AuthSplitLayout } from '../components/AuthSplitLayout';
import slateDuskImg from '../assets/images/slate_architecture_dusk_1796547473752.jpg';
import { SuperAdminView, SuperAdminSectionId } from '../components/SuperAdminView';
import { useWorkspaceBackground } from '../lib/workspaceBackground';
import { BackgroundThemeQuickPopover } from '../components/WorkspaceBackgroundCustomizer';
import {
  GlassyBadge,
  GlassyCounter,
  GlassyMetric,
  GlassyNavItem,
  GlassyNotificationItem,
  GlassyPanel,
  GlassyShell,
  GlassyStackChart,
  saveGlassyCsv,
} from '../components/ui/glassy-dashboard';
import {
  ShieldCheck,
  ArrowRight,
  LayoutDashboard,
  Building2,
  Users,
  Sliders,
  ShieldAlert,
  Mail,
  Bot,
  Layers,
  CalendarCheck2,
  Download,
  Search,
  Filter,
  PlusCircle,
} from 'lucide-react';

type SuperAdminTab = 'overview' | SuperAdminSectionId;

interface SuperAdminPortalProps {
  initialSubRoute?: 'login' | 'dashboard';
}

export const SuperAdminPortal: React.FC<SuperAdminPortalProps> = () => {
  const { navigate, currentPath } = useRouter();
  const {
    currentUser,
    signInWithGoogle,
    logout,
    allInstitutions,
    allFacilities,
    allBookings,
    registeredUsers,
    institutionalRegistrations,
    demoRequests,
    aiAutomationJobs,
    platformSettings,
  } = useApp();

  const [authError, setAuthError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [activeTab, setActiveTab] = useState<SuperAdminTab>('overview');
  const [enrollSignal, setEnrollSignal] = useState(0);
  const [networkSearch, setNetworkSearch] = useState('');
  const [networkStatusFilter, setNetworkStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');

  const { backgroundImageUrl, backgroundScrimOpacity } = useWorkspaceBackground(
    'super_admin',
    currentUser?.email
  );

  const isLoginPage = currentPath === '/superadmin/login';

  // Fetch server security status only after Super Admin Firebase session is verified
  useEffect(() => {
    if (
      !isLoginPage &&
      currentPath === '/superadmin/dashboard' &&
      currentUser?.role === 'super_admin' &&
      auth.currentUser
    ) {
      auth.currentUser
        .getIdToken()
        .then((token) =>
          fetch('/api/superadmin/security-status', {
            headers: { Authorization: `Bearer ${token}` },
          })
        )
        .catch(() => null);
    }
  }, [isLoginPage, currentPath, currentUser]);

  // -------------------------------------------------------------
  // 1. SUPER ADMIN LOGIN (/superadmin/login)
  // -------------------------------------------------------------
  if (isLoginPage) {
    const handleGoogleSuperAdminLogin = async () => {
      setAuthError(null);
      setIsVerifying(true);
      const res = await signInWithGoogle('super_admin');
      setIsVerifying(false);
      if (res.success) {
        navigate('/superadmin/dashboard');
      } else {
        setAuthError(
          res.error ||
            'Unable to sign in. Ensure you are using an authorized platform administrator Google account.'
        );
      }
    };

    return (
      <AuthSplitLayout
        persona="super_admin"
        imageSrc={slateDuskImg}
        imageAlt="Architectural slate facade illuminated softly at dusk"
        visualKicker="Governance Console"
        visualHeadlinePrefix="Platform governance"
        visualHeadlineAccent="across campuses."
        visualDescription="Multi-university oversight, institutional onboarding verification, and Firestore security enforcement from an isolated command surface."
        highlights={[
          {
            title: 'Multi-Campus Isolation',
            detail: 'Strict tenant boundaries governed by Firebase security rules.',
          },
          {
            title: 'Institution Verification',
            detail: 'Approve and provision new university deployments cleanly.',
          },
          {
            title: 'Governance Audit Trail',
            detail: 'Session-scoped visibility across platform configuration changes.',
          },
        ]}
        formKicker="Restricted Platform Access"
        formTitle="Super Admin Sign In"
        formDescription="Continue with an authorized platform administrator Google account verified against Firebase Authentication and governance rules."
        buttonLabel="Continue with Google"
        loadingLabel="Verifying Firebase Governance..."
        isLoading={isVerifying}
        onSignIn={handleGoogleSuperAdminLogin}
        error={authError}
        guidanceNote="Access is strictly limited to verified platform administrator accounts provisioned in Firestore governance records."
        primarySecondaryAction={{
          prompt: 'Looking for campus-level controls?',
          label: 'Switch to University Admin',
          href: '/university/login',
        }}
      />
    );
  }

  // -------------------------------------------------------------
  // 2. SPATIAL GLASS SUPER ADMIN DASHBOARD (/superadmin/dashboard)
  // -------------------------------------------------------------
  const pendingInstRegs = institutionalRegistrations.filter((r) => r.status === 'pending');
  const pendingAiReviews = aiAutomationJobs.filter((j) => j.status === 'requires_human_approval');
  const approvedBookingsCount = allBookings.filter((b) => b.status === 'approved').length;
  const pendingBookingsCount = allBookings.filter((b) => b.status === 'pending').length;
  const rejectedBookingsCount = allBookings.filter((b) => b.status === 'rejected').length;
  const approvalRate = allBookings.length > 0 ? (approvedBookingsCount / allBookings.length) * 100 : 0;

  const navItems: GlassyNavItem<SuperAdminTab>[] = [
    {
      id: 'overview',
      label: 'Overview',
      shortLabel: 'Home',
      description: 'Network booking totals, campus breakdown, and pending actions.',
      prompt: 'Check network overview.',
      icon: LayoutDashboard,
    },
    {
      id: 'institutions',
      label: 'Universities',
      shortLabel: 'Schools',
      description: `Manage ${allInstitutions.length} participating schools, external policies, and campus admins.`,
      prompt: 'Manage participating universities.',
      icon: Building2,
      badge: allInstitutions.length,
    },
    {
      id: 'calendar',
      label: 'Network Calendar',
      shortLabel: 'Calendar',
      description: 'View facility schedules across all participating schools.',
      prompt: 'View cross-campus calendar.',
      icon: CalendarCheck2,
    },
    {
      id: 'onboarding',
      label: 'Onboarding & Demos',
      shortLabel: 'Intake',
      description: 'Approve new school applications and follow up on pilot demo requests.',
      prompt: 'Review applications and demos.',
      icon: ShieldAlert,
      badge: pendingInstRegs.length > 0 ? pendingInstRegs.length : undefined,
    },
    {
      id: 'users-security',
      label: 'Users & Security',
      shortLabel: 'Users',
      description: 'Manage user accounts, adjust roles, and review recent login activity.',
      prompt: 'Manage user accounts and security.',
      icon: Users,
    },
    {
      id: 'ai-automation',
      label: 'AI & Follow-Ups',
      shortLabel: 'Tasks',
      description: 'Review queued AI drafts, summaries, and manual coordinator follow-up notes.',
      prompt: 'Check AI drafts and follow-up queue.',
      icon: Bot,
      badge: pendingAiReviews.length > 0 ? pendingAiReviews.length : undefined,
    },
    {
      id: 'platform-settings',
      label: 'Rules & Settings',
      shortLabel: 'Settings',
      description: 'Customize booking rules, platform banner, and your workspace background.',
      prompt: 'Customize platform rules and appearance.',
      icon: Sliders,
    },
  ];

  const notifications: GlassyNotificationItem[] = [
    ...pendingInstRegs.map((reg) => ({
      id: `reg-${reg.id}`,
      title: `Application: ${reg.institutionName}`,
      description: `${reg.institutionType} · ${reg.officialEmail}`,
      meta: 'Needs approval',
      onSelect: () => setActiveTab('onboarding'),
    })),
    ...pendingAiReviews.map((job) => ({
      id: `ai-${job.id}`,
      title: `Task Review: ${job.title || 'Automation Job'}`,
      description: job.aiSummary || 'Waiting for Super Admin confirmation.',
      meta: 'Needs sign-off',
      onSelect: () => setActiveTab('ai-automation'),
    })),
  ];

  const campusBars = (() => {
    const items = allInstitutions.slice(0, 7).map((inst) => {
      const bookingsForInst = allBookings.filter((b) => b.institutionId === inst.id);
      return {
        label: inst.shortName,
        lower: bookingsForInst.filter((b) => b.status === 'approved').length,
        upper: bookingsForInst.filter((b) => b.status === 'pending').length,
      };
    });
    if (items.length === 0) {
      return [{ label: 'Network', lower: 0, upper: 0 }];
    }
    return items;
  })();

  const filteredNetworkBookings = allBookings.filter((b) => {
    if (networkStatusFilter !== 'all' && b.status !== networkStatusFilter) return false;
    const q = networkSearch.trim().toLowerCase();
    if (!q) return true;
    const inst = allInstitutions.find((i) => i.id === b.institutionId);
    return (
      b.eventName.toLowerCase().includes(q) ||
      b.facilityName.toLowerCase().includes(q) ||
      b.requesterName.toLowerCase().includes(q) ||
      (inst && inst.shortName.toLowerCase().includes(q))
    );
  });

  const handleExportNetworkCsv = () => {
    saveGlassyCsv('smartspace-network-bookings.csv', [
      ['Institution', 'Facility', 'Event', 'Requester', 'Date', 'Start', 'End', 'Status'],
      ...filteredNetworkBookings.map((b) => {
        const inst = allInstitutions.find((i) => i.id === b.institutionId);
        return [
          inst ? inst.shortName : b.institutionId,
          b.facilityName,
          b.eventName,
          b.requesterName,
          b.date,
          b.startTime,
          b.endTime,
          b.status,
        ];
      }),
    ]);
  };

  const viewActions = (
    <div className="flex items-center gap-2 flex-wrap">
      {activeTab === 'overview' && (
        <button type="button" className="gd-secondary" onClick={handleExportNetworkCsv}>
          <Download aria-hidden="true" />
          Export CSV
        </button>
      )}
      <button
        type="button"
        className="gd-primary"
        onClick={() => {
          setActiveTab('institutions');
          setEnrollSignal((n) => n + 1);
        }}
      >
        <PlusCircle aria-hidden="true" />
        Enroll University
      </button>
      <BackgroundThemeQuickPopover
        portalRole="super_admin"
        userKey={currentUser?.email}
        onOpenAppearanceSettings={() => setActiveTab('platform-settings')}
      />
    </div>
  );

  return (
    <GlassyShell
      initialTheme="dark"
      workspaceTitle="SmartSpace Governance"
      workspaceSubtitle={`Multi-University Network · ${allInstitutions.length} Workspaces`}
      backgroundImage={backgroundImageUrl}
      backgroundScrim={backgroundScrimOpacity}
      navItems={navItems}
      activeId={activeTab}
      onSelect={setActiveTab}
      userName={currentUser?.name || 'Platform Super Admin'}
      userMeta={currentUser?.email || 'Authorized Operator'}
      onSignOut={async () => {
        await logout();
        navigate('/access');
      }}
      onHomeClick={() => setActiveTab('overview')}
      notifications={notifications}
      viewKicker={
        <>
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Platform Super Administrator</span>
          <span aria-hidden="true">·</span>
          <span>Firebase Auth &amp; Firestore Rules Active</span>
        </>
      }
      viewActions={viewActions}
      announcement={platformSettings.announcementActive ? platformSettings.globalAnnouncement : null}
      footerLeft={
        <span>
          SmartSpace SaaS Platform Administration · {BUSINESS_CONFIG.legalEntityName}
        </span>
      }
      footerRight={<span>Multi-Tenant Pilot Network</span>}
    >
      {activeTab === 'overview' && (
        <div className="gd-command-grid">
          <div className="gd-command-side">
            <GlassyPanel
              title="Cross-campus bookings"
              className="gd-balance"
              action={<span className="gd-unit">Network</span>}
            >
              <div className="gd-balance-number">
                <GlassyCounter value={allBookings.length} />
              </div>
              <div className="gd-balance-change">
                <span className="gd-delta" data-attention={pendingBookingsCount > 0}>
                  <CalendarCheck2 aria-hidden="true" />
                  {approvalRate.toFixed(0)}% approved
                </span>
                <span>across {allInstitutions.length} participating universities</span>
              </div>

              <div className="gd-balance-actions">
                <button
                  type="button"
                  className="gd-primary"
                  onClick={() => setActiveTab('institutions')}
                >
                  View campuses
                </button>
                <button
                  type="button"
                  className="gd-secondary"
                  onClick={() => setActiveTab('platform-settings')}
                >
                  Booking rules
                </button>
              </div>

              <div className="gd-streams">
                <div>
                  <span>Approved</span>
                  <strong>{approvedBookingsCount}</strong>
                </div>
                <div>
                  <span>Pending</span>
                  <strong>{pendingBookingsCount}</strong>
                </div>
                <div>
                  <span>Rejected</span>
                  <strong>{rejectedBookingsCount}</strong>
                </div>
              </div>
            </GlassyPanel>

            <div className="gd-summary">
              <GlassyMetric
                title="Institutions"
                icon={<Building2 />}
                value={allInstitutions.length}
                detail="enrolled tenants"
              />
              <GlassyMetric
                title="Active spaces"
                icon={<Layers />}
                value={allFacilities.length}
                detail="across campuses"
                tone="teal"
              />
              <GlassyMetric
                title="Registered users"
                icon={<Users />}
                value={registeredUsers.length}
                detail="verified accounts"
              />
              <GlassyMetric
                title="Demo inquiries"
                icon={<Mail />}
                value={demoRequests.length}
                detail="onboarding pipeline"
              />
            </div>

            <GlassyPanel title="Pending Reviews" className="gd-approvals">
              <div className="gd-approval-content">
                <span className="gd-list-icon">
                  <ShieldAlert aria-hidden="true" />
                </span>
                <div>
                  <strong>
                    {pendingInstRegs.length + pendingAiReviews.length} item(s) waiting for review
                  </strong>
                  <small>
                    {pendingInstRegs.length} school applications · {pendingAiReviews.length} task approvals
                  </small>
                </div>
                <button
                  type="button"
                  className="gd-primary shrink-0"
                  onClick={() =>
                    setActiveTab(pendingInstRegs.length > 0 ? 'onboarding' : 'ai-automation')
                  }
                >
                  Review
                  <ArrowRight aria-hidden="true" />
                </button>
              </div>
            </GlassyPanel>
          </div>

          <div className="gd-activity space-y-3">
            <GlassyPanel
              title="Bookings by university"
              subtitle="Approved and pending bookings for each participating campus"
              className="gd-command-chart"
            >
              <GlassyStackChart
                title="Cross-campus booking activity"
                labels={['Approved', 'Pending']}
                tones={['teal', 'ochre']}
                items={campusBars}
              />
            </GlassyPanel>

            <GlassyPanel
              title="Cross-campus reservation activity"
              subtitle="Live tenant activity across enrolled university workspaces"
              action={
                <div className="gd-table-tools">
                  <label className="gd-search">
                    <Search aria-hidden="true" />
                    <input
                      type="search"
                      aria-label="Filter network reservations"
                      placeholder="Filter campus or event"
                      value={networkSearch}
                      onChange={(e) => setNetworkSearch(e.target.value)}
                    />
                  </label>
                  <label className="gd-filter">
                    <Filter aria-hidden="true" />
                    <select
                      aria-label="Filter network reservation status"
                      value={networkStatusFilter}
                      onChange={(e) =>
                        setNetworkStatusFilter(e.target.value as typeof networkStatusFilter)
                      }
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
                      <th>Campus</th>
                      <th>Facility</th>
                      <th>Event</th>
                      <th>Date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredNetworkBookings.slice(0, 8).map((b) => {
                      const inst = allInstitutions.find((i) => i.id === b.institutionId);
                      return (
                        <tr key={b.id}>
                          <td>{inst ? inst.shortName : b.institutionId}</td>
                          <td>{b.facilityName}</td>
                          <td>{b.eventName}</td>
                          <td>{b.date}</td>
                          <td>
                            <GlassyBadge status={b.status} />
                          </td>
                        </tr>
                      );
                    })}
                    {filteredNetworkBookings.length === 0 && (
                      <tr>
                        <td colSpan={5} className="gd-empty">
                          No matching reservations across participating campuses.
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

      {activeTab !== 'overview' && (
        <SuperAdminView
          activeSection={activeTab}
          onSectionChange={(sec) => setActiveTab(sec)}
          hideShellChrome={true}
          openEnrollModalSignal={enrollSignal}
        />
      )}
    </GlassyShell>
  );
};


