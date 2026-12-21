// What each metric means, written once and used by the guide at the top, the chart titles and
// the column headers. The wording follows soroban-budget-core's SCHEMA.md (schema 2.0).

export interface MetricHelp {
  id: string;
  label: string;
  text: string;
}

export const DOCS_URL = 'https://budgetgate.github.io/docs/dashboard/documentation#what-the-page-shows';

const CPU: MetricHelp = {
  id: 'cpu_instructions',
  label: 'CPU instructions',
  text: "The instructions the RPC's simulation used. Soroban limits the compute a transaction may use, so a high number means an expensive function. Executing the call uses slightly fewer, and the value is not what a transaction declares or pays for; comparisons between snapshots are unaffected.",
};

const READ_BYTES: MetricHelp = {
  id: 'read_bytes',
  label: 'Read bytes',
  text: "Ledger data read from disk by the transaction (the RPC's diskReadBytes). Since protocol 23 this covers only classic and archived entries: reads of live contract storage are not included, so a new storage read may not move this number.",
};

const WRITE_BYTES: MetricHelp = {
  id: 'write_bytes',
  label: 'Write bytes',
  text: 'Ledger data written by the transaction.',
};

const READ_ENTRIES: MetricHelp = {
  id: 'read_entries',
  label: 'All footprint entries',
  text: 'The ledger entries in the transaction footprint, all of them. These show added contract-storage access that read bytes miss. Snapshots written before entry counts existed do not report them.',
};

const WRITE_ENTRIES: MetricHelp = {
  id: 'write_entries',
  label: 'Read-write footprint entries',
  text: 'The ledger entries in the footprint that the transaction can write, a subset of all footprint entries.',
};

const CAP: MetricHelp = {
  id: 'pct_of_network_cap',
  label: 'Of network cap',
  text: "The highest percentage of any metric's per-transaction network limit that the function uses, with the limits read from the network when the snapshot was measured. It is 0 in snapshots written before core read network caps, and then shown as not recorded.",
};

const BYTES_CHART: MetricHelp = {
  id: 'ledger_bytes',
  label: 'Ledger bytes',
  text: `${READ_BYTES.text} Write bytes: ${WRITE_BYTES.text.charAt(0).toLowerCase()}${WRITE_BYTES.text.slice(1)}`,
};

const ENTRIES_CHART: MetricHelp = {
  id: 'footprint_entries',
  label: 'Footprint entries',
  text: `${READ_ENTRIES.text} Read-write entries are the ones the transaction can write.`,
};

export const HELP = { CPU, READ_BYTES, WRITE_BYTES, READ_ENTRIES, WRITE_ENTRIES, CAP, BYTES_CHART, ENTRIES_CHART };

// The help for a chart title or a column header.
const BY_LABEL = new Map<string, MetricHelp>([
  ...Object.values(HELP).map(h => [h.label, h] as [string, MetricHelp]),
  // The tables' shorter column names.
  ['All entries', READ_ENTRIES],
  ['Read-write entries', WRITE_ENTRIES],
]);

export function helpFor(label: string): MetricHelp | undefined {
  return BY_LABEL.get(label);
}
