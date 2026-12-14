import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  ChevronRight,
  Code2,
  Coins,
  Cpu,
  Gamepad2,
  Music2,
  Palette,
  Sparkles,
  Star,
  Target,
  Trophy,
  Type,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { useSkillSwap } from '../context/SkillSwapContext.tsx';
import {
  SKILL_DOMAINS_3D,
  ThreeSkillShowcase,
  type SkillDomain3D,
} from '../components/ThreeSkillShowcase.tsx';
import { OfferCard } from '../components/OfferCard.tsx';
import type { Booking, Member, Offer } from '../types.ts';

interface MentorSummary extends Member {
  completedTeaching: number;
  averageRating: number;
  reviewCount: number;
}

type CategoryFilter = 'All' | SkillDomain3D | 'Languages';

const MARKETPLACE_CATEGORIES: Array<SkillDomain3D | 'Languages'> = [
  'Programming',
  'Design',
  'Music',
  'Academics',
  'Business',
  'Languages',
];

const CATEGORY_COPY: Record<CategoryFilter, string> = {
  All: 'Browse all active peer-taught skills across programming, design, music, languages, academics & business',
  Programming: 'React, Python APIs, SQLite & system architecture clinics',
  Design: 'UI tokens, typography pairing, contrast systems & motion craft',
  Music: 'Fingerstyle guitar, vocal mixing & rhythm pocket labs',
  Academics: 'Linear algebra intuition, probability & exam rescue drills',
  Business: 'Pitch deck teardowns, unit economics & case interviews',
  Languages: 'Live conversational coffee sprints & practical fluency drills',
};

const GAME_PICKS = [
  {
    id: 'code-arena',
    title: 'Code Arena',
    domain: 'Programming',
    desc: 'Trace code execution & order atomic transactions.',
    icon: Code2,
  },
  {
    id: 'word-quest',
    title: 'Word Quest',
    domain: 'Language & Clarity',
    desc: 'Assemble crisp engineering & design statements from word tiles.',
    icon: Type,
  },
  {
    id: 'design-studio',
    title: 'Design Studio',
    domain: 'UI & Hierarchy',
    desc: 'Calibrate surface contrast and heading scale.',
    icon: Palette,
  },
  {
    id: 'rhythm-room',
    title: 'Rhythm Room',
    domain: 'Music & Ear',
    desc: 'Synthesized Web Audio pitch sequences and pad recall.',
    icon: Music2,
  },
  {
    id: 'mind-lab',
    title: 'Mind Lab',
    domain: 'Logic & Math',
    desc: 'Solve numeric sequences and combinatorial puzzles.',
    icon: Cpu,
  },
];

