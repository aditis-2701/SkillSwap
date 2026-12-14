import { useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { useSkillSwap } from '../context/SkillSwapContext.tsx';

export function Navbar() {
  const {
    mode,
    member,
    demoMembers,
    unreadNotifications,
    selectDemoMember,
    resetDemo,
    logout,
    setAuthModalOpen,
  } = useSkillSwap();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [demoPanelOpen, setDemoPanelOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDemoPanelOpen(false);
        setMobileOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setDemoPanelOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const navItems = [
    { to: '/', label: 'Home', end: true },
    { to: '/explore', label: 'Explore' },
    { to: '/sessions', label: 'My Sessions' },
    { to: '/wallet', label: 'Wallet' },
    { to: '/mentor-desk', label: 'Mentor Desk' },
    { to: '/games', label: 'Game Zone', highlight: true },
    { to: '/projects', label: 'Projects' },
    { to: '/messages', label: 'Messages' },
    { to: member ? `/members/${member.id}` : '/profile', label: 'Profile' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#141414]/95 backdrop-blur-md border-b-2 border-[#39393E]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link
          to="/"
          className="font-display text-xl font-extrabold tracking-tight text-[#F1F1F1] whitespace-nowrap shrink-0 flex items-center gap-2"
        >
          <span className="w-7 h-7 rounded-lg bg-[#9E202B] border-2 border-[#39393E] shadow-[2px_2px_0px_#000000] flex items-center justify-center text-[#F1F1F1] text-xs font-extrabold">
            S
          </span>
          <span>SkillSwap</span>
        </Link>

        {/* Primary Accessible Navigation */}
        <nav aria-label="Primary Navigation" className="hidden xl:flex items-center gap-3.5 text-[13px] font-semibold">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                item.highlight
                  ? `whitespace-nowrap shrink-0 px-3 py-1.5 rounded-xl border-2 transition-all ${
                      isActive
                        ? 'bg-[#9E202B] border-[#C5C5C9]/45 text-[#F1F1F1] shadow-[2px_2px_0px_#000000]'
                        : 'bg-[#252529] border-[#39393E] text-[#C5C5C9] shadow-[2px_2px_0px_#000000] hover:bg-[#B52D38] hover:text-[#F1F1F1]'
                    }`
                  : `whitespace-nowrap shrink-0 px-2.5 py-1.5 rounded-lg transition-colors ${
                      isActive
                        ? 'bg-[#9E202B] text-[#F1F1F1] border-2 border-[#39393E]'
                        : 'text-[#B8B8BD] hover:text-[#F1F1F1] hover:bg-[#252529]'
                    }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Right Utility Zone: Compact Balance + Expandable Demo / Account Panel */}
        <div className="flex items-center gap-2.5 shrink-0" ref={panelRef}>
          {member && (
            <Link
              to="/notifications"
              aria-label="Notifications"
              className="relative p-2 rounded-xl bg-[#1C1C1F] border-2 border-[#39393E] shadow-[2px_2px_0px_#000000] text-[#C5C5C9] hover:text-[#F1F1F1] hover:bg-[#252529] transition-colors shrink-0"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#9E202B] border-2 border-[#39393E] text-[#F1F1F1] font-mono-tabular text-[10px] font-extrabold flex items-center justify-center">
                  {unreadNotifications}
                </span>
              )}
            </Link>
          )}

          {/* Expandable Demo / Account Control Panel Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setDemoPanelOpen((v) => !v)}
              aria-expanded={demoPanelOpen}
              className="nb-btn flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#1C1C1F] hover:bg-[#252529] text-xs sm:text-[13px] font-bold text-[#F1F1F1] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {member ? (
                <>
                  <span
                    className="w-5 h-5 rounded-md border border-[#39393E] flex items-center justify-center text-[10px] font-extrabold text-[#090909] shrink-0"
                    style={{ backgroundColor: member.avatarColor }}
                  >
                    {member.avatarInitials}
                  </span>
                  <span className="max-w-[92px] truncate hidden sm:inline">
                    {member.displayName.split(' ')[0]}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md bg-[#9E202B] border border-[#39393E] font-mono-tabular text-[#F1F1F1] font-extrabold text-[11px]">
                    {member.balance ?? 0} cr
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#C5C5C9]" />
                </>
              ) : (
                <>
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#B52D38]" />
                  <span>Demo Controls</span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#C5C5C9]" />
                </>
              )}
            </button>

            {demoPanelOpen && (
              <div className="nb-card-lg absolute right-0 mt-2.5 w-80 rounded-2xl bg-[#1C1C1F] p-4 z-50 space-y-4">
                {member ? (
                  <div className="flex items-center justify-between gap-3 pb-3 border-b-2 border-[#39393E]">
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-[#F1F1F1] truncate">
                        {member.displayName}
                      </div>
                      <div className="text-xs text-[#B8B8BD] font-medium">
                        {mode === 'demo' ? 'Demo Member' : 'Live Account'} · Lv {member.level} ·{' '}
                        <span className="font-mono-tabular text-[#C5C5C9] font-bold">
                          {member.balance ?? 0} credits
                        </span>
                      </div>
                    </div>
                    <Link
                      to={`/members/${member.id}`}
                      onClick={() => setDemoPanelOpen(false)}
                      className="text-xs text-[#B52D38] hover:text-[#F1F1F1] hover:underline font-bold whitespace-nowrap"
                    >
                      Passport
                    </Link>
                  </div>
                ) : (
                  <div className="pb-3 border-b-2 border-[#39393E] space-y-2">
                    <div className="text-sm font-extrabold text-[#F1F1F1]">Explore SkillSwap</div>
                    <p className="text-xs text-[#B8B8BD]">
                      Enter fictional Demo Mode to test bookings, refunds, mentor payouts, and Game Zone XP immediately.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        selectDemoMember('demo-aarav');
                        setDemoPanelOpen(false);
                      }}
                      className="nb-btn w-full py-2 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-xs font-extrabold cursor-pointer"
                    >
                      Enter Demo as Aarav (10 Credits)
                    </button>
                  </div>
                )}

                {mode !== 'live' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-[#F1F1F1]">Demo Member Switcher</span>
                      <button
                        type="button"
                        onClick={() => {
                          resetDemo();
                          setDemoPanelOpen(false);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B52D38] hover:text-[#F1F1F1] hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset Demo
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {demoMembers.map((dm) => {
                        const isActive = member?.id === dm.id;
                        return (
                          <button
                            key={dm.id}
                            type="button"
                            onClick={() => {
                              selectDemoMember(dm.id);
                              setDemoPanelOpen(false);
                            }}
                            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs border-2 transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#9E202B] border-[#C5C5C9]/45 text-[#F1F1F1] font-bold'
                                : 'bg-[#252529] hover:bg-[#39393E]/60 text-[#F1F1F1] border-[#39393E] font-medium'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-5 h-5 rounded border border-[#39393E] flex items-center justify-center text-[10px] font-bold text-[#090909] shrink-0"
                                style={{ backgroundColor: dm.avatarColor }}
                              >
                                {dm.avatarInitials}
                              </span>
                              <span className="truncate">
                                {dm.displayName}
                                {dm.role === 'admin' ? ' (Admin)' : ''}
                              </span>
                            </span>
                            <span className={`font-mono-tabular font-extrabold shrink-0 ${isActive ? 'text-[#F1F1F1]' : 'text-[#C5C5C9]'}`}>
                              {dm.balance ?? 0} cr
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t-2 border-[#39393E] space-y-1.5 text-xs">
                  <div className="grid grid-cols-2 gap-2 pb-1">
                    <Link
                      to="/matchmaker"
                      onClick={() => setDemoPanelOpen(false)}
                      className="px-2.5 py-2 rounded-xl bg-[#252529] hover:bg-[#39393E]/60 border border-[#39393E] text-[#F1F1F1] font-semibold flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#B52D38]" />
                      Matchmaker
                    </Link>
                    <Link
                      to="/quests"
                      onClick={() => setDemoPanelOpen(false)}
                      className="px-2.5 py-2 rounded-xl bg-[#252529] hover:bg-[#39393E]/60 border border-[#39393E] text-[#F1F1F1] font-semibold flex items-center gap-1.5"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-[#B52D38]" />
                      Quests
                    </Link>
                  </div>

                  {member?.role === 'admin' && (
                    <Link
                      to="/admin"
                      onClick={() => setDemoPanelOpen(false)}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-[#9E202B]/25 border border-[#9E202B] text-[#F1F1F1] font-bold"
                    >
                      <Shield className="w-3.5 h-3.5 text-[#B52D38]" />
                      Moderation &amp; Disputes
                    </Link>
                  )}

                  {mode !== 'live' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setDemoPanelOpen(false);
                          setAuthModalOpen(true);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-xl font-semibold text-[#C5C5C9] hover:text-[#F1F1F1] hover:bg-[#252529] cursor-pointer"
                      >
                        Sign In / Register Live Account (+10 Credits)
                      </button>
                      {member && (
                        <button
                          type="button"
                          onClick={() => {
                            selectDemoMember(null);
                            setDemoPanelOpen(false);
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-xl font-medium text-[#85858B] hover:text-[#F1F1F1] hover:bg-[#252529] cursor-pointer"
                        >
                          Exit Demo Mode
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        logout();
                        setDemoPanelOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl font-bold text-[#FCA5A5] hover:bg-[#9E202B]/30 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Mobile / Tablet Navigation Drawer Trigger */}
          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileOpen((v) => !v)}
            className="xl:hidden nb-btn p-2 rounded-xl bg-[#1C1C1F] text-[#F1F1F1]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Tablet / Mobile Responsive Menu */}
      {mobileOpen && (
        <div className="xl:hidden border-t-2 border-[#39393E] bg-[#141414] px-4 py-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `px-3 py-2.5 rounded-xl border-2 text-sm font-bold transition-colors ${
                    isActive
                      ? 'bg-[#9E202B] border-[#C5C5C9]/45 text-[#F1F1F1] shadow-[2px_2px_0px_#000000]'
                      : item.highlight
                        ? 'bg-[#252529] border-[#9E202B] text-[#F1F1F1]'
                        : 'bg-[#1C1C1F] border-[#39393E] text-[#C5C5C9] hover:bg-[#252529] hover:text-[#F1F1F1]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
          <div className="pt-2 border-t-2 border-[#39393E] flex flex-wrap gap-2 text-xs font-semibold">
            <Link
              to="/matchmaker"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2 rounded-xl bg-[#252529] border border-[#39393E] text-[#C5C5C9]"
            >
              Skill Matchmaker
            </Link>
            <Link
              to="/quests"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2 rounded-xl bg-[#252529] border border-[#39393E] text-[#C5C5C9]"
            >
              Quests
            </Link>
            <Link
              to="/notifications"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2 rounded-xl bg-[#1C1C1F] border border-[#39393E] text-[#F1F1F1]"
            >
              Alerts ({unreadNotifications})
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
