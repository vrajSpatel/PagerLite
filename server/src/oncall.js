import { db } from './db.js';

const WEEK = 7 * 24 * 60 * 60 * 1000;

// Expects a team with its members and overrides
export function whoIsOnCall(team, at = new Date()) {
  const members = [...team.members].sort((a, b) => a.position - b.position);
  if (members.length === 0) return { primary: null, secondary: null };

  const week = Math.floor((at - team.rotationStart) / WEEK);
  const turn = ((week % members.length) + members.length) % members.length;
  const scheduled = members[turn];
  const next = members[(turn + 1) % members.length];

  // The newest override wins when two overlap
  const override = team.overrides
    .filter((o) => o.startsAt <= at && at < o.endsAt)
    .sort((a, b) => b.id - a.id)[0];
  const primary = override ? members.find((m) => m.id === override.userId) : scheduled;

  // If the stand-in is also next in line, the person they cover for becomes the backup
  const secondary = next.id === primary.id ? scheduled : next;
  return { primary, secondary: secondary.id === primary.id ? null : secondary };
}

export const getTeams = () =>
  db.team.findMany({
    orderBy: { id: 'asc' },
    include: {
      members: { orderBy: { position: 'asc' } },
      services: true,
      overrides: { where: { endsAt: { gt: new Date() } }, include: { user: true }, orderBy: { startsAt: 'asc' } },
    },
  });
