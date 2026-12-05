import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const contracts = readJson('../migrations/actor-input-contracts.json');
const apiOnly = readJson('../migrations/api-only-input-keys.json');
const outputFields = readJson('./fixtures/output-fields.json');
const placeRow = readJson('./fixtures/place-row.json');
const reviewRow = readJson('./fixtures/review-row.json');
const load = (file) => readJson('../n8n/' + file);
const node = (workflow, name) => workflow.nodes.find((candidate) => candidate.name === name);
const plain = (value) => JSON.parse(JSON.stringify(value));
const hour = 60 * 60 * 1000;

const TEMPLATES = {
  'google-maps-b2b-lead-pipeline.json': 'google-maps-email-extractor',
  'google-maps-review-reply-monitor.json': 'google-maps-reviews-scraper',
  'google-maps-competitor-popular-times.json': 'google-maps-scraper',
  'google-maps-no-website-leads.json': 'google-maps-scraper',
  'google-maps-local-leads-sheets-crm.json': 'google-maps-email-extractor',
  'google-reviews-reputation-alerts-slack.json': 'google-reviews-scraper',
};
const lead = load('google-maps-b2b-lead-pipeline.json');
const monitor = load('google-maps-review-reply-monitor.json');
const tracker = load('google-maps-competitor-popular-times.json');
const noSite = load('google-maps-no-website-leads.json');

function runCode(workflow, name, { body = [], state = {}, prior = {}, input } = {}) {
  return plain(runInNewContext('(function () {\n' + node(workflow, name).parameters.jsCode + '\n})()', {
    $input: { first: () => ({ json: input ?? { body } }) },
    $getWorkflowStaticData: () => state,
    $: (ref) => ({ all: () => prior[ref], first: () => prior[ref][0] }),
    URL,
  }, { timeout: 1000 }));
}

function typeOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (Number.isInteger(value)) return 'integer';
  return typeof value;
}

test('fixture rows carry every dataset field with the type the Actor declares', () => {
  for (const [row, slug] of [[placeRow, 'google-maps-scraper'], [placeRow, 'google-maps-email-extractor'],
    [reviewRow, 'google-maps-reviews-scraper']]) {
    const fields = outputFields[slug];
    for (const [key, types] of Object.entries(fields)) {
      assert.ok(Object.hasOwn(row, key), slug + ': fixture lacks ' + key);
      const type = typeOf(row[key]);
      assert.ok(types.includes(type) || (type === 'integer' && types.includes('number')) || types.includes('any'),
        slug + '.' + key + ' is ' + type);
    }
  }
});

for (const [file, slug] of Object.entries(TEMPLATES)) {
  test(file + ' is an inactive n8n import that runs ' + slug + ' with valid input', () => {
    const workflow = load(file);
    assert.equal(workflow.active, false);
    const names = new Set(workflow.nodes.map(({ name }) => name));
    assert.equal(names.size, workflow.nodes.length);
    assert.equal(new Set(workflow.nodes.map(({ id }) => id)).size, workflow.nodes.length);
    for (const [from, { main }] of Object.entries(workflow.connections)) {
      assert.ok(names.has(from), from);
      for (const target of main.flat()) assert.ok(names.has(target.node), target.node);
    }
    const start = node(workflow, 'Start Actor').parameters;
    assert.match(start.url, new RegExp('^https://api\\.apify\\.com/v2/acts/deepmine~' + slug
      + '/runs\\?timeout=\\d+&maxTotalChargeUsd=0\\.10$'));
    const input = JSON.parse(start.jsonBody);
    const known = { ...contracts[slug], ...(apiOnly[slug] ?? {}) };
    for (const [key, value] of Object.entries(input)) {
      assert.ok(Object.hasOwn(known, key), slug + ' does not read ' + key);
      const spec = known[key];
      const type = typeOf(value);
      assert.equal(type, spec.type, key);
      if (spec.enum) assert.ok(spec.enum.includes(value), key);
      if (spec.minimum !== undefined) assert.ok(value >= spec.minimum, key);
      if (spec.maximum !== undefined) assert.ok(value <= spec.maximum, key);
    }
    assert.doesNotMatch(JSON.stringify(workflow), /apify_api_|pat-na1|xox[bp]-/i);
    assert.doesNotMatch(JSON.stringify(workflow), /[\u2013\u2014]/);
    for (const request of workflow.nodes.filter(({ type }) => type === 'n8n-nodes-base.httpRequest')) {
      assert.equal(request.parameters.authentication, 'genericCredentialType', request.name);
      if (/api\.apify\.com/.test(request.parameters.url)) assert.equal(request.parameters.genericAuthType, 'httpBearerAuth');
    }
    assert.throws(() => runCode(workflow, 'Check Actor Success', { input: { data: { status: 'FAILED' } } }), /FAILED/);
    assert.deepEqual(runCode(workflow, 'Check Actor Success', {
      input: { data: { status: 'SUCCEEDED', defaultDatasetId: 'test-dataset' } },
    }), [{ json: { datasetId: 'test-dataset' } }]);
  });

  test(file + ' reads only fields that ' + slug + ' writes', () => {
    const fields = outputFields[slug];
    for (const code of load(file).nodes.filter(({ type }) => type === 'n8n-nodes-base.code')) {
      for (const [, key] of code.parameters.jsCode.matchAll(/\brow\??\.([A-Za-z_]\w*)/g)) {
        assert.ok(Object.hasOwn(fields, key), code.name + ' reads ' + key + ', which ' + slug + ' never writes');
      }
    }
  });
}

