import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Gamepad2,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { useSkillSwap } from '../context/SkillSwapContext.tsx';
import type { AchievementItem } from '../types.ts';

type GameId = 'code-arena' | 'word-quest' | 'design-studio' | 'rhythm-room' | 'mind-lab';
type Difficulty = 'Easy' | 'Medium' | 'Hard' | 'Expert';
type PlayMode = 'solo' | 'multiplayer';

interface LeaderboardRow {
  memberId: string;
  displayName: string;
  avatarInitials: string;
  avatarColor: string;
  bestScore: number;
  totalXp: number;
  level: number;
}

interface RecentSessionRow {
  id: string;
  game_id: GameId;
  difficulty: Difficulty;
  score: number;
  xp_awarded: number;
  created_at: string;
}

interface GameCatalogItem {
  id: GameId;
  name: string;
  category: string;
  subtitle: string;
  badgeBg: string;
}

const GAMES_CATALOG: GameCatalogItem[] = [
  {
    id: 'code-arena',
    name: 'Code Arena',
    category: 'Programming',
    subtitle: 'Trace execution & order atomic transactions',
    badgeBg: 'bg-[#D4ECD9]',
  },
  {
    id: 'word-quest',
    name: 'Word Quest',
    category: 'Language & Clarity',
    subtitle: 'Assemble precision engineering & design statements',
    badgeBg: 'bg-[#FDE047]',
  },
  {
    id: 'design-studio',
    name: 'Design Studio',
    category: 'UI & Contrast',
    subtitle: 'Calibrate WCAG contrast & type scale',
    badgeBg: 'bg-[#D4ECD9]',
  },
  {
    id: 'rhythm-room',
    name: 'Rhythm Room',
    category: 'Music & Ear',
    subtitle: 'Synthesized Web Audio pitch & rhythm recall',
    badgeBg: 'bg-[#FDE047]',
  },
  {
    id: 'mind-lab',
    name: 'Mind Lab',
    category: 'Logic & Math',
    subtitle: 'Solve numeric series & scheduling combinatorics',
    badgeBg: 'bg-[#D4ECD9]',
  },
];

const DIFF_MULTIPLIERS: Record<Difficulty, string> = {
  Easy: '0.5x XP',
  Medium: '0.75x XP',
  Hard: '1.0x XP',
  Expert: '1.25x XP',
};

const CODE_CHALLENGES: Record<
  Difficulty,
  { snippet: string; prompt: string; options: string[]; answer: number }
> = {
  Easy: {
    snippet: `const credits = [3, 4, 2];\nconst total = credits.reduce((a, b) => a + b, 0);\nconsole.log(total);`,
    prompt: 'What exact value does this snippet log?',
    options: ['7', '9', '10', '342'],
    answer: 1,
  },
  Medium: {
    snippet: `function refundAmount(cost, hoursBefore) {\n  if (hoursBefore >= 2) return cost;\n  return Math.floor(cost * 0.5);\n}\nconsole.log(refundAmount(3, 1.5));`,
    prompt: 'Predict the exact integer returned by refundAmount(3, 1.5):',
    options: ['0', '1', '1.5', '3'],
    answer: 1,
  },
  Hard: {
    snippet: `async function book(slot) {\n  if (slot.status !== 'Open') throw new Error('Taken');\n  slot.status = 'Booked';\n  return 'OK';\n}`,
    prompt: 'Why must the check-and-update above run inside an atomic DB transaction?',
    options: [
      'To speed up CSS rendering',
      'To prevent two concurrent requests from both seeing Open before either writes Booked',
      'To allow negative credit balances',
      'To skip server validation',
    ],
    answer: 1,
  },
  Expert: {
    snippet: `// Overlap check between [s1, e1] and [s2, e2]\nconst overlaps = (s1 < e2) && (e1 > s2);`,
    prompt: 'If Session A is 14:00–15:00 and Session B is 15:00–16:00, what does overlaps return?',
    options: [
      'true (back-to-back sessions conflict)',
      'false (back-to-back sessions are allowed)',
      'undefined',
      'Throws TypeError',
    ],
    answer: 1,
  },
};

const WORD_CHALLENGES: Record<
  Difficulty,
  { clue: string; targetWords: string[]; distractors: string[] }
> = {
  Easy: {
    clue: 'Build the core rule of SkillSwap time-credit fairness:',
    targetWords: ['Every', 'earned', 'credit', 'matches', 'one', 'completed', 'session'],
    distractors: ['never', 'random'],
  },
  Medium: {
    clue: 'Construct the cancellation refund policy for under 2 hours notice:',
    targetWords: ['Late', 'cancellations', 'refund', 'half', 'rounded', 'down'],
    distractors: ['double', 'triple', 'free'],
  },
  Hard: {
    clue: 'Assemble the database consistency principle for concurrent slot booking:',
    targetWords: ['Atomic', 'transactions', 'lock', 'open', 'slots', 'against', 'double', 'booking'],
    distractors: ['skip', 'duplicate', 'ignore'],
  },
  Expert: {
    clue: 'Formulate the ledger invariant checked before any wallet payout:',
    targetWords: ['Cached', 'wallet', 'balance', 'must', 'equal', 'posted', 'credits', 'minus', 'debits'],
    distractors: ['guess', 'multiply', 'hidden'],
  },
};

