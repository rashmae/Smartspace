import React, { useState } from 'react';
import { useRouter } from '../router/RouterContext';
import SmartSpaceLogo from '../components/SmartSpaceLogo';
import { GuidedOnboardingWizard } from '../components/GuidedOnboardingWizard';
import { SpringSurface } from '../components/MotionPrimitives';
import { BUSINESS_CONFIG } from '../config/business';
import { useConsent } from '../context/ConsentContext';
import academicAtriumImg from '../assets/images/academic_library_atrium_1796547474003.jpg';
import campusCourtyardImg from '../assets/images/campus_sunlit_courtyard_1796547472066.jpg';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Lock,
  CheckCircle2,
  Compass,
} from 'lucide-react';

export const AccessGatewayPortal: React.FC = () => {
  const { navigate } = useRouter();
  const { openPreferences } = useConsent();
  const [gatewayMode, setGatewayMode] = useState<'direct' | 'guided'>('direct');

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex flex-col font-sans text-[#0B1528] antialiased selection:bg-blue-100 selection:text-blue-950 relative overflow-x-hidden">
      {/* Subtle architectural warm wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-gradient-to-b from-[#F4E7DA]/70 via-[#FAF9F6]/40 to-transparent"
      />

      {/* Top Header */}
      <header className="relative z-30 bg-[#FAF9F6]/85 backdrop-blur-md border-b border-slate-200/75 sticky top-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="cursor-pointer hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            title="Return to SmartSpace Homepage"
          >
            <SmartSpaceLogo size={30} compact={true} showTagline={false} />
          </a>

          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="text-xs font-semibold text-slate-600 hover:text-[#0077C8] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Return to Website</span>
          </a>
        </div>
      </header>

      {/* Main Gateway Selection */}
      <main className="relative z-10 flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 sm:py-16 flex flex-col justify-between">
        <div className="space-y-12">
          {/* Headline + Mode Switcher */}
          <div className="text-center max-w-2xl mx-auto space-y-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0077C8]">
              SmartSpace Access Gateway · Role-Isolated Portals
            </p>
            <h1 className="text-[clamp(2rem,3.6vw,2.9rem)] font-bold text-[#0B1528] tracking-[-0.03em] leading-[1.08]">
              Select your{' '}
              <span className="font-editorial italic font-normal text-[#0077C8]">
                SmartSpace
              </span>{' '}
              workspace
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed max-w-xl mx-auto">
              Cleanly separated workspaces for campus facility governance and student or faculty reservations. Pick a portal directly or launch the guided finder.
            </p>

            {/* Framer-style spring segmented mode switcher */}
            <div className="pt-2 flex justify-center">
              <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
                {[
                  { id: 'direct' as const, label: 'Direct Portal Selection' },
                  { id: 'guided' as const, label: '30-Sec Guided Setup', icon: <Compass className="w-3.5 h-3.5" /> },
                ].map((tab) => {
                  const active = gatewayMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setGatewayMode(tab.id)}
                      className={`relative px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                        active ? 'text-white' : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="gateway-mode-pill"
                          transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                          className="absolute inset-0 bg-[#0B1528] rounded-lg"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-1.5">
                        {tab.icon}
                        <span>{tab.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {gatewayMode === 'guided' ? (
            <div className="max-w-3xl mx-auto">
              <GuidedOnboardingWizard />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch max-w-5xl mx-auto">
              {/* OPTION A: FOR INSTITUTIONS */}
              <SpringSurface className="group bg-white rounded-[24px] border border-slate-200/90 hover:border-[#0077C8]/70 overflow-hidden shadow-xs hover:shadow-[0_22px_50px_-24px_rgba(11,21,40,0.22)] transition-all duration-200 flex flex-col justify-between">
                <div>
                  {/* Architectural Preview Header */}
                  <div className="relative aspect-[16/7] overflow-hidden bg-[#0B1528]">
                    <img
                      src={academicAtriumImg}
                      alt="Academic library atrium representing institutional operations"
                      className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-500"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#081020]/90 via-[#081020]/35 to-transparent"
                    />
                    <div className="absolute inset-x-7 bottom-5 flex items-end justify-between gap-3">
                      <div className="space-y-1">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#93C5FD] block">
                          01 · Primary Customers
                        </span>
                        <h2 className="text-2xl font-bold text-white tracking-[-0.02em]">
                          For Institutions
                        </h2>
                      </div>
                    </div>
                  </div>

                  <div className="p-7 sm:p-8 space-y-5">
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Manage university facilities, conflict policies, handler permissions, and physical plant operations.
                    </p>

                    <div className="border-t border-slate-100 pt-4 text-xs text-slate-600 space-y-1">
                      <p className="font-semibold text-[#0B1528]">Audience Scope</p>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Facility managers, physical plant directors, department chairs, and authorized campus administrators.
                      </p>
                    </div>

                    <ul className="text-xs text-slate-700 space-y-2.5">
                      <li className="flex items-center gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#0077C8] shrink-0" aria-hidden="true" />
                        <span>Campus facility catalog &amp; operating rules</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#0077C8] shrink-0" aria-hidden="true" />
                        <span>Approval and rejection review workflows</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#0077C8] shrink-0" aria-hidden="true" />
                        <span>Utilization analytics &amp; audit logs</span>
                      </li>
                    </ul>
                  </div>
                </div>

                {/* Actions for Option A */}
                <div className="px-7 pb-7 sm:px-8 sm:pb-8 pt-4 border-t border-slate-100 space-y-2.5">
                  <a
                    href="/university/login"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/university/login');
                    }}
                    className="w-full py-3.5 px-5 rounded-xl bg-[#0077C8] hover:bg-[#0062A6] text-white font-semibold text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.985]"
                  >
                    <span>University Admin Login</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </a>
                  <a
                    href="/university/register"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/university/register');
                    }}
                    className="block w-full py-2.5 px-4 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200/80 font-semibold text-xs transition-colors text-center cursor-pointer"
                  >
                    Register Your Institution
                  </a>
                </div>
              </SpringSurface>

              {/* OPTION B: FOR ORGANIZATIONS AND USERS */}
              <SpringSurface className="group bg-white rounded-[24px] border border-slate-200/90 hover:border-[#0B1528]/60 overflow-hidden shadow-xs hover:shadow-[0_22px_50px_-24px_rgba(11,21,40,0.22)] transition-all duration-200 flex flex-col justify-between">
                <div>
                  {/* Architectural Preview Header */}
                  <div className="relative aspect-[16/7] overflow-hidden bg-[#0B1528]">
                    <img
                      src={campusCourtyardImg}
                      alt="Sunlit campus courtyard representing student and faculty booking portal"
                      className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-500"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#081020]/90 via-[#081020]/35 to-transparent"
                    />
                    <div className="absolute inset-x-7 bottom-5 flex items-end justify-between gap-3">
                      <div className="space-y-1">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#FDE68A] block">
                          02 · Campus End Users
                        </span>
                        <h2 className="text-2xl font-bold text-white tracking-[-0.02em]">
                          For Organizations &amp; Users
                        </h2>
                      </div>
                    </div>
                  </div>

                  <div className="p-7 sm:p-8 space-y-5">
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Discover campus facilities, verify open timelines, submit reservation requests, and track entry permits.
                    </p>

                    <div className="border-t border-slate-100 pt-4 text-xs text-slate-600 space-y-1">
                      <p className="font-semibold text-[#0B1528]">Audience Scope</p>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Student organization officers, clubs, faculty members, academic departments, and university offices.
                      </p>
                    </div>

                    <ul className="text-xs text-slate-700 space-y-2.5">
                      <li className="flex items-center gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                        <span>Real-time venue availability verification</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                        <span>Digital reservation submission &amp; tracking</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                        <span>Official digital facility entry permits</span>
                      </li>
                    </ul>
                  </div>
                </div>

                {/* Actions for Option B */}
                <div className="px-7 pb-7 sm:px-8 sm:pb-8 pt-4 border-t border-slate-100 space-y-2.5">
                  <a
                    href="/user/login"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/user/login');
                    }}
                    className="w-full py-3.5 px-5 rounded-xl bg-[#0B1528] hover:bg-[#13223D] text-white font-semibold text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.985]"
                  >
                    <span>User Login</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </a>
                  <a
                    href="/user/register"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/user/register');
                    }}
                    className="block w-full py-2.5 px-4 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200/80 font-semibold text-xs transition-colors text-center cursor-pointer"
                  >
                    Create an Account
                  </a>
                </div>
              </SpringSurface>
            </div>
          )}
        </div>

        {/* Restricted Super Admin Link at the Bottom (unboxed hairline row) */}
        <div className="pt-12 border-t border-slate-200/70 mt-12 flex flex-col sm:flex-row items-center justify-center gap-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span>Platform Operations:</span>
          </span>
          <a
            href="/superadmin/login"
            onClick={(e) => {
              e.preventDefault();
              navigate('/superadmin/login');
            }}
            className="text-[#0B1528] font-semibold hover:text-[#0077C8] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Authorized SmartSpace Administrators</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </main>

      <footer className="relative z-10 bg-white/80 border-t border-slate-200/80 py-6 text-xs text-slate-600">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>© {new Date().getFullYear()} {BUSINESS_CONFIG.legalEntityName}. All rights reserved.</span>
          <nav aria-label="Legal policies" className="flex flex-wrap items-center gap-4 font-semibold">
            <a href="/privacy" onClick={(e) => { e.preventDefault(); navigate('/privacy'); }} className="hover:text-[#0077C8] cursor-pointer">Privacy</a>
            <a href="/terms" onClick={(e) => { e.preventDefault(); navigate('/terms'); }} className="hover:text-[#0077C8] cursor-pointer">Terms</a>
            <a href="/cookies" onClick={(e) => { e.preventDefault(); navigate('/cookies'); }} className="hover:text-[#0077C8] cursor-pointer">Cookies</a>
            <a href="/refunds" onClick={(e) => { e.preventDefault(); navigate('/refunds'); }} className="hover:text-[#0077C8] cursor-pointer">Refunds</a>
            <a href="/accessibility" onClick={(e) => { e.preventDefault(); navigate('/accessibility'); }} className="hover:text-[#0077C8] cursor-pointer">Accessibility</a>
            <button type="button" onClick={openPreferences} className="hover:text-[#0077C8] cursor-pointer">Cookie settings</button>
          </nav>
        </div>
      </footer>
    </div>
  );
};
