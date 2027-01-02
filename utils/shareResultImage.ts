/**
 * «شارك نتيجتك كصورة» — a small card with the player's first name, their score
 * and their place. Nothing else: no committee number, no full name, no
 * question text, so a shared picture never carries anything private.
 *
 * iPhone Safari is left out of the canvas path on purpose (the site runs a
 * no-canvas mode there); those users get the text share instead.
 */
export interface ResultCardInput {
  firstName: string;
  score: number;
  total: number;
  rank: number;
  players: number;
  /** Pre-built place wording, e.g. «المركز 1 من 2» or «تعادل — الأول مكرر من 2». */
  placeLabel?: string;
  subjectTitle: string;
}

export function isIosCanvasBlocked(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('ios-mobile');
}

function placeOf(input: ResultCardInput): string {
  return input.placeLabel || `المركز ${input.rank} من ${input.players}`;
}

export function buildResultShareText(input: ResultCardInput): string {
  return `${input.firstName} جاب ${input.score} من ${input.total} في تحدي «${input.subjectTitle}» على EXAM COMMUNITY — ${placeOf(input)}`;
}

export async function buildResultImage(input: ResultCardInput): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  if (isIosCanvasBlocked()) return null;

  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Backdrop
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#1A0305');
  bg.addColorStop(0.55, '#0D0102');
  bg.addColorStop(1, '#2A0306');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Glow
  const glow = ctx.createRadialGradient(W / 2, 260, 40, W / 2, 260, 620);
  glow.addColorStop(0, 'rgba(217,13,13,0.55)');
  glow.addColorStop(1, 'rgba(217,13,13,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, 800);

  ctx.textAlign = 'center';
  ctx.direction = 'rtl';

  ctx.fillStyle = '#FF6B6B';
  ctx.font = '900 40px Cairo, "Segoe UI", sans-serif';
  ctx.fillText('EXAM COMMUNITY', W / 2, 120);

  ctx.fillStyle = '#E8D6D6';
  ctx.font = '700 34px Cairo, "Segoe UI", sans-serif';
  ctx.fillText('نتيجة التحدي', W / 2, 190);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 96px Cairo, "Segoe UI", sans-serif';
  ctx.fillText(input.firstName, W / 2, 330);

  // Score ring
  const cx = W / 2;
  const cy = 640;
  const r = 210;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 34;
  ctx.stroke();
  const pct = input.total > 0 ? Math.max(0, Math.min(1, input.score / input.total)) : 0;
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
  ctx.strokeStyle = '#FF4B4B';
  ctx.lineWidth = 34;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 120px Cairo, "Segoe UI", sans-serif';
  ctx.fillText(`${input.score}/${input.total}`, cx, cy + 42);

  ctx.fillStyle = '#F4E6E6';
  ctx.font = '800 44px Cairo, "Segoe UI", sans-serif';
  ctx.fillText(placeOf(input), cx, cy + 300);

  ctx.fillStyle = '#D9C2C2';
  ctx.font = '700 32px Cairo, "Segoe UI", sans-serif';
  ctx.fillText(input.subjectTitle.slice(0, 40), cx, cy + 370);

  ctx.fillStyle = '#8A0A0A';
  ctx.font = '900 30px Cairo, "Segoe UI", sans-serif';
  ctx.fillText('the-exam-six.vercel.app', cx, H - 70);

  return await new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

export async function shareResultImage(input: ResultCardInput): Promise<'shared' | 'downloaded' | 'text'> {
  const text = buildResultShareText(input);
  const blob = await buildResultImage(input);

  if (blob) {
    const file = new File([blob], 'exam-challenge-result.png', { type: 'image/png' });
    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], text });
        return 'shared';
      } catch {
        /* fall through to download */
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'exam-challenge-result.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return 'downloaded';
  }

  // iPhone / no canvas: share the words instead of a picture.
  const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void> };
  if (nav.share) {
    try {
      await nav.share({ text });
      return 'shared';
    } catch {
      /* ignore */
    }
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    /* ignore */
  }
  return 'text';
}
