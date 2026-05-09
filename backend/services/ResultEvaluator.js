function normalizeAnswerKey(v) {
  const normalized = String(v ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^ABCD]/g, '');
  return ['A', 'B', 'C', 'D'].includes(normalized) ? normalized : null;
}

function extractJsonObject(text) {
  // Best-effort extraction of the first JSON object in the output.
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('AI response did not contain a JSON object.');
  }
  const slice = text.slice(start, end + 1);
  return JSON.parse(slice);
}

function round2(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

async function callChatCompletions({
  extractedText,
  apiKey,
  model,
  endpoint,
  providerName,
  extraHeaders = {}
}) {
  if (!apiKey) throw new Error(`${providerName} API key is not configured.`);

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      ...extraHeaders
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content: 'You are a strict evaluator. Return only valid JSON as requested.'
        },
        { role: 'user', content: extractedText }
      ]
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`${providerName} request failed: ${response.status} ${errorText}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content || '';
  return content;
}

async function callOpenAI(promptText) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  return callChatCompletions({
    extractedText: promptText,
    apiKey,
    model,
    endpoint: 'https://api.openai.com/v1/chat/completions',
    providerName: 'OpenAI'
  });
}

async function callOpenRouter(promptText) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL || 'openai/gpt-oss-120b:free';
  return callChatCompletions({
    extractedText: promptText,
    apiKey,
    model,
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    providerName: 'OpenRouter',
    extraHeaders: {
      'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'http://localhost:5000',
      'X-Title': process.env.OPENROUTER_APP_NAME || 'Exam Portal'
    }
  });
}

async function callGemini(promptText) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || 'gemini-1.5-flash';

  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured.');

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: promptText
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.2
        }
      })
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini request failed: ${response.status} ${errorText}`);
  }

  const data = await response.json();
  return (
    data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || ''
  );
}

async function evaluateWithAI({ questionText, studentAnswer, maxMarks }) {
  const prompt = `You are an expert examiner. Context: ${questionText}. Student Answer: ${studentAnswer}. Based on accuracy and keywords, provide a score out of ${maxMarks} and a 1-sentence feedback. Return ONLY a valid JSON object: {"score": <number>, "feedback": <string>}.`;

  const provider = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
  try {
    const raw =
      provider === 'openai'
        ? await callOpenAI(prompt)
        : provider === 'openrouter'
          ? await callOpenRouter(prompt)
          : await callGemini(prompt);

    const parsed = extractJsonObject(raw);
    const scoreRaw = parsed?.score;
    const scoreNum = Number(scoreRaw);
    const max = Number(maxMarks);
    const boundedScore = Number.isFinite(scoreNum)
      ? round2(Math.max(0, Math.min(max, scoreNum)))
      : 0;

    const feedback = parsed?.feedback ? String(parsed.feedback).trim() : '';

    return { score: boundedScore, feedback: feedback || null };
  } catch (err) {
    // Fail-safe: don't block submission; admin can override later.
    return {
      score: 0,
      feedback: `AI evaluation failed: ${String(err?.message || err)}`.slice(0, 1000)
    };
  }
}

async function evaluateQuestion({ question, studentAnswer, maxMarksOverride = null }) {
  const questionType = question?.question_type || 'MCQ';
  const overrideMarks = Number(maxMarksOverride);
  const marks = Number.isFinite(overrideMarks) && overrideMarks > 0
    ? overrideMarks
    : Number.isFinite(Number(question?.marks))
      ? Number(question.marks)
      : 1;

  // Logic 1: exact match when correct_answer exists and question is objective.
  const correctKey = question?.correct_answer
    ? normalizeAnswerKey(question.correct_answer)
    : null;

  const studentKey = questionType === 'Subjective' ? null : normalizeAnswerKey(studentAnswer);

  const canExactMatch =
    questionType !== 'Subjective' && correctKey != null;

  if (canExactMatch) {
    const systemScore = studentKey === correctKey ? round2(marks) : 0;
    return {
      evaluation_method: 'exact_match',
      system_score: systemScore,
      ai_suggested_score: null,
      ai_suggested_feedback: null
    };
  }

  // Logic 2: AI evaluation when correct_answer missing or subjective.
  const { score, feedback } = await evaluateWithAI({
    questionText: String(question?.text || ''),
    studentAnswer: String(studentAnswer ?? ''),
    maxMarks: marks
  });

  return {
    evaluation_method: 'ai_evaluated',
    system_score: null,
    ai_suggested_score: score,
    ai_suggested_feedback: feedback
  };
}

module.exports = {
  evaluateQuestion
};

