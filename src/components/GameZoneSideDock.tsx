import { Link, useLocation } from 'react-router-dom';
import { Flame, Gamepad2, Sparkles, Trophy } from 'lucide-react';
import { useSkillSwap } from '../context/SkillSwapContext.tsx';

export function GameZoneSideDock() {
  const { pathname } = useLocation();
  const { member } = useSkillSwap();

  if (pathname.startsWith('/games')) {
    return null;
  }

  return (
    <>
      {/* Black × Deep Red × Silver Side Tab */}
      <aside
        aria-label="Game Zone Quick Launcher"
        className="hidden md:flex fixed right-0 top-1/2 -translate-y-1/2 z-30 flex-col items-end"
      >
        <Link
          to="/games"
          className="group relative flex items-center gap-3 rounded-l-2xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] pl-3.5 pr-3 py-4 border-y-2 border-l-2 border-[#39393E] shadow-[-4px_4px_0px_#000000] transition-all duration-200 hover:pr-5"
        >
          <div className="flex flex-col items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#1C1C1F] border-2 border-[#39393E] flex items-center justify-center group-hover:scale-105 transition-transform">
              <Gamepad2 className="w-4 h-4 text-[#C5C5C9]" />
            </div>

            <span
              className="font-display text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#F1F1F1]"
              style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
            >
              Game Zone
            </span>

            <div className="pt-0.5 flex flex-col items-center gap-1 text-[10px] font-mono-tabular font-extrabold text-[#C5C5C9]">
              {member ? (
                <>
                  <Flame className="w-3.5 h-3.5" />
                  <span>Lv{member.level}</span>
                </>
              ) : (
                <>
                  <Trophy className="w-3.5 h-3.5" />
                  <span>5 Games</span>
                </>
              )}
            </div>
          </div>

          <div className="hidden group-hover:flex flex-col gap-1.5 w-44 pl-2.5 border-l-2 border-[#F1F1F1]/25 text-left">
            <div className="text-xs font-extrabold text-[#F1F1F1] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#C5C5C9]" />
              Play &amp; Earn XP
            </div>
            <p className="text-[11px] leading-snug text-[#F1F1F1]/85">
              5 skill arenas including Code Arena &amp; Word Quest.
            </p>
            <div className="text-[11px] font-extrabold text-[#F1F1F1] underline underline-offset-2 pt-0.5">
              Open Hub &rarr;
            </div>
          </div>
        </Link>
      </aside>

      {/* Mobile bottom-right launcher */}
      <Link
        to="/games"
        className="nb-btn md:hidden fixed bottom-4 right-4 z-30 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] font-display text-xs font-extrabold"
      >
        <Gamepad2 className="w-4 h-4" />
        <span>Game Zone</span>
        {member && <span className="font-mono-tabular text-[#C5C5C9]">· Lv{member.level}</span>}
      </Link>
    </>
  );
}
