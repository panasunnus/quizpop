import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Play,
  Pencil,
  Trash2,
  Download,
  Upload,
  PlusCircle,
  Sparkles,
  ArrowRight,
  HelpCircle,
  User,
} from 'lucide-react';
import type { Quiz } from '@shared/types';
import { useLanguage } from '../i18n/LanguageContext';

export const HomePage: React.FC = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [pinInput, setPinInput] = useState('');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchQuizzes = async () => {
    try {
      const res = await fetch('/api/quizzes');
      if (res.ok) {
        const data = (await res.json()) as Quiz[];
        setQuizzes(data);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuizzes();
  }, []);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinInput.replace(/\D/g, '').slice(0, 6);
    if (clean) {
      navigate(`/join?pin=${clean}`);
    } else {
      navigate('/join');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm(t('confirmDelete'))) return;
    const res = await fetch(`/api/quizzes/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setQuizzes((prev) => prev.filter((q) => q.id !== id));
    }
  };

  const handleExport = (id: string) => {
    window.location.href = `/api/quizzes/${id}/export`;
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/quizzes/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      if (!res.ok) {
        throw new Error('Import failed');
      }
      setBanner({ type: 'ok', text: t('importSuccess') });
      await fetchQuizzes();
    } catch {
      setBanner({ type: 'err', text: t('importError') });
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#5b21b6] via-[#46178f] to-[#2e1065] p-6 sm:p-10 shadow-2xl border border-white/15">
        <div className="pointer-events-none absolute -right-14 -top-14 h-56 w-56 rounded-full bg-amber-400/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 left-10 h-48 w-48 rounded-full bg-pink-500/20 blur-2xl" />

        <div className="relative grid gap-8 lg:grid-cols-[1.25fr_0.9fr] lg:items-center">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Real-time Game-Based Learning</span>
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold leading-tight text-white">
              {t('heroTitle')}
            </h1>
            <p className="mt-3 max-w-xl text-base sm:text-lg text-purple-100/90 leading-relaxed">
              {t('heroSubtitle')}
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/create"
                className="btn-3d inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-6 py-3.5 text-base font-extrabold text-white shadow-[0_5px_0_#166534] hover:bg-emerald-400"
              >
                <PlusCircle className="h-5 w-5" />
                <span>{t('createNewBtn')}</span>
              </Link>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-3d inline-flex items-center gap-2 rounded-2xl bg-white/15 px-5 py-3.5 text-base font-bold text-white shadow-[0_5px_0_rgba(0,0,0,0.25)] hover:bg-white/25 cursor-pointer"
              >
                <Upload className="h-5 w-5" />
                <span>{t('importJsonBtn')}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </div>

          {/* Quick Join Box */}
          <form
            onSubmit={handleJoinSubmit}
            className="rounded-3xl bg-white p-6 text-slate-900 shadow-2xl"
          >
            <h2 className="font-display text-xl font-bold text-[#46178f]">
              {t('joinCardTitle')}
            </h2>
            <div className="mt-4 flex flex-col gap-3">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={t('pinPlaceholder')}
                className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-3.5 text-center font-display text-2xl font-bold tracking-[0.25em] text-slate-900 placeholder:text-base placeholder:tracking-normal placeholder:font-sans placeholder:text-slate-400 focus:border-[#46178f] focus:outline-none"
              />
              <button
                type="submit"
                className="btn-3d flex w-full items-center justify-center gap-2 rounded-2xl bg-[#46178f] py-3.5 text-lg font-extrabold text-white shadow-[0_5px_0_#2a0a5e] hover:bg-[#571fb0] cursor-pointer"
              >
                <span>{t('joinBtn')}</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </form>
        </div>
      </section>

      {banner && (
        <div
          className={`mt-5 flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-bold ${
            banner.type === 'ok'
              ? 'bg-emerald-500/25 border border-emerald-300/40 text-emerald-100'
              : 'bg-rose-500/25 border border-rose-300/40 text-rose-100'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="ml-4 text-xs underline cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {/* Library */}
      <section className="mt-10">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-3">
            <span>{t('libraryTitle')}</span>
            <span className="rounded-full bg-white/15 px-3 py-0.5 text-sm font-bold text-amber-300">
              {quizzes.length} {t('libraryCount')}
            </span>
          </h2>
        </div>

        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-64 animate-pulse rounded-3xl bg-white/10" />
            ))}
          </div>
        ) : quizzes.length === 0 ? (
          <div className="rounded-3xl bg-white/10 p-12 text-center border border-white/15">
            <HelpCircle className="mx-auto h-12 w-12 text-white/60" />
            <p className="mt-3 text-lg font-semibold text-white/85">{t('noQuizzes')}</p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {quizzes.map((quiz) => (
              <article
                key={quiz.id}
                className="flex flex-col overflow-hidden rounded-3xl bg-white text-slate-900 shadow-xl transition-transform hover:-translate-y-1"
              >
                <div
                  className="relative flex h-28 items-end justify-between p-5"
                  style={{ backgroundColor: quiz.coverColor || '#7c3aed' }}
                >
                  <div className="absolute right-3 top-3 rounded-full bg-black/30 px-3 py-1 text-xs font-bold text-white backdrop-blur-sm">
                    {quiz.questions.length} {t('questionsCount')}
                  </div>
                  <h3 className="font-display text-xl font-bold text-white line-clamp-2 drop-shadow">
                    {quiz.title}
                  </h3>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <p className="text-sm text-slate-600 line-clamp-2 min-h-[2.5rem]">
                    {quiz.description || '—'}
                  </p>

                  <div className="mt-5 flex flex-col gap-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/host/${quiz.id}`)}
                        className="btn-3d flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#26890c] py-3 px-2 text-sm font-extrabold text-white shadow-[0_4px_0_#165506] hover:bg-[#2fa310] cursor-pointer"
                      >
                        <Play className="h-4 w-4 shrink-0 fill-current" />
                        <span className="truncate">{t('playHostBtn')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate(`/solo/${quiz.id}`)}
                        className="btn-3d flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#46178f] py-3 px-2 text-sm font-extrabold text-white shadow-[0_4px_0_#2a0a5e] hover:bg-[#571fb0] cursor-pointer"
                      >
                        <User className="h-4 w-4 shrink-0" />
                        <span className="truncate">{t('playSoloBtn')}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/edit/${quiz.id}`)}
                        className="flex items-center justify-center gap-1 rounded-xl bg-slate-100 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>{t('editBtn')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleExport(quiz.id)}
                        className="flex items-center justify-center gap-1 rounded-xl bg-slate-100 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>JSON</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(quiz.id)}
                        className="flex items-center justify-center gap-1 rounded-xl bg-rose-50 py-2 text-xs font-bold text-rose-600 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t('deleteBtn')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
};
