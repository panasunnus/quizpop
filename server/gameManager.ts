import type { Server, Socket } from 'socket.io';
import type {
  ChoiceResult,
  GamePhase,
  LeaderboardEntry,
  PlayerResultPayload,
  PlayerSummary,
  PodiumPayload,
  QuestionForPlayer,
  QuestionResultPayload,
  Quiz,
} from '../shared/types.js';
import { getQuiz } from './db.js';

interface PlayerAnswerRecord {
  choiceId: string;
  isCorrect: boolean | null;
  pointsEarned: number;
}

interface PlayerState {
  id: string;
  nickname: string;
  score: number;
  streak: number;
  connected: boolean;
}

interface GameRoom {
  pin: string;
  hostSocketId: string;
  quiz: Quiz;
  phase: GamePhase;
  currentQuestionIndex: number;
  questionStartedAt: number;
  players: Map<string, PlayerState>;
  answers: Map<string, PlayerAnswerRecord>;
  timer: ReturnType<typeof setTimeout> | null;
}

const rooms = new Map<string, GameRoom>();
const socketToPin = new Map<string, { pin: string; role: 'host' | 'player' }>();

function generatePin(): string {
  for (let i = 0; i < 50; i++) {
    const pin = String(Math.floor(100000 + Math.random() * 900000));
    if (!rooms.has(pin)) return pin;
  }
  return String(Date.now()).slice(-6);
}

function clearRoomTimer(room: GameRoom): void {
  if (room.timer) {
    clearTimeout(room.timer);
    room.timer = null;
  }
}

function getPlayerSummaries(room: GameRoom): PlayerSummary[] {
  return Array.from(room.players.values()).map((p) => ({
    id: p.id,
    nickname: p.nickname,
    score: p.score,
    streak: p.streak,
    connected: p.connected,
  }));
}

function getSortedLeaderboard(room: GameRoom): LeaderboardEntry[] {
  const sorted = Array.from(room.players.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.nickname.localeCompare(b.nickname);
  });
  return sorted.map((p, idx) => ({
    playerId: p.id,
    nickname: p.nickname,
    score: p.score,
    streak: p.streak,
    rank: idx + 1,
  }));
}

function connectedPlayersCount(room: GameRoom): number {
  let count = 0;
  for (const p of room.players.values()) {
    if (p.connected) count += 1;
  }
  return count;
}

function startQuestion(io: Server, room: GameRoom, index: number): void {
  clearRoomTimer(room);
  const question = room.quiz.questions[index];
  if (!question) return;

  room.phase = 'get_ready';
  room.currentQuestionIndex = index;
  room.answers.clear();

  io.to(room.pin).emit('game:get_ready', {
    questionIndex: index,
    totalQuestions: room.quiz.questions.length,
    countdownSeconds: 3,
  });

  room.timer = setTimeout(() => {
    room.phase = 'question';
    room.questionStartedAt = Date.now();

    const payload: QuestionForPlayer = {
      index,
      total: room.quiz.questions.length,
      type: question.type,
      text: question.text,
      imageUrl: question.imageUrl,
      timeLimit: question.timeLimit,
      pointsMultiplier: question.pointsMultiplier,
      startedAt: room.questionStartedAt,
      choices: question.choices.map((c) => ({ id: c.id, text: c.text })),
    };

    io.to(room.pin).emit('game:question', payload);
    io.to(room.hostSocketId).emit('host:answer_count', {
      answered: 0,
      total: connectedPlayersCount(room),
    });

    room.timer = setTimeout(() => {
      endQuestion(io, room);
    }, question.timeLimit * 1000);
  }, 3000);
}

function endQuestion(io: Server, room: GameRoom): void {
  if (room.phase !== 'question') return;
  clearRoomTimer(room);
  room.phase = 'question_result';

  const question = room.quiz.questions[room.currentQuestionIndex];
  const counts = new Map<string, number>();
  for (const c of question.choices) {
    counts.set(c.id, 0);
  }
  for (const ans of room.answers.values()) {
    counts.set(ans.choiceId, (counts.get(ans.choiceId) ?? 0) + 1);
  }

  // Reset streak for players who did not answer (except poll)
  if (question.type !== 'poll') {
    for (const player of room.players.values()) {
      if (!room.answers.has(player.id)) {
        player.streak = 0;
      }
    }
  }

  const choicesResult: ChoiceResult[] = question.choices.map((c) => ({
    id: c.id,
    text: c.text,
    isCorrect: question.type === 'poll' ? false : c.isCorrect,
    count: counts.get(c.id) ?? 0,
  }));

  const isLastQuestion = room.currentQuestionIndex + 1 >= room.quiz.questions.length;
  const hostPayload: QuestionResultPayload = {
    questionIndex: room.currentQuestionIndex,
    totalQuestions: room.quiz.questions.length,
    type: question.type,
    text: question.text,
    choices: choicesResult,
    totalAnswers: room.answers.size,
    isLastQuestion,
  };

  io.to(room.hostSocketId).emit('game:question_result', hostPayload);

  const leaderboard = getSortedLeaderboard(room);
  const rankByPlayer = new Map<string, number>(leaderboard.map((e) => [e.playerId, e.rank]));

  for (const player of room.players.values()) {
    if (!player.connected) continue;
    const ans = room.answers.get(player.id);
    const playerPayload: PlayerResultPayload = {
      questionType: question.type,
      isCorrect:
        question.type === 'poll'
          ? null
          : ans
            ? ans.isCorrect
            : false,
      pointsEarned: ans?.pointsEarned ?? 0,
      totalScore: player.score,
      streak: player.streak,
      rank: rankByPlayer.get(player.id) ?? leaderboard.length,
      totalPlayers: leaderboard.length,
      selectedChoiceId: ans?.choiceId ?? null,
    };
    io.to(player.id).emit('game:player_result', playerPayload);
  }
}

