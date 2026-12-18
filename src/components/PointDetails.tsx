import type { PointDetail, RelativeBase, SeriesRow } from '../metrics';

interface SeriesLabel {
  key: string;
  name: string;
  color: string;
}

interface PointDetailsProps {
  detail: PointDetail;
  series: SeriesLabel[];
  unit: string;
  // The values are the sum over all functions.
  sum: boolean;
  // In the % change view: the chart's row, whose values are percent changes since the commit shown.
  shown?: { row: SeriesRow; bases: Record<string, RelativeBase> };
}

const signed = new Intl.NumberFormat('en', { signDisplay: 'exceptZero', maximumFractionDigits: 1 });

function time(generatedAt: string): string {
  const date = new Date(generatedAt);
  return Number.isNaN(date.getTime()) ? generatedAt : `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

// What the tooltip and the kept-open panel say about one chart point: the commit and time, then for
// each series the value, the change since its previous measurement and, where it has one, the
// percentage. Unknown values are said to be unknown and never shown as 0.
export default function PointDetails({ detail, series, unit, sum, shown }: PointDetailsProps) {
  return (
    <div className="font-mono text-xs text-white break-words [overflow-wrap:anywhere] select-text">
      <p className="text-[#00ff9d] font-bold">{detail.commit}</p>
      <p className="text-white/70 mb-2">{time(detail.generatedAt)}</p>
      {series.map(s => {
        const c = detail.changes[s.key];
        if (!c) return null;
        const prev = c.previous;
        return (
          <div key={s.key} className="mb-2 last:mb-0">
            <p style={{ color: s.color }}>{s.name}</p>
            <p>{c.value === null ? 'Not reported' : `${c.value.toLocaleString()} ${unit}`}</p>
            {shown && typeof shown.row[s.key] === 'number' && shown.bases[s.key]?.status === 'ok' && (
              <p>{signed.format(shown.row[s.key] as number)}% since {(shown.bases[s.key] as { commit: string }).commit}, the chart's base</p>
            )}
            {prev === null ? (
              <p className="text-white/70">No previous measurement.</p>
            ) : (
              <>
                <p>
                  {c.change === null ? 'Change unknown' : `${signed.format(c.change)} ${unit}`}
                  {c.changePct !== null && ` (${signed.format(c.changePct)}%)`} since {prev.commit.substring(0, 7)}
                </p>
                {c.change !== null && c.changePct === null && <p className="text-white/70">No percentage: the previous value was 0.</p>}
                {c.change === null && (
                  <p className="text-white/70">No percentage: {c.value === null ? 'this' : 'the previous'} value is unknown.</p>
                )}
                {prev.snapshotsBack > 1 && (
                  <p className="text-white/70">
                    The previous value is older: {prev.snapshotsBack - 1} snapshot{prev.snapshotsBack > 2 ? 's' : ''} in between did not measure it.
                  </p>
                )}
              </>
            )}
            {c.contributors.length > 0 && (
              <p className="text-white/70">
                {sum ? 'Sum of all functions. Moved most by' : 'Moved most by'}: {c.contributors.map(f => `${f.name} ${signed.format(f.change)}`).join(', ')}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
