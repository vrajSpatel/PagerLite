const time = (date) => date.toISOString().slice(0, 19).replace('T', ' ');

export function duration(from, to) {
  if (!from || !to) return 'not recorded';
  const seconds = Math.max(0, Math.round((to - from) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [hours && `${hours} h`, minutes && `${minutes} min`, `${seconds % 60} s`].filter(Boolean).join(' ');
}

export function writePostmortem(incident) {
  const { id, title, service, severity, owner, startedAt, createdAt, acknowledgedAt, resolvedAt } = incident;

  return `# Postmortem: ${title}

This is a draft built from the timeline. Look for what failed in the system, not for who made a mistake.

## Summary

Incident #${id} was a ${severity} on **${service.name}**, handled by ${owner?.name ?? 'nobody (it was never acknowledged)'}. ${incident._count.alerts} alert messages were grouped into it.

## Impact and timing

- Impact window: ${time(startedAt)} to ${time(resolvedAt)} UTC (${duration(startedAt, resolvedAt)})
- Time to detect (alert firing to incident opened): ${duration(startedAt, createdAt)}
- Time to acknowledge: ${duration(createdAt, acknowledgedAt)}
- Time to resolve: ${duration(createdAt, resolvedAt)}

## Timeline (UTC)

${incident.events.map((event) => `- ${time(event.createdAt).slice(11)} ${event.message}`).join('\n')}

## What caused it

_To fill in_

## What went well, and what didn't

_To fill in_

## Action items

- [ ] 
- [ ] 
`;
}
