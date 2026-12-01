import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Flame,
  Gamepad2,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import type {
  LeaderboardEntry,
  PlayerResultPayload,
  PodiumPayload,
  QuestionForPlayer,
} from '@shared/types';
import { useLanguage } from '../i18n/LanguageContext';
import { getSocket } from '../utils/socket';
import { sound } from '../utils/sound';
import { AnswerButton } from '../components/AnswerButton';
import { CountdownRing } from '../components/CountdownRing';

type PlayerViewPhase =
  | 'join'
  | 'lobby'
  | 'get_ready'
  | 'question'
  | 'answered'
  | 'question_result'
  | 'leaderboard'
  | 'podium'
  | 'closed';

export const JoinGamePage: React.FC = () => {
  const { t } = useLanguage();
  const [searchParams] = useSearchParams();

  const [pin, setPin] = useState(() => (searchParams.get('pin') || '').replace(/\D/g, '').slice(0, 6));
  const [nickname, setNickname] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [phase, setPhase] = useState<PlayerViewPhase>('join');
  const [playerId, setPlayerId] = useState<string>('');
  const [quizTitle, setQuizTitle] = useState<string>('');
  const [readyInfo, setReadyInfo] = useState({ questionIndex: 0, totalQuestions: 0 });
  const [question, setQuestion] = useState<QuestionForPlayer | null>(null);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [result, setResult] = useState<PlayerResultPayload | null>(null);
  const [myStanding, setMyStanding] = useState<LeaderboardEntry | null>(null);
  const [totalPlayers, setTotalPlayers] = useState(0);

  useEffect(() => {
    const paramPin = searchParams.get('pin');
    if (paramPin && phase === 'join') {
      setPin(paramPin.replace(/\D/g, '').slice(0, 6));
    }
  }, [searchParams, phase]);

  useEffect(() => {
    const socket = getSocket();

    const onGetReady = (data: { questionIndex: number; totalQuestions: number }) => {
      setPhase('get_ready');
      setReadyInfo(data);
      setSelectedChoiceId(null);
      setResult(null);
    };

    const onQuestion = (q: QuestionForPlayer) => {
      setPhase('question');
      setQuestion(q);
      setTimeRemaining(q.timeLimit);
      setSelectedChoiceId(null);
    };

    const onPlayerResult = (res: PlayerResultPayload) => {
      setPhase('question_result');
      setResult(res);
      if (res.questionType !== 'poll') {
        if (res.isCorrect) sound.playCorrect();
        else sound.playWrong();
      } else {
        sound.playReveal();
      }
    };

    const onLeaderboard = (data: { leaderboard: LeaderboardEntry[] }) => {
      setPhase('leaderboard');
      setTotalPlayers(data.leaderboard.length);
      const me = data.leaderboard.find((e) => e.playerId === socket.id || e.playerId === playerId) || null;
      setMyStanding(me);
    };

    const onPodium = (data: PodiumPayload) => {
      setPhase('podium');
      setTotalPlayers(data.allPlayers.length);
      const me = data.allPlayers.find((e) => e.playerId === socket.id || e.playerId === playerId) || null;
      setMyStanding(me);
      sound.playPodium();
    };

    const onRoomClosed = () => {
      setPhase('closed');
    };

    socket.on('game:get_ready', onGetReady);
    socket.on('game:question', onQuestion);
    socket.on('game:player_result', onPlayerResult);
    socket.on('game:leaderboard', onLeaderboard);
    socket.on('game:podium', onPodium);
    socket.on('room:closed', onRoomClosed);

    return () => {
      socket.off('game:get_ready', onGetReady);
      socket.off('game:question', onQuestion);
      socket.off('game:player_result', onPlayerResult);
      socket.off('game:leaderboard', onLeaderboard);
      socket.off('game:podium', onPodium);
      socket.off('room:closed', onRoomClosed);
    };
  }, [playerId]);

  useEffect(() => {
    if (phase !== 'question' || !question) return;
    const interval = setInterval(() => {
      const elapsedSec = (Date.now() - question.startedAt) / 1000;
      setTimeRemaining(Math.max(0, question.timeLimit - elapsedSec));
    }, 200);
    return () => clearInterval(interval);
  }, [phase, question]);

  const mapErrorCode = (code?: string): string => {
    switch (code) {
      case 'INVALID_PIN':
        return t('errInvalidPin');
      case 'ROOM_NOT_FOUND':
        return t('errRoomNotFound');
      case 'GAME_ALREADY_STARTED':
        return t('errGameStarted');
      case 'INVALID_NICKNAME':
        return t('errInvalidNickname');
      case 'NICKNAME_TAKEN':
        return t('errNicknameTaken');
      default:
        return t('errRoomNotFound');
    }
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanPin = pin.trim();
    const cleanNick = nickname.trim();

    if (!/^\d{6}$/.test(cleanPin)) {
      setError(t('errInvalidPin'));
      return;
    }
    if (!cleanNick) {
      setError(t('errInvalidNickname'));
      return;
    }

    setJoining(true);
    const socket = getSocket();
    socket.emit(
      'player:join',
      { pin: cleanPin, nickname: cleanNick },
      (res: { ok: boolean; playerId?: string; quizTitle?: string; error?: string }) => {
        setJoining(false);
        if (!res.ok) {
          setError(mapErrorCode(res.error));
          return;
        }
        sound.playJoin();
        setPlayerId(res.playerId || socket.id || '');
        setQuizTitle(res.quizTitle || '');
        setPhase('lobby');
      }
    );
  };

  const handleSelectChoice = (choiceId: string) => {
    if (phase !== 'question' || !question) return;
    setSelectedChoiceId(choiceId);
    setPhase('answered');
    sound.playSubmit();

    getSocket().emit(
      'player:submit_answer',
      { pin, choiceId },
      (res: { ok: boolean }) => {
        if (!res.ok) {
          // Wait for server question_result
        }
      }
    );
  };

  const resetToJoin = () => {
    setPhase('join');
    setError(null);
    setResult(null);
    setMyStanding(null);
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-72px)] max-w-2xl flex-col justify-center px-4 py-6">
      {/* JOIN FORM */}
      {phase === 'join' && (
        <form
          onSubmit={handleJoin}
          className="animate-pop-in rounded-3xl bg-white p-6 sm:p-8 text-slate-900 shadow-2xl"
        >
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#46178f] text-amber-300 shadow-lg">
              <Gamepad2 className="h-8 w-8" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#46178f]">
              {t('joinPageTitle')}
            </h1>
          </div>

          {error && (
            <div className="mb-4 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-bold text-rose-700 text-center">
              {error}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-slate-500">
                {t('lobbyPinLabel')}
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={t('pinPlaceholder')}
                className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-3.5 text-center font-display text-2xl font-bold tracking-[0.25em] text-slate-900 placeholder:text-base placeholder:tracking-normal placeholder:font-sans focus:border-[#46178f] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-slate-500">
                {t('nicknameLabel')}
              </label>
              <input
                type="text"
                maxLength={20}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder={t('nicknamePlaceholder')}
                className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-3.5 text-center text-lg font-bold text-slate-900 focus:border-[#46178f] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={joining}
              className="btn-3d mt-2 w-full rounded-2xl bg-[#26890c] py-4 text-lg font-extrabold text-white shadow-[0_5px_0_#165506] hover:bg-[#2fa310] disabled:opacity-60 cursor-pointer"
            >
              {joining ? t('joining') : t('enterGameBtn')}
            </button>
          </div>
        </form>
      )}

      {/* LOBBY WAIT */}
      {phase === 'lobby' && (
        <div className="animate-pop-in rounded-3xl bg-white/10 p-8 text-center backdrop-blur-md border border-white/15">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-400 text-purple-950 shadow-lg">
            <Sparkles className="h-8 w-8" />
          </div>
          <h2 className="font-display text-3xl font-bold text-white">{t('playerInLobbyTitle')}</h2>
          <div className="mt-4 inline-block rounded-2xl bg-white px-6 py-2.5 font-display text-2xl font-bold text-[#46178f] shadow">
            {nickname}
          </div>
          {quizTitle && <p className="mt-4 text-sm font-bold text-amber-300">{quizTitle}</p>}
          <p className="mt-3 text-purple-100">{t('playerInLobbyWait')}</p>
        </div>
      )}

      {/* GET READY */}
      {phase === 'get_ready' && (
        <div className="animate-pop-in text-center py-10">
          <div className="mb-4 inline-block rounded-full bg-white/15 px-4 py-1 text-sm font-bold text-amber-300">
            {t('questionProgress')} {readyInfo.questionIndex + 1} / {readyInfo.totalQuestions}
          </div>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
            {t('playerGetReady')}
          </h2>
        </div>
      )}

      {/* ACTIVE QUESTION (shows question text + image + choice text on colored buttons) */}
      {phase === 'question' && question && (
        <div className="space-y-4 animate-pop-in">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold">
                {t('questionProgress')} {question.index + 1} / {question.total}
              </span>
              {question.type === 'poll' && (
                <span className="rounded-full bg-sky-400 px-3 py-1 text-xs font-extrabold text-slate-950">
                  {t('pollBadge')}
                </span>
              )}
              {question.type !== 'poll' && question.pointsMultiplier === 2 && (
                <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-purple-950">
                  {t('doublePointsBadge')}
                </span>
              )}
            </div>
            <CountdownRing remaining={timeRemaining} total={question.timeLimit} size={62} />
          </div>

          <div className="rounded-3xl bg-white p-5 text-center text-slate-900 shadow-xl">
            <h2 className="font-display text-xl sm:text-2xl font-bold leading-snug">
              {question.text}
            </h2>
            {question.imageUrl && (
              <img
                src={question.imageUrl}
                alt="Question"
                className="mx-auto mt-3 max-h-44 rounded-2xl object-contain"
              />
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {question.choices.map((c, idx) => (
              <AnswerButton
                key={c.id}
                index={idx}
                text={c.text}
                onClick={() => handleSelectChoice(c.id)}
                state={selectedChoiceId === c.id ? 'selected' : 'default'}
                compact
              />
            ))}
          </div>
        </div>
      )}

      {/* ANSWERED WAIT */}
      {phase === 'answered' && (
        <div className="animate-pop-in rounded-3xl bg-white/10 p-10 text-center backdrop-blur-md border border-white/15">
          <CheckCircle2 className="mx-auto h-16 w-16 text-amber-300 animate-bounce" />
          <h2 className="mt-4 font-display text-3xl font-bold text-white">
            {t('playerAnsweredTitle')}
          </h2>
          <p className="mt-2 text-purple-100">{t('playerAnsweredWait')}</p>
        </div>
      )}

      {/* QUESTION RESULT */}
      {phase === 'question_result' && result && (
        <div
          className={`animate-pop-in rounded-3xl p-8 text-center shadow-2xl ${
            result.questionType === 'poll'
              ? 'bg-sky-600'
              : result.isCorrect
                ? 'bg-emerald-600'
                : result.selectedChoiceId === null
                  ? 'bg-amber-600'
                  : 'bg-rose-600'
          }`}
        >
          {result.questionType === 'poll' ? (
            <Sparkles className="mx-auto h-16 w-16 text-white" />
          ) : result.isCorrect ? (
            <CheckCircle2 className="mx-auto h-16 w-16 text-white" />
          ) : result.selectedChoiceId === null ? (
            <Clock className="mx-auto h-16 w-16 text-white" />
          ) : (
            <XCircle className="mx-auto h-16 w-16 text-white" />
          )}

          <h2 className="mt-4 font-display text-3xl font-bold text-white">
            {result.questionType === 'poll'
              ? t('playerPollDoneTitle')
              : result.isCorrect
                ? t('playerCorrectTitle')
                : result.selectedChoiceId === null
                  ? t('playerTimeUpTitle')
                  : t('playerWrongTitle')}
          </h2>

          {result.questionType !== 'poll' && (
            <div className="mt-5 inline-block rounded-2xl bg-black/25 px-6 py-3 font-display text-3xl font-bold text-amber-300">
              +{result.pointsEarned.toLocaleString()} {t('pointsUnit')}
            </div>
          )}

          {result.streak >= 2 && (
            <div className="mt-3 flex items-center justify-center gap-1.5 text-sm font-extrabold text-orange-200">
              <Flame className="h-4 w-4 fill-current" />
              <span>
                {t('streakLabel')}: {result.streak}
              </span>
            </div>
          )}

          <div className="mt-6 grid grid-cols-2 gap-3 rounded-2xl bg-black/20 p-4 text-sm">
            <div>
              <div className="text-white/75">{t('playerTotalScore')}</div>
              <div className="font-display text-xl font-bold text-white">
                {result.totalScore.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-white/75">{t('playerCurrentRank')}</div>
              <div className="font-display text-xl font-bold text-amber-300">
                #{result.rank} {t('playerOutOf')} {result.totalPlayers}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LEADERBOARD VIEW */}
      {phase === 'leaderboard' && (
        <div className="animate-pop-in rounded-3xl bg-white/10 p-8 text-center backdrop-blur-md border border-white/15">
          <Trophy className="mx-auto h-14 w-14 text-amber-300" />
          <div className="mt-3 text-sm font-bold text-purple-200">{nickname}</div>
          {myStanding && (
            <>
              <div className="mt-2 font-display text-5xl font-bold text-amber-300">
                #{myStanding.rank}
              </div>
              <div className="text-sm text-white/80">
                {t('playerOutOf')} {totalPlayers}
              </div>
              <div className="mt-5 inline-block rounded-2xl bg-white px-6 py-3 font-display text-2xl font-bold text-[#46178f]">
                {myStanding.score.toLocaleString()} {t('pointsUnit')}
              </div>
            </>
          )}
        </div>
      )}

      {/* PODIUM FINISH */}
      {phase === 'podium' && (
        <div className="animate-pop-in rounded-3xl bg-gradient-to-br from-amber-400/25 to-purple-900/60 p-8 text-center backdrop-blur-md border border-amber-300/40">
          <Trophy className="mx-auto h-16 w-16 text-amber-300 animate-bounce" />
          <h2 className="mt-3 font-display text-3xl font-bold text-white">
            {t('playerPodiumFinish')}
          </h2>
          {myStanding && (
            <div className="mt-5 space-y-2">
              <div className="text-sm font-bold uppercase tracking-wider text-amber-200">
                {t('playerFinalRank')}
              </div>
              <div className="font-display text-6xl font-bold text-amber-300">
                #{myStanding.rank}
              </div>
              <div className="text-lg font-bold text-white">
                {myStanding.score.toLocaleString()} {t('pointsUnit')}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={resetToJoin}
            className="btn-3d mt-8 rounded-2xl bg-white px-7 py-3.5 text-base font-extrabold text-[#46178f] shadow-[0_5px_0_#cbd5e1] hover:bg-slate-100 cursor-pointer"
          >
            {t('joinAnotherBtn')}
          </button>
        </div>
      )}

      {/* ROOM CLOSED */}
      {phase === 'closed' && (
        <div className="animate-pop-in rounded-3xl bg-white/10 p-8 text-center backdrop-blur-md border border-white/15">
          <h2 className="font-display text-2xl font-bold text-white">{t('roomClosedTitle')}</h2>
          <p className="mt-2 text-purple-100">{t('roomClosedDesc')}</p>
          <button
            type="button"
            onClick={resetToJoin}
            className="btn-3d mt-6 rounded-2xl bg-amber-400 px-6 py-3 font-extrabold text-purple-950 shadow-[0_4px_0_#b45309] cursor-pointer"
          >
            {t('joinAnotherBtn')}
          </button>
        </div>
      )}
    </main>
  );
};
