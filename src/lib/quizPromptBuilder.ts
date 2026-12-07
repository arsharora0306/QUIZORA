import { SUPPORTED_QUESTION_TYPES } from './bulkQuestionImport'

export interface QuizPromptContext {
  title: string
  description: string
  durationMinutes: number
  questionsPerAttempt: number | null
}

export function buildQuizPrompt(context: QuizPromptContext): string {
  const count = context.questionsPerAttempt ?? 10
  const titleText = context.title.trim() || 'Untitled Assessment'
  const descText = context.description.trim() || 'General topic mastery'

  return [
    'Return ONLY a valid JSON array (no markdown prose outside the JSON).',
    `Use ONLY these auto-gradable question_type values: ${SUPPORTED_QUESTION_TYPES.join(', ')}.`,
    'NEVER include essay or open-ended subjective questions.',
    '',
    'Quiz Spec:',
    `- Title: ${titleText}`,
    `- Description: ${descText}`,
    `- Duration: ${context.durationMinutes} minutes`,
    `- Question Count: ${count}`,
    '',
    'Each JSON item must match:',
    '{',
    '  "question_type": "mcq" | "multiple_select" | "numerical" | "true_false" | "assertion_reason" | "case_study" | "one_word",',
    '  "difficulty": "easy" | "medium" | "hard",',
    '  "topic": string,',
    '  "prompt": string,',
    '  "points": number (> 0),',
    '  "negative_marks": number (>= 0),',
    '  "payload_json": object,',
    '  "answer_key_json": object',
    '}',
    '',
    'Type schemas:',
    '- mcq: payload_json={"options": string[]}, answer_key_json={"correctIndex": number}',
    '- multiple_select: payload_json={"options": string[], "scoringMode": "exact"|"partial"}, answer_key_json={"correctIndices": number[], "scoringMode": "exact"|"partial"}',
    '- numerical: payload_json={"unit"?: string}, answer_key_json={"target": number, "tolerance": number}',
    '- true_false: payload_json={}, answer_key_json={"answer": boolean}',
    '- assertion_reason: payload_json={"assertion": string, "reason": string, "options": [4 A/B/C/D strings]}, answer_key_json={"correctOption": "A"|"B"|"C"|"D"}',
    '- one_word: payload_json={"caseSensitive": false}, answer_key_json={"acceptedAnswers": string[]}',
    '- case_study: payload_json={"passage": string, "subquestions": [{"id": string, "prompt": string, "type": "mcq"|"true_false"|"numerical"|"one_word", "options"?: string[]}]}, answer_key_json={"answers": [{"id": string, "type": string, ...}]}',
  ].join('\n')
}
