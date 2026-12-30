import { createHash } from 'node:crypto';

// Labels that say which thing is broken. Others (payment method, pod, status code)
// only describe the symptom, so they don't split an incident.
const KEY_LABELS = ['instance', 'region', 'volume'];

const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

export function fingerprint({ service, name, labels }) {
  return hash([service, name, ...KEY_LABELS.map((key) => labels[key] ?? '')]);
}

// Identifies one alert series, using all its labels
export function sourceKey(labels) {
  return hash(Object.entries(labels).sort(([a], [b]) => (a < b ? -1 : 1)));
}
