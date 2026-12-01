import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Globe, PlusCircle, Gamepad2, Library } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export const Navbar: React.FC = () => {
  const { lang, toggleLang, t } = useLanguage();
  const location = useLocation();

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  return (
    <header className="sticky top-0 z-40 border-b border-white/15 bg-[#33106b]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="grid h-10 w-10 grid-cols-2 gap-1 rounded-xl bg-white/15 p-1.5 shadow-inner transition-transform group-hover:scale-105">
            <span className="rounded-sm bg-[#e21b3c]" />
            <span className="rounded-sm bg-[#1368ce]" />
            <span className="rounded-sm bg-[#d89e00]" />
            <span className="rounded-sm bg-[#26890c]" />
          </div>
          <span className="font-display text-2xl font-bold tracking-tight text-white">
            {t('appName')}
          </span>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2.5">
          <Link
            to="/"
            className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition ${
              isActive('/')
                ? 'bg-white text-[#46178f] shadow-md'
                : 'text-white/85 hover:bg-white/15 hover:text-white'
            }`}
          >
            <Library className="h-4 w-4" />
            <span className="hidden sm:inline">{t('navHome')}</span>
          </Link>

          <Link
            to="/create"
            className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition ${
              isActive('/create')
                ? 'bg-white text-[#46178f] shadow-md'
                : 'text-white/85 hover:bg-white/15 hover:text-white'
            }`}
          >
            <PlusCircle className="h-4 w-4" />
            <span className="hidden sm:inline">{t('navCreate')}</span>
          </Link>

          <Link
            to="/join"
            className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition ${
              isActive('/join')
                ? 'bg-amber-400 text-purple-950 shadow-md'
                : 'bg-amber-400/90 text-purple-950 hover:bg-amber-300'
            }`}
          >
            <Gamepad2 className="h-4 w-4" />
            <span>{t('navJoin')}</span>
          </Link>

          <button
            type="button"
            onClick={toggleLang}
            className="ml-1 flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-white/20 cursor-pointer"
            title="Switch Language (TH / EN)"
          >
            <Globe className="h-4 w-4 text-amber-300" />
            <span>{lang === 'th' ? 'TH' : 'EN'}</span>
          </button>
        </nav>
      </div>
    </header>
  );
};
