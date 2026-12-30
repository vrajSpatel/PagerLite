export function duration(seconds) {
  if (seconds === null || seconds === undefined) return '–';
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${s % 60} s`;
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
}

export const between = (from, to) => (from && to ? duration((new Date(to) - new Date(from)) / 1000) : '–');

export const clock = (date) => new Date(date).toLocaleTimeString('en-CA', { hour12: false });

export const day = (date) => new Date(date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
