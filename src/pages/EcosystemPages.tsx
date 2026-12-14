import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Heart, MessageSquare, Send, Shield } from 'lucide-react';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { useSkillSwap } from '../context/SkillSwapContext.tsx';
import { OfferCard } from '../components/OfferCard.tsx';
import type {
  ChatMessage,
  ConversationSummary,
  DisputeItem,
  Member,
  NotificationItem,
  Offer,
  ProjectItem,
  QuestItem,
} from '../types.ts';

// 1. SKILL MATCHMAKER
export function MatchmakerPage() {
  const { mode, member, selectDemoMember } = useSkillSwap();
  const [matches, setMatches] = useState<
    Array<{
      member: Member;
      theyCanTeachYou: string[];
      youCanTeachThem: string[];
      matchScore: number;
      suggestedOffers: Offer[];
    }>
  >([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!member || mode === 'guest') {
      setMatches([]);
      setError('');
      return;
    }
    let active = true;
    setError('');
    apiRequest<{ matches: typeof matches }>('/api/matchmaker')
      .then((res) => {
        if (active) setMatches(res.matches || []);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load matches.');
      });
    return () => {
      active = false;
    };
  }, [member?.id, mode]);

  if (!member || mode === 'guest') {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="nb-card rounded-3xl bg-[#F7F8FA] p-8 space-y-4">
          <h1 className="font-display text-3xl font-extrabold text-[#1D1F24]">Skill Matchmaker</h1>
          <p className="text-sm text-[#4E5563]">Enter Demo Mode or sign in to discover complementary peer mentors.</p>
          <button
            type="button"
            onClick={() => selectDemoMember('demo-aarav')}
            className="nb-btn px-5 py-2.5 rounded-xl bg-[#8B1A22] hover:bg-[#6F131A] text-[#F7F8FA] text-sm font-extrabold"
          >
            Enter Demo Mode
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      <div className="nb-card rounded-2xl bg-[#DCE0E6] p-6">
        <h1 className="font-display text-3xl font-extrabold text-[#1D1F24]">Skill Matchmaker</h1>
        <p className="text-sm text-[#3D424D] font-medium mt-1">
          Peers with complementary teaching &amp; learning goals. All booked sessions still use standard credit transactions.
        </p>
      </div>

      {error && (
        <div className="nb-card rounded-2xl bg-[#FDE8EA] p-4 text-sm font-bold text-[#8B1A22]">{error}</div>
      )}

      <div className="space-y-6">
        {matches.map((m) => (
          <div key={m.member.id} className="nb-card rounded-2xl bg-[#F7F8FA] p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div
                  className="w-12 h-12 rounded-xl border-2 border-[#1D1F24] shadow-[2px_2px_0px_#1D1F24] flex items-center justify-center text-sm font-extrabold text-[#1D1F24]"
                  style={{ backgroundColor: m.member.avatarColor }}
                >
                  {m.member.avatarInitials}
                </div>
                <div>
                  <Link to={`/members/${m.member.id}`} className="font-display text-lg font-extrabold text-[#1D1F24] hover:text-[#8B1A22]">
                    {m.member.displayName}
                  </Link>
                  <div className="text-xs text-[#4E5563] font-mono-tabular font-bold">
                    Compatibility:{' '}
                    <span className="px-2 py-0.5 rounded-lg bg-[#8B1A22] border border-[#1D1F24] text-[#F7F8FA] font-extrabold">
                      {m.matchScore}%
                    </span>
                  </div>
                </div>
              </div>
              <Link
                to={`/members/${m.member.id}`}
                className="nb-btn px-4 py-2 rounded-xl bg-[#DCE0E6] text-xs font-extrabold text-[#1D1F24] self-start"
              >
                View Skill Passport
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-[#DCE0E6] border-2 border-[#1D1F24]">
                <div className="text-[#4E5563] font-bold mb-1">They can teach you</div>
                <div className="text-[#1D1F24] font-extrabold">
                  {m.theyCanTeachYou.length ? m.theyCanTeachYou.join(' · ') : m.member.teachingSkills.map((s) => s.name).join(' · ')}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#23262D] border-2 border-[#1D1F24]">
                <div className="text-[#FCA5A5] font-bold mb-1">You can teach them</div>
                <div className="text-[#F7F8FA] font-extrabold">
                  {m.youCanTeachThem.length ? m.youCanTeachThem.join(' · ') : m.member.learningInterests.join(' · ')}
                </div>
              </div>
            </div>

            {m.suggestedOffers.length > 0 && (
              <div className="pt-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#4E5563] mb-3">Available Credit Offers</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {m.suggestedOffers.slice(0, 3).map((off) => (
                    <OfferCard key={off.id} offer={off} />
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// 2. LEARNING QUESTS
export function QuestsPage() {
  const { member, mode, notify } = useSkillSwap();
  const [quests, setQuests] = useState<QuestItem[]>([]);
  const [error, setError] = useState('');

  const loadQuests = useCallback(async () => {
    setError('');
    try {
      const res = await apiRequest<{ quests: QuestItem[] }>('/api/quests');
      setQuests(res.quests || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load learning quests.');
    }
  }, []);

  useEffect(() => {
    loadQuests();
  }, [loadQuests, member?.id]);

  const toggleStage = async (questId: string, stageId: string) => {
    if (!member || mode === 'guest') {
      notify('info', 'Enter Demo Mode or sign in to save quest milestone progress.');
      return;
    }
    try {
      const res = await apiRequest<{ quests: QuestItem[] }>(`/api/quests/${questId}/stages/${stageId}/toggle`, {
        method: 'POST',
      });
      setQuests(res.quests || []);
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Unable to update quest stage.');
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      <div className="nb-card rounded-2xl bg-[#DCE0E6] p-6">
        <h1 className="font-display text-3xl font-extrabold text-[#1D1F24]">Learning Quests</h1>
        <p className="text-sm text-[#3D424D] font-medium mt-1">
          Structured learning journeys linking Marketplace mentor sessions and Game Zone challenges.
        </p>
      </div>

      {error && (
        <div className="nb-card rounded-2xl bg-[#FDE8EA] p-4 text-sm font-bold text-[#8B1A22]">{error}</div>
      )}

      <div className="space-y-6">
        {quests.map((q) => {
          const done = q.stages.filter((s) => s.completed).length;
          return (
            <div key={q.id} className="nb-card rounded-2xl bg-[#F7F8FA] p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#8B1A22]">
                    {q.category} · {q.difficulty}
                  </div>
                  <h2 className="font-display text-xl font-extrabold text-[#1D1F24]">{q.title}</h2>
                </div>
                <div className="px-3 py-1 rounded-xl bg-[#23262D] border-2 border-[#1D1F24] font-mono-tabular text-xs font-extrabold text-[#F7F8FA]">
                  {done} / {q.stages.length} stages completed
                </div>
              </div>
              <p className="text-sm text-[#3D424D]">{q.description}</p>

              <div className="space-y-2.5 pt-2">
                {q.stages.map((st) => (
                  <div
                    key={st.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#EAECEF] border-2 border-[#1D1F24]"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleStage(q.id, st.id)}
                        className={`mt-0.5 w-6 h-6 rounded-lg border-2 border-[#1D1F24] flex items-center justify-center shrink-0 ${
                          st.completed ? 'bg-[#8B1A22] text-[#F7F8FA]' : 'bg-white text-transparent'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                      <div>
                        <div className={`text-sm font-extrabold ${st.completed ? 'text-[#8B1A22] line-through' : 'text-[#1D1F24]'}`}>
                          {st.position}. {st.title}
                        </div>
                        <div className="text-xs text-[#4E5563] font-medium">{st.description}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-xs font-extrabold shrink-0 pl-9 sm:pl-0">
                      <Link to={`/explore?category=${st.recommendedCategory}`} className="text-[#8B1A22] hover:underline inline-flex items-center gap-1">
                        Find Mentor <ArrowRight className="w-3 h-3" />
                      </Link>
                      <Link to="/games" className="px-2.5 py-1 rounded-lg bg-[#23262D] border border-[#1D1F24] text-[#F7F8FA]">
                        Practice Game
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 3. PROJECT ARENA
export function ProjectsPage() {
  const { member, mode, namespace, notify } = useSkillSwap();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [error, setError] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Programming');
  const [skillsUsed, setSkillsUsed] = useState('TypeScript, React');
  const [externalUrl, setExternalUrl] = useState('');
  const [commentText, setCommentText] = useState<Record<string, string>>({});

  const loadProjects = useCallback(async () => {
    setError('');
    try {
      const res = await apiRequest<{ projects: ProjectItem[] }>('/api/projects');
      setProjects(res.projects || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load projects.');
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects, namespace, member?.id]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/projects', {
        method: 'POST',
        body: JSON.stringify({ title, description, category, skillsUsed, externalUrl }),
      });
      setTitle('');
      setDescription('');
      setExternalUrl('');
      setShowNew(false);
      notify('success', 'Project published to Project Arena.');
      await loadProjects();
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Unable to publish project.');
    }
  };

  const handleLike = async (projectId: string) => {
    if (!member || mode === 'guest') {
      notify('info', 'Enter Demo Mode or sign in to like projects.');
      return;
    }
    try {
      await apiRequest(`/api/projects/${projectId}/like`, { method: 'POST' });
      await loadProjects();
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Unable to update project like.');
    }
  };

  const handleComment = async (projectId: string) => {
    const body = (commentText[projectId] || '').trim();
    if (!body) return;
    try {
      await apiRequest(`/api/projects/${projectId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      });
      setCommentText((prev) => ({ ...prev, [projectId]: '' }));
      await loadProjects();
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Unable to post comment.');
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      <div className="nb-card rounded-2xl bg-[#DCE0E6] p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-[#1D1F24]">Project Arena</h1>
          <p className="text-sm text-[#3D424D] font-medium mt-1">Showcase builds created from your peer sessions and get feedback.</p>
        </div>
        {member && (
          <button
            type="button"
            onClick={() => setShowNew((v) => !v)}
            className="nb-btn px-4 py-2 rounded-xl bg-[#8B1A22] hover:bg-[#6F131A] text-[#F7F8FA] text-xs font-extrabold self-start"
          >
            {showNew ? 'Cancel' : 'Publish Project'}
          </button>
        )}
      </div>

      {showNew && (
        <form onSubmit={handlePublish} className="nb-card-lg rounded-2xl bg-[#F7F8FA] p-6 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Project title"
              className="rounded-xl bg-white border-2 border-[#1D1F24] px-3 py-2 text-sm text-[#1D1F24] placeholder:text-[#4E5563]/60 focus:outline-none focus:ring-2 focus:ring-[#8B1A22]"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl bg-white border-2 border-[#1D1F24] px-3 py-2 text-sm text-[#1D1F24] focus:outline-none focus:ring-2 focus:ring-[#8B1A22]"
            >
              <option>Programming</option>
              <option>Design</option>
              <option>Music</option>
              <option>Business</option>
            </select>
          </div>
          <textarea
            required
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what you built..."
            className="w-full rounded-xl bg-white border-2 border-[#1D1F24] p-3 text-sm text-[#1D1F24] placeholder:text-[#4E5563]/60 focus:outline-none focus:ring-2 focus:ring-[#8B1A22]"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              value={skillsUsed}
              onChange={(e) => setSkillsUsed(e.target.value)}
              placeholder="Skills used (comma-separated)"
              className="rounded-xl bg-white border-2 border-[#1D1F24] px-3 py-2 text-xs text-[#1D1F24] placeholder:text-[#4E5563]/60 focus:outline-none focus:ring-2 focus:ring-[#8B1A22]"
            />
            <input
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder="https://github.com/..."
              className="rounded-xl bg-white border-2 border-[#1D1F24] px-3 py-2 text-xs text-[#1D1F24] placeholder:text-[#4E5563]/60 focus:outline-none focus:ring-2 focus:ring-[#8B1A22]"
            />
          </div>
          <button type="submit" className="nb-btn px-4 py-2 rounded-xl bg-[#8B1A22] hover:bg-[#6F131A] text-[#F7F8FA] text-xs font-extrabold">
            Submit Project
          </button>
        </form>
      )}

      {error && (
        <div className="nb-card rounded-2xl bg-[#FDE8EA] p-4 text-sm font-bold text-[#8B1A22]">{error}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {projects.map((p) => (
          <div key={p.id} className="nb-card rounded-2xl bg-[#F7F8FA] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="text-xs text-[#4E5563] font-semibold">
                <span className="px-2 py-0.5 rounded-lg bg-[#DCE0E6] border border-[#1D1F24] text-[#1D1F24] font-extrabold mr-1.5">
                  {p.category}
                </span>
                by{' '}
                <Link to={`/members/${p.creatorId}`} className="text-[#1D1F24] font-extrabold hover:text-[#8B1A22]">
                  {p.creatorName}
                </Link>
              </div>
              <h2 className="font-display text-lg font-extrabold text-[#1D1F24]">{p.title}</h2>
              <p className="text-xs text-[#3D424D] leading-relaxed">{p.description}</p>
              <div className="text-[11px] text-[#8B1A22] font-mono-tabular font-bold">
                {p.skillsUsed.join(' · ')}
              </div>
            </div>

            <div className="space-y-3 pt-3 border-t-2 border-[#1D1F24]/10">
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => handleLike(p.id)}
                  className={`inline-flex items-center gap-1.5 font-extrabold ${p.likedByMe ? 'text-[#8B1A22]' : 'text-[#4E5563] hover:text-[#1D1F24]'}`}
                >
                  <Heart className={`w-4 h-4 ${p.likedByMe ? 'fill-[#8B1A22] text-[#8B1A22]' : ''}`} />
                  <span className="font-mono-tabular">{p.likesCount}</span>
                </button>
                {p.externalUrl && (
                  <a
                    href={p.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#8B1A22] font-extrabold hover:underline"
                  >
                    View Repository
                  </a>
                )}
              </div>

              {p.comments.length > 0 && (
                <div className="space-y-1.5 text-xs bg-[#EAECEF] border border-[#1D1F24]/20 rounded-xl p-2.5">
                  {p.comments.map((c) => (
                    <div key={c.id}>
                      <span className="font-extrabold text-[#1D1F24]">{c.authorName}: </span>
                      <span className="text-[#3D424D]">{c.body}</span>
                    </div>
                  ))}
                </div>
              )}

              {member && (
                <div className="flex gap-2">
                  <input
                    value={commentText[p.id] || ''}
                    onChange={(e) => setCommentText((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    placeholder="Add feedback..."
                    className="flex-1 rounded-xl bg-white border-2 border-[#1D1F24] px-2.5 py-1.5 text-xs text-[#1D1F24] placeholder:text-[#4E5563]/60 focus:outline-none focus:ring-2 focus:ring-[#8B1A22]"
                  />
                  <button
                    type="button"
                    onClick={() => handleComment(p.id)}
                    className="nb-btn px-3 py-1.5 rounded-xl bg-[#23262D] hover:bg-[#1D1F24] text-xs font-extrabold text-[#F7F8FA]"
                  >
                    Post
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 4. IN-APP MESSAGING
export function MessagesPage() {
  const { member, mode, namespace, selectDemoMember, notify } = useSkillSwap();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [activeConvId, setActiveConvId] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');

  const loadConversations = useCallback(async () => {
    if (!member || mode === 'guest') {
      setConversations([]);
      setMembers([]);
      setError('');
      return;
    }
    setError('');
    try {
      const [cRes, mRes] = await Promise.all([
        apiRequest<{ conversations: ConversationSummary[] }>('/api/messages/conversations'),
        apiRequest<{ members: Member[] }>('/api/members'),
      ]);
      setConversations(cRes.conversations || []);
      setMembers((mRes.members || []).filter((m) => m.id !== member.id));
      if (!activeConvId && cRes.conversations.length > 0) {
        setActiveConvId(cRes.conversations[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load conversations.');
    }
  }, [member?.id, mode, activeConvId]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations, namespace]);

  useEffect(() => {
    if (!activeConvId || !member) return;
    let active = true;
    apiRequest<{ messages: ChatMessage[] }>(`/api/messages/conversations/${activeConvId}`)
      .then((res) => {
        if (active) setMessages(res.messages || []);
      })
      .catch((err) => {
        if (active) notify('error', err instanceof ApiClientError ? err.message : 'Unable to load messages.');
      });
    return () => {
      active = false;
    };
  }, [activeConvId, member?.id, notify]);

  const startConversation = async (targetMemberId: string) => {
    try {
      const res = await apiRequest<{ conversationId: string }>('/api/messages/conversations', {
        method: 'POST',
        body: JSON.stringify({ targetMemberId }),
      });
      setActiveConvId(res.conversationId);
      await loadConversations();
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Unable to start conversation.');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || !activeConvId) return;
    try {
      const res = await apiRequest<{ message: ChatMessage }>(`/api/messages/conversations/${activeConvId}`, {
        method: 'POST',
        body: JSON.stringify({ body: draft }),
      });
      setMessages((prev) => [...prev, res.message]);
      setDraft('');
      await loadConversations();
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Unable to send message.');
    }
  };

  if (!member || mode === 'guest') {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="nb-card rounded-3xl bg-[#F7F8FA] p-8 space-y-4">
          <h1 className="font-display text-3xl font-extrabold text-[#1D1F24]">In-App Messages</h1>
          <p className="text-sm text-[#4E5563]">Enter Demo Mode or sign in to chat privately with your mentors and learners.</p>
          <button
            type="button"
            onClick={() => selectDemoMember('demo-aarav')}
            className="nb-btn px-5 py-2.5 rounded-xl bg-[#8B1A22] hover:bg-[#6F131A] text-[#F7F8FA] text-sm font-extrabold"
          >
            Enter Demo Mode
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      <div className="nb-card rounded-2xl bg-[#DCE0E6] p-6">
        <h1 className="font-display text-3xl font-extrabold text-[#1D1F24]">In-App Chat</h1>
        <p className="text-xs text-[#3D424D] font-medium mt-1">Participant-scoped private messaging between SkillSwap peers.</p>
      </div>

      {error && (
        <div className="nb-card rounded-2xl bg-[#FDE8EA] p-4 text-sm font-bold text-[#8B1A22]">{error}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 min-h-[460px]">
        <div className="md:col-span-4 nb-card rounded-2xl bg-[#F7F8FA] p-4 space-y-4">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#4E5563]">Conversations</div>
          <div className="space-y-2">
            {conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveConvId(c.id)}
                className={`w-full p-3 rounded-xl text-left border-2 border-[#1D1F24] transition-all ${
                  activeConvId === c.id
                    ? 'bg-[#23262D] text-[#F7F8FA] shadow-[2px_2px_0px_#1D1F24]'
                    : 'bg-[#EAECEF] text-[#1D1F24] hover:bg-[#DCE0E6]'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span>{c.otherMemberName}</span>
                  {c.unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-[#8B1A22] text-[#F7F8FA] font-mono-tabular">
                      {c.unreadCount} new
                    </span>
                  )}
                </div>
                <div className={`text-xs truncate mt-1 ${activeConvId === c.id ? 'text-[#DCE0E6]' : 'text-[#4E5563]'}`}>
                  {c.lastMessage || 'No messages yet'}
                </div>
              </button>
            ))}
          </div>

          <div className="pt-3 border-t-2 border-[#1D1F24]/10 space-y-2">
            <div className="text-xs font-bold text-[#4E5563]">Start chat with member</div>
            <div className="flex flex-wrap gap-1.5">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => startConversation(m.id)}
                  className="px-2.5 py-1 rounded-lg bg-[#DCE0E6] hover:bg-[#8B1A22] hover:text-[#F7F8FA] border border-[#1D1F24] text-xs font-bold text-[#1D1F24] transition-colors"
                >
                  {m.displayName.split(' ')[0]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="md:col-span-8 nb-card rounded-2xl bg-[#F7F8FA] p-5 flex flex-col justify-between">
          {!activeConvId ? (
            <div className="flex-1 flex items-center justify-center text-sm text-[#4E5563] font-semibold gap-2">
              <MessageSquare className="w-4 h-4" />
              Select a conversation or start a new chat.
            </div>
          ) : (
            <>
              <div className="space-y-3 overflow-y-auto max-h-[360px] pr-1">
                {messages.map((msg) => {
                  const mine = msg.senderId === member.id;
                  return (
                    <div key={msg.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                      <div className="text-[11px] text-[#4E5563] font-semibold mb-1">
                        {msg.senderName} · {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                      <div
                        className={`max-w-[80%] rounded-2xl border-2 border-[#1D1F24] px-4 py-2.5 text-sm ${
                          mine
                            ? 'bg-[#8B1A22] text-[#F7F8FA] font-medium shadow-[2px_2px_0px_#1D1F24]'
                            : 'bg-[#DCE0E6] text-[#1D1F24]'
                        }`}
                      >
                        {msg.body}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleSend} className="pt-4 mt-4 border-t-2 border-[#1D1F24]/10 flex gap-2">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 rounded-xl bg-white border-2 border-[#1D1F24] px-3.5 py-2.5 text-sm text-[#1D1F24] placeholder:text-[#4E5563]/60 focus:outline-none focus:ring-2 focus:ring-[#8B1A22]"
                />
                <button
                  type="submit"
                  className="nb-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#8B1A22] hover:bg-[#6F131A] text-[#F7F8FA] text-xs font-extrabold"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// 5. NOTIFICATIONS
export function NotificationsPage() {
  const { member, mode, refreshSession, selectDemoMember, setAuthModalOpen, notify } = useSkillSwap();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!member || mode === 'guest') {
      setItems([]);
      setError('');
      return;
    }
    setError('');
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/notifications');
      setItems(res.notifications || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    }
  }, [member?.id, mode]);

  useEffect(() => {
    load();
  }, [load]);

  const markAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      await Promise.all([load(), refreshSession()]);
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Unable to mark notifications read.');
    }
  };

  if (!member || mode === 'guest') {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="nb-card rounded-3xl bg-[#F7F8FA] p-8 space-y-4">
          <h1 className="font-display text-3xl font-extrabold text-[#1D1F24]">Notifications</h1>
          <p className="text-sm text-[#4E5563]">
            Enter Demo Mode or sign in to view session confirmations, credit alerts, and peer messages.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => selectDemoMember('demo-aarav')}
              className="nb-btn px-5 py-2.5 rounded-xl bg-[#8B1A22] hover:bg-[#6F131A] text-[#F7F8FA] text-sm font-extrabold cursor-pointer"
            >
              Enter Demo Mode
            </button>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="nb-btn px-5 py-2.5 rounded-xl bg-[#DCE0E6] text-[#1D1F24] text-sm font-bold cursor-pointer"
            >
              Sign In / Register
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      <div className="nb-card rounded-2xl bg-[#DCE0E6] p-6 flex items-center justify-between gap-4">
        <h1 className="font-display text-3xl font-extrabold text-[#1D1F24]">Notifications</h1>
        {items.length > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            className="nb-btn px-3.5 py-1.5 rounded-xl bg-[#8B1A22] hover:bg-[#6F131A] text-xs font-extrabold text-[#F7F8FA]"
          >
            Mark All Read
          </button>
        )}
      </div>

      {error ? (
        <div className="nb-card rounded-2xl bg-[#FDE8EA] p-6 text-sm font-bold text-[#8B1A22]">{error}</div>
      ) : items.length === 0 ? (
        <div className="nb-card rounded-2xl bg-[#F7F8FA] p-8 text-center text-sm text-[#4E5563]">
          No notifications yet.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n.id}
              className={`nb-card rounded-2xl p-4 flex items-start justify-between gap-4 ${
                n.readAt ? 'bg-[#F7F8FA]' : 'bg-[#23262D] text-[#EAECEF]'
              }`}
            >
              <div className="space-y-1">
                <div className={`text-xs font-extrabold uppercase tracking-wider ${n.readAt ? 'text-[#8B1A22]' : 'text-[#FCA5A5]'}`}>
                  {n.type.replace(/_/g, ' ')}
                </div>
                <div className={`text-sm font-bold ${n.readAt ? 'text-[#1D1F24]' : 'text-[#F7F8FA]'}`}>{n.message}</div>
              </div>
              <div className={`font-mono-tabular text-[11px] font-semibold shrink-0 ${n.readAt ? 'text-[#4E5563]' : 'text-[#DCE0E6]'}`}>
                {new Date(n.createdAt).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// 6. ADMIN MODERATION & NO-SHOW DISPUTES
export function AdminPage() {
  const { member, notify, refreshSession } = useSkillSwap();
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await apiRequest<{ disputes: DisputeItem[] }>('/api/admin/disputes');
      setDisputes(res.disputes);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Admin access required.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, member?.id]);

  const handleResolve = async (disputeId: string, outcome: 'refund_learner' | 'pay_mentor' | 'reject') => {
    try {
      await apiRequest(`/api/admin/disputes/${disputeId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ outcome, adminNotes: notes[disputeId] || 'Reviewed by platform admin' }),
      });
      notify('success', 'Dispute resolved and audited.');
      await Promise.all([load(), refreshSession()]);
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Resolution failed.');
    }
  };

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      <div className="nb-card rounded-2xl bg-[#DCE0E6] p-6 flex items-center gap-3">
        <div className="p-2.5 rounded-xl bg-[#8B1A22] border-2 border-[#1D1F24]">
          <Shield className="w-6 h-6 text-[#F7F8FA]" />
        </div>
        <div>
          <h1 className="font-display text-3xl font-extrabold text-[#1D1F24]">Administration &amp; No-Show Review</h1>
          <p className="text-xs text-[#3D424D] font-medium">Protected moderation console. Switch to Rohan (Admin) in Demo Mode to review disputes.</p>
        </div>
      </div>

      {error ? (
        <div className="nb-card rounded-2xl bg-[#FDE8EA] p-6 text-sm font-bold text-[#8B1A22]">{error}</div>
      ) : disputes.length === 0 ? (
        <div className="nb-card rounded-2xl bg-[#F7F8FA] p-8 text-center text-sm text-[#4E5563]">
          No open or historical no-show disputes in this workspace.
        </div>
      ) : (
        <div className="space-y-4">
          {disputes.map((d) => (
            <div key={d.id} className="nb-card rounded-2xl bg-[#F7F8FA] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4E5563]">
                <span>
                  <strong className="font-mono-tabular px-2 py-0.5 rounded bg-[#DCE0E6] border border-[#1D1F24] text-[#1D1F24] mr-1.5">
                    {d.publicBookingId}
                  </strong>
                  {d.category} · {d.offerTitle}
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-[#23262D] border border-[#1D1F24] font-extrabold text-[#F7F8FA]">
                  Status: {d.status}
                </span>
              </div>
              <div className="text-xs text-[#3D424D] font-medium">
                Reporter: <strong className="text-[#1D1F24]">{d.reporterName}</strong> · Learner:{' '}
                <strong className="text-[#1D1F24]">{d.learnerName}</strong> · Mentor:{' '}
                <strong className="text-[#1D1F24]">{d.mentorName}</strong> · Stake:{' '}
                <span className="font-mono-tabular font-extrabold text-[#8B1A22]">{d.creditCostSnapshot} cr</span>
              </div>
              <p className="text-sm text-[#1D1F24] bg-[#EAECEF] rounded-xl p-3 border-2 border-[#1D1F24]/20">{d.description}</p>

              {d.status === 'Open' || d.status === 'Under Review' ? (
                <div className="space-y-2 pt-2">
                  <input
                    value={notes[d.id] || ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [d.id]: e.target.value }))}
                    placeholder="Admin review notes..."
                    className="w-full rounded-xl bg-white border-2 border-[#1D1F24] px-3 py-2 text-xs text-[#1D1F24] placeholder:text-[#4E5563]/60 focus:outline-none focus:ring-2 focus:ring-[#8B1A22]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleResolve(d.id, 'refund_learner')}
                      className="nb-btn px-3.5 py-2 rounded-xl bg-[#DCE0E6] text-[#1D1F24] text-xs font-extrabold"
                    >
                      Refund Learner ({d.creditCostSnapshot} cr)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolve(d.id, 'pay_mentor')}
                      className="nb-btn px-3.5 py-2 rounded-xl bg-[#23262D] text-[#F7F8FA] text-xs font-extrabold"
                    >
                      Release to Mentor ({d.creditCostSnapshot} cr)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolve(d.id, 'reject')}
                      className="nb-btn px-3.5 py-2 rounded-xl bg-[#FDE8EA] text-[#8B1A22] text-xs font-extrabold"
                    >
                      Reject Dispute
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-[#4E5563]">
                  Resolution: <strong className="text-[#1D1F24]">{d.resolution}</strong> · Notes: {d.adminNotes}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
