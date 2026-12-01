import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ImagePlus,
  Play,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { Choice, Question, QuestionType, Quiz } from '@shared/types';
import { useLanguage } from '../i18n/LanguageContext';
import { CHOICE_STYLES, ShapeIcon } from '../components/AnswerButton';

const COVER_COLORS = ['#7c3aed', '#0284c7', '#db2777', '#059669', '#d97706', '#dc2626'];

function uid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createEmptyQuestion(type: QuestionType = 'quiz', isThai = true): Question {
  if (type === 'true_false') {
    return {
      id: uid(),
      type: 'true_false',
      text: '',
      timeLimit: 20,
      pointsMultiplier: 1,
      choices: [
        { id: 'c1', text: isThai ? 'จริง (True)' : 'True', isCorrect: true },
        { id: 'c2', text: isThai ? 'เท็จ (False)' : 'False', isCorrect: false },
      ],
    };
  }
  return {
    id: uid(),
    type,
    text: '',
    timeLimit: 20,
    pointsMultiplier: 1,
    choices: [
      { id: 'c1', text: '', isCorrect: type !== 'poll' },
      { id: 'c2', text: '', isCorrect: false },
      { id: 'c3', text: '', isCorrect: false },
      { id: 'c4', text: '', isCorrect: false },
    ],
  };
}

