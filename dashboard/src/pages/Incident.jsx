import { useState } from 'react';
import Markdown from 'react-markdown';
import { useParams } from 'react-router';
import { send, usePolling } from '../api.js';
import { between, clock } from '../format.js';
import Severity from '../Severity.jsx';

const dots = {
  alert: 'bg-sev1',
  severity: 'bg-sev1',
  paged: 'bg-sev2',
  acknowledged: 'bg-ink',
  resolved: 'bg-[#4b7a34]',
};

function Timeline({ events }) {
  return (
    <ol className="ml-1.5 border-l-2 border-line">
      {events.map((event) => (
        <li key={event.id} className="relative pb-5 pl-6">
          <span
            className={`absolute top-1.5 -left-[7px] size-3 rounded-full ring-4 ring-white ${dots[event.type] ?? 'bg-muted'}`}
          />
          <time className="font-mono text-sm text-muted">{clock(event.createdAt)}</time>
          <p>{event.message}</p>
          {event.output && (
            <pre className="mt-2 max-h-52 overflow-auto rounded bg-ink p-3 text-xs text-white">{event.output}</pre>
          )}
        </li>
      ))}
    </ol>
  );
}

export default function Incident({ me }) {
  const { id } = useParams();
  const { data: incident, error, reload } = usePolling(`/incidents/${id}`);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState(null);

  if (!incident) return <p className="text-muted">{error ?? 'Loading...'}</p>;

  const { status, runbook, postmortem, createdAt } = incident;
  const open = status !== 'RESOLVED';

  async function act(path, body) {
    try {
      await send('POST', `/incidents/${id}/${path}`, { userId: me.id, ...body });
      setProblem(null);
      reload();
      return true;
    } catch (e) {
      setProblem(e.message);
      return false;
    }
  }

  async function addNote(event) {
    event.preventDefault();
    if (await act('notes', { text: note })) setNote('');
  }

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <Severity level={incident.severity} />
        <h1 className="text-2xl font-bold">{incident.title}</h1>
        <div className="ml-auto flex gap-2">
          {status === 'TRIGGERED' && (
            <button className="button" onClick={() => act('acknowledge')}>
              Acknowledge
            </button>
          )}
          {open && (
            <button className="button" onClick={() => act('resolve')}>
              Resolve
            </button>
          )}
        </div>
      </div>
      <p className="mb-6 text-muted">
        #{incident.id} on {incident.service.name}, {status.toLowerCase()}
        {incident.owner && `, owned by ${incident.owner.name}`}. {incident._count.alerts}{' '}
        {incident._count.alerts === 1 ? 'alert' : 'alerts'} grouped. Acknowledged in{' '}
        {between(createdAt, incident.acknowledgedAt)}, resolved in {between(createdAt, incident.resolvedAt)}.
      </p>
      {problem && (
        <p role="alert" className="mb-6 rounded border border-sev1 px-3 py-2 text-sev1">
          {problem}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-line bg-white p-5">
          <h2 className="mb-4 text-lg font-semibold">Timeline</h2>
          <Timeline events={incident.events} />
          <form className="flex gap-2" onSubmit={addNote}>
            <input
              className="field flex-1"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What did you see or try?"
              aria-label="Note"
              required
            />
            <button className="button">Add note</button>
          </form>
        </section>

        <div className="space-y-6">
          {postmortem && (
            <section className="rounded-lg border border-line bg-white p-5">
              <div className="markdown text-sm">
                <Markdown>{postmortem}</Markdown>
              </div>
              <button className="button mt-4" onClick={() => navigator.clipboard.writeText(postmortem)}>
                Copy as Markdown
              </button>
            </section>
          )}
          <section className="rounded-lg border border-line bg-white p-5">
            {runbook.markdown ? (
              <div className="markdown">
                <Markdown>{runbook.markdown}</Markdown>
              </div>
            ) : (
              <p className="text-muted">There is no runbook for {incident.alertName} yet.</p>
            )}
            {open && runbook.steps.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {runbook.steps.map((step) => (
                  <button key={step.action} className="button" onClick={() => act('runbook', { action: step.action })}>
                    {step.label}
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
