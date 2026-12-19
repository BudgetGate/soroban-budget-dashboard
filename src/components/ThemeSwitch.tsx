import { THEME_CHOICES, type ThemeChoice } from '../theme';

const LABELS: Record<ThemeChoice, string> = { system: 'System', light: 'Light', dark: 'Dark' };

function ThemeSwitch({ choice, onChoose }: { choice: ThemeChoice; onChoose: (choice: ThemeChoice) => void }) {
  return (
    <div role="group" aria-label="Colour theme" className="flex items-center gap-2 text-xs">
      <span aria-hidden="true" className="text-accent font-bold uppercase tracking-widest">Theme:</span>
      {THEME_CHOICES.map(option => (
        <button
          key={option}
          type="button"
          aria-pressed={choice === option}
          onClick={() => onChoose(option)}
          className={`px-2 py-1 border uppercase tracking-wider font-bold ${
            choice === option ? 'border-accent text-accent bg-accent/10 underline' : 'border-accent/30 text-soft hover:border-accent'
          }`}
        >
          {LABELS[option]}
        </button>
      ))}
    </div>
  );
}

export default ThemeSwitch;
