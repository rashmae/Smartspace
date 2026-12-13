import React, { useState, useMemo, useRef } from 'react';
import { useRouter } from '../router/RouterContext';
import { useApp } from '../context/AppContext';
import SmartSpaceLogo, { SmartSpaceMark } from '../components/SmartSpaceLogo';
import PushpinTearFooter from '../components/ui/pushpin-tear-footer';
import FaqSection, { FaqSectionData } from '../components/ui/faq-scroller';
import TimelineBlock01 from '../components/ui/timeline-01';
import { CustomCursor } from '../components/landing/CustomCursor';
import { LandingNav } from '../components/landing/LandingNav';
import { HeroCinema } from '../components/landing/HeroCinema';
import { VenueCategoryChip } from '../components/landing/FloatingSearchBar';
import { FacilityDetailModal } from '../components/FacilityDetailModal';
import { ExecutiveDeckModal } from '../components/ExecutiveDeckModal';
import { DemoRequestModal } from '../components/DemoRequestModal';
import { SaaSPricingMatrix } from '../components/SaaSPricingMatrix';
import { CampusPrecisionShowcase } from '../components/landing/CampusPrecisionShowcase';
import { Facility } from '../types';
import { BUSINESS_CONFIG } from '../config/business';
import { FACILITY_IMAGES } from '../data/facilityImages';
import { useConsent } from '../context/ConsentContext';
import {
  motion,
  MotionConfig,
  useScroll,
  useTransform,
  useSpring,
  useReducedMotion,
} from 'motion/react';
import {
  FloatingPanelBody,
  FloatingPanelCloseButton,
  FloatingPanelContent,
  FloatingPanelFooter,
  FloatingPanelForm,
  FloatingPanelHeader,
  FloatingPanelLabel,
  FloatingPanelRoot,
  FloatingPanelSubmitButton,
  FloatingPanelTextarea,
  FloatingPanelTrigger,
} from '../components/ui/floating-panel';
import {
  ShieldCheck,
  ArrowRight,
  ChevronRight,
  CheckCircle2,
  FileCheck2,
  Search,
  Lock,
  MapPin,
} from 'lucide-react';

