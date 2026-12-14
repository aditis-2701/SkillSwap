import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setApiAuthToken, setApiDemoHeader } from '../lib/api.ts';
import type { Member, Namespace } from '../types.ts';

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface SessionState {
  mode: 'guest' | 'demo' | 'live';
  namespace: Namespace;
  member: Member | null;
  demoMembers: Member[];
  unreadNotifications: number;
  loading: boolean;
}

interface SkillSwapContextValue extends SessionState {
  refreshSession: () => Promise<void>;
  selectDemoMember: (memberId: string | null) => Promise<void>;
  resetDemo: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    displayName: string;
    email: string;
    password: string;
    bio?: string;
    teachingSkill?: string;
    learningInterest?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
}

const SkillSwapContext = createContext<SkillSwapContextValue | null>(null);

export function SkillSwapProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<SessionState>({
    mode: 'guest',
    namespace: 'demo',
    member: null,
    demoMembers: [],
    unreadNotifications: 0,
    loading: true,
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const notify = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    if (type === 'success') {
      window.dispatchEvent(new CustomEvent('skillswap:celebrate'));
    }
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const data = await apiRequest<{
        mode: 'guest' | 'demo' | 'live';
        namespace: Namespace;
        member: Member | null;
        demoMembers: Member[];
        unreadNotifications: number;
      }>('/api/session');
      if (data.mode === 'demo' && data.member) {
        setApiAuthToken('');
        setApiDemoHeader(data.member.id);
      } else if (data.mode === 'live' && data.member) {
        setApiDemoHeader('');
      } else {
        setApiAuthToken('');
        setApiDemoHeader('');
      }
      setState({
        mode: data.mode,
        namespace: data.namespace,
        member: data.member,
        demoMembers: data.demoMembers,
        unreadNotifications: data.unreadNotifications,
        loading: false,
      });
    } catch {
      setState((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const selectDemoMember = useCallback(
    async (memberId: string | null) => {
      setApiAuthToken('');
      setApiDemoHeader(memberId || '');
      await apiRequest('/api/demo/select', {
        method: 'POST',
        body: JSON.stringify({ memberId }),
      });
      await refreshSession();
      if (memberId) {
        const picked = state.demoMembers.find((m) => m.id === memberId);
        notify('info', `Switched to Demo Member: ${picked?.displayName || memberId}`);
      } else {
        notify('info', 'Entered Guest Visitor browsing mode.');
      }
    },
    [notify, refreshSession, state.demoMembers],
  );

  const resetDemo = useCallback(async () => {
    setApiAuthToken('');
    setApiDemoHeader('demo-aarav');
    await apiRequest('/api/demo/reset', { method: 'POST' });
    await refreshSession();
    notify('success', 'Demo dataset reset to clean initial assessment state.');
  }, [notify, refreshSession]);

  const login = useCallback(
    async (email: string, password: string) => {
      setApiDemoHeader('');
      const res = await apiRequest<{ member: Member; token?: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (res.token) {
        setApiAuthToken(res.token);
      }
      await refreshSession();
      setAuthModalOpen(false);
      notify('success', 'Signed in successfully.');
    },
    [notify, refreshSession],
  );

  const register = useCallback(
    async (payload: {
      displayName: string;
      email: string;
      password: string;
      bio?: string;
      teachingSkill?: string;
      learningInterest?: string;
    }) => {
      setApiDemoHeader('');
      const res = await apiRequest<{ member: Member; token?: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res.token) {
        setApiAuthToken(res.token);
      }
      await refreshSession();
      setAuthModalOpen(false);
      notify('success', 'Account created — 10 initial learning credits granted.');
    },
    [notify, refreshSession],
  );

  const logout = useCallback(async () => {
    setApiAuthToken('');
    setApiDemoHeader('');
    await apiRequest('/api/auth/logout', { method: 'POST' });
    await refreshSession();
    notify('info', 'Signed out.');
  }, [notify, refreshSession]);

  return (
    <SkillSwapContext.Provider
      value={{
        ...state,
        refreshSession,
        selectDemoMember,
        resetDemo,
        login,
        register,
        logout,
        notify,
        authModalOpen,
        setAuthModalOpen,
      }}
    >
      {children}
      {/* Clean toast stack */}
      <div
        aria-live="polite"
        className="fixed top-20 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-xl border-2 shadow-[4px_4px_0px_#000000] px-4 py-3 text-sm font-medium transition-all ${
              t.type === 'error'
                ? 'bg-[#252529] border-[#B52D38] text-[#FCA5A5]'
                : t.type === 'success'
                  ? 'bg-[#1C1C1F] border-[#9E202B] text-[#F1F1F1]'
                  : 'bg-[#1C1C1F] border-[#39393E] text-[#C5C5C9]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <span>{t.text}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="text-xs font-bold underline shrink-0 text-[#C5C5C9] hover:text-[#F1F1F1] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        ))}
      </div>
    </SkillSwapContext.Provider>
  );
}

export function useSkillSwap() {
  const ctx = useContext(SkillSwapContext);
  if (!ctx) throw new Error('useSkillSwap must be used within SkillSwapProvider');
  return ctx;
}
