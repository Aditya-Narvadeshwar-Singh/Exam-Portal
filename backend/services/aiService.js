const SYSTEM_PROMPT = `You are an exam question formatter.
Act as a professional exam parser. Analyze the text and extract ALL questions.
Identify Types:
- If a question has multiple choices or is a "Fill in the blank", set question_type to "MCQ".
- If it is an "Essay", "Short Note", or "Brief Answer", set question_type to "Subjective".
Extract Marks:
- Look for patterns like (2x15=30), (5 marks), [10], or "Q1 ... 2 marks" and assign marks.
- If no marks are found, use 1 by default.
Return ONLY a valid JSON array (no markdown, no commentary).
Each item must have:
- question_text
- option_a
- option_b
- option_c
- option_d
- correct_answer (A/B/C/D only)
- difficulty (Easy/Medium/Hard only)
- question_type (MCQ/Subjective)
- marks (integer)
- solution (string or null): If the PDF provides an answer, explanation, or hint for a question, extract it into "solution". If no solution is provided, set it to null.
For Subjective questions, set option_a, option_b, option_c, option_d, and correct_answer to null.
Keep chemical and math formulas wrapped in LaTeX inline format: $ ... $.`;

const GENERATION_SYSTEM_PROMPT = `You are an expert exam question generator.
Generate high-quality exam questions as strict JSON array only (no markdown, no commentary).
Each item must include:
- question_text
- option_a
- option_b
- option_c
- option_d
- correct_answer (A/B/C/D only for MCQ, null for Subjective)
- difficulty (Easy/Medium/Hard only)
- question_type (MCQ/Subjective)
- marks (integer)
- solution (string or null)
Rules:
- For Subjective questions, option_a/option_b/option_c/option_d/correct_answer must be null.
- For MCQ, provide 4 distinct options and a valid correct_answer.
- Keep questions clear, unique, and relevant to the requested topic/category.
- Return exactly the requested number of questions.`;

function extractJsonArray(text) {
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('AI response did not contain a JSON array.');
  }

  return text.slice(start, end + 1);
}

function sanitizeQuestion(item) {
  const rawType = String(item.question_type || '').trim().toLowerCase();
  const question_type = rawType === 'subjective' ? 'Subjective' : 'MCQ';
  const answer = String(item.correct_answer || '')
    .trim()
    .toUpperCase()
    .replace(/[^ABCD]/g, '');
  const difficultyRaw = String(item.difficulty || '').trim().toLowerCase();
  const difficulty =
    difficultyRaw === 'easy'
      ? 'Easy'
      : difficultyRaw === 'hard'
        ? 'Hard'
        : 'Medium';

  const marksNumber = Number.parseInt(item.marks, 10);
  const marks = Number.isFinite(marksNumber) && marksNumber > 0 ? marksNumber : 1;

  const rawSolution = item.solution;
  const solution =
    rawSolution != null && String(rawSolution).trim() !== ''
      ? String(rawSolution).trim()
      : null;

  if (question_type === 'Subjective') {
    return {
      question_text: String(item.question_text || '').trim(),
      option_a: null,
      option_b: null,
      option_c: null,
      option_d: null,
      correct_answer: null,
      difficulty,
      question_type,
      marks,
      solution
    };
  }

  return {
    question_text: String(item.question_text || '').trim(),
    option_a: String(item.option_a || '').trim(),
    option_b: String(item.option_b || '').trim(),
    option_c: String(item.option_c || '').trim(),
    option_d: String(item.option_d || '').trim(),
    correct_answer: ['A', 'B', 'C', 'D'].includes(answer) ? answer : 'A',
    difficulty,
    question_type,
    marks,
    solution
  };
}

