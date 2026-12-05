#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const readJson = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const profiles = readJson('./profiles.json');
const contracts = readJson('./actor-input-contracts.json');
const apiOnly = readJson('./api-only-input-keys.json');
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function isInactive(value, expected) {
  if (isObject(expected)) {
    return isObject(value) && Object.entries(value).every(
      ([key, entry]) => Object.hasOwn(expected, key) && isInactive(entry, expected[key]),
    );
  }
  if (Array.isArray(expected)) return Array.isArray(value) && value.length === 0;
  return value === expected;
}

function validate(key, value, spec) {
  const valid = {
    string: () => typeof value === 'string',
    boolean: () => typeof value === 'boolean',
    integer: () => Number.isSafeInteger(value)
      && value >= (spec.minimum ?? Number.MIN_SAFE_INTEGER)
      && value <= (spec.maximum ?? Number.MAX_SAFE_INTEGER),
    array: () => Array.isArray(value),
    object: () => isObject(value),
  };
  if (!valid[spec.type]() || (spec.enum && !spec.enum.includes(value))) {
    throw new Error(`Invalid value for ${key}; check the destination input schema.`);
  }
  if (spec.type === 'array') {
    const validEntries = key === 'startUrls'
      ? value.every((item) => isObject(item) && Object.keys(item).length === 1
        && typeof item.url === 'string' && /^https:\/\/[^\s]+$/u.test(item.url))
      : value.every((item) => typeof item === 'string' && item.trim());
    if (!validEntries) {
      throw new Error(`Invalid entries in ${key}; use HTTPS URL objects or nonblank strings as documented.`);
    }
  }
}

/** Return a new Actor input object or throw if review is needed. */
export function convert(source, data) {
  if (!Object.hasOwn(profiles, source) || !isObject(data)) {
    throw new Error('Select places, reviews, scraperlink, or kaix and supply a JSON object.');
  }
  if (Object.hasOwn(RIVALS, source)) return RIVALS[source](data, []);
  const profile = profiles[source];
  const contract = contracts[profile.target];
  const output = { ...profile.defaults };

  for (const [key, value] of Object.entries(data)) {
    if (profile.copy.includes(key)) {
      validate(key, value, contract[key]);
      if (source === 'reviews' && key === 'maxReviews' && value === 0) {
        throw new Error('Compass Reviews maxReviews must be at least 1.');
      }
      output[key] = value;
    } else if (!Object.hasOwn(profile.inactive, key) || !isInactive(value, profile.inactive[key])) {
      throw new Error(`No automatic mapping for ${key}; review the migration guide.`);
    }
  }

  let hasSearch = false;
  if (source === 'places') {
    const terms = output.searchStringsArray ?? [];
    const idPrefix = 'place_id:';
    const ids = terms.filter((term) => term.startsWith(idPrefix)).map((term) => term.slice(idPrefix.length).trim());
    if (ids.length) {
      validate('placeIds', ids, contract.placeIds);
      output.placeIds = [...new Set([...(output.placeIds ?? []), ...ids])];
      const remaining = terms.filter((term) => !term.startsWith(idPrefix));
      if (remaining.length) output.searchStringsArray = remaining;
      else delete output.searchStringsArray;
    }
    if (output.searchStringsArray?.length && (output.startUrls?.length || output.placeIds?.length)) {
      throw new Error('Split keyword searches and direct URLs or IDs into separate inputs.');
    }
    hasSearch = output.searchStringsArray?.length;
  }
  if (!(hasSearch || output.startUrls?.length || output.placeIds?.length)) {
    throw new Error('Supply at least one search term (Places), URL, or place ID.');
  }
  return output;
}

const STARS = new Map([[2, 'two'], [2.5, 'twoAndHalf'], [3, 'three'], [3.5, 'threeAndHalf'], [4, 'four'], [4.5, 'fourAndHalf']]);
const REVIEW_SORTS = { most_relevant: 'mostRelevant', newest: 'newest', highest_rating: 'highestRanking', lowest_rating: 'lowestRanking' };
const WEBSITE = { all: 'allPlaces', withWebsite: 'withWebsite', withoutWebsite: 'withoutWebsite' };
const TITLE_MATCH = { all: 'all', contains: 'only_includes', exact: 'only_exact' };
const MAX_IMAGES = 100;

