import React from 'react';
import { Check, X } from 'lucide-react';

export const CHOICE_STYLES = [
  {
    bg: 'bg-[#e21b3c]',
    hover: 'hover:bg-[#f02b4b]',
    shadow: 'shadow-[0_5px_0_#9b0f27]',
    bar: '#e21b3c',
    name: 'triangle',
  },
  {
    bg: 'bg-[#1368ce]',
    hover: 'hover:bg-[#1d78e4]',
    shadow: 'shadow-[0_5px_0_#0b4388]',
    bar: '#1368ce',
    name: 'diamond',
  },
  {
    bg: 'bg-[#d89e00]',
    hover: 'hover:bg-[#e8ab06]',
    shadow: 'shadow-[0_5px_0_#916900]',
    bar: '#d89e00',
    name: 'circle',
  },
  {
    bg: 'bg-[#26890c]',
    hover: 'hover:bg-[#2fa310]',
    shadow: 'shadow-[0_5px_0_#165506]',
    bar: '#26890c',
    name: 'square',
  },
] as const;

export const ShapeIcon: React.FC<{ index: number; className?: string }> = ({
  index,
  className = 'h-6 w-6',
}) => {
  const i = index % 4;
  if (i === 0) {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
        <polygon points="12,3 22,20 2,20" />
      </svg>
    );
  }
  if (i === 1) {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
        <polygon points="12,2 22,12 12,22 2,12" />
      </svg>
    );
  }
  if (i === 2) {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="2" />
    </svg>
  );
};

interface AnswerButtonProps {
  index: number;
  text: string;
  onClick?: () => void;
  disabled?: boolean;
  state?: 'default' | 'selected' | 'correct' | 'wrong' | 'dimmed';
  compact?: boolean;
}

export const AnswerButton: React.FC<AnswerButtonProps> = ({
  index,
  text,
  onClick,
  disabled = false,
  state = 'default',
  compact = false,
}) => {
  const style = CHOICE_STYLES[index % 4];

  const stateClasses =
    state === 'selected'
      ? 'ring-4 ring-white scale-[1.01]'
      : state === 'correct'
        ? 'ring-4 ring-emerald-300 brightness-110'
        : state === 'wrong'
          ? 'ring-4 ring-rose-200 opacity-85'
          : state === 'dimmed'
            ? 'opacity-45 grayscale-[35%]'
            : '';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`btn-3d flex w-full items-center justify-between gap-3 rounded-2xl ${style.bg} ${
        !disabled ? `${style.hover} cursor-pointer` : 'cursor-default'
      } ${style.shadow} ${
        compact ? 'px-4 py-3.5 min-h-[64px]' : 'px-5 py-4 min-h-[82px]'
      } text-left text-white transition-all ${stateClasses}`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/20">
          <ShapeIcon index={index} className="h-5 w-5 text-white" />
        </span>
        <span className="text-base sm:text-lg font-bold leading-snug break-words">{text}</span>
      </div>

      {state === 'correct' && (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-emerald-600 shadow">
          <Check className="h-5 w-5 stroke-[3]" />
        </span>
      )}
      {state === 'wrong' && (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-rose-600 shadow">
          <X className="h-5 w-5 stroke-[3]" />
        </span>
      )}
    </button>
  );
};
