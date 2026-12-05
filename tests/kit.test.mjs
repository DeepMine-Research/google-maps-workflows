import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { convertWithNotes } from '../migrations/convert_input.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const readJson = (path) => JSON.parse(read(path));
const blocks = (text, language) => [...text.matchAll(new RegExp('^```' + language + '\\n([\\s\\S]*?)^```', 'gm'))].map((m) => m[1]);
const placeRow = readJson('./fixtures/place-row.json');
const reviewRow = readJson('./fixtures/review-row.json');
const cases = readJson('./rival-converter-cases.json');

const guides = readdirSync(new URL('../migrations/', import.meta.url)).filter((name) => name.startsWith('switch-from-'));

test('the Node.js example in each one-line guide sends the same input as its JSON and Python examples', () => {
  let checked = 0;
  for (const name of guides) {
    const text = read('../migrations/' + name);
    if (text.includes('convert_input.mjs')) continue;
    const saved = JSON.parse(blocks(text, 'json')[0]);
    const [js] = blocks(text, 'js');
    const literal = js.match(/const input = (\{[\s\S]*?\n\});/)[1];
    assert.deepEqual(JSON.parse(JSON.stringify(runInNewContext('(' + literal + ')'))), saved, name);
    assert.match(js, /client\.actor\('deepmine\/[\w-]+'\)\.call\(input, \{ maxTotalChargeUsd: 0\.10 \}\)/);
    checked += 1;
  }
  assert.equal(checked, 3);
});

test('rival converter cases convert the same way in Node.js', () => {
  for (const { profile, input, output, notes } of cases.supported) {
    assert.deepEqual(convertWithNotes(profile, input), { output, notes });
  }
  for (const { profile, input, error } of cases.unsupported) {
    assert.throws(() => convertWithNotes(profile, input), (thrown) => thrown.message.includes(error));
  }
});

function runCode(workflow, name, body) {
  const node = workflow.nodes.find((candidate) => candidate.name === name);
  return JSON.parse(JSON.stringify(runInNewContext('(function () {\n' + node.parameters.jsCode + '\n})()', {
    $input: { first: () => ({ json: { body } }) }, $getWorkflowStaticData: () => ({}), URL,
  })));
}

test('README sheet headers match the columns each template writes', () => {
  const readme = read('../README.md');
  const sheets = [
    ['google-maps-b2b-lead-pipeline.json', 'Score and Deduplicate Leads', 'B2B Leads', placeRow],
    ['google-maps-competitor-popular-times.json', 'Build Competitor Snapshot', 'Competitors', placeRow],
    ['google-maps-no-website-leads.json', 'Find No-Website Leads', 'No Website',
      { ...placeRow, website: null, claimThisBusiness: true }],
  ];
  for (const [file, codeNode, tab, row] of sheets) {
    const workflow = readJson('../n8n/' + file);
    const [first] = runCode(workflow, codeNode, [row]);
    const sheet = workflow.nodes.find((node) => node.type === 'n8n-nodes-base.googleSheets').parameters;
    assert.equal(sheet.sheetName.value, tab);
    assert.equal(sheet.columns.matchingColumns[0], Object.keys(first.json)[0]);
    const after = readme.split('tab named `' + tab + '`')[1];
    assert.ok(after, tab);
    const header = after.match(/```text\n(.*)\n```/)[1];
    assert.deepEqual(header.split('\t'), Object.keys(first.json), file);
  }
});

test('the review monitor reads the reply fields the reviews Actor writes', () => {
  const workflow = readJson('../n8n/google-maps-review-reply-monitor.json');
  const now = Date.now();
  const row = { ...reviewRow, publishedAtDate: new Date(now - 3600000).toISOString(),
    responseFromOwnerDate: new Date(now - 1800000).toISOString() };
  const [digest] = runCode(workflow, 'Track Reviews and Owner Replies', [row]);
  assert.match(digest.json.text, /owner replied/);
  assert.deepEqual(Object.values(digest.json.updates)[0].repliedAt, Date.parse(row.responseFromOwnerDate));
});

test('ScraperLink languages beat hl, and locations replace location', () => {
  const base = { query: ['cafe'] };
  assert.equal(convertWithNotes('scraperlink', { ...base, hl: 'en', languages: ['fr'] }).output.language, 'fr');
  assert.equal(convertWithNotes('scraperlink', { ...base, hl: 'de', languages: [] }).output.language, 'de');
  assert.throws(() => convertWithNotes('scraperlink', { ...base, hl: 'en', languages: ['en', 'fr'] }),
    /Run one input per language; the destination reads one\./);
  const one = convertWithNotes('scraperlink', { ...base, location: 'Ignored, TX', locations: ['Dallas, TX'] }).output;
  assert.deepEqual([one.locationQuery, one.locations], ['Dallas, TX', undefined]);
  const two = convertWithNotes('scraperlink', { ...base, location: 'Ignored, TX', locations: ['Austin, TX', 'Dallas, TX'] }).output;
  assert.deepEqual([two.locationQuery, two.locations], [undefined, ['Austin, TX', 'Dallas, TX']]);
  assert.equal(convertWithNotes('scraperlink', { ...base, location: 'Austin, TX', locations: [] }).output.locationQuery, 'Austin, TX');
});

test('Kaix maxResults 0 and maxPhotos 0 mean every place and the most photos a row holds', () => {
  const { output, notes } = convertWithNotes('kaix', { query: 'cafe', maxResults: 0, includePhotos: true, maxPhotos: 0 });
  assert.equal(output.maxCrawledPlacesPerSearch, undefined);
  assert.equal(output.maxImages, 100);
  assert.ok(notes.some((note) => note.includes('maxResults 0')));
  assert.ok(notes.some((note) => note.includes('maxPhotos 0') && note.includes('100')));
  assert.equal(convertWithNotes('kaix', { query: 'cafe', includePhotos: false, maxPhotos: 0 }).output.maxImages, 0);
});