const blank = (value) => value === null || value === undefined || value === ''
  || (Array.isArray(value) && value.length === 0) || (isObject(value) && Object.keys(value).length === 0);
const get = (data, key, fallback) => (data[key] === null || data[key] === undefined ? fallback : data[key]);
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
function need(condition, message) {
  if (!condition) throw new Error(message);
}
function one(key, value) {
  need(typeof value === 'string', `${key} must be text.`);
  return value.trim();
}
function textList(key, value) {
  const items = typeof value === 'string' ? [value] : value;
  need(Array.isArray(items) && items.every((item) => typeof item === 'string'), `Invalid value for ${key}.`);
  return [...new Set(items.map((item) => item.trim()).filter(Boolean))];
}
function whole(key, value, minimum) {
  need(isNumber(value) && Number.isInteger(value) && value >= minimum, `${key} must be a whole number of at least ${minimum}.`);
  return value;
}
function number(key, value) {
  need(isNumber(value), `${key} must be a number.`);
  return value;
}
function toggle(key, value) {
  need(typeof value === 'boolean', `${key} must be true or false.`);
  return value;
}
function country(key, value) {
  need(typeof value === 'string' && /^[A-Za-z]{2}$/u.test(value.trim()), `${key} must be a two-letter country code such as us.`);
  return value.trim().toLowerCase();
}
function startUrls(value) {
  const urls = (Array.isArray(value) ? value : [value]).map((item) => {
    const url = isObject(item) ? item.url : item;
    need(typeof url === 'string' && /^https:\/\/[^\s]+$/u.test(url.trim()), 'Invalid entries in startUrls; use HTTPS Google Maps links.');
    return url.trim();
  });
  return [...new Set(urls)].map((url) => ({ url }));
}
function point(lat, lng, radiusKm) {
  need(isNumber(lat) && isNumber(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180,
    'latitude and longitude must both be set to coordinates.');
  const area = { type: 'Point', coordinates: [lng, lat] };
  if (radiusKm !== null) {
    need(radiusKm > 0, 'The search radius must be above 0.');
    area.radiusKm = Math.round(radiusKm * 1000) / 1000;
  }
  return area;
}
function images(enabled, count, notes, zeroIsAll = false) {
  if (!enabled) return 0;
  if (count === 0 && zeroIsAll) {
    notes.push(`maxPhotos 0 means every photo; maxImages is ${MAX_IMAGES} at most, so it becomes ${MAX_IMAGES}.`);
    return MAX_IMAGES;
  }
  if (count > MAX_IMAGES) notes.push(`maxImages is ${MAX_IMAGES} at most; ${count} becomes ${MAX_IMAGES}.`);
  return Math.min(count, MAX_IMAGES);
}
function refuseActive(data, defaults) {
  for (const [key, fallback] of Object.entries(defaults)) {
    if (Object.hasOwn(data, key) && !blank(data[key]) && data[key] !== fallback) {
      throw new Error(`No automatic mapping for ${key}; review the migration guide.`);
    }
  }
}
function finish(output, data, handled) {
  const unknown = Object.keys(data).filter((key) => !handled.includes(key));
  if (unknown.length) throw new Error(`No automatic mapping for ${unknown[0]}; review the migration guide.`);
  const direct = output.startUrls?.length || output.placeIds?.length;
  if (output.searchStringsArray?.length && direct) {
    throw new Error('Split keyword searches and direct URLs or IDs into separate inputs.');
  }
  need(output.searchStringsArray?.length || direct, 'Supply at least one search term, URL, or place ID.');
  if (!output.searchStringsArray?.length) {
    for (const key of ['locationQuery', 'locations', 'maxCrawledPlacesPerSearch', 'customGeolocation']) delete output[key];
  }
  for (const [key, value] of Object.entries(output)) {
    validate(key, value, contracts['google-maps-scraper'][key] ?? apiOnly['google-maps-scraper'][key]);
  }
  return output;
}

function fromScraperlink(data, notes) {
  const out = {};
  const terms = textList('query', get(data, 'query', []));
  if (terms.length) out.searchStringsArray = terms;
  // ScraperLink reads location only when locations is empty.
  const listed = textList('locations', get(data, 'locations', []));
  const places = listed.length ? listed : textList('location', get(data, 'location', ''));
  if (places.length === 1) out.locationQuery = places[0];
  else if (places.length) {
    out.locations = places;
    notes.push('Each search term runs in each location; locations is read from API input.');
  }
  out.maxCrawledPlacesPerSearch = whole('num', get(data, 'num', 200), 1);
  if (!blank(data.gl)) out.countryCode = country('gl', data.gl);
  // ScraperLink ignores hl when languages is set.
  const languages = textList('languages', get(data, 'languages', []));
  need(languages.length <= 1, 'Run one input per language; the destination reads one.');
  if (languages.length) [out.language] = languages;
  else if (!blank(data.hl) && one('hl', data.hl)) out.language = one('hl', data.hl);
  if (!blank(data.placeIds)) out.placeIds = textList('placeIds', data.placeIds);
  if (!blank(data.startUrls)) out.startUrls = startUrls(data.startUrls);
  if (data.skipClosedPlaces !== null && data.skipClosedPlaces !== undefined) {
    out.skipClosedPlaces = toggle('skipClosedPlaces', data.skipClosedPlaces);
  }
  out.scrapeContacts = false;
  out.maxImages = images(toggle('includeImages', get(data, 'includeImages', false)), whole('maxImages', get(data, 'maxImages', 20), 0), notes);
  if (toggle('reviews', get(data, 'reviews', false))) {
    out.maxReviews = whole('maxReviews', get(data, 'maxReviews', 10), 0);
    const sort = get(data, 'reviewsSort', 'most_relevant');
    need(Object.hasOwn(REVIEW_SORTS, sort), 'Invalid value for reviewsSort.');
    out.reviewsSort = REVIEW_SORTS[sort];
  } else {
    out.maxReviews = 0;
  }
  if (['latitude', 'longitude', 'radiusKm'].some((key) => data[key] !== null && data[key] !== undefined)) {
    need(blank(data.customGeolocation), 'Use either latitude and longitude or customGeolocation.');
    const radius = get(data, 'radiusKm', null);
    out.customGeolocation = point(data.latitude, data.longitude, radius === null ? null : number('radiusKm', radius));
  }
  refuseActive(data, {
    customGeolocation: null, boundingBox: null, polygon: null, resumeState: null, includeImageAuthors: false,
    geoStrictMatch: true, keepUnverifiedLocations: true, skipPlacesNotMatchingSearch: false,
  });
  for (const key of ['placeDetails', 'popularTimes']) if (data[key] === true) notes.push(`${key} is included in every place row.`);
  if (!blank(data.fields)) notes.push('fields is not needed: every row has all output fields.');
  return finish(out, data, ['query', 'location', 'locations', 'num', 'gl', 'hl', 'languages', 'placeIds', 'startUrls',
    'skipClosedPlaces', 'includeImages', 'maxImages', 'reviews', 'maxReviews', 'reviewsSort', 'latitude', 'longitude',
    'radiusKm', 'customGeolocation', 'boundingBox', 'polygon', 'resumeState', 'includeImageAuthors', 'geoStrictMatch',
    'keepUnverifiedLocations', 'skipPlacesNotMatchingSearch', 'placeDetails', 'popularTimes', 'fields', 'gridSpacingKm',
    'searchWorkers']);
}

function fromKaix(data, notes) {
  const out = {};
  const terms = [...new Set([...textList('query', get(data, 'query', '')), ...textList('searchTerms', get(data, 'searchTerms', []))])];
  if (terms.length) out.searchStringsArray = terms;
  if (!blank(data.location) && one('location', data.location)) out.locationQuery = one('location', data.location);
  const limit = whole('maxResults', get(data, 'maxResults', 20), 0);
  if (limit) out.maxCrawledPlacesPerSearch = limit;
  else notes.push('maxResults 0 means no limit; maxCrawledPlacesPerSearch is left out.');
  if (data.minRating !== null && data.minRating !== undefined) {
    let rating = data.minRating;
    if (typeof rating === 'string') {
      need(/^\d(?:\.\d+)?$/u.test(rating.trim()), 'minRating must be a number.');
      rating = Number(rating);
    }
    need(STARS.has(number('minRating', rating)), 'minRating maps only from 2, 2.5, 3, 3.5, 4 or 4.5.');
    out.placeMinimumStars = STARS.get(rating);
  }
  if (data.skipClosedPlaces !== null && data.skipClosedPlaces !== undefined) {
    out.skipClosedPlaces = toggle('skipClosedPlaces', data.skipClosedPlaces);
  }
  if (data.websiteFilter !== null && data.websiteFilter !== undefined) {
    need(Object.hasOwn(WEBSITE, data.websiteFilter), 'Invalid value for websiteFilter.');
    out.website = WEBSITE[data.websiteFilter];
  }
  if (data.titleMatch !== null && data.titleMatch !== undefined) {
    need(Object.hasOwn(TITLE_MATCH, data.titleMatch), 'Invalid value for titleMatch.');
    out.searchMatching = TITLE_MATCH[data.titleMatch];
  }
  if (!blank(data.categoryFilters)) out.categoryFilterWords = textList('categoryFilters', data.categoryFilters);
  if (!blank(data.country)) out.countryCode = country('country', data.country);
  for (const key of ['state', 'county', 'city', 'postalCode', 'language']) {
    if (!blank(data[key]) && one(key, data[key])) out[key] = one(key, data[key]);
  }
  out.maxImages = images(toggle('includePhotos', get(data, 'includePhotos', false)), whole('maxPhotos', get(data, 'maxPhotos', 200), 0), notes, true);
  out.scrapeContacts = toggle('includeContacts', get(data, 'includeContacts', false));
  if (!blank(data.placeIds)) out.placeIds = textList('placeIds', data.placeIds);
  if (!blank(data.proxyConfiguration)) {
    need(isObject(data.proxyConfiguration), 'proxyConfiguration must be an object.');
    out.proxyConfiguration = data.proxyConfiguration;
  }
  if ((data.latitude !== null && data.latitude !== undefined) || (data.longitude !== null && data.longitude !== undefined)) {
    need(blank(data.customGeolocation), 'Use either latitude and longitude or customGeolocation.');
    const unit = get(data, 'radiusUnit', 'km');
    need(unit === 'km' || unit === 'mi', 'Invalid value for radiusUnit.');
    out.customGeolocation = point(data.latitude, data.longitude, number('radius', get(data, 'radius', 20)) * (unit === 'mi' ? 1.609344 : 1));
  }
  refuseActive(data, {
    customGeolocation: null, companies: null, includePlacesInside: false, includeWebResults: false, openNow: null, priceLevels: null,
  });
  if (data.includeRichFields === true) notes.push('includeRichFields is included in every place row.');
  return finish(out, data, ['query', 'searchTerms', 'location', 'maxResults', 'minRating', 'skipClosedPlaces', 'websiteFilter',
    'titleMatch', 'categoryFilters', 'country', 'state', 'county', 'city', 'postalCode', 'language', 'includePhotos',
    'maxPhotos', 'includeContacts', 'placeIds', 'proxyConfiguration', 'latitude', 'longitude', 'radius', 'radiusUnit',
    'searchType', 'customGeolocation', 'companies', 'maxResultsPerCompany', 'includePlacesInside', 'includeWebResults',
    'openNow', 'priceLevels', 'includeRichFields']);
}

const RIVALS = { scraperlink: fromScraperlink, kaix: fromKaix };

/** Return { output, notes } or throw if review is needed. */
export function convertWithNotes(source, data) {
  const notes = [];
  if (Object.hasOwn(RIVALS, source) && isObject(data)) return { output: RIVALS[source](data, notes), notes };
  return { output: convert(source, data), notes };
}

function main([source, file = '-', ...rest]) {
  const usage = 'Usage: node migrations/convert_input.mjs {places|reviews|scraperlink|kaix} [file.json|-]';
  if (source === '-h' || source === '--help') {
    console.log(usage);
    return;
  }
  if (!Object.hasOwn(profiles, source) || rest.length) {
    console.error(usage);
    process.exitCode = 2;
    return;
  }
  try {
    let data;
    try {
      data = JSON.parse(readFileSync(file === '-' ? 0 : file, 'utf8'));
    } catch (error) {
      if (error instanceof SyntaxError) throw new Error('Input is not valid JSON.');
      throw error;
    }
    const { output, notes } = convertWithNotes(source, data);
    for (const note of notes) console.error(`Note: ${note}`);
    console.log(JSON.stringify(output, null, 2));
  } catch (error) {
    console.error(`Conversion failed: ${error.message}`);
    process.exitCode = 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
