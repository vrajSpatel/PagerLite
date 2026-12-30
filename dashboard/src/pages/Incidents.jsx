import { Link } from 'react-router';
import { usePolling } from '../api.js';
import { between, clock, day } from '../format.js';
import Severity from '../Severity.jsx';

function Row({ incident }) {
  const { id, title, service, severity, status, owner, createdAt, resolvedAt, _count } = incident;
  return (
    <li className="border-b border-line last:border-0">
      <Link
        to={`/incidents/${id}`}
        className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-x-4 px-4 py-3 hover:bg-paper"
      >
        <Severity level={severity} />
        <span>
          <span className="font-semibold">{title}</span>
          <span className="block text-sm text-muted">
            #{id} on {service.name}, {_count.alerts} {_count.alerts === 1 ? 'alert' : 'alerts'}
          </span>
        </span>
        <span className="text-right text-sm">
          {status === 'TRIGGERED' && <strong className="text-sev1">Waiting for someone</strong>}
          {status === 'ACKNOWLEDGED' && <span>{owner?.name} is on it</span>}
          {status === 'RESOLVED' && <span>Resolved in {between(createdAt, resolvedAt)}</span>}
          <span className="block text-muted">
            {day(createdAt)}, {clock(createdAt)}
          </span>
        </span>
      </Link>
    </li>
  );
}

function List({ title, incidents, empty }) {
  return (
    <section className="mb-10">
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      <ul className="rounded-lg border border-line bg-white">
        {incidents.map((incident) => (
          <Row key={incident.id} incident={incident} />
        ))}
        {incidents.length === 0 && <li className="px-4 py-6 text-muted">{empty}</li>}
      </ul>
    </section>
  );
}

export default function Incidents() {
  const { data, error } = usePolling('/incidents');
  const { data: summary } = usePolling('/summary');

  if (!data) return <p className="text-muted">{error ?? 'Loading...'}</p>;
  return (
    <>
      {summary?.incidents > 0 && (
        <p className="mb-8 text-2xl">
          <strong>{summary.rawAlerts}</strong> alerts came in, grouped into <strong>{summary.incidents}</strong>{' '}
          {summary.incidents === 1 ? 'incident' : 'incidents'}.
        </p>
      )}
      <List title="Open" incidents={data.open} empty="Nothing is broken right now." />
      <List title="Resolved" incidents={data.resolved} empty="No incidents yet." />
    </>
  );
}
