# Switch from Google Maps with Contact Details to DeepMine

`deepmine/google-maps-scraper` reads the input field names of [`lukaskrivka/google-maps-with-contact-details`](https://apify.com/lukaskrivka/google-maps-with-contact-details/input-schema). A saved input runs after you change one line: the Actor ID. Website emails, phones, and social profiles are on by default and included in one per-place price, with filters and popular times.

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
- run = client.actor("lukaskrivka/google-maps-with-contact-details").call(run_input=run_input)
+ run = client.actor("deepmine/google-maps-scraper").call(run_input=run_input)
```

**Node.js or TypeScript** (`apify-client`)

```diff
- const run = await client.actor('lukaskrivka/google-maps-with-contact-details').call(input);
+ const run = await client.actor('deepmine/google-maps-scraper').call(input);
```

**cURL, or the URL in an n8n HTTP Request node**

```diff
- https://api.apify.com/v2/acts/lukaskrivka~google-maps-with-contact-details/run-sync-get-dataset-items
+ https://api.apify.com/v2/acts/deepmine~google-maps-scraper/run-sync-get-dataset-items
```

**Apify Console:** open the [Actor's input page](https://apify.com/deepmine/google-maps-scraper/input-schema), switch to **JSON**, and paste your saved input.

A saved input that runs as it is:

```json
{
  "searchStringsArray": ["roofing contractor"],
  "locationQuery": "Austin, Texas, USA",
  "maxCrawledPlacesPerSearch": 40,
  "language": "en",
  "categoryFilterWords": ["roofing contractor"],
  "website": "withWebsite",
  "skipClosedPlaces": true
}
```

The same run in Python:

```python
import os
from decimal import Decimal

from apify_client import ApifyClient

client = ApifyClient(token=os.environ["APIFY_TOKEN"])
run_input = {
    "searchStringsArray": ["roofing contractor"],
    "locationQuery": "Austin, Texas, USA",
    "maxCrawledPlacesPerSearch": 40,
    "language": "en",
    "categoryFilterWords": ["roofing contractor"],
    "website": "withWebsite",
    "skipClosedPlaces": True,
}
run = client.actor("deepmine/google-maps-scraper").call(
    run_input=run_input,
    max_total_charge_usd=Decimal("0.10"),
)
if not isinstance(run, dict):  # apify-client 3 returns an object
    run = {"defaultDatasetId": run.default_dataset_id}
for row in client.dataset(run["defaultDatasetId"]).iterate_items():
    print(row["title"], row.get("emails"), row.get("phones"), row.get("linkedIns"))
```

In Node.js:

```js
import { ApifyClient } from 'apify-client';

const client = new ApifyClient({ token: process.env.APIFY_TOKEN });
const input = {
  searchStringsArray: ['roofing contractor'],
  locationQuery: 'Austin, Texas, USA',
  maxCrawledPlacesPerSearch: 40,
  language: 'en',
  categoryFilterWords: ['roofing contractor'],
  website: 'withWebsite',
  skipClosedPlaces: true,
};
const run = await client.actor('deepmine/google-maps-scraper').call(input, { maxTotalChargeUsd: 0.10 });
const { items } = await client.dataset(run.defaultDatasetId).listItems();
for (const row of items) console.log(row.title, row.emails, row.phones, row.linkedIns);
```

With cURL:

```bash
curl -sS -X POST \
  "https://api.apify.com/v2/acts/deepmine~google-maps-scraper/run-sync-get-dataset-items?timeout=300&maxTotalChargeUsd=0.10" \
  -H "Authorization: Bearer $APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"searchStringsArray":["roofing contractor"],"locationQuery":"Austin, Texas, USA","maxCrawledPlacesPerSearch":40,"language":"en","categoryFilterWords":["roofing contractor"],"website":"withWebsite","skipClosedPlaces":true}'
```

`maxTotalChargeUsd` caps what one run can charge. Raise it or remove it for large jobs.

## Input fields that work as they are

These fields keep their name, type, and allowed values:

| Field | Notes |
| --- | --- |
| `searchStringsArray`, `locationQuery` | Search terms and the area to search. |
| `maxCrawledPlacesPerSearch` | Places per search term. Leave it out, or send `0`, for every place Google lists. |
| `language`, `countryCode` | Any Google language code; a two-letter country code. |
| `city`, `state`, `county`, `postalCode` | Used when `locationQuery` is empty. |
| `customGeolocation` | A GeoJSON Polygon or MultiPolygon, or a Point with `radiusKm`. |
| `startUrls` | Google Maps links. |
| `categoryFilterWords`, `searchMatching`, `placeMinimumStars`, `website`, `skipClosedPlaces` | Filters. They cost nothing extra. |

Website contacts come in the same row as the place: `emails`, `phones`, `linkedIns`, `facebooks`, `instagrams`, `youtubes`, `tiktoks`, and `contactPageUrl`. They are on by default.

## Fields that work differently or are ignored

These fields are not read, or work differently here. An input that sets them still runs:

| Field | What to do |
| --- | --- |
| `scrapePlaceDetailPage` | On unless the input sends `false`. See [Check before you switch](#check-before-you-switch). |
| `scrapeSocialMediaProfiles` | Off by default. Any platform set to `true` adds `socialProfiles`: public follower counts and bios for the first Instagram, Facebook, TikTok, YouTube, and LinkedIn link found. Other platforms are not read. Profiles behind a login keep their link and handle with no counts. Included in the place price. |
| `scrapeTableReservationProvider`, `scrapeOrderOnline` | Nothing. Reservation, order, and menu links are already in each row when Google shows them. |
| `verifyLeadsEnrichmentEmails` | Read as `verifyEmails`: each website email gets a syntax and mail-server check in `emailChecks`, included in the place price. No mail is sent. [`deepmine/google-maps-email-extractor`](https://apify.com/deepmine/google-maps-email-extractor) offers `"verifyEmails": true` in its input form. |
| `maximumLeadsEnrichmentRecords`, `leadsEnrichmentDepartments` | No records from a business database. `leads` lists the people the business website names, with a role and an email or LinkedIn link when the site shows one, in the place price. |
| `includeWebResults`, `scrapeDirectories`, `maxQuestions` | Not offered. Places inside malls keep a `parentPlaceUrl` link. |

## Check before you switch

1. **A missing or `0` place limit means every place.** `maxCrawledPlacesPerSearch` caps each search term, and each place is charged. Set a number, or `maxTotalChargeUsd`, to bound a run.
2. **`"scrapePlaceDetailPage": false` skips the place details page.** It is the default of the Actor you are leaving, so its exported inputs can carry it. Rows then come from the search results, without popular times, live busyness, the rating breakdown, the owner's description, or menus, unless the input also asks for reviews, more than 6 photos, or photo categories. Send `true` or leave the field out to get them. The price is the same.
3. **Photos default to 6.** Each row carries up to 6 photo links at no charge. Send `"maxImages": 0` for none.
4. **Compare a small run first.** Check the contact fields your integration reads on a 20-place sample, and match places by `placeId`. A website can list different contacts on different days.

## Cost per 1,000 places

Published Apify Store prices on December 24, 2026, in USD per 1,000 places. Free, Starter, Scale, and Business are Apify plans; the Store lists them as Free, Bronze, Silver, and Gold.

| | Free | Starter | Scale | Business |
| --- | ---: | ---: | ---: | ---: |
| Google Maps with Contact Details, place | $5.00 | $4.00 | $3.00 | $2.10 |
| Company contacts add-on | $2.50 | $2.00 | $1.50 | $1.00 |
| **Place + company contacts** | **$7.50** | **$6.00** | **$4.50** | **$3.10** |
| **DeepMine Google Maps Scraper, contacts included** | **$0.07** | **$0.07** | **$0.06** | **$0.05** |
| Place + contacts as a multiple of DeepMine | 107.1x | 85.7x | 75.0x | 62.0x |

The Actor you are leaving also charges $1.50, $1.00, $0.75, and $0.53 per 1,000 places for each filter you use, and $0.00005 per GB of run memory at each start, at least 1 GB. It bills business leads per lead, email verification per decisive check, and social profile enrichment per enriched profile. Per 1,000 on Free, Starter, Scale, and Business: leads cost $100, $7.50, $6.50, and $5.50; checks cost $100, $4, $3, and $2; profiles cost $100, $10, $9, and $7.50. DeepMine filters cost nothing extra and there is no start fee. For mail-server checks, [Google Maps Email Extractor](https://apify.com/deepmine/google-maps-email-extractor) costs $0.35, $0.35, $0.29, and $0.19 per 1,000 places on the same four plans, checks included.

Runs on Apify's Free plan can return a limited preview of places; the run's status message says when that happens. See current rates on the [source pricing page](https://apify.com/lukaskrivka/google-maps-with-contact-details/pricing) and [DeepMine pricing page](https://apify.com/deepmine/google-maps-scraper/pricing).

## What happens when a run finds nothing

A run with a location but no search term, category word, link, or place ID stops before it starts work, with nothing charged. Category words without a search term are searched as terms. If the input also sets `allPlacesNoSearchAction`, which this Actor reads from Compass inputs, the run sweeps the area and charges for each place it stores. An input with none of these fields runs the example search when every field name is a DeepMine one; with any other field name, it stops with nothing charged. Check the field names in a saved input. When a search matches nothing, the dataset is empty and the status message counts the places your filters left out. You pay only for places in the dataset.

[All migration guides](README.md) · [n8n templates](../README.md#import-an-n8n-workflow)