test('lead pipeline keeps a mail-server checked email on the business domain', () => {
  const other = { ...placeRow, placeId: 'ChIJexampleOtherPlace00002', emails: ['owner@gmail.example', 'info@shop.example'],
    website: 'https://shop.example/', emailChecks: [
      { email: 'owner@gmail.example', valid: true, syntaxOk: true, mxFound: true },
      { email: 'info@shop.example', valid: true, syntaxOk: true, mxFound: true }] };
  const rows = [
    placeRow, { ...placeRow }, other,
    { ...placeRow, placeId: 'ChIJexampleUncheckedMail03', emailChecks: null },
    { ...placeRow, placeId: 'ChIJexampleNoMailServer04', emailChecks: [{ ...placeRow.emailChecks[0], mxFound: false }] },
    { ...placeRow, placeId: 'ChIJexampleNotOnWebsite005', emails: [] },
    { ...placeRow, placeId: 'ChIJexampleClosedPlace0006', permanentlyClosed: true },
    { ...placeRow, placeId: null }, null, 'row',
  ];
  const leads = runCode(lead, 'Score and Deduplicate Leads', { body: rows });
  assert.deepEqual(leads.map(({ json }) => json.place_id), [placeRow.placeId, other.placeId]);
  assert.deepEqual(leads[0].json, {
    place_id: 'ChIJexampleHarborDental0001', business_name: 'Harbor Family Dental', category: 'Dentist',
    email: 'frontdesk@harborfamilydental.example', email_check: 'syntax_and_mx', other_emails: '',
    phone: '+12085550142', website: 'https://www.harborfamilydental.example/', rating: 4.8, reviews: 312,
    address: '1200 W Main St, Boise, ID 83702', city: 'Boise', state: 'Idaho', postal_code: '83702', country: 'US',
    linkedin: 'https://www.linkedin.com/company/harbor-family-dental-example',
    facebook: 'https://www.facebook.com/harborfamilydentalexample',
    instagram: 'https://www.instagram.com/harborfamilydental.example', unclaimed_profile: 'no', search: 'dentist',
    maps_url: placeRow.url,
  });
  assert.equal(leads[1].json.email, 'info@shop.example');
  assert.equal(leads[1].json.other_emails, 'owner@gmail.example');
  const [batch] = runCode(lead, 'Prepare HubSpot Contacts', { prior: { 'Score and Deduplicate Leads': leads } });
  assert.equal(batch.json.inputs.length, 2);
  assert.deepEqual(batch.json.inputs[0], {
    idProperty: 'email', id: 'frontdesk@harborfamilydental.example', properties: {
      email: 'frontdesk@harborfamilydental.example', company: 'Harbor Family Dental', phone: '+12085550142',
      website: 'https://www.harborfamilydental.example/', address: '1200 W Main St, Boise, ID 83702', city: 'Boise',
      state: 'Idaho', zip: '83702', country: 'US',
    },
  });
  assert.deepEqual(runCode(lead, 'Prepare HubSpot Contacts', { prior: { 'Score and Deduplicate Leads': [] } }), []);
  assert.equal(node(lead, 'Upsert Contacts in HubSpot').disabled, true);
  assert.equal(node(lead, 'Upsert Leads in Google Sheets').parameters.columns.matchingColumns[0], 'place_id');
});

