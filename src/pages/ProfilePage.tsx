import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Gamepad2,
  Lock,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { useSkillSwap } from '../context/SkillSwapContext.tsx';
import { OfferCard } from '../components/OfferCard.tsx';
import type { AchievementItem, Member, Offer } from '../types.ts';

interface ProfileResponse {
  member: Member;
  isOwner: boolean;
  stats: {
    completedTeachingSessions: number;
    teachingHours: number;
    averageRating: number;
    reviewCount: number;
    completedLearningSessions: number;
    learningHours: number;
    gamesPlayed: number;
  };
  achievements: AchievementItem[];
  offers: Offer[];
}

const VERIFY_QUESTIONS: Record<string, Array<{ q: string; options: string[] }>> = {
  Programming: [
    {
      q: 'Which SQL isolation mechanism prevents double-booking a single slot concurrently?',
      options: ['Client-side timeout', 'Atomic transaction with row-level lock', 'LocalStorage flag'],
    },
    {
      q: 'What is the time complexity of binary search on a sorted array?',
      options: ['O(n)', 'O(n log n)', 'O(log n)'],
    },
    {
      q: 'Which HTTP status code indicates a resource conflict like a duplicate submission?',
      options: ['409 Conflict', '204 No Content', '302 Found'],
    },
  ],
  Design: [
    {
      q: 'What minimum WCAG AA contrast ratio is required for normal body text?',
      options: ['4.5:1', '2.1:1', '1.8:1'],
    },
    {
      q: 'In the 60-30-10 color rule, what gets the 10% budget?',
      options: ['Background canvas', 'Structural borders', 'Primary action focal points'],
    },
    {
      q: 'Which CSS properties are compositor-only for 60fps animations?',
      options: ['width and margin', 'transform and opacity', 'top and height'],
    },
  ],
  Music: [
    {
      q: 'Which notes form a C Major triad?',
      options: ['C - Eb - G', 'C - F - G', 'C - E - G'],
    },
    {
      q: 'In 4/4 time, how many eighth notes fit in one bar?',
      options: ['4', '8', '16'],
    },
    {
      q: 'What does a compressor primarily control in vocal mixing?',
      options: ['Dynamic range', 'Pitch tuning', 'Stereo panning'],
    },
  ],
};

