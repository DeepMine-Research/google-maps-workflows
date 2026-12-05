// The four B2B n8n templates. scripts/build-workflows.mjs renders them into n8n/.
// Every field a Code node reads from a dataset row is written as row.<field>, so the tests can check each one
// against the Actor's dataset fields in tests/fixtures/output-fields.json.

const api = 'https://api.apify.com/v2';
const auth = { authentication: 'genericCredentialType', genericAuthType: 'httpBearerAuth' };
const clock = (expression) => ({ rule: { interval: [{ field: 'cronExpression', expression }] } });

const leadInput = {
  searchStringsArray: ['dentist'],
  locationQuery: 'Boise, Idaho, USA',
  maxCrawledPlacesPerSearch: 50,
  website: 'withWebsite',
  skipClosedPlaces: true,
  scrapeContacts: true,
  verifyEmails: true,
};
const monitorInput = {
  startUrls: [
    { url: 'https://www.google.com/maps?cid=3545816279418932458' },
    { url: 'https://www.google.com/maps/place/Franklin+Barbecue/@30.2701,-97.7313,17z/data=!4m6!3m5!1s0x8644b5a4ae3bcc33:0x31aba8abf8f64c84!8m2!3d30.2701!4d-97.7313' },
  ],
  maxReviews: 100,
  reviewsSort: 'newest',
  reviewsStartDate: '14 days',
  reviewsOrigin: 'google',
  personalData: false,
};
const competitorInput = {
  searchStringsArray: ['coffee shop'],
  locations: ['Austin, Texas, USA', 'Denver, Colorado, USA'],
  maxCrawledPlacesPerSearch: 10,
  scrapeContacts: false,
  maxImages: 0,
  maxReviews: 0,
};
const noWebsiteInput = {
  searchStringsArray: ['plumber', 'roofing contractor'],
  locationQuery: 'Tulsa, Oklahoma, USA',
  maxCrawledPlacesPerSearch: 40,
  website: 'withoutWebsite',
  skipClosedPlaces: true,
  scrapeContacts: false,
  maxImages: 0,
};

const helpers = String.raw`
const rows = $input.first().json.body;
if (!Array.isArray(rows)) throw new Error('Expected an Apify dataset array.');
const text = (value) => typeof value === 'string' ? value.trim() : '';
const list = (value) => Array.isArray(value) ? value.map(text).filter(Boolean) : [];
const count = (value) => Number.isSafeInteger(value) && value >= 0 ? value : '';
const score = (value) => typeof value === 'number' && value >= 0 && value <= 5 ? value : '';
const placeKey = (value) => /^[A-Za-z0-9_-]{6,}$/.test(text(value)) ? text(value) : '';
const mapsLink = (value) => /^https:\/\/(?:www\.)?google\.com\/maps(?:[/?]|$)[^\s<>|]*$/.test(text(value)) ? text(value) : '';
const slack = (value, length) => text(value).replace(/[\s\u0000-\u001F]+/g, ' ').slice(0, length)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
`.trim();