export function LandingPage() {
  const { mode, member, namespace, selectDemoMember, setAuthModalOpen } = useSkillSwap();
  const [offers, setOffers] = useState<Offer[]>([]);
  const [mentors, setMentors] = useState<MentorSummary[]>([]);
  const [myBookings, setMyBookings] = useState<Booking[]>([]);
  const [activeDomain, setActiveDomain] = useState<SkillDomain3D>('Programming');
  const [selectedFilter, setSelectedFilter] = useState<CategoryFilter>('All');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const categorySectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');

    const offersReq = apiRequest<{ offers: Offer[] }>('/api/offers');
    const membersReq = apiRequest<{ members: MentorSummary[] }>('/api/members').catch(() => ({
      members: [] as MentorSummary[],
    }));
    const sessionsReq = member
      ? apiRequest<{ bookings: Booking[] }>('/api/sessions').catch(() => ({
          bookings: [] as Booking[],
        }))
      : Promise.resolve({ bookings: [] as Booking[] });

    Promise.all([offersReq, membersReq, sessionsReq])
      .then(([oRes, mRes, sRes]) => {
        if (!active) return;
        setOffers(oRes.offers || []);
        setMentors(mRes.members || []);
        setMyBookings(sRes.bookings || []);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load skills right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [namespace, member?.id]);

  const handleSelectDomain = (domain: SkillDomain3D, scrollIntoCollection = false) => {
    setActiveDomain(domain);
    setSelectedFilter(domain);
    if (scrollIntoCollection && categorySectionRef.current) {
      categorySectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const displayedCategoryOffers = useMemo(() => {
    if (selectedFilter === 'All') return offers;
    return offers.filter((o) => o.category === selectedFilter);
  }, [offers, selectedFilter]);

  const activeCategoryMentors = useMemo(() => {
    const mentorIds = new Set(displayedCategoryOffers.map((o) => o.mentorId));
    return mentors.filter((m) => mentorIds.has(m.id));
  }, [mentors, displayedCategoryOffers]);

  const trendingOffers = useMemo(
    () =>
      [...offers]
        .sort((a, b) => b.averageRating - a.averageRating || b.reviewCount - a.reviewCount)
        .slice(0, 8),
    [offers],
  );

  const recommendedOffers = useMemo(() => {
    if (member?.learningInterests?.length) {
      const matched = offers.filter((o) =>
        member.learningInterests.some(
          (i) =>
            o.category.toLowerCase().includes(i.toLowerCase()) ||
            o.title.toLowerCase().includes(i.toLowerCase()),
        ),
      );
      if (matched.length > 0) return matched;
    }
    return offers.slice(2, 9);
  }, [offers, member]);

  const recentlyAddedOffers = useMemo(
    () =>
      [...offers]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 8),
    [offers],
  );

  const upcomingBookings = useMemo(
    () => myBookings.filter((b) => b.status === 'Booked').slice(0, 4),
    [myBookings],
  );

  const totalOpenSlots = displayedCategoryOffers.reduce((sum, o) => sum + o.openSlotCount, 0);
  const xpIntoLevel = member ? member.xp % 200 : 0;
  const xpPct = Math.min(100, Math.round((xpIntoLevel / 200) * 100));

  return (
    <div className="pb-24 bg-[#090909]">
      {/* HERO: Black × Deep Red × Silver + Preserved 3D Showcase */}
      <section className="border-b-2 border-[#39393E] bg-[#141414]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 lg:pt-12 pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Copy + Player XP Card */}
            <div className="lg:col-span-5 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#252529] border-2 border-[#39393E] shadow-[2px_2px_0px_#000000] text-xs font-extrabold tracking-wide text-[#C5C5C9]">
                <Sparkles className="w-3.5 h-3.5 text-[#B52D38]" />
                <span>Peer Skill Exchange · Time-Credit Community</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl xl:text-[52px] font-extrabold tracking-tight text-[#F1F1F1] leading-[1.06]">
                Teach what you know. Learn what you don&apos;t.
              </h1>

              <p className="text-[15px] sm:text-base text-[#B8B8BD] max-w-lg leading-relaxed font-medium">
                Book 30 and 60-minute peer mentoring sessions using honest time credits, level up
                your Skill Passport, and sharpen your craft in the Game Zone.
              </p>

              {/* Player XP Status Card */}
              {member ? (
                <div className="nb-card rounded-2xl bg-[#1C1C1F] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-9 h-9 rounded-xl border-2 border-[#39393E] flex items-center justify-center font-extrabold text-[#090909] shadow-[2px_2px_0px_#000000]"
                        style={{ backgroundColor: member.avatarColor }}
                      >
                        {member.avatarInitials}
                      </span>
                      <div>
                        <div className="font-bold text-[#F1F1F1] flex items-center gap-1.5">
                          <span>{member.displayName}</span>
                          <span className="px-1.5 py-0.5 rounded-md bg-[#252529] border border-[#39393E] text-[#C5C5C9] font-mono-tabular text-[11px] font-extrabold">
                            Lv {member.level}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#85858B] font-mono-tabular font-semibold mt-0.5">
                          {member.xp} XP · {member.reliabilityScore}% Reliability
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#9E202B] border-2 border-[#39393E] font-mono-tabular text-[#F1F1F1] font-extrabold text-xs">
                      <Coins className="w-3.5 h-3.5" />
                      {member.balance ?? 0} cr
                    </span>
                  </div>

                  <div className="h-2.5 rounded-full bg-[#141414] border-2 border-[#39393E] overflow-hidden">
                    <div
                      className="h-full bg-[#9E202B] transition-all"
                      style={{ width: `${xpPct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#B8B8BD]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#F1F1F1]">
                      <Target className="w-3.5 h-3.5 text-[#B52D38]" />
                      Quest: Complete 1 session or arena run for XP
                    </span>
                    <Link
                      to="/quests"
                      className="text-[#B52D38] hover:text-[#F1F1F1] hover:underline font-extrabold"
                    >
                      View Quests &rarr;
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="nb-card rounded-2xl bg-[#1C1C1F] p-4 flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-extrabold text-[#B52D38] flex items-center gap-1.5">
                      <Trophy className="w-4 h-4" />
                      Level 1 Skill Passport Ready
                    </div>
                    <div className="text-xs text-[#B8B8BD]">
                      Enter Demo or Sign Up to unlock{' '}
                      <strong className="text-[#F1F1F1]">10 Free Credits</strong> &amp; XP tracking.
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/explore"
                  className="nb-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] font-extrabold text-sm whitespace-nowrap"
                >
                  Explore All Skills
                  <ArrowRight className="w-4 h-4" />
                </Link>

                {mode === 'guest' ? (
                  <button
                    type="button"
                    onClick={() => selectDemoMember('demo-aarav')}
                    className="nb-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#252529] hover:bg-[#39393E]/70 border-[#C5C5C9]/45 text-[#F1F1F1] font-extrabold text-sm whitespace-nowrap cursor-pointer"
                  >
                    Enter Demo
                  </button>
                ) : (
                  <Link
                    to="/games"
                    className="nb-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#252529] hover:bg-[#39393E]/70 border-[#C5C5C9]/45 text-[#F1F1F1] font-extrabold text-sm whitespace-nowrap"
                  >
                    <Gamepad2 className="w-4 h-4 text-[#B52D38]" />
                    Game Zone
                  </Link>
                )}

                {mode !== 'live' && (
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="nb-btn px-4 py-2.5 rounded-xl bg-[#1C1C1F] hover:bg-[#252529] border-[#C5C5C9]/45 text-sm font-bold text-[#C5C5C9] hover:text-[#F1F1F1] whitespace-nowrap cursor-pointer"
                  >
                    Sign Up (+10 Credits)
                  </button>
                )}
              </div>

              {/* Clean 3D Track Selector */}
              <div className="pt-1 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#85858B]">
                  Switch 3D showcase &amp; preview skill category:
                </div>
                <div className="flex flex-wrap gap-2">
                  {SKILL_DOMAINS_3D.map((dom) => {
                    const isSelected = activeDomain === dom;
                    return (
                      <button
                        key={dom}
                        type="button"
                        onClick={() => handleSelectDomain(dom, false)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#9E202B] border-[#C5C5C9]/45 text-[#F1F1F1] shadow-[2px_2px_0px_#000000]'
                            : 'bg-[#1C1C1F] border-[#39393E] text-[#B8B8BD] hover:bg-[#252529] hover:text-[#F1F1F1]'
                        }`}
                      >
                        {dom}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right 3D Showcase Column (Preserved Original 5 Blender-style 3D Models) */}
            <div className="lg:col-span-7">
              <ThreeSkillShowcase
                activeDomain={activeDomain}
                onSelectDomain={(dom) => handleSelectDomain(dom, true)}
              />
            </div>
          </div>

          {/* Dedicated Creator Attribution Bar */}
          <div className="mt-10 nb-card-lg rounded-2xl bg-[#1C1C1F] text-[#F1F1F1] px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#B52D38] font-extrabold">
                  Product Creator
                </div>
                <div className="font-display text-lg font-extrabold text-[#F1F1F1]">Aditi Singh</div>
              </div>
              <div className="hidden sm:block h-8 w-0.5 bg-[#39393E]" aria-hidden="true" />
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#85858B] font-bold">
                  Roll Number
                </div>
                <div className="font-mono-tabular text-base font-extrabold text-[#C5C5C9]">
                  2601070057
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs text-[#B8B8BD] font-semibold">
              <div>
                <span className="font-mono-tabular text-[#F1F1F1] font-extrabold">{offers.length}</span>{' '}
                Live Skill Offers
              </div>
              <div>
                <span className="font-mono-tabular text-[#F1F1F1] font-extrabold">{mentors.length}</span>{' '}
                Active Mentors
              </div>
              <Link
                to="/wallet"
                className="nb-btn px-3.5 py-1.5 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] font-extrabold inline-flex items-center gap-1"
              >
                Atomic Credit Wallet
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ALL SKILLS + CONNECTED CATEGORY EXPLORER */}
      <section
        ref={categorySectionRef}
        className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-12 space-y-6"
      >
        <div className="nb-card-lg rounded-3xl bg-[#141414] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#B52D38]">
                Complete Skill Catalog · Synced with 3D Showcase
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F1F1F1]">
                {selectedFilter === 'All'
                  ? `All Live Skills (${offers.length})`
                  : `${selectedFilter} Collection`}
              </h2>
              <p className="text-sm text-[#B8B8BD] font-medium">{CATEGORY_COPY[selectedFilter]}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedFilter('All')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer ${
                  selectedFilter === 'All'
                    ? 'bg-[#9E202B] border-[#C5C5C9]/45 text-[#F1F1F1] shadow-[2px_2px_0px_#000000]'
                    : 'bg-[#1C1C1F] border-[#39393E] text-[#B8B8BD] hover:bg-[#252529] hover:text-[#F1F1F1]'
                }`}
              >
                All Skills ({offers.length})
              </button>
              {MARKETPLACE_CATEGORIES.map((dom) => {
                const count = offers.filter((o) => o.category === dom).length;
                return (
                  <button
                    key={dom}
                    type="button"
                    onClick={() => {
                      setSelectedFilter(dom);
                      if (dom !== 'Languages') {
                        setActiveDomain(dom);
                      }
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer ${
                      selectedFilter === dom
                        ? 'bg-[#9E202B] border-[#C5C5C9]/45 text-[#F1F1F1] shadow-[2px_2px_0px_#000000]'
                        : 'bg-[#1C1C1F] border-[#39393E] text-[#B8B8BD] hover:bg-[#252529] hover:text-[#F1F1F1]'
                    }`}
                  >
                    {dom} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 py-3 border-y-2 border-[#39393E] text-xs">
            <div className="flex flex-wrap items-center gap-5 text-[#B8B8BD] font-medium">
              <span>
                <strong className="font-mono-tabular text-[#F1F1F1] font-extrabold">
                  {displayedCategoryOffers.length}
                </strong>{' '}
                {selectedFilter === 'All' ? 'total skills' : `${selectedFilter.toLowerCase()} offers`}
              </span>
              <span>
                <strong className="font-mono-tabular text-[#C5C5C9] font-extrabold">{totalOpenSlots}</strong>{' '}
                open booking slots
              </span>
              {activeCategoryMentors.length > 0 && (
                <span className="flex items-center gap-2 flex-wrap">
                  <span className="text-[#85858B]">Mentors:</span>
                  {activeCategoryMentors.slice(0, 5).map((m) => (
                    <Link
                      key={m.id}
                      to={`/members/${m.id}`}
                      className="inline-flex items-center gap-1.5 text-[#F1F1F1] hover:text-[#B52D38] font-bold"
                    >
                      <span
                        className="w-5 h-5 rounded-md border border-[#39393E] text-[9px] font-extrabold text-[#090909] inline-flex items-center justify-center"
                        style={{ backgroundColor: m.avatarColor }}
                      >
                        {m.avatarInitials}
                      </span>
                      {m.displayName.split(' ')[0]}
                    </Link>
                  ))}
                </span>
              )}
            </div>

            <Link
              to={
                selectedFilter === 'All'
                  ? '/explore'
                  : `/explore?category=${encodeURIComponent(selectedFilter)}`
              }
              className="inline-flex items-center gap-1 font-extrabold text-[#C5C5C9] hover:text-[#F1F1F1] hover:underline"
            >
              Open Full Marketplace View
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-64 rounded-2xl bg-[#1C1C1F] border-2 border-[#39393E] animate-pulse" />
              ))}
            </div>
          ) : loadError ? (
            <div className="nb-card rounded-2xl bg-[#252529] border-[#9E202B] p-6 text-sm font-bold text-[#FCA5A5]">
              {loadError}
            </div>
          ) : displayedCategoryOffers.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#85858B] font-medium">
              No active offers in {selectedFilter} right now. Create one from Mentor Desk!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {displayedCategoryOffers.map((offer) => (
                <OfferCard key={offer.id} offer={offer} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* HORIZONTAL DISCOVERY RAILS */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-14 space-y-14">
        {/* Rail 1: Continue Learning */}
        <section>
          <div className="flex items-end justify-between mb-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#F1F1F1]">
                Continue Learning
              </h2>
              <p className="text-xs text-[#85858B] font-medium mt-0.5">
                {upcomingBookings.length > 0
                  ? 'Jump back into your confirmed upcoming peer sessions'
                  : 'Quick-start 1–3 credit sessions ideal for your first skill swap'}
              </p>
            </div>
            <Link
              to={upcomingBookings.length > 0 ? '/sessions' : '/explore'}
              className="text-xs font-extrabold text-[#B52D38] hover:text-[#F1F1F1] hover:underline whitespace-nowrap"
            >
              {upcomingBookings.length > 0 ? 'Open My Sessions' : 'Explore starter offers'}
            </Link>
          </div>

          {upcomingBookings.length > 0 ? (
            <div className="flex gap-4 overflow-x-auto pb-3 rail-scroll">
              {upcomingBookings.map((b) => (
                <Link
                  key={b.id}
                  to={`/offers/${b.offerId}`}
                  className="nb-card w-[315px] shrink-0 rounded-2xl bg-[#1C1C1F] hover:border-[#C5C5C9]/50 hover:-translate-y-0.5 p-5 flex flex-col justify-between gap-4 transition-all"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="px-2 py-0.5 rounded-lg bg-[#252529] border border-[#39393E] font-mono-tabular text-[#C5C5C9] font-extrabold">
                      {b.publicBookingId}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-[#141414] border border-[#39393E] text-[#B8B8BD] font-bold">
                      Confirmed
                    </span>
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display text-base font-extrabold text-[#F1F1F1] line-clamp-2">
                      {b.offerTitle}
                    </h3>
                    <div className="text-xs text-[#85858B] font-medium">with {b.mentorName}</div>
                  </div>
                  <div className="pt-3 border-t-2 border-[#39393E] flex items-center justify-between text-xs text-[#B8B8BD]">
                    <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold">
                      <CalendarClock className="w-3.5 h-3.5 text-[#B52D38]" />
                      {new Date(b.startsAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[#9E202B] border border-[#39393E] font-mono-tabular text-[#F1F1F1] font-extrabold">
                      {b.creditCostSnapshot} cr
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="flex gap-4 overflow-x-auto pb-3 rail-scroll">
              {offers
                .filter((o) => o.creditCost <= 3)
                .slice(0, 6)
                .map((offer) => (
                  <OfferCard key={offer.id} offer={offer} compact />
                ))}
            </div>
          )}
        </section>

        {/* Rail 2: Trending Skills */}
        <section>
          <div className="flex items-end justify-between mb-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#F1F1F1]">
                Trending Skills
              </h2>
              <p className="text-xs text-[#85858B] font-medium mt-0.5">
                Highest-rated live peer workshops filling up this week
              </p>
            </div>
            <Link
              to="/explore"
              className="text-xs font-extrabold text-[#B52D38] hover:text-[#F1F1F1] hover:underline whitespace-nowrap"
            >
              View all offers
            </Link>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-3 rail-scroll">
            {trendingOffers.map((offer) => (
              <OfferCard key={offer.id} offer={offer} compact variant="wide" />
            ))}
          </div>
        </section>

        {/* Rail 3: Popular Mentors */}
        <section>
          <div className="flex items-end justify-between mb-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#F1F1F1]">
                Popular Mentors
              </h2>
              <p className="text-xs text-[#85858B] font-medium mt-0.5">
                Verified peers teaching across code, design, music, languages, academics &amp; strategy
              </p>
            </div>
            <Link
              to="/matchmaker"
              className="text-xs font-extrabold text-[#B52D38] hover:text-[#F1F1F1] hover:underline whitespace-nowrap"
            >
              Skill Matchmaker
            </Link>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-3 rail-scroll">
            {mentors.map((m) => (
              <Link
                key={m.id}
                to={`/members/${m.id}`}
                className="nb-card w-[270px] shrink-0 rounded-2xl bg-[#1C1C1F] hover:border-[#C5C5C9]/50 hover:-translate-y-0.5 p-5 flex flex-col justify-between gap-4 transition-all"
              >
                <div className="flex items-center gap-3.5">
                  <div
                    className="w-12 h-12 rounded-xl border-2 border-[#39393E] shadow-[2px_2px_0px_#000000] flex items-center justify-center text-base font-extrabold text-[#090909] shrink-0"
                    style={{ backgroundColor: m.avatarColor }}
                  >
                    {m.avatarInitials}
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-base font-extrabold text-[#F1F1F1] truncate">
                      {m.displayName}
                    </div>
                    <div className="text-xs text-[#85858B] font-mono-tabular font-semibold">
                      Lv {m.level} · {m.xp} XP
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[#B8B8BD] line-clamp-2 leading-relaxed">{m.bio}</p>

                <div className="pt-3 border-t-2 border-[#39393E] flex items-center justify-between text-xs">
                  <span className="text-[#C5C5C9] font-bold truncate max-w-[160px]">
                    {m.teachingSkills[0]?.name || 'Peer Mentor'}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#252529] border border-[#39393E] font-mono-tabular text-[#F1F1F1] font-extrabold shrink-0">
                    <Star className="w-3 h-3 fill-[#B52D38] text-[#B52D38]" />
                    {m.averageRating > 0 ? m.averageRating.toFixed(1) : 'New'}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Rail 4: Recommended For You */}
        <section>
          <div className="flex items-end justify-between mb-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#F1F1F1]">
                {member
                  ? `Recommended for ${member.displayName.split(' ')[0]}`
                  : 'Recommended For You'}
              </h2>
              <p className="text-xs text-[#85858B] font-medium mt-0.5">
                {member?.learningInterests?.length
                  ? `Matched to your interests: ${member.learningInterests.join(', ')}`
                  : 'Curated picks matched to popular learning tracks'}
              </p>
            </div>
            <Link
              to="/explore"
              className="text-xs font-extrabold text-[#B52D38] hover:text-[#F1F1F1] hover:underline whitespace-nowrap"
            >
              See all
            </Link>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-3 rail-scroll">
            {recommendedOffers.map((offer) => (
              <OfferCard key={offer.id} offer={offer} compact />
            ))}
          </div>
        </section>

        {/* Rail 5: Recently Added */}
        <section>
          <div className="flex items-end justify-between mb-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#F1F1F1]">
                Recently Added
              </h2>
              <p className="text-xs text-[#85858B] font-medium mt-0.5">
                Freshly published peer workshops and practice clinics
              </p>
            </div>
            <Link
              to="/mentor-desk"
              className="text-xs font-extrabold text-[#B52D38] hover:text-[#F1F1F1] hover:underline whitespace-nowrap"
            >
              Teach a skill
            </Link>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-3 rail-scroll">
            {recentlyAddedOffers.map((offer) => (
              <OfferCard key={offer.id} offer={offer} compact />
            ))}
          </div>
        </section>

        {/* Rail 6: Black & Deep Red Game Zone Hub Spotlight */}
        <section className="nb-card-lg rounded-3xl bg-[#141414] p-6 sm:p-8 text-[#F1F1F1]">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#B52D38] flex items-center gap-1.5 mb-1">
                <Gamepad2 className="w-4 h-4" />
                <span>Game Zone Hub</span>
              </div>
              <h2 className="font-display text-2xl font-extrabold text-[#F1F1F1]">
                Play &amp; Earn Skill XP
              </h2>
              <p className="text-xs text-[#B8B8BD] mt-0.5 font-medium">
                5 interactive skill arenas · Solo &amp; Multiplayer rooms · Zero credits spent
              </p>
            </div>
            <Link
              to="/games"
              className="nb-btn px-4 py-2 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-xs font-extrabold whitespace-nowrap inline-flex items-center gap-1.5"
            >
              Enter Game Zone
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2 rail-scroll">
            {GAME_PICKS.map((game) => {
              const Icon = game.icon;
              return (
                <Link
                  key={game.id}
                  to={`/games?game=${game.id}`}
                  className="group nb-card w-[265px] shrink-0 rounded-2xl bg-[#1C1C1F] hover:bg-[#252529] hover:border-[#C5C5C9]/50 p-5 flex flex-col justify-between gap-4 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded-lg bg-[#252529] border border-[#39393E] text-[10px] font-extrabold uppercase tracking-wider text-[#C5C5C9]">
                      {game.domain}
                    </span>
                    <Icon className="w-4 h-4 text-[#B52D38]" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-display text-lg font-extrabold text-[#F1F1F1] group-hover:text-[#C5C5C9] transition-colors">
                      {game.title}
                    </h3>
                    <p className="text-xs text-[#B8B8BD] leading-relaxed line-clamp-2">
                      {game.desc}
                    </p>
                  </div>
                  <div className="text-xs font-extrabold text-[#B52D38] group-hover:text-[#F1F1F1] inline-flex items-center gap-1 transition-colors">
                    Launch Arena
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
