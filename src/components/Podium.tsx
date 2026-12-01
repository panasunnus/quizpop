import React from 'react';
import { Crown, Medal, Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '@shared/types';
import { useLanguage } from '../i18n/LanguageContext';

interface PodiumProps {
  podium: LeaderboardEntry[];
  allPlayers: LeaderboardEntry[];
}

const CONFETTI_COLORS = ['#fbbf24', '#f43f5e', '#38bdf8', '#4ade80', '#c084fc', '#fb923c'];

export const Podium: React.FC<PodiumProps> = ({ podium, allPlayers }) => {
  const { t } = useLanguage();
  const first = podium[0];
  const second = podium[1];
  const third = podium[2];

  // Display order: 2nd (left), 1st (center), 3rd (right)
  const slots = [
    { entry: second, place: 2, height: 'h-36 sm:h-44', bg: 'from-slate-300 to-slate-500', badge: 'bg-slate-200 text-slate-900' },
    { entry: first, place: 1, height: 'h-48 sm:h-60', bg: 'from-amber-300 to-amber-500', badge: 'bg-amber-300 text-amber-950' },
    { entry: third, place: 3, height: 'h-28 sm:h-36', bg: 'from-orange-400 to-amber-700', badge: 'bg-orange-300 text-orange-950' },
  ];

  return (
    <div className="relative w-full overflow-hidden">
      {/* Confetti */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-10">
        {Array.from({ length: 24 }).map((_, i) => (
          <span
            key={i}
            className="animate-confetti absolute top-0 block h-3 w-3 rounded-sm"
            style={{
              left: `${(i * 4.3) % 100}%`,
              backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
              animationDelay: `${(i % 7) * 0.45}s`,
              animationDuration: `${3.5 + (i % 4) * 0.7}s`,
            }}
          />
        ))}
      </div>

      <div className="relative z-20 mx-auto max-w-3xl text-center">
        <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-amber-400/20 px-4 py-1.5 text-amber-200 border border-amber-300/30">
          <Trophy className="h-5 w-5 text-amber-300" />
          <span className="font-bold">{t('podiumTitle')}</span>
        </div>

        {/* Podium Columns */}
        <div className="mt-8 grid grid-cols-3 items-end gap-3 sm:gap-6 px-2">
          {slots.map(({ entry, place, height, bg, badge }) => (
            <div key={place} className="flex flex-col items-center">
              {entry ? (
                <div className="animate-pop-in mb-3 flex flex-col items-center">
                  {place === 1 ? (
                    <Crown className="mb-1 h-10 w-10 text-amber-300 drop-shadow-[0_2px_10px_rgba(251,191,36,0.7)] animate-bounce" />
                  ) : (
                    <Medal className="mb-1 h-7 w-7 text-white/80" />
                  )}
                  <div className="max-w-[110px] sm:max-w-[170px] truncate rounded-2xl bg-white/15 px-3 py-1.5 text-sm sm:text-lg font-extrabold text-white backdrop-blur">
                    {entry.nickname}
                  </div>
                  <div className="mt-1 text-xs sm:text-sm font-bold text-amber-200">
                    {entry.score.toLocaleString()} {t('pointsUnit')}
                  </div>
                </div>
              ) : (
                <div className="mb-3 text-sm text-white/30">—</div>
              )}

              <div
                className={`w-full ${height} rounded-t-3xl bg-gradient-to-b ${bg} shadow-2xl flex flex-col items-center justify-start pt-4 border-t-4 border-white/40`}
              >
                <span
                  className={`font-display flex h-11 w-11 items-center justify-center rounded-full text-xl font-extrabold shadow ${badge}`}
                >
                  {place}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Remaining players compact list */}
        {allPlayers.length > 3 && (
          <div className="mt-8 rounded-3xl bg-white/10 p-4 sm:p-5 text-left backdrop-blur-md border border-white/15">
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-white/75">
              {t('fullStandingsTitle')}
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {allPlayers.slice(3).map((p) => (
                <div
                  key={p.playerId}
                  className="flex items-center justify-between rounded-xl bg-white/10 px-3.5 py-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-display text-sm font-bold text-amber-300">#{p.rank}</span>
                    <span className="truncate font-semibold">{p.nickname}</span>
                  </div>
                  <span className="font-bold text-white/90">
                    {p.score.toLocaleString()} {t('pointsUnit')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