const scoreLeads = helpers + '\n' + String.raw`
const host = (value) => {
  try { return new URL(text(value)).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; }
};
const seen = new Set();
const out = [];

for (const row of rows) {
  if (!row || typeof row !== 'object') continue;
  const id = placeKey(row.placeId);
  if (!id || seen.has(id) || row.permanentlyClosed === true) continue;

  // Keep emails that the run found on the website and that passed the syntax and mail-server check.
  const found = new Set(list(row.emails).map((email) => email.toLowerCase()));
  const passed = (Array.isArray(row.emailChecks) ? row.emailChecks : [])
    .filter((check) => check && check.valid === true && check.syntaxOk === true && check.mxFound === true)
    .map((check) => text(check.email).toLowerCase())
    .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && found.has(email));
  if (!passed.length) continue;
  const domain = host(row.website);
  const own = (email) => domain !== '' && (email.endsWith('@' + domain) || email.endsWith('.' + domain));
  const email = passed.find(own) ?? passed[0];

  seen.add(id);
  out.push({ json: {
    place_id: id,
    business_name: text(row.title),
    category: text(row.categoryName),
    email,
    email_check: 'syntax_and_mx',
    other_emails: passed.filter((other) => other !== email).join(', '),
    phone: text(row.phoneUnformatted) || text(row.phone),
    website: text(row.website),
    rating: score(row.totalScore),
    reviews: count(row.reviewsCount),
    address: text(row.address),
    city: text(row.city),
    state: text(row.state),
    postal_code: text(row.postalCode),
    country: text(row.countryCode),
    linkedin: list(row.linkedIns)[0] ?? '',
    facebook: list(row.facebooks)[0] ?? '',
    instagram: list(row.instagrams)[0] ?? '',
    unclaimed_profile: row.claimThisBusiness === true ? 'yes' : 'no',
    search: text(row.searchString),
    maps_url: mapsLink(row.url),
  } });
}
return out;
`;

const hubspotContacts = String.raw`
const leads = $('Score and Deduplicate Leads').all().map(({ json }) => json);
if (!leads.length) return [];
// HubSpot's batch upsert takes up to 100 contacts and matches existing contacts by email.
return [{ json: { inputs: leads.slice(0, 100).map((lead) => ({
  idProperty: 'email',
  id: lead.email,
  properties: {
    email: lead.email,
    company: lead.business_name,
    phone: lead.phone,
    website: lead.website,
    address: lead.address,
    city: lead.city,
    state: lead.state,
    zip: lead.postal_code,
    country: lead.country,
  },
})) } }];
`.trim();