const MIND_CHALLENGES: Record<
  Difficulty,
  { sequence: string; question: string; options: string[]; answer: number }
> = {
  Easy: {
    sequence: '2 · 6 · 12 · 20 · 30 · ?',
    question: 'Find the next number in the sequence:',
    options: ['38', '40', '42', '44'],
    answer: 2,
  },
  Medium: {
    sequence: '1 · 1 · 2 · 3 · 5 · 8 · 13 · ?',
    question: 'What is the 8th Fibonacci term?',
    options: ['19', '21', '22', '24'],
    answer: 1,
  },
  Hard: {
    sequence: '3 · 10 · 29 · 66 · 127 · ?',
    question: 'Rule: n³ + 2. Find the 6th term:',
    options: ['214', '218', '220', '224'],
    answer: 1,
  },
  Expert: {
    sequence:
      'A mentor has 3 slots on Mon, 2 on Tue, 4 on Wed. How many distinct pairs of slots span two different days?',
    question: 'Calculate the exact combinatorial count:',
    options: ['18', '24', '26', '36'],
    answer: 2,
  },
};

function GameArtwork({ gameId }: { gameId: GameId }) {
  if (gameId === 'code-arena') {
    return (
      <svg viewBox="0 0 180 84" className="w-full h-20 rounded-xl bg-[#174E38] border-2 border-[#14221B]">
        <rect x="12" y="14" width="64" height="8" rx="3" fill="#FDE047" />
        <rect x="22" y="29" width="96" height="7" rx="3" fill="#D4ECD9" fillOpacity="0.65" />
        <rect x="22" y="43" width="76" height="7" rx="3" fill="#FAF6EC" />
        <rect x="12" y="57" width="112" height="7" rx="3" fill="#86EFAC" />
        <circle cx="152" cy="42" r="16" fill="#FAF6EC" stroke="#14221B" strokeWidth="2.5" />
        <path d="M146 42l4 4 8-8" stroke="#174E38" strokeWidth="2.8" fill="none" strokeLinecap="round" />
      </svg>
    );
  }
  if (gameId === 'word-quest') {
    return (
      <svg viewBox="0 0 180 84" className="w-full h-20 rounded-xl bg-[#FAF6EC] border-2 border-[#14221B]">
        <rect x="14" y="16" width="40" height="22" rx="5" fill="#FDE047" stroke="#14221B" strokeWidth="2" />
        <rect x="60" y="16" width="52" height="22" rx="5" fill="#FFFDF7" stroke="#14221B" strokeWidth="2" />
        <rect x="118" y="16" width="46" height="22" rx="5" fill="#D4ECD9" stroke="#14221B" strokeWidth="2" />
        <rect x="26" y="46" width="58" height="22" rx="5" fill="#174E38" stroke="#14221B" strokeWidth="2" />
        <rect x="90" y="46" width="62" height="22" rx="5" fill="#FDE047" stroke="#14221B" strokeWidth="2" />
      </svg>
    );
  }
  if (gameId === 'design-studio') {
    return (
      <svg viewBox="0 0 180 84" className="w-full h-20 rounded-xl bg-[#E7F3EA] border-2 border-[#14221B]">
        <circle cx="48" cy="42" r="22" fill="#FDE047" stroke="#14221B" strokeWidth="2" />
        <circle cx="72" cy="42" r="22" fill="#174E38" fillOpacity="0.85" stroke="#14221B" strokeWidth="2" />
        <rect x="112" y="18" width="52" height="48" rx="6" fill="#FFFDF7" stroke="#14221B" strokeWidth="2" />
        <rect x="120" y="27" width="36" height="8" rx="2" fill="#14221B" />
        <rect x="120" y="40" width="24" height="5" rx="2" fill="#475A50" />
        <rect x="120" y="51" width="28" height="7" rx="3" fill="#174E38" />
      </svg>
    );
  }
  if (gameId === 'rhythm-room') {
    return (
      <svg viewBox="0 0 180 84" className="w-full h-20 rounded-xl bg-[#14221B] border-2 border-[#14221B]">
        {[24, 48, 72, 96, 120, 144].map((x, idx) => {
          const heights = [22, 42, 30, 52, 36, 26];
          const h = heights[idx];
          return (
            <rect
              key={x}
              x={x}
              y={70 - h}
              width="14"
              height={h}
              rx="4"
              fill={idx % 2 === 0 ? '#D4ECD9' : '#FDE047'}
            />
          );
        })}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 180 84" className="w-full h-20 rounded-xl bg-[#FEF08A] border-2 border-[#14221B]">
      <polygon points="46,16 74,64 18,64" fill="#FFFDF7" stroke="#14221B" strokeWidth="2.5" />
      <circle cx="102" cy="42" r="19" fill="#174E38" stroke="#14221B" strokeWidth="2.5" />
      <rect x="132" y="22" width="30" height="40" rx="5" fill="#FFFDF7" stroke="#14221B" strokeWidth="2.5" />
    </svg>
  );
}

function deterministicShuffle(words: string[], seedStr: string): string[] {
  const arr = [...words];
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    hash = (hash * 1664525 + 1013904223) >>> 0;
    const j = hash % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function GameZonePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { mode, member, refreshSession, selectDemoMember, notify } = useSkillSwap();

  const initialGameParam = searchParams.get('game') as GameId | null;
  const validGame = GAMES_CATALOG.some((g) => g.id === initialGameParam)
    ? (initialGameParam as GameId)
    : 'code-arena';

  const [activeGame, setActiveGame] = useState<GameId>(validGame);
  const [difficulty, setDifficulty] = useState<Difficulty>('Medium');
  const [playMode, setPlayMode] = useState<PlayMode>('solo');
  const [roomCode, setRoomCode] = useState('ARENA-74');
  const [roomJoined, setRoomJoined] = useState(false);
  const [rivalTargetScore, setRivalTargetScore] = useState(78);

  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [recentSessions, setRecentSessions] = useState<RecentSessionRow[]>([]);
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [lastReward, setLastReward] = useState<{
    score: number;
    xpAwarded: number;
    totalXp: number;
    newLevel: number;
    unlockedAchievements: string[];
  } | null>(null);

  // Code Arena & Mind Lab selection
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [codeOrder, setCodeOrder] = useState<string[]>([
    'COMMIT TRANSACTION',
    'VALIDATE BALANCE >= COST',
    'BEGIN IMMEDIATE',
    'UPDATE SLOT = BOOKED',
  ]);

  // Word Quest tile state
  const wordChallenge = WORD_CHALLENGES[difficulty];
  const wordPool = useMemo(
    () =>
      deterministicShuffle(
        [...wordChallenge.targetWords, ...wordChallenge.distractors],
        `${difficulty}-wq`,
      ),
    [difficulty, wordChallenge],
  );
  const [pickedWords, setPickedWords] = useState<string[]>([]);

  // Design Studio interactive challenge state (exact scoring hex values preserved)
  const [designBg, setDesignBg] = useState('#0a0b0e');
  const [designText, setDesignText] = useState('#f3f4f6');
  const [designFontRatio, setDesignFontRatio] = useState(2.2);

  // Rhythm Room Web Audio interactive pad state
  const [rhythmStep, setRhythmStep] = useState<'idle' | 'playing' | 'input' | 'done'>('idle');
  const [rhythmTarget, setRhythmTarget] = useState<number[]>([0, 2, 4, 5]);
  const [rhythmUser, setRhythmUser] = useState<number[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    setPickedWords([]);
    setSelectedChoice(null);
  }, [difficulty, activeGame]);

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiRequest<{
        leaderboard: LeaderboardRow[];
        recentSessions: RecentSessionRow[];
        achievementsCatalog: AchievementItem[];
      }>('/api/games/overview');
      setLeaderboard(res.leaderboard || []);
      setRecentSessions(res.recentSessions || []);
      setAchievements(res.achievementsCatalog || []);
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Unable to load Game Zone standings.');
    }
  }, [notify]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, member?.id]);

  const switchGame = (gameId: GameId, diff?: Difficulty) => {
    setActiveGame(gameId);
    if (diff) setDifficulty(diff);
    setSelectedChoice(null);
    setLastReward(null);
    setPickedWords([]);
    setSearchParams({ game: gameId });
  };

  const submitScore = async (gameId: GameId, score: number) => {
    if (!member || mode === 'guest') {
      notify(
        'info',
        `Arena score: ${score}/100. Enter Demo Mode to persist XP & unlock achievements!`,
      );
      return;
    }
    try {
      const res = await apiRequest<{
        score: number;
        xpAwarded: number;
        totalXp: number;
        newLevel: number;
        unlockedAchievements: string[];
      }>('/api/games/submit', {
        method: 'POST',
        body: JSON.stringify({ gameId, difficulty, score }),
      });
      setLastReward(res);
      if (playMode === 'multiplayer' && roomJoined) {
        const won = res.score >= rivalTargetScore;
        notify(
          'success',
          `${won ? 'Room Victory!' : 'Match Complete'} (${res.score} vs ${rivalTargetScore}) · +${res.xpAwarded} XP`,
        );
      } else {
        notify('success', `Arena Cleared! +${res.xpAwarded} XP awarded (0 wallet credits used).`);
      }
      await Promise.all([loadOverview(), refreshSession()]);
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Unable to submit score.');
    }
  };

  const playBeatTone = (freq: number, delaySec = 0) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t = ctx.currentTime + delaySec;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    } catch {
      // Ignore if audio context blocked
    }
  };

  const startRhythmPattern = () => {
    const lengthByDiff: Record<Difficulty, number> = { Easy: 4, Medium: 5, Hard: 6, Expert: 7 };
    const count = lengthByDiff[difficulty];
    const pattern = Array.from({ length: count }, () => Math.floor(Math.random() * 6));
    setRhythmTarget(pattern);
    setRhythmUser([]);
    setRhythmStep('playing');
    const freqs = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    pattern.forEach((pad, idx) => {
      playBeatTone(freqs[pad], idx * 0.45);
    });
    window.setTimeout(() => {
      setRhythmStep('input');
    }, count * 450 + 150);
  };

  const handlePadTap = (padIdx: number) => {
    const freqs = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    playBeatTone(freqs[padIdx], 0);
    if (rhythmStep !== 'input') return;
    const next = [...rhythmUser, padIdx];
    setRhythmUser(next);
    if (next.length >= rhythmTarget.length) {
      setRhythmStep('done');
      let hits = 0;
      rhythmTarget.forEach((t, idx) => {
        if (next[idx] === t) hits++;
      });
      const score = Math.round((hits / rhythmTarget.length) * 100);
      submitScore('rhythm-room', score);
    }
  };

  const handleCodeSubmit = () => {
    const ch = CODE_CHALLENGES[difficulty];
    if (selectedChoice === null) return;
    const correctOrder = [
      'BEGIN IMMEDIATE',
      'VALIDATE BALANCE >= COST',
      'UPDATE SLOT = BOOKED',
      'COMMIT TRANSACTION',
    ];
    const orderMatches = codeOrder.filter((line, i) => line === correctOrder[i]).length;
    const mcqScore = selectedChoice === ch.answer ? 60 : 15;
    const orderScore = Math.round((orderMatches / 4) * 40);
    submitScore('code-arena', mcqScore + orderScore);
  };

  const handleWordQuestSubmit = () => {
    const target = wordChallenge.targetWords;
    if (pickedWords.length === 0) return;
    let exactPosMatches = 0;
    target.forEach((w, idx) => {
      if (pickedWords[idx] === w) exactPosMatches++;
    });
    const extraPenalty = Math.max(0, pickedWords.length - target.length) * 10;
    const raw = Math.round((exactPosMatches / target.length) * 100) - extraPenalty;
    const score = Math.max(15, Math.min(100, raw));
    submitScore('word-quest', score);
  };

  const handleDesignSubmit = () => {
    const goodBg = designBg === '#0a0b0e' || designBg === '#13151b';
    const goodText = designText === '#f3f4f6' || designText === '#fbbf24';
    const goodRatio = designFontRatio >= 1.8 && designFontRatio <= 2.8;
    const score = (goodBg ? 35 : 15) + (goodText ? 35 : 10) + (goodRatio ? 30 : 15);
    submitScore('design-studio', score);
  };

  const handleMindSubmit = () => {
    const ch = MIND_CHALLENGES[difficulty];
    if (selectedChoice === null) return;
    const score = selectedChoice === ch.answer ? 100 : 30;
    submitScore('mind-lab', score);
  };

  const xpIntoLevel = member ? member.xp % 200 : 0;
  const xpProgressPct = Math.min(100, Math.round((xpIntoLevel / 200) * 100));
  const activeMeta = GAMES_CATALOG.find((g) => g.id === activeGame) || GAMES_CATALOG[0];

  return (
    <div className="pb-24">
      {/* FOREST GREEN GAMING HUB HERO BANNER */}
      <section className="border-b-2 border-[#14221B] bg-[#174E38] text-[#FAF6EC]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[#FDE047] border-2 border-[#14221B] text-xs font-extrabold uppercase tracking-wider text-[#14221B]">
                <Gamepad2 className="w-4 h-4" />
                <span>SkillSwap Gaming Hub · 5 Playable Skill Arenas</span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#FAF6EC] tracking-tight">
                Play sharp. Level up your Skill Passport.
              </h1>
              <p className="text-sm text-[#D4ECD9] leading-relaxed font-medium">
                Practice code tracing, language precision, UI contrast, Web Audio pitch recall, and
                logic puzzles solo or inside competitive room challenges. Earn XP &amp; badges only —
                wallet credits are never spent or minted here.
              </p>
            </div>

            {/* Player Level & XP Card */}
            {member ? (
              <div className="nb-card w-full lg:w-80 rounded-2xl bg-[#FFFDF7] p-4 space-y-3 shrink-0 text-[#14221B]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-9 h-9 rounded-xl border-2 border-[#14221B] flex items-center justify-center text-xs font-extrabold text-[#14221B]"
                      style={{ backgroundColor: member.avatarColor }}
                    >
                      {member.avatarInitials}
                    </span>
                    <div>
                      <div className="text-sm font-extrabold text-[#14221B]">{member.displayName}</div>
                      <div className="text-[11px] font-mono-tabular font-bold text-[#174E38]">
                        Level {member.level} · {member.xp} Total XP
                      </div>
                    </div>
                  </div>
                  <span className="p-1.5 rounded-lg bg-[#FDE047] border border-[#14221B]">
                    <Flame className="w-4 h-4 text-[#14221B]" />
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-[#475A50] font-mono-tabular font-bold">
                    <span>Next Level Progress</span>
                    <span>{xpIntoLevel}/200 XP</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#E7F3EA] border-2 border-[#14221B] overflow-hidden">
                    <div
                      className="h-full bg-[#FDE047] transition-all"
                      style={{ width: `${xpProgressPct}%` }}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => selectDemoMember('demo-aarav')}
                className="nb-btn px-5 py-3 rounded-xl bg-[#FDE047] hover:bg-[#FEF08A] text-[#14221B] text-sm font-extrabold self-start shrink-0"
              >
                Enter Demo Mode to Track XP
              </button>
            )}
          </div>

          {/* Solo vs Multiplayer Room Mode + Difficulty Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t-2 border-[#FAF6EC]/15">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-xl bg-[#FAF6EC] border-2 border-[#14221B] p-1">
                <button
                  type="button"
                  onClick={() => setPlayMode('solo')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${
                    playMode === 'solo'
                      ? 'bg-[#174E38] text-[#FDE047]'
                      : 'text-[#344A3F] hover:bg-[#E7F3EA]'
                  }`}
                >
                  Solo Practice
                </button>
                <button
                  type="button"
                  onClick={() => setPlayMode('multiplayer')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${
                    playMode === 'multiplayer'
                      ? 'bg-[#174E38] text-[#FDE047]'
                      : 'text-[#344A3F] hover:bg-[#E7F3EA]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  Multiplayer Room
                </button>
              </div>

              {playMode === 'multiplayer' && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <input
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase().slice(0, 10))}
                    aria-label="Room Code"
                    className="w-28 rounded-xl bg-white border-2 border-[#14221B] px-2.5 py-1.5 font-mono-tabular font-bold text-[#14221B]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const target = 70 + Math.floor(Math.random() * 25);
                      setRivalTargetScore(target);
                      setRoomJoined(true);
                      notify('info', `Joined room ${roomCode} — Beat peer target ${target}/100!`);
                    }}
                    className="nb-btn px-3 py-1.5 rounded-xl bg-[#FDE047] text-[#14221B] font-extrabold"
                  >
                    {roomJoined ? `Room ${roomCode} · Target ${rivalTargetScore}` : 'Start Room Match'}
                  </button>
                </div>
              )}
            </div>

            {/* Difficulty Selector */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FAF6EC] border-2 border-[#14221B]">
              {(['Easy', 'Medium', 'Hard', 'Expert'] as Difficulty[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDifficulty(d)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${
                    difficulty === d
                      ? 'bg-[#FDE047] text-[#14221B] border border-[#14221B]'
                      : 'text-[#344A3F] hover:bg-[#E7F3EA]'
                  }`}
                >
                  {d}
                </button>
              ))}
              <span className="hidden sm:inline px-2.5 text-[11px] font-mono-tabular font-extrabold text-[#174E38]">
                {DIFF_MULTIPLIERS[difficulty]}
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-10">
        {/* CONTINUE PLAYING & RECENTLY PLAYED RAIL */}
        {recentSessions.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#174E38]" />
                <h2 className="font-display text-lg font-extrabold text-[#14221B]">
                  Continue Playing &amp; Recently Played
                </h2>
              </div>
              <span className="text-xs font-semibold text-[#475A50]">Click any run to jump back in</span>
            </div>

            <div className="flex gap-3 overflow-x-auto pb-2 rail-scroll">
              {recentSessions.map((rs) => {
                const gameMeta = GAMES_CATALOG.find((g) => g.id === rs.game_id);
                return (
                  <button
                    key={rs.id}
                    type="button"
                    onClick={() => switchGame(rs.game_id, rs.difficulty)}
                    className="nb-card w-[240px] shrink-0 rounded-2xl bg-[#FFFDF7] hover:bg-[#E7F3EA] p-3.5 text-left transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-[#14221B]">
                        {gameMeta?.name || rs.game_id}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-[#FDE047] border border-[#14221B] font-mono-tabular font-extrabold text-[#14221B]">
                        +{rs.xp_awarded} XP
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#475A50] font-mono-tabular font-semibold">
                      <span>
                        {rs.difficulty} · Score {rs.score}/100
                      </span>
                      <span className="text-[#174E38] font-extrabold">Replay</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 5 CUSTOM ILLUSTRATED GAME LIBRARY SELECTOR */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold text-[#14221B]">Select Game Arena</h2>
            <span className="text-xs font-semibold text-[#475A50]">5 Skill Games available</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {GAMES_CATALOG.map((g) => {
              const isSelected = activeGame === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => switchGame(g.id)}
                  className={`group text-left rounded-2xl p-3.5 border-2 border-[#14221B] transition-all space-y-3 ${
                    isSelected
                      ? 'bg-[#FDE047] shadow-[5px_5px_0px_#14221B] -translate-y-0.5'
                      : 'bg-[#FFFDF7] shadow-[3px_3px_0px_#14221B] hover:bg-[#E7F3EA]'
                  }`}
                >
                  <GameArtwork gameId={g.id} />
                  <div>
                    <span className={`inline-block px-2 py-0.5 rounded-lg border border-[#14221B] text-[10px] font-extrabold uppercase tracking-wider text-[#14221B] ${isSelected ? 'bg-white' : g.badgeBg}`}>
                      {g.category}
                    </span>
                    <div className="font-display text-base font-extrabold text-[#14221B] mt-1.5">
                      {g.name}
                    </div>
                    <div className="text-xs text-[#344A3F] line-clamp-2 mt-0.5">{g.subtitle}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {lastReward && (
          <div className="nb-card rounded-2xl bg-[#D4ECD9] p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#174E38]" />
              <div className="text-sm font-bold text-[#14221B]">
                Score: <strong className="font-mono-tabular">{lastReward.score}/100</strong> · Earned{' '}
                <strong className="font-mono-tabular px-1.5 py-0.5 rounded bg-[#FDE047] border border-[#14221B]">+{lastReward.xpAwarded} XP</strong>{' '}
                (Level {lastReward.newLevel})
              </div>
            </div>
            {lastReward.unlockedAchievements.length > 0 && (
              <div className="text-xs text-[#174E38] font-extrabold inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Unlocked: {lastReward.unlockedAchievements.join(', ')}
              </div>
            )}
          </div>
        )}

        {/* MAIN INTERACTIVE GAME STAGE + LEADERBOARD */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Active Game Stage */}
          <div className="lg:col-span-8 nb-card-lg rounded-3xl bg-[#FFFDF7] p-6 sm:p-7 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b-2 border-[#14221B]/10">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#174E38]">
                  {activeMeta.category} · {difficulty}
                </div>
                <h2 className="font-display text-2xl font-extrabold text-[#14221B] mt-0.5">
                  {activeMeta.name}
                </h2>
              </div>

              {playMode === 'multiplayer' && (
                <div className="px-3 py-1.5 rounded-xl bg-[#D4ECD9] border-2 border-[#14221B] text-xs text-[#14221B] font-extrabold font-mono-tabular">
                  Room {roomCode} · Beat {rivalTargetScore}/100
                </div>
              )}
            </div>

            {/* 1. CODE ARENA */}
            {activeGame === 'code-arena' && (
              <div className="space-y-5">
                <pre className="rounded-2xl bg-[#14221B] border-2 border-[#14221B] p-4 text-xs sm:text-sm font-mono-tabular text-[#D4ECD9] overflow-x-auto">
                  {CODE_CHALLENGES[difficulty].snippet}
                </pre>

                <div className="space-y-2.5">
                  <div className="text-sm font-extrabold text-[#14221B]">
                    Part 1 — {CODE_CHALLENGES[difficulty].prompt}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {CODE_CHALLENGES[difficulty].options.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedChoice(idx)}
                        className={`p-3.5 rounded-xl border-2 border-[#14221B] text-left text-xs font-bold transition-all ${
                          selectedChoice === idx
                            ? 'bg-[#FDE047] text-[#14221B] shadow-[3px_3px_0px_#14221B]'
                            : 'bg-white text-[#344A3F] hover:bg-[#E7F3EA]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t-2 border-[#14221B]/10 space-y-2.5">
                  <div className="text-xs font-extrabold text-[#14221B]">
                    Part 2 — Order the atomic booking steps correctly:
                  </div>
                  <div className="space-y-1.5">
                    {codeOrder.map((step, i) => (
                      <div
                        key={step}
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#FAF6EC] border-2 border-[#14221B] text-xs font-mono-tabular font-bold text-[#14221B]"
                      >
                        <span>
                          {i + 1}. {step}
                        </span>
                        {i > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...codeOrder];
                              [next[i - 1], next[i]] = [next[i], next[i - 1]];
                              setCodeOrder(next);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#D4ECD9] border border-[#14221B] text-[#174E38] hover:bg-[#FDE047] hover:text-[#14221B] font-extrabold"
                          >
                            Move Up
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={selectedChoice === null}
                  onClick={handleCodeSubmit}
                  className="nb-btn px-6 py-3 rounded-xl bg-[#174E38] hover:bg-[#113B2A] disabled:opacity-40 text-[#FDE047] text-xs font-extrabold"
                >
                  Submit Code Run
                </button>
              </div>
            )}

            {/* 2. WORD QUEST */}
            {activeGame === 'word-quest' && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <div className="text-sm font-extrabold text-[#14221B]">{wordChallenge.clue}</div>
                  <p className="text-xs text-[#475A50] font-medium">
                    Tap word tiles in order to build the exact {wordChallenge.targetWords.length}-word statement (avoid the distractor words).
                  </p>
                </div>

                {/* Assembled Sentence Dock */}
                <div className="min-h-[76px] rounded-2xl bg-[#E7F3EA] border-2 border-[#14221B] p-4 flex flex-wrap items-center gap-2">
                  {pickedWords.length === 0 ? (
                    <span className="text-xs text-[#475A50] font-semibold">
                      Select tiles below to assemble your statement...
                    </span>
                  ) : (
                    pickedWords.map((w, idx) => (
                      <button
                        key={`${w}-${idx}`}
                        type="button"
                        onClick={() =>
                          setPickedWords((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="nb-btn px-3 py-1.5 rounded-xl bg-[#FDE047] text-[#14221B] text-xs font-extrabold"
                      >
                        {w} ×
                      </button>
                    ))
                  )}
                </div>

                {/* Available Tile Bank */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#475A50] font-bold">
                    <span>Word Tile Bank</span>
                    <button
                      type="button"
                      onClick={() => setPickedWords([])}
                      className="inline-flex items-center gap-1 text-[#174E38] hover:underline"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {wordPool.map((w) => {
                      const alreadyPicked = pickedWords.includes(w);
                      return (
                        <button
                          key={w}
                          type="button"
                          disabled={alreadyPicked}
                          onClick={() => setPickedWords((prev) => [...prev, w])}
                          className={`px-3.5 py-2 rounded-xl border-2 border-[#14221B] text-xs font-bold transition-all ${
                            alreadyPicked
                              ? 'bg-[#FAF6EC] text-[#475A50]/40 border-[#14221B]/20 cursor-not-allowed'
                              : 'bg-white text-[#14221B] hover:bg-[#FDE047] shadow-[2px_2px_0px_#14221B]'
                          }`}
                        >
                          {w}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={pickedWords.length === 0}
                  onClick={handleWordQuestSubmit}
                  className="nb-btn px-6 py-3 rounded-xl bg-[#174E38] hover:bg-[#113B2A] disabled:opacity-40 text-[#FDE047] text-xs font-extrabold"
                >
                  Lock Word Quest ({pickedWords.length}/{wordChallenge.targetWords.length} tiles)
                </button>
              </div>
            )}

            {/* 3. DESIGN STUDIO */}
            {activeGame === 'design-studio' && (
              <div className="space-y-5">
                <p className="text-sm text-[#344A3F] font-medium">
                  Calibrate the live component card for crisp WCAG AA dark-surface contrast and a
                  balanced heading-to-body ratio (1.8x–2.8x).
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <div className="text-xs font-bold text-[#14221B] mb-2">Surface Canvas</div>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { hex: '#0a0b0e', name: 'Obsidian' },
                        { hex: '#13151b', name: 'Slate' },
                        { hex: '#e5e7eb', name: 'Light' },
                      ].map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() => setDesignBg(c.hex)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border-2 border-[#14221B] ${
                            designBg === c.hex
                              ? 'bg-[#FDE047] text-[#14221B] shadow-[2px_2px_0px_#14221B]'
                              : 'bg-white text-[#344A3F]'
                          }`}
                        >
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-bold text-[#14221B] mb-2">Headline Ink</div>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { hex: '#f3f4f6', name: 'Crisp White' },
                        { hex: '#fbbf24', name: 'Amber' },
                        { hex: '#374151', name: 'Low Contrast' },
                      ].map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() => setDesignText(c.hex)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border-2 border-[#14221B] ${
                            designText === c.hex
                              ? 'bg-[#FDE047] text-[#14221B] shadow-[2px_2px_0px_#14221B]'
                              : 'bg-white text-[#344A3F]'
                          }`}
                        >
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-bold text-[#14221B] mb-2">
                      Type Scale Ratio:{' '}
                      <span className="font-mono-tabular font-extrabold text-[#174E38]">
                        {designFontRatio.toFixed(1)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min="1.1"
                      max="3.4"
                      step="0.1"
                      value={designFontRatio}
                      onChange={(e) => setDesignFontRatio(Number(e.target.value))}
                      className="w-full accent-[#174E38]"
                    />
                  </div>
                </div>

                <div
                  className="rounded-2xl border-2 border-[#14221B] p-6 space-y-2 transition-colors shadow-[4px_4px_0px_#14221B]"
                  style={{ backgroundColor: designBg }}
                >
                  <div
                    className="font-display font-bold leading-tight"
                    style={{ color: designText, fontSize: `${Math.round(14 * designFontRatio)}px` }}
                  >
                    Interactive Design Systems
                  </div>
                  <p className="text-sm" style={{ color: designText, opacity: 0.85 }}>
                    Strong contrast and deliberate scale let learners scan session cards effortlessly.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleDesignSubmit}
                  className="nb-btn px-6 py-3 rounded-xl bg-[#174E38] hover:bg-[#113B2A] text-[#FDE047] text-xs font-extrabold"
                >
                  Evaluate Composition
                </button>
              </div>
            )}

            {/* 4. RHYTHM ROOM */}
            {activeGame === 'rhythm-room' && (
              <div className="space-y-5">
                <p className="text-sm text-[#344A3F] font-medium">
                  Press <strong>Play Sequence</strong>, listen to the synthesized melodic phrase,
                  and replay the exact pads in order.
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={startRhythmPattern}
                    className="nb-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FDE047] hover:bg-[#FEF08A] text-[#14221B] text-xs font-extrabold"
                  >
                    <Play className="w-4 h-4" />
                    {rhythmStep === 'playing' ? 'Playing...' : 'Play Sequence'}
                  </button>
                  <span className="text-xs font-mono-tabular font-bold text-[#174E38]">
                    {rhythmStep === 'input'
                      ? `Your turn: ${rhythmUser.length}/${rhythmTarget.length} notes`
                      : rhythmStep === 'playing'
                        ? 'Listen carefully...'
                        : 'Click Play Sequence to start'}
                  </span>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                  {['C4', 'D4', 'E4', 'G4', 'A4', 'C5'].map((note, idx) => (
                    <button
                      key={note}
                      type="button"
                      onClick={() => handlePadTap(idx)}
                      className="nb-btn h-24 rounded-2xl bg-[#E7F3EA] hover:bg-[#FDE047] active:bg-[#174E38] active:text-[#FDE047] flex flex-col items-center justify-center gap-1"
                    >
                      <span className="font-display text-lg font-extrabold text-[#14221B]">{note}</span>
                      <span className="text-[10px] font-mono-tabular font-bold text-[#475A50]">Pad {idx + 1}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 5. MIND LAB */}
            {activeGame === 'mind-lab' && (
              <div className="space-y-5">
                <div className="rounded-2xl bg-[#E7F3EA] border-2 border-[#14221B] p-6 font-mono-tabular text-lg sm:text-xl font-extrabold text-[#14221B]">
                  {MIND_CHALLENGES[difficulty].sequence}
                </div>

                <div className="space-y-2.5">
                  <div className="text-sm font-extrabold text-[#14221B]">
                    {MIND_CHALLENGES[difficulty].question}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {MIND_CHALLENGES[difficulty].options.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedChoice(idx)}
                        className={`p-3.5 rounded-xl border-2 border-[#14221B] font-mono-tabular text-sm font-extrabold transition-all ${
                          selectedChoice === idx
                            ? 'bg-[#FDE047] text-[#14221B] shadow-[3px_3px_0px_#14221B]'
                            : 'bg-white text-[#344A3F] hover:bg-[#E7F3EA]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={selectedChoice === null}
                  onClick={handleMindSubmit}
                  className="nb-btn px-6 py-3 rounded-xl bg-[#174E38] hover:bg-[#113B2A] disabled:opacity-40 text-[#FDE047] text-xs font-extrabold"
                >
                  Submit Solution
                </button>
              </div>
            )}
          </div>

          {/* Right Sidebar: Global XP Leaderboard & Achievements */}
          <div className="lg:col-span-4 space-y-6">
            <div className="nb-card rounded-2xl bg-[#FFFDF7] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#174E38]" />
                  <h2 className="font-display text-lg font-extrabold text-[#14221B]">XP Leaderboard</h2>
                </div>
                <span className="text-[11px] font-bold text-[#475A50]">Live Standings</span>
              </div>
              <div className="divide-y-2 divide-[#14221B]/10">
                {leaderboard.map((row, idx) => (
                  <div
                    key={row.memberId}
                    className={`py-2.5 flex items-center justify-between text-xs ${
                      member?.id === row.memberId ? 'bg-[#FDE047]/45 px-2 rounded-lg font-extrabold' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono-tabular font-extrabold text-[#475A50] w-4">{idx + 1}.</span>
                      <span
                        className="w-6 h-6 rounded-lg border border-[#14221B] flex items-center justify-center font-extrabold text-[#14221B] shrink-0"
                        style={{ backgroundColor: row.avatarColor }}
                      >
                        {row.avatarInitials}
                      </span>
                      <span className="text-[#14221B] font-bold truncate">{row.displayName}</span>
                    </div>
                    <div className="font-mono-tabular font-extrabold text-[#174E38] shrink-0">
                      {row.totalXp} XP · Lv {row.level}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="nb-card rounded-2xl bg-[#E7F3EA] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#174E38]" />
                <h2 className="font-display text-lg font-extrabold text-[#14221B]">Achievements</h2>
              </div>
              <div className="space-y-2.5">
                {achievements.map((a) => (
                  <div
                    key={a.id}
                    className="p-3 rounded-xl bg-[#FFFDF7] border-2 border-[#14221B] text-xs space-y-0.5"
                  >
                    <div className="font-extrabold text-[#14221B]">{a.title}</div>
                    <div className="text-[#475A50] font-medium">{a.criteria}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