test('review monitor alerts once per change and tracks owner replies', () => {
  const now = Date.now();
  const at = (hours) => new Date(now - hours * hour).toISOString();
  const unanswered = { ...reviewRow, reviewId: 'r-unanswered', publishedAtDate: at(5), responseFromOwnerText: null,
    responseFromOwnerAgo: null, responseFromOwnerDate: null, text: 'Rude <!channel> & slow' };
  const replied = { ...reviewRow, reviewId: 'r-replied', publishedAtDate: at(30), responseFromOwnerDate: at(25) };
  const rows = [
    unanswered, { ...unanswered }, replied,
    { ...reviewRow, reviewId: 'r-good', stars: 5 },
    { ...reviewRow, reviewId: 'r-old', publishedAtDate: '2025-01-01T00:00:00.000Z' },
    { ...reviewRow, reviewId: 'r-bad-link', reviewUrl: 'https://example.invalid/maps', url: 'https://example.invalid/' },
    { ...reviewRow, reviewId: '' }, null,
  ];
  const state = {};
  const first = runCode(monitor, 'Track Reviews and Owner Replies', { body: rows, state });
  assert.equal(first.length, 1);
  const digest = first[0].json;
  assert.deepEqual(Object.keys(digest.updates).sort(), [
    JSON.stringify([reviewRow.placeId, 'r-replied']), JSON.stringify([reviewRow.placeId, 'r-unanswered'])]);
  assert.match(digest.text, /^\*New 2-star or lower reviews\*/);
  assert.match(digest.text, /Rude &lt;!channel&gt; &amp; slow/);
  assert.match(digest.text, /no owner reply yet/);
  assert.match(digest.text, /owner replied/);
  assert.match(digest.html, /Rude &lt;!channel&gt; &amp; slow/);
  assert.equal(digest.subject, 'Google reviews: 2 new, 0 awaiting a reply, 0 replied');
  assert.deepEqual(state, {}, 'state only changes after Slack confirms');

  const remember = (ok, digestRow) => runCode(monitor, 'Remember Tracked Reviews', {
    state, prior: { 'Send Review Alerts to Slack': [{ json: { ok } }], 'Track Reviews and Owner Replies': [{ json: digestRow }] },
  });
  assert.throws(() => remember(false, digest), /did not confirm/);
  assert.deepEqual(remember(true, digest), [{ json: { tracked: 2 } }]);
  assert.deepEqual(runCode(monitor, 'Track Reviews and Owner Replies', { body: rows, state }), []);

  const later = { ...unanswered, publishedAtDate: at(50) };
  const [overdue] = runCode(monitor, 'Track Reviews and Owner Replies', { body: [later], state });
  assert.match(overdue.json.text, /^\*No owner reply after 48 hours\*/);
  remember(true, overdue.json);
  assert.deepEqual(runCode(monitor, 'Track Reviews and Owner Replies', { body: [later], state }), []);

  const answered = { ...later, responseFromOwnerText: 'Sorry, please call us.', responseFromOwnerDate: at(2) };
  const [reply] = runCode(monitor, 'Track Reviews and Owner Replies', { body: [answered], state });
  assert.match(reply.json.text, /^\*Owner replied\*\n.*replied 48 hours after the review$/);
  assert.equal(reply.json.subject, 'Google reviews: 0 new, 0 awaiting a reply, 1 replied');
  remember(true, reply.json);
  assert.deepEqual(runCode(monitor, 'Track Reviews and Owner Replies', { body: [answered], state }), []);

  const noDate = { ...reviewRow, reviewId: 'r-no-date', publishedAtDate: at(60), responseFromOwnerDate: null };
  const [undated] = runCode(monitor, 'Track Reviews and Owner Replies', { body: [noDate], state });
  assert.match(undated.json.text, /owner replied/);
  const order = ['Send Review Alerts to Slack', 'Email a Copy', 'Remember Tracked Reviews'];
  assert.equal(monitor.connections['Track Reviews and Owner Replies'].main[0][0].node, order[0]);
  for (let i = 0; i < order.length - 1; i++) assert.equal(monitor.connections[order[i]].main[0][0].node, order[i + 1]);
  assert.equal(node(monitor, 'Email a Copy').disabled, true);
});