const trackReviews = helpers + '\n' + String.raw`
const MAX_STARS = 2;
const REPLY_HOURS = 48;
const WINDOW_DAYS = 14;
const LIMIT = 20;
const now = Date.now();
const hour = 60 * 60 * 1000;
const state = $getWorkflowStaticData('global');
const tracked = state.tracked ?? {};
const when = (value) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(text(value)) ? Date.parse(value) : NaN;
const html = (value) => text(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const updates = {};
const fresh = [];
const waiting = [];
const answered = [];

for (const row of rows) {
  if (!row || !Number.isInteger(row.stars) || row.stars < 1 || row.stars > MAX_STARS) continue;
  const reviewId = text(row.reviewId);
  const place = placeKey(row.placeId) || mapsLink(row.url);
  const link = mapsLink(row.reviewUrl) || mapsLink(row.url);
  const published = when(row.publishedAtDate);
  if (!reviewId || !place || !link || !Number.isFinite(published)) continue;
  if (published < now - WINDOW_DAYS * 24 * hour || published > now + hour) continue;
  const key = JSON.stringify([place, reviewId]);
  if (Object.hasOwn(updates, key)) continue;

  // Google may show a reply without its exact time; then the reply counts from the run that first saw it.
  const replyAt = when(row.responseFromOwnerDate);
  const replied = text(row.responseFromOwnerText) !== '' || Number.isFinite(replyAt);
  const previous = tracked[key];
  const late = !replied && now - published >= REPLY_HOURS * hour;
  const item = {
    stars: row.stars,
    place: slack(row.title || row.placeName, 80) || 'Google Maps listing',
    placeHtml: html(row.title || row.placeName) || 'Google Maps listing',
    link,
    date: new Date(published).toISOString().slice(0, 10),
    excerpt: slack(row.text || row.textTranslated, 180),
    excerptHtml: html(text(row.text || row.textTranslated).slice(0, 180)),
    hours: Number.isFinite(replyAt) ? Math.max(0, Math.round((replyAt - published) / hour * 10) / 10) : null,
  };
  const record = { published, repliedAt: replied ? (Number.isFinite(replyAt) ? replyAt : now) : null, late: late || previous?.late === true };
  if (!previous) fresh.push({ ...item, replied });
  else if (previous.repliedAt == null && replied) answered.push(item);
  else if (late && previous.repliedAt == null && previous.late !== true) waiting.push(item);
  else continue;
  updates[key] = record;
}

if (!Object.keys(updates).length) return [];
const anchor = (item) => '<' + item.link.replace(/&/g, '&amp;') + '|Review>';
const more = (items) => items.length > LIMIT ? ['• ' + (items.length - LIMIT) + ' more in this run'] : [];
const lines = [];
const parts = [];
if (fresh.length) {
  lines.push('*New ' + MAX_STARS + '-star or lower reviews*');
  parts.push('<h3>New ' + MAX_STARS + '-star or lower reviews</h3><ul>');
  for (const item of fresh.slice(0, LIMIT)) {
    const status = item.replied ? 'owner replied' : 'no owner reply yet';
    lines.push('• ' + item.stars + '/5 · ' + item.place + ' · ' + anchor(item) + ' · ' + item.date + ' · ' + status
      + (item.excerpt ? '\n  ' + item.excerpt : ''));
    parts.push('<li>' + item.stars + '/5 · ' + item.placeHtml + ' · <a href="' + html(item.link) + '">Review</a> · '
      + item.date + ' · ' + status + (item.excerptHtml ? '<br>' + item.excerptHtml : '') + '</li>');
  }
  lines.push(...more(fresh));
  parts.push('</ul>');
}
if (waiting.length) {
  lines.push('*No owner reply after ' + REPLY_HOURS + ' hours*');
  parts.push('<h3>No owner reply after ' + REPLY_HOURS + ' hours</h3><ul>');
  for (const item of waiting.slice(0, LIMIT)) {
    lines.push('• ' + item.stars + '/5 · ' + item.place + ' · ' + anchor(item) + ' · posted ' + item.date);
    parts.push('<li>' + item.stars + '/5 · ' + item.placeHtml + ' · <a href="' + html(item.link) + '">Review</a> · posted ' + item.date + '</li>');
  }
  lines.push(...more(waiting));
  parts.push('</ul>');
}
if (answered.length) {
  lines.push('*Owner replied*');
  parts.push('<h3>Owner replied</h3><ul>');
  for (const item of answered.slice(0, LIMIT)) {
    const speed = item.hours === null ? 'reply time not shown' : 'replied ' + item.hours + ' hours after the review';
    lines.push('• ' + item.stars + '/5 · ' + item.place + ' · ' + anchor(item) + ' · ' + speed);
    parts.push('<li>' + item.stars + '/5 · ' + item.placeHtml + ' · <a href="' + html(item.link) + '">Review</a> · ' + speed + '</li>');
  }
  lines.push(...more(answered));
  parts.push('</ul>');
}
return [{ json: {
  updates,
  subject: 'Google reviews: ' + fresh.length + ' new, ' + waiting.length + ' awaiting a reply, ' + answered.length + ' replied',
  text: lines.join('\n'),
  html: parts.join(''),
} }];
`;

const rememberReviews = String.raw`
const slack = $('Send Review Alerts to Slack').first().json;
if (slack.ok !== true) throw new Error('Slack did not confirm delivery.');
const state = $getWorkflowStaticData('global');
const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
const tracked = Object.fromEntries(Object.entries(state.tracked ?? {}).filter(([, item]) => item.published >= cutoff));
const { updates } = $('Track Reviews and Owner Replies').first().json;
Object.assign(tracked, updates);
state.tracked = tracked;
return [{ json: { tracked: Object.keys(updates).length } }];
`.trim();

