import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';

const rateBucket = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string, limit = 25, windowMs = 60_000): boolean {
  const now = Date.now();
  const cur = rateBucket.get(ip);
  if (!cur || now > cur.resetAt) {
    rateBucket.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (cur.count >= limit) return false;
  cur.count += 1;
  return true;
}

const FeedbackSchema = z.object({
  action: z.literal('feedback'),
  questionText: z.string().min(1).max(2000),
  correctAnswerText: z.string().min(1).max(1000),
  wrongAnswerText: z.string().max(1000).default(''),
});

const EssayGradeSchema = z.object({
  action: z.literal('grade_essays'),
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        question: z.string().min(1).max(2000),
        modelAnswer: z.string().max(2500),
        studentAnswer: z.string().max(2500),
      })
    )
    .max(20),
});

const RequestSchema = z.discriminatedUnion('action', [FeedbackSchema, EssayGradeSchema]);

async function withTimeout<T>(promise: Promise<T>, ms = 12000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('AI_TIMEOUT')), ms)
    ),
  ]);
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip =
    String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'anon')
      .split(',')[0]
      .trim();

  if (!checkRateLimit(ip)) {
    return res.status(429).json({ error: 'تم تجاوز الحد المسموح للطلبات، انتظر دقيقة.' });
  }

  const parsed = RequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'بيانات غير صالحة' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    if (parsed.data.action === 'feedback') {
      return res.status(200).json({
        text: `الإجابة الصحيحة: ${parsed.data.correctAnswerText}\nليه؟ لأن هذا هو المفهوم الصحيح للسؤال.`,
      });
    }
    return res.status(200).json({
      grades: parsed.data.items.map((it) => ({
        questionId: it.id,
        score: it.studentAnswer.trim().length > 3 ? 10 : 0,
      })),
    });
  }

  const ai = new GoogleGenAI({ apiKey });

  if (parsed.data.action === 'feedback') {
    const { questionText, correctAnswerText, wrongAnswerText } = parsed.data;
    const prompt = `أنت معلم ذكي ومختصر جداً.
السؤال: "${questionText}"
الطالب اختار خطأ: "${wrongAnswerText}"
الإجابة الصحيحة هي: "${correctAnswerText}"
اشرح "ليه" الإجابة دي صحيحة في سطرين فقط (أقل من 15 كلمة):
1. السطر الأول: "الإجابة الصحيحة: [الإجابة]"
2. السطر الثاني: "ليه؟ ..." مع تمييز الكلمات المهمة بـ **`;

    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: prompt,
          config: { maxOutputTokens: 120, temperature: 0.3 },
        })
      );
      return res.status(200).json({
        text:
          response.text ||
          `الإجابة الصحيحة: ${correctAnswerText}\nليه؟ راجع المفهوم العلمي للسؤال.`,
      });
    } catch {
      return res.status(200).json({
        text: `الإجابة الصحيحة: ${correctAnswerText}`,
      });
    }
  }

  // grade_essays
  const items = parsed.data.items;
  if (items.length === 0) return res.status(200).json({ grades: [] });

  const prompt = `أنت مصحح امتحانات عادل ومرن. قيم إجابات الطالب من 10 حسب المعنى والفهم دون التشدد الإملائي.
${JSON.stringify(items)}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  score: { type: Type.NUMBER },
                },
                required: ['id', 'score'],
              },
            },
          },
        }),
        14000
      );
      const raw = response.text || '[]';
      const arr = JSON.parse(raw);
      return res.status(200).json({
        grades: items.map((q) => {
          const found = Array.isArray(arr) ? arr.find((x: any) => x.id === q.id) : null;
          const score =
            found && typeof found.score === 'number'
              ? Math.max(0, Math.min(10, found.score))
              : 5;
          return { questionId: q.id, score };
        }),
      });
    } catch {
      if (attempt === 1) {
        return res.status(200).json({
          grades: items.map((q) => ({ questionId: q.id, score: 5 })),
        });
      }
    }
  }
}
