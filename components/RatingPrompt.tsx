import React, { useEffect, useRef, useState } from 'react';
import { fetchSigninCount, hasRated, submitSiteRating } from '../services/ratingService';
import { loadIdentity } from '../services/registrationService';

/**
 * Rating popup (بوب أب التقييم).
 *
 * It opens by itself for a student who has signed in more than twice and still
 * has not rated, and it cannot be dismissed: the stars are required, the written
 * opinion stays optional. Once the rating reaches the server the popup never
 * comes back on that device, and a student who already rated on another device
 * (or from the in-page card) is never asked either.
 *
 * Students at one or two sign-ins never see it, so their flow is untouched.
 *
 * State, kept per device in localStorage:
 *   - exam_rating_prompt_v1 -> { submits, nextAt, rated } (rated = asked and done)
 *   - exam_rating_logins_v1 -> page loads counted on this device, used only when
 *     the server count cannot be read
 */
const STORE_KEY = 'exam_rating_prompt_v1';
const LOGIN_KEY = 'exam_rating_logins_v1';
/** More than this many sign-ins and the rating is mandatory. */
const MANDATORY_AFTER_SIGNINS = 2;
/** The site opens its own channel notice ~3s after load, so wait for it first. */
const OPEN_DELAY_MS = 3600;
const RETRY_MS = 1000;
const MAX_RETRIES = 90;

const STAR_LABELS = ['وحش', 'مش حلو', 'عادي', 'حلو', 'ممتاز'];

interface PromptStore {
  /** How many times this device has sent a rating. */
  submits: number;
  /** Kept for older builds: when the popup may open again (epoch ms). */
  nextAt: number | null;
  /** The student rated already: never ask again. */
  rated?: boolean;
}

function readStore(): PromptStore {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return { submits: 0, nextAt: null };
    const parsed = JSON.parse(raw) as Partial<PromptStore> | null;
    const submitsRaw = Number(parsed?.submits);
    const submits = Number.isFinite(submitsRaw) && submitsRaw > 0 ? Math.floor(submitsRaw) : 0;
    const nextRaw = Number(parsed?.nextAt);
    const nextAt = Number.isFinite(nextRaw) && nextRaw > 0 ? nextRaw : null;
    return { submits, nextAt, rated: parsed?.rated === true };
  } catch {
    return { submits: 0, nextAt: null };
  }
}

function writeStore(store: PromptStore): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    /* ignore */
  }
}

/** Counts this page load on the device and returns the running total. */
function bumpLocalLogins(): number {
  try {
    const raw = Number(localStorage.getItem(LOGIN_KEY));
    const next = (Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0) + 1;
    localStorage.setItem(LOGIN_KEY, String(next));
    return next;
  } catch {
    return 0;
  }
}

/** True while another modal owns the screen (site notice, ban gate, warning...). */
function blockedByOtherModal(): boolean {
  if (document.getElementById('whatsapp-popup-overlay')) return true;
  if (document.getElementById('student-ban-lockout')) return true;
  const dialogs = Array.from(document.querySelectorAll('[role="dialog"]'));
  return dialogs.some((element) => !element.hasAttribute('data-rating-prompt'));
}

