import type { AnswerResult, Question } from "./types";

const punctuation = /[\s\p{P}\p{S}]/gu;

export function normalizeAnswer(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("zh-CN")
    .replace(punctuation, "")
    .replace(/〇/g, "零");
}

function levenshtein(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = temp;
    }
  }
  return row[b.length];
}

function textSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

export function judgeAnswer(question: Question, raw: string): AnswerResult {
  const normalized = normalizeAnswer(raw);
  if (!normalized) return { correct: false, score: 0, similarity: 0, normalized };

  if (question.type === "estimate" && question.target != null) {
    const numeric = Number(raw.replace(/[^\d.-]/g, ""));
    if (!Number.isFinite(numeric)) return { correct: false, score: 0, similarity: 0, normalized };
    const tolerance = question.tolerance || Math.max(1, question.target * 0.2);
    const distance = Math.abs(numeric - question.target);
    const similarity = Math.max(0, 1 - distance / tolerance);
    return { correct: similarity >= 0.25, score: Math.round(similarity * 100), similarity, normalized };
  }

  if (question.type === "short" && question.keywords) {
    let score = 0;
    for (const group of question.keywords) {
      if (group.words.some((word) => normalized.includes(normalizeAnswer(word)))) score += group.score;
    }
    score = Math.min(100, score);
    return { correct: score >= (question.passScore ?? 50), score, similarity: score / 100, normalized };
  }

  const matches = (question.answers || []).map((answer) => textSimilarity(normalized, normalizeAnswer(answer)));
  const similarity = Math.max(0, ...matches);
  const answerLength = Math.max(1, normalized.length);
  const threshold = answerLength <= 2 ? 1 : answerLength <= 5 ? 0.8 : 0.84;
  return { correct: similarity >= threshold, score: similarity >= threshold ? 100 : 0, similarity, normalized };
}
