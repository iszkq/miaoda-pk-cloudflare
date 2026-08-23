export type QuestionType = "fill" | "short" | "estimate" | "riddle";

export interface Question {
  id: string;
  category: string;
  type: QuestionType;
  prompt: string;
  hint?: string;
  answers?: string[];
  keywords?: Array<{ words: string[]; score: number }>;
  target?: number;
  tolerance?: number;
  passScore?: number;
  explanation: string;
  timeLimit: number;
  difficulty: 1 | 2 | 3;
}

export interface PublicQuestion extends Omit<Question, "answers" | "keywords" | "target" | "tolerance" | "passScore" | "explanation"> {}

export interface Player {
  id: string;
  nickname: string;
  avatar: string;
  rating: number;
  isBot?: boolean;
}

export interface AnswerResult {
  correct: boolean;
  score: number;
  similarity: number;
  normalized: string;
}
