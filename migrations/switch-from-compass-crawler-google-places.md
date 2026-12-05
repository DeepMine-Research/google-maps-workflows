# Switch from Compass Google Maps Scraper: Contacts Included, 16x to 19x Lower Cost

`deepmine/google-maps-scraper` reads the input field names of [`compass/crawler-google-places`](https://apify.com/compass/crawler-google-places/input-schema). A saved Compass input runs after you change one line: the Actor ID. Website emails, phones, and social profiles, plus filters, popular times, reviews, and photos in the place row, are included in one per-place price.

- [Change one line](#change-one-line)
- [Input fields that work as they are](#input-fields-that-work-as-they-are)
- [Fields the DeepMine Actor does not read](#fields-the-deepmine-actor-does-not-read)
- [Check before you switch](#check-before-you-switch)
- [Cost per 1,000 places](#cost-per-1000-places)
- [What happens when a run finds nothing](#what-happens-when-a-run-finds-nothing)

## Change one line

Keep your input. Change the Actor ID.

**Python** (`apify-client`)

```diff
- run = client.actor("compass/crawler-google-places").call(run_input=run_input)
+ run = client.actor("deepmine/google-maps-scraper").call(run_input=run_input)
```

**Node.js or TypeScript** (`apify-client`)

```diff
- const run = await client.actor('compass/crawler-google-places').call(input);
+ const run = await client.actor('deepmine/google-maps-scraper').call(input);
```

**cURL, or the URL in an n8n HTTP Request node**

```diff
- https://api.apify.com/v2/acts/compass~crawler-google-places/run-sync-get-dataset-items
+ https://api.apify.com/v2/acts/deepmine~google-maps-scraper/run-sync-get-dataset-items
```

**Apify Console:** open the [Actor's input page](https://apify.com/deepmine/google-maps-scraper/input-schema), switch to **JSON**, and paste your saved Compass input.

A saved Compass input that runs as it is:

```json
{
  "searchStringsArray": ["dentist"],
  "locationQuery": "Boise, Idaho, USA",
  "maxCrawledPlacesPerSearch": 50,
  "language": "en",
  "placeMinimumStars": "four",
  "website": "withWebsite",
  "skipClosedPlaces": true,
  "scrapeContacts": true,
  "maxReviews": 5,
  "reviewsSort": "newest",
  "maxImages": 0
}
```

The same run in Python:

```python
import os
from decimal import Decimal

from apify_client import ApifyClient

client = ApifyClient(token=os.environ["APIFY_TOKEN"])
run_input = {
    "searchStringsArray": ["dentist"],
    "locationQuery": "Boise, Idaho, USA",
    "maxCrawledPlacesPerSearch": 50,
    "language": "en",
    "placeMinimumStars": "four",
    "website": "withWebsite",
    "skipClosedPlaces": True,
    "scrapeContacts": True,
    "maxReviews": 5,
    "reviewsSort": "newest",
    "maxImages": 0,
}
run = client.actor("deepmine/google-maps-scraper").call(
    run_input=run_input,
    max_total_charge_usd=Decimal("0.10"),
)
for row in client.dataset(run.default_dataset_id).iterate_items():
    print(row["title"], row.get("emails"), row["url"])
```

In Node.js:

```js
import { ApifyClient } from 'apify-client';

const client = new ApifyClient({ token: process.env.APIFY_TOKEN });
const input = {
  searchStringsArray: ['dentist'],
  locationQuery: 'Boise, Idaho, USA',
  maxCrawledPlacesPerSearch: 50,
  language: 'en',
  placeMinimumStars: 'four',
  website: 'withWebsite',
  skipClosedPlaces: true,
  scrapeContacts: true,
  maxReviews: 5,
  reviewsSort: 'newest',
  maxImages: 0,
};
const run = await client.actor('deepmine/google-maps-scraper').call(input, { maxTotalChargeUsd: 0.10 });
const { items } = await client.dataset(run.defaultDatasetId).listItems();
for (const row of items) console.log(row.title, row.emails, row.url);
```

With cURL:

```bash
curl -sS -X POST \
  "https://api.apify.com/v2/acts/deepmine~google-maps-scraper/run-sync-get-dataset-items?timeout=300&maxTotalChargeUsd=0.10" \
  -H "Authorization: Bearer $APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"searchStringsArray":["dentist"],"locationQuery":"Boise, Idaho, USA","maxCrawledPlacesPerSearch":50,"language":"en","placeMinimumStars":"four","website":"withWebsite","skipClosedPlaces":true,"scrapeContacts":true,"maxReviews":5,"reviewsSort":"newest","maxImages":0}'
```

`maxTotalChargeUsd` caps what one run can charge. Raise it or remove it for large jobs.

## Input fields that work as they are

These Compass fields keep their name, type, and allowed values:

| Field | Notes |
| --- | --- |
| `searchStringsArray`, `locationQuery` | Search terms and the area to search. |
| `maxCrawledPlacesPerSearch` | Places per search term. Leave it out for every place Google lists. |
| `language`, `countryCode` | Any Google language code; a two-letter country code. |
| `city`, `state`, `county`, `postalCode` | Used when `locationQuery` is empty. |
| `customGeolocation` | A GeoJSON Polygon or MultiPolygon, or a Point with `radiusKm`. |
| `startUrls`, `placeIds` | Google Maps links and place IDs. |
| `categoryFilterWords`, `searchMatching`, `placeMinimumStars`, `website`, `skipClosedPlaces` | Filters. They cost nothing extra. |
| `scrapeContacts` | Website emails, phones, and social profiles. Included in the place price. |
| `maxReviews`, `reviewsSort`, `reviewsStartDate`, `reviewsFilterString`, `reviewsOrigin`, `scrapeReviewsPersonalData` | Reviews inside each place row. Included in the place price. |
| `maxImages` | Photo links inside each place row, up to 100. Included in the place price. |

Each place row also carries popular times (`popularTimesHistogram`, `popularTimesLiveText`, `popularTimesLivePercent`), opening hours, the rating breakdown, and owner details at no extra charge.

## Fields the DeepMine Actor does not read

The Actor ignores these Compass fields, so an input that sets them still runs:

| Compass field | What to do |
| --- | --- |
| `scrapePlaceDetailPage`, `scrapeTableReservationProvider`, `scrapeOrderOnline` | Nothing. Reservation, order, and menu links are already in each row when Google shows them. |
| `scrapeSocialMediaProfiles` | Social profile links come with `scrapeContacts`. Follower counts are not included. |
| `verifyLeadsEnrichmentEmails` | For a syntax and mail-server check on each email, run [`deepmine/google-maps-email-extractor`](https://apify.com/deepmine/google-maps-email-extractor) with `"verifyEmails": true`. |
| `maximumLeadsEnrichmentRecords`, `leadsEnrichmentDepartments` | Not offered. DeepMine returns company contacts from the website, not named employees. |
| `includeWebResults`, `scrapeDirectories`, `maxQuestions` | Not offered. Places inside malls keep a `parentPlaceUrl` link. |
| `scrapeImageAuthors`, `enableCompetitorAnalysis`, `maxCompetitorsToAnalyze` | Not offered. |
| `allPlacesNoSearchAction` | Not offered. A run with this option and no search terms stops before it starts work, with nothing charged. |

## Check before you switch

1. **`maxCrawledPlacesPerSearch` must be 1 or more.** Compass accepts `0`; DeepMine's input form refuses it. Leave the field out to get every place.
2. **Website contacts are on unless you turn them off.** Compass skips them when `scrapeContacts` is missing. Send `"scrapeContacts": false` for faster runs with place data only. Either way the price is the same.
3. **Photos default to 6.** When `maxImages` is missing, each row carries up to 6 photo links at no charge. Send `"maxImages": 0` for none.
4. **Compare a small run first.** Check the fields your integration reads on a 20-place sample, and match places by `placeId`. Search coverage and ordering can differ between Actors.

## Cost per 1,000 places

Published Apify Store prices on December 4, 2026, in USD per 1,000 places. Free, Starter, Scale, and Business are Apify plans; the Store lists them as Free, Bronze, Silver, and Gold.

| | Free | Starter | Scale | Business |
| --- | ---: | ---: | ---: | ---: |
| Compass place | $4.00 | $3.00 | $2.00 | $1.50 |
| Compass company contacts add-on | $2.00 | $2.00 | $1.50 | $1.05 |
| Compass add-on for each filter you use | $1.00 | $1.00 | $0.75 | $0.525 |
| **Compass place + contacts + one filter** | **$7.00** | **$6.00** | **$4.25** | **$3.075** |
| **DeepMine Google Maps Scraper, all included** | **$0.39** | **$0.32** | **$0.25** | **$0.19** |
| DeepMine is lower by | 17.9x | 18.8x | 17.0x | 16.2x |

Compass also charges $0.50 per 1,000 reviews and per 1,000 images on Free and Starter, so 10 reviews per place add $5.00 per 1,000 places there. DeepMine includes them in the place price. Compass charges $0.00005 per GB of run memory at each start; DeepMine has no start fee. Compass's business leads, email verification, and social profile add-ons cost $100 per 1,000 on Free. DeepMine does not offer named-employee leads; for mail-server checks, [Google Maps Email Extractor](https://apify.com/deepmine/google-maps-email-extractor) costs $0.49, $0.45, $0.39, and $0.35 per 1,000 places on the same four plans, checks included.

Runs on Apify's Free plan can return a limited preview of places; the run's status message says when that happens. See current rates on the [Compass pricing page](https://apify.com/compass/crawler-google-places/pricing) and [DeepMine pricing page](https://apify.com/deepmine/google-maps-scraper/pricing).

## What happens when a run finds nothing

A run with no search term, link, or place ID it can read stops before it starts work, with nothing charged, when it has a location or `allPlacesNoSearchAction`. An input with none of these fields runs the example search, so check the field names in a saved input. When a search matches nothing, the dataset is empty and the status message counts the places your filters left out. You pay only for places in the dataset.

[All migration guides](README.md) · [n8n templates](../README.md#import-an-n8n-workflow)