export const PublicMarketingPortal: React.FC = () => {
  const { navigate } = useRouter();
  const { allInstitutions } = useApp();
  const { openPreferences } = useConsent();
  const shouldReduceMotion = useReducedMotion();

  // Scroll-linked storytelling refs (HeroCinema + #about scroll story)
  const heroRef = useRef<HTMLDivElement>(null);
  const storyRef = useRef<HTMLElement>(null);

  const { scrollYProgress: storyScrollProgress } = useScroll({
    target: storyRef,
    offset: ['start 0.85', 'end 0.3'],
  });
  const smoothStoryProgress = useSpring(storyScrollProgress, {
    stiffness: 90,
    damping: 26,
    restDelta: 0.001,
  });
  const storyVisualScale = useTransform(
    smoothStoryProgress,
    [0, 1],
    [shouldReduceMotion ? 1 : 0.96, 1.02]
  );
  const storyProgressWidth = useTransform(smoothStoryProgress, [0, 1], ['0%', '100%']);

  // Modal states
  const [isExecutiveDeckOpen, setIsExecutiveDeckOpen] = useState(false);
  const [selectedFacilityForModal, setSelectedFacilityForModal] = useState<Facility | null>(null);

  // Hero floating search bar & catalog filter state
  const [searchCampus, setSearchCampus] = useState<string>('all');
  const [searchVenueType, setSearchVenueType] = useState<VenueCategoryChip>('All');
  const [searchDateISO, setSearchDateISO] = useState<string>('');
  const [searchPeopleCount, setSearchPeopleCount] = useState<number>(0);

  // Facility discovery catalog states
  const [selectedPreviewCategory, setSelectedPreviewCategory] = useState<string>('All');

  // Interactive Product Interface Showcase state
  const [activeShowcaseTab, setActiveShowcaseTab] = useState<'directory' | 'calendar' | 'approval' | 'reports'>('directory');

  const [quickPilotNote, setQuickPilotNote] = useState<string | null>(null);


  // Curated Sample Facility Previews (Representative preview venues with Elo One aesthetic metadata)
  const samplePreviewFacilities: (Facility & {
    sector: string;
    badgeColor: string;
    eloGradient: string;
    eloOutcome: string;
    eloStats: { num: string; label: string }[];
    monogramType: 'auditorium' | 'gym' | 'lab' | 'courts' | 'conference' | 'lecture';
  })[] = useMemo(() => [
    {
      id: 'preview-fac-auditorium',
      institutionId: 'public-he-inst',
      sector: 'Public Higher Education Institution',
      name: 'Sample Cultural Auditorium (Illustrative)',
      type: 'University Auditorium',
      building: 'Sample Arts & Culture Wing',
      floor: 'Level 1 & Mezzanine',
      capacity: 450,
      equipment: ['Dual 4K Laser Projection', 'Stage PA Rig', 'Automated Stage Curtains', 'Central Air Conditioning'],
      operatingHours: { open: '08:00', close: '21:00', days: 'Monday – Saturday' },
      rules: [
        'Academic assemblies, student symposiums, and cultural events only',
        'No open flame or prohibited chemical substances permitted',
        'Technical staff supervision required for stage lighting and sound controls',
      ],
      bookingRequirements: ['Faculty Adviser Signature', 'Student Affairs Clearance', 'Advance Notice Policy'],
      imageUrl: FACILITY_IMAGES.auditorium,
      description: 'Illustrative preview of a multi-tier auditorium profile configured for institutional symposiums, assemblies, and academic ceremonies.',
      badgeColor: 'border-[#0077C8] text-[#0077C8] bg-blue-50',
      status: 'active',
      eloGradient: 'radial-gradient(circle at top left, rgb(176, 64, 18), rgb(46, 13, 4))',
      eloOutcome: 'Designed to reduce double bookings across campus assemblies and symposiums',
      eloStats: [
        { num: '450', label: 'Illustrative Seats' },
        { num: 'Lock', label: 'Conflict Check Workflow' },
      ],
      monogramType: 'auditorium',
    },
    {
      id: 'preview-fac-gym',
      institutionId: 'public-he-inst',
      sector: 'Public Higher Education Institution',
      name: 'Sample University Sports Arena (Illustrative)',
      type: 'Gymnasium',
      building: 'Sample Athletic Pavilion',
      floor: 'Main Arena Level',
      capacity: 800,
      equipment: ['Hardwood Multi-Sport Court', 'Digital LED Scoreboard', 'Retractable Bleachers', 'Locker & Shower Rooms'],
      operatingHours: { open: '06:00', close: '22:00', days: 'Monday – Sunday' },
      rules: [
        'Non-marking athletic footwear strictly required',
        'Varsity schedule priority windows apply',
        'Sports equipment must be returned to athletics inventory',
      ],
      bookingRequirements: ['Athletics Director Endorsement', 'Security Office Clearance'],
      imageUrl: FACILITY_IMAGES.sportsArena,
      description: 'Illustrative preview of a university athletic arena profile equipped for tournaments, student assemblies, and intramural sports.',
      badgeColor: 'border-[#EE2726] text-[#EE2726] bg-red-50',
      status: 'active',
      eloGradient: 'linear-gradient(135deg, rgb(236, 96, 28), rgb(250, 150, 56))',
      eloOutcome: 'Designed to track varsity windows and multi-step clearance approvals',
      eloStats: [
        { num: '800', label: 'Illustrative Capacity' },
        { num: 'Permit', label: 'Approval Workflow' },
      ],
      monogramType: 'gym',
    },
    {
      id: 'preview-fac-lab',
      institutionId: 'private-he-inst',
      sector: 'Private Higher Education University',
      name: 'Sample Computing Lab (Illustrative)',
      type: 'Computer Laboratory',
      building: 'Sample Technology Hall',
      floor: 'Level 3, West Wing',
      capacity: 35,
      equipment: ['35 Workstation Terminals', 'Gigabit Fiber Uplink', 'Interactive 85" Smart Display', 'Dedicated UPS Power'],
      operatingHours: { open: '07:30', close: '20:00', days: 'Monday – Saturday' },
      rules: [
        'Laboratory custodian sign-in required',
        'No external flash storage without antivirus scan',
        'Stations must be shut down post-session',
      ],
      bookingRequirements: ['Department Chair Approval', 'Lab Custodian Endorsement'],
      imageUrl: FACILITY_IMAGES.computingLab,
      description: 'Illustrative preview of a computer laboratory profile for programming sessions, engineering modeling, and research work.',
      badgeColor: 'border-[#8CC63F] text-emerald-800 bg-lime-50',
      status: 'active',
      eloGradient: 'radial-gradient(circle at top left, rgb(132, 52, 22), rgb(24, 9, 5))',
      eloOutcome: 'Designed to replace manual lab sign-in sheets with digital slot requests',
      eloStats: [
        { num: '35', label: 'Illustrative Stations' },
        { num: 'Custodian', label: 'Approval Step' },
      ],
      monogramType: 'lab',
    },
    {
      id: 'preview-fac-courts',
      institutionId: 'private-he-inst',
      sector: 'Private Higher Education University',
      name: 'Sample Athletics Tennis Courts (Illustrative)',
      type: 'Open Court',
      building: 'Sample Outdoor Sports Quadrangle',
      floor: 'Ground Level Outdoor',
      capacity: 60,
      equipment: ['Dual Hardcourt Surfaces', 'High-Lumen Night Floodlights', 'Umpire High Chairs', 'Player Rest Pavilion'],
      operatingHours: { open: '06:00', close: '20:30', days: 'Monday – Sunday' },
      rules: [
        'Court tennis shoes strictly required',
        'Floodlights must be shut off immediately after evening bookings',
      ],
      bookingRequirements: ['Athletics Department Clearance', 'Advance Notice Policy'],
      imageUrl: FACILITY_IMAGES.tennisCourts,
      description: 'Illustrative preview of an outdoor athletics court profile for scheduled practice sessions and student tournaments.',
      badgeColor: 'border-[#FDB813] text-amber-800 bg-amber-50',
      status: 'active',
      eloGradient: 'radial-gradient(circle at top left, rgb(195, 115, 20), rgb(65, 30, 5))',
      eloOutcome: 'Scheduled court blocks with operating hour guardrails',
      eloStats: [
        { num: '60', label: 'Illustrative Capacity' },
        { num: '2', label: 'Sample Courts' },
      ],
      monogramType: 'courts',
    },
    {
      id: 'preview-fac-conference',
      institutionId: 'public-he-inst',
      sector: 'Public Higher Education Institution',
      name: 'Sample Conference Boardroom (Illustrative)',
      type: 'Conference Room',
      building: 'Sample Administration Hall',
      floor: 'Level 4, Executive Suite',
      capacity: 25,
      equipment: ['Teleconference Rig', 'Acoustic Soundproofing', 'Digital Whiteboard', 'Conference Microphones'],
      operatingHours: { open: '08:00', close: '18:00', days: 'Monday – Friday' },
      rules: [
        'Executive committee and university council priority reservations',
        'Audio/video gear calibrated by IT physical plant technicians',
      ],
      bookingRequirements: ['Office Head Endorsement'],
      imageUrl: FACILITY_IMAGES.boardroom,
      description: 'Illustrative preview of a conference boardroom profile tailored for faculty meetings, thesis defenses, and administrative briefings.',
      badgeColor: 'border-[#0077C8] text-[#0077C8] bg-blue-50',
      status: 'active',
      eloGradient: 'radial-gradient(circle at top left, rgb(160, 58, 20), rgb(38, 12, 6))',
      eloOutcome: 'Structured approval tracking for committee meetings and thesis panels',
      eloStats: [
        { num: '25', label: 'Illustrative Seats' },
        { num: 'Log', label: 'Approval Record' },
      ],
      monogramType: 'conference',
    },
    {
      id: 'preview-fac-lecture-a',
      institutionId: 'public-he-inst',
      sector: 'Public Higher Education Institution',
      name: 'Sample Interactive Lecture Hall (Illustrative)',
      type: 'Lecture Hall',
      building: 'Sample Academic Complex',
      floor: 'Level 2, North Wing',
      capacity: 60,
      equipment: ['Dual Projectors', 'Wireless Audio Rig', 'Tiered Desks', 'Faculty HDMI Pod'],
      operatingHours: { open: '07:30', close: '20:00', days: 'Monday – Saturday' },
      rules: [
        'Academic department lectures and student symposiums only',
        'Beverages strictly restricted to capped water bottles',
      ],
      bookingRequirements: ['Academic Department Chair Clearance', 'Advance Notice Policy'],
      imageUrl: FACILITY_IMAGES.lectureHall,
      description: 'Illustrative preview of a tiered lecture hall profile for college lectures, colloquia, and faculty seminars.',
      badgeColor: 'border-[#8CC63F] text-emerald-800 bg-lime-50',
      status: 'active',
      eloGradient: 'linear-gradient(135deg, rgb(185, 45, 25), rgb(85, 15, 10))',
      eloOutcome: 'Departmental clearance routing configured per room schedule',
      eloStats: [
        { num: '60', label: 'Illustrative Desks' },
        { num: 'Policy', label: 'Notice Rules' },
      ],
      monogramType: 'lecture',
    },
  ], []);

  // Filter sample preview facilities by category
  const filteredPreviewFacilities = useMemo(() => {
    return samplePreviewFacilities.filter((fac) => {
      if (selectedPreviewCategory === 'All') return true;
      if (selectedPreviewCategory === 'Auditoriums' && fac.type === 'University Auditorium') return true;
      if (selectedPreviewCategory === 'Gyms & Courts' && (fac.type === 'Gymnasium' || fac.type === 'Open Court')) return true;
      if (selectedPreviewCategory === 'Laboratories' && fac.type === 'Computer Laboratory') return true;
      if (selectedPreviewCategory === 'Lecture & Conference' && (fac.type === 'Lecture Hall' || fac.type === 'Conference Room')) return true;
      return true;
    });
  }, [samplePreviewFacilities, selectedPreviewCategory]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleHeroSearch = () => {
    if (searchVenueType === 'Auditorium') setSelectedPreviewCategory('Auditoriums');
    else if (searchVenueType === 'Gymnasium' || searchVenueType === 'Courts')
      setSelectedPreviewCategory('Gyms & Courts');
    else if (searchVenueType === 'Laboratory') setSelectedPreviewCategory('Laboratories');
    else if (searchVenueType === 'Lecture Hall' || searchVenueType === 'Conference Room')
      setSelectedPreviewCategory('Lecture & Conference');
    else setSelectedPreviewCategory('All');

    scrollToSection('facilities-catalog');
  };

  const faqs = [
    {
      id: 'q1',
      topic: 'Conflict Prevention',
      icon: 'calendar' as const,
      q: 'How does SmartSpace help prevent double bookings across university venues?',
      a: 'SmartSpace checks submitted date and time blocks against existing pending or approved reservations for the same facility, helping campus administrators spot and block overlapping schedule requests before approval.',
    },
    {
      id: 'q2',
      topic: 'Cross-Campus Access',
      icon: 'users' as const,
      q: 'Can student organizations request facilities across participating institutions?',
      a: 'Each subscribing institution defines its own booking clearance policy (such as host college dean endorsement or recognized student council clearance) and chooses whether spaces are open to internal or cross-campus requests.',
    },
    {
      id: 'q3',
      topic: 'Gate & Venue Access',
      icon: 'permit' as const,
      q: 'How are physical campus gates and keys managed on event day?',
      a: 'Once an institutional administrator approves a reservation, SmartSpace issues a digital facility permit reference tied to that booking record so campus security and building custodians can verify booking details at the venue. Scannable QR gate passes are planned.',
    },
    {
      id: 'q4',
      topic: 'Governance Rules',
      icon: 'sliders' as const,
      q: 'What equipment and operating constraints can administrators set?',
      a: 'Institutional administrators can configure advance booking rules, required endorsement notes, maximum room capacities, equipment lists, and operating hours per facility.',
    },
    {
      id: 'q5',
      topic: 'Campus Onboarding',
      icon: 'building' as const,
      q: 'How can a university or college onboard with SmartSpace?',
      a: 'Higher education institutions can request a guided pilot walkthrough or submit an institutional registration inquiry. Our team configures an evaluation workspace tailored to your approval workflow.',
    },
    {
      id: 'q6',
      topic: 'Pilot & Privacy',
      icon: 'sliders' as const,
      q: 'Are campuses charged during the pilot, and how is institutional data handled?',
      a: 'No online payments are collected yet—every institution starts on a free 60-day pilot (₱0). Planned monthly institutional rates are Basic ₱1,500/mo, Professional ₱3,000/mo, and Enterprise ₱6,000/mo, with RA 10173 Data Privacy Act alignment documented for institutional review.',
    },
  ];

  const faqSectionData: FaqSectionData = {
    eyebrow: 'Common Questions',
    mainTitle: 'Frequently Asked Questions',
    mainSubtitle:
      'Everything university boards, physical plant managers, and student organizations need to know about SmartSpace.',
    ctaLabel: 'Request institutional walkthrough',
    rows: [
      {
        id: 'faq-row-1',
        speed: '56s',
        direction: 'left',
        faqItems: [faqs[0], faqs[1], faqs[2], faqs[3]].map((item) => ({
          id: `r1-${item.id}`,
          question: item.q,
          answer: item.a,
          topic: item.topic,
          icon: item.icon,
        })),
      },
      {
        id: 'faq-row-2',
        speed: '50s',
        direction: 'right',
        faqItems: [faqs[4], faqs[5], faqs[1], faqs[2]].map((item, idx) => ({
          id: `r2-${item.id}-${idx}`,
          question: item.q,
          answer: item.a,
          topic: item.topic,
          icon: item.icon,
        })),
      },
    ],
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen smartspace-landing-canvas font-sans antialiased selection:bg-blue-100 selection:text-blue-900">
        <CustomCursor />

        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-[#0077C8] focus:text-white focus:font-bold focus:text-xs focus:shadow-xl"
        >
          Skip to main content
        </a>

        {/* 1. FIXED TRANSPARENT-TO-GLASS NAVIGATION */}
        <LandingNav
          onNavigate={navigate}
          onScrollToSection={scrollToSection}
        />

        <main id="main-content" tabIndex={-1} className="focus:outline-none">
        {/* 2. CINEMATIC FULL-BLEED PHOTO HERO + FLOATING SEARCH BAR */}
        <HeroCinema
          heroRef={heroRef}
          institutions={allInstitutions}
          campus={searchCampus}
          onCampusChange={setSearchCampus}
          venueType={searchVenueType}
          onVenueTypeChange={setSearchVenueType}
          dateISO={searchDateISO}
          onDateChange={setSearchDateISO}
          peopleCount={searchPeopleCount}
          onPeopleCountChange={setSearchPeopleCount}
          onSearch={handleHeroSearch}
          onRequestDemo={() => navigate('/request-demo')}
          onExploreFacilities={() => scrollToSection('facilities-catalog')}
          onOpenExecutiveDeck={() => setIsExecutiveDeckOpen(true)}
        />

        {/* ------------------------------------------------------------- */}
        {/* 3. FACILITIES CATALOG (#facilities-catalog)                   */}
        {/* ------------------------------------------------------------- */}
        <section id="facilities-catalog" className="py-24 lg:py-32 bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            {/* Section Header */}
            <div className="text-center max-w-3xl mx-auto space-y-4">
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#0077C8]">
                Facility Directory Preview
              </p>
              <h2 className="text-3xl sm:text-5xl font-black text-slate-950 tracking-tight">
                Preview Campus Facilities
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed font-normal">
                In SmartSpace, a facility is any shared, bookable campus space—such as a lecture room, computer lab, auditorium, conference room, gymnasium, or open court—with defined seating capacity, equipment, operating hours, and booking rules.
              </p>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {[
                { id: 'All', label: 'All Sample Previews' },
                { id: 'Auditoriums', label: 'Auditoriums & Event Halls' },
                { id: 'Gyms & Courts', label: 'Sports & Gymnasiums' },
                { id: 'Laboratories', label: 'STEM Laboratories' },
                { id: 'Lecture & Conference', label: 'Lecture & Conference Halls' },
              ].map((cat) => {
                const isSelected = selectedPreviewCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedPreviewCategory(cat.id)}
                    className={`relative px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      isSelected
                        ? 'text-white'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="landing-preview-cat-bg"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-xl bg-[#0077C8] shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{cat.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Curated Preview Cards Grid (SmartSpace Identity) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredPreviewFacilities.map((facility) => (
                <motion.div
                  key={facility.id}
                  layout={!shouldReduceMotion}
                  whileHover={shouldReduceMotion ? undefined : { y: -4 }}
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.99 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-lg transition-shadow duration-300 flex flex-col justify-between group"
                >
                  <div>
                    {/* 4:3 Image Frame */}
                    <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                      <img
                        src={facility.imageUrl}
                        alt={`${facility.name} — illustrative sample campus venue`}
                        width={800}
                        height={600}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                        loading="lazy"
                        decoding="async"
                      />
                      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/60 to-transparent pointer-events-none" />
                      <span className="absolute top-3 left-3 px-2 py-0.5 rounded-md text-[10px] font-semibold tracking-wide bg-slate-950/75 text-white backdrop-blur-xs">
                        Sample Preview
                      </span>
                    </div>

                    {/* Content */}
                    <div className="p-6 space-y-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#005A9C] truncate">
                          <span>{facility.type}</span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="text-slate-500 font-medium truncate">{facility.sector}</span>
                        </div>
                        <h3 className="text-lg font-black text-slate-950 line-clamp-1 group-hover:text-[#0077C8] transition-colors">
                          {facility.name}
                        </h3>
                        <p className="text-xs text-slate-600 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
                          <span className="line-clamp-1">{facility.building} · {facility.floor}</span>
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100">
                        <div>
                          <span className="text-[10px] text-slate-600 block font-medium">Capacity</span>
                          <span className="font-bold text-slate-800">{facility.capacity} seats</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-600 block font-medium">Operating Hours</span>
                          <span className="font-bold text-slate-800 font-mono text-[11px]">
                            {facility.operatingHours.open} – {facility.operatingHours.close}
                          </span>
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-600 line-clamp-1">
                        {facility.equipment.slice(0, 3).join(' · ')}
                      </p>
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="p-6 pt-0 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedFacilityForModal(facility)}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer text-center"
                    >
                      Quick Specs
                    </button>
                    <a
                      href="/access"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate('/access');
                      }}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-[#0077C8] hover:bg-[#0060a3] text-white text-xs font-bold transition-colors cursor-pointer text-center flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sign In</span>
                    </a>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Authenticated Access Gateway Callout */}
            <div className="relative overflow-hidden rounded-3xl bg-[#0B1528] text-white p-8 sm:p-10 border border-slate-800 shadow-xl space-y-6">
              <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#FDB813] flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Authenticated Campus Access Required</span>
                  </p>
                  <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                    Sign In to Access Your Institutional Facility Catalog
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-normal">
                    To protect campus venues and verify institutional credentials, live 12-hour conflict calendars and digital booking requests require signing in.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto shrink-0">
                  <a
                    href="/access"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/access');
                    }}
                    className="px-6 py-3.5 rounded-xl bg-[#0077C8] hover:bg-[#0060a3] text-white text-xs sm:text-sm font-bold shadow-lg shadow-blue-900/30 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                  >
                    <Lock className="w-4 h-4" aria-hidden="true" />
                    <span>Log In to View All Facilities</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </a>
                  <a
                    href="/user/register"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/user/register');
                    }}
                    className="px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/20 text-xs sm:text-sm font-bold transition-all text-center cursor-pointer inline-flex items-center justify-center"
                  >
                    <span>Create Campus Account</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------- */}
        {/* 3. SCROLL STORY: BOOK SMARTER. MANAGE BETTER. (Apple-inspired)*/}
        {/* ------------------------------------------------------------- */}
        <section
          id="about"
          ref={storyRef}
          className="py-24 lg:py-32 bg-white border-b border-slate-100 overflow-hidden"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
            {/* Large Confident Type Reveal */}
            <motion.div
              initial={{ opacity: 0, y: 32 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              className="text-center max-w-4xl mx-auto space-y-5"
            >
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#0077C8]">
                Core Brand Story · “Book It, Track It, Use It.”
              </p>
              <h2 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-[#0B1528] leading-[1.06]">
                BOOK SMARTER. <br />
                <span className="text-[#0077C8]">MANAGE BETTER.</span>
              </h2>
              <p className="text-sm sm:text-lg text-slate-600 leading-relaxed max-w-2xl mx-auto font-normal">
                Designed specifically around the four essential needs of modern university campus operations—from student reservation to physical plant governance.
              </p>

              {/* Scroll-linked storytelling progress rail */}
              <div className="max-w-xs mx-auto pt-2">
                <div className="h-1 w-full bg-slate-100 rounded-full overflow-hidden">
                  <motion.div
                    style={{ width: storyProgressWidth }}
                    className="h-full bg-gradient-to-r from-[#0077C8] via-[#FDB813] to-[#8CC63F] rounded-full"
                  />
                </div>
              </div>
            </motion.div>

            {/* 4 Scroll-Revealed Story Chapters */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
              {[
                {
                  num: '01',
                  title: 'Simplified Reservations',
                  desc: 'Submit requests conveniently across campus venues with real-time slot checking and instant digital endorsement uploads.',
                  accent: 'border-t-4 border-t-[#0077C8]',
                },
                {
                  num: '02',
                  title: 'Organized Records',
                  desc: 'Keep track of reservation statuses, endorsement paperwork, and verified history in one place with zero lost paper slips.',
                  accent: 'border-t-4 border-t-[#FDB813]',
                },
                {
                  num: '03',
                  title: 'Facility Information',
                  desc: 'Access facility details, capacities, equipment inventory, and interactive 12-hour schedules directly on your smartphone.',
                  accent: 'border-t-4 border-t-[#8CC63F]',
                },
                {
                  num: '04',
                  title: 'Efficient Governance',
                  desc: 'Support facility administrators with structured approvals, conflict locks, and comprehensive logs for transparent operations.',
                  accent: 'border-t-4 border-t-[#0B1528]',
                },
              ].map((pillar, idx) => (
                <motion.div
                  key={pillar.num}
                  initial={{ opacity: 0, y: 28 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{
                    duration: 0.85,
                    delay: idx * 0.12,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className={`bg-slate-50/70 rounded-3xl p-7 border border-slate-200/80 ${pillar.accent} flex flex-col justify-between space-y-5`}
                >
                  <div className="space-y-3">
                    <span className="text-xs font-black font-mono text-[#0077C8] tracking-widest">
                      {pillar.num}
                    </span>
                    <h3 className="text-xl font-black text-[#0B1528] tracking-tight">
                      {pillar.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-normal">
                      {pillar.desc}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Scroll-Linked Story Visual Frame: Meet SmartSpace */}
            <motion.div
              style={{ scale: storyVisualScale }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center bg-[#0B1528] rounded-[2rem] p-8 sm:p-12 text-white shadow-2xl border border-slate-800 will-change-transform"
            >
              <div className="lg:col-span-5 space-y-5">
                <div className="flex items-center gap-4 pb-1">
                  <SmartSpaceLogo variant="mark-only" size={76} theme="dark" prominent={true} />
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-widest text-[#8CC63F]">
                      Space For Every Possibility
                    </p>
                    <h3 className="text-3xl sm:text-4xl font-black tracking-tight text-white mt-0.5">
                      Meet SmartSpace.
                    </h3>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  A smarter way to discover, reserve, and manage shared university facilities. From student organizations booking varsity courts to university deans coordinating multi-campus symposiums.
                </p>
                <div className="pt-2 flex flex-wrap gap-3">
                  <a
                    href="/request-demo"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/request-demo');
                    }}
                    className="inline-flex items-center px-6 py-3 rounded-xl bg-[#0077C8] hover:bg-[#0060a3] text-white font-bold text-xs transition-all shadow-md cursor-pointer"
                  >
                    Request Demo
                  </a>
                  <a
                    href="/#facilities-catalog"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection('facilities-catalog');
                    }}
                    className="inline-flex items-center px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-700 transition-colors cursor-pointer"
                  >
                    Explore facilities
                  </a>
                </div>
              </div>

              <div className="lg:col-span-7 flex justify-center">
                <div className="relative rounded-2xl overflow-hidden border border-slate-700/80 shadow-2xl bg-slate-950 p-2 max-w-lg w-full">
                  <img
                    src="/assets/aistudio/4_eae3ba44.png"
                    alt="Meet SmartSpace — multi-university campus facility booking workspace overview"
                    width={768}
                    height={432}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-auto object-cover rounded-xl"
                  />
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ------------------------------------------------------------- */}
        {/* 4. PILOT STAGE STATUS & FEEDBACK CALLOUT (#proof)             */}
        {/* ------------------------------------------------------------- */}
        <section id="proof" className="py-16 lg:py-22 bg-[#FAF9F6] border-b border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-white rounded-[24px] border border-slate-200/90 p-7 sm:p-10 shadow-2xs grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0077C8]">
                  {BUSINESS_CONFIG.stage} · {BUSINESS_CONFIG.serviceArea}
                </p>
                <h2 className="text-2xl sm:text-4xl font-bold text-[#0B1528] tracking-[-0.03em] leading-tight">
                  Open for Cebu City Campus Pilots
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                  Built by students in Cebu City as an independent software prototype. Higher-education teams, physical plant officers, and student organizations can test the full workflow free for 60 days and share direct feedback.
                </p>
              </div>

              <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col xl:flex-row lg:items-end xl:items-center justify-end gap-3">
                <a
                  href="/request-demo"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/request-demo');
                  }}
                  className="px-6 py-3 rounded-xl bg-[#0077C8] hover:bg-[#0060a3] text-white text-xs font-semibold shadow-xs transition-all inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <span>Join Free Pilot</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>

                <FloatingPanelRoot align="right" direction="top">
                  <FloatingPanelTrigger
                    title="Quick Campus Note"
                    className="px-5 py-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-[#0B1528] text-xs font-semibold transition-colors inline-flex items-center justify-center gap-2 border border-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    <span>Share Feedback Note</span>
                  </FloatingPanelTrigger>
                  <FloatingPanelContent className="w-80 sm:w-96">
                    <FloatingPanelHeader>
                      Draft a Quick Campus Feedback Note
                    </FloatingPanelHeader>
                    <FloatingPanelForm
                      onSubmit={(note) => {
                        if (note.trim()) {
                          setQuickPilotNote(note.trim());
                        }
                      }}
                    >
                      <FloatingPanelBody>
                        <FloatingPanelLabel htmlFor="pilot-quick-note-input">
                          Campus Workflow Note or Question
                        </FloatingPanelLabel>
                        <FloatingPanelTextarea
                          id="pilot-quick-note-input"
                          required
                          placeholder="Share a quick question or venue scheduling challenge from your campus..."
                          className="min-h-[100px]"
                        />
                      </FloatingPanelBody>
                      <FloatingPanelFooter>
                        <FloatingPanelCloseButton label="Cancel" />
                        <FloatingPanelSubmitButton>
                          Prepare Note
                        </FloatingPanelSubmitButton>
                      </FloatingPanelFooter>
                    </FloatingPanelForm>
                  </FloatingPanelContent>
                </FloatingPanelRoot>
              </div>

              {quickPilotNote && (
                <div
                  role="status"
                  className="lg:col-span-12 p-4 rounded-xl bg-blue-50/80 border border-blue-200 text-xs text-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[#0B1528]">
                      Note prepared for SmartSpace pilot support:
                    </p>
                    <p className="text-slate-700 italic line-clamp-2">
                      “{quickPilotNote}”
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 shrink-0">
                    <a
                      href={`${BUSINESS_CONFIG.supportMailto}?subject=${encodeURIComponent(
                        'SmartSpace Pilot Feedback Note'
                      )}&body=${encodeURIComponent(quickPilotNote)}`}
                      className="font-bold text-[#0077C8] underline hover:text-[#005a99]"
                    >
                      {BUSINESS_CONFIG.supportEmailLabel}
                    </a>
                    <button
                      type="button"
                      onClick={() => setQuickPilotNote(null)}
                      className="text-slate-500 hover:text-slate-900 font-semibold cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------- */}
        {/* 5. THREE KEY FEATURES (#features)                             */}
        {/* ------------------------------------------------------------- */}
        <section id="features" className="py-20 lg:py-28 bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="text-center max-w-2xl mx-auto space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0077C8]">
                Core Platform Tools
              </p>
              <h2 className="text-3xl sm:text-5xl font-bold text-[#0B1528] tracking-[-0.03em] leading-tight">
                Three Core Tools.{' '}
                <span className="font-editorial italic font-normal text-[#0077C8]">
                  Zero Paper Slips.
                </span>
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Search open rooms, prevent overlapping schedules, and issue digital approval permits in one workspace.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {[
                {
                  icon: <Search className="w-5 h-5 text-[#0077C8]" />,
                  iconBg: 'bg-blue-50 border-blue-200/80',
                  kicker: '01 · Discovery & Live Matrix',
                  title: 'Live 12-Hour Availability',
                  desc: 'Filter campus venues by capacity, building wing, and equipment with real-time hourly slot grids.',
                  highlights: ['Campus venue directory', 'Hourly availability matrix', 'Equipment & capacity details'],
                },
                {
                  icon: <ShieldCheck className="w-5 h-5 text-[#EE2726]" />,
                  iconBg: 'bg-red-50 border-red-200/80',
                  kicker: '02 · Conflict Prevention',
                  title: 'Automated Overlap Checks',
                  desc: 'Every submitted time block is checked against active bookings and maintenance buffers automatically.',
                  highlights: ['Time-block overlap guard', 'Maintenance buffer windows', 'Advance notice enforcement'],
                },
                {
                  icon: <FileCheck2 className="w-5 h-5 text-[#3f7d0a]" />,
                  iconBg: 'bg-lime-50 border-lime-200/80',
                  kicker: '03 · Approvals & Entry Permits',
                  title: 'Digital Routing & Permits',
                  desc: 'Route endorsements to advisers and facility custodians, then issue a tracked digital permit reference on approval.',
                  highlights: ['Endorsement tracking', 'Digital permit references', 'Exportable usage logs'],
                },
              ].map((feat) => (
                <div
                  key={feat.title}
                  className="bg-white rounded-[24px] p-7 sm:p-8 border border-slate-200/90 hover:border-[#0077C8]/60 shadow-2xs hover:shadow-md transition-all duration-200 flex flex-col justify-between space-y-6"
                >
                  <div className="space-y-4">
                    <div className={`w-11 h-11 rounded-xl ${feat.iconBg} border flex items-center justify-center`}>
                      {feat.icon}
                    </div>
                    <div className="space-y-2">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0077C8] block">
                        {feat.kicker}
                      </span>
                      <h3 className="text-xl font-bold text-[#0B1528] tracking-tight leading-snug">
                        {feat.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {feat.desc}
                      </p>
                    </div>
                  </div>

                  <ul className="pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-700 font-medium">
                    {feat.highlights.map((item) => (
                      <li key={item} className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#0077C8] shrink-0" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------- */}
        {/* 6. HOW IT WORKS: ARCHITECTURAL CONNECTED TIMELINE (#how-it-works) */}
        {/* ------------------------------------------------------------- */}
        <TimelineBlock01
          id="how-it-works"
          eyebrow="Frictionless Process"
          title="How SmartSpace Works"
          subtitle="A continuous digital workflow that replaces paper reservation forms, prevents double bookings, and speeds up administrative approvals."
          items={[
            {
              step: '01',
              date: 'Explore',
              title: 'Discover a Facility',
              description:
                'Search multi-campus venues and filter by capacity, equipment, and room specs.',
              image: FACILITY_IMAGES.auditorium,
              imageAlt: 'University cultural auditorium venue available for reservation in SmartSpace',
            },
            {
              step: '02',
              date: 'Verify',
              title: 'Check Live Availability',
              description:
                'Verify 12-hour real-time availability slots with automated conflict detection.',
              image: FACILITY_IMAGES.lectureHall,
              imageAlt: 'Smart lecture amphitheater checked for open 12-hour reservation windows',
            },
            {
              step: '03',
              date: 'Submit',
              title: 'Submit Reservation',
              description:
                'Fill out event details, participant count, and attach adviser endorsement documents.',
              image: FACILITY_IMAGES.computingLab,
              imageAlt: 'Computing innovation laboratory reserved by student organizations',
            },
            {
              step: '04',
              date: 'Review',
              title: 'Administrator Review',
              description:
                'Assigned university plant handlers evaluate requests and enforce campus policies.',
              image: FACILITY_IMAGES.boardroom,
              imageAlt: 'University executive boardroom where campus plant handlers review requests',
            },
            {
              step: '05',
              date: 'Access',
              title: 'Receive Entry Permit',
              description:
                'Receive digital confirmation and a verified permit reference number for campus check-in.',
              image: FACILITY_IMAGES.multipurposeHall,
              imageAlt: 'Multipurpose university hall ready for event check-in with an approved permit reference',
            },
          ]}
        />



        {/* ------------------------------------------------------------- */}
        {/* 8. EQUAL SUPPORT FOR PUBLIC & PRIVATE CAMPUSES (#universities) */}
        {/* ------------------------------------------------------------- */}
        <section id="universities" className="py-20 lg:py-28 bg-[#FAF9F6] border-b border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            {/* Unified Header */}
            <div className="max-w-3xl mx-auto text-center space-y-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0077C8]">
                Equal Institutional Support
              </p>
              <h2 className="text-[clamp(2rem,3.6vw,3rem)] font-bold text-[#0B1528] tracking-[-0.03em] leading-[1.08]">
                One complete platform,{' '}
                <span className="font-editorial italic font-normal text-[#0077C8]">
                  built equally
                </span>{' '}
                for public &amp; private campuses.
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Whether your school is a public state university (SUC/LUC) or a private college, you receive the exact same tools, features, and security—no features are held back.
              </p>
            </div>

            {/* Single Unified Section (Shared Capabilities + Equal Onboarding Footer) */}
            <div className="bg-white rounded-[24px] border border-slate-200/90 p-6 sm:p-10 shadow-2xs space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-5 border-b border-slate-100">
                <h3 className="text-base font-bold text-[#0B1528] tracking-tight">
                  Every campus gets the exact same core tools
                </h3>
                <span className="text-xs font-medium text-slate-500">
                  Public SUCs &amp; LUCs · Private Universities &amp; Colleges
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
                {[
                  {
                    num: '01',
                    title: 'All Your Rooms & Buildings',
                    desc: 'List shared rooms across main and satellite campuses with capacity, equipment, and open hours.',
                  },
                  {
                    num: '02',
                    title: 'Your Own Approval Chain',
                    desc: 'Choose who signs off on requests—advisers, student affairs, lab staff, deans, or facility heads.',
                  },
                  {
                    num: '03',
                    title: 'No Double Bookings',
                    desc: 'Time slots are automatically checked against existing bookings before anyone approves.',
                  },
                  {
                    num: '04',
                    title: 'Digital Entry Permits',
                    desc: 'Every approved booking creates a tracked permit reference code that campus guards or staff can verify (QR gate passes planned).',
                  },
                  {
                    num: '05',
                    title: 'Booking History & Reports',
                    desc: 'Keep a clear record of every request and export room usage summaries whenever needed.',
                  },
                  {
                    num: '06',
                    title: 'Custom Room Rules',
                    desc: 'Set advance notice days, allowed event types, and safety guidelines for each facility.',
                  },
                ].map((cap) => (
                  <div key={cap.num} className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono font-bold text-[#0077C8]">
                        {cap.num}
                      </span>
                      <h4 className="text-sm font-bold text-[#0B1528]">
                        {cap.title}
                      </h4>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {cap.desc}
                    </p>
                  </div>
                ))}
              </div>

              {/* Single Unified Action Strip */}
              <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
                  <strong className="font-semibold text-[#0B1528]">Public and private schools use the same system:</strong>{' '}
                  sign in or register your campus once, add your rooms, and assign your own staff approvers.
                </p>

                <div className="flex flex-wrap items-center gap-4 shrink-0 text-xs">
                  <a
                    href="/university/register"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/university/register');
                    }}
                    className="px-5 py-2.5 rounded-xl bg-[#0077C8] hover:bg-[#0060a3] text-white font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <span>Onboard Your Institution</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </a>
                  <a
                    href="/university/login"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/university/login');
                    }}
                    className="font-semibold text-[#0B1528] hover:text-[#0077C8] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    University Sign In →
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------- */}
        {/* 9. SECURITY & LIVE INTERFACE PREVIEW (#trust-security)        */}
        {/* ------------------------------------------------------------- */}
        <section id="trust-security" className="py-24 lg:py-32 bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="text-center max-w-3xl mx-auto space-y-4">
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#0077C8]">
                Interactive Product Walkthrough
              </p>
              <h2 className="text-3xl sm:text-5xl font-black text-slate-950 tracking-tight">
                Try the Live Campus Workbench
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed font-normal">
                Click through the tabs below to inspect institutional role isolation, conflict locks, approval gates, and hourly space demand.
              </p>
            </div>

            {/* Interactive Split-Pane Campus Operating Workbench */}
            <CampusPrecisionShowcase
              activeTab={activeShowcaseTab}
              onTabChange={setActiveShowcaseTab}
              onRequestDemo={() => navigate('/request-demo')}
              shouldReduceMotion={Boolean(shouldReduceMotion)}
            />
          </div>
        </section>

        {/* ------------------------------------------------------------- */}
        {/* 10. PRICING MATRIX (#pricing)                                 */}
        {/* ------------------------------------------------------------- */}
        <section
          id="pricing"
          className="relative py-24 lg:py-32 bg-[#FAF9F6] border-b border-slate-200/80 overflow-x-clip"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[480px] bg-[radial-gradient(ellipse_75%_60%_at_50%_0%,rgba(0,119,200,0.06),transparent_72%)]"
          />
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <SaaSPricingMatrix showFaq={false} />
          </div>
        </section>

        {/* ------------------------------------------------------------- */}
        {/* 11. FREQUENTLY ASKED QUESTIONS (#faq)                         */}
        {/* ------------------------------------------------------------- */}
        <section id="faq" className="py-24 lg:py-32 bg-white border-b border-slate-200 overflow-hidden">
          <FaqSection
            data={faqSectionData}
            onContactClick={() => navigate('/request-demo')}
          />
        </section>

        {/* ------------------------------------------------------------- */}
        {/* 12. FINAL CALL-TO-ACTION SECTION                              */}
        {/* ------------------------------------------------------------- */}
        <section className="py-24 lg:py-32 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="bg-[#0B1528] rounded-[2rem] p-10 sm:p-16 text-white space-y-6 shadow-2xl border border-slate-800">
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#FDB813]">
              60-Day Cebu City Pilot Program
            </p>

            <h2 className="text-3xl sm:text-5xl font-black tracking-tight max-w-3xl mx-auto leading-tight">
              Bring Paperless Scheduling to Your Campus
            </h2>

            <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto font-normal">
              Schedule a guided institutional walkthrough with no fees or contracts required during the pilot window.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3.5 pt-4">
              <a
                href="/request-demo"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/request-demo');
                }}
                className="px-7 py-3.5 rounded-2xl bg-[#0077C8] hover:bg-[#0060a3] text-white font-extrabold text-xs sm:text-sm shadow-xl transition-all flex items-center gap-2 cursor-pointer active:scale-98"
              >
                <span>Start Free 60-Day Pilot</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>

        </main>

        {/* ------------------------------------------------------------- */}
        {/* 13. OFFICIAL SMART SPACE INTERACTIVE PUSHPIN TEAR FOOTER      */}
        {/* ------------------------------------------------------------- */}
        <PushpinTearFooter
          id="contact"
          brand={BUSINESS_CONFIG.brandName}
          name={BUSINESS_CONFIG.tagline}
          tagline={BUSINESS_CONFIG.tagline}
          logo={
            <div className="w-10 h-10 rounded-xl bg-white/95 flex items-center justify-center shadow-sm">
              <SmartSpaceMark size={28} decorative />
            </div>
          }
          logoHref="/"
          sheet="#0077C8"
          paper="#f8fafc"
          sheetInk="#ffffff"
          paperInk="#0B1528"
          seed={11}
          height={920}
          email={BUSINESS_CONFIG.supportEmail}
          emailLabel={BUSINESS_CONFIG.supportEmailLabel}
          socials={[
            {
              icon: 'facebook',
              label: BUSINESS_CONFIG.socialProfiles.facebookAriaLabel,
              href: BUSINESS_CONFIG.socialProfiles.facebook,
            },
          ]}
          newsletter={{
            label:
              'Cloud-based multi-university facility booking and resource management SaaS platform.',
            placeholder: 'your@university.edu',
            sentLabel: 'Opening pilot walkthrough form…',
          }}
          onSubscribe={() => navigate('/request-demo')}
          status={{
            label: `${BUSINESS_CONFIG.stage} · ${BUSINESS_CONFIG.defaultCity}, PH`,
            href: '/request-demo',
          }}
          mark="PILOT-STAGE PROTOTYPE"
          timeZone="Asia/Manila"
          timeLabel="PHT"
          columns={[
            {
              title: 'Portals',
              links: [
                { label: 'Access Gateway', href: '/access' },
                { label: 'End-User Portal', href: '/user/login' },
                { label: 'University Admin Portal', href: '/university/login' },
                { label: 'Super Admin Portal', href: '/superadmin/login' },
              ],
              cta: { label: 'sign in.', href: '/access' },
            },
            {
              title: 'Explore',
              links: [
                { label: 'Campus Facilities', href: '/#facilities-catalog' },
                { label: 'Platform Features', href: '/#features' },
                { label: 'How It Works', href: '/#how-it-works' },
                { label: 'Universities', href: '/#universities' },
                { label: 'Pricing Matrix', href: '/#pricing' },
                { label: 'Request Demo', href: '/request-demo' },
              ],
              cta: { label: 'demo.', href: '/request-demo' },
            },
          ]}
          sideLinks={[
            {
              icon: 'shield',
              label: 'Privacy Policy',
              href: BUSINESS_CONFIG.legalRoutes.privacy,
            },
            {
              icon: 'doc',
              label: 'Terms & Conditions',
              href: BUSINESS_CONFIG.legalRoutes.terms,
            },
          ]}
          legalLinks={[
            { label: 'Privacy Policy', href: BUSINESS_CONFIG.legalRoutes.privacy },
            { label: 'Terms & Conditions', href: BUSINESS_CONFIG.legalRoutes.terms },
            { label: 'Cookie & Storage Policy', href: BUSINESS_CONFIG.legalRoutes.cookies },
            { label: 'Refund & Cancellation', href: BUSINESS_CONFIG.legalRoutes.refunds },
            { label: 'Accessibility Statement', href: BUSINESS_CONFIG.legalRoutes.accessibility },
            { label: 'Cookie settings', onClick: openPreferences },
          ]}
          identityLines={[
            `${BUSINESS_CONFIG.supportEmailLabel}: ${BUSINESS_CONFIG.supportEmail}`,
            `Phone: ${BUSINESS_CONFIG.supportPhone}`,
            BUSINESS_CONFIG.registeredAddress,
            BUSINESS_CONFIG.businessRegistrationNo,
            BUSINESS_CONFIG.serviceArea,
          ]}
          chat={{ label: 'Request Demo', href: '/request-demo' }}
          copyright={`© ${new Date().getFullYear()} ${BUSINESS_CONFIG.legalEntityName}. All rights reserved.`}
          credit={`${BUSINESS_CONFIG.brandName.toUpperCase()} · “${BUSINESS_CONFIG.tagline.toUpperCase()}”`}
          handle={{
            label: BUSINESS_CONFIG.socialProfiles.facebookLabel,
            href: BUSINESS_CONFIG.socialProfiles.facebook,
          }}
          onNavigate={(href) => {
            if (href === '/') {
              window.scrollTo({ top: 0, behavior: 'smooth' });
              return;
            }
            if (href.startsWith('/#')) {
              scrollToSection(href.slice(2));
              return;
            }
            navigate(href);
          }}
        />

        {/* ------------------------------------------------------------- */}
        {/* 14. MODALS (Facility Detail, Executive Deck, Demo Request)    */}
        {/* ------------------------------------------------------------- */}
        <FacilityDetailModal
          facility={selectedFacilityForModal}
          actionLabel="Sign In to Reserve"
          onClose={() => setSelectedFacilityForModal(null)}
          onBookNow={() => {
            setSelectedFacilityForModal(null);
            navigate('/access');
          }}
        />

        <ExecutiveDeckModal
          isOpen={isExecutiveDeckOpen}
          onClose={() => setIsExecutiveDeckOpen(false)}
        />

        <DemoRequestModal />
      </div>
    </MotionConfig>
  );
};
