import { useState } from 'react';
import { send } from '../api.js';
import { clock, day } from '../format.js';

function Team({ team, reload }) {
  const [problem, setProblem] = useState(null);
  const { primary, secondary } = team.onCall;

  async function save(method, path, body) {
    try {
      await send(method, path, body);
      setProblem(null);
      reload();
    } catch (e) {
      setProblem(e.message);
    }
  }

  function addSwap(event) {
    event.preventDefault();
    const form = new FormData(event.target);
    save('POST', `/teams/${team.id}/overrides`, {
      userId: Number(form.get('user')),
      // The inputs give local time without a zone
      startsAt: new Date(form.get('from')),
      endsAt: new Date(form.get('to')),
    });
  }

  const role = (member) => {
    if (member.id === primary?.id) return 'On call';
    if (member.id === secondary?.id) return 'Backup';
    return '';
  };

  return (
    <section className="mb-8 rounded-lg border border-line bg-white p-5">
      <h2 className="text-lg font-semibold">{team.name}</h2>
      <p className="mb-4 text-muted">
        Looks after {team.services.map((service) => service.name).join(', ')}. The rotation moves down the list every
        Monday.
      </p>
      {problem && (
        <p role="alert" className="mb-4 rounded border border-sev1 px-3 py-2 text-sev1">
          {problem}
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-2">
        <table className="w-full self-start text-left">
          <thead className="text-sm text-muted">
            <tr>
              <th className="pr-3 pb-2 font-normal">Name</th>
              <th className="pr-3 pb-2 font-normal">This week</th>
              <th className="pr-3 pb-2 font-normal">Discord ID</th>
            </tr>
          </thead>
          <tbody>
            {team.members.map((member) => (
              <tr key={member.id} className="border-t border-line">
                <td className="py-2 pr-3">{member.name}</td>
                <td className="py-2 pr-3 font-semibold">{role(member)}</td>
                <td className="py-2">
                  <input
                    className="field w-full"
                    defaultValue={member.discordId ?? ''}
                    aria-label={`Discord ID of ${member.name}`}
                    placeholder="Not linked"
                    onBlur={(e) =>
                      e.target.value !== (member.discordId ?? '') &&
                      save('PATCH', `/users/${member.id}`, { discordId: e.target.value })
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div>
          <h3 className="mb-1 font-semibold">If nobody answers</h3>
          <label className="mb-6 block">
            Page the backup, then the whole channel, after{' '}
            <input
              className="field w-20"
              type="number"
              min="0.5"
              step="0.5"
              defaultValue={team.escalateAfterSec / 60}
              onBlur={(e) => save('PATCH', `/teams/${team.id}`, { escalateAfterSec: Math.round(e.target.value * 60) })}
            />{' '}
            minutes each.
          </label>

          <h3 className="mb-2 font-semibold">Swap a shift</h3>
          {team.overrides.map((swap) => (
            <p key={swap.id} className="mb-2">
              {swap.user.name}, {day(swap.startsAt)} {clock(swap.startsAt)} to {day(swap.endsAt)} {clock(swap.endsAt)}{' '}
              <button className="underline" onClick={() => save('DELETE', `/overrides/${swap.id}`)}>
                Remove
              </button>
            </p>
          ))}
          <form className="flex flex-wrap items-end gap-2" onSubmit={addSwap}>
            <select className="field" name="user" aria-label="Who takes the shift">
              {team.members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
            <label className="text-sm text-muted">
              From <input className="field text-ink" type="datetime-local" name="from" required />
            </label>
            <label className="text-sm text-muted">
              To <input className="field text-ink" type="datetime-local" name="to" required />
            </label>
            <button className="button">Add swap</button>
          </form>
        </div>
      </div>
    </section>
  );
}

export default function OnCall({ teams, reload }) {
  return teams.map((team) => <Team key={team.id} team={team} reload={reload} />);
}
