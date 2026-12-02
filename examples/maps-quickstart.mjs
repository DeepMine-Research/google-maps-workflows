import { readFile } from 'node:fs/promises';

const actors = { places: 'google-maps-scraper', reviews: 'google-reviews-scraper' };

async function main(kind) {
  if (!Object.hasOwn(actors, kind)) throw new Error('Usage: node examples/maps-quickstart.mjs {places|reviews}');
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new Error('Set APIFY_TOKEN in your environment.');
  const body = await readFile(new URL(`./${kind}-input.json`, import.meta.url), 'utf8');
  const endpoint = `https://api.apify.com/v2/acts/deepmine~${actors[kind]}/run-sync-get-dataset-items`
    + '?maxTotalChargeUsd=0.10&timeout=240&limit=100';
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(290000),
      redirect: 'error',
    });
  } catch {
    throw new Error('Could not read the dataset. Check Apify Console before retrying.');
  }
  if (!response.ok) throw new Error(`Apify returned HTTP ${response.status}. Check the run in Apify Console.`);
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error('Expected an Apify dataset array.');
  for (const row of rows) console.log(JSON.stringify(row));
}

try {
  await main(process.argv[2]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
