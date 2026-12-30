// Breaks one of the demo services: npm run chaos -- orders-down
export const outages = {
  'orders-down': 'http://localhost:4101/chaos/crash',
  'payments-slow': 'http://localhost:4102/chaos/grow-cache',
  'disk-full': 'http://localhost:4101/chaos/fill-disk',
};

export async function breakIt(outage) {
  const response = await fetch(outages[outage], { method: 'POST' });
  if (!response.ok) throw new Error(`${outage} failed with ${response.status}`);
  return response.text();
}

if (process.argv[1] === import.meta.filename) {
  const outage = process.argv[2];
  if (!Object.hasOwn(outages, outage ?? '')) {
    console.log(`Pick one: ${Object.keys(outages).join(', ')}`);
    process.exit(1);
  }
  console.log(await breakIt(outage));
}
