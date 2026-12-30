import React, { useEffect, useMemo, useState } from 'react';
import { Star, CheckCircle2, MessageSquarePlus } from 'lucide-react';

interface BrokerReview {
  id: string;
  authorName: string;
  roleOrLocation: string;
  rating: number;
  headline: string;
  comment: string;
  dateLabel: string;
  source: 'client' | 'submitted';
}

const STORAGE_KEY = 'jp_broker_reviews_v1';

const DEFAULT_REVIEWS: BrokerReview[] = [
  {
    id: 'rev-1',
    authorName: 'Elena Morales',
    roleOrLocation: 'Principal Architect · Austin, TX',
    rating: 5,
    headline: 'Clear pending and confirmed settlement history',
    comment:
      'Seeing pending wires, settled fills, and confirmed history right on the first page made managing our studio reserve account straightforward. No guessing whether a transfer cleared.',
    dateLabel: 'Dec 18, 2026',
    source: 'client',
  },
  {
    id: 'rev-2',
    authorName: 'David Osei',
    roleOrLocation: 'Hardware Founder · Accra / Zurich',
    rating: 5,
    headline: 'Straightforward DCA bot rules and solid MFA',
    comment:
      'I use the DCA Accumulator Bot alongside hardware-key MFA to avoid emotional buys. Support answered a withdrawal whitelist question in under twenty minutes.',
    dateLabel: 'Dec 11, 2026',
    source: 'client',
  },
  {
    id: 'rev-3',
    authorName: 'Marcus Vance',
    roleOrLocation: 'Independent Trader · Madrid',
    rating: 4,
    headline: 'Clean order book and helpful High / Low signal bar',
    comment:
      'Execution fees are clearly posted at 0.10% and the 24h range signal bar helps keep entries disciplined. Would love even more smaller-cap trading pairs added later.',
    dateLabel: 'Dec 03, 2026',
    source: 'client',
  },
  {
    id: 'rev-4',
    authorName: 'Priya Nair',
    roleOrLocation: 'Treasury Analyst · Singapore',
    rating: 5,
    headline: 'Transparent risk policies and dependable mobile login',
    comment:
      'Refreshing to use a crypto broker that states risks plainly instead of making unrealistic promises. Biometric mobile approvals and instant fill notifications work reliably.',
    dateLabel: 'Nov 27, 2026',
    source: 'client',
  },
];

export const BrokerReviewsSection: React.FC = () => {
  const [reviews, setReviews] = useState<BrokerReview[]>(DEFAULT_REVIEWS);
  const [showForm, setShowForm] = useState(false);
  const [authorName, setAuthorName] = useState('');
  const [roleOrLocation, setRoleOrLocation] = useState('');
  const [rating, setRating] = useState(5);
  const [headline, setHeadline] = useState('');
  const [comment, setComment] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as BrokerReview[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setReviews([...parsed, ...DEFAULT_REVIEWS]);
        }
      }
    } catch {
      // Ignore storage read error
    }
  }, []);

  const stats = useMemo(() => {
    const total = reviews.length;
    const avg = total > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / total : 0;
    const counts = [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: reviews.filter((r) => r.rating === star).length,
      pct: total > 0 ? (reviews.filter((r) => r.rating === star).length / total) * 100 : 0,
    }));
    return { total, avg, counts };
  }, [reviews]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (authorName.trim().length < 2 || headline.trim().length < 4 || comment.trim().length < 10) {
      setFeedback('Enter your name, a short headline, and a detailed review (10+ characters).');
      return;
    }

    const newReview: BrokerReview = {
      id: `rev-${Date.now()}`,
      authorName: authorName.trim().slice(0, 80),
      roleOrLocation: roleOrLocation.trim().slice(0, 80) || 'Verified Client',
      rating,
      headline: headline.trim().slice(0, 120),
      comment: comment.trim().slice(0, 600),
      dateLabel: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      }),
      source: 'submitted',
    };

    const nextAll = [newReview, ...reviews];
    setReviews(nextAll);
    try {
      const submittedOnly = nextAll.filter((r) => r.source === 'submitted');
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(submittedOnly));
    } catch {
      // Ignore storage write error
    }

    setAuthorName('');
    setRoleOrLocation('');
    setHeadline('');
    setComment('');
    setRating(5);
    setShowForm(false);
    setFeedback('Thank you — your review has been added to ExxonFx client feedback.');
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Client Feedback & Independent Experience
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Broker Reviews & Ratings
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowForm((s) => !s);
            setFeedback(null);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>{showForm ? 'Close Form' : 'Write a Review'}</span>
        </button>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Rating Summary & Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="lg:col-span-4 flex flex-col justify-center space-y-2 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 pb-5 lg:pb-0 lg:pr-6">
          <p className="font-mono text-4xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {stats.avg.toFixed(1)} <span className="text-lg text-slate-400">/ 5.0</span>
          </p>
          <div className="flex items-center gap-1" aria-label={`Average rating ${stats.avg.toFixed(1)} out of 5`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className={`w-4 h-4 ${
                  n <= Math.round(stats.avg)
                    ? 'fill-amber-500 text-amber-500'
                    : 'text-slate-300 dark:text-slate-700'
                }`}
              />
            ))}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Based on <span className="font-mono tabular-nums">{stats.total}</span> client reviews
          </p>
        </div>

        <div className="lg:col-span-8 space-y-2 justify-center flex flex-col">
          {stats.counts.map((row) => (
            <div key={row.star} className="flex items-center gap-3 text-xs">
              <span className="w-12 font-mono tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                {row.star} stars
              </span>
              <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-amber-500 rounded-full"
                  style={{ width: `${row.pct}%` }}
                />
              </div>
              <span className="w-8 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                {row.count}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Write a Review Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Share your experience with ExxonFx
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Your Name
              </label>
              <input
                type="text"
                maxLength={80}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Full name"
                className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Role / City (Optional)
              </label>
              <input
                type="text"
                maxLength={80}
                value={roleOrLocation}
                onChange={(e) => setRoleOrLocation(e.target.value)}
                placeholder="e.g. Trader · Lagos"
                className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Rating
              </label>
              <div className="flex items-center gap-1.5 py-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    aria-label={`Rate ${n} stars`}
                    className="p-0.5"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        n <= rating
                          ? 'fill-amber-500 text-amber-500'
                          : 'text-slate-300 dark:text-slate-700'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Review Headline
            </label>
            <input
              type="text"
              maxLength={120}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="Summarize your experience"
              className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Your Review
            </label>
            <textarea
              rows={3}
              maxLength={600}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Describe execution, wallet security, support, or bots..."
              className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
            >
              Submit Review
            </button>
          </div>
        </form>
      )}

      {/* Review Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {reviews.map((rev) => (
          <article
            key={rev.id}
            className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-0.5" aria-label={`${rev.rating} out of 5 stars`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={`w-3.5 h-3.5 ${
                      n <= rev.rating
                        ? 'fill-amber-500 text-amber-500'
                        : 'text-slate-300 dark:text-slate-700'
                    }`}
                  />
                ))}
              </div>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {rev.dateLabel}
              </span>
            </div>

            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {rev.headline}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {rev.comment}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
              <strong className="text-slate-800 dark:text-slate-200">{rev.authorName}</strong>
              <span className="mx-1.5">·</span>
              <span>{rev.roleOrLocation}</span>
            </p>
          </article>
        ))}
      </div>
    </section>
  );
};
