import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { useSkillSwap } from '../context/SkillSwapContext.tsx';
import { OfferCard } from '../components/OfferCard.tsx';
import type { Offer } from '../types.ts';

const CATEGORIES = ['All', 'Programming', 'Design', 'Music', 'Languages', 'Academics', 'Business'];
const LEVELS = ['All', 'Beginner', 'Intermediate', 'Advanced'];
const SORTS = [
  { value: 'rating_desc', label: 'Rating: High to Low' },
  { value: 'rating_asc', label: 'Rating: Low to High' },
  { value: 'cost_asc', label: 'Credits: Low to High' },
  { value: 'cost_desc', label: 'Credits: High to Low' },
];

export function ExplorePage() {
  const { namespace, member } = useSkillSwap();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || 'All');
  const [level, setLevel] = useState(searchParams.get('level') || 'All');
  const [sort, setSort] = useState(searchParams.get('sort') || 'rating_desc');

  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setQuery(searchParams.get('q') || '');
    setCategory(searchParams.get('category') || 'All');
    setLevel(searchParams.get('level') || 'All');
    setSort(searchParams.get('sort') || 'rating_desc');
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (category !== 'All') params.set('category', category);
    if (level !== 'All') params.set('level', level);
    params.set('sort', sort);

    apiRequest<{ offers: Offer[] }>(`/api/offers?${params.toString()}`)
      .then((res) => {
        if (active) setOffers(res.offers);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load offers.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [query, category, level, sort, namespace, member?.id]);

  const resetFilters = () => {
    setQuery('');
    setCategory('All');
    setLevel('All');
    setSort('rating_desc');
    setSearchParams({});
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      <div className="nb-card rounded-2xl bg-[#141414] p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-[#F1F1F1]">Skill Marketplace</h1>
          <p className="text-sm text-[#B8B8BD] font-medium mt-1">
            Discover peer-taught 30 and 60-minute sessions across 6 categories.
          </p>
        </div>
        <div className="px-3 py-1.5 rounded-xl bg-[#9E202B] border-2 border-[#39393E] font-mono-tabular text-xs font-extrabold text-[#F1F1F1]">
          Showing {offers.length} {offers.length === 1 ? 'offer' : 'offers'}
        </div>
      </div>

      {/* Composable Search, Filter & Sort Controls */}
      <div className="nb-card rounded-2xl bg-[#1C1C1F] p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-[#85858B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by offer title or mentor name..."
              aria-label="Search offers by title or mentor"
              className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] pl-10 pr-9 py-2.5 text-sm text-[#F1F1F1] placeholder:text-[#85858B] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#85858B] hover:text-[#F1F1F1]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="md:col-span-3">
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              aria-label="Filter by skill level"
              className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-3.5 py-2.5 text-sm font-semibold text-[#F1F1F1] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
            >
              {LEVELS.map((lv) => (
                <option key={lv} value={lv}>
                  {lv === 'All' ? 'All Skill Levels' : lv}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#B52D38] shrink-0" />
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sort offers"
              className="w-full rounded-xl bg-[#141414] border-2 border-[#39393E] px-3.5 py-2.5 text-sm font-semibold text-[#F1F1F1] focus:outline-none focus:ring-2 focus:ring-[#9E202B]"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Category segmented buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border-2 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                category === cat
                  ? 'bg-[#9E202B] border-[#C5C5C9]/45 text-[#F1F1F1] shadow-[2px_2px_0px_#000000]'
                  : 'bg-[#252529] border-[#39393E] text-[#B8B8BD] hover:bg-[#39393E]/60 hover:text-[#F1F1F1]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Results Grid */}
      {error ? (
        <div className="nb-card rounded-2xl bg-[#252529] border-[#9E202B] p-6 text-sm font-semibold text-[#FCA5A5]">
          {error}
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="h-[290px] rounded-2xl bg-[#1C1C1F] border-2 border-[#39393E] animate-pulse" />
          ))}
        </div>
      ) : offers.length === 0 ? (
        <div className="nb-card rounded-2xl bg-[#1C1C1F] p-10 text-center space-y-3">
          <div className="font-display text-lg font-extrabold text-[#F1F1F1]">No matching skill offers found</div>
          <p className="text-sm text-[#85858B] max-w-md mx-auto">
            Try clearing your search terms or expanding the category and skill-level filters.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="nb-btn px-4 py-2 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-xs font-extrabold cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {offers.map((offer) => (
            <OfferCard key={offer.id} offer={offer} />
          ))}
        </div>
      )}
    </div>
  );
}
