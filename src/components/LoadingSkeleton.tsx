import { useEffect, useState } from 'react';

// A placeholder only earns its place when the answer is not already on its way back: sample data
// and a still-fresh github:// copy arrive at once, and showing an outline for a few milliseconds
// would just flash. The status text below is there from the start, so a screen reader is told
// either way; only the picture waits.
export const SKELETON_DELAY_MS = 200;

function useDelayed(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), SKELETON_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
  return shown;
}

// One blank line or block of the outline. max-w-full keeps a wide bar inside a 320px page.
function Bar({ className }: { className: string }) {
  return <div className={`max-w-full bg-[#00ff9d]/10 ${className}`} />;
}

const THREE = [1, 2, 3];

// The outline of the loaded page: the guide, the status cards, the alert/mover/change panels,
// then the telemetry panel with its controls, range, three charts and the functions table.
// It borrows the real containers' classes (the cards' grid, a chart's p-6 section and 300px plot,
// the table's section), so it stacks and spreads at the same widths and the page holds roughly
// the same shape when the data lands. What it cannot know it does not fake: how tall the panels
// grow with their findings, how many table rows there are, or whether a sample note, a fetch
// time or the compare controls appear, so those still move what is below them.
//
// Hidden from screen readers: it is a picture of a layout, not content. The one status line
// beside it is the whole announcement.
function Skeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none">
      {/* Telemetry guide */}
      <div className="glass-panel p-6 mb-8">
        <Bar className="h-5 w-64 mb-4" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {THREE.map(column => (
            <div key={column} className="bg-[#00ff9d]/5 p-4 border-l-2 border-[#00ff9d]">
              <Bar className="h-4 w-1/2 mb-2" />
              {[1, 2, 3, 4].map(line => <Bar key={line} className="h-3 mb-2" />)}
              <Bar className="h-3 w-2/3" />
            </div>
          ))}
        </div>
      </div>

      {/* Status cards, in StatusCards' own grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {THREE.map(card => (
          <div key={card} className="glass-panel p-6">
            <Bar className="h-5 w-2/3 mb-3" />
            <Bar className="h-9 w-1/2 mb-2" />
            <Bar className="h-3 w-3/4 mb-2" />
            <Bar className="h-3 w-2/3" />
          </div>
        ))}
      </div>

      {/* Trend alerts, top movers, function changes */}
      {THREE.map(panel => (
        <div key={panel} className="glass-panel p-6 mb-8">
          <Bar className="h-5 w-48 mb-4" />
          <Bar className="h-3 w-2/3 mb-2" />
          <Bar className="h-3 w-1/2" />
        </div>
      ))}

      {/* Charts and table */}
      <div className="glass-panel overflow-hidden">
        <div className="p-6 border-b border-[#00ff9d]/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-[#00ff9d]/5">
          <div className="w-full sm:w-auto">
            <Bar className="h-6 w-64" />
            <Bar className="h-3 w-48 mt-2" />
          </div>
          <Bar className="h-10 w-48 shrink-0" />
        </div>
        <div className="px-6 py-4 border-b border-[#00ff9d]/20">
          <Bar className="h-8 w-72" />
        </div>
        {/* History range */}
        <div className="p-6 border-b border-[#00ff9d]/20">
          <Bar className="h-4 w-56 mb-3" />
          <div className="h-[70px] w-full bg-[#00ff9d]/5" />
        </div>
        {THREE.map(chart => (
          <div key={chart} className="p-6 bg-black/40 border-t border-[#00ff9d]/20">
            <Bar className="h-5 w-56 mb-4" />
            <div className="h-[300px] w-full bg-[#00ff9d]/5 border-l border-b border-[#00ff9d]/20" />
          </div>
        ))}
        {/* Functions table: a heading, a header row and a few rows. The real one scrolls
            sideways with as many rows as there are functions. */}
        <div className="p-6 bg-black/40 border-t border-[#00ff9d]/20">
          <Bar className="h-5 w-40 mb-2" />
          <Bar className="h-3 w-2/3 mb-4" />
          {[1, 2, 3, 4, 5].map(row => (
            <div key={row} className="grid grid-cols-4 gap-4 py-3 border-b border-[#00ff9d]/10">
              {[1, 2, 3, 4].map(cell => <Bar key={cell} className="h-3" />)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Loading a source there is nothing honest to show yet for: a first visit, or another source
// whose numbers the previous one must not stand in for.
export function LoadingSkeleton() {
  const shown = useDelayed();
  return (
    <>
      <p role="status" className="sr-only">Loading...</p>
      {shown && <Skeleton />}
    </>
  );
}

// Loading the same source again: the previous copy stays on the page, still true of that source,
// and this only says a newer one is coming. It sits over the corner rather than in the flow, so
// nothing shifts when it appears or goes, and it waits the same moment, so a copy GitHub still
// marks fresh never flashes it.
export function ReloadingStatus() {
  const shown = useDelayed();
  return (
    <>
      <p role="status" className="sr-only">Loading...</p>
      {shown && (
        <p
          aria-hidden="true"
          className="absolute top-0 right-0 z-10 border border-[#00ff9d] bg-[#030303] px-3 py-1 text-xs text-[#00ff9d] uppercase tracking-widest animate-pulse motion-reduce:animate-none"
        >
          Loading...
        </p>
      )}
    </>
  );
}
