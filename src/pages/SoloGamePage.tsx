import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Target,
  Trophy,
  User,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type { Question, Quiz } from '@shared/types';
import { useLanguage } from '../i18n/LanguageContext';
import { sound } from '../utils/sound';
import { AnswerButton } from '../components/AnswerButton';
import { CountdownRing } from '../components/CountdownRing';

type SoloPhase = 'setup' | 'playing' | 'summary';

interface MistakeRecord {
  question: Question;
  selectedText: string | null;
  correctText: string;
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const SoloGamePage: React.FC = () => {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => sound.isMuted());

  // Setup options
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [questionLimit, setQuestionLimit] = useState<number>(0); // 0 = All
  const [timerEnabled, setTimerEnabled] = useState(true);

  // Active game state
  const [phase, setPhase] = useState<SoloPhase>('setup');
  const [deck, setDeck] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);
  const [lastPoints, setLastPoints] = useState(0);
  const [lastIsCorrect, setLastIsCorrect] = useState<boolean | null>(null);

  // Cumulative stats
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [gradableCount, setGradableCount] = useState(0);
  const [mistakes, setMistakes] = useState<MistakeRecord[]>([]);

  const questionStartedAtRef = useRef<number>(Date.now());
  const lastTickSecRef = useRef<number>(-1);

  useEffect(() => {
    if (!quizId) return;
    setLoading(true);
    fetch(`/api/quizzes/${quizId}`)
      .then((r) => {
        if (!r.ok) throw new Error('Not found');
        return r.json();
      })
      .then((data: Quiz) => {
        setQuiz(data);
        setShuffleQuestions(data.questions.length > 10);
        setQuestionLimit(data.questions.length > 20 ? 20 : 0);
      })
      .catch(() => setError('Could not load quiz'))
      .finally(() => setLoading(false));
  }, [quizId]);

  const currentQuestion = deck[currentIdx] ?? null;

  const countOptions = useMemo(() => {
    if (!quiz) return [];
    const total = quiz.questions.length;
    return [10, 20, 30, 50].filter((n) => n < total);
  }, [quiz]);

  const handleToggleMute = () => {
    setMuted(sound.toggleMute());
  };

  const startSoloGame = () => {
    if (!quiz || quiz.questions.length === 0) return;
    let selected = shuffleQuestions ? shuffleArray(quiz.questions) : [...quiz.questions];
    if (questionLimit > 0 && questionLimit < selected.length) {
      selected = selected.slice(0, questionLimit);
    }

    setDeck(selected);
    setCurrentIdx(0);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setCorrectCount(0);
    setGradableCount(0);
    setMistakes([]);
    setSelectedChoiceId(null);
    setAnswered(false);
    setLastPoints(0);
    setLastIsCorrect(null);
    setTimeRemaining(selected[0].timeLimit);
    questionStartedAtRef.current = Date.now();
    lastTickSecRef.current = selected[0].timeLimit;
    setPhase('playing');
    sound.playJoin();
  };

  const finalizeQuestion = useCallback(
    (choiceId: string | null) => {
      if (answered || !currentQuestion) return;
      setAnswered(true);
      setSelectedChoiceId(choiceId);

      if (currentQuestion.type === 'poll') {
        setLastIsCorrect(null);
        setLastPoints(0);
        sound.playReveal();
        return;
      }

      setGradableCount((c) => c + 1);
      const chosen = choiceId
        ? currentQuestion.choices.find((c) => c.id === choiceId) ?? null
        : null;
      const isCorrect = Boolean(chosen?.isCorrect);
      setLastIsCorrect(isCorrect);

      if (isCorrect) {
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        setBestStreak((b) => Math.max(b, nextStreak));
        setCorrectCount((c) => c + 1);

        let basePoints = 1000 * currentQuestion.pointsMultiplier;
        if (timerEnabled) {
          const totalMs = currentQuestion.timeLimit * 1000;
          const elapsedMs = Date.now() - questionStartedAtRef.current;
          const remainingRatio = Math.max(0, Math.min(1, (totalMs - elapsedMs) / totalMs));
          basePoints = Math.round(
            (500 + 500 * remainingRatio) * currentQuestion.pointsMultiplier
          );
        }
        const streakBonus = Math.min((nextStreak - 1) * 100, 500);
        const earned = basePoints + streakBonus;
        setLastPoints(earned);
        setScore((s) => s + earned);
        sound.playCorrect();
      } else {
        setStreak(0);
        setLastPoints(0);
        const correctTexts = currentQuestion.choices
          .filter((c) => c.isCorrect)
          .map((c) => c.text)
          .join(', ');
        setMistakes((prev) => [
          ...prev,
          {
            question: currentQuestion,
            selectedText: chosen ? chosen.text : null,
            correctText: correctTexts,
          },
        ]);
        sound.playWrong();
      }
    },
    [answered, currentQuestion, streak, timerEnabled]
  );

  // Question countdown timer when enabled
  useEffect(() => {
    if (phase !== 'playing' || !timerEnabled || answered || !currentQuestion) return;
    const interval = setInterval(() => {
      const elapsedSec = (Date.now() - questionStartedAtRef.current) / 1000;
      const rem = Math.max(0, currentQuestion.timeLimit - elapsedSec);
      setTimeRemaining(rem);
      const ceilSec = Math.ceil(rem);
      if (ceilSec !== lastTickSecRef.current && ceilSec > 0) {
        lastTickSecRef.current = ceilSec;
        sound.playTick(ceilSec <= 5);
      }
      if (rem <= 0) {
        finalizeQuestion(null);
      }
    }, 150);
    return () => clearInterval(interval);
  }, [phase, timerEnabled, answered, currentQuestion, finalizeQuestion]);

  const handleNextQuestion = useCallback(() => {
    if (currentIdx + 1 >= deck.length) {
      setPhase('summary');
      sound.playPodium();
      return;
    }
    const nextIdx = currentIdx + 1;
    const nextQ = deck[nextIdx];
    setCurrentIdx(nextIdx);
    setSelectedChoiceId(null);
    setAnswered(false);
    setLastPoints(0);
    setLastIsCorrect(null);
    setTimeRemaining(nextQ.timeLimit);
    questionStartedAtRef.current = Date.now();
    lastTickSecRef.current = nextQ.timeLimit;
  }, [currentIdx, deck]);

  // Enter key shortcut to advance after answering
  useEffect(() => {
    if (phase !== 'playing' || !answered) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleNextQuestion();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, answered, handleNextQuestion]);

  if (loading) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-20 text-center font-display text-2xl font-bold">
        Loading...
      </main>
    );
  }

  if (error || !quiz) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl bg-white/10 p-8 backdrop-blur border border-white/15">
          <p className="text-xl font-bold text-rose-200">{error || 'Quiz not found'}</p>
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

  const accuracyPercent =
    gradableCount > 0 ? Math.round((correctCount / gradableCount) * 100) : 100;

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 sm:py-8">
      {/* Top Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-black/25 px-4 py-3 backdrop-blur-md border border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t('backHome')}</span>
          </button>
          <span className="inline-flex items-center gap-1 rounded-xl bg-indigo-500 px-2.5 py-1 text-xs font-extrabold text-white">
            <User className="h-3.5 w-3.5" />
            <span>{t('playSoloBtn')}</span>
          </span>
          <h1 className="truncate font-display text-base sm:text-lg font-bold text-white">
            {quiz.title}
          </h1>
        </div>

        <button
          type="button"
          onClick={handleToggleMute}
          className="flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/25 cursor-pointer"
        >
          {muted ? (
            <VolumeX className="h-4 w-4 text-rose-300" />
          ) : (
            <Volume2 className="h-4 w-4 text-emerald-300" />
          )}
          <span className="hidden sm:inline">{muted ? t('soundOff') : t('soundOn')}</span>
        </button>
      </div>

      {/* SETUP PHASE */}
      {phase === 'setup' && (
        <section className="animate-pop-in mx-auto max-w-xl rounded-3xl bg-white p-6 sm:p-8 text-slate-900 shadow-2xl">
          <div className="text-center">
            <div
              className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl text-white shadow-lg"
              style={{ backgroundColor: quiz.coverColor || '#46178f' }}
            >
              <User className="h-8 w-8" />
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#46178f]">
              {t('soloSetupTitle')}
            </h2>
            <p className="mt-1 text-sm font-semibold text-slate-500">
              {quiz.title} ({quiz.questions.length} {t('questionsCount')})
            </p>
          </div>

          <div className="mt-6 space-y-5">
            {/* Question Count */}
            <div>
              <label className="mb-2 block text-xs font-extrabold uppercase tracking-wider text-slate-500">
                {t('soloQuestionCountLabel')}
              </label>
              <div className="flex flex-wrap gap-2">
                {countOptions.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setQuestionLimit(n)}
                    className={`rounded-xl px-4 py-2 text-sm font-bold transition cursor-pointer ${
                      questionLimit === n
                        ? 'bg-[#46178f] text-white shadow'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {n} {t('questionsCount')}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setQuestionLimit(0)}
                  className={`rounded-xl px-4 py-2 text-sm font-bold transition cursor-pointer ${
                    questionLimit === 0
                      ? 'bg-[#46178f] text-white shadow'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {t('soloAllQuestions')} ({quiz.questions.length})
                </button>
              </div>
            </div>

            {/* Shuffle Toggle */}
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-4 border border-slate-200">
              <div className="flex items-center gap-3">
                <Shuffle className="h-5 w-5 text-[#46178f]" />
                <span className="font-bold text-slate-800">{t('soloShuffleLabel')}</span>
              </div>
              <button
                type="button"
                onClick={() => setShuffleQuestions((s) => !s)}
                className={`relative h-7 w-13 rounded-full transition-colors cursor-pointer ${
                  shuffleQuestions ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
                aria-pressed={shuffleQuestions}
              >
                <span
                  className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    shuffleQuestions ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Timer Toggle */}
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-4 border border-slate-200">
              <div className="flex items-center gap-3">
                <Clock className="h-5 w-5 text-[#46178f]" />
                <div>
                  <div className="font-bold text-slate-800">{t('soloTimerLabel')}</div>
                  <div className="text-xs text-slate-500">
                    {timerEnabled ? t('soloTimerOn') : t('soloTimerOff')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTimerEnabled((v) => !v)}
                className={`relative h-7 w-13 rounded-full transition-colors cursor-pointer ${
                  timerEnabled ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
                aria-pressed={timerEnabled}
              >
                <span
                  className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    timerEnabled ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
              onClick={startSoloGame}
              className="btn-3d flex w-full items-center justify-center gap-2 rounded-2xl bg-[#26890c] py-4 text-lg font-extrabold text-white shadow-[0_5px_0_#165506] hover:bg-[#2fa310] cursor-pointer"
            >
              <Play className="h-5 w-5 fill-current" />
              <span>{t('soloStartBtn')}</span>
            </button>
          </div>
        </section>
      )}

      {/* PLAYING PHASE */}
      {phase === 'playing' && currentQuestion && (
        <div className="space-y-5 animate-pop-in">
          {/* Stats & Timer Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white/15 px-4 py-1.5 text-sm font-bold">
                {t('questionProgress')} {currentIdx + 1} / {deck.length}
              </span>
              <span className="rounded-full bg-amber-400 px-4 py-1.5 font-display text-sm font-extrabold text-purple-950">
                {score.toLocaleString()} {t('pointsUnit')}
              </span>
              {streak >= 2 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-500 px-3 py-1.5 text-xs font-extrabold text-white">
                  <Flame className="h-3.5 w-3.5 fill-current" />
                  {streak}
                </span>
              )}
              {currentQuestion.type === 'poll' && (
                <span className="rounded-full bg-sky-400 px-3 py-1 text-xs font-extrabold text-slate-950">
                  {t('pollBadge')}
                </span>
              )}
              {currentQuestion.type !== 'poll' && currentQuestion.pointsMultiplier === 2 && (
                <span className="rounded-full bg-pink-500 px-3 py-1 text-xs font-extrabold text-white">
                  {t('doublePointsBadge')}
                </span>
              )}
            </div>

            {timerEnabled && (
              <CountdownRing
                remaining={answered ? 0 : timeRemaining}
                total={currentQuestion.timeLimit}
                size={68}
              />
            )}
          </div>

          {/* Question Card */}
          <div className="rounded-3xl bg-white p-6 sm:p-8 text-center text-slate-900 shadow-2xl">
            <h2 className="font-display text-xl sm:text-3xl font-bold leading-snug">
              {currentQuestion.text}
            </h2>
            {currentQuestion.imageUrl && (
              <img
                src={currentQuestion.imageUrl}
                alt="Question"
                className="mx-auto mt-4 max-h-52 rounded-2xl object-contain shadow"
              />
            )}
          </div>

          {/* Answer Choices */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            {currentQuestion.choices.map((c, idx) => {
              let btnState: 'default' | 'correct' | 'wrong' | 'dimmed' = 'default';
              if (answered) {
                if (currentQuestion.type === 'poll') {
                  btnState = c.id === selectedChoiceId ? 'correct' : 'dimmed';
                } else if (c.isCorrect) {
                  btnState = 'correct';
                } else if (c.id === selectedChoiceId) {
                  btnState = 'wrong';
                } else {
                  btnState = 'dimmed';
                }
              }

              return (
                <AnswerButton
                  key={c.id}
                  index={idx}
                  text={c.text}
                  disabled={answered}
                  onClick={() => finalizeQuestion(c.id)}
                  state={btnState}
                />
              );
            })}
          </div>

          {/* Immediate Feedback Banner + Next Button */}
          {answered && (
            <div
              className={`animate-pop-in flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5 shadow-xl ${
                currentQuestion.type === 'poll'
                  ? 'bg-sky-600'
                  : lastIsCorrect
                    ? 'bg-emerald-600'
                    : selectedChoiceId === null
                      ? 'bg-amber-600'
                      : 'bg-rose-600'
              }`}
            >
              <div className="flex items-center gap-3">
                {currentQuestion.type === 'poll' ? (
                  <Sparkles className="h-8 w-8 shrink-0 text-white" />
                ) : lastIsCorrect ? (
                  <CheckCircle2 className="h-8 w-8 shrink-0 text-white" />
                ) : selectedChoiceId === null ? (
                  <Clock className="h-8 w-8 shrink-0 text-white" />
                ) : (
                  <XCircle className="h-8 w-8 shrink-0 text-white" />
                )}

                <div>
                  <div className="font-display text-xl font-bold text-white">
                    {currentQuestion.type === 'poll'
                      ? t('playerPollDoneTitle')
                      : lastIsCorrect
                        ? `${t('playerCorrectTitle')} (+${lastPoints.toLocaleString()} ${t('pointsUnit')})`
                        : selectedChoiceId === null
                          ? t('playerTimeUpTitle')
                          : t('playerWrongTitle')}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleNextQuestion}
                className="btn-3d flex items-center gap-2 rounded-2xl bg-white px-6 py-3 text-base font-extrabold text-[#46178f] shadow-[0_4px_0_#cbd5e1] hover:bg-slate-100 cursor-pointer"
              >
                <span>
                  {currentIdx + 1 >= deck.length ? t('soloFinishBtn') : t('nextQuestionBtn')}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* SUMMARY PHASE */}
      {phase === 'summary' && (
        <section className="animate-pop-in space-y-6">
          <div className="rounded-3xl bg-white p-6 sm:p-8 text-center text-slate-900 shadow-2xl">
            <Trophy className="mx-auto h-14 w-14 text-amber-500 animate-bounce" />
            <h2 className="mt-2 font-display text-3xl font-bold text-[#46178f]">
              {t('soloResultTitle')}
            </h2>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl bg-purple-50 p-4 border border-purple-100">
                <div className="text-xs font-extrabold uppercase tracking-wider text-purple-600">
                  {t('playerTotalScore')}
                </div>
                <div className="mt-1 font-display text-3xl font-bold text-[#46178f]">
                  {score.toLocaleString()}
                </div>
              </div>

              <div className="rounded-2xl bg-emerald-50 p-4 border border-emerald-100">
                <div className="flex items-center justify-center gap-1 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                  <Target className="h-3.5 w-3.5" />
                  <span>{t('soloAccuracy')}</span>
                </div>
                <div className="mt-1 font-display text-3xl font-bold text-emerald-700">
                  {accuracyPercent}%
                </div>
                <div className="text-xs font-semibold text-emerald-600">
                  {correctCount} / {gradableCount}
                </div>
              </div>

              <div className="rounded-2xl bg-amber-50 p-4 border border-amber-100">
                <div className="flex items-center justify-center gap-1 text-xs font-extrabold uppercase tracking-wider text-amber-700">
                  <Flame className="h-3.5 w-3.5" />
                  <span>{t('soloBestStreak')}</span>
                </div>
                <div className="mt-1 font-display text-3xl font-bold text-amber-600">
                  {bestStreak}
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setPhase('setup')}
                className="btn-3d flex items-center gap-2 rounded-2xl bg-[#26890c] px-7 py-3.5 text-base font-extrabold text-white shadow-[0_5px_0_#165506] hover:bg-[#2fa310] cursor-pointer"
              >
                <RotateCcw className="h-5 w-5" />
                <span>{t('playAgainBtn')}</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/')}
                className="btn-3d rounded-2xl bg-slate-100 px-7 py-3.5 text-base font-extrabold text-slate-700 shadow-[0_5px_0_#cbd5e1] hover:bg-slate-200 cursor-pointer"
              >
                {t('backHome')}
              </button>
            </div>
          </div>

          {/* Review Mistakes */}
          <div className="rounded-3xl bg-white/10 p-6 backdrop-blur-md border border-white/15">
            <h3 className="font-display text-xl font-bold text-white mb-4">
              {t('soloReviewMistakes')} ({mistakes.length})
            </h3>

            {mistakes.length === 0 ? (
              <div className="rounded-2xl bg-emerald-500/20 border border-emerald-300/30 p-5 text-center font-bold text-emerald-100">
                {t('soloNoMistakes')}
              </div>
            ) : (
              <div className="space-y-3">
                {mistakes.map((m, i) => (
                  <div
                    key={`${m.question.id}-${i}`}
                    className="rounded-2xl bg-white p-4 text-slate-900 shadow"
                  >
                    <p className="font-bold text-slate-900">{m.question.text}</p>
                    <div className="mt-2 flex flex-wrap gap-3 text-sm">
                      <span className="rounded-lg bg-rose-50 px-3 py-1 font-semibold text-rose-700">
                        {t('soloYourAnswer')}: {m.selectedText ?? t('soloTimedOut')}
                      </span>
                      <span className="rounded-lg bg-emerald-50 px-3 py-1 font-bold text-emerald-700">
                        {t('soloCorrectAnswer')}: {m.correctText}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </main>
  );
};
