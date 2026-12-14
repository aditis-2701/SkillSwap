import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, PauseCircle, PlayCircle, Plus, XCircle } from 'lucide-react';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { useSkillSwap } from '../context/SkillSwapContext.tsx';
import type { Booking, Offer, OfferStatus, SkillLevel } from '../types.ts';

interface MentorDeskData {
  offers: Offer[];
  bookings: Booking[];
  stats: {
    activeOffers: number;
    pausedOffers: number;
    totalBookings: number;
    upcomingSessions: number;
    completedSessions: number;
    totalCreditsEarned: number;
    averageRating: number;
  };
}

function defaultFutureDatetimeLocal(hoursAhead: number) {
  const d = new Date(Date.now() + hoursAhead * 3600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function MentorDeskPage() {
  const { mode, member, refreshSession, selectDemoMember, setAuthModalOpen, notify } = useSkillSwap();
  const [data, setData] = useState<MentorDeskData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  // Create offer form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Programming');
  const [level, setLevel] = useState<SkillLevel>('Beginner');
  const [durationMinutes, setDurationMinutes] = useState<30 | 60>(60);
  const [creditCost, setCreditCost] = useState(3);
  const [slotInputs, setSlotInputs] = useState<string[]>([
    defaultFutureDatetimeLocal(24),
    defaultFutureDatetimeLocal(48),
  ]);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyBookingId, setBusyBookingId] = useState('');
  const [addingSlotOfferId, setAddingSlotOfferId] = useState('');
  const [newSlotValue, setNewSlotValue] = useState(defaultFutureDatetimeLocal(72));

  const loadDesk = useCallback(async () => {
    if (!member || mode === 'guest') {
      setData(null);
      setError('');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<MentorDeskData>('/api/mentor/desk');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Mentor Desk data.');
    } finally {
      setLoading(false);
    }
  }, [member?.id, mode]);

  useEffect(() => {
    loadDesk();
  }, [loadDesk]);

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const validSlots = slotInputs
        .filter(Boolean)
        .map((val) => ({ startsAt: new Date(val).toISOString() }));

      await apiRequest('/api/offers', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          category,
          level,
          durationMinutes,
          creditCost,
          slots: validSlots,
        }),
      });
      notify('success', 'New skill offer published to the marketplace.');
      setTitle('');
      setDescription('');
      setShowCreate(false);
      await loadDesk();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to create offer.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleOfferStatus = async (offerId: string, status: OfferStatus) => {
    try {
      await apiRequest(`/api/offers/${offerId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify('info', `Offer status updated to ${status}.`);
      await loadDesk();
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Unable to update offer.');
    }
  };

  const handleAddSlot = async (offerId: string) => {
    try {
      await apiRequest(`/api/offers/${offerId}/slots`, {
        method: 'POST',
        body: JSON.stringify({ startsAt: new Date(newSlotValue).toISOString() }),
      });
      setAddingSlotOfferId('');
      notify('success', 'Availability slot added.');
      await loadDesk();
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Invalid slot time.');
    }
  };

  const handleCompleteBooking = async (booking: Booking) => {
    setBusyBookingId(booking.id);
    try {
      const res = await apiRequest<{ earnedCredits: number }>(
        `/api/bookings/${booking.id}/complete`,
        {
          method: 'POST',
          body: JSON.stringify({ idempotencyKey: `complete-${booking.id}-${member?.id}` }),
        },
      );
      notify('success', `Session completed! +${res.earnedCredits} credits added to your wallet.`);
      await Promise.all([loadDesk(), refreshSession()]);
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Unable to complete session.');
    } finally {
      setBusyBookingId('');
    }
  };

  const handleMentorCancel = async (booking: Booking) => {
    setBusyBookingId(booking.id);
    try {
      const res = await apiRequest<{ refundAmount: number }>(`/api/bookings/${booking.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({
          reason: 'Mentor unavailable',
          idempotencyKey: `m-cancel-${booking.id}-${member?.id}`,
        }),
      });
      notify('info', `Booking cancelled. Learner received a full ${res.refundAmount} credit refund.`);
      await Promise.all([loadDesk(), refreshSession()]);
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Unable to cancel booking.');
    } finally {
      setBusyBookingId('');
    }
  };

  if (!member || mode === 'guest') {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="nb-card rounded-3xl bg-[#1C1C1F] p-8 space-y-4">
          <h1 className="font-display text-3xl font-extrabold text-[#F1F1F1]">Mentor Desk</h1>
          <p className="text-sm text-[#B8B8BD]">
            Enter Demo Mode or sign in to publish teaching offers, add availability slots, and complete sessions to earn credits.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => selectDemoMember('demo-maya')}
              className="nb-btn px-5 py-2.5 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-sm font-extrabold cursor-pointer"
            >
              Try Mentor Desk as Maya Lin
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

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-8">
      <div className="nb-card rounded-2xl bg-[#141414] p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-[#F1F1F1]">Mentor Desk</h1>
          <p className="text-sm text-[#B8B8BD] font-medium mt-1">
            Manage teaching offers and complete sessions for {member.displayName}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="nb-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-sm font-extrabold whitespace-nowrap self-start cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {showCreate ? 'Close Offer Form' : 'Create New Offer'}
        </button>
      </div>

      {/* Create Offer Form */}
      {showCreate && (
        <form onSubmit={handleCreateOffer} className="nb-card-lg rounded-2xl bg-[#1C1C1F] p-6 space-y-4">
          <h2 className="font-display text-xl font-extrabold text-[#F1F1F1]">Publish Teaching Offer</h2>
          {formError && (
            <div className="rounded-xl border-2 border-[#9E202B] bg-[#252529] px-3.5 py-2.5 text-xs font-bold text-[#FCA5A5]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#F1F1F1] mb-1">Offer Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Async Python & SQLite Transactions"
                className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-3.5 py-2.5 text-sm text-[#F1F1F1] placeholder:text-[#85858B] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-[#F1F1F1] mb-1">Category *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-2.5 py-2.5 text-sm font-medium text-[#F1F1F1] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
                >
                  <option>Programming</option>
                  <option>Design</option>
                  <option>Music</option>
                  <option>Languages</option>
                  <option>Academics</option>
                  <option>Business</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#F1F1F1] mb-1">Level *</label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value as SkillLevel)}
                  className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-2.5 py-2.5 text-sm font-medium text-[#F1F1F1] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
                >
                  <option>Beginner</option>
                  <option>Intermediate</option>
                  <option>Advanced</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#F1F1F1] mb-1">Duration *</label>
                <select
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value) as 30 | 60)}
                  className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-2.5 py-2.5 text-sm font-medium text-[#F1F1F1] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
                >
                  <option value={30}>30 min</option>
                  <option value={60}>60 min</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#F1F1F1] mb-1">Description *</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what learners will build or practice during the session..."
              className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] p-3 text-sm text-[#F1F1F1] placeholder:text-[#85858B] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            <div className="md:col-span-3">
              <label className="block text-xs font-bold text-[#F1F1F1] mb-1">Credit Cost (1–5) *</label>
              <select
                value={creditCost}
                onChange={(e) => setCreditCost(Number(e.target.value))}
                className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-3 py-2.5 text-sm text-[#F1F1F1] font-mono-tabular font-bold focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
              >
                {[1, 2, 3, 4, 5].map((c) => (
                  <option key={c} value={c}>
                    {c} {c === 1 ? 'Credit' : 'Credits'}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-9 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[#F1F1F1]">Future Availability Slots *</label>
                <button
                  type="button"
                  onClick={() => setSlotInputs((prev) => [...prev, defaultFutureDatetimeLocal(72)])}
                  className="text-xs font-extrabold text-[#B52D38] hover:text-[#F1F1F1] hover:underline cursor-pointer"
                >
                  + Add Slot
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {slotInputs.map((val, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="datetime-local"
                      required
                      value={val}
                      onChange={(e) =>
                        setSlotInputs((prev) => prev.map((item, i) => (i === idx ? e.target.value : item)))
                      }
                      className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-3 py-2 text-xs text-[#F1F1F1] font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
                    />
                    {slotInputs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSlotInputs((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-xs font-bold text-[#FCA5A5] hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 text-xs font-bold text-[#85858B] hover:text-[#F1F1F1] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="nb-btn px-5 py-2.5 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-xs font-extrabold cursor-pointer"
            >
              {submitting ? 'Publishing...' : 'Publish Offer'}
            </button>
          </div>
        </form>
      )}

      {error ? (
        <div className="nb-card rounded-2xl bg-[#252529] border-[#9E202B] p-5 text-sm font-bold text-[#FCA5A5]">
          {error}
        </div>
      ) : loading || !data ? (
        <div className="h-48 rounded-2xl bg-[#1C1C1F] border-2 border-[#39393E] animate-pulse" />
      ) : (
        <>
          {/* Mentor Dashboard KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Active Offers', value: data.stats.activeOffers, highlight: false },
              { label: 'Paused Offers', value: data.stats.pausedOffers, highlight: false },
              { label: 'Upcoming', value: data.stats.upcomingSessions, highlight: false },
              { label: 'Completed', value: data.stats.completedSessions, highlight: false },
              { label: 'Credits Earned', value: `${data.stats.totalCreditsEarned} cr`, highlight: true },
              { label: 'Avg Rating', value: data.stats.averageRating > 0 ? `${data.stats.averageRating.toFixed(1)} ★` : '—', highlight: false },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className={`nb-card p-4 rounded-2xl ${kpi.highlight ? 'bg-[#1C1C1F] border-[#9E202B] text-[#F1F1F1]' : 'bg-[#1C1C1F]'}`}
              >
                <div className={`text-[11px] font-bold uppercase tracking-wider ${kpi.highlight ? 'text-[#B52D38]' : 'text-[#85858B]'}`}>
                  {kpi.label}
                </div>
                <div className={`font-display text-2xl font-extrabold font-mono-tabular mt-1 ${kpi.highlight ? 'text-[#F1F1F1]' : 'text-[#C5C5C9]'}`}>
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          {/* Bookings On My Offers (Earliest First) */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-extrabold text-[#F1F1F1]">
                Bookings on Your Offers ({data.bookings.length})
              </h2>
              <span className="text-xs font-semibold text-[#85858B]">Sorted by scheduled start time</span>
            </div>

            {data.bookings.length === 0 ? (
              <div className="nb-card rounded-2xl bg-[#1C1C1F] p-8 text-center text-sm text-[#85858B]">
                No learner bookings on your offers yet.
              </div>
            ) : (
              <div className="space-y-3">
                {data.bookings.map((b) => {
                  const hasStarted = Date.now() >= new Date(b.startsAt).getTime();
                  return (
                    <div
                      key={b.id}
                      className="nb-card rounded-2xl bg-[#1C1C1F] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#85858B] font-semibold">
                          <span className="px-2 py-0.5 rounded-lg bg-[#252529] border border-[#39393E] font-mono-tabular text-[#C5C5C9] font-extrabold">
                            {b.publicBookingId}
                          </span>
                          <span className="text-[#F1F1F1] font-extrabold">{b.learnerName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">{b.durationMinutes} min</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular text-[#B52D38] font-extrabold">
                            +{b.creditCostSnapshot} cr on completion
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-lg border border-[#39393E] font-bold ${
                              b.status === 'Booked'
                                ? 'bg-[#252529] text-[#C5C5C9]'
                                : b.status === 'Completed'
                                  ? 'bg-[#141414] text-[#F1F1F1]'
                                  : 'bg-[#252529] text-[#FCA5A5]'
                            }`}
                          >
                            {b.status}
                          </span>
                        </div>

                        <div className="font-display text-base font-extrabold text-[#F1F1F1]">{b.offerTitle}</div>
                        <div className="text-xs text-[#85858B] font-mono-tabular">
                          {new Date(b.startsAt).toLocaleString()} {hasStarted && b.status === 'Booked' ? ' · Session started (Ready to complete)' : ''}
                        </div>
                      </div>

                      {b.status === 'Booked' && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyBookingId === b.id}
                            onClick={() => handleCompleteBooking(b)}
                            className={`nb-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer ${
                              hasStarted
                                ? 'bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1]'
                                : 'bg-[#252529] hover:bg-[#39393E]/60 border-[#C5C5C9]/45 text-[#F1F1F1]'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark Completed
                          </button>

                          <button
                            type="button"
                            disabled={busyBookingId === b.id}
                            onClick={() => handleMentorCancel(b)}
                            className="nb-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#252529] hover:bg-[#9E202B] border-[#9E202B] text-[#FCA5A5] hover:text-[#F1F1F1] text-xs font-extrabold whitespace-nowrap cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Cancel (100% Refund)
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* My Published Offers */}
          <section className="space-y-4">
            <h2 className="font-display text-xl font-extrabold text-[#F1F1F1]">Your Offers ({data.offers.length})</h2>
            {data.offers.length === 0 ? (
              <div className="nb-card rounded-2xl bg-[#1C1C1F] p-8 text-center text-sm text-[#85858B]">
                You haven&apos;t created any offers yet. Click &ldquo;Create New Offer&rdquo; above to start teaching.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data.offers.map((offer) => (
                  <div key={offer.id} className="nb-card rounded-2xl bg-[#1C1C1F] p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-[#85858B] font-semibold">
                          {offer.category} · {offer.level} · {offer.durationMinutes} min ·{' '}
                          <span className="font-mono-tabular font-extrabold text-[#C5C5C9]">{offer.creditCost} cr</span>
                        </div>
                        <Link to={`/offers/${offer.id}`} className="font-display text-base font-extrabold text-[#F1F1F1] hover:text-[#B52D38] mt-0.5 block">
                          {offer.title}
                        </Link>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-lg border border-[#39393E] text-xs font-extrabold ${
                          offer.status === 'Active'
                            ? 'bg-[#9E202B] text-[#F1F1F1]'
                            : offer.status === 'Paused'
                              ? 'bg-[#252529] text-[#C5C5C9]'
                              : 'bg-[#141414] text-[#85858B]'
                        }`}
                      >
                        {offer.status}
                      </span>
                    </div>

                    <div className="text-xs text-[#85858B] font-medium">
                      Open slots: <span className="font-mono-tabular font-extrabold text-[#F1F1F1]">{offer.openSlotCount}</span> · Rating:{' '}
                      <span className="font-mono-tabular font-extrabold text-[#F1F1F1]">
                        {offer.reviewCount > 0 ? `${offer.averageRating.toFixed(1)} (${offer.reviewCount})` : 'New'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t-2 border-[#39393E]">
                      {offer.status === 'Active' ? (
                        <button
                          type="button"
                          onClick={() => handleToggleOfferStatus(offer.id, 'Paused')}
                          className="nb-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#252529] hover:bg-[#39393E]/60 border-[#C5C5C9]/45 text-xs font-bold text-[#F1F1F1] cursor-pointer"
                        >
                          <PauseCircle className="w-3.5 h-3.5" />
                          Pause
                        </button>
                      ) : offer.status === 'Paused' ? (
                        <button
                          type="button"
                          onClick={() => handleToggleOfferStatus(offer.id, 'Active')}
                          className="nb-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-xs font-extrabold text-[#F1F1F1] cursor-pointer"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />
                          Activate
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => setAddingSlotOfferId(addingSlotOfferId === offer.id ? '' : offer.id)}
                        className="nb-btn px-3 py-1.5 rounded-xl bg-[#252529] hover:bg-[#39393E]/60 border-[#C5C5C9]/45 text-xs font-bold text-[#C5C5C9] cursor-pointer"
                      >
                        + Add Future Slot
                      </button>
                    </div>

                    {addingSlotOfferId === offer.id && (
                      <div className="flex items-center gap-2 pt-2">
                        <input
                          type="datetime-local"
                          value={newSlotValue}
                          onChange={(e) => setNewSlotValue(e.target.value)}
                          className="flex-1 rounded-xl bg-[#141414] border-2 border-[#39393E] px-2.5 py-1.5 text-xs text-[#F1F1F1] font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddSlot(offer.id)}
                          className="nb-btn px-3 py-1.5 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-xs font-extrabold cursor-pointer"
                        >
                          Save Slot
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