const RatingPrompt: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [stars, setStars] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [thanks, setThanks] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const store = readStore();
    // Already rated on this device (or by an older build): never ask again.
    if (store.rated || store.submits > 0) return;

    const studentId = loadIdentity()?.id ?? null;
    const localLogins = bumpLocalLogins();
    let cancelled = false;
    let timer = 0;

    const decide = async () => {
      // Without a student id the rating cannot be saved, so wait for the next load.
      if (!studentId) return;
      const [serverSignins, alreadyRated] = await Promise.all([
        fetchSigninCount(studentId),
        hasRated(studentId),
      ]);
      if (cancelled) return;
      if (alreadyRated) {
        writeStore({ submits: 1, nextAt: null, rated: true });
        return;
      }
      const signins = serverSignins > 0 ? serverSignins : localLogins;
      if (signins <= MANDATORY_AFTER_SIGNINS) return;

      let retries = 0;
      const attempt = () => {
        if (cancelled) return;
        // Never stack on top of the site's own notice or a warning modal.
        if (blockedByOtherModal() && retries < MAX_RETRIES) {
          retries += 1;
          timer = window.setTimeout(attempt, RETRY_MS);
          return;
        }
        if (blockedByOtherModal()) return;
        setOpen(true);
      };
      timer = window.setTimeout(attempt, OPEN_DELAY_MS);
    };
    void decide();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  async function submit() {
    if (sending || stars < 1) return;
    const studentId = loadIdentity()?.id ?? null;
    setSending(true);
    setError('');
    const res = await submitSiteRating(studentId, stars, comment.trim());
    setSending(false);
    if (!res.ok) {
      setError(res.error || 'التقييم مترحلش، جرب تاني');
      return;
    }
    const store = readStore();
    writeStore({ submits: store.submits + 1, nextAt: null, rated: true });
    setThanks(true);
    window.setTimeout(() => {
      setOpen(false);
      setThanks(false);
      setStars(0);
      setComment('');
    }, 1400);
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[190] flex items-end sm:items-center justify-center bg-[#0D0102]/80 backdrop-blur-sm px-3 pb-3 sm:p-4 animate-fade-in"
      dir="rtl"
      data-rating-prompt="1"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rating-prompt-title"
    >
      <div className="w-full max-w-md red-glass-panel holo-border rounded-3xl p-5 sm:p-6 text-right shadow-[0_0_40px_rgba(255,75,75,0.25)] animate-pop-spring">
        <div className="min-w-0">
          <h3 id="rating-prompt-title" className="text-lg sm:text-xl font-black text-white leading-tight">
            قيّم التطبيق وقول رأيك
          </h3>
          <p className="text-[11px] sm:text-xs font-bold text-[#E8D6D6]/75 mt-1.5 leading-relaxed">
            التقييم بقى إجباري بعد أول دخولين — اختار النجوم وابعت. الكومنت اختياري.
          </p>
        </div>

        {thanks ? (
          <div className="py-8 text-center">
            <p className="text-base font-black text-white">شكرًا! تقييمك وصل ✅</p>
            <p className="text-[11px] font-bold text-[#E8D6D6]/70 mt-1">رأيك بيساعدنا نظبط الموقع أكتر.</p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-center gap-1 mt-4 mb-1" dir="ltr">
              {[1, 2, 3, 4, 5].map((value) => {
                // The chosen rating stays filled; hover only previews a higher one.
                const filled = value <= stars;
                const preview = !filled && value <= hovered;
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
                    className={`touch-press text-4xl sm:text-5xl leading-none px-1 py-1 cursor-pointer transition-all duration-150 ${
                      filled
                        ? 'text-[#FF4B4B] scale-110 drop-shadow-[0_0_12px_rgba(255,75,75,0.75)]'
                        : preview
                          ? 'text-[#FF4B4B]/55 scale-105'
                          : 'text-[#E8D6D6]/25 scale-100'
                    }`}
                  >
                    ★
                  </button>
                );
              })}
            </div>
            <p
              className={`text-center text-[12px] font-black h-5 mb-3 transition-colors ${
                stars > 0 ? 'text-[#FF4B4B]' : 'text-[#E8D6D6]'
              }`}
            >
              {stars > 0
                ? `${STAR_LABELS[stars - 1]} · ${stars} من 5`
                : hovered > 0
                  ? `${STAR_LABELS[hovered - 1]} · ${hovered} من 5`
                  : 'دوس على النجوم'}
            </p>

            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value.slice(0, 600))}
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
              {sending ? 'بنبعت...' : 'ابعت'}
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default RatingPrompt;
