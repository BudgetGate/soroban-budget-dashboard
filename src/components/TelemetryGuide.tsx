import { useState } from 'react';
import { ChevronDown, ChevronRight, Info } from 'lucide-react';
import { HELP } from '../metricHelp';
import { useI18n } from '../i18n';

const GUIDE_KEY = 'soroban-budget-dashboard:guide-open';

function loadOpen(): boolean {
  try {
    return window.localStorage.getItem(GUIDE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function TelemetryGuide() {
  const { t } = useI18n();
  // Open on the first visit; a reader who folds it finds it folded next time.
  const [open, setOpen] = useState(loadOpen);
  const toggle = () => {
    setOpen(!open);
    try {
      window.localStorage.setItem(GUIDE_KEY, String(!open));
    } catch {
      // The choice then lasts until the page is closed.
    }
  };
  const Chevron = open ? ChevronDown : ChevronRight;

  return (
    <div className="glass-panel p-6 mb-8 border border-[#00ff9d]/30 bg-black/40 relative overflow-hidden group">
      <div className="absolute inset-0 bg-gradient-to-r from-[#00ff9d]/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
      <h2 className="text-sm font-bold tracking-widest uppercase relative z-10">
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls="telemetry-guide" className="flex items-center gap-2 text-[#00ff9d] w-full text-left">
          <Info className="w-5 h-5" />
          {t('guide.title')}
          <Chevron className="w-4 h-4 ml-auto" aria-hidden="true" />
          <span className="sr-only">{open ? t('guide.fold') : t('guide.show')}</span>
        </button>
      </h2>
      {open && (
        <div id="telemetry-guide" className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-4 text-xs text-[#00ff9d]/80 font-mono leading-relaxed relative z-10">
          <div className="bg-[#00ff9d]/5 p-4 border-l-2 border-[#00ff9d]">
            <p><strong className="text-[#00ff9d] block mb-1 uppercase tracking-wider">{t('guide.cpu')}</strong> {HELP.CPU.text}</p>
          </div>
          <div className="bg-[#00ff9d]/5 p-4 border-l-2 border-[#00ff9d]">
            <p><strong className="text-[#00ff9d] block mb-1 uppercase tracking-wider">{t('guide.bytes')}</strong> {HELP.BYTES_CHART.text}</p>
          </div>
          <div className="bg-[#ff0080]/5 p-4 border-l-2 border-[#ff0080]">
            <p><strong className="text-[#ff0080] block mb-1 uppercase tracking-wider">{t('guide.entries')}</strong> {HELP.ENTRIES_CHART.text}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default TelemetryGuide;
