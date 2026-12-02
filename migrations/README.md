# Migrate from Compass

The converters turn supported Compass inputs into JSON for the corresponding DeepMine Actor. They run locally, use the standard library, and make no network requests.

| Source | Destination | Converter mode |
| --- | --- | --- |
| [Compass Google Maps Scraper](https://apify.com/compass/crawler-google-places) | [DeepMine Google Maps Scraper](https://apify.com/deepmine/google-maps-scraper/input-schema) | [`places`](from-compass-places.md) |
| [Compass Google Maps Reviews Scraper](https://apify.com/compass/Google-Maps-Reviews-Scraper) | [DeepMine Google Reviews Scraper](https://apify.com/deepmine/google-reviews-scraper/input-schema) | [`reviews`](from-compass-reviews.md) |

From the repository root with Python 3.10+ or Node.js 20+:

```sh
python3 migrations/convert_input.py places migrations/examples/compass-places.json
node migrations/convert_input.mjs reviews migrations/examples/compass-reviews.json
```

Use a file path or `-` for stdin. Successful conversion prints only the Actor input to stdout. Unsupported keys or active options exit with status 2 without emitting an input. Resolve those options deliberately; removing a filter may broaden a crawl. Paste the result into the destination Actor or update your API path to use `deepmine~google-maps-scraper` or `deepmine~google-reviews-scraper`.

Switch a small saved query first. Compare places by `placeId` and reviews by place plus `reviewId`, then check the output fields your integration uses. Compatible input keys don't guarantee identical search coverage, ordering, contacts, or output fields.

The [input contracts](actor-input-contracts.json) capture field types, enum values, and numeric bounds from the destination Actor schemas. See [verification](../README.md#verify-locally) for comparing them with fresh schema files.
