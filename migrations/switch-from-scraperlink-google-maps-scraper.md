# Switch from ScraperLink Google Maps Scraper: Popular Times and Reviews Included

`deepmine/google-maps-scraper` includes popular times, place details, reviews, photos, and website contacts in one per-place price. [`scraperlink/google-maps-scraper`](https://apify.com/scraperlink/google-maps-scraper/input-schema) charges extra for popular times and for each review. The input field names differ, so you change the Actor ID and convert your saved input once. The offline converter in this repository does the conversion.

- [Change the Actor ID and convert the input](#change-the-actor-id-and-convert-the-input)
- [Field map](#field-map)
- [Check before you switch](#check-before-you-switch)
- [Cost per 1,000 places](#cost-per-1000-places)
- [What happens when a run finds nothing](#what-happens-when-a-run-finds-nothing)

## Change the Actor ID and convert the input

**Python** (`apify-client`)

```diff
- run = client.actor("scraperlink/google-maps-scraper").call(run_input=run_input)
+ run = client.actor("deepmine/google-maps-scraper").call(run_input=run_input)
```

**Node.js or TypeScript** (`apify-client`)

```diff
- const run = await client.actor('scraperlink/google-maps-scraper').call(input);
+ const run = await client.actor('deepmine/google-maps-scraper').call(input);
```

**cURL, or the URL in an n8n HTTP Request node**

```diff
- https://api.apify.com/v2/acts/scraperlink~google-maps-scraper/run-sync-get-dataset-items
+ https://api.apify.com/v2/acts/deepmine~google-maps-scraper/run-sync-get-dataset-items
```

Then convert the saved input. From the repository root, with Python 3.10+ or Node.js 20+ and no install:

```bash
python3 migrations/convert_input.py scraperlink saved-input.json > deepmine-input.json
node migrations/convert_input.mjs scraperlink saved-input.json > deepmine-input.json
```

The converter makes no network requests. It prints notes to stderr, and it stops with status 2 instead of guessing when an option has no equivalent. **Send the converted input, not the old one.** The DeepMine Actor reads some ScraperLink field names, such as `query` and `location`, but not ScraperLink's defaults: a saved input without `num` stops at 200 places on ScraperLink and returns every place here, each one charged.

A saved ScraperLink input:

```json
{
  "query": ["coffee shop"],
  "location": "Austin, Texas, USA",
  "num": 50,
  "gl": "us",
  "hl": "en",
  "popularTimes": true,
  "reviews": true,
  "maxReviews": 5,
  "reviewsSort": "newest",
  "skipClosedPlaces": true
}
```

The converted DeepMine input:

```json
{
  "searchStringsArray": ["coffee shop"],
  "locationQuery": "Austin, Texas, USA",
  "maxCrawledPlacesPerSearch": 50,
  "countryCode": "us",
  "language": "en",
  "skipClosedPlaces": true,
  "scrapeContacts": false,
  "maxImages": 0,
  "maxReviews": 5,
  "reviewsSort": "newest"
}
```

Set `"scrapeContacts": true` to add website emails, phones, and social profiles at no extra charge. The converter leaves them off because ScraperLink does not collect them, and runs are faster without them.

## Field map

| ScraperLink field | DeepMine field |
| --- | --- |
| `query` | `searchStringsArray` |
| `location` | `locationQuery` |
| `locations` | `locations`, read from API input: each search term runs in each location. One location becomes `locationQuery`. |
| `num` | `maxCrawledPlacesPerSearch`. A missing `num` becomes `200`, ScraperLink's default. |
| `gl` | `countryCode` |
| `hl`, or a single entry in `languages` | `language` |
| `placeIds` | `placeIds` |
| `startUrls` | `startUrls`, as `{ "url": "..." }` objects |
| `skipClosedPlaces` | `skipClosedPlaces` |
| `includeImages`, `maxImages` | `maxImages`, up to 100; `0` when `includeImages` is off |
| `reviews`, `maxReviews`, `reviewsSort` | `maxReviews` and `reviewsSort`: `most_relevant` becomes `mostRelevant`, `highest_rating` becomes `highestRanking`, `lowest_rating` becomes `lowestRanking` |
| `latitude`, `longitude`, `radiusKm` | `customGeolocation`, a GeoJSON Point with `radiusKm` |
| `placeDetails`, `popularTimes` | Dropped: every row includes them. |
| `fields`, `gridSpacingKm`, `searchWorkers` | Dropped: every row has all fields, and the Actor sizes its own search grid. |
| `customGeolocation`, `boundingBox`, `polygon` | Converter stops: write the area as a DeepMine `customGeolocation` GeoJSON Polygon by hand. |
| `includeImageAuthors`, `skipPlacesNotMatchingSearch`, `resumeState` | Converter stops when set: no equivalent. |
| `geoStrictMatch`, `keepUnverifiedLocations` | Converter stops when changed from `true`: no equivalent. |

## Check before you switch

1. **Use the converted input.** See the warning above.
2. **One kind of target per run.** The converter stops when one input has both search terms and direct links or place IDs. Run them as two inputs.
3. **Compare a small run first.** Match places by `placeId` and check the fields your integration reads. Search coverage and ordering can differ between Actors.

## Cost per 1,000 places

Published Apify Store prices on December 24, 2026, in USD per 1,000 places. Free, Starter, Scale, and Business are Apify plans; the Store lists them as Free, Bronze, Silver, and Gold.

| | Free | Starter | Scale | Business |
| --- | ---: | ---: | ---: | ---: |
| ScraperLink place row | $0.50 | $0.45 | $0.40 | $0.25 |
| ScraperLink detail charge for popular times or place details | $0.25 | $0.25 | $0.25 | $0.25 |
| **ScraperLink place with popular times** | **$0.75** | **$0.70** | **$0.65** | **$0.50** |
| **DeepMine Google Maps Scraper, all included** | **$0.07** | **$0.07** | **$0.06** | **$0.05** |
| ScraperLink total as a multiple of DeepMine | 10.7x | 10.0x | 10.8x | 10.0x |

ScraperLink also charges $0.25 per 1,000 reviews, so 10 reviews per place add $2.50 per 1,000 places, and $0.00005 per GB of run memory at each start. DeepMine includes reviews in the place price and has no start fee. For plain place rows without popular times, ScraperLink costs 5.0x to 7.1x the DeepMine price.

Runs on Apify's Free plan can return a limited preview of places; the run's status message says when that happens. See current rates on the [ScraperLink pricing page](https://apify.com/scraperlink/google-maps-scraper/pricing) and [DeepMine pricing page](https://apify.com/deepmine/google-maps-scraper/pricing).

## What happens when a run finds nothing

A run with a location but no search term, link, or place ID stops before it starts work, with nothing charged. When a search matches nothing, the dataset is empty and the status message counts the places your filters left out. You pay only for places in the dataset.

[All migration guides](README.md) · [n8n templates](../README.md#import-an-n8n-workflow)
