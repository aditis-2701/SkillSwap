import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useSkillSwap } from '../context/SkillSwapContext.tsx';
import { ApiClientError } from '../lib/api.ts';

export function AuthModal() {
  const { authModalOpen, setAuthModalOpen, login, register, selectDemoMember } = useSkillSwap();
  const [tab, setTab] = useState<'login' | 'register'>('register');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [bio, setBio] = useState('');
  const [teachingSkill, setTeachingSkill] = useState('');
  const [learningInterest, setLearningInterest] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (tab === 'login') {
        await login(email, password);
      } else {
        await register({
          displayName,
          email,
          password,
          bio,
          teachingSkill,
          learningInterest,
        });
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Unable to complete authentication.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090909]/80 backdrop-blur-xs p-4">
      <div className="nb-card-lg w-full max-w-md rounded-2xl bg-[#1C1C1F] p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display text-xl font-extrabold text-[#F1F1F1]">
            {tab === 'register' ? 'Create SkillSwap Account' : 'Sign In to SkillSwap'}
          </h2>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="p-1.5 rounded-xl bg-[#252529] border-2 border-[#39393E] text-[#C5C5C9] hover:text-[#F1F1F1] hover:bg-[#9E202B]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex gap-1.5 p-1.5 rounded-xl bg-[#141414] border-2 border-[#39393E] mb-5">
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError('');
            }}
            className={`flex-1 py-2 text-xs font-extrabold rounded-lg transition-colors ${
              tab === 'register'
                ? 'bg-[#9E202B] border-2 border-[#39393E] text-[#F1F1F1]'
                : 'text-[#B8B8BD] hover:text-[#F1F1F1]'
            }`}
          >
            Register (+10 Credits)
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError('');
            }}
            className={`flex-1 py-2 text-xs font-extrabold rounded-lg transition-colors ${
              tab === 'login'
                ? 'bg-[#9E202B] border-2 border-[#39393E] text-[#F1F1F1]'
                : 'text-[#B8B8BD] hover:text-[#F1F1F1]'
            }`}
          >
            Sign In
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border-2 border-[#9E202B] bg-[#252529] px-3.5 py-2.5 text-xs font-semibold text-[#FCA5A5]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {tab === 'register' && (
            <div>
              <label className="block text-xs font-bold text-[#F1F1F1] mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Aditi Singh"
                className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-3 py-2 text-sm text-[#F1F1F1] placeholder:text-[#85858B] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#F1F1F1] mb-1">Email Address *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@university.edu"
              className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-3 py-2 text-sm text-[#F1F1F1] placeholder:text-[#85858B] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#F1F1F1] mb-1">Password *</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-3 py-2 text-sm text-[#F1F1F1] placeholder:text-[#85858B] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
            />
          </div>

          {tab === 'register' && (
            <div className="pt-2 border-t-2 border-[#39393E] space-y-3">
              <div className="text-xs font-semibold text-[#85858B]">Optional Onboarding Preferences</div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#B8B8BD] mb-1">Skill You Teach</label>
                  <input
                    type="text"
                    value={teachingSkill}
                    onChange={(e) => setTeachingSkill(e.target.value)}
                    placeholder="e.g. Python"
                    className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-3 py-2 text-xs text-[#F1F1F1] placeholder:text-[#85858B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#B8B8BD] mb-1">Want to Learn</label>
                  <input
                    type="text"
                    value={learningInterest}
                    onChange={(e) => setLearningInterest(e.target.value)}
                    placeholder="e.g. Figma"
                    className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-3 py-2 text-xs text-[#F1F1F1] placeholder:text-[#85858B]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#B8B8BD] mb-1">Short Bio</label>
                <input
                  type="text"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Student, designer, builder..."
                  className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-3 py-2 text-xs text-[#F1F1F1] placeholder:text-[#85858B]"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="nb-btn w-full py-2.5 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] disabled:opacity-50 text-[#F1F1F1] font-extrabold text-sm cursor-pointer"
          >
            {submitting
              ? 'Please wait...'
              : tab === 'register'
                ? 'Create Account & Claim 10 Credits'
                : 'Sign In'}
          </button>
        </form>

        <div className="mt-4 pt-4 border-t-2 border-[#39393E] text-center">
          <button
            type="button"
            onClick={async () => {
              setAuthModalOpen(false);
              await selectDemoMember('demo-aarav');
            }}
            className="text-xs font-bold text-[#C5C5C9] hover:text-[#F1F1F1] hover:underline cursor-pointer"
          >
            Or explore immediately using Fictional Demo Mode
          </button>
        </div>
      </div>
    </div>
  );
}
