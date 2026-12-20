import { Info } from 'lucide-react';

function TelemetryGuide() {
  return (
    <div className="glass-panel p-6 mb-8 border border-[color:var(--green)]/30 bg-black/40 relative overflow-hidden group">
      <div className="absolute inset-0 bg-gradient-to-r from-[#00ff9d]/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
      <div className="flex items-center gap-2 text-[color:var(--green)] mb-4 relative z-10">
        <Info className="w-5 h-5" />
        <h2 className="text-sm font-bold tracking-widest uppercase">SYS.MANUAL // Telemetry Guide</h2>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-[color:var(--text)] font-mono leading-relaxed relative z-10">
        <div className="bg-[rgba(0,255,157,0.06)] p-4 border-l-2 border-[color:var(--green)]">
          <p><strong className="text-[color:var(--green)] block mb-1 uppercase tracking-wider">CPU_INSTRUCTIONS:</strong> Soroban limits the total compute operations per transaction to ensure network stability. High CPU usage means your smart contract is computationally expensive and will cost more fees to execute.</p>
        </div>
        <div className="bg-[rgba(0,255,157,0.06)] p-4 border-l-2 border-[color:var(--green)]">
          <p><strong className="text-[color:var(--green)] block mb-1 uppercase tracking-wider">READ_BYTES / WRITE_BYTES:</strong> Ledger data read from disk and written by the transaction. Since protocol 23, read bytes leave out reads of live contract storage, so a new storage read may not move this number.</p>
        </div>
        <div className="bg-[rgba(255,77,178,0.06)] p-4 border-l-2 border-[color:var(--pink)]">
          <p><strong className="text-[color:var(--pink)] block mb-1 uppercase tracking-wider">FOOTPRINT ENTRIES:</strong> Ledger entries the transaction touches: all footprint entries, and the read-write ones among them. These show added contract-storage access that read bytes miss.</p>
        </div>
      </div>
    </div>
  );
}

export default TelemetryGuide;