const snapshot = helpers + '\n' + String.raw`
const DAYS = { Su: 'Sunday', Mo: 'Monday', Tu: 'Tuesday', We: 'Wednesday', Th: 'Thursday', Fr: 'Friday', Sa: 'Saturday' };
const state = $getWorkflowStaticData('global');
const last = state.places ?? {};
const today = new Date().toISOString().slice(0, 10);
const seen = new Set();
const out = [];

// The busiest hour of the week in Google's popular times, in the place's local time.
function busiest(histogram) {
  let best = null;
  if (!histogram || typeof histogram !== 'object') return best;
  for (const [day, hours] of Object.entries(histogram)) {
    if (!Object.hasOwn(DAYS, day) || !Array.isArray(hours)) continue;
    for (const slot of hours) {
      if (!slot || !Number.isInteger(slot.hour) || typeof slot.occupancyPercent !== 'number') continue;
      if (slot.occupancyPercent > 0 && (!best || slot.occupancyPercent > best.percent)) {
        best = { day: DAYS[day], hour: String(slot.hour).padStart(2, '0') + ':00', percent: slot.occupancyPercent };
      }
    }
  }
  return best;
}

for (const row of rows) {
  if (!row || typeof row !== 'object') continue;
  const id = placeKey(row.placeId);
  const market = text(row.searchString);
  const key = today + '|' + market + '|' + id;
  if (!id || seen.has(key)) continue;
  seen.add(key);
  const previous = last[id];
  const reviews = count(row.reviewsCount);
  const rating = score(row.totalScore);
  const peak = busiest(row.popularTimesHistogram);
  out.push({ json: {
    snapshot_key: key,
    snapshot_date: today,
    market,
    rank: count(row.rank),
    place_id: id,
    business_name: text(row.title),
    category: text(row.categoryName),
    rating,
    rating_change: previous && typeof previous.rating === 'number' && rating !== ''
      ? Math.round((rating - previous.rating) * 100) / 100 : '',
    reviews,
    new_reviews: previous && Number.isSafeInteger(previous.reviews) && reviews !== '' ? reviews - previous.reviews : '',
    price_level: text(row.priceLevel) || text(row.price),
    busiest_day: peak?.day ?? '',
    busiest_hour: peak?.hour ?? '',
    busiest_percent: peak?.percent ?? '',
    live_busyness: count(row.popularTimesLivePercent),
    live_text: text(row.popularTimesLiveText),
    status: row.permanentlyClosed === true ? 'Permanently closed'
      : row.temporarilyClosed === true ? 'Temporarily closed' : text(row.openingHoursStatus),
    maps_url: mapsLink(row.url),
  } });
}
return out;
`;

const marketDigest = String.raw`
const rows = $('Build Competitor Snapshot').all().map(({ json }) => json);
if (!rows.length) return [];
const escape = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const markets = new Map();
for (const entry of rows) {
  if (!markets.has(entry.market)) markets.set(entry.market, []);
  markets.get(entry.market).push(entry);
}
const lines = ['*Competitor snapshot ' + rows[0].snapshot_date + '*: ' + rows.length + ' places in ' + markets.size + ' markets'];
for (const [market, places] of markets) {
  const rated = places.filter((entry) => typeof entry.rating === 'number');
  const average = rated.length ? (rated.reduce((sum, entry) => sum + entry.rating, 0) / rated.length).toFixed(2) : 'n/a';
  lines.push('*' + escape(market || 'Direct lookups') + '* · ' + places.length + ' places · average rating ' + average);
  const movers = places.filter((entry) => typeof entry.new_reviews === 'number' && entry.new_reviews > 0)
    .sort((a, b) => b.new_reviews - a.new_reviews).slice(0, 3);
  for (const entry of movers) {
    lines.push('• ' + escape(entry.business_name) + ': +' + entry.new_reviews + ' reviews'
      + (typeof entry.rating_change === 'number' && entry.rating_change !== 0 ? ', rating ' + (entry.rating_change > 0 ? '+' : '') + entry.rating_change : ''));
  }
  for (const entry of places.filter((place) => /^(?:Permanently|Temporarily) closed$/.test(place.status))) {
    lines.push('• ' + escape(entry.business_name) + ': ' + entry.status.toLowerCase());
  }
  const busy = places.filter((entry) => typeof entry.busiest_percent === 'number').sort((a, b) => b.busiest_percent - a.busiest_percent)[0];
  if (busy) lines.push('• Busiest: ' + escape(busy.business_name) + ', ' + busy.busiest_day + ' ' + busy.busiest_hour);
}
return [{ json: { text: lines.join('\n') } }];
`.trim();