test('competitor tracker reads popular times and review changes per market', () => {
  const austin = { ...placeRow, searchString: 'coffee shop in Austin, Texas, USA', rank: 1 };
  const denver = { ...placeRow, placeId: 'ChIJexampleDenverCoffee002', title: 'Mile High Roasters',
    searchString: 'coffee shop in Denver, Colorado, USA', rank: 2, totalScore: 4.1, reviewsCount: 90,
    popularTimesHistogram: null, popularTimesLivePercent: null, popularTimesLiveText: null, temporarilyClosed: true };
  const state = {};
  const rows = runCode(tracker, 'Build Competitor Snapshot', { body: [austin, { ...austin }, denver, { placeId: 'bad' }, null], state });
  assert.equal(rows.length, 2);
  const [first, second] = rows.map(({ json }) => json);
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(first.snapshot_key, today + '|coffee shop in Austin, Texas, USA|ChIJexampleHarborDental0001');
  assert.equal(first.market, 'coffee shop in Austin, Texas, USA');
  assert.deepEqual([first.busiest_day, first.busiest_hour, first.busiest_percent], ['Saturday', '21:00', 100]);
  assert.deepEqual([first.live_busyness, first.live_text], [58, 'A little busy']);
  assert.deepEqual([first.new_reviews, first.rating_change], ['', '']);
  assert.deepEqual([second.busiest_day, second.status], ['', 'Temporarily closed']);
  const prior = { 'Build Competitor Snapshot': rows };
  const [digest] = runCode(tracker, 'Build Market Digest', { prior });
  assert.match(digest.json.text, /2 places in 2 markets/);
  assert.match(digest.json.text, /Mile High Roasters: temporarily closed/);
  assert.match(digest.json.text, /Busiest: Harbor Family Dental, Saturday 21:00/);
  assert.throws(() => runCode(tracker, 'Remember Snapshot', { state, prior: { ...prior, 'Send Snapshot to Slack': [{ json: {} }] } }),
    /did not confirm/);
  runCode(tracker, 'Remember Snapshot', { state, prior: { ...prior, 'Send Snapshot to Slack': [{ json: { ok: true } }] } });
  const grown = { ...austin, reviewsCount: 330, totalScore: 4.7 };
  const [next] = runCode(tracker, 'Build Competitor Snapshot', { body: [grown], state });
  assert.deepEqual([next.json.new_reviews, next.json.rating_change], [18, -0.1]);
  const [moved] = runCode(tracker, 'Build Market Digest', { prior: { 'Build Competitor Snapshot': [next] } });
  assert.match(moved.json.text, /Harbor Family Dental: \+18 reviews, rating -0\.1/);
});

test('no-website finder ranks reachable businesses without a site and skips repeats', () => {
  const base = { ...placeRow, website: null, domain: null, emails: null, emailChecks: null, websiteCheck: null };
  const strong = { ...base, placeId: 'ChIJexampleStrongNoSite001', title: 'Tulsa Pipe Pros', reviewsCount: 45,
    totalScore: 4.6, claimThisBusiness: true, imagesCount: 3 };
  const weak = { ...base, placeId: 'ChIJexampleWeakNoSite00002', title: 'New Roof Co', reviewsCount: 2,
    totalScore: 3.5, claimThisBusiness: false, imagesCount: 20 };
  const rows = [weak, strong, { ...strong }, placeRow,
    { ...base, placeId: 'ChIJexampleNoPhone00000003', phone: null, phoneUnformatted: null },
    { ...base, placeId: 'ChIJexampleClosedNoSite004', permanentlyClosed: true }];
  const state = {};
  const leads = runCode(noSite, 'Find No-Website Leads', { body: rows, state });
  assert.deepEqual(leads.map(({ json }) => [json.business_name, json.lead_score, json.pitch]), [
    ['Tulsa Pipe Pros', 6, 'no website, unclaimed Google profile, few photos'],
    ['New Roof Co', 1, 'no website, rating under 4'],
  ]);
  assert.equal(leads[0].json.phone, '+12085550142');
  assert.deepEqual(state, {});
  runCode(noSite, 'Remember Delivered Leads', { state, prior: { 'Find No-Website Leads': leads } });
  assert.deepEqual(runCode(noSite, 'Find No-Website Leads', { body: rows, state }), []);
  assert.equal(JSON.parse(node(noSite, 'Start Actor').parameters.jsonBody).website, 'withoutWebsite');
});
