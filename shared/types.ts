export type QuestionType = 'quiz' | 'true_false' | 'poll';

export interface Choice {
  id: string;
  text: string;
  isCorrect: boolean;
}

export interface Question {
  id: string;
  type: QuestionType;
  text: string;
  imageUrl?: string;
  timeLimit: number; // seconds (10, 20, 30, 60)
  pointsMultiplier: 1 | 2;
  choices: Choice[];
}

export interface Quiz {
  id: string;
  title: string;
  description: string;
  coverColor: string;
  questions: Question[];
  createdAt: string;
  updatedAt: string;
}

export type QuizInput = Omit<Quiz, 'id' | 'createdAt' | 'updatedAt'>;

export type GamePhase =
  | 'lobby'
  | 'get_ready'
  | 'question'
  | 'question_result'
  | 'leaderboard'
  | 'podium';

export interface PlayerSummary {
  id: string;
  nickname: string;
  score: number;
  streak: number;
  connected: boolean;
}

export interface ChoiceResult {
  id: string;
  text: string;
  isCorrect: boolean;
  count: number;
}

export interface QuestionForPlayer {
  index: number;
  total: number;
  type: QuestionType;
  text: string;
  imageUrl?: string;
  timeLimit: number;
  pointsMultiplier: 1 | 2;
  startedAt: number;
  choices: { id: string; text: string }[];
}

export interface QuestionResultPayload {
  questionIndex: number;
  totalQuestions: number;
  type: QuestionType;
  text: string;
  choices: ChoiceResult[];
  totalAnswers: number;
  isLastQuestion: boolean;
}

export interface PlayerResultPayload {
  questionType: QuestionType;
  isCorrect: boolean | null; // null for poll
  pointsEarned: number;
  totalScore: number;
  streak: number;
  rank: number;
  totalPlayers: number;
  selectedChoiceId: string | null;
}

export interface LeaderboardEntry {
  playerId: string;
  nickname: string;
  score: number;
  streak: number;
  rank: number;
}

export interface PodiumPayload {
  podium: LeaderboardEntry[];
  allPlayers: LeaderboardEntry[];
}
