import React from 'react';
import { Check } from 'lucide-react';
import type { ChoiceResult, QuestionType } from '@shared/types';
import { CHOICE_STYLES, ShapeIcon } from './AnswerButton';

interface BarChartProps {
  choices: ChoiceResult[];
  questionType: QuestionType;
}

export const BarChart: React.FC<BarChartProps> = ({ choices, questionType }) => {
  const maxCount = Math.max(1, ...choices.map((c) => c.count));

  return (
    <div className="w-full rounded-3xl bg-white/10 p-5 sm:p-7 backdrop-blur-md border border-white/15">
      <div
        className="grid gap-4 items-end h-56 sm:h-64"
        style={{ gridTemplateColumns: `repeat(${choices.length}, minmax(0, 1fr))` }}
      >
        {choices.map((choice, idx) => {
          const style = CHOICE_STYLES[idx % 4];
          const heightPercent = choice.count === 0 ? 6 : Math.max(14, (choice.count / maxCount) * 100);
          const dimmed = questionType !== 'poll' && !choice.isCorrect;

          return (
            <div key={choice.id} className="flex h-full flex-col items-center justify-end gap-2">
              <div className="flex items-center gap-1.5 text-lg sm:text-xl font-extrabold text-white">
                <span>{choice.count}</span>
                {questionType !== 'poll' && choice.isCorrect && (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-400 text-purple-950 shadow">
                    <Check className="h-4 w-4 stroke-[3]" />
                  </span>
                )}
              </div>

              <div className="relative flex w-full flex-1 items-end justify-center">
                <div
                  className={`w-full max-w-[110px] rounded-t-2xl transition-all duration-700 ease-out flex items-end justify-center pb-3 ${
                    dimmed ? 'opacity-45' : 'shadow-lg'
                  }`}
                  style={{
                    height: `${heightPercent}%`,
                    backgroundColor: style.bar,
                  }}
                >
                  <ShapeIcon index={idx} className="h-6 w-6 text-white/90" />
                </div>
              </div>

              <div
                className={`w-full rounded-xl px-2 py-2 text-center text-xs sm:text-sm font-bold leading-tight line-clamp-2 ${
                  questionType !== 'poll' && choice.isCorrect
                    ? 'bg-emerald-500/30 border border-emerald-300/60 text-white'
                    : 'bg-white/10 text-white/85'
                }`}
              >
                {choice.text}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
