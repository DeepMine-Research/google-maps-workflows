# Switch from Kaix Google Maps Places Scraper: Reviews and Contacts in One Row

[`kaix/google-maps-places-scraper`](https://apify.com/kaix/google-maps-places-scraper/input-schema) and `deepmine/google-maps-scraper` charge within $0.01 of each other per 1,000 place rows. Neither charges an add-on fee for popular times or website contacts: Kaix adds them with `includeRichFields` and `includeContacts`, and DeepMine returns them by default. Kaix returns up to 5 featured reviews per place, or 8 with `includeRichFields`, with no sort order or date filter. DeepMine includes reviews in the order you choose and up to 100 photo links in the same price, so the switch pays off when you need sorted or recent reviews, or more than Kaix's featured ones, for the places you find. The input field names differ, so you change the Actor ID and convert your saved input once. The offline converter in this repository does the conversion.

- [Change the Actor ID and convert the input](#change-the-actor-id-and-convert-the-input)
- [Field map](#field-map)
- [Check before you switch](#check-before-you-switch)
- [Cost per 1,000 places](#cost-per-1000-places)
- [What happens when a run finds nothing](#what-happens-when-a-run-finds-nothing)

## Change the Actor ID and convert the input

**Python** (`apify-client`)

```diff
- run = client.actor("kaix/google-maps-places-scraper").call(run_input=run_input)
+ run = client.actor("deepmine/google-maps-scraper").call(run_input=run_input)
```

**Node.js or TypeScript** (`apify-client`)

```diff
- const run = await client.actor('kaix/google-maps-places-scraper').call(input);
+ const run = await client.actor('deepmine/google-maps-scraper').call(input);
```

**cURL, or the URL in an n8n HTTP Request node**

```diff
- https://api.apify.com/v2/acts/kaix~google-maps-places-scraper/run-sync-get-dataset-items
+ https://api.apify.com/v2/acts/deepmine~google-maps-scraper/run-sync-get-dataset-items
```

Then convert the saved input. From the repository root, with Python 3.10+ or Node.js 20+ and no install:

```bash
python3 migrations/convert_input.py kaix saved-input.json > deepmine-input.json
node migrations/convert_input.mjs kaix saved-input.json > deepmine-input.json
```

The converter makes no network requests. It prints notes to stderr, and it stops with status 2 instead of guessing when an option has no equivalent. **Send the converted input, not the old one.** The DeepMine Actor reads some Kaix field names, such as `query` and `location`, but not Kaix's defaults: a saved input without `maxResults` stops at 20 places on Kaix and returns every place here, each one charged.

A saved Kaix input:

```json
{
  "query": "dentist",
  "location": "Boise, Idaho, USA",
  "maxResults": 50,
  "minRating": 4,
  "websiteFilter": "withWebsite",
  "titleMatch": "all",
  "includeContacts": true,
  "includePhotos": false,
  "skipClosedPlaces": true,
  "language": "en"
}
```

The converted DeepMine input:

```json
{
  "searchStringsArray": ["dentist"],
  "locationQuery": "Boise, Idaho, USA",
  "maxCrawledPlacesPerSearch": 50,
  "placeMinimumStars": "four",
  "skipClosedPlaces": true,
  "website": "withWebsite",
  "searchMatching": "all",
  "language": "en",
  "maxImages": 0,
  "scrapeContacts": true
}
```

To get reviews in each place row, add `"maxReviews": 10` and `"reviewsSort": "newest"`. They are included in the place price.

## Field map

| Kaix field | DeepMine field |
| --- | --- |
| `query`, `searchTerms` | `searchStringsArray` |
| `location` | `locationQuery` |
| `maxResults` | `maxCrawledPlacesPerSearch`. A missing `maxResults` becomes `20`, Kaix's default. A `maxResults` of `0` leaves the field out, so every place Google lists is returned. |
| `minRating` | `placeMinimumStars`: `2`, `2.5`, `3`, `3.5`, `4`, or `4.5` become `two` through `fourAndHalf`. The converter stops on other values. |
| `websiteFilter` | `website`: `all` becomes `allPlaces` |
| `titleMatch` | `searchMatching`: `contains` becomes `only_includes`, `exact` becomes `only_exact` |
| `categoryFilters` | `categoryFilterWords` |
| `country` | `countryCode`, as a two-letter code |
| `state`, `county`, `city`, `postalCode`, `language`, `placeIds`, `skipClosedPlaces`, `proxyConfiguration` | Same name |
| `includePhotos`, `maxPhotos` | `maxImages`, up to 100; `0` when `includePhotos` is off. With `includePhotos` on, a `maxPhotos` of `0` (every photo) becomes `100`, the most a place row holds, and the converter prints a note. For every photo of a place, use [Google Maps Photos Scraper](https://apify.com/deepmine/google-maps-photos-scraper). |
| `includeContacts` | `scrapeContacts`. A missing value becomes `false`, Kaix's default. |
| `latitude`, `longitude`, `radius`, `radiusUnit` | `customGeolocation`, a GeoJSON Point with `radiusKm`. Miles are converted to kilometers. |
| `searchType`, `includeRichFields`, `maxResultsPerCompany` | Dropped: coordinates set the area, and every row includes popular times and place details. |
| `customGeolocation` | Converter stops: check the GeoJSON against the [DeepMine input schema](https://apify.com/deepmine/google-maps-scraper/input-schema) by hand. |
| `companies`, `includePlacesInside`, `includeWebResults`, `openNow`, `priceLevels` | Converter stops when set: no equivalent. Search each company name as a term instead of `companies`. |

## Check before you switch

1. **Use the converted input.** See the warning above.
2. **One kind of target per run.** The converter stops when one input has both search terms and place IDs. Run them as two inputs.
3. **Compare a small run first.** Match places by `placeId` and check the fields your integration reads. Search coverage and ordering can differ between Actors.

## Cost per 1,000 places

Published Apify Store prices on December 21, 2026, in USD per 1,000 places. Free, Starter, Scale, and Business are Apify plans; the Store lists them as Free, Bronze, Silver, and Gold.

| | Free | Starter | Scale | Business |
| --- | ---: | ---: | ---: | ---: |
| Kaix place row | $0.08 | $0.08 | $0.06 | $0.06 |
| DeepMine Google Maps Scraper | $0.07 | $0.07 | $0.06 | $0.05 |

**For place rows alone, the listed prices are close.** Both cost $0.06 on Scale, and DeepMine is $0.01 lower on Free, Starter, and Business. Kaix also bills Apify platform usage to you on top of these prices. DeepMine does not. The comparison changes when you also need reviews. Kaix Places returns up to 5 featured reviews per place, or 8 with `includeRichFields`, with no sort order or date filter. For 10 sorted or recent reviews per place, [Kaix Google Maps Reviews Scraper](https://apify.com/kaix/google-maps-reviews-scraper) charges $0.04 per 1,000 reviews on every plan:

| 10 reviews per place | Free | Starter | Scale | Business |
| --- | ---: | ---: | ---: | ---: |
| Kaix place row + 10 reviews from the second Actor | $0.48 | $0.48 | $0.46 | $0.46 |
| **DeepMine Google Maps Scraper, reviews in the row** | **$0.07** | **$0.07** | **$0.06** | **$0.05** |
| Kaix total as a multiple of DeepMine | 6.9x | 6.9x | 7.7x | 9.2x |

Kaix also charges $0.01 per 1,000 photos and $0.00005 per GB of run memory, at least 1 GB, at each start of each Actor. DeepMine includes photos and has no start fee.

Runs on Apify's Free plan can return a limited preview of places; the run's status message says when that happens. See current rates on the [Kaix pricing page](https://apify.com/kaix/google-maps-places-scraper/pricing) and [DeepMine pricing page](https://apify.com/deepmine/google-maps-scraper/pricing).

## What happens when a run finds nothing

A run with a location but no search term, category word, link, or place ID stops before it starts work, with nothing charged. Category words without a search term are searched as terms. When a search matches nothing, the dataset is empty and the status message counts the places your filters left out. You pay only for places in the dataset.

[All migration guides](README.md) · [n8n templates](../README.md#import-an-n8n-workflow)
