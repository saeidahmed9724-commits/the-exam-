import React, { useEffect, useRef, useState } from 'react';
import { appShareUrl, COMMUNITY_GROUP_URL } from '../services/communityLinks';

type ShareState = 'idle' | 'copied' | 'failed';

const SHARE_TITLE = 'EXAM COMMUNITY — الامتحان';
const SHARE_TEXT = 'نزّل ابلكيشن الامتحان وامتحن نفسك';

type ShareBridge = { share?: (title: string, text: string, url: string) => void };

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Non-blocking invite strip: join the WhatsApp group or share the app.
 * The share button opens the phone's own share sheet: the Web Share API in a
 * browser, the Android share chooser through the app's JS bridge inside the
 * app (the WebView has no navigator.share). Copying the link only happens when
 * neither exists, or when sharing actually fails.
 */
const CommunityInviteCard: React.FC = () => {
  const [hidden, setHidden] = useState(false);
  const [shareState, setShareState] = useState<ShareState>('idle');
  const resetTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current) window.clearTimeout(resetTimer.current);
    },
    []
  );

  const flash = (state: ShareState) => {
    setShareState(state);
    if (resetTimer.current) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setShareState('idle'), 2600);
  };

  const copyAndFlash = (url: string) => {
    void copyText(url).then((ok) => flash(ok ? 'copied' : 'failed'));
  };

  // Kept synchronous on purpose: the share call has to happen inside the tap,
  // before any await, or the browser drops the user gesture and rejects it.
  const handleShare = () => {
    const url = appShareUrl();
    const nav = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { share?: (data: ShareData) => Promise<void> });
    if (nav && typeof nav.share === 'function') {
      try {
        const pending = nav.share({ title: SHARE_TITLE, text: SHARE_TEXT, url });
        if (pending && typeof pending.catch === 'function') {
          pending.catch((error: unknown) => {
            // The student closed the share sheet: nothing to confirm.
            if ((error as DOMException | undefined)?.name === 'AbortError') return;
            copyAndFlash(url);
          });
        }
        return;
      } catch {
        // fall through to the app bridge, then to copying
      }
    }
    const bridge = typeof window === 'undefined' ? undefined : (window as Window & { AndroidBridge?: ShareBridge }).AndroidBridge;
    if (bridge && typeof bridge.share === 'function') {
      try {
        bridge.share(SHARE_TITLE, SHARE_TEXT, url);
        return;
      } catch {
        // fall through to copying
      }
    }
    copyAndFlash(url);
  };

  if (hidden) return null;


  return (
    <div
      id="community-invite-card"
      dir="rtl"
      className="relative w-full max-w-3xl mx-auto mb-3 sm:mb-4 red-glass-panel holo-border rounded-2xl px-3.5 py-3 sm:px-5 sm:py-3.5 text-right animate-fade-in"
    >
      <button
        type="button"
        onClick={() => setHidden(true)}
        aria-label="إخفاء التنبيه"
        className="touch-press absolute top-1.5 left-1.5 p-1.5 rounded-xl bg-[#2A0306] hover:bg-[#D90D0D] border border-[#FF4B4B]/25 text-[#E8D6D6]/80 hover:text-white transition-colors cursor-pointer"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>

      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 pl-7 sm:pl-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-xl bg-[#D90D0D]/25 border border-[#FF4B4B]/45 flex items-center justify-center text-sm sm:text-base">
            📢
          </span>
          <p className="text-[12px] sm:text-sm font-black text-white leading-relaxed">
            شارك الابلكيشن مع ناس تانية وانضم للجروب دلوقتي
          </p>
        </div>

        <div className="flex items-center gap-2 sm:ms-auto shrink-0">
          <a
            id="community-join-btn"
            href={COMMUNITY_GROUP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="touch-press main-cta-btn px-3.5 py-2 text-[11px] sm:text-xs font-black inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <span>انضم للجروب</span>
            <span>←</span>
          </a>
          <button
            type="button"
            id="community-share-btn"
            onClick={handleShare}
            className="touch-press px-3.5 py-2 rounded-2xl bg-[#2A0306] hover:bg-[#3A0508] border border-[#FF4B4B]/40 text-white text-[11px] sm:text-xs font-black inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
            </svg>
            <span>{shareState === 'copied' ? 'تم نسخ اللينك ✓' : 'شارك الابلكيشن'}</span>
          </button>
        </div>
      </div>

      {shareState === 'failed' && (
        <p className="mt-2 text-[10px] font-bold text-[#FFD6D6] break-all" dir="ltr">
          {appShareUrl()}
        </p>
      )}
    </div>
  );
};

export default CommunityInviteCard;
