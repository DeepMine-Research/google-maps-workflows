import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { convert } from '../migrations/convert_input.mjs';

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const contracts = readJson('../migrations/actor-input-contracts.json');
const profiles = readJson('../migrations/profiles.json');
const { supported, unsupported } = readJson('./converter-cases.json');
const paths = {
  'google-maps-scraper': 'MAPS_SNAPSHOT_SCHEMA',
  'google-reviews-scraper': 'REVIEWS_SNAPSHOT_SCHEMA',
  'google-maps-email-extractor': 'EMAIL_SNAPSHOT_SCHEMA',
};
const fields = ['type', 'enum', 'minimum', 'maximum'];

function checkSchema(slug, data) {
  const path = process.env[paths[slug]];
  const properties = path ? JSON.parse(readFileSync(path, 'utf8')).properties : contracts[slug];
  for (const [key, value] of Object.entries(data)) {
    assert.ok(Object.hasOwn(properties, key), slug + ': ' + key);
    const spec = properties[key];
    const type = Array.isArray(value) ? 'array' : Number.isSafeInteger(value) ? 'integer' : typeof value;
    assert.equal(type, spec.type, key);
    if (spec.enum) assert.ok(spec.enum.includes(value), key);
    if (spec.minimum !== undefined) assert.ok(value >= spec.minimum, key);
    if (spec.maximum !== undefined) assert.ok(value <= spec.maximum, key);
  }
}

test('all supplied Actor schemas match their checked-in contracts', () => {
  for (const [slug, variable] of Object.entries(paths)) {
    if (!process.env[variable]) continue;
    const { properties } = JSON.parse(readFileSync(process.env[variable], 'utf8'));
    const projected = Object.fromEntries(Object.entries(properties).map(
      ([key, spec]) => [key, Object.fromEntries(Object.entries(spec).filter(([field]) => fields.includes(field)))],
    ));
    assert.deepEqual(projected, contracts[slug]);
  }
});

for (const [profile, cases] of Object.entries(supported)) {
  test('converts and schema checks every ' + profile + ' field', () => {
    const covered = new Set();
    for (const { input, output } of cases) {
      const converted = convert(profile, input);
      assert.deepEqual(converted, output);
      checkSchema(profiles[profile].target, converted);
      Object.keys(converted).forEach((key) => covered.add(key));
    }
    assert.deepEqual(covered, new Set([...profiles[profile].copy, ...Object.keys(profiles[profile].defaults)]));
  });

  test('converter CLI emits the documented ' + profile + ' example for stdin', () => {
    const before = readJson('../migrations/examples/compass-' + profile + '.json');
    const after = readJson('../migrations/examples/deepmine-' + profile + '.json');
    const result = spawnSync(process.execPath, ['migrations/convert_input.mjs', profile, '-'], {
      cwd: new URL('..', import.meta.url), input: JSON.stringify(before), encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), after);
    checkSchema(profiles[profile].target, after);
  });
}

test('rejects bad types, filters with no mapping, and ambiguous inputs', () => {
  for (const { profile, input, error } of unsupported) {
    assert.throws(() => convert(profile, input), new RegExp(error));
  }
  assert.throws(() => convert('toString', {}), /Select places, reviews, scraperlink, or kaix/);
  assert.throws(() => convert('places', JSON.parse('{"__proto__":0}')), /No automatic mapping/);
});

