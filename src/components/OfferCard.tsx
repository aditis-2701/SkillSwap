import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Star } from 'lucide-react';
import { getOfferArtwork } from '../data/assets.ts';
import type { Offer } from '../types.ts';

interface Props {
  offer: Offer;
  compact?: boolean;
  variant?: 'poster' | 'wide';
}

export function OfferCard({ offer, compact = false, variant = 'poster' }: Props) {
  const [imgError, setImgError] = useState(false);
  const fullyBooked = offer.openSlotCount === 0;
  const imgSrc = getOfferArtwork(offer.artworkKey, offer.category);

  const widthClass = compact
    ? variant === 'wide'
      ? 'w-[310px] sm:w-[345px] shrink-0'
      : 'w-[275px] sm:w-[295px] shrink-0'
    : 'w-full';

  return (
    <Link
      to={`/offers/${offer.id}`}
      className={`group relative flex flex-col rounded-2xl bg-[#1C1C1F] border-2 border-[#39393E] shadow-[4px_4px_0px_#000000] hover:border-[#C5C5C9]/60 hover:shadow-[6px_6px_0px_#000000] hover:-translate-x-0.5 hover:-translate-y-0.5 overflow-hidden transition-all duration-200 ${widthClass}`}
    >
      {/* Artwork Stage */}
      <div
        className={`relative bg-[#141414] border-b-2 border-[#39393E] overflow-hidden ${
          variant === 'wide' ? 'aspect-[16/9]' : 'aspect-[16/10]'
        }`}
      >
        {!imgError ? (
          <img
            src={imgSrc}
            alt={offer.title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#252529] text-[#C5C5C9] text-xs font-extrabold">
            {offer.category}
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090909]/85 via-transparent to-transparent" />

        {/* Credit & Availability row pinned over lower scrim */}
        <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-center justify-between gap-2 text-xs">
          <span className="px-2 py-0.5 rounded-lg bg-[#9E202B] border-2 border-[#39393E] font-mono-tabular font-extrabold text-[#F1F1F1]">
            {offer.creditCost} {offer.creditCost === 1 ? 'Credit' : 'Credits'}
          </span>
          <span
            className={`px-2 py-0.5 rounded-lg border-2 border-[#39393E] font-bold ${
              fullyBooked
                ? 'bg-[#141414] text-[#FCA5A5]'
                : 'bg-[#252529] text-[#C5C5C9]'
            }`}
          >
            {fullyBooked
              ? 'Fully Booked'
              : `${offer.openSlotCount} open ${offer.openSlotCount === 1 ? 'slot' : 'slots'}`}
          </span>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#85858B]">
            <span className="text-[#B52D38] font-bold">{offer.category}</span>
            <span aria-hidden="true">·</span>
            <span>{offer.level}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{offer.durationMinutes}m</span>
          </div>

          <h3 className="font-display text-[15px] font-extrabold text-[#F1F1F1] leading-snug line-clamp-2 group-hover:text-[#C5C5C9] transition-colors">
            {offer.title}
          </h3>

          <p className="text-xs text-[#B8B8BD] line-clamp-2 leading-relaxed">
            {offer.description}
          </p>
        </div>

        <div className="pt-2.5 border-t-2 border-[#39393E] flex items-center justify-between gap-2 text-xs text-[#85858B]">
          <span className="truncate font-medium">
            <span className="text-[#F1F1F1] font-bold">{offer.mentorName}</span>
            {offer.mentorVerified ? ' · Verified' : ''}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 font-mono-tabular font-bold text-[#F1F1F1]">
              <Star className="w-3.5 h-3.5 text-[#B52D38] fill-[#B52D38]" />
              {offer.reviewCount > 0 ? offer.averageRating.toFixed(1) : 'New'}
            </span>
            <span className="inline-flex items-center gap-0.5 text-[#C5C5C9] font-extrabold opacity-0 group-hover:opacity-100 transition-opacity">
              View
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
