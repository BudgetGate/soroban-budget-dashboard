import type { SnapshotHistory } from './api';

// Which part of the loaded history a file holds. Snapshots are counted from 1.
export interface HistoryPart {
  // null: every function.
  functions: string[] | null;
  first_snapshot: number;
  last_snapshot: number;
  total_snapshots: number;
}

// Written next to `snapshots` in a file whose numbers are not measurements, or that holds only a
// part of a history. Snapshots themselves are never changed: their format belongs to core.
export interface DashboardNote {
  not_measured?: 'sample' | 'generated';
  text: string;
  part?: HistoryPart;
}

const NOT_MEASURED_TEXT = {
  sample: 'Built-in sample data of the Budget Gate dashboard. These numbers are invented examples, not measurements.',
  generated: 'Generated test data for the Budget Gate dashboard. These numbers are invented, not measurements.',
};

// Says whether a history marks its own numbers as not measured. A note in another form says nothing.
export function notMeasured(history: SnapshotHistory): 'sample' | 'generated' | null {
  const note = history.dashboard_note;
  if (typeof note !== 'object' || note === null || !('not_measured' in note)) return null;
  return note.not_measured === 'sample' || note.not_measured === 'generated' ? note.not_measured : null;
}

export function notMeasuredText(kind: 'sample' | 'generated'): string {
  return NOT_MEASURED_TEXT[kind];
}

function partText({ functions, first_snapshot, last_snapshot, total_snapshots }: HistoryPart): string {
  const names = functions ? `only these functions: ${functions.join(', ')}` : 'every function';
  return `Part of a longer history: snapshots ${first_snapshot} to ${last_snapshot} of ${total_snapshots}, with ${names}.`;
}

export interface Selection {
  // No names: every function.
  functions: string[];
  // Positions in the history, both included.
  startIndex: number;
  endIndex: number;
}

// The history as a file the dashboard can load again. Without a selection it is complete. Every
// field of the snapshots is kept, also those the dashboard does not read. A snapshot without any
// of the chosen functions stays, with an empty list, so it is still a gap in the charts.
export function historyFileText(history: SnapshotHistory, isSample: boolean, selection?: Selection): string {
  const kind = isSample ? 'sample' : notMeasured(history);
  const { dashboard_note: previousNote, ...rest } = history;
  let snapshots = history.snapshots;
  let part: HistoryPart | undefined;
  if (selection) {
    const { functions, startIndex, endIndex } = selection;
    snapshots = snapshots.slice(startIndex, endIndex + 1);
    if (functions.length > 0) {
      snapshots = snapshots.map(s => ({ ...s, functions: s.functions.filter(f => functions.includes(f.name)) }));
    }
    part = {
      functions: functions.length > 0 ? functions : null,
      first_snapshot: startIndex + 1,
      last_snapshot: endIndex + 1,
      total_snapshots: history.snapshots.length,
    };
  }
  const note: DashboardNote | undefined = kind || part
    ? {
        ...(kind && { not_measured: kind }),
        text: [kind && NOT_MEASURED_TEXT[kind], part && partText(part)].filter(Boolean).join(' '),
        ...(part && { part }),
      }
    : undefined;
  // A complete copy of a file that already has a note keeps it as it was.
  const written = selection || isSample ? note : previousNote;
  return `${JSON.stringify({ ...(written !== undefined && { dashboard_note: written }), ...rest, snapshots }, null, 2)}\n`;
}

// The project a source belongs to, from its address. Never includes a query, user name or password.
export function projectName(source: string): string {
  if (!source) return 'sample-data';
  if (source.startsWith('github://')) return source.slice('github://'.length).split('/').slice(0, 2).join('-');
  try {
    const url = new URL(source);
    const [owner, repo] = url.pathname.split('/').filter(Boolean);
    if (/^(raw\.githubusercontent\.com|github\.com)$/i.test(url.hostname) && owner && repo) return `${owner}-${repo}`;
    return url.hostname;
  } catch {
    return 'history';
  }
}

// <project>-<date>-history.json, in characters every file system accepts. The date is the day of
// the download, in UTC.
export function historyFileName(source: string, partial: boolean, now: Date): string {
  const project = projectName(source)
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 80) || 'history';
  return `${project}-${now.toISOString().slice(0, 10)}-history${partial ? '-part' : ''}.json`;
}
