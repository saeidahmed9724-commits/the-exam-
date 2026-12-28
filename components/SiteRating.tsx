import React, { useEffect, useState } from 'react';
import { fetchMyRating, localRatingCoolingDown, submitSiteRating } from '../services/ratingService';

interface SiteRatingProps {
  studentId?: string | null;
  className?: string;
}

const STAR_LABELS = ['وحش', 'مش حلو', 'عادي', 'حلو', 'ممتاز'];

/**
 * Asks the student to rate the site, at most once every 30 days. After a rating
 * the ask disappears: the device keeps the rating date and the server row does too.
 */
const SiteRating: React.FC<SiteRatingProps> = ({ studentId, className = '' }) => {
  const [checked, setChecked] = useState(false);
  const [visible, setVisible] = useState(false);
  const [done, setDone] = useState(false);
  const [stars, setStars] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;

    if (localRatingCoolingDown()) {
      setChecked(true);
      setVisible(false);
      return () => {
        alive = false;
      };
    }

    if (!studentId) {
      setChecked(true);
      setVisible(false);
      return () => {
        alive = false;
      };
    }

    void fetchMyRating(studentId).then((res) => {
      if (!alive) return;
      setChecked(true);
      setVisible(res.due);
    });

    return () => {
      alive = false;
    };
  }, [studentId]);

  if (!checked) return null;
  if (!visible && !done) return null;

  const submit = async () => {
    if (sending || stars < 1) return;
    setSending(true);
    setError('');
    const res = await submitSiteRating(studentId, stars, comment.trim());
    setSending(false);
    if (!res.ok) {
      setError(res.error || 'التقييم مترحلش، جرب تاني');
      return;
    }
    setVisible(false);
    setDone(true);
  };

  if (done) {
    return (
      <div
        className={`w-full max-w-md mx-auto mt-4 red-glass-panel rounded-2xl px-4 py-3 text-center ${className}`}
        dir="rtl"
      >
        <p className="text-sm font-black text-white">شكرًا! تقييمك وصل ✅</p>
        <p className="text-[11px] font-bold text-[#E8D6D6]/70 mt-0.5">رأيك بيساعدنا نظبط الموقع أكتر.</p>
      </div>
    );
  }

  const shown = hovered || stars;

  return (
    <div
      className={`w-full max-w-md mx-auto mt-4 red-glass-panel holo-border rounded-2xl p-4 sm:p-5 text-right ${className}`}
      dir="rtl"
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <h3 className="text-base sm:text-lg font-black text-white">قيّم الموقع</h3>
        <span className="text-[10px] font-bold text-[#E8D6D6]/60">مرة كل شهر</span>
      </div>
      <p className="text-[11px] sm:text-xs font-bold text-[#E8D6D6]/75 mb-3">
        إيه رأيك في الموقع؟ رأيك بيساعدنا نحسّن الأسئلة والمذكرات.
      </p>

      <div className="flex items-center justify-center gap-1.5 mb-1" dir="ltr">
        {[1, 2, 3, 4, 5].map((value) => {
          const active = value <= shown;
          return (
            <button
              key={value}
              type="button"
              onClick={() => setStars(value)}
              onMouseEnter={() => setHovered(value)}
              onMouseLeave={() => setHovered(0)}
              onFocus={() => setHovered(value)}
              onBlur={() => setHovered(0)}
              aria-label={`${value} من 5`}
              aria-pressed={stars === value}
              className={`touch-press text-3xl sm:text-4xl leading-none px-0.5 cursor-pointer transition-transform ${
                active ? 'text-[#FF4B4B] scale-105 drop-shadow-[0_0_10px_rgba(255,75,75,0.55)]' : 'text-[#E8D6D6]/25'
              }`}
            >
              ★
            </button>
          );
        })}
      </div>
      <p className="text-center text-[11px] font-black text-[#E8D6D6] h-4 mb-2">
        {shown ? STAR_LABELS[shown - 1] : 'دوس على النجوم'}
      </p>

      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value.slice(0, 600))}
        rows={3}
        placeholder="اكتب رأيك أو أي حاجة عايز تتظبط (اختياري)"
        className="w-full bg-[#0D0102]/80 border border-[#FF4B4B]/25 rounded-xl p-3 text-xs sm:text-sm text-white placeholder:text-[#E8D6D6]/40 focus:outline-none focus:border-[#FF4B4B]/60 resize-none"
      />

      {error && <p className="text-[11px] font-bold text-[#FF4B4B] mt-2">{error}</p>}

      <button
        type="button"
        onClick={() => void submit()}
        disabled={stars < 1 || sending}
        className={`mt-3 w-full py-3 rounded-xl font-black text-sm sm:text-base transition-all ${
          stars < 1 || sending
            ? 'bg-[#2A0306]/70 border border-[#FF4B4B]/20 text-[#E8D6D6]/40 cursor-not-allowed'
            : 'main-cta-btn shine-sweep cursor-pointer'
        }`}
      >
        {sending ? 'بنبعت...' : 'ابعت التقييم'}
      </button>
    </div>
  );
};

export default SiteRating;
