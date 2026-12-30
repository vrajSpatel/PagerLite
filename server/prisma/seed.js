import { db } from '../src/db.js';

// Rotations change on Mondays at 13:00 UTC (9 or 10 am in Halifax)
const rotationStart = new Date('2026-01-05T13:00:00Z');

const teams = [
  { name: 'Storefront', service: 'orders', members: ['Maya Chen', 'Liam Roy', 'Sara Khan'] },
  { name: 'Payments', service: 'payments', members: ['Owen Blake', 'Nadia Costa', 'Ben Muir'] },
];

if ((await db.team.count()) === 0) {
  for (const { name, service, members } of teams) {
    await db.team.create({
      data: {
        name,
        rotationStart,
        services: { create: { name: service } },
        members: { create: members.map((member, position) => ({ name: member, position })) },
      },
    });
  }
}

await db.$disconnect();
