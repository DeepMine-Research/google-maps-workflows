#!/usr/bin/env node
// Render the checked-in n8n imports. Use --check to detect drift.
import { readFileSync, writeFileSync } from 'node:fs';
import { b2bWorkflows } from './b2b-workflows.mjs';

const mapsPlace = 'https://www.google.com/maps?cid=3545816279418932458';
const api = 'https://api.apify.com/v2';
const auth = { authentication: 'genericCredentialType', genericAuthType: 'httpBearerAuth' };
const request = { options: { timeout: 30000 } };
const clock = (expression) => ({ rule: { interval: [{ field: 'cronExpression', expression }] } });
const leadInput = {
  searchStringsArray: ['dentist'],
  locationQuery: 'Austin, Texas, USA',
  maxCrawledPlacesPerSearch: 25,
  scrapeContacts: true,
  verifyEmails: true,
};
const reviewInput = {
  startUrls: [{ url: mapsPlace }],
  maxReviews: 30,
  reviewsSort: 'newest',
  reviewsStartDate: '1 day',
  reviewsOrigin: 'google',
  personalData: false,
};

const mapLeads = String.raw`
const rows = $input.first().json.body;
if (!Array.isArray(rows)) throw new Error('Expected an Apify dataset array.');
const seen = new Set();
const text = (value) => typeof value === 'string' ? value.trim() : '';
const digits = (value) => /^[+()\d .-]+$/.test(text(value)) ? value.replace(/\D/g, '') : '';
const out = [];

for (const row of rows) {
  if (!row || typeof row !== 'object') continue;
  const id = text(row.placeId);
  if (!/^[A-Za-z0-9_-]+$/.test(id) || seen.has(id)) continue;

  const emails = new Set((Array.isArray(row.emails) ? row.emails : [])
    .map((value) => text(value).toLowerCase()));
  const email = (Array.isArray(row.emailChecks) ? row.emailChecks : [])
    .find((check) => check?.valid === true && check.syntaxOk === true && check.mxFound === true
      && /^[^\s@]+@[^\s@]+$/.test(text(check.email))
      && emails.has(text(check.email).toLowerCase()));
  const phone = text(row.phoneUnformatted) || text(row.phone);
  const normalized = digits(phone);
  const websitePhones = Array.isArray(row.phones) ? row.phones : [];
  if (!email || normalized.length < 7 || normalized.length > 15
      || !websitePhones.some((candidate) => digits(candidate) === normalized)) continue;

  seen.add(id);
  out.push({ json: {
    place_id: id,
    business_name: text(row.title),
    email: text(email.email),
    email_check: 'syntax_and_mx',
    phone,
    phone_check: 'maps_and_website_match',
    website: text(row.website),
    maps_url: text(row.url),
    address: text(row.address),
  } });
}
return out;
`.trim();

const mapReviews = String.raw`
const rows = $input.first().json.body;
if (!Array.isArray(rows)) throw new Error('Expected an Apify dataset array.');
const now = Date.now();
const lookback = 24 * 60 * 60 * 1000;
const state = $getWorkflowStaticData('global');
const seen = state.delivered ?? {};
const batch = new Set();
const alerts = [];
function escapeSlack(value, length) {
  return (typeof value === 'string' ? value : '').replace(/[\s\u0000-\u001F]+/g, ' ')
    .trim().slice(0, length).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function mapsLink(value) {
  return typeof value === 'string' &&
    /^https:\/\/(?:www\.)?google\.com\/maps(?:[/?]|$)[^\s<>|]*$/.test(value) ? value : '';
}

for (const row of rows) {
  if (!row || (row.stars !== 1 && row.stars !== 2)) continue;
  const stamp = row.publishedAtDate;
  const published = typeof stamp === 'string' && /^\d{4}-\d{2}-\d{2}T.*Z$/.test(stamp) ? Date.parse(stamp) : NaN;
  if (!Number.isFinite(published) || published < now - lookback || published > now) continue;
  if (typeof row.reviewId !== 'string' || !row.reviewId.trim()) continue;
  const url = mapsLink(row.reviewUrl);
  const place = row.placeId || mapsLink(row.url);
  if (!place || !url) continue;
  const key = JSON.stringify([place, row.reviewId]);
  if (Object.hasOwn(seen, key) || batch.has(key)) continue;
  const title = escapeSlack(row.title, 80) || 'Google Maps listing';
  const excerpt = escapeSlack(row.text || row.textTranslated, 180);
  batch.add(key);
  alerts.push({ key, line: '• ' + row.stars + '/5 · ' + title + ' · <' + url.replace(/&/g, '&amp;')
    + '|Review> · ' + new Date(published).toISOString().slice(0, 10) + (excerpt ? '\n  ' + excerpt : '') });
  if (alerts.length === 20) break;
}
if (!alerts.length) return [];
return [{ json: {
  keys: alerts.map(({ key }) => key),
  text: '*New 1- or 2-star Google reviews*\n' + alerts.map(({ line }) => line).join('\n'),
} }];
`.trim();

