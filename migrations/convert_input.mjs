#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const readJson = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const profiles = readJson('./profiles.json');
const contracts = readJson('./actor-input-contracts.json');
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
    throw new Error('Select places or reviews and supply a JSON object.');
  }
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

function main([source, file = '-', ...rest]) {
  const usage = 'Usage: node migrations/convert_input.mjs {places|reviews} [file.json|-]';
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
    console.log(JSON.stringify(convert(source, data), null, 2));
  } catch (error) {
    console.error(`Conversion failed: ${error.message}`);
    process.exitCode = 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
