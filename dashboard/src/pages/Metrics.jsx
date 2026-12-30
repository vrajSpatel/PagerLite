import { usePolling } from '../api.js';
import { day, duration } from '../format.js';

export default function Metrics() {
  const { data, error } = usePolling('/metrics');

  if (!data) return <p className="text-muted">{error ?? 'Loading...'}</p>;
  return (
    <>
      <h1 className="mb-2 text-2xl font-bold">Response times</h1>
      <p className="mb-6 max-w-2xl text-muted">
        MTTA is the average time until someone says &quot;I&apos;ve got it&quot;. MTTR is the average time until the
        problem is gone. Both are counted from the moment the incident opened.
      </p>
      <table className="w-full rounded-lg border border-line bg-white text-left">
        <thead className="text-sm text-muted">
          <tr>
            {['Week of', 'Service', 'Incidents', 'MTTA', 'MTTR'].map((title) => (
              <th key={title} className="px-4 py-3 font-normal">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.week + row.service} className="border-t border-line tabular-nums">
              <td className="px-4 py-3">{day(row.week.slice(0, 10) + 'T00:00')}</td>
              <td className="px-4 py-3">{row.service}</td>
              <td className="px-4 py-3">{row.incidents}</td>
              <td className="px-4 py-3">{duration(row.mtta)}</td>
              <td className="px-4 py-3">{duration(row.mttr)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data.length === 0 && <p className="mt-4 text-muted">No incidents yet.</p>}
    </>
  );
}
