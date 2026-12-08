
import { GoogleGenAI } from '@google/genai';

if (!process.env.GEMINI_API_KEY) {
  throw new Error('GEMINI_API_KEY is missing.');
}

export const gemini = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

export async function generateAnalysisPlan(question, columns) {
  const response = await gemini.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: `
You are the planning component of DataMind AI,
an education analytics assistant.

User question:
${question}

Available dataset columns:
${JSON.stringify(columns)}

Return only valid JSON with this structure:
{
  "operation": "department_average | filter_below | top_students | average | count | clarify",
  "column": "column name or null",
  "threshold": number or null,
  "limit": number or null,
  "explanation": "short explanation"
}

Rules:
- Never generate SQL.
- Only select operations from the list.
- Only use columns supplied above.
- If the question is ambiguous, choose clarify.
- If the user asks for "low" marks or attendance without a numeric threshold, choose clarify and ask what threshold to use.
- If the user asks to compare departments without specifying a metric, choose clarify and ask what metric to compare.
- For explicit thresholds such as marks below 40 or attendance below 75, choose filter_below with the matching column and threshold.
- Do not invent data or columns.
`
  });

  const raw = response.text?.trim();

  if (!raw) {
    throw new Error('Gemini returned an empty response.');
  }

  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/, '')
    .replace(/\s*```$/, '');

  return JSON.parse(cleaned);
}

export async function generateEducationInsights(statistics) {
  const response = await gemini.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: `
You are DataMind AI, an education analytics assistant.

Analyze the following calculated dataset statistics and identify
useful findings for teachers, academic coordinators, and administrators.

DATASET STATISTICS:
${JSON.stringify(statistics)}

Return ONLY valid JSON in this exact structure:
{
  "overview": "A short summary of the dataset",
  "insights": [
    {
      "title": "Short finding title",
      "priority": "high | medium | low",
      "category": "Performance | Attendance | Department | Data quality | Other",
      "evidence": "Specific evidence taken from the supplied statistics",
      "recommendation": "A practical action for the institution"
    }
  ]
}

Rules:
- Generate between 3 and 6 useful insights when the data supports them.
- Use only facts present in the supplied statistics.
- Never invent student names, marks, attendance figures, or percentages.
- Do not claim that a student is at risk unless the statistics support it.
- If attendance data is unavailable, do not make attendance claims.
- If marks or performance data is unavailable, do not make performance claims.
- Mention limitations when the dataset does not support a conclusion.
- Prioritize actionable findings over generic advice.
- Keep evidence concise and factual.
- Return valid JSON only. Do not include Markdown code fences.
`
  });

  const raw = response.text?.trim();

  if (!raw) {
    throw new Error('Gemini returned an empty insights response.');
  }

  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/, '')
    .replace(/\s*```$/, '');

  return JSON.parse(cleaned);
}