export function ProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { member: currentMember, refreshSession, selectDemoMember, setAuthModalOpen, notify } =
    useSkillSwap();
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifySkillName, setVerifySkillName] = useState('Python & FastAPI');
  const [verifyCategory, setVerifyCategory] = useState('Programming');
  const [answers, setAnswers] = useState<number[]>([0, 0, 0]);

  const targetId = id || currentMember?.id;

  const loadProfile = useCallback(async () => {
    if (!targetId) {
      setError('');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<ProfileResponse>(`/api/members/${targetId}`);
      setData(res);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : 'Unable to load member profile.');
    } finally {
      setLoading(false);
    }
  }, [targetId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const togglePrivacy = async (key: keyof Member['privacy']) => {
    if (!data?.isOwner) return;
    const nextPrivacy = { ...data.member.privacy, [key]: !data.member.privacy[key] };
    try {
      await apiRequest('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ privacy: nextPrivacy }),
      });
      notify('info', 'Privacy setting updated.');
      await Promise.all([loadProfile(), refreshSession()]);
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Unable to update privacy setting.');
    }
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ score: number; status: string }>('/api/profile/verify-skill', {
        method: 'POST',
        body: JSON.stringify({ skillName: verifySkillName, category: verifyCategory, answers }),
      });
      setVerifyOpen(false);
      notify(
        res.status === 'Verified' ? 'success' : 'error',
        `Assessment scored ${res.score}% — ${res.status}`,
      );
      await Promise.all([loadProfile(), refreshSession()]);
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Verification failed.');
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-10">
        <div className="h-64 rounded-3xl bg-[#1C1C1F] border-2 border-[#39393E] animate-pulse" />
      </div>
    );
  }

  if (!targetId) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="nb-card rounded-3xl bg-[#1C1C1F] p-8 space-y-4">
          <h1 className="font-display text-2xl font-extrabold text-[#F1F1F1]">Skill Passport</h1>
          <p className="text-sm text-[#B8B8BD]">
            Enter Demo Mode or sign in to view your personal Skill Passport, XP progress, and privacy controls.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => selectDemoMember('demo-aarav')}
              className="nb-btn px-5 py-2.5 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-sm font-extrabold cursor-pointer"
            >
              Enter Demo as Aarav
            </button>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="nb-btn px-5 py-2.5 rounded-xl bg-[#252529] hover:bg-[#39393E]/60 border-[#C5C5C9]/45 text-[#F1F1F1] text-sm font-bold cursor-pointer"
            >
              Sign In / Register
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <div className="nb-card rounded-2xl bg-[#252529] border-[#9E202B] p-6 text-sm font-bold text-[#FCA5A5]">
          {error}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center text-[#85858B] font-semibold">
        Member profile not found.
      </div>
    );
  }

  const { member, isOwner, stats, achievements, offers } = data;
  const quizQuestions = VERIFY_QUESTIONS[verifyCategory] || VERIFY_QUESTIONS.Programming;
  const xpIntoLevel = member.xp % 200;
  const xpPct = Math.min(100, Math.round((xpIntoLevel / 200) * 100));

  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-8">
      {/* Skill Passport Hero Banner */}
      <div className="nb-card-lg rounded-3xl bg-[#141414] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-5">
            <div
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-[#39393E] shadow-[3px_3px_0px_#000000] flex items-center justify-center text-2xl font-extrabold text-[#090909] shrink-0"
              style={{ backgroundColor: member.avatarColor }}
            >
              {member.avatarInitials}
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F1F1F1]">
                  {member.displayName}
                </h1>
                <span className="px-2.5 py-0.5 rounded-xl bg-[#9E202B] border-2 border-[#39393E] font-mono-tabular text-xs text-[#F1F1F1] font-extrabold">
                  Level {member.level} · {member.xp} XP
                </span>
              </div>
              <p className="text-sm text-[#B8B8BD] max-w-2xl leading-relaxed font-medium">{member.bio}</p>
              <div className="text-xs text-[#85858B] flex flex-wrap gap-x-4 gap-y-1 font-semibold">
                <span>Time Zone: {member.timeZone}</span>
                <span>
                  Reliability:{' '}
                  <strong className="font-mono-tabular text-[#C5C5C9] font-extrabold">
                    {member.reliabilityScore}%
                  </strong>
                </span>
                <span>
                  Experience: <strong className="text-[#F1F1F1]">{member.experience || 'Peer Mentor'}</strong>
                </span>
              </div>
            </div>
          </div>

          {isOwner && (
            <div className="flex flex-wrap gap-2.5 self-start">
              <button
                type="button"
                onClick={() => setVerifyOpen(true)}
                className="nb-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#252529] hover:bg-[#39393E]/60 border-[#C5C5C9]/45 text-[#F1F1F1] text-xs font-extrabold whitespace-nowrap cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#B52D38]" />
                Verify a Skill
              </button>
              <Link
                to="/games"
                className="nb-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-xs font-extrabold whitespace-nowrap"
              >
                <Gamepad2 className="w-4 h-4" />
                Earn XP in Game Zone
              </Link>
            </div>
          )}
        </div>

        {/* XP Level Progress Bar */}
        <div className="pt-4 border-t-2 border-[#39393E] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#F1F1F1] font-bold">
              <Sparkles className="w-3.5 h-3.5 text-[#B52D38]" />
              Passport Level {member.level} Progress
            </span>
            <span className="font-mono-tabular font-extrabold text-[#C5C5C9]">
              {xpIntoLevel} / 200 XP to Level {member.level + 1}
            </span>
          </div>
          <div className="h-3 rounded-full bg-[#1C1C1F] border-2 border-[#39393E] overflow-hidden">
            <div
              className="h-full bg-[#9E202B] transition-all"
              style={{ width: `${xpPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Session History Summary & Ratings */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="nb-card p-5 rounded-2xl bg-[#1C1C1F]">
          <div className="text-xs font-bold uppercase tracking-wider text-[#85858B]">Teaching Sessions</div>
          <div className="font-display text-2xl font-extrabold text-[#F1F1F1] font-mono-tabular mt-1">
            {stats.completedTeachingSessions}
          </div>
          <div className="text-[11px] text-[#85858B] mt-1">{stats.teachingHours} hrs mentored</div>
        </div>
        <div className="nb-card p-5 rounded-2xl bg-[#1C1C1F] border-[#9E202B] text-[#F1F1F1]">
          <div className="text-xs font-bold uppercase tracking-wider text-[#B52D38]">Mentor Rating</div>
          <div className="font-display text-2xl font-extrabold text-[#F1F1F1] font-mono-tabular mt-1 flex items-center gap-1.5">
            {stats.reviewCount > 0 ? (
              <>
                <span>{stats.averageRating.toFixed(1)}</span>
                <Star className="w-5 h-5 fill-[#B52D38] text-[#B52D38]" />
              </>
            ) : (
              'New'
            )}
          </div>
          <div className="text-[11px] text-[#C5C5C9] font-semibold mt-1">{stats.reviewCount} verified reviews</div>
        </div>
        <div className="nb-card p-5 rounded-2xl bg-[#1C1C1F]">
          <div className="text-xs font-bold uppercase tracking-wider text-[#85858B]">Learning Sessions</div>
          <div className="font-display text-2xl font-extrabold text-[#F1F1F1] font-mono-tabular mt-1">
            {stats.completedLearningSessions}
          </div>
          <div className="text-[11px] text-[#85858B] mt-1">{stats.learningHours} hrs learned</div>
        </div>
        <div className="nb-card p-5 rounded-2xl bg-[#1C1C1F]">
          <div className="text-xs font-bold uppercase tracking-wider text-[#85858B]">Game Zone Runs</div>
          <div className="font-display text-2xl font-extrabold text-[#B52D38] font-mono-tabular mt-1">
            {stats.gamesPlayed}
          </div>
          <div className="text-[11px] text-[#85858B] mt-1">{member.xp} total XP</div>
        </div>
      </div>

      {/* Teaching Skills + Learning Interests & Privacy */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="nb-card rounded-2xl bg-[#1C1C1F] p-6 space-y-4">
          <h2 className="font-display text-lg font-extrabold text-[#F1F1F1]">
            Teaching Skills &amp; Verification
          </h2>
          {member.teachingSkills.length === 0 ? (
            <p className="text-xs text-[#85858B]">No public teaching skills listed.</p>
          ) : (
            <div className="space-y-3">
              {member.teachingSkills.map((sk) => (
                <div
                  key={sk.skillId}
                  className="flex items-center justify-between gap-3 py-2.5 border-b-2 border-[#39393E] last:border-0"
                >
                  <div>
                    <div className="text-sm font-extrabold text-[#F1F1F1]">{sk.name}</div>
                    <div className="text-xs text-[#85858B] font-medium">
                      {sk.category} · {sk.level}
                    </div>
                  </div>
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    {sk.verificationStatus === 'Verified' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#9E202B] border border-[#39393E] text-[#F1F1F1] font-extrabold">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#C5C5C9]" />
                        Verified ({sk.score}%)
                      </span>
                    ) : (
                      <span className="text-[#85858B]">{sk.verificationStatus}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="nb-card rounded-2xl bg-[#1C1C1F] p-6 space-y-4">
          <h2 className="font-display text-lg font-extrabold text-[#F1F1F1]">Learning Interests</h2>
          {member.learningInterests.length === 0 ? (
            <p className="text-xs text-[#85858B]">No public learning interests listed.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {member.learningInterests.map((interest) => (
                <span
                  key={interest}
                  className="px-3 py-1.5 rounded-xl bg-[#252529] border-2 border-[#39393E] text-xs font-bold text-[#C5C5C9]"
                >
                  {interest}
                </span>
              ))}
            </div>
          )}

          {isOwner && (
            <div className="pt-4 border-t-2 border-[#39393E] space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#F1F1F1]">
                <Lock className="w-3.5 h-3.5 text-[#B52D38]" />
                Public Profile Privacy Controls
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {(
                  [
                    ['bio', 'Biography'],
                    ['teachingSkills', 'Teaching Skills'],
                    ['learningInterests', 'Learning Interests'],
                    ['achievements', 'Achievements'],
                    ['gameStats', 'Game Stats'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => togglePrivacy(key)}
                    className={`px-3 py-2 rounded-xl border-2 text-left flex items-center justify-between transition-colors cursor-pointer ${
                      member.privacy[key]
                        ? 'bg-[#252529] border-[#C5C5C9]/45 text-[#F1F1F1] shadow-[2px_2px_0px_#000000]'
                        : 'bg-[#141414] border-[#39393E] text-[#85858B]'
                    }`}
                  >
                    <span className="font-bold">{label}</span>
                    <span className={`font-extrabold ${member.privacy[key] ? 'text-[#B52D38]' : 'text-[#85858B]'}`}>
                      {member.privacy[key] ? 'Public' : 'Hidden'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Achievements */}
      {achievements.length > 0 && (
        <div className="nb-card rounded-2xl bg-[#1C1C1F] p-6 space-y-4">
          <h2 className="font-display text-lg font-extrabold text-[#F1F1F1]">Skill Passport Achievements</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {achievements.map((a) => (
              <div
                key={a.id}
                className={`p-4 rounded-xl border-2 ${
                  a.earned
                    ? 'bg-[#252529] border-[#9E202B] text-[#F1F1F1] shadow-[3px_3px_0px_#000000]'
                    : 'bg-[#141414] border-[#39393E] opacity-70 text-[#85858B]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className={`text-sm font-extrabold flex items-center gap-2 ${a.earned ? 'text-[#F1F1F1]' : 'text-[#85858B]'}`}>
                    {a.earned ? (
                      <CheckCircle2 className="w-4 h-4 text-[#B52D38]" />
                    ) : (
                      <Award className="w-4 h-4 text-[#85858B]" />
                    )}
                    {a.title}
                  </div>
                  <span className={`text-[11px] font-bold ${a.earned ? 'text-[#FCA5A5]' : 'text-[#85858B]'}`}>
                    {a.earned ? 'Unlocked' : 'Locked'}
                  </span>
                </div>
                <p className={`text-xs mt-1.5 font-medium ${a.earned ? 'text-[#B8B8BD]' : 'text-[#85858B]'}`}>{a.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Member Offers */}
      {offers.length > 0 && (
        <div className="space-y-4">
          <h2 className="font-display text-xl font-extrabold text-[#F1F1F1]">
            Teaching Offers by {member.displayName}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {offers.map((o) => (
              <OfferCard key={o.id} offer={o} />
            ))}
          </div>
        </div>
      )}

      {/* Server-graded Skill Verification Modal */}
      {verifyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090909]/80 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSubmitVerification}
            className="nb-card-lg w-full max-w-lg rounded-2xl bg-[#1C1C1F] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h2 className="font-display text-xl font-extrabold text-[#F1F1F1]">
              Skill Verification Assessment
            </h2>
            <p className="text-xs text-[#85858B]">
              Scores are validated server-side. Score &ge;66% to earn a Verified badge on your
              Skill Passport.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#F1F1F1] mb-1">Skill Name</label>
                <input
                  type="text"
                  required
                  value={verifySkillName}
                  onChange={(e) => setVerifySkillName(e.target.value)}
                  className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-3 py-2 text-xs text-[#F1F1F1] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#F1F1F1] mb-1">Assessment Domain</label>
                <select
                  value={verifyCategory}
                  onChange={(e) => setVerifyCategory(e.target.value)}
                  className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-3 py-2 text-xs text-[#F1F1F1] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
                >
                  <option>Programming</option>
                  <option>Design</option>
                  <option>Music</option>
                </select>
              </div>
            </div>

            <div className="space-y-4 pt-2">
              {quizQuestions.map((item, qIdx) => (
                <div key={qIdx} className="space-y-2">
                  <div className="text-xs font-extrabold text-[#F1F1F1]">
                    {qIdx + 1}. {item.q}
                  </div>
                  <div className="space-y-1.5">
                    {item.options.map((opt, oIdx) => (
                      <label
                        key={oIdx}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border-2 text-xs cursor-pointer ${
                          answers[qIdx] === oIdx
                            ? 'bg-[#9E202B] border-[#C5C5C9]/45 text-[#F1F1F1] font-bold shadow-[2px_2px_0px_#000000]'
                            : 'bg-[#252529] border-[#39393E] text-[#B8B8BD]'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-${qIdx}`}
                          checked={answers[qIdx] === oIdx}
                          onChange={() =>
                            setAnswers((prev) => prev.map((a, i) => (i === qIdx ? oIdx : a)))
                          }
                        />
                        {opt}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVerifyOpen(false)}
                className="px-4 py-2 text-xs font-bold text-[#85858B] hover:text-[#F1F1F1] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="nb-btn px-4 py-2 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-xs font-extrabold cursor-pointer"
              >
                Submit for Grading
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