function destroyRoom(io: Server, pin: string): void {
  const room = rooms.get(pin);
  if (!room) return;
  clearRoomTimer(room);
  io.to(pin).emit('room:closed');
  for (const player of room.players.values()) {
    socketToPin.delete(player.id);
  }
  socketToPin.delete(room.hostSocketId);
  rooms.delete(pin);
}

export function registerGameHandlers(io: Server): void {
  io.on('connection', (socket: Socket) => {
    socket.on(
      'host:create_room',
      (
        data: { quizId?: string },
        callback?: (res: { ok: boolean; pin?: string; quiz?: Quiz; error?: string }) => void
      ) => {
        const quizId = data?.quizId;
        if (!quizId) {
          callback?.({ ok: false, error: 'MISSING_QUIZ_ID' });
          return;
        }
        const quiz = getQuiz(quizId);
        if (!quiz) {
          callback?.({ ok: false, error: 'QUIZ_NOT_FOUND' });
          return;
        }
        if (!quiz.questions || quiz.questions.length === 0) {
          callback?.({ ok: false, error: 'EMPTY_QUIZ' });
          return;
        }

        // Clean up any previous room hosted by this socket
        const prev = socketToPin.get(socket.id);
        if (prev?.role === 'host') {
          destroyRoom(io, prev.pin);
        }

        const pin = generatePin();
        const room: GameRoom = {
          pin,
          hostSocketId: socket.id,
          quiz,
          phase: 'lobby',
          currentQuestionIndex: 0,
          questionStartedAt: 0,
          players: new Map(),
          answers: new Map(),
          timer: null,
        };

        rooms.set(pin, room);
        socketToPin.set(socket.id, { pin, role: 'host' });
        socket.join(pin);

        callback?.({ ok: true, pin, quiz });
      }
    );

    socket.on(
      'player:join',
      (
        data: { pin?: string; nickname?: string },
        callback?: (res: {
          ok: boolean;
          playerId?: string;
          quizTitle?: string;
          players?: PlayerSummary[];
          error?: string;
        }) => void
      ) => {
        const pin = String(data?.pin ?? '').trim();
        const nickname = String(data?.nickname ?? '').trim();

        if (!/^\d{6}$/.test(pin)) {
          callback?.({ ok: false, error: 'INVALID_PIN' });
          return;
        }
        const room = rooms.get(pin);
        if (!room) {
          callback?.({ ok: false, error: 'ROOM_NOT_FOUND' });
          return;
        }
        if (room.phase !== 'lobby') {
          callback?.({ ok: false, error: 'GAME_ALREADY_STARTED' });
          return;
        }
        if (nickname.length < 1 || nickname.length > 20) {
          callback?.({ ok: false, error: 'INVALID_NICKNAME' });
          return;
        }

        const duplicate = Array.from(room.players.values()).some(
          (p) => p.nickname.toLowerCase() === nickname.toLowerCase()
        );
        if (duplicate) {
          callback?.({ ok: false, error: 'NICKNAME_TAKEN' });
          return;
        }

        const player: PlayerState = {
          id: socket.id,
          nickname,
          score: 0,
          streak: 0,
          connected: true,
        };
        room.players.set(socket.id, player);
        socketToPin.set(socket.id, { pin, role: 'player' });
        socket.join(pin);

        const players = getPlayerSummaries(room);
        io.to(pin).emit('room:players_updated', { players });

        callback?.({
          ok: true,
          playerId: socket.id,
          quizTitle: room.quiz.title,
          players,
        });
      }
    );

    socket.on('host:start_game', (data?: { pin?: string }) => {
      const mapping = socketToPin.get(socket.id);
      const pin = data?.pin || mapping?.pin;
      if (!pin) return;
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id) return;
      if (room.phase !== 'lobby') return;

      startQuestion(io, room, 0);
    });

    socket.on(
      'player:submit_answer',
      (
        data: { pin?: string; choiceId?: string },
        callback?: (res: { ok: boolean; error?: string }) => void
      ) => {
        const mapping = socketToPin.get(socket.id);
        const pin = data?.pin || mapping?.pin;
        if (!pin) {
          callback?.({ ok: false, error: 'NOT_IN_ROOM' });
          return;
        }
        const room = rooms.get(pin);
        if (!room || room.phase !== 'question') {
          callback?.({ ok: false, error: 'QUESTION_CLOSED' });
          return;
        }
        const player = room.players.get(socket.id);
        if (!player) {
          callback?.({ ok: false, error: 'PLAYER_NOT_FOUND' });
          return;
        }
        if (room.answers.has(socket.id)) {
          callback?.({ ok: false, error: 'ALREADY_ANSWERED' });
          return;
        }

        const question = room.quiz.questions[room.currentQuestionIndex];
        const choice = question.choices.find((c) => c.id === data?.choiceId);
        if (!choice) {
          callback?.({ ok: false, error: 'INVALID_CHOICE' });
          return;
        }

        let isCorrect: boolean | null = null;
        let pointsEarned = 0;

        if (question.type !== 'poll') {
          isCorrect = Boolean(choice.isCorrect);
          if (isCorrect) {
            player.streak += 1;
            const totalMs = question.timeLimit * 1000;
            const elapsedMs = Date.now() - room.questionStartedAt;
            const remainingRatio = Math.max(0, Math.min(1, (totalMs - elapsedMs) / totalMs));
            const basePoints = Math.round((500 + 500 * remainingRatio) * question.pointsMultiplier);
            const streakBonus = Math.min((player.streak - 1) * 100, 500);
            pointsEarned = basePoints + streakBonus;
            player.score += pointsEarned;
          } else {
            player.streak = 0;
          }
        }

        room.answers.set(socket.id, {
          choiceId: choice.id,
          isCorrect,
          pointsEarned,
        });

        callback?.({ ok: true });

        const totalConnected = connectedPlayersCount(room);
        io.to(room.hostSocketId).emit('host:answer_count', {
          answered: room.answers.size,
          total: totalConnected,
        });

        const allConnectedAnswered =
          totalConnected > 0 &&
          Array.from(room.players.values())
            .filter((p) => p.connected)
            .every((p) => room.answers.has(p.id));

        if (allConnectedAnswered) {
          endQuestion(io, room);
        }
      }
    );

    socket.on('host:skip_question', (data?: { pin?: string }) => {
      const mapping = socketToPin.get(socket.id);
      const pin = data?.pin || mapping?.pin;
      if (!pin) return;
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id) return;
      if (room.phase === 'question') {
        endQuestion(io, room);
      }
    });

    socket.on('host:next', (data?: { pin?: string }) => {
      const mapping = socketToPin.get(socket.id);
      const pin = data?.pin || mapping?.pin;
      if (!pin) return;
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id) return;

      if (room.phase === 'question_result') {
        const isLast = room.currentQuestionIndex + 1 >= room.quiz.questions.length;
        const leaderboard = getSortedLeaderboard(room);
        if (isLast) {
          room.phase = 'podium';
          const payload: PodiumPayload = {
            podium: leaderboard.slice(0, 3),
            allPlayers: leaderboard,
          };
          io.to(room.pin).emit('game:podium', payload);
        } else {
          room.phase = 'leaderboard';
          io.to(room.pin).emit('game:leaderboard', { leaderboard });
        }
      } else if (room.phase === 'leaderboard') {
        startQuestion(io, room, room.currentQuestionIndex + 1);
      }
    });

    socket.on('host:end_game', (data?: { pin?: string }) => {
      const mapping = socketToPin.get(socket.id);
      const pin = data?.pin || mapping?.pin;
      if (!pin) return;
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id) return;
      destroyRoom(io, pin);
    });

    socket.on('disconnect', () => {
      const mapping = socketToPin.get(socket.id);
      if (!mapping) return;
      socketToPin.delete(socket.id);
      const room = rooms.get(mapping.pin);
      if (!room) return;

      if (mapping.role === 'host') {
        destroyRoom(io, mapping.pin);
        return;
      }

      const player = room.players.get(socket.id);
      if (!player) return;

      if (room.phase === 'lobby') {
        room.players.delete(socket.id);
      } else {
        player.connected = false;
      }

      io.to(room.pin).emit('room:players_updated', {
        players: getPlayerSummaries(room),
      });

      if (room.phase === 'question') {
        const totalConnected = connectedPlayersCount(room);
        io.to(room.hostSocketId).emit('host:answer_count', {
          answered: room.answers.size,
          total: totalConnected,
        });
        const allConnectedAnswered =
          totalConnected > 0 &&
          Array.from(room.players.values())
            .filter((p) => p.connected)
            .every((p) => room.answers.has(p.id));
        if (allConnectedAnswered) {
          endQuestion(io, room);
        }
      }
    });
  });
}
