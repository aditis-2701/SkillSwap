import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Loader2,
  MessageSquare,
  Minus,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { LumiCanvas3D, type LumiAnimationState } from './LumiCanvas3D.tsx';
import { useSkillSwap } from '../context/SkillSwapContext.tsx';
import { ApiClientError, apiRequest } from '../lib/api.ts';

interface LumiAction {
  label: string;
  path: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: LumiAction[];
  isError?: boolean;
}

const QUICK_PROMPTS = [
  'Best skills to learn right now?',
  'How do credits & refunds work?',
  'What can I play in Game Zone?',
];

export function LumiAssistant() {
  const { member, mode } = useSkillSwap();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [corner, setCorner] = useState<'right' | 'left'>('right');
  const [walkDirection, setWalkDirection] = useState<-1 | 1>(1);
  const [animState, setAnimState] = useState<LumiAnimationState>('wave');
  const [showGreetingChip, setShowGreetingChip] = useState(true);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'lumi-welcome',
      role: 'assistant',
      text: "Hey! I'm Lumi, your SkillSwap companion. Ask me about mentors, credit rules, or jump straight to a skill arena.",
      actions: [
        { label: 'Explore Skills', path: '/explore' },
        { label: 'Open Game Zone', path: '/games' },
      ],
    },
  ]);

  const animTimerRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const triggerTimedAnim = useCallback((state: LumiAnimationState, durationMs: number) => {
    if (animTimerRef.current !== null) {
      window.clearTimeout(animTimerRef.current);
    }
    setAnimState(state);
    animTimerRef.current = window.setTimeout(() => {
      setAnimState('idle');
      animTimerRef.current = null;
    }, durationMs);
  }, []);

  // Initial welcome wave on first mount
  useEffect(() => {
    const waveTimeout = window.setTimeout(() => {
      setAnimState((curr) => (curr === 'wave' ? 'idle' : curr));
    }, 3200);
    const chipTimeout = window.setTimeout(() => {
      setShowGreetingChip(false);
    }, 6500);

    return () => {
      window.clearTimeout(waveTimeout);
      window.clearTimeout(chipTimeout);
      if (animTimerRef.current !== null) {
        window.clearTimeout(animTimerRef.current);
      }
    };
  }, []);

  // Listen for celebration events across SkillSwap (bookings, completions, XP milestones)
  useEffect(() => {
    const onCelebrate = () => {
      triggerTimedAnim('celebrate', 2800);
    };
    window.addEventListener('skillswap:celebrate', onCelebrate);
    return () => window.removeEventListener('skillswap:celebrate', onCelebrate);
  }, [triggerTimedAnim]);

  useEffect(() => {
    if (open && !minimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, minimized, sending]);

  const handleToggleMascot = () => {
    setShowGreetingChip(false);
    if (minimized) {
      setMinimized(false);
      setOpen(true);
      triggerTimedAnim('interact', 1400);
      return;
    }
    const nextOpen = !open;
    setOpen(nextOpen);
    triggerTimedAnim(nextOpen ? 'interact' : 'wave', nextOpen ? 1500 : 1200);
  };

  const handleSwapCorner = () => {
    const nextCorner = corner === 'right' ? 'left' : 'right';
    setWalkDirection(nextCorner === 'left' ? -1 : 1);
    setCorner(nextCorner);
    triggerTimedAnim('walk', 950);
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const history = messages
      .filter((m) => !m.isError)
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);
    triggerTimedAnim('interact', 1400);

    try {
      const res = await apiRequest<{ reply: string; actions: LumiAction[] }>('/api/lumi/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          currentPath: pathname,
          history,
        }),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          actions: res.actions || [],
        },
      ]);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to reach Lumi right now. Please try again.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: msg,
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const positionClass =
    corner === 'right'
      ? 'bottom-16 right-3 md:bottom-5 md:right-5 items-end'
      : 'bottom-16 left-3 md:bottom-5 md:left-5 items-start';

  if (minimized) {
    return (
      <div
        className={`fixed z-40 flex flex-col transition-all duration-500 ease-out ${positionClass}`}
      >
        <button
          type="button"
          onClick={handleToggleMascot}
          aria-label="Restore Lumi AI companion"
          className="nb-btn inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#1C1C1F] hover:bg-[#252529] text-[#F1F1F1] border-[#39393E] cursor-pointer"
        >
          <span className="w-6 h-6 rounded-lg bg-[#9E202B] border border-[#39393E] flex items-center justify-center">
            <Sparkles className="w-3.5 h-3.5 text-[#F1F1F1]" />
          </span>
          <span className="font-display text-xs font-extrabold text-[#F1F1F1]">Lumi AI</span>
          <MessageSquare className="w-3.5 h-3.5 text-[#C5C5C9]" />
        </button>
      </div>
    );
  }

  return (
    <div
      className={`fixed z-40 flex flex-col gap-2.5 transition-all duration-500 ease-out pointer-events-none ${positionClass}`}
    >
      {/* Interactive Lumi Chat Drawer */}
      {open && (
        <section
          aria-label="Lumi AI Companion Chat"
          className="pointer-events-auto w-[calc(100vw-1.5rem)] sm:w-[372px] max-h-[min(68vh,490px)] flex flex-col rounded-2xl bg-[#1C1C1F] border-2 border-[#39393E] shadow-[6px_6px_0px_#000000] overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#141414] border-b-2 border-[#39393E]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-[#9E202B] border border-[#39393E] flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5 text-[#F1F1F1]" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-xs font-extrabold text-[#F1F1F1] flex items-center gap-1.5 truncate">
                  <span>Lumi</span>
                  <span className="px-1.5 py-0.5 rounded bg-[#252529] border border-[#39393E] text-[10px] font-bold text-[#C5C5C9]">
                    Guide
                  </span>
                </div>
                <p className="text-[11px] text-[#85858B] truncate">
                  {member ? `${member.displayName} · ${member.walletBalance} cr` : mode === 'guest' ? 'Guest mode' : 'SkillSwap helper'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleSwapCorner}
                title={`Walk to ${corner === 'right' ? 'bottom-left' : 'bottom-right'}`}
                aria-label="Move Lumi to opposite corner"
                className="p-1.5 rounded-lg bg-[#252529] hover:bg-[#39393E] text-[#C5C5C9] hover:text-[#F1F1F1] border border-[#39393E] transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setMinimized(true);
                }}
                title="Minimize Lumi"
                aria-label="Minimize Lumi"
                className="p-1.5 rounded-lg bg-[#252529] hover:bg-[#39393E] text-[#C5C5C9] hover:text-[#F1F1F1] border border-[#39393E] transition-colors cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Close chat"
                aria-label="Close Lumi chat"
                className="p-1.5 rounded-lg bg-[#252529] hover:bg-[#9E202B] text-[#C5C5C9] hover:text-[#F1F1F1] border border-[#39393E] transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 bg-[#090909]/80">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#9E202B] text-[#F1F1F1] border border-[#B52D38]'
                      : msg.isError
                        ? 'bg-[#252529] text-[#FCA5A5] border border-[#9E202B]'
                        : 'bg-[#1C1C1F] text-[#F1F1F1] border border-[#39393E]'
                  }`}
                >
                  {msg.text}
                </div>

                {msg.actions && msg.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {msg.actions.map((act) => (
                      <button
                        key={`${msg.id}-${act.path}`}
                        type="button"
                        onClick={() => {
                          navigate(act.path);
                          triggerTimedAnim('interact', 1100);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#252529] hover:bg-[#9E202B] border border-[#39393E] hover:border-[#B52D38] text-[11px] font-semibold text-[#C5C5C9] hover:text-[#F1F1F1] transition-colors cursor-pointer"
                      >
                        <span>{act.label}</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {messages.length <= 1 && (
              <div className="pt-1 flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={sending}
                    onClick={() => void sendMessage(q)}
                    className="px-2.5 py-1 rounded-lg bg-[#1C1C1F] hover:bg-[#252529] border border-[#39393E] text-[11px] font-medium text-[#B8B8BD] hover:text-[#F1F1F1] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-[#B8B8BD] px-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#B52D38]" />
                <span>Lumi is thinking...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 px-3 py-2.5 bg-[#141414] border-t-2 border-[#39393E]"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about mentors, credits, games..."
              maxLength={400}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#252529] border border-[#39393E] text-xs text-[#F1F1F1] placeholder:text-[#85858B] focus:outline-none focus:border-[#9E202B]"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message to Lumi"
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] disabled:opacity-45 text-[#F1F1F1] border border-[#39393E] transition-colors shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </section>
      )}

      {/* Floating 3D Companion Trigger */}
      <div className={`pointer-events-auto flex items-center gap-2 ${corner === 'left' ? 'flex-row-reverse' : ''}`}>
        {!open && showGreetingChip && (
          <button
            type="button"
            onClick={handleToggleMascot}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1C1C1F] border-2 border-[#39393E] shadow-[4px_4px_0px_#000000] text-xs font-semibold text-[#F1F1F1] hover:border-[#9E202B] transition-colors cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-[#B52D38]" />
            <span>Need a skill recommendation?</span>
          </button>
        )}

        <div className="relative group">
          <button
            type="button"
            onClick={handleToggleMascot}
            aria-label={open ? 'Hide Lumi chat' : 'Open Lumi AI companion'}
            aria-expanded={open}
            className={`relative flex items-center justify-center rounded-2xl bg-[#1C1C1F]/95 hover:bg-[#252529] border-2 transition-all duration-200 cursor-pointer shadow-[4px_4px_0px_#000000] ${
              open ? 'border-[#9E202B]' : 'border-[#39393E] hover:border-[#C5C5C9]'
            }`}
            style={{ width: 92, height: 92 }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-1 rounded-xl bg-[radial-gradient(circle_at_50%_42%,rgba(158,32,43,0.28),transparent_72%)]"
            />
            <LumiCanvas3D animationState={animState} walkDirection={walkDirection} size={86} />
            <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-[#9E202B] border border-[#39393E] text-[10px] font-display font-extrabold uppercase tracking-wider text-[#F1F1F1] shadow-[2px_2px_0px_#000000]">
              Lumi
            </span>
          </button>

          {!open && (
            <button
              type="button"
              onClick={() => setMinimized(true)}
              aria-label="Minimize Lumi widget"
              title="Minimize Lumi"
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#252529] hover:bg-[#9E202B] border border-[#39393E] text-[#C5C5C9] hover:text-[#F1F1F1] flex items-center justify-center transition-opacity cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