for (const name of ['google-maps-local-leads-sheets-crm', 'google-reviews-reputation-alerts-slack']) {
  test(name + ' is inactive with valid links and Actor input', () => {
    const workflow = readJson('../n8n/' + name + '.json');
    assert.equal(workflow.active, false);
    assert.equal(new Set(workflow.nodes.map((node) => node.id)).size, workflow.nodes.length);
    const byName = new Map(workflow.nodes.map((node) => [node.name, node]));
    for (const [from, { main }] of Object.entries(workflow.connections)) {
      assert.ok(byName.has(from), from);
      for (const { node } of main.flat()) assert.ok(byName.has(node), node);
    }
    assert.deepEqual(workflow.connections['Run Still Active?'].main.map((branch) => branch[0].node),
      ['Wait 15 Seconds', 'Check Actor Success']);
    const start = byName.get('Start Actor').parameters;
    const endpoint = new URL(start.url);
    assert.equal(endpoint.searchParams.get('maxTotalChargeUsd'), '0.10');
    const slug = endpoint.pathname.match(/deepmine~([^/]+)/)[1];
    checkSchema(slug, JSON.parse(start.jsonBody));
    const success = new Function('$input', byName.get('Check Actor Success').parameters.jsCode);
    assert.throws(() => success({ first: () => ({ json: { data: { status: 'TIMED-OUT' } } }) }), /TIMED-OUT/);
    assert.deepEqual(success({ first: () => ({ json: {
      data: { status: 'SUCCEEDED', defaultDatasetId: 'test-dataset' },
    } }) }), [{ json: { datasetId: 'test-dataset' } }]);
  });
}

function runCode(file, nodeName, bindings) {
  const { nodes } = readJson('../n8n/' + file + '.json');
  const node = nodes.find(({ name }) => name === nodeName);
  return new Function(...Object.keys(bindings), node.parameters.jsCode)(...Object.values(bindings));
}

test('lead workflow checks both contact signals before deduplicating', () => {
  const row = {
    placeId: 'test-place', emails: ['hello@example.test'],
    emailChecks: [{ email: 'hello@example.test', valid: true, syntaxOk: true, mxFound: true }],
    phoneUnformatted: '+15125550123', phones: ['+1 (512) 555-0123'],
    title: 'Example business', url: 'https://www.google.com/maps?cid=123',
  };
  const results = runCode('google-maps-local-leads-sheets-crm', 'Check and Deduplicate Contacts', {
    $input: { first: () => ({ json: { body: [
      { ...row, phones: [], phonesUncertain: row.phones },
      { ...row, placeId: 'untrusted', emails: ['nope@example.test'] },
      { ...row, placeId: 'unknown-mx', emailChecks: [{ ...row.emailChecks[0], mxFound: null }] },
      null, row, row,
    ] } }) },
  });
  assert.equal(results.length, 1);
  assert.deepEqual(results[0].json, {
    place_id: row.placeId, business_name: row.title, email: row.emails[0], email_check: 'syntax_and_mx',
    phone: row.phoneUnformatted, phone_check: 'maps_and_website_match', website: '', maps_url: row.url, address: '',
  });
});

test('review alerts require recent, low-star, linked, undelivered reviews', () => {
  const file = 'google-reviews-reputation-alerts-slack';
  const row = {
    placeId: 'test-place', reviewId: 'new', stars: 2, publishedAtDate: new Date(Date.now() - 60000).toISOString(),
    reviewUrl: 'https://www.google.com/maps/reviews/123', title: 'Example business', text: 'Slow <!channel> & cold',
  };
  const state = { delivered: { '["test-place","previous"]': Date.now() } };
  const rows = [
    { ...row, reviewId: 'previous' },
    { ...row, reviewId: 'old', publishedAtDate: '2000-01-01T00:00:00Z' },
    { ...row, reviewId: 'high', stars: 3 },
    { ...row, reviewId: 'bad-link', reviewUrl: 'https://example.invalid/maps/reviews/123' },
    row,
    row,
  ];
  const runAlerts = () => runCode(file, 'Find New Low-Star Reviews', {
    $input: { first: () => ({ json: { body: rows } }) }, $getWorkflowStaticData: () => state,
  });
  const [digest] = runAlerts();
  assert.deepEqual(digest.json.keys, ['["test-place","new"]']);
  assert.match(digest.json.text, /Slow &lt;!channel&gt; &amp; cold/);
  assert.match(digest.json.text, /<https:\/\/www.google.com\/maps\/reviews\/123\|Review>/);
  const remember = (ok) => runCode(file, 'Remember Delivered Reviews', {
    $input: { first: () => ({ json: { ok } }) },
    $getWorkflowStaticData: () => state,
    $: () => ({ first: () => digest }),
  });
  assert.throws(() => remember(false), /did not confirm/);
  assert.deepEqual(runAlerts(), [digest]);
  remember(true);
  assert.deepEqual(runAlerts(), []);
});
