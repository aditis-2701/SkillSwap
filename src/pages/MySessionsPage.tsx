import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Star } from 'lucide-react';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { useSkillSwap } from '../context/SkillSwapContext.tsx';
import type { Booking } from '../types.ts';

function getCancelRefundPreview(booking: Booking) {
  const msUntil = new Date(booking.startsAt).getTime() - Date.now();
  const twoHours = 2 * 60 * 60 * 1000;
  if (msUntil >= twoHours) {
    return {
      isEarly: true,
      refund: booking.creditCostSnapshot,
      label: `Early cancellation (>=2h before start): 100% refund (${booking.creditCostSnapshot} cr)`,
    };
  }
  const late = Math.floor(booking.creditCostSnapshot * 0.5);
  return {
    isEarly: false,
    refund: late,
    label: `Late cancellation (<2h before start): 50% rounded down (${late} cr)`,
  };
}

export function MySessionsPage() {
  const { mode, member, refreshSession, selectDemoMember, setAuthModalOpen, notify } = useSkillSwap();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [tab, setTab] = useState<'Booked' | 'Completed' | 'Cancelled'>('Booked');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  // Rating modal state
  const [ratingBooking, setRatingBooking] = useState<Booking | null>(null);
  const [ratingValue, setRatingValue] = useState(5);
  const [ratingComment, setRatingComment] = useState('');

  // Dispute modal state
  const [disputeBooking, setDisputeBooking] = useState<Booking | null>(null);
  const [disputeCategory, setDisputeCategory] = useState('Mentor No-Show');
  const [disputeDesc, setDisputeDesc] = useState('');

  const loadSessions = useCallback(async () => {
    if (!member || mode === 'guest') {
      setBookings([]);
      setError('');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ bookings: Booking[] }>('/api/sessions');
      setBookings(res.bookings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your sessions.');
    } finally {
      setLoading(false);
    }
  }, [member?.id, mode]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleCancel = async (booking: Booking) => {
    setBusyId(booking.id);
    try {
      const res = await apiRequest<{ refundAmount: number; policyApplied: string }>(
        `/api/bookings/${booking.id}/cancel`,
        {
          method: 'POST',
          body: JSON.stringify({
            idempotencyKey: `cancel-${booking.id}-${member?.id}`,
          }),
        },
      );
      notify('success', `Session cancelled. ${res.policyApplied}`);
      await Promise.all([loadSessions(), refreshSession()]);
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Unable to cancel session.');
    } finally {
      setBusyId('');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingBooking) return;
    setBusyId(ratingBooking.id);
    try {
      await apiRequest(`/api/bookings/${ratingBooking.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating: ratingValue, comment: ratingComment }),
      });
      notify('success', 'Review submitted and offer rating updated.');
      setRatingBooking(null);
      setRatingComment('');
      await loadSessions();
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Could not submit review.');
    } finally {
      setBusyId('');
    }
  };

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeBooking) return;
    setBusyId(disputeBooking.id);
    try {
      await apiRequest('/api/disputes', {
        method: 'POST',
        body: JSON.stringify({
          bookingId: disputeBooking.id,
          category: disputeCategory,
          description: disputeDesc,
        }),
      });
      notify('info', 'No-show report submitted to Administrator Review.');
      setDisputeBooking(null);
      setDisputeDesc('');
      await loadSessions();
    } catch (err) {
      notify('error', err instanceof ApiClientError ? err.message : 'Could not file report.');
    } finally {
      setBusyId('');
    }
  };

  if (!member || mode === 'guest') {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="nb-card rounded-3xl bg-[#1C1C1F] p-8 space-y-4">
          <h1 className="font-display text-3xl font-extrabold text-[#F1F1F1]">My Sessions</h1>
          <p className="text-sm text-[#B8B8BD]">
            Enter Demo Mode or sign in to manage upcoming bookings, cancellations, and session ratings.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => selectDemoMember('demo-aarav')}
              className="nb-btn px-5 py-2.5 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-sm font-extrabold cursor-pointer"
            >
              Enter Demo Mode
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

  const filtered = bookings.filter((b) => b.status === tab);
  const activeCount = bookings.filter((b) => b.status === 'Booked').length;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      <div className="nb-card rounded-2xl bg-[#141414] p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-[#F1F1F1]">My Sessions</h1>
          <p className="text-sm text-[#B8B8BD] font-medium mt-1">
            Track your booked learning sessions, cancel under the 2-hour refund policy, and rate completed mentors.
          </p>
        </div>
        <div className="px-3 py-1.5 rounded-xl bg-[#1C1C1F] border-2 border-[#39393E] font-mono-tabular text-xs font-extrabold text-[#C5C5C9]">
          Active bookings: <strong className="text-[#F1F1F1]">{activeCount} / 3</strong>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-[#1C1C1F] border-2 border-[#39393E] shadow-[3px_3px_0px_#000000] w-fit">
        {(['Booked', 'Completed', 'Cancelled'] as const).map((status) => {
          const count = bookings.filter((b) => b.status === status).length;
          const label = status === 'Booked' ? 'Upcoming' : status;
          return (
            <button
              key={status}
              type="button"
              onClick={() => setTab(status)}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                tab === status
                  ? 'bg-[#9E202B] text-[#F1F1F1]'
                  : 'text-[#B8B8BD] hover:bg-[#252529] hover:text-[#F1F1F1]'
              }`}
            >
              {label} ({count})
            </button>
          );
        })}
      </div>

      {error ? (
        <div className="nb-card rounded-2xl bg-[#252529] border-[#9E202B] p-5 text-sm font-bold text-[#FCA5A5]">
          {error}
        </div>
      ) : loading ? (
        <div className="h-44 rounded-2xl bg-[#1C1C1F] border-2 border-[#39393E] animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="nb-card rounded-2xl bg-[#1C1C1F] p-10 text-center space-y-3">
          <div className="text-base font-extrabold text-[#F1F1F1]">
            No {tab === 'Booked' ? 'upcoming' : tab.toLowerCase()} sessions
          </div>
          <p className="text-xs text-[#85858B]">
            {tab === 'Booked'
              ? 'Browse the Skill Marketplace to book your next peer session.'
              : 'Records will appear here as sessions finish or get cancelled.'}
          </p>
          {tab === 'Booked' && (
            <Link
              to="/explore"
              className="nb-btn inline-block px-4 py-2 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-xs font-extrabold"
            >
              Explore Marketplace
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((b) => {
            const preview = b.status === 'Booked' ? getCancelRefundPreview(b) : null;
            return (
              <div
                key={b.id}
                className="nb-card rounded-2xl bg-[#1C1C1F] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#85858B] font-semibold">
                    <span className="px-2 py-0.5 rounded-lg bg-[#252529] border border-[#39393E] font-mono-tabular text-[#C5C5C9] font-extrabold">
                      {b.publicBookingId}
                    </span>
                    <span>{b.offerCategory}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{b.durationMinutes} min</span>
                    <span aria-hidden="true">·</span>
                    <span className="px-2 py-0.5 rounded-lg bg-[#9E202B] border border-[#39393E] font-mono-tabular text-[#F1F1F1] font-extrabold">
                      {b.creditCostSnapshot} credits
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

                  <Link to={`/offers/${b.offerId}`} className="font-display text-lg font-extrabold text-[#F1F1F1] hover:text-[#B52D38] block">
                    {b.offerTitle}
                  </Link>

                  <div className="text-xs text-[#B8B8BD]">
                    Mentor: <span className="text-[#F1F1F1] font-bold">{b.mentorName}</span> · Scheduled:{' '}
                    <span className="font-mono-tabular font-semibold">{new Date(b.startsAt).toLocaleString()}</span>
                  </div>

                  {preview && (
                    <div className={`text-xs font-bold ${preview.isEarly ? 'text-[#C5C5C9]' : 'text-[#FCA5A5]'}`}>
                      {preview.label}
                    </div>
                  )}

                  {b.cancellationReason && b.status === 'Cancelled' && (
                    <div className="text-xs text-[#85858B]">Reason: {b.cancellationReason}</div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {b.status === 'Booked' && (
                    <button
                      type="button"
                      disabled={busyId === b.id}
                      onClick={() => handleCancel(b)}
                      className="nb-btn px-4 py-2 rounded-xl bg-[#252529] hover:bg-[#9E202B] border-[#9E202B] text-[#FCA5A5] hover:text-[#F1F1F1] text-xs font-extrabold whitespace-nowrap cursor-pointer"
                    >
                      {busyId === b.id ? 'Cancelling...' : `Cancel Booking (${preview?.refund ?? 0} cr refund)`}
                    </button>
                  )}

                  {b.status === 'Completed' && !b.hasReview && (
                    <button
                      type="button"
                      onClick={() => {
                        setRatingBooking(b);
                        setRatingValue(5);
                      }}
                      className="nb-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-xs font-extrabold whitespace-nowrap cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5" />
                      Rate Session
                    </button>
                  )}

                  {b.status === 'Completed' && b.hasReview && (
                    <span className="px-2.5 py-1 rounded-xl bg-[#252529] border-2 border-[#39393E] text-xs text-[#F1F1F1] font-extrabold font-mono-tabular">
                      Rated {b.reviewRating}/5 ★
                    </span>
                  )}

                  {(b.status === 'Booked' || b.status === 'Completed') && !b.hasDispute && (
                    <button
                      type="button"
                      onClick={() => setDisputeBooking(b)}
                      className="nb-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#252529] hover:bg-[#39393E]/60 border-[#C5C5C9]/45 text-[#F1F1F1] text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-[#B52D38]" />
                      Report No-Show
                    </button>
                  )}

                  {b.hasDispute && (
                    <span className="px-2.5 py-1 rounded-xl bg-[#252529] border border-[#9E202B] text-xs font-bold text-[#FCA5A5]">
                      Dispute: {b.disputeStatus}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Rating Modal */}
      {ratingBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090909]/80 backdrop-blur-xs p-4">
          <form onSubmit={handleSubmitReview} className="nb-card-lg w-full max-w-md rounded-2xl bg-[#1C1C1F] p-6 space-y-4">
            <h2 className="font-display text-lg font-extrabold text-[#F1F1F1]">Rate Completed Session</h2>
            <div className="text-xs text-[#85858B] font-medium">
              {ratingBooking.offerTitle} · Mentor: {ratingBooking.mentorName}
            </div>

            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRatingValue(star)}
                  className={`px-3 py-2 rounded-xl border-2 font-mono-tabular text-sm font-extrabold cursor-pointer ${
                    ratingValue >= star
                      ? 'bg-[#9E202B] border-[#C5C5C9]/45 text-[#F1F1F1] shadow-[2px_2px_0px_#000000]'
                      : 'bg-[#252529] border-[#39393E] text-[#85858B]'
                  }`}
                >
                  {star} ★
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              placeholder="Optional written feedback for your mentor..."
              className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] p-3 text-sm text-[#F1F1F1] placeholder:text-[#85858B] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRatingBooking(null)}
                className="px-4 py-2 text-xs font-bold text-[#85858B] hover:text-[#F1F1F1] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === ratingBooking.id}
                className="nb-btn px-4 py-2 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-xs font-extrabold cursor-pointer"
              >
                Submit Review
              </button>
            </div>
          </form>
        </div>
      )}

      {/* No-Show Dispute Modal */}
      {disputeBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090909]/80 backdrop-blur-xs p-4">
          <form onSubmit={handleSubmitDispute} className="nb-card-lg w-full max-w-md rounded-2xl bg-[#1C1C1F] p-6 space-y-4">
            <h2 className="font-display text-lg font-extrabold text-[#F1F1F1]">Report No-Show / Issue</h2>
            <p className="text-xs text-[#85858B]">
              Reports enter Administrator Review without automatic credit transfers. Booking:{' '}
              <span className="font-mono-tabular font-bold text-[#F1F1F1]">{disputeBooking.publicBookingId}</span>
            </p>
            <select
              value={disputeCategory}
              onChange={(e) => setDisputeCategory(e.target.value)}
              className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-3 py-2 text-sm text-[#F1F1F1] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
            >
              <option>Mentor No-Show</option>
              <option>Session Cut Short</option>
              <option>Attendance Disputed</option>
            </select>
            <textarea
              required
              rows={3}
              value={disputeDesc}
              onChange={(e) => setDisputeDesc(e.target.value)}
              placeholder="Describe what happened and include meeting timestamps..."
              className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] p-3 text-sm text-[#F1F1F1] placeholder:text-[#85858B] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDisputeBooking(null)} className="px-4 py-2 text-xs font-bold text-[#85858B] hover:text-[#F1F1F1] cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="nb-btn px-4 py-2 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-xs font-extrabold cursor-pointer">
                Submit for Admin Review
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
