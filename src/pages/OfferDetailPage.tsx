import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, CheckCircle2, Clock, Flag, ShieldCheck, Star } from 'lucide-react';
import { apiRequest, ApiClientError } from '../lib/api.ts';
import { useSkillSwap } from '../context/SkillSwapContext.tsx';
import { getOfferArtwork } from '../data/assets.ts';
import type { AvailabilitySlot, Booking, Member, Offer, Review } from '../types.ts';

function formatSlotTime(iso: string, timeZone?: string) {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone }),
    time: d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone }),
  };
}

export function OfferDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { mode, member, namespace, refreshSession, selectDemoMember, setAuthModalOpen, notify } = useSkillSwap();

  const [offer, setOffer] = useState<Offer | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [mentor, setMentor] = useState<Member | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState<{
    booking: Booking;
    updatedBalance: number;
  } | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Misleading description');
  const [reportDesc, setReportDesc] = useState('');

  const loadOffer = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await apiRequest<{ offer: Offer; reviews: Review[]; mentor: Member }>(`/api/offers/${id}`);
      setOffer(data.offer);
      setReviews(data.reviews);
      setMentor(data.mentor);
      const firstOpen = data.offer.slots?.find((s) => s.status === 'Open');
      setSelectedSlotId((prev) => {
        if (prev && data.offer.slots?.some((s) => s.id === prev && s.status === 'Open')) return prev;
        return firstOpen?.id || '';
      });
    } catch {
      setOffer(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadOffer();
  }, [loadOffer, namespace, member?.id]);

  const handleBook = async () => {
    if (!offer) return;
    if (!member || mode === 'guest') {
      setAuthModalOpen(true);
      return;
    }
    if (!selectedSlotId) {
      setBookingError('Please select an available time slot first.');
      return;
    }

    setBookingLoading(true);
    setBookingError('');
    try {
      const idempotencyKey = `ui-${member.id}-${offer.id}-${selectedSlotId}-${Date.now()}`;
      const res = await apiRequest<{ booking: Booking; updatedBalance: number }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          offerId: offer.id,
          slotId: selectedSlotId,
          idempotencyKey,
        }),
      });
      setConfirmedBooking(res);
      notify('success', `Booking ${res.booking.publicBookingId} confirmed!`);
      await Promise.all([refreshSession(), loadOffer()]);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setBookingError(err.message);
      } else {
        setBookingError('Could not complete booking. Please retry.');
      }
    } finally {
      setBookingLoading(false);
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offer || !member) return;
    await apiRequest('/api/reports', {
      method: 'POST',
      body: JSON.stringify({
        targetType: 'offer',
        targetId: offer.id,
        reason: reportReason,
        description: reportDesc,
      }),
    });
    setReportOpen(false);
    setReportDesc('');
    notify('info', 'Report submitted to moderation review.');
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="h-96 rounded-2xl bg-[#1C1C1F] border-2 border-[#39393E] animate-pulse" />
      </div>
    );
  }

  if (!offer || !mentor) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-extrabold text-[#F1F1F1]">Offer Not Found</h1>
        <Link to="/explore" className="nb-btn inline-block px-4 py-2 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-sm font-extrabold">
          Back to Marketplace
        </Link>
      </div>
    );
  }

  const slots: AvailabilitySlot[] = offer.slots || [];
  const openSlots = slots.filter((s) => s.status === 'Open');
  const isOwnOffer = member?.id === offer.mentorId;
  const fullyBooked = openSlots.length === 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-8">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/explore"
          className="nb-btn inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#252529] hover:bg-[#39393E]/60 border-[#C5C5C9]/45 text-xs font-bold text-[#F1F1F1]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Marketplace
        </Link>

        {member && (
          <button
            type="button"
            onClick={() => setReportOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-[#39393E] bg-[#1C1C1F] text-xs font-bold text-[#85858B] hover:text-[#F1F1F1] hover:border-[#9E202B] cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            Report Offer
          </button>
        )}
      </div>

      {reportOpen && (
        <form onSubmit={handleReport} className="nb-card rounded-2xl bg-[#1C1C1F] p-5 space-y-3">
          <div className="text-sm font-extrabold text-[#F1F1F1]">Report this Skill Offer</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="rounded-xl bg-[#141414] border-2 border-[#39393E] px-3 py-2 text-sm font-medium text-[#F1F1F1]"
            >
              <option>Misleading description</option>
              <option>Inappropriate content</option>
              <option>Unresponsive mentor</option>
            </select>
            <input
              type="text"
              value={reportDesc}
              onChange={(e) => setReportDesc(e.target.value)}
              placeholder="Optional details for moderators..."
              className="rounded-xl bg-[#141414] border-2 border-[#39393E] px-3 py-2 text-sm text-[#F1F1F1] placeholder:text-[#85858B]"
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="nb-btn px-4 py-1.5 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-xs font-extrabold cursor-pointer">
              Submit Report
            </button>
            <button type="button" onClick={() => setReportOpen(false)} className="px-3 py-1.5 text-xs font-bold text-[#85858B] hover:text-[#F1F1F1] cursor-pointer">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Confirmation Receipt Banner */}
      {confirmedBooking && (
        <div className="nb-card-lg rounded-2xl bg-[#1C1C1F] border-[#9E202B] text-[#F1F1F1] p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#B52D38] shrink-0" />
              <div>
                <h2 className="font-display text-lg font-extrabold text-[#F1F1F1]">Session Booking Confirmed</h2>
                <p className="text-xs text-[#B8B8BD] font-medium">
                  Booking ID: <span className="font-mono-tabular font-extrabold text-[#C5C5C9]">{confirmedBooking.booking.publicBookingId}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/sessions')}
              className="nb-btn px-4 py-2 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-xs font-extrabold whitespace-nowrap cursor-pointer"
            >
              View in My Sessions
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t-2 border-[#39393E] text-xs">
            <div>
              <div className="text-[#85858B] font-semibold">Mentor</div>
              <div className="text-[#F1F1F1] font-extrabold mt-0.5">{confirmedBooking.booking.mentorName}</div>
            </div>
            <div>
              <div className="text-[#85858B] font-semibold">Scheduled Time</div>
              <div className="text-[#F1F1F1] font-mono-tabular font-bold mt-0.5">
                {formatSlotTime(confirmedBooking.booking.startsAt, member?.timeZone).date} ·{' '}
                {formatSlotTime(confirmedBooking.booking.startsAt, member?.timeZone).time}
              </div>
            </div>
            <div>
              <div className="text-[#85858B] font-semibold">Credits Deducted</div>
              <div className="text-[#FCA5A5] font-mono-tabular font-extrabold mt-0.5">
                -{confirmedBooking.booking.creditCostSnapshot} cr
              </div>
            </div>
            <div>
              <div className="text-[#85858B] font-semibold">Updated Balance</div>
              <div className="text-[#F1F1F1] font-mono-tabular font-extrabold mt-0.5">
                {confirmedBooking.updatedBalance} cr
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Offer narrative & reviews */}
        <div className="lg:col-span-7 space-y-6">
          <div className="nb-card rounded-2xl overflow-hidden bg-[#1C1C1F]">
            <div className="relative aspect-[16/9] bg-[#141414] border-b-2 border-[#39393E]">
              <img
                src={getOfferArtwork(offer.artworkKey, offer.category)}
                alt={offer.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#85858B] font-bold">
                <span className="px-2 py-0.5 rounded-lg bg-[#252529] border border-[#39393E] text-[#C5C5C9]">
                  {offer.category}
                </span>
                <span>{offer.level}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{offer.durationMinutes} min</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#252529] border border-[#39393E] text-[#F1F1F1] font-mono-tabular font-extrabold">
                  <Star className="w-3.5 h-3.5 fill-[#B52D38] text-[#B52D38]" />
                  {offer.reviewCount > 0 ? `${offer.averageRating.toFixed(1)} (${offer.reviewCount} reviews)` : 'No reviews yet'}
                </span>
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F1F1F1] leading-tight">
                {offer.title}
              </h1>

              <p className="text-sm sm:text-base text-[#B8B8BD] leading-relaxed">{offer.description}</p>

              {/* Mentor Card inside Offer */}
              <div className="pt-4 border-t-2 border-[#39393E] flex flex-wrap items-center justify-between gap-4">
                <Link to={`/members/${mentor.id}`} className="flex items-center gap-3 group">
                  <div
                    className="w-11 h-11 rounded-xl border-2 border-[#39393E] shadow-[2px_2px_0px_#000000] flex items-center justify-center text-sm font-extrabold text-[#090909] shrink-0"
                    style={{ backgroundColor: mentor.avatarColor }}
                  >
                    {mentor.avatarInitials}
                  </div>
                  <div>
                    <div className="text-sm font-extrabold text-[#F1F1F1] group-hover:text-[#B52D38] transition-colors flex items-center gap-1.5">
                      {mentor.displayName}
                      {offer.mentorVerified && (
                        <ShieldCheck className="w-4 h-4 text-[#B52D38]" aria-label="Verified skill mentor" />
                      )}
                    </div>
                    <div className="text-xs text-[#85858B] font-semibold">
                      Reliability {mentor.reliabilityScore}% · Level {mentor.level}
                    </div>
                  </div>
                </Link>

                <Link
                  to={`/members/${mentor.id}`}
                  className="nb-btn px-3.5 py-2 rounded-xl bg-[#252529] hover:bg-[#39393E]/60 border-[#C5C5C9]/45 text-xs font-extrabold text-[#F1F1F1] whitespace-nowrap"
                >
                  View Skill Passport
                </Link>
              </div>
            </div>
          </div>

          {/* Reviews */}
          <div className="nb-card rounded-2xl bg-[#1C1C1F] p-6 space-y-4">
            <h2 className="font-display text-lg font-extrabold text-[#F1F1F1]">
              Learner Reviews ({reviews.length})
            </h2>
            {reviews.length === 0 ? (
              <p className="text-sm text-[#85858B]">No reviews yet. Be the first learner to rate after completing a session.</p>
            ) : (
              <div className="divide-y-2 divide-[#39393E]">
                {reviews.map((rev) => (
                  <div key={rev.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-[#F1F1F1]">{rev.learnerName}</span>
                      <span className="px-2 py-0.5 rounded-lg bg-[#9E202B] border border-[#39393E] font-mono-tabular font-extrabold text-[#F1F1F1]">
                        {'★'.repeat(rev.rating)}
                      </span>
                    </div>
                    {rev.comment && <p className="text-sm text-[#B8B8BD]">{rev.comment}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Booking Engine Panel */}
        <div className="lg:col-span-5 nb-card-lg rounded-2xl bg-[#1C1C1F] p-6 space-y-5 lg:sticky lg:top-28">
          <div className="flex items-baseline justify-between border-b-2 border-[#39393E] pb-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#85858B]">Session Rate</div>
              <div className="font-display text-3xl font-extrabold text-[#F1F1F1] font-mono-tabular mt-0.5">
                {offer.creditCost}{' '}
                <span className="text-base font-extrabold px-2 py-0.5 rounded-lg bg-[#9E202B] border border-[#39393E] text-[#F1F1F1]">
                  Credits
                </span>
              </div>
            </div>
            <div className="text-right text-xs space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[#F1F1F1] font-bold">
                <Clock className="w-3.5 h-3.5 text-[#B52D38]" />
                {offer.durationMinutes} minutes
              </div>
              <div className={fullyBooked ? 'text-[#FCA5A5] font-extrabold' : 'text-[#C5C5C9] font-extrabold'}>
                {fullyBooked ? 'Fully Booked' : `${openSlots.length} available slots`}
              </div>
            </div>
          </div>

          {member && (
            <div className="flex items-center justify-between text-xs rounded-xl bg-[#252529] border-2 border-[#39393E] px-3.5 py-2.5">
              <span className="text-[#B8B8BD] font-medium">
                Booking as <strong className="text-[#F1F1F1]">{member.displayName}</strong>
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-[#9E202B] border border-[#39393E] font-mono-tabular font-extrabold text-[#F1F1F1]">
                Balance: {member.balance ?? 0} cr
              </span>
            </div>
          )}

          {/* Available Slots over next 7 days */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#F1F1F1]">
              <Calendar className="w-4 h-4 text-[#B52D38]" />
              Select an Open Time Slot
            </div>

            {slots.length === 0 ? (
              <div className="rounded-xl bg-[#141414] border-2 border-[#39393E] p-4 text-xs text-[#85858B]">
                All upcoming slots for this offer are booked. Check back later or explore similar offers.
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {slots.map((slot) => {
                  const fmt = formatSlotTime(slot.startsAt, member?.timeZone);
                  const isOpen = slot.status === 'Open';
                  const isSelected = selectedSlotId === slot.id;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={!isOpen}
                      onClick={() => {
                        setSelectedSlotId(slot.id);
                        setBookingError('');
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border-2 text-left text-xs transition-all ${
                        !isOpen
                          ? 'bg-[#141414] border-[#39393E]/50 text-[#85858B]/60 cursor-not-allowed'
                          : isSelected
                            ? 'bg-[#9E202B] border-[#C5C5C9]/45 text-[#F1F1F1] shadow-[2px_2px_0px_#000000] cursor-pointer'
                            : 'bg-[#252529] border-[#39393E] text-[#F1F1F1] hover:bg-[#39393E]/60 cursor-pointer'
                      }`}
                    >
                      <div>
                        <div className="font-bold">{fmt.date}</div>
                        <div className={`font-mono-tabular ${isSelected ? 'text-[#F1F1F1]/85' : 'text-[#85858B]'}`}>
                          {fmt.time}
                        </div>
                      </div>
                      <span className={isOpen ? (isSelected ? 'text-[#F1F1F1] font-extrabold' : 'text-[#C5C5C9] font-extrabold') : 'text-[#85858B]/60'}>
                        {isOpen ? (isSelected ? 'Selected' : 'Open') : 'Occupied'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {bookingError && (
            <div className="rounded-xl border-2 border-[#9E202B] bg-[#252529] px-3.5 py-2.5 text-xs font-bold text-[#FCA5A5]">
              {bookingError}
            </div>
          )}

          {isOwnOffer && (
            <div className="rounded-xl border-2 border-[#39393E] bg-[#252529] px-3.5 py-2.5 text-xs font-bold text-[#C5C5C9]">
              You are the mentor of this offer. Self-booking is disabled.
            </div>
          )}

          {mode === 'guest' ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => selectDemoMember('demo-aarav')}
                className="nb-btn w-full py-3 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] font-extrabold text-sm cursor-pointer"
              >
                Enter Demo Mode to Book
              </button>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="nb-btn w-full py-2.5 rounded-xl bg-[#252529] hover:bg-[#39393E]/60 border-[#C5C5C9]/45 text-[#F1F1F1] text-xs font-bold cursor-pointer"
              >
                Or Register / Sign In (+10 Credits)
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={fullyBooked || isOwnOffer || bookingLoading || !selectedSlotId}
              onClick={handleBook}
              className="nb-btn w-full py-3 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] disabled:bg-[#252529] disabled:text-[#85858B] disabled:cursor-not-allowed text-[#F1F1F1] font-extrabold text-sm cursor-pointer"
            >
              {fullyBooked
                ? 'Fully Booked'
                : bookingLoading
                  ? 'Reserving Slot...'
                  : `Confirm Booking (${offer.creditCost} Credits)`}
            </button>
          )}

          <p className="text-[11px] text-[#85858B] leading-relaxed font-medium">
            Fair policy: Cancel &ge;2 hours before start for a 100% credit refund; &lt;2 hours returns 50% rounded down.
            Mentor cancellations always trigger a 100% refund.
          </p>
        </div>
      </div>
    </div>
  );
}