const rememberReviews = String.raw`
const slack = $input.first().json;
if (slack.ok !== true) throw new Error('Slack did not confirm delivery.');
const state = $getWorkflowStaticData('global');
const now = Date.now();
const cutoff = now - 48 * 60 * 60 * 1000;
const seen = Object.fromEntries(Object.entries(state.delivered ?? {}).filter(([, time]) => time >= cutoff));
const keys = $('Find New Low-Star Reviews').first().json.keys;
for (const key of keys) seen[key] = now;
state.delivered = seen;
return [{ json: { delivered: keys.length } }];
`.trim();

function buildWorkflow(kind) {
  const lead = kind === 'leads';
  const nodes = [];
  const connections = {};
  const format = (type, version, name, position, parameters, extra = {}) => {
    const id = '82f4a1d5-dc79-45c5-9a09-' + (lead ? '1' : '2')
      + String(nodes.length + 1).padStart(11, '0');
    nodes.push({ id, name, type: 'n8n-nodes-base.' + type, typeVersion: version, position, parameters, ...extra });
  };
  const connect = (from, ...to) => {
    connections[from] = { main: to.map((name) => [{ node: name, type: 'main', index: 0 }]) };
  };
  const code = (name, position, jsCode) => format('code', 2, name, position, { jsCode });
  const http = (name, position, parameters, extra) => format('httpRequest', 4.2, name, position, parameters, extra);
  format('scheduleTrigger', 1.2, 'Schedule', [0, 0], clock(lead ? '0 9 * * *' : '*/15 * * * *'));
  format('manualTrigger', 1, 'Run Manually', [0, 200], {});
  const slug = lead ? 'google-maps-email-extractor' : 'google-reviews-scraper';
  http('Start Actor', [220, 100], {
    ...auth, method: 'POST',
    url: api + '/acts/deepmine~' + slug + '/runs?timeout=240&maxTotalChargeUsd=0.10',
    sendBody: true, specifyBody: 'json', jsonBody: JSON.stringify(lead ? leadInput : reviewInput, null, 2), ...request,
  });
  format('wait', 1.1, 'Wait 15 Seconds', [440, 100], { resume: 'timeInterval', amount: 15, unit: 'seconds' });
  http('Get Run Status', [660, 100], {
    ...auth, url: '=' + api + '/actor-runs/{{ $json.data.id }}', ...request,
  });
  format('if', 2.2, 'Run Still Active?', [880, 100], {
    conditions: {
      options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
      conditions: [{
        id: lead ? '82f4a1d5-dc79-45c5-9a09-100000000099' : '82f4a1d5-dc79-45c5-9a09-200000000099',
        leftValue: "={{ ['READY', 'RUNNING', 'TIMING-OUT', 'ABORTING'].includes($json.data.status) }}",
        rightValue: '',
        operator: { type: 'boolean', operation: 'true', singleValue: true },
      }],
      combinator: 'and',
    },
    options: {},
  });
  code('Check Actor Success', [1100, 200], [
    'const run = $input.first().json.data;',
    "if (run?.status !== 'SUCCEEDED' || !run.defaultDatasetId) {",
    "  throw new Error('Apify run ended with ' + (run?.status ?? 'unknown status') + '.');",
    '}',
    'return [{ json: { datasetId: run.defaultDatasetId } }];',
  ].join('\n'));
  http('Read Dataset', [1320, 200], {
    ...auth, url: '=' + api + '/datasets/{{ $json.datasetId }}/items?limit=100',
    options: { timeout: 30000, response: { response: { fullResponse: true, responseFormat: 'json' } } },
  });
  connect('Schedule', 'Start Actor');
  connect('Run Manually', 'Start Actor');
  connect('Start Actor', 'Wait 15 Seconds');
  connect('Wait 15 Seconds', 'Get Run Status');
  connect('Get Run Status', 'Run Still Active?');
  connect('Run Still Active?', 'Wait 15 Seconds', 'Check Actor Success');
  connect('Check Actor Success', 'Read Dataset');

  if (lead) {
    code('Check and Deduplicate Contacts', [1540, 200], mapLeads);
    format('googleSheets', 4.7, 'Upsert Leads in Google Sheets', [1760, 200], {
      operation: 'appendOrUpdate',
      documentId: { __rl: true, value: 'REPLACE_WITH_SPREADSHEET_ID', mode: 'id' },
      sheetName: { __rl: true, value: 'Leads', mode: 'name' },
      columns: { mappingMode: 'autoMapInputData', matchingColumns: ['place_id'] },
      options: { cellFormat: 'RAW', handlingExtraData: 'error' },
    });
    code('Prepare CRM Rows', [1980, 200], "return $('Check and Deduplicate Contacts').all().map(({ json }) => ({ json }));");
    http('Send to HubSpot or Clay Webhook', [2200, 200], {
      authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
      method: 'POST', url: 'https://example.invalid/incoming-google-maps-lead',
      sendBody: true, specifyBody: 'json', jsonBody: '={{ $json }}',
      options: { timeout: 20000, batching: { batch: { batchSize: 1, batchInterval: 250 } } },
    }, { disabled: true });
    connect('Read Dataset', 'Check and Deduplicate Contacts');
    connect('Check and Deduplicate Contacts', 'Upsert Leads in Google Sheets');
    connect('Upsert Leads in Google Sheets', 'Prepare CRM Rows');
    connect('Prepare CRM Rows', 'Send to HubSpot or Clay Webhook');
  } else {
    code('Find New Low-Star Reviews', [1540, 200], mapReviews);
    format('slack', 2.3, 'Send Review Alerts to Slack', [1760, 200], {
      authentication: 'oAuth2', resource: 'message', operation: 'post', select: 'channel',
      channelId: { __rl: true, value: 'REPLACE_WITH_SLACK_CHANNEL_ID', mode: 'id' },
      text: '={{ $json.text }}',
      otherOptions: { includeLinkToWorkflow: false, unfurl_links: false, unfurl_media: false },
    });
    code('Remember Delivered Reviews', [1980, 200], rememberReviews);
    connect('Read Dataset', 'Find New Low-Star Reviews');
    connect('Find New Low-Star Reviews', 'Send Review Alerts to Slack');
    connect('Send Review Alerts to Slack', 'Remember Delivered Reviews');
  }
  return {
    name: lead ? 'Google Maps Local Leads to Sheets and CRM' : 'Google Reviews Reputation Alerts to Slack',
    nodes, connections, settings: { executionOrder: 'v1', timezone: 'UTC', executionTimeout: 540 }, active: false,
  };
}

for (const [filename, workflow] of [
  ['google-maps-local-leads-sheets-crm.json', buildWorkflow('leads')],
  ['google-reviews-reputation-alerts-slack.json', buildWorkflow('reviews')],
  ...b2bWorkflows(),
]) {
  const path = new URL('../n8n/' + filename, import.meta.url);
  const expected = JSON.stringify(workflow, null, 2) + '\n';
  if (process.argv.includes('--check')) {
    if (readFileSync(path, 'utf8') !== expected) {
      console.error(filename + ' differs from the generated workflow.');
      process.exitCode = 1;
    }
  } else {
    writeFileSync(path, expected);
  }
}
