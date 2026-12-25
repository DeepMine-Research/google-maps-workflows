# Switch from Compass Google Maps Scraper to DeepMine

`deepmine/google-maps-scraper` reads the input field names of [`compass/crawler-google-places`](https://apify.com/compass/crawler-google-places/input-schema). A saved Compass input runs after you change one line: the Actor ID. Website emails, phones, and social profiles, plus filters, popular times, reviews, and photos in the place row, are included in one per-place price.

- [Change one line](#change-one-line)
- [Input fields that work as they are](#input-fields-that-work-as-they-are)
- [Fields that work differently or are ignored](#fields-that-work-differently-or-are-ignored)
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
if not isinstance(run, dict):  # apify-client 3 returns an object
    run = {"defaultDatasetId": run.default_dataset_id}
for row in client.dataset(run["defaultDatasetId"]).iterate_items():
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
| `maxCrawledPlacesPerSearch` | Places per search term. Leave it out, or send `0`, for every place Google lists. In an area sweep, it caps the whole sweep. |
| `language`, `countryCode` | Any Google language code; a two-letter country code. |
| `city`, `state`, `county`, `postalCode` | Used when `locationQuery` is empty. |
| `customGeolocation` | A GeoJSON Polygon or MultiPolygon, or a Point with `radiusKm`. |
| `startUrls`, `placeIds` | Google Maps links and place IDs. |
| `categoryFilterWords`, `searchMatching`, `placeMinimumStars`, `website`, `skipClosedPlaces` | Filters. They cost nothing extra. |
| `scrapeContacts` | Website emails, phones, and social profiles. Included in the place price. |
| `maxReviews`, `reviewsSort`, `reviewsStartDate`, `reviewsFilterString`, `reviewsOrigin`, `scrapeReviewsPersonalData` | Reviews inside each place row. Included in the place price. |
| `maxImages` | Photo links inside each place row, up to 100. Included in the place price. |

With the place details page on, each place row also carries popular times (`popularTimesHistogram`, `popularTimesLiveText`, `popularTimesLivePercent`), the rating breakdown, and owner details at no extra charge. Opening hours are in every row.

## Fields that work differently or are ignored

These Compass fields are not read, or work differently here. An input that sets them still runs:

| Compass field | What to do |
| --- | --- |
| `scrapePlaceDetailPage` | On unless the input sends `false`. See [Check before you switch](#check-before-you-switch). |
| `scrapeSocialMediaProfiles` | Off by default. Any platform set to `true` turns on the website scan and adds `socialProfiles`: public follower counts and bios for the first Instagram, Facebook, TikTok, YouTube, and LinkedIn link found. Other platforms are not read. Profiles behind a login keep their link and handle with no counts. Included in the place price. |
| `allPlacesNoSearchAction` | Either Compass value, `all_places_no_search_ocr` or `all_places_no_search_mouse`, sweeps the area when the input has no search term, category word, link, or place ID. See [Check before you switch](#check-before-you-switch). |
| `scrapeTableReservationProvider`, `scrapeOrderOnline` | Nothing. Reservation, order, and menu links are already in each row when Google shows them. |
| `verifyLeadsEnrichmentEmails` | Read as `verifyEmails`: each website email gets a syntax and mail-server check in `emailChecks`, included in the place price. No mail is sent. [`deepmine/google-maps-email-extractor`](https://apify.com/deepmine/google-maps-email-extractor) offers `"verifyEmails": true` in its input form. |
| `maximumLeadsEnrichmentRecords`, `leadsEnrichmentDepartments` | No records from a business database. A value above 0 turns on the website scan; `leads` lists the people the business website names, with a role and an email or LinkedIn link when the site shows one, in the place price. |
| `includeWebResults`, `scrapeDirectories`, `maxQuestions` | Not offered. Places inside malls keep a `parentPlaceUrl` link. |
| `scrapeImageAuthors`, `enableCompetitorAnalysis`, `maxCompetitorsToAnalyze` | Not offered. |

## Check before you switch

1. **`allPlacesNoSearchAction` with an area is a charged sweep.** With a location (`locationQuery`, the city or postal code fields, or `customGeolocation`) and no search term, category word, link, or place ID, DeepMine runs 16 broad searches, such as business, services, and store, over the area and charges for each place it stores, once each. `maxCrawledPlacesPerSearch` caps the whole sweep; when it is missing or `0`, every place found is charged. Without an area, the run stops before it starts work, with nothing charged. Coverage can differ from Compass's map sweep.
2. **A missing or `0` place limit means every place.** `maxCrawledPlacesPerSearch` caps each search term, and each place is charged. Set a number, or `maxTotalChargeUsd`, to bound a run.
3. **`"scrapePlaceDetailPage": false` skips the place details page.** It is the Compass default, so exported Compass inputs can carry it. Rows then come from the search results, without popular times, live busyness, the rating breakdown, the owner's description, or menus, unless the input also asks for reviews, more than 6 photos, or photo categories. Send `true` or leave the field out to get them. The price is the same.
4. **Website contacts are on unless you turn them off.** Compass skips them when `scrapeContacts` is missing. Send `"scrapeContacts": false` for faster runs with place data only. Either way the price is the same.
5. **Photos default to 6.** When `maxImages` is missing, each row carries up to 6 photo links at no charge. Send `"maxImages": 0` for none.
6. **Compare a small run first.** Check the fields your integration reads on a 20-place sample, and match places by `placeId`. Search coverage and ordering can differ between Actors.

## Cost per 1,000 places

Published Apify Store prices on December 24, 2026, in USD per 1,000 places. Free, Starter, Scale, and Business are Apify plans; the Store lists them as Free, Bronze, Silver, and Gold.

| | Free | Starter | Scale | Business |
| --- | ---: | ---: | ---: | ---: |
| Compass place | $4.00 | $3.00 | $2.00 | $1.50 |
| Compass company contacts add-on | $2.00 | $2.00 | $1.50 | $1.05 |
| Compass add-on for each filter you use | $1.00 | $1.00 | $0.75 | $0.525 |
| **Compass place + contacts + one filter** | **$7.00** | **$6.00** | **$4.25** | **$3.075** |
| **DeepMine Google Maps Scraper, all included** | **$0.07** | **$0.07** | **$0.06** | **$0.05** |
| Compass total as a multiple of DeepMine | 100.0x | 85.7x | 70.8x | 61.5x |

Compass also charges $0.50 per 1,000 reviews and per 1,000 images on Free and Starter, so 10 reviews per place add $5.00 per 1,000 places there. DeepMine includes them in the place price. Compass charges $0.00005 per GB of run memory at each start, at least 1 GB, so $0.0002 at its default 4 GB; DeepMine has no start fee. Compass also requires a maximum charge per run (`maxTotalChargeUsd`) of at least $0.50; that is a spending cap, not a fee. Compass bills business leads per lead, email verification per decisive check, and social profile enrichment per enriched profile. Per 1,000 on Free, Starter, Scale, and Business: leads cost $100, $5, $5, and $4; checks cost $100, $4, $3, and $2; profiles cost $100, $8, $7, and $6. DeepMine does not sell database leads; for mail-server checks in the input form, [Google Maps Email Extractor](https://apify.com/deepmine/google-maps-email-extractor) costs $0.35, $0.35, $0.29, and $0.19 per 1,000 places on the same four plans, checks included.

Runs on Apify's Free plan can return a limited preview of places; the run's status message says when that happens. See current rates on the [Compass pricing page](https://apify.com/compass/crawler-google-places/pricing) and [DeepMine pricing page](https://apify.com/deepmine/google-maps-scraper/pricing).

## What happens when a run finds nothing

A run with no search term, category word, link, or place ID it can read stops before it starts work, with nothing charged, when it has only a location or only `allPlacesNoSearchAction`. With both an area and `allPlacesNoSearchAction`, the run sweeps the area and charges for each place it stores. Category words without a search term are searched as terms. An input with none of these fields runs the example search when every field name is a DeepMine one; with any other field name, it stops with nothing charged. Check the field names in a saved input. When a search matches nothing, the dataset is empty and the status message counts the places your filters left out. You pay only for places in the dataset.

[All migration guides](README.md) · [n8n templates](../README.md#import-an-n8n-workflow)
