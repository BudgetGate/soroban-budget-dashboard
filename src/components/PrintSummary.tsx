import { safeSource } from '../dataDetails';
import { useEffect, useState } from 'react';
import type { Snapshot } from '../api';

interface PrintSummaryProps {
  // The applied data-source URL; empty for the built-in sample.
  source: string;
  latestSnapshot: Snapshot;
}

// Shown only when printing, at the top of the first page: what the report is of and when it was
// printed. Reports end up in audits and meeting documents, where the page around them is gone.
function PrintSummary({ source, latestSnapshot }: PrintSummaryProps) {
  const [printedAt, setPrintedAt] = useState(() => new Date());
  useEffect(() => {
    const update = () => setPrintedAt(new Date());
    window.addEventListener('beforeprint', update);
    return () => window.removeEventListener('beforeprint', update);
  }, []);

  // Snapshots written before core recorded metadata have no generated_at; their network is unknown.
  const network = latestSnapshot.generated_at && latestSnapshot.network ? latestSnapshot.network : 'not recorded';
  const rows: [string, string][] = [
    // A printout leaves the browser, so a token or password in the address is hidden, as in the data details.
    ['Source', source ? safeSource(source) : 'Sample data: built-in examples, not measurements of any contract'],
    ['Network', network],
    ['Latest commit', latestSnapshot.commit_sha || 'not recorded'],
    ['Printed', printedAt.toLocaleString()],
  ];

  return (
    <div className="print-summary hidden">
      <h2>Budget Gate cost report</h2>
      <dl>
        {rows.map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default PrintSummary;