const rememberSnapshot = String.raw`
const slack = $('Send Snapshot to Slack').first().json;
if (slack.ok !== true) throw new Error('Slack did not confirm delivery.');
const state = $getWorkflowStaticData('global');
const cutoff = Date.now() - 120 * 24 * 60 * 60 * 1000;
const places = Object.fromEntries(Object.entries(state.places ?? {}).filter(([, place]) => place.at >= cutoff));
const now = Date.now();
for (const { json } of $('Build Competitor Snapshot').all()) {
  places[json.place_id] = { reviews: json.reviews === '' ? null : json.reviews, rating: json.rating === '' ? null : json.rating, at: now };
}
state.places = places;
return [{ json: { remembered: Object.keys(places).length } }];
`.trim();

const noWebsiteLeads = helpers + '\n' + String.raw`
const state = $getWorkflowStaticData('global');
const delivered = state.delivered ?? {};
const today = new Date().toISOString().slice(0, 10);
const batch = new Set();
const out = [];

for (const row of rows) {
  if (!row || typeof row !== 'object') continue;
  const id = placeKey(row.placeId);
  if (!id || batch.has(id) || Object.hasOwn(delivered, id)) continue;
  if (text(row.website) || row.permanentlyClosed === true || row.temporarilyClosed === true) continue;
  const phone = text(row.phoneUnformatted) || text(row.phone);
  if (!phone) continue;

  const reviews = count(row.reviewsCount);
  const rating = score(row.totalScore);
  const photos = count(row.imagesCount);
  const pitch = ['no website'];
  let points = 1;
  if (reviews !== '' && reviews >= 10) points += 2;
  if (rating !== '' && rating >= 4) points += 1;
  if (row.claimThisBusiness === true) { points += 1; pitch.push('unclaimed Google profile'); }
  if (photos !== '' && photos < 10) { points += 1; pitch.push('few photos'); }
  if (rating !== '' && rating < 4) pitch.push('rating under 4');

  batch.add(id);
  out.push({ json: {
    place_id: id,
    business_name: text(row.title),
    category: text(row.categoryName),
    phone,
    rating,
    reviews,
    photos,
    unclaimed_profile: row.claimThisBusiness === true ? 'yes' : 'no',
    pitch: pitch.join(', '),
    lead_score: points,
    address: text(row.address),
    city: text(row.city),
    state: text(row.state),
    search: text(row.searchString),
    maps_url: mapsLink(row.url),
    found_on: today,
  } });
}
return out.sort((a, b) => b.json.lead_score - a.json.lead_score);
`;

const rememberNoWebsite = String.raw`
const state = $getWorkflowStaticData('global');
const now = Date.now();
const cutoff = now - 60 * 24 * 60 * 60 * 1000;
const delivered = Object.fromEntries(Object.entries(state.delivered ?? {}).filter(([, time]) => time >= cutoff));
const leads = $('Find No-Website Leads').all();
for (const { json } of leads) delivered[json.place_id] = now;
state.delivered = delivered;
return [{ json: { delivered: leads.length } }];
`.trim();

