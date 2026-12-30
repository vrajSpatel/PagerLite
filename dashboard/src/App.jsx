import { useState } from 'react';
import { NavLink, Route, Routes } from 'react-router';
import { usePolling } from './api.js';
import Incident from './pages/Incident.jsx';
import Incidents from './pages/Incidents.jsx';
import Metrics from './pages/Metrics.jsx';
import OnCall from './pages/OnCall.jsx';

const links = [
  ['/', 'Incidents'],
  ['/on-call', 'On call'],
  ['/metrics', 'Response times'],
];

export default function App() {
  const { data: teams, error, reload } = usePolling('/teams');
  const [userId, setUserId] = useState(() => Number(localStorage.getItem('userId')) || null);

  const people = teams?.flatMap((team) => team.members) ?? [];
  const me = people.find((person) => person.id === userId) ?? people[0];

  function changeUser(event) {
    localStorage.setItem('userId', event.target.value);
    setUserId(Number(event.target.value));
  }

  return (
    <div className="mx-auto max-w-6xl px-5 pb-16">
      <header className="flex flex-wrap items-center gap-x-8 gap-y-3 py-5">
        <span className="text-xl font-bold">PagerLite</span>
        <nav className="flex gap-5">
          {links.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `border-b-2 py-1 ${isActive ? 'border-ink font-semibold' : 'border-transparent text-muted hover:text-ink'}`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <label className="ml-auto text-sm text-muted">
          You are{' '}
          <select className="field text-ink" value={me?.id ?? ''} onChange={changeUser}>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
      </header>

      {/* The little screen of a pager */}
      <div className="mb-8 flex flex-wrap gap-x-12 gap-y-1 rounded-lg border-4 border-ink bg-lcd px-5 py-3 font-mono text-lcd-ink">
        <span>ON CALL NOW</span>
        {teams?.map((team) => (
          <span key={team.id}>
            {team.name}: <strong>{team.onCall.primary?.name ?? 'nobody'}</strong>
          </span>
        ))}
        {error && <span>No connection to the server</span>}
      </div>

      <main>
        <Routes>
          <Route path="/" element={<Incidents />} />
          <Route path="/incidents/:id" element={<Incident me={me} />} />
          <Route path="/on-call" element={<OnCall teams={teams ?? []} reload={reload} />} />
          <Route path="/metrics" element={<Metrics />} />
          <Route path="*" element={<p>There is no page here.</p>} />
        </Routes>
      </main>
    </div>
  );
}
