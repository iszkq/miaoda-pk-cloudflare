export type Screen = "home" | "matching" | "game" | "leaderboard";

export interface Player {
  id: string;
  nickname: string;
  avatar: string;
  rating: number;
  isBot?: boolean;
}

export interface PublicQuestion {
  id: string;
  category: string;
  type: "fill" | "short" | "estimate" | "riddle";
  prompt: string;
  hint?: string;
  explanation?: string;
  timeLimit: number;
  difficulty: number;
}

export interface GameState {
  id: string;
  players: Player[];
  round: number;
  totalRounds: number;
  phase: "playing" | "reveal" | "finished";
  roundStartedAt: number;
  roundEndsAt: number;
  revealEndsAt?: number;
  scores: Record<string, number>;
  health: Record<string, number>;
  streaks: Record<string, number>;
  question: PublicQuestion | null;
  myAnswer: { answer?: string; submittedAt?: number; score?: number; correct?: boolean; timedOut?: boolean };
  opponentAnswered: boolean;
  reveal: null | {
    acceptedAnswers: string[];
    explanation: string;
    results: Record<string, { answer?: string; score?: number; correct?: boolean; timedOut?: boolean }>;
    target?: number;
  };
  winnerId?: string;
  finishReason?: "score" | "health" | "forfeit" | "draw";
  ratingDeltas?: Record<string, number>;
  serverNow?: number;
}

export interface LeaderboardEntry extends Player {
  wins: number;
  losses: number;
  streak: number;
}
