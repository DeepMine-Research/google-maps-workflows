# Switch to DeepMine Google Maps Actors

Each guide shows the Actor ID change in Python, Node.js, cURL, and n8n, the input fields that carry over, and published prices.

| Switching from | Switch to | Guide |
| --- | --- | --- |
| `compass/crawler-google-places` | `deepmine/google-maps-scraper` | [One line, contacts included](switch-from-compass-crawler-google-places.md) |
| `compass/Google-Maps-Reviews-Scraper` | `deepmine/google-maps-reviews-scraper` | [One line, owner reply dates](switch-from-compass-google-maps-reviews-scraper.md) |
| `lukaskrivka/google-maps-with-contact-details` | `deepmine/google-maps-scraper` | [One line, contacts included](switch-from-lukaskrivka-google-maps-with-contact-details.md) |
| `scraperlink/google-maps-scraper` | `deepmine/google-maps-scraper` | [Actor ID plus converted input](switch-from-scraperlink-google-maps-scraper.md) |
| `kaix/google-maps-places-scraper` | `deepmine/google-maps-scraper` | [Actor ID plus converted input](switch-from-kaix-google-maps-places-scraper.md) |

## Convert a saved input

The converters turn a saved input into JSON for the DeepMine Actor. They run locally, use only the standard library, and make no network requests.

| Mode | Source | Destination | Guide |
| --- | --- | --- | --- |
| `places` | Compass Google Maps Scraper | [Google Maps Scraper](https://apify.com/deepmine/google-maps-scraper/input-schema) | [Compass places](from-compass-places.md) |
| `reviews` | Compass Google Maps Reviews Scraper | [Google Reviews Scraper](https://apify.com/deepmine/google-reviews-scraper/input-schema) | [Compass reviews](from-compass-reviews.md) |
| `scraperlink` | ScraperLink Google Maps Scraper | [Google Maps Scraper](https://apify.com/deepmine/google-maps-scraper/input-schema) | [ScraperLink](switch-from-scraperlink-google-maps-scraper.md) |
| `kaix` | Kaix Google Maps Places Scraper | [Google Maps Scraper](https://apify.com/deepmine/google-maps-scraper/input-schema) | [Kaix](switch-from-kaix-google-maps-places-scraper.md) |

From the repository root with Python 3.10+ or Node.js 20+:

```sh
python3 migrations/convert_input.py places migrations/examples/compass-places.json
node migrations/convert_input.mjs reviews migrations/examples/compass-reviews.json
python3 migrations/convert_input.py scraperlink migrations/examples/scraperlink-places.json
node migrations/convert_input.mjs kaix migrations/examples/kaix-places.json
```

Use a file path or `-` for stdin. Successful conversion prints only the Actor input to stdout and any notes to stderr. Unsupported keys or active options exit with status 2 without emitting an input. Resolve those options deliberately; removing a filter may broaden a crawl. Paste the result into the destination Actor or update your API path to use `deepmine~google-maps-scraper` or `deepmine~google-reviews-scraper`.

The `places` and `reviews` modes keep Compass defaults where they differ and are stricter than the one-line switch: they stop on Compass options the DeepMine Actor ignores, so you decide on each one. Both one-line guides above and the converters target the same input fields.

Switch a small saved query first. Compare places by `placeId` and reviews by place plus `reviewId`, then check the output fields your integration uses. Compatible input keys don't guarantee identical search coverage, ordering, contacts, or output fields.

The [input contracts](actor-input-contracts.json) capture field types, enum values, and numeric bounds from the destination Actor schemas. [API-only keys](api-only-input-keys.json) lists fields the Google Maps Scraper reads from API input without showing them on its input form. [Source input schemas](rival-input-schemas.json) records the published input fields of each source Actor on December 4, 2026. See [verification](../README.md#verify-locally) for comparing the contracts with fresh schema files.