function pipeline({ digit, name, slug, input, cron, limit, charge }) {
  const nodes = [];
  const connections = {};
  const add = (type, version, nodeName, position, parameters, extra = {}) => {
    const id = '82f4a1d5-dc79-45c5-9a09-' + digit + String(nodes.length + 1).padStart(11, '0');
    nodes.push({ id, name: nodeName, type: 'n8n-nodes-base.' + type, typeVersion: version, position, parameters, ...extra });
  };
  const connect = (from, ...to) => {
    connections[from] = { main: to.map((target) => [{ node: target, type: 'main', index: 0 }]) };
  };
  const http = (nodeName, position, parameters, extra) => add('httpRequest', 4.2, nodeName, position, parameters, extra);
  const code = (nodeName, position, jsCode) => add('code', 2, nodeName, position, { jsCode: jsCode.trim() });
  if (cron) add('scheduleTrigger', 1.2, 'Schedule', [0, 0], clock(cron));
  add('manualTrigger', 1, 'Run Manually', [0, 200], {});
  http('Start Actor', [220, 100], {
    ...auth, method: 'POST',
    url: api + '/acts/deepmine~' + slug + '/runs?timeout=240&maxTotalChargeUsd=' + charge,
    sendBody: true, specifyBody: 'json', jsonBody: JSON.stringify(input, null, 2), options: { timeout: 30000 },
  });
  add('wait', 1.1, 'Wait 15 Seconds', [440, 100], { resume: 'timeInterval', amount: 15, unit: 'seconds' });
  http('Get Run Status', [660, 100], { ...auth, url: '=' + api + '/actor-runs/{{ $json.data.id }}', options: { timeout: 30000 } });
  add('if', 2.2, 'Run Still Active?', [880, 100], {
    conditions: {
      options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
      conditions: [{
        id: '82f4a1d5-dc79-45c5-9a09-' + digit + '00000000099',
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
    ...auth, url: '=' + api + '/datasets/{{ $json.datasetId }}/items?clean=true&limit=' + limit,
    options: { timeout: 30000, response: { response: { fullResponse: true, responseFormat: 'json' } } },
  });
  if (cron) connect('Schedule', 'Start Actor');
  connect('Run Manually', 'Start Actor');
  connect('Start Actor', 'Wait 15 Seconds');
  connect('Wait 15 Seconds', 'Get Run Status');
  connect('Get Run Status', 'Run Still Active?');
  connect('Run Still Active?', 'Wait 15 Seconds', 'Check Actor Success');
  connect('Check Actor Success', 'Read Dataset');
  const sheet = (nodeName, position, tab, key) => add('googleSheets', 4.7, nodeName, position, {
    operation: 'appendOrUpdate',
    documentId: { __rl: true, value: 'REPLACE_WITH_SPREADSHEET_ID', mode: 'id' },
    sheetName: { __rl: true, value: tab, mode: 'name' },
    columns: { mappingMode: 'autoMapInputData', matchingColumns: [key] },
    options: { cellFormat: 'RAW', handlingExtraData: 'error' },
  });
  const post = (nodeName, position, channel) => add('slack', 2.3, nodeName, position, {
    authentication: 'oAuth2', resource: 'message', operation: 'post', select: 'channel',
    channelId: { __rl: true, value: channel, mode: 'id' },
    text: '={{ $json.text }}',
    otherOptions: { includeLinkToWorkflow: false, unfurl_links: false, unfurl_media: false },
  });
  return { name, nodes, connections, code, http, add, connect, sheet, post };
}

function finish(flow) {
  return {
    name: flow.name, nodes: flow.nodes, connections: flow.connections,
    settings: { executionOrder: 'v1', timezone: 'UTC', executionTimeout: 540 }, active: false,
  };
}

function leadPipeline() {
  const flow = pipeline({
    digit: 3, name: 'Google Maps B2B Lead Pipeline to Sheets and HubSpot', slug: 'google-maps-email-extractor',
    input: leadInput, cron: '0 9 * * 1', limit: 100, charge: '0.10',
  });
  flow.code('Score and Deduplicate Leads', [1540, 200], scoreLeads);
  flow.sheet('Upsert Leads in Google Sheets', [1760, 200], 'B2B Leads', 'place_id');
  flow.code('Prepare HubSpot Contacts', [1980, 200], hubspotContacts);
  flow.http('Upsert Contacts in HubSpot', [2200, 200], {
    ...auth, method: 'POST', url: 'https://api.hubapi.com/crm/v3/objects/contacts/batch/upsert',
    sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json) }}', options: { timeout: 30000 },
  }, { disabled: true });
  flow.connect('Read Dataset', 'Score and Deduplicate Leads');
  flow.connect('Score and Deduplicate Leads', 'Upsert Leads in Google Sheets');
  flow.connect('Upsert Leads in Google Sheets', 'Prepare HubSpot Contacts');
  flow.connect('Prepare HubSpot Contacts', 'Upsert Contacts in HubSpot');
  return finish(flow);
}

