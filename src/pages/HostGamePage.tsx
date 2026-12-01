import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  Copy,
  Flame,
  LogOut,
  Play,
  RotateCcw,
  SkipForward,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  GamePhase,
  LeaderboardEntry,
  PlayerSummary,
  PodiumPayload,
  QuestionForPlayer,
  QuestionResultPayload,
  Quiz,
} from '@shared/types';
import { useLanguage } from '../i18n/LanguageContext';
import { getSocket } from '../utils/socket';
import { sound } from '../utils/sound';
import { AnswerButton } from '../components/AnswerButton';
import { CountdownRing } from '../components/CountdownRing';
import { BarChart } from '../components/BarChart';
import { Podium } from '../components/Podium';

export const HostGamePage: React.FC = () => {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [pin, setPin] = useState<string | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [players, setPlayers] = useState<PlayerSummary[]>([]);
  const [lanIp, setLanIp] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [muted, setMuted] = useState(() => sound.isMuted());
  const [error, setError] = useState<string | null>(null);
  const [roomNonce, setRoomNonce] = useState(0);

  const [readyInfo, setReadyInfo] = useState({ questionIndex: 0, totalQuestions: 0, countdown: 3 });
  const [currentQuestion, setCurrentQuestion] = useState<QuestionForPlayer | null>(null);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [answerCount, setAnswerCount] = useState({ answered: 0, total: 0 });
  const [questionResult, setQuestionResult] = useState<QuestionResultPayload | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [podiumData, setPodiumData] = useState<PodiumPayload | null>(null);

  const prevPlayersLen = useRef(0);
  const lastTickSec = useRef<number>(-1);
  const activePinRef = useRef<string | null>(null);

  useEffect(() => {
    fetch('/api/network-info')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { lanIp: string | null } | null) => {
        if (data?.lanIp) setLanIp(data.lanIp);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!quizId) return;
    const socket = getSocket();

    setError(null);
    setPin(null);
    setPhase('lobby');
    setPlayers([]);
    setPodiumData(null);
    prevPlayersLen.current = 0;

    const handlePlayersUpdated = (data: { players: PlayerSummary[] }) => {
      if (data.players.length > prevPlayersLen.current) {
        sound.playJoin();
      }
      prevPlayersLen.current = data.players.length;
      setPlayers(data.players);
    };

    const handleGetReady = (data: {
      questionIndex: number;
      totalQuestions: number;
      countdownSeconds: number;
    }) => {
      setPhase('get_ready');
      setReadyInfo({
        questionIndex: data.questionIndex,
        totalQuestions: data.totalQuestions,
        countdown: data.countdownSeconds,
      });
    };

    const handleQuestion = (q: QuestionForPlayer) => {
      setPhase('question');
      setCurrentQuestion(q);
      setTimeRemaining(q.timeLimit);
      lastTickSec.current = q.timeLimit;
    };

    const handleAnswerCount = (data: { answered: number; total: number }) => {
      setAnswerCount(data);
    };

    const handleQuestionResult = (res: QuestionResultPayload) => {
      setPhase('question_result');
      setQuestionResult(res);
      sound.playReveal();
    };

    const handleLeaderboard = (data: { leaderboard: LeaderboardEntry[] }) => {
      setPhase('leaderboard');
      setLeaderboard(data.leaderboard);
    };

    const handlePodium = (data: PodiumPayload) => {
      setPhase('podium');
      setPodiumData(data);
      sound.playPodium();
    };

    socket.on('room:players_updated', handlePlayersUpdated);
    socket.on('game:get_ready', handleGetReady);
    socket.on('game:question', handleQuestion);
    socket.on('host:answer_count', handleAnswerCount);
    socket.on('game:question_result', handleQuestionResult);
    socket.on('game:leaderboard', handleLeaderboard);
    socket.on('game:podium', handlePodium);

    socket.emit(
      'host:create_room',
      { quizId },
      (res: { ok: boolean; pin?: string; quiz?: Quiz; error?: string }) => {
        if (!res.ok || !res.pin || !res.quiz) {
          setError(t('hostErrorLoad'));
          return;
        }
        activePinRef.current = res.pin;
        setPin(res.pin);
        setQuiz(res.quiz);
      }
    );

    return () => {
      socket.off('room:players_updated', handlePlayersUpdated);
      socket.off('game:get_ready', handleGetReady);
      socket.off('game:question', handleQuestion);
      socket.off('host:answer_count', handleAnswerCount);
      socket.off('game:question_result', handleQuestionResult);
      socket.off('game:leaderboard', handleLeaderboard);
      socket.off('game:podium', handlePodium);
      if (activePinRef.current) {
        socket.emit('host:end_game', { pin: activePinRef.current });
        activePinRef.current = null;
      }
    };
  }, [quizId, roomNonce]);

  // Get-ready visual countdown
  useEffect(() => {
    if (phase !== 'get_ready') return;
    const interval = setInterval(() => {
      setReadyInfo((prev) => ({ ...prev, countdown: Math.max(1, prev.countdown - 1) }));
    }, 1000);
    return () => clearInterval(interval);
  }, [phase]);

  // Question countdown timer
  useEffect(() => {
    if (phase !== 'question' || !currentQuestion) return;
    const interval = setInterval(() => {
      const elapsedSec = (Date.now() - currentQuestion.startedAt) / 1000;
      const rem = Math.max(0, currentQuestion.timeLimit - elapsedSec);
      setTimeRemaining(rem);
      const ceilSec = Math.ceil(rem);
      if (ceilSec !== lastTickSec.current && ceilSec > 0) {
        lastTickSec.current = ceilSec;
        sound.playTick(ceilSec <= 5);
      }
    }, 200);
    return () => clearInterval(interval);
  }, [phase, currentQuestion]);

  const joinBaseUrl = (() => {
    const { protocol, hostname, port, origin } = window.location;
    if ((hostname === 'localhost' || hostname === '127.0.0.1') && lanIp) {
      return `${protocol}//${lanIp}${port ? `:${port}` : ''}`;
    }
    return origin;
  })();

  const joinUrl = pin ? `${joinBaseUrl}/join?pin=${pin}` : '';

  const handleCopyLink = async () => {
    if (!joinUrl) return;
    await navigator.clipboard.writeText(joinUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleToggleMute = () => {
    setMuted(sound.toggleMute());
  };

  const handleStartGame = () => {
    if (!pin) return;
    getSocket().emit('host:start_game', { pin });
  };

  const handleSkipQuestion = () => {
    if (!pin) return;
    getSocket().emit('host:skip_question', { pin });
  };

  const handleNext = () => {
    if (!pin) return;
    getSocket().emit('host:next', { pin });
  };

  const handleEndGame = () => {
    if (pin) {
      getSocket().emit('host:end_game', { pin });
      activePinRef.current = null;
    }
    navigate('/');
  };

  if (error) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl bg-white/10 p-8 backdrop-blur border border-white/15">
          <p className="text-xl font-bold text-rose-200">{error}</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-6 rounded-2xl bg-white px-6 py-3 font-extrabold text-[#46178f] cursor-pointer"
          >
            {t('backHome')}
          </button>
        </div>
      </main>
    );
  }

  if (!pin || !quiz) {
    return (
      <main className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="font-display text-2xl font-bold animate-pulse">{t('hostConnecting')}</div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      {/* Host Top Utility Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-black/25 px-4 py-3 backdrop-blur-md border border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <span className="rounded-xl bg-amber-400 px-3 py-1 font-display text-sm font-extrabold text-purple-950">
            PIN: {pin}
          </span>
          <h1 className="truncate font-display text-lg font-bold text-white">{quiz.title}</h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMute}
            className="flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/25 cursor-pointer"
            title={muted ? t('soundOff') : t('soundOn')}
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-emerald-300" />}
            <span className="hidden sm:inline">{muted ? t('soundOff') : t('soundOn')}</span>
          </button>

          <button
            type="button"
            onClick={handleEndGame}
            className="flex items-center gap-1.5 rounded-xl bg-rose-500/80 px-3 py-2 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>{t('endGameBtn')}</span>
          </button>
        </div>
      </div>

      {/* LOBBY PHASE */}
      {phase === 'lobby' && (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          {/* PIN + QR Card */}
          <div className="flex flex-col items-center rounded-3xl bg-white p-6 text-slate-900 shadow-2xl text-center">
            <span className="text-xs font-extrabold uppercase tracking-widest text-slate-400">
              {t('lobbyPinLabel')}
            </span>
            <div className="mt-1 font-display text-5xl font-bold tracking-[0.14em] text-[#46178f]">
              {pin}
            </div>

            <div className="mt-5 rounded-3xl border-4 border-purple-100 bg-white p-4 shadow-inner">
              <QRCodeSVG value={joinUrl} size={190} level="M" />
            </div>
            <p className="mt-3 text-xs font-bold text-slate-500">{t('lobbyScanQr')}</p>

            <div className="mt-3 w-full rounded-xl bg-slate-100 px-3 py-2 text-xs font-mono text-slate-600 break-all">
              {joinUrl}
            </div>

            <button
              type="button"
              onClick={handleCopyLink}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-purple-100 py-2.5 text-sm font-bold text-[#46178f] hover:bg-purple-200 cursor-pointer"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? t('lobbyCopied') : t('lobbyCopyLink')}</span>
            </button>
          </div>

          {/* Players Waiting Area */}
          <div className="flex flex-col justify-between rounded-3xl bg-white/10 p-6 sm:p-8 backdrop-blur-md border border-white/15">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400 text-purple-950 shadow">
                    <Users className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-purple-200">
                      {t('lobbyPlayersJoined')}
                    </div>
                    <div className="font-display text-3xl font-bold text-white">
                      {players.length}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={players.length === 0}
                  onClick={handleStartGame}
                  className="btn-3d flex items-center gap-2 rounded-2xl bg-emerald-500 px-8 py-4 text-lg font-extrabold text-white shadow-[0_5px_0_#166534] hover:bg-emerald-400 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Play className="h-5 w-5 fill-current" />
                  <span>{t('lobbyStartBtn')}</span>
                </button>
              </div>

              {players.length === 0 ? (
                <div className="mt-10 rounded-3xl border-2 border-dashed border-white/20 bg-black/15 p-10 text-center">
                  <p className="text-lg font-semibold text-white/90">{t('lobbyWaitingPlayers')}</p>
                  <p className="mt-2 text-sm text-purple-200">{t('lobbyNeedPlayerHint')}</p>
                </div>
              ) : (
                <div className="mt-6 flex flex-wrap gap-3">
                  {players.map((p) => (
                    <div
                      key={p.id}
                      className="animate-pop-in rounded-2xl bg-white px-5 py-2.5 font-display text-lg font-bold text-[#46178f] shadow-lg"
                    >
                      {p.nickname}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* GET READY PHASE */}
      {phase === 'get_ready' && (
        <div className="mx-auto max-w-2xl py-16 text-center animate-pop-in">
          <div className="mb-4 inline-block rounded-full bg-white/15 px-5 py-1.5 text-sm font-bold text-amber-300">
            {t('questionProgress')} {readyInfo.questionIndex + 1} / {readyInfo.totalQuestions}
          </div>
          <h2 className="font-display text-4xl sm:text-6xl font-bold text-white">
            {t('getReadyTitle')}
          </h2>
          <div className="mx-auto mt-10 flex h-28 w-28 items-center justify-center rounded-full bg-amber-400 font-display text-6xl font-bold text-purple-950 shadow-2xl">
            {readyInfo.countdown}
          </div>
        </div>
      )}

      {/* ACTIVE QUESTION PHASE */}
      {phase === 'question' && currentQuestion && (
        <div className="space-y-6">
          {/* Header stats */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white/15 px-4 py-1.5 text-sm font-bold">
                {t('questionProgress')} {currentQuestion.index + 1} / {currentQuestion.total}
              </span>
              {currentQuestion.type === 'poll' && (
                <span className="rounded-full bg-sky-400 px-3.5 py-1 text-xs font-extrabold text-slate-950">
                  {t('pollBadge')}
                </span>
              )}
              {currentQuestion.type !== 'poll' && currentQuestion.pointsMultiplier === 2 && (
                <span className="rounded-full bg-amber-400 px-3.5 py-1 text-xs font-extrabold text-purple-950">
                  {t('doublePointsBadge')}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleSkipQuestion}
              className="btn-3d flex items-center gap-1.5 rounded-2xl bg-white px-4 py-2.5 text-sm font-extrabold text-[#46178f] shadow-[0_4px_0_#cbd5e1] hover:bg-slate-100 cursor-pointer"
            >
              <SkipForward className="h-4 w-4" />
              <span>{t('skipQuestionBtn')}</span>
            </button>
          </div>

          {/* Question Card */}
          <div className="rounded-3xl bg-white p-6 sm:p-8 text-center text-slate-900 shadow-2xl">
            <h2 className="font-display text-2xl sm:text-4xl font-bold leading-snug">
              {currentQuestion.text}
            </h2>

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-6">
              <div className="flex items-center justify-center">
                <div className="rounded-full bg-[#46178f] p-1 shadow-lg">
                  <CountdownRing remaining={timeRemaining} total={currentQuestion.timeLimit} size={96} />
                </div>
              </div>

              {currentQuestion.imageUrl && (
                <img
                  src={currentQuestion.imageUrl}
                  alt="Question"
                  className="max-h-56 rounded-2xl object-contain shadow-md mx-auto"
                />
              )}

              <div className="rounded-2xl bg-purple-100 px-6 py-4 text-center">
                <div className="font-display text-3xl font-bold text-[#46178f]">
                  {answerCount.answered} / {answerCount.total}
                </div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-purple-700">
                  {t('answeredCount')}
                </div>
              </div>
            </div>
          </div>

          {/* Choices display */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            {currentQuestion.choices.map((c, idx) => (
              <AnswerButton key={c.id} index={idx} text={c.text} disabled />
            ))}
          </div>
        </div>
      )}

      {/* QUESTION RESULT PHASE */}
      {phase === 'question_result' && questionResult && (
        <div className="space-y-6 animate-pop-in">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                {questionResult.type === 'poll' ? t('pollResultTitle') : t('questionResultTitle')}
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                {questionResult.text}
              </h2>
            </div>

            <button
              type="button"
              onClick={handleNext}
              className="btn-3d rounded-2xl bg-amber-400 px-7 py-3.5 text-base font-extrabold text-purple-950 shadow-[0_5px_0_#b45309] hover:bg-amber-300 cursor-pointer"
            >
              {questionResult.isLastQuestion ? t('nextPodiumBtn') : t('nextLeaderboardBtn')}
            </button>
          </div>

          <BarChart choices={questionResult.choices} questionType={questionResult.type} />
        </div>
      )}

      {/* LEADERBOARD PHASE */}
      {phase === 'leaderboard' && (
        <div className="mx-auto max-w-2xl space-y-6 animate-pop-in">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-3xl font-bold text-white flex items-center gap-3">
              <Trophy className="h-8 w-8 text-amber-300" />
              <span>{t('leaderboardTitle')}</span>
            </h2>

            <button
              type="button"
              onClick={handleNext}
              className="btn-3d rounded-2xl bg-emerald-500 px-7 py-3 text-base font-extrabold text-white shadow-[0_5px_0_#166534] hover:bg-emerald-400 cursor-pointer"
            >
              {t('nextQuestionBtn')}
            </button>
          </div>

          <div className="space-y-3">
            {leaderboard.slice(0, 5).map((entry, idx) => (
              <div
                key={entry.playerId}
                className={`flex items-center justify-between rounded-2xl px-5 py-4 shadow-lg ${
                  idx === 0
                    ? 'bg-gradient-to-r from-amber-300 to-amber-400 text-purple-950'
                    : 'bg-white text-slate-900'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span
                    className={`font-display flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg font-bold ${
                      idx === 0 ? 'bg-purple-950 text-amber-300' : 'bg-[#46178f] text-white'
                    }`}
                  >
                    {entry.rank}
                  </span>
                  <span className="truncate font-display text-xl font-bold">{entry.nickname}</span>
                  {entry.streak >= 2 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-orange-500 px-2.5 py-0.5 text-xs font-extrabold text-white">
                      <Flame className="h-3.5 w-3.5 fill-current" />
                      {entry.streak}
                    </span>
                  )}
                </div>

                <span className="font-display text-xl font-bold">
                  {entry.score.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PODIUM PHASE */}
      {phase === 'podium' && podiumData && (
        <div className="space-y-8 py-4">
          <Podium podium={podiumData.podium} allPlayers={podiumData.allPlayers} />

          <div className="relative z-20 flex flex-wrap justify-center gap-4">
            <button
              type="button"
              onClick={() => setRoomNonce((n) => n + 1)}
              className="btn-3d flex items-center gap-2 rounded-2xl bg-emerald-500 px-7 py-3.5 text-base font-extrabold text-white shadow-[0_5px_0_#166534] hover:bg-emerald-400 cursor-pointer"
            >
              <RotateCcw className="h-5 w-5" />
              <span>{t('playAgainBtn')}</span>
            </button>

            <button
              type="button"
              onClick={handleEndGame}
              className="btn-3d rounded-2xl bg-white px-7 py-3.5 text-base font-extrabold text-[#46178f] shadow-[0_5px_0_#cbd5e1] hover:bg-slate-100 cursor-pointer"
            >
              {t('backHome')}
            </button>
          </div>
        </div>
      )}
    </main>
  );
};
