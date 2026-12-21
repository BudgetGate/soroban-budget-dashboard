import { ReferenceLine } from 'recharts';

// The tags that belong to one commit in the history, drawn as one labelled line per commit.
export interface ReleaseMarker {
  commit: string;
  names: string[];
}

// Keep labels short so nearby tags stay readable; the full list is shown under the chart.
function releaseLabelText(names: string[]): string {
  if (names.length === 0) return '';
  const first = names[0].length > 22 ? `${names[0].slice(0, 21)}…` : names[0];
  if (names.length === 1) return first;
  const joined = names.join(', ');
  return joined.length <= 24 ? joined : `${first.slice(0, 14)} +${names.length - 1}`;
}

// Custom label with three vertical levels and alternating sides, so tags close together do not
// paint over each other.
export function ReleaseMarkerLabel({ viewBox, value, slot = 0 }: {
  viewBox?: { x?: number; y?: number };
  value?: string;
  slot?: number;
}) {
  const x = viewBox?.x ?? 0;
  const y = (viewBox?.y ?? 0) + 12 + (slot % 3) * 12;
  const anchor = slot % 2 === 0 ? 'start' : 'end';
  const dx = anchor === 'start' ? 4 : -4;
  return (
    <g data-testid="release-marker">
      <text x={x + dx} y={y} textAnchor={anchor} fill="#ffd400" fontSize={9} fontFamily="monospace">
        {value}
      </text>
    </g>
  );
}

export function ReleaseMarkerLine({ x, names, slot }: { x: string | number; names: string[]; slot: number }) {
  return (
    <ReferenceLine
      x={x}
      stroke="#ffd400"
      strokeWidth={1}
      strokeDasharray="5 3"
      ifOverflow="hidden"
      label={<ReleaseMarkerLabel value={releaseLabelText(names)} slot={slot} />}
    />
  );
}

// The full names of the tags on the shown commits, as readable text under a chart.
export function ReleaseMarkerList({ title, markers }: { title: string; markers: ReleaseMarker[] }) {
  if (markers.length === 0) return null;
  return (
    <ul aria-label={`${title} release tags`} className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[#ffd400]">
      {markers.map(marker => (
        <li key={marker.commit}>{marker.names.join(', ')} at {marker.commit}</li>
      ))}
    </ul>
  );
}
