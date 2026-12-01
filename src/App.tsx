import React, { Suspense, lazy, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { RouterProvider, useRouter } from './router/RouterContext';
import { PublicMarketingPortal } from './portals/PublicMarketingPortal';
import { ToastContainer } from './components/ToastContainer';
import { ConsentProvider } from './context/ConsentContext';
import { ConsentBanner } from './components/ConsentBanner';
import { applyRouteSeo } from './utils/seo';

const RequestDemoPage = lazy(() =>
  import('./portals/RequestDemoPage').then((m) => ({ default: m.RequestDemoPage }))
);
const AccessGatewayPortal = lazy(() =>
  import('./portals/AccessGatewayPortal').then((m) => ({ default: m.AccessGatewayPortal }))
);
const EndUserPortal = lazy(() =>
  import('./portals/EndUserPortal').then((m) => ({ default: m.EndUserPortal }))
);
const UniversityAdminPortal = lazy(() =>
  import('./portals/UniversityAdminPortal').then((m) => ({ default: m.UniversityAdminPortal }))
);
const SuperAdminPortal = lazy(() =>
  import('./portals/SuperAdminPortal').then((m) => ({ default: m.SuperAdminPortal }))
);
const LegalPagesPortal = lazy(() =>
  import('./portals/LegalPagesPortal').then((m) => ({ default: m.LegalPagesPortal }))
);
const AccessDeniedScreen = lazy(() =>
  import('./components/AccessDeniedScreen').then((m) => ({ default: m.AccessDeniedScreen }))
);

const PortalSuspenseFallback: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-slate-50 text-xs font-semibold text-slate-600">
    Loading workspace...
  </div>
);

const AppRouteDispatcher: React.FC = () => {
  const { currentPath, navigate } = useRouter();
  const { currentUser, currentRole, isLoggedIn } = useApp();

  // Normalize path
  const path = currentPath || '/';

  useEffect(() => {
    applyRouteSeo(path);
  }, [path]);

  // -------------------------------------------------------------
  // ROUTE 1: PUBLIC MARKETING WEBSITE (/)
  // -------------------------------------------------------------
  if (path === '/' || path === '') {
    return <PublicMarketingPortal />;
  }

  return (
    <Suspense fallback={<PortalSuspenseFallback />}>
      {(() => {
        // -------------------------------------------------------------
        // ROUTE 2: INSTITUTIONAL DEMO REQUEST (/request-demo)
        // -------------------------------------------------------------
        if (path === '/request-demo') {
          return <RequestDemoPage />;
        }

        // -------------------------------------------------------------
        // ROUTE 3: ACCESS SELECTION GATEWAY (/access)
        // -------------------------------------------------------------
        if (path === '/access') {
          return <AccessGatewayPortal />;
        }

        // -------------------------------------------------------------
        // ROUTE 3B: LEGAL & GOVERNANCE PAGES
        // -------------------------------------------------------------
        if (path === '/privacy') {
          return <LegalPagesPortal page="privacy" />;
        }
        if (path === '/terms') {
          return <LegalPagesPortal page="terms" />;
        }
        if (path === '/cookies') {
          return <LegalPagesPortal page="cookies" />;
        }
        if (path === '/refunds') {
          return <LegalPagesPortal page="refunds" />;
        }
        if (path === '/accessibility') {
          return <LegalPagesPortal page="accessibility" />;
        }

        // -------------------------------------------------------------
        // ROUTE 4: END-USER PORTAL (/user/*)
        // -------------------------------------------------------------
        if (path === '/user/login') {
          return <EndUserPortal initialSubRoute="login" />;
        }

        if (path === '/user/register') {
          return <EndUserPortal initialSubRoute="register" />;
        }

        if (path === '/user/dashboard') {
          if (!isLoggedIn || !currentUser) {
            return <EndUserPortal initialSubRoute="login" />;
          }
          return <EndUserPortal initialSubRoute="dashboard" />;
        }

        // -------------------------------------------------------------
        // ROUTE 5: UNIVERSITY ADMIN PORTAL (/university/*)
        // -------------------------------------------------------------
        if (path === '/university/login') {
          return <UniversityAdminPortal initialSubRoute="login" />;
        }

        if (path === '/university/register') {
          return <UniversityAdminPortal initialSubRoute="register" />;
        }

        if (path === '/university/dashboard') {
          if (!isLoggedIn || !currentUser) {
            return <UniversityAdminPortal initialSubRoute="login" />;
          }

          if (currentRole === 'student' || currentRole === 'faculty') {
            return <AccessDeniedScreen requiredRole="university_admin" attemptedPath="/university/dashboard" />;
          }

          return <UniversityAdminPortal initialSubRoute="dashboard" />;
        }

        // -------------------------------------------------------------
        // ROUTE 6: SUPER ADMIN PORTAL (/superadmin/*)
        // -------------------------------------------------------------
        if (path === '/superadmin/login') {
          return <SuperAdminPortal initialSubRoute="login" />;
        }

        if (path === '/superadmin/dashboard') {
          if (!isLoggedIn || !currentUser) {
            return <SuperAdminPortal initialSubRoute="login" />;
          }

          if (currentRole !== 'super_admin') {
            return <AccessDeniedScreen requiredRole="super_admin" attemptedPath="/superadmin/dashboard" />;
          }

          return <SuperAdminPortal initialSubRoute="dashboard" />;
        }

        // Fallback 404: Return to public homepage
        return (
          <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl p-8 max-w-md w-full text-center space-y-4 shadow-xl border border-slate-200">
              <h1 className="text-2xl font-black text-slate-900">Page Not Found (404)</h1>
              <p className="text-xs text-slate-600">
                The requested route <code className="font-mono text-[#0077C8]">{path}</code> does not exist on SmartSpace.
              </p>
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/');
                }}
                className="inline-flex items-center justify-center w-full py-2.5 px-4 rounded-xl bg-[#0077C8] hover:bg-[#0060a3] text-white font-bold text-xs cursor-pointer shadow-md"
              >
                Return to Public Homepage
              </a>
            </div>
          </main>
        );
      })()}
    </Suspense>
  );
};

export default function App() {
  return (
    <AppProvider>
      <ConsentProvider>
        <RouterProvider>
          <AppRouteDispatcher />
          <ConsentBanner />
          <ToastContainer />
        </RouterProvider>
      </ConsentProvider>
    </AppProvider>
  );
}
