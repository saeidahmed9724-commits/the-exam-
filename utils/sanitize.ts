import { z } from 'zod';

/**
 * Strips potentially dangerous HTML/script payloads from untrusted strings.
 * React already escapes text nodes, and this adds defense-in-depth before persistence.
 */
export function sanitizePlainText(input: unknown, maxLen = 4000): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Ensures external/embed URLs use safe protocols only (blocks javascript:, vbscript:, data:text/html).
 * Allows data:application/pdf, data:image/*, data:video/*, cloudblob://, idb://, http://, https://.
 */
export function sanitizeSafeUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('cloudblob://') || trimmed.startsWith('idb://')) {
    return trimmed;
  }
  if (/^data:(application\/pdf|image\/(png|jpeg|jpg|webp|gif)|video\/(mp4|webm|ogg));base64,/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed, 'https://the-exam-six.vercel.app');
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed;
    }
  } catch {
    return '';
  }
  return '';
}

export const QuestionInputSchema = z.object({
  id: z.string().min(1).max(120),
  text: z.string().min(1).max(3000),
  type: z.enum(['MCQ', 'TF', 'ESSAY']),
  subject: z.string().max(120).optional(),
  options: z.array(z.string().max(800)).max(6).optional(),
  correctAnswer: z.string().max(1000),
  modelAnswer: z.string().max(3000).optional(),
  isImportant: z.boolean().optional(),
});

export const NotificationInputSchema = z.object({
  title: z.string().trim().min(1, 'عنوان الإشعار مطلوب').max(180),
  body: z.string().trim().min(1, 'نص الإشعار مطلوب').max(1500),
  level: z.enum(['info', 'exam', 'urgent']).default('exam'),
  link: z.string().max(500).optional().default(''),
});

export const CalendarEventInputSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().trim().min(1, 'عنوان الحدث مطلوب').max(220),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'تاريخ غير صالح'),
  time: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
  category: z.enum(['exam', 'revision', 'deadline', 'live', 'general']).default('exam'),
  subjectTitle: z.string().max(200).optional(),
  description: z.string().max(1200).optional(),
  link: z.string().max(500).optional(),
});