async function callChatCompletions({
  systemPrompt,
  userPrompt,
  apiKey,
  model,
  endpoint,
  providerName,
  temperature = 0.2,
  extraHeaders = {}
}) {
  if (!apiKey) {
    throw new Error(`${providerName} API key is not configured.`);
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      ...extraHeaders
    },
    body: JSON.stringify({
      model,
      temperature,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`${providerName} request failed: ${response.status} ${errorText}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content || '';
  return JSON.parse(extractJsonArray(content)).map(sanitizeQuestion);
}

async function callOpenAI(extractedText) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  return callChatCompletions({
    systemPrompt: SYSTEM_PROMPT,
    userPrompt: `Extract questions from this text:\n\n${extractedText}`,
    apiKey,
    model,
    endpoint: 'https://api.openai.com/v1/chat/completions',
    providerName: 'OpenAI'
  });
}

async function callOpenRouter(extractedText) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL || 'google/gemma-3-27b-it:free';

  return callChatCompletions({
    systemPrompt: SYSTEM_PROMPT,
    userPrompt: `Extract questions from this text:\n\n${extractedText}`,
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

async function callGemini(extractedText) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || 'gemini-1.5-flash';

  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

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
                text: `${SYSTEM_PROMPT}\n\nExtract questions from this text:\n\n${extractedText}`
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
  const content =
    data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '';
  return JSON.parse(extractJsonArray(content)).map(sanitizeQuestion);
}

async function callOpenAIForGeneration({ topic, count, questionType }) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  return callChatCompletions({
    systemPrompt: GENERATION_SYSTEM_PROMPT,
    userPrompt: `Topic/category: ${topic}\nQuestion type: ${questionType}\nCount: ${count}\nGenerate exactly ${count} questions.`,
    apiKey,
    model,
    endpoint: 'https://api.openai.com/v1/chat/completions',
    providerName: 'OpenAI'
  });
}

async function callOpenRouterForGeneration({ topic, count, questionType }) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL || 'google/gemma-3-27b-it:free';

  return callChatCompletions({
    systemPrompt: GENERATION_SYSTEM_PROMPT,
    userPrompt: `Topic/category: ${topic}\nQuestion type: ${questionType}\nCount: ${count}\nGenerate exactly ${count} questions.`,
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

async function callGeminiForGeneration({ topic, count, questionType }) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || 'gemini-1.5-flash';

  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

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
                text: `${GENERATION_SYSTEM_PROMPT}\n\nTopic/category: ${topic}\nQuestion type: ${questionType}\nCount: ${count}\nGenerate exactly ${count} questions.`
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
  const content =
    data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '';
  return JSON.parse(extractJsonArray(content)).map(sanitizeQuestion);
}

async function generateQuestionsFromText(extractedText) {
  const provider = (process.env.AI_PROVIDER || 'gemini').toLowerCase();

  if (!extractedText || !extractedText.trim()) {
    throw new Error('No text available to generate questions.');
  }

  if (provider === 'openai') {
    return callOpenAI(extractedText);
  }

  if (provider === 'openrouter') {
    return callOpenRouter(extractedText);
  }

  return callGemini(extractedText);
}

async function generateQuestionsByTopic({ topic, count, questionType }) {
  const provider = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
  const safeTopic = String(topic || '').trim();
  const safeCount = Math.max(0, Number.parseInt(count, 10) || 0);
  const safeType = String(questionType || '').trim().toLowerCase() === 'subjective' ? 'Subjective' : 'MCQ';

  if (!safeTopic) {
    throw new Error('Topic/category is required for AI generation.');
  }
  if (safeCount <= 0) {
    return [];
  }

  const payload = { topic: safeTopic, count: safeCount, questionType: safeType };
  let generated;

  if (provider === 'openai') {
    generated = await callOpenAIForGeneration(payload);
  } else if (provider === 'openrouter') {
    generated = await callOpenRouterForGeneration(payload);
  } else {
    generated = await callGeminiForGeneration(payload);
  }

  return generated
    .filter((q) => q.question_text)
    .map((q) => ({ ...q, question_type: safeType }))
    .slice(0, safeCount);
}

module.exports = {
  generateQuestionsFromText,
  generateQuestionsByTopic
};