function reviewMonitor() {
  const flow = pipeline({
    digit: 4, name: 'Google Maps Review and Owner Reply Monitor', slug: 'google-maps-reviews-scraper',
    input: monitorInput, cron: '0 */3 * * *', limit: 500, charge: '0.10',
  });
  flow.code('Track Reviews and Owner Replies', [1540, 200], trackReviews);
  flow.post('Send Review Alerts to Slack', [1760, 200], 'REPLACE_WITH_SLACK_CHANNEL_ID');
  flow.add('emailSend', 2.1, 'Email a Copy', [1980, 200], {
    fromEmail: 'alerts@example.com', toEmail: 'team@example.com',
    subject: "={{ $('Track Reviews and Owner Replies').first().json.subject }}",
    emailFormat: 'html', html: "={{ $('Track Reviews and Owner Replies').first().json.html }}", options: {},
  }, { disabled: true });
  flow.code('Remember Tracked Reviews', [2200, 200], rememberReviews);
  flow.connect('Read Dataset', 'Track Reviews and Owner Replies');
  flow.connect('Track Reviews and Owner Replies', 'Send Review Alerts to Slack');
  flow.connect('Send Review Alerts to Slack', 'Email a Copy');
  flow.connect('Email a Copy', 'Remember Tracked Reviews');
  return finish(flow);
}

function competitorTracker() {
  const flow = pipeline({
    digit: 5, name: 'Google Maps Competitor and Popular Times Tracker', slug: 'google-maps-scraper',
    input: competitorInput, cron: '0 7 * * 1', limit: 100, charge: '0.10',
  });
  flow.code('Build Competitor Snapshot', [1540, 200], snapshot);
  flow.sheet('Upsert Snapshot in Google Sheets', [1760, 200], 'Competitors', 'snapshot_key');
  flow.code('Build Market Digest', [1980, 200], marketDigest);
  flow.post('Send Snapshot to Slack', [2200, 200], 'REPLACE_WITH_SLACK_CHANNEL_ID');
  flow.code('Remember Snapshot', [2420, 200], rememberSnapshot);
  flow.connect('Read Dataset', 'Build Competitor Snapshot');
  flow.connect('Build Competitor Snapshot', 'Upsert Snapshot in Google Sheets');
  flow.connect('Upsert Snapshot in Google Sheets', 'Build Market Digest');
  flow.connect('Build Market Digest', 'Send Snapshot to Slack');
  flow.connect('Send Snapshot to Slack', 'Remember Snapshot');
  return finish(flow);
}

function noWebsiteFinder() {
  const flow = pipeline({
    digit: 6, name: 'Google Maps No-Website Lead Finder', slug: 'google-maps-scraper',
    input: noWebsiteInput, cron: '0 8 * * 1', limit: 100, charge: '0.10',
  });
  flow.code('Find No-Website Leads', [1540, 200], noWebsiteLeads);
  flow.sheet('Upsert Leads in Google Sheets', [1760, 200], 'No Website', 'place_id');
  flow.code('Remember Delivered Leads', [1980, 200], rememberNoWebsite);
  flow.connect('Read Dataset', 'Find No-Website Leads');
  flow.connect('Find No-Website Leads', 'Upsert Leads in Google Sheets');
  flow.connect('Upsert Leads in Google Sheets', 'Remember Delivered Leads');
  return finish(flow);
}

export const b2bWorkflows = () => [
  ['google-maps-b2b-lead-pipeline.json', leadPipeline()],
  ['google-maps-review-reply-monitor.json', reviewMonitor()],
  ['google-maps-competitor-popular-times.json', competitorTracker()],
  ['google-maps-no-website-leads.json', noWebsiteFinder()],
];
