const colors = { SEV1: 'bg-sev1', SEV2: 'bg-sev2', SEV3: 'bg-sev3' };

export default function Severity({ level }) {
  return <span className={`justify-self-start rounded px-1.5 py-0.5 text-xs font-bold text-white ${colors[level]}`}>{level}</span>;
}
