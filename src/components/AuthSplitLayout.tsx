import React from 'react';
import { useRouter } from '../router/RouterContext';
import { useConsent } from '../context/ConsentContext';
import { BUSINESS_CONFIG } from '../config/business';
import SmartSpaceLogo, { SmartSpaceMark } from './SmartSpaceLogo';
import { motion, useReducedMotion } from 'motion/react';
import { AlertCircle, ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';

export type AuthPortalPersona = 'user' | 'university' | 'super_admin';

export interface AuthHighlightItem {
  title: string;
  detail: string;
}

export interface AuthSecondaryLink {
  prompt: string;
  label: string;
  href: string;
}

interface AuthSplitLayoutProps {
  persona: AuthPortalPersona;
  imageSrc: string;
  imageAlt: string;
  visualKicker: string;
  visualHeadlinePrefix: string;
  visualHeadlineAccent: string;
  visualDescription: string;
  highlights: [AuthHighlightItem, AuthHighlightItem, AuthHighlightItem];
  formKicker: string;
  formTitle: string;
  formDescription: string;
  buttonLabel: string;
  loadingLabel: string;
  isLoading: boolean;
  onSignIn: () => void;
  error: string | null;
  guidanceNote: string;
  primarySecondaryAction?: AuthSecondaryLink;
  alternateAction?: AuthSecondaryLink;
}

const PORTAL_SWITCHER_ITEMS: { id: AuthPortalPersona; label: string; href: string }[] = [
  { id: 'user', label: 'Requester', href: '/user/login' },
  { id: 'university', label: 'University Admin', href: '/university/login' },
  { id: 'super_admin', label: 'Super Admin', href: '/superadmin/login' },
];

const GoogleColorMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    aria-hidden="true"
    focusable="false"
  >
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

export const AuthSplitLayout: React.FC<AuthSplitLayoutProps> = ({
  persona,
  imageSrc,
  imageAlt,
  visualKicker,
  visualHeadlinePrefix,
  visualHeadlineAccent,
  visualDescription,
  highlights,
  formKicker,
  formTitle,
  formDescription,
  buttonLabel,
  loadingLabel,
  isLoading,
  onSignIn,
  error,
  guidanceNote,
  primarySecondaryAction,
  alternateAction,
}) => {
  const { navigate } = useRouter();
  const { openPreferences } = useConsent();
  const prefersReducedMotion = useReducedMotion();

  const isDark = persona === 'super_admin';
  const isUniversity = persona === 'university';

  const surfaceBg = isDark
    ? 'bg-[#080E1A] text-slate-100 selection:bg-[#0077C8] selection:text-white'
    : 'bg-[#FAF9F6] text-[#0B1528] selection:bg-blue-100 selection:text-blue-950';

  const switcherContainerClass = isDark
    ? 'bg-[#101A2E] border-white/10'
    : 'bg-white border-slate-200/90 shadow-2xs';

  const ctaButtonClass = isDark
    ? 'bg-white text-[#0B1528] hover:bg-slate-100 border border-white/20 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.6)]'
    : isUniversity
      ? 'bg-[#0077C8] hover:bg-[#0062A6] text-white border border-[#0062A6] shadow-[0_14px_32px_-12px_rgba(0,119,200,0.55)]'
      : 'bg-[#0B1528] hover:bg-[#13223D] text-white border border-[#0B1528] shadow-[0_14px_32px_-12px_rgba(11,21,40,0.45)]';

  return (
    <div className={`min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 font-sans antialiased ${surfaceBg}`}>
      {/* LEFT / ARCHITECTURAL VISUAL SHOWCASE */}
      <aside className="hidden lg:flex lg:col-span-6 xl:col-span-7 p-3.5 xl:p-4">
        <div
          className={`relative w-full h-full min-h-[680px] rounded-[28px] overflow-hidden flex flex-col justify-between p-8 xl:p-11 border ${
            isDark ? 'border-white/10 bg-[#0B1528]' : 'border-slate-900/10 bg-[#0B1528]'
          }`}
        >
          {/* Edge-to-edge architectural photography */}
          <motion.img
            src={imageSrc}
            alt={imageAlt}
            initial={prefersReducedMotion ? false : { scale: 1.035, opacity: 0.85 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 w-full h-full object-cover object-center select-none"
            draggable={false}
          />

          {/* Layered contrast scrim */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#070D19]/95 via-[#091428]/48 to-[#070D19]/55"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#070D19]/65 via-transparent to-transparent"
          />

          {/* Top Bar inside Showcase */}
          <div className="relative z-10 flex items-center justify-between gap-4">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="cursor-pointer hover:opacity-90 transition-opacity focus-visible:outline-2 focus-visible:outline-[#FDB813] rounded-lg"
              aria-label="Return to SmartSpace Home"
            >
              <SmartSpaceLogo size={32} compact={true} showTagline={false} theme="dark" />
            </a>

            <span className="text-[11px] font-medium tracking-[0.16em] uppercase text-white/70">
              {visualKicker}
            </span>
          </div>

          {/* Bottom Editorial Statement & Architectural Highlights */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 space-y-8"
          >
            <div className="space-y-4 max-w-xl">
              <h2 className="text-3xl xl:text-[2.65rem] font-bold text-white leading-[1.08] tracking-[-0.03em]">
                {visualHeadlinePrefix}{' '}
                <span className="font-editorial italic font-normal text-[#FDE68A]">
                  {visualHeadlineAccent}
                </span>
              </h2>
              <p className="text-sm xl:text-[15px] text-white/80 leading-relaxed max-w-md">
                {visualDescription}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/15">
              {highlights.map((item) => (
                <div key={item.title} className="space-y-1">
                  <p className="text-xs font-semibold text-white tracking-tight">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-white/70 leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </aside>

      {/* RIGHT / AUTHENTICATION WORKSPACE */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between min-h-screen px-5 py-6 sm:px-10 sm:py-8 lg:px-12 xl:px-16">
        {/* Top Navigation Row */}
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="lg:hidden cursor-pointer hover:opacity-90 transition-opacity"
              aria-label="SmartSpace Home"
            >
              <SmartSpaceLogo
                size={28}
                compact={true}
                showTagline={false}
                theme={isDark ? 'dark' : 'light'}
              />
            </a>

            <a
              href="/access"
              onClick={(e) => {
                e.preventDefault();
                navigate('/access');
              }}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                isDark
                  ? 'text-slate-300 hover:text-white'
                  : 'text-slate-600 hover:text-[#0077C8]'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Access Gateway</span>
            </a>
          </div>

          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className={`text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Return to Website
          </a>
        </header>

        {/* Centered Interactive Form Stack */}
        <main className="w-full max-w-[420px] mx-auto py-8 lg:py-10 space-y-7">
          {/* Interactive Role Switcher Tabs */}
          <nav
            aria-label="Switch login portal"
            className={`p-1 rounded-xl border grid grid-cols-3 gap-1 ${switcherContainerClass}`}
          >
            {PORTAL_SWITCHER_ITEMS.map((tab) => {
              const isActive = tab.id === persona;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (!isActive) navigate(tab.href);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-2 px-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors duration-150 cursor-pointer text-center whitespace-nowrap ${
                    isActive
                      ? isDark
                        ? 'text-[#0B1528]'
                        : 'text-white'
                      : isDark
                        ? 'text-slate-300 hover:text-white'
                        : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="auth-portal-tab"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0.01 }
                          : { type: 'spring', stiffness: 460, damping: 34 }
                      }
                      className={`absolute inset-0 rounded-lg ${
                        isDark
                          ? 'bg-white'
                          : isUniversity
                            ? 'bg-[#0077C8]'
                            : 'bg-[#0B1528]'
                      }`}
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Identity Lockup & Headline */}
          <motion.div
            key={persona}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            <div className="space-y-4">
              <div className="flex items-center gap-3.5">
                <SmartSpaceMark
                  size={48}
                  theme={isDark ? 'dark' : 'light'}
                  prominent={true}
                  decorative={true}
                />
                <p
                  className={`text-[11px] font-semibold uppercase tracking-[0.16em] ${
                    isDark
                      ? 'text-[#60A5FA]'
                      : isUniversity
                        ? 'text-[#0077C8]'
                        : 'text-slate-500'
                  }`}
                >
                  {formKicker}
                </p>
              </div>

              <div className="space-y-2">
                <h1
                  className={`text-[clamp(1.75rem,2.7vw,2.25rem)] font-bold tracking-[-0.03em] leading-[1.12] ${
                    isDark ? 'text-white' : 'text-[#0B1528]'
                  }`}
                >
                  {formTitle}
                </h1>
                <p
                  className={`text-sm leading-relaxed ${
                    isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {formDescription}
                </p>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                  isDark
                    ? 'bg-red-950/60 border-red-500/40 text-red-200'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                <AlertCircle
                  className={`w-4 h-4 shrink-0 mt-0.5 ${isDark ? 'text-red-400' : 'text-red-600'}`}
                  aria-hidden="true"
                />
                <span className="leading-relaxed font-medium">{error}</span>
              </div>
            )}

            {/* Primary Google Authentication Action */}
            <div className="space-y-4">
              <button
                type="button"
                disabled={isLoading}
                onClick={onSignIn}
                className={`group w-full min-h-[52px] px-5 py-3.5 rounded-2xl font-semibold text-sm transition-all duration-150 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.985] ${ctaButtonClass}`}
              >
                <span className="flex items-center gap-3">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      isDark ? 'bg-slate-100' : 'bg-white'
                    }`}
                  >
                    {isLoading ? (
                      <Loader2 className="w-4 h-4 text-slate-700 animate-spin" aria-hidden="true" />
                    ) : (
                      <GoogleColorMark className="w-4 h-4" />
                    )}
                  </span>
                  <span>{isLoading ? loadingLabel : buttonLabel}</span>
                </span>

                <ArrowRight
                  className="w-4 h-4 opacity-75 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all duration-150"
                  aria-hidden="true"
                />
              </button>

              <p
                className={`text-xs leading-relaxed ${
                  isDark ? 'text-slate-400' : 'text-slate-600'
                }`}
              >
                {guidanceNote}
              </p>
            </div>

            {/* Secondary Account / Portal Links */}
            {(primarySecondaryAction || alternateAction) && (
              <div
                className={`pt-5 border-t space-y-2.5 text-xs ${
                  isDark ? 'border-white/10 text-slate-400' : 'border-slate-200/80 text-slate-600'
                }`}
              >
                {primarySecondaryAction && (
                  <p>
                    {primarySecondaryAction.prompt}{' '}
                    <a
                      href={primarySecondaryAction.href}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(primarySecondaryAction.href);
                      }}
                      className={`font-semibold hover:underline cursor-pointer ${
                        isDark ? 'text-white' : 'text-[#0077C8]'
                      }`}
                    >
                      {primarySecondaryAction.label}
                    </a>
                  </p>
                )}

                {alternateAction && (
                  <p>
                    {alternateAction.prompt}{' '}
                    <a
                      href={alternateAction.href}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(alternateAction.href);
                      }}
                      className={`font-semibold hover:underline cursor-pointer ${
                        isDark ? 'text-slate-200' : 'text-slate-900'
                      }`}
                    >
                      {alternateAction.label}
                    </a>
                  </p>
                )}
              </div>
            )}
          </motion.div>
        </main>

        {/* Bottom Legal & Governance Footer */}
        <footer
          className={`pt-6 border-t flex flex-wrap items-center justify-between gap-3 text-[11px] ${
            isDark
              ? 'border-white/10 text-slate-400'
              : 'border-slate-200/70 text-slate-500'
          }`}
        >
          <span>© {new Date().getFullYear()} {BUSINESS_CONFIG.legalEntityName}</span>
          <nav aria-label="Legal links" className="flex flex-wrap items-center gap-3.5 font-medium">
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                navigate('/privacy');
              }}
              className="hover:underline cursor-pointer"
            >
              Privacy
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                navigate('/terms');
              }}
              className="hover:underline cursor-pointer"
            >
              Terms
            </a>
            <a
              href="/accessibility"
              onClick={(e) => {
                e.preventDefault();
                navigate('/accessibility');
              }}
              className="hover:underline cursor-pointer"
            >
              Accessibility
            </a>
            <button
              type="button"
              onClick={openPreferences}
              className="hover:underline cursor-pointer"
            >
              Cookies
            </button>
          </nav>
        </footer>
      </div>
    </div>
  );
};
