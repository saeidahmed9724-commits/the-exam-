import { GoogleGenAI } from "@google/genai";
import { Question, UserAnswer } from "../types";

// Create the client only when a key is configured, so the app still renders
// (with AI grading disabled) when GEMINI_API_KEY is missing.
const apiKey = process.env.API_KEY;
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

// --- دالة توليد التغذية الراجعة السريعة (للإجابات الخاطئة) ---
export const generateQuickFeedback = async (
  questionText: string,
  correctAnswerText: string,
  wrongAnswerText: string
): Promise<string> => {
  if (!ai) {
    return `الإجابة الصحيحة: ${correctAnswerText}\nليه؟ لأن هذا هو التعريف الصحيح للمفهوم المذكور في السؤال.`; 
  }

  const prompt = `
    أنت معلم ذكي ومختصر جداً.
    السؤال: "${questionText}"
    الطالب اختار خطأ: "${wrongAnswerText}"
    الإجابة الصحيحة هي: "${correctAnswerText}"

    المطلوب: اشرح "ليه" الإجابة دي صحيحة في جملة واحدة قصيرة جداً (أقل من 15 كلمة).
    القواعد:
    1. ابدأ بعبارة "الإجابة الصحيحة: [الإجابة]" في سطر.
    2. السطر الثاني يبدأ بكلمة "ليه؟" ثم السبب.
    3. اربط السبب بكلمة مفتاحية من السؤال.
    4. لا تستخدم كلام معقد أو فلسفة.
    5. قم بوضع الكلمات المفتاحية المهمة بين علامتي نجمة **لتمييزها**.

    مثال للخرج المتوقع:
    الإجابة الصحيحة: التوجيه بالمنتج
    ليه؟ لأن السؤال ركز على **السلعة الجيدة** وده أساس هذا المفهوم.
  `;

  try {
    const response = await ai!.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        maxOutputTokens: 100,
        temperature: 0.3, // Low temperature for factual/direct answers
      }
    });

    return response.text || `الإجابة الصحيحة: ${correctAnswerText}\nليه؟ راجع المفهوم العلمي للسؤال.`;
  } catch (error) {
    console.error("AI Feedback Error:", error);
    return `الإجابة الصحيحة: ${correctAnswerText}`;
  }
};

// --- دالة تصحيح المقالي (موجودة سابقاً) ---
export const gradeEssayQuestions = async (
  questions: Question[],
  answers: UserAnswer[]
): Promise<{ questionId: string; score: number }[]> => {
  if (!ai) {
    console.warn("No API Key provided. Returning full marks for testing.");
    return questions.map(q => ({ questionId: q.id, score: 10 })); 
  }

  const essayWork = questions.filter(q => q.type === 'ESSAY').map(q => {
    const answer = answers.find(a => a.questionId === q.id)?.answer || "لا توجد إجابة";
    return {
      id: q.id,
      question: q.text,
      modelAnswer: q.modelAnswer || q.correctAnswer,
      studentAnswer: answer
    };
  });

  if (essayWork.length === 0) return [];

  const prompt = `
    أنت مصحح امتحانات عادل ولكنه متساهل ومرن. مهمتك هي تصحيح الأسئلة المقالية التالية.
    سأعطيك السؤال، الإجابة النموذجية، وإجابة الطالب.
    
    قواعد التصحيح الصارمة:
    1. إذا كانت إجابة الطالب قريبة من الإجابة النموذجية بنسبة 75% أو أكثر (من حيث المعنى والمنطق والفهم الصحيح للمفهوم)، امنحه الدرجة الكاملة (10 من 10) أو درجة عالية جداً (9 من 10).
    2. لا تحاسب على الأخطاء الإملائية أو اختلاف صياغة الجمل طالما المعنى والمفهوم المحاسبي صحيح.
    3. إذا كانت الإجابة صحيحة جزئياً، قيمها بناءً على نسبة الفهم.
    
    البيانات:
    ${JSON.stringify(essayWork, null, 2)}

    المطلوب:
    أرجع مصفوفة JSON تحتوي فقط على id السؤال والدرجة (score) من 10.
    Example format:
    [{"id": "q1", "score": 10}, {"id": "q2", "score": 5}]
  `;

  try {
    const response = await ai!.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      }
    });

    const text = response.text;
    if (!text) throw new Error("No response from AI");

    const parsed = JSON.parse(text);
    return parsed.map((p: any) => ({
      questionId: p.id,
      score: typeof p.score === 'number' ? p.score : 0
    }));

  } catch (error) {
    console.error("Error grading essay:", error);
    return essayWork.map(w => ({ questionId: w.id, score: 0 }));
  }
};