export const CreatorPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { lang, t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [coverColor, setCoverColor] = useState(COVER_COLORS[0]);
  const [questions, setQuestions] = useState<Question[]>(() => [
    createEmptyQuestion('quiz', lang === 'th'),
  ]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const res = await fetch(`/api/quizzes/${id}`);
        if (!res.ok) throw new Error('Not found');
        const quiz = (await res.json()) as Quiz;
        setTitle(quiz.title);
        setDescription(quiz.description);
        setCoverColor(quiz.coverColor || COVER_COLORS[0]);
        setQuestions(quiz.questions.length ? quiz.questions : [createEmptyQuestion('quiz', lang === 'th')]);
      } catch {
        setError('Could not load quiz');
      } finally {
        setLoading(false);
      }
    })();
  }, [id, lang]);

  const currentQuestion = questions[activeIndex] ?? questions[0];

  const updateCurrentQuestion = (patch: Partial<Question>) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === activeIndex ? { ...q, ...patch } : q))
    );
  };

  const handleTypeChange = (nextType: QuestionType) => {
    if (!currentQuestion || currentQuestion.type === nextType) return;
    if (nextType === 'true_false') {
      updateCurrentQuestion({
        type: 'true_false',
        choices: [
          { id: 'c1', text: t('trueText'), isCorrect: true },
          { id: 'c2', text: t('falseText'), isCorrect: false },
        ],
      });
    } else if (nextType === 'poll') {
      const nextChoices: Choice[] =
        currentQuestion.choices.length >= 2
          ? currentQuestion.choices.map((c) => ({ ...c, isCorrect: false }))
          : createEmptyQuestion('poll', lang === 'th').choices;
      updateCurrentQuestion({
        type: 'poll',
        pointsMultiplier: 1,
        choices: nextChoices,
      });
    } else {
      const baseChoices =
        currentQuestion.type === 'true_false'
          ? [
              { id: 'c1', text: '', isCorrect: true },
              { id: 'c2', text: '', isCorrect: false },
              { id: 'c3', text: '', isCorrect: false },
              { id: 'c4', text: '', isCorrect: false },
            ]
          : currentQuestion.choices.map((c, idx) => ({
              ...c,
              isCorrect: idx === 0 && !currentQuestion.choices.some((x) => x.isCorrect) ? true : c.isCorrect,
            }));
      updateCurrentQuestion({
        type: 'quiz',
        choices: baseChoices,
      });
    }
  };

  const handleChoiceTextChange = (choiceIdx: number, text: string) => {
    const next = currentQuestion.choices.map((c, idx) =>
      idx === choiceIdx ? { ...c, text } : c
    );
    updateCurrentQuestion({ choices: next });
  };

  const handleToggleCorrect = (choiceIdx: number) => {
    if (currentQuestion.type === 'poll') return;
    if (currentQuestion.type === 'true_false') {
      const next = currentQuestion.choices.map((c, idx) => ({
        ...c,
        isCorrect: idx === choiceIdx,
      }));
      updateCurrentQuestion({ choices: next });
      return;
    }
    const next = currentQuestion.choices.map((c, idx) =>
      idx === choiceIdx ? { ...c, isCorrect: !c.isCorrect } : c
    );
    updateCurrentQuestion({ choices: next });
  };

  const handleAddChoice = () => {
    if (currentQuestion.choices.length >= 4) return;
    const nextId = `c${currentQuestion.choices.length + 1}-${Math.random().toString(36).slice(2, 5)}`;
    updateCurrentQuestion({
      choices: [...currentQuestion.choices, { id: nextId, text: '', isCorrect: false }],
    });
  };

  const handleRemoveChoice = (choiceIdx: number) => {
    if (currentQuestion.choices.length <= 2) return;
    const next = currentQuestion.choices.filter((_, idx) => idx !== choiceIdx);
    updateCurrentQuestion({ choices: next });
  };

  const handleAddQuestion = () => {
    const next = createEmptyQuestion('quiz', lang === 'th');
    setQuestions((prev) => [...prev, next]);
    setActiveIndex(questions.length);
  };

  const handleDeleteQuestion = (idx: number) => {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
    setActiveIndex((prevIdx) => {
      if (prevIdx >= questions.length - 1) return Math.max(0, questions.length - 2);
      if (idx < prevIdx) return prevIdx - 1;
      return prevIdx;
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('image', file);
      const res = await fetch('/api/upload', { method: 'POST', body: form });
      if (!res.ok) throw new Error('Upload failed');
      const data = (await res.json()) as { url: string };
      updateCurrentQuestion({ imageUrl: data.url });
    } catch {
      setError('Image upload failed');
    } finally {
      setUploading(false);
    }
  };

  const validate = (): string | null => {
    if (!title.trim()) return t('validationNeedTitle');
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.text.trim()) {
        setActiveIndex(i);
        return `${t('validationNeedQuestionText')} (#${i + 1})`;
      }
      if (q.choices.some((c) => !c.text.trim())) {
        setActiveIndex(i);
        return `${t('validationNeedChoiceText')} (#${i + 1})`;
      }
      if (q.type !== 'poll' && !q.choices.some((c) => c.isCorrect)) {
        setActiveIndex(i);
        return `${t('validationNeedCorrect')} ${i + 1}`;
      }
    }
    return null;
  };

  const handleSave = async (andHost: boolean) => {
    const validationErr = validate();
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        coverColor,
        questions,
      };
      const res = await fetch(isEditing ? `/api/quizzes/${id}` : '/api/quizzes', {
        method: isEditing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Failed to save');
      }
      const saved = (await res.json()) as Quiz;
      if (andHost) {
        navigate(`/host/${saved.id}`);
      } else {
        navigate('/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 text-center text-lg font-bold">
        Loading...
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
      {/* Top Action Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-sm font-bold text-white hover:bg-white/25"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t('backHome')}</span>
          </Link>
          <h1 className="font-display text-2xl font-bold text-white">
            {isEditing ? t('editPageTitle') : t('createPageTitle')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(false)}
            className="btn-3d flex items-center gap-2 rounded-2xl bg-white px-5 py-2.5 text-sm font-extrabold text-[#46178f] shadow-[0_4px_0_#cbd5e1] hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? t('saving') : t('saveBtn')}</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(true)}
            className="btn-3d flex items-center gap-2 rounded-2xl bg-emerald-500 px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_4px_0_#166534] hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>{t('saveAndHostBtn')}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-5 rounded-2xl border border-rose-300/50 bg-rose-500/30 px-4 py-3 text-sm font-bold text-white">
          {error}
        </div>
      )}

      {/* Quiz Metadata */}
      <section className="mb-6 grid gap-4 rounded-3xl bg-white/10 p-5 backdrop-blur-md border border-white/15 md:grid-cols-[1fr_1fr_auto]">
        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-purple-100">
            {t('quizTitleLabel')}
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('quizTitlePlaceholder')}
            className="w-full rounded-xl bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-purple-100">
            {t('quizDescLabel')}
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('quizDescPlaceholder')}
            className="w-full rounded-xl bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-purple-100">
            {t('coverColorLabel')}
          </label>
          <div className="flex items-center gap-2 py-1">
            {COVER_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCoverColor(c)}
                className={`h-8 w-8 rounded-full border-2 transition-transform cursor-pointer ${
                  coverColor === c ? 'scale-110 border-white ring-2 ring-amber-300' : 'border-white/40'
                }`}
                style={{ backgroundColor: c }}
                aria-label={c}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Main Editor Grid */}
      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        {/* Question Sidebar */}
        <aside className="rounded-3xl bg-white/10 p-4 backdrop-blur-md border border-white/15 h-fit">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-purple-100">
              {t('questionListTitle')} ({questions.length})
            </h2>
          </div>

          <div className="flex lg:flex-col gap-2 overflow-x-auto pb-2 lg:pb-0">
            {questions.map((q, idx) => {
              const active = idx === activeIndex;
              return (
                <div
                  key={q.id}
                  className={`group flex min-w-[160px] lg:min-w-0 items-center justify-between rounded-2xl p-3 transition cursor-pointer ${
                    active
                      ? 'bg-white text-[#46178f] shadow-lg'
                      : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                  onClick={() => setActiveIndex(idx)}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold uppercase opacity-75">
                      {t('questionNum')} {idx + 1} •{' '}
                      {q.type === 'true_false' ? 'T/F' : q.type === 'poll' ? 'POLL' : 'QUIZ'}
                    </div>
                    <div className="truncate text-sm font-bold">
                      {q.text.trim() || '...'}
                    </div>
                  </div>
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteQuestion(idx);
                      }}
                      className={`ml-2 rounded-lg p-1 ${
                        active ? 'text-rose-600 hover:bg-rose-50' : 'text-white/70 hover:bg-white/20'
                      }`}
                      title={t('deleteBtn')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleAddQuestion}
            className="btn-3d mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 py-2.5 text-sm font-extrabold text-purple-950 shadow-[0_4px_0_#b45309] hover:bg-amber-300 cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[3]" />
            <span>{t('addQuestionBtn')}</span>
          </button>
        </aside>

        {/* Active Question Canvas */}
        {currentQuestion && (
          <section className="rounded-3xl bg-white p-5 sm:p-7 text-slate-900 shadow-2xl">
            {/* Settings Row */}
            <div className="mb-5 grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  {t('questionTypeLabel')}
                </label>
                <select
                  value={currentQuestion.type}
                  onChange={(e) => handleTypeChange(e.target.value as QuestionType)}
                  className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-800 focus:border-[#46178f] focus:outline-none"
                >
                  <option value="quiz">{t('typeQuiz')}</option>
                  <option value="true_false">{t('typeTrueFalse')}</option>
                  <option value="poll">{t('typePoll')}</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  {t('timeLimitLabel')}
                </label>
                <select
                  value={currentQuestion.timeLimit}
                  onChange={(e) => updateCurrentQuestion({ timeLimit: Number(e.target.value) })}
                  className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-800 focus:border-[#46178f] focus:outline-none"
                >
                  {[10, 20, 30, 60].map((sec) => (
                    <option key={sec} value={sec}>
                      {sec} {t('secondsUnit')}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  {t('pointsLabel')}
                </label>
                <select
                  disabled={currentQuestion.type === 'poll'}
                  value={currentQuestion.pointsMultiplier}
                  onChange={(e) =>
                    updateCurrentQuestion({ pointsMultiplier: Number(e.target.value) === 2 ? 2 : 1 })
                  }
                  className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-800 disabled:opacity-50 focus:border-[#46178f] focus:outline-none"
                >
                  <option value={1}>{t('pointsNormal')}</option>
                  <option value={2}>{t('pointsDouble')}</option>
                </select>
              </div>
            </div>

            {/* Question Text */}
            <div className="mb-5">
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                {t('questionTextLabel')}
              </label>
              <textarea
                rows={2}
                value={currentQuestion.text}
                onChange={(e) => updateCurrentQuestion({ text: e.target.value })}
                placeholder={t('questionTextPlaceholder')}
                className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 p-4 text-center text-lg sm:text-xl font-bold text-slate-900 placeholder:text-slate-400 focus:border-[#46178f] focus:outline-none"
              />
            </div>

            {/* Image Attachment */}
            <div className="mb-6 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {t('imageLabel')}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#46178f] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#571fb0] cursor-pointer"
                  >
                    <ImagePlus className="h-4 w-4" />
                    <span>{uploading ? '...' : t('uploadImageBtn')}</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  {currentQuestion.imageUrl && (
                    <button
                      type="button"
                      onClick={() => updateCurrentQuestion({ imageUrl: undefined })}
                      className="inline-flex items-center gap-1 rounded-xl bg-rose-100 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-200 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{t('removeImageBtn')}</span>
                    </button>
                  )}
                </div>
              </div>

              <input
                type="url"
                value={currentQuestion.imageUrl || ''}
                onChange={(e) =>
                  updateCurrentQuestion({ imageUrl: e.target.value || undefined })
                }
                placeholder={t('imageUrlPlaceholder')}
                className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#46178f] focus:outline-none"
              />

              {currentQuestion.imageUrl && (
                <div className="mt-3 flex justify-center">
                  <img
                    src={currentQuestion.imageUrl}
                    alt="Question preview"
                    className="max-h-48 rounded-2xl object-contain shadow"
                  />
                </div>
              )}
            </div>

            {/* Choices */}
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {t('choicesLabel')}
                  </span>
                  <p className="text-xs text-slate-500">
                    {currentQuestion.type === 'poll' ? t('pollNote') : t('markCorrectHint')}
                  </p>
                </div>

                {currentQuestion.type !== 'true_false' && currentQuestion.choices.length < 4 && (
                  <button
                    type="button"
                    onClick={handleAddChoice}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('addChoiceBtn')}</span>
                  </button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {currentQuestion.choices.map((choice, idx) => {
                  const style = CHOICE_STYLES[idx % 4];
                  return (
                    <div
                      key={choice.id}
                      className={`flex items-center gap-2.5 rounded-2xl ${style.bg} p-3 text-white shadow-md`}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black/20">
                        <ShapeIcon index={idx} className="h-5 w-5 text-white" />
                      </span>

                      <input
                        type="text"
                        value={choice.text}
                        onChange={(e) => handleChoiceTextChange(idx, e.target.value)}
                        placeholder={t('choicePlaceholder')}
                        className="min-w-0 flex-1 rounded-xl bg-white/95 px-3 py-2 text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none"
                      />

                      {currentQuestion.type !== 'poll' && (
                        <button
                          type="button"
                          onClick={() => handleToggleCorrect(idx)}
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 transition cursor-pointer ${
                            choice.isCorrect
                              ? 'border-white bg-emerald-500 text-white shadow'
                              : 'border-white/70 bg-black/20 text-transparent hover:bg-black/35'
                          }`}
                          title="Mark as correct"
                        >
                          <Check className="h-5 w-5 stroke-[3]" />
                        </button>
                      )}

                      {currentQuestion.type !== 'true_false' && currentQuestion.choices.length > 2 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveChoice(idx)}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/20 text-white/90 hover:bg-black/40 cursor-pointer"
                          title="Remove choice"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
};
