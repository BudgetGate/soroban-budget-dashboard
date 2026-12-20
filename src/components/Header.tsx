import { Activity, BookOpen, Keyboard } from 'lucide-react';
import SourceForm from './SourceForm';
import ThemeSwitch from './ThemeSwitch';
import type { ThemeChoice } from '../theme';

interface HeaderProps {
  onApplySource: (url: string) => void;
  recentSources: string[];
  onRemoveRecent: (url: string) => void;
  onClearRecent: () => void;
  onShowShortcuts: () => void;
  refreshing: boolean;
  themeChoice: ThemeChoice;
  onThemeChange: (choice: ThemeChoice) => void;
}

function Header({ onApplySource, recentSources, onRemoveRecent, onClearRecent, onShowShortcuts, refreshing, themeChoice, onThemeChange }: HeaderProps) {
  return (
    <header className="mb-10 flex flex-col md:flex-row items-start md:items-center justify-between pb-6 gap-6 glass-panel p-6 relative">
      <div className="flex items-center gap-4 relative z-10 min-w-0 max-w-full md:shrink-0">
        <div className="shrink-0 bg-accent/10 p-3 border border-accent/30 shadow-[0_0_15px_color-mix(in_srgb,var(--accent)_30%,transparent)]">
          <Activity className="w-8 h-8 text-accent" />
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-wider sm:tracking-widest break-words text-accent uppercase" style={{ textShadow: '0 0 10px color-mix(in srgb, var(--accent) 50%, transparent)' }}>Budget Gate</h1>
          <p className="text-xs text-soft font-mono tracking-widest uppercase mt-1">Soroban resource monitor</p>
        </div>
      </div>

      <div data-print="hide" className="flex items-center gap-4 text-sm w-full md:w-auto relative z-10 flex-wrap">
        <a
          href="https://budgetgate.github.io/docs/dashboard/"
          target="_blank"
          rel="noopener noreferrer"
          className="glass-button px-4 py-3 flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <BookOpen className="w-4 h-4" />
          READ DOCS
        </a>

        <ThemeSwitch choice={themeChoice} onChoose={onThemeChange} />

        <button
          type="button"
          onClick={onShowShortcuts}
          className="glass-button px-4 py-3 flex items-center justify-center gap-2 whitespace-nowrap"
          aria-keyshortcuts="?"
        >
          <Keyboard className="w-4 h-4" />
          SHORTCUTS
        </button>

        <SourceForm onApply={onApplySource} recentSources={recentSources} onRemoveRecent={onRemoveRecent} onClearRecent={onClearRecent} refreshing={refreshing} />
      </div>
    </header>
  );
}

export default Header;
