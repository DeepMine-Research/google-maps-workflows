# Switch from Compass Google Maps Reviews Scraper to DeepMine

`deepmine/google-maps-reviews-scraper` reads every input field of [`compass/Google-Maps-Reviews-Scraper`](https://apify.com/compass/Google-Maps-Reviews-Scraper/input-schema) with the same names and values. A saved Compass input runs after you change one line: the Actor ID. Each review row carries the owner's reply and, when Google provides it, the exact reply time in `responseFromOwnerDate`.

- [Change one line](#change-one-line)
- [Input fields that work as they are](#input-fields-that-work-as-they-are)
- [Owner replies and response times](#owner-replies-and-response-times)
- [Check before you switch](#check-before-you-switch)
- [Cost per 1,000 reviews](#cost-per-1000-reviews)
- [What happens when a run finds nothing](#what-happens-when-a-run-finds-nothing)

## Change one line

Keep your input. Change the Actor ID.

**Python** (`apify-client`)

```diff
- run = client.actor("compass/Google-Maps-Reviews-Scraper").call(run_input=run_input)
+ run = client.actor("deepmine/google-maps-reviews-scraper").call(run_input=run_input)
```

**Node.js or TypeScript** (`apify-client`)

```diff
- const run = await client.actor('compass/Google-Maps-Reviews-Scraper').call(input);
+ const run = await client.actor('deepmine/google-maps-reviews-scraper').call(input);
```

**cURL, or the URL in an n8n HTTP Request node**

```diff
- https://api.apify.com/v2/acts/compass~Google-Maps-Reviews-Scraper/run-sync-get-dataset-items
+ https://api.apify.com/v2/acts/deepmine~google-maps-reviews-scraper/run-sync-get-dataset-items
```

**Apify Console:** open the [Actor's input page](https://apify.com/deepmine/google-maps-reviews-scraper/input-schema), switch to **JSON**, and paste your saved Compass input.

A saved Compass input that runs as it is:

```json
{
  "startUrls": [{ "url": "https://www.google.com/maps?cid=3545816279418932458" }],
  "maxReviews": 100,
  "reviewsSort": "newest",
  "reviewsStartDate": "2026-11-01",
  "reviewsOrigin": "google",
  "language": "en",
  "personalData": false
}
```

The same run in Python:

```python
import os
from decimal import Decimal

from apify_client import ApifyClient

client = ApifyClient(token=os.environ["APIFY_TOKEN"])
run_input = {
    "startUrls": [{"url": "https://www.google.com/maps?cid=3545816279418932458"}],
    "maxReviews": 100,
    "reviewsSort": "newest",
    "reviewsStartDate": "2026-11-01",
    "reviewsOrigin": "google",
    "language": "en",
    "personalData": False,
}
run = client.actor("deepmine/google-maps-reviews-scraper").call(
    run_input=run_input,
    max_total_charge_usd=Decimal("0.10"),
)
if not isinstance(run, dict):  # apify-client 3 returns an object
    run = {"defaultDatasetId": run.default_dataset_id}
for row in client.dataset(run["defaultDatasetId"]).iterate_items():
    print(row["stars"], row.get("responseFromOwnerDate"), row.get("reviewUrl"))
```

In Node.js:

```js
import { ApifyClient } from 'apify-client';

const client = new ApifyClient({ token: process.env.APIFY_TOKEN });
const input = {
  startUrls: [{ url: 'https://www.google.com/maps?cid=3545816279418932458' }],
  maxReviews: 100,
  reviewsSort: 'newest',
  reviewsStartDate: '2026-11-01',
  reviewsOrigin: 'google',
  language: 'en',
  personalData: false,
};
const run = await client.actor('deepmine/google-maps-reviews-scraper').call(input, { maxTotalChargeUsd: 0.10 });
const { items } = await client.dataset(run.defaultDatasetId).listItems();
for (const row of items) console.log(row.stars, row.responseFromOwnerDate, row.reviewUrl);
```

With cURL:

```bash
curl -sS -X POST \
  "https://api.apify.com/v2/acts/deepmine~google-maps-reviews-scraper/run-sync-get-dataset-items?timeout=300&maxTotalChargeUsd=0.10" \
  -H "Authorization: Bearer $APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"startUrls":[{"url":"https://www.google.com/maps?cid=3545816279418932458"}],"maxReviews":100,"reviewsSort":"newest","reviewsStartDate":"2026-11-01","reviewsOrigin":"google","language":"en","personalData":false}'
```

`maxTotalChargeUsd` caps what one run can charge. Raise it or remove it for large jobs.

## Input fields that work as they are

All nine Compass fields keep their name, type, and allowed values:

| Field | Notes |
| --- | --- |
| `startUrls`, `placeIds` | Google Maps links and place IDs. Many places in one run. |
| `maxReviews` | Reviews per place. Leave it out for every review Google lists. |
| `reviewsSort` | `newest`, `mostRelevant`, `highestRanking`, or `lowestRanking`. |
| `reviewsStartDate` | A date such as `2026-11-01` or a span such as `3 months`. With `newest`, each place stops at the first older review. |
| `reviewsFilterString` | Keep reviews that contain these words. |
| `reviewsOrigin` | `google` for Google reviews only. |
| `language` | Any Google language code. |
| `personalData` | `false` leaves out reviewer names, IDs, and photos. |

DeepMine also reads `reviewsEndDate`, and `searchStringsArray` with `locationQuery` to find the places by search.

## Owner replies and response times

Each review row carries `responseFromOwnerText`, `responseFromOwnerAgo`, and `responseFromOwnerDate`, the exact time of the owner's reply in ISO 8601 UTC when Google provides it. With `publishedAtDate` in the same row, you can measure how fast each location answers reviews. Compass's public issue tracker has open reports, from October and November 2026, of `responseFromOwnerDate` coming back empty.

The [review reply monitor template](../README.md#review-and-owner-reply-monitor) alerts on new 1- and 2-star reviews, flags reviews still unanswered after 48 hours, and reports reply times.

## Check before you switch

1. **Start date counts edits.** `reviewsStartDate` keeps reviews posted or edited on or after the date. To filter by first posting date only, use [`deepmine/google-reviews-scraper`](https://apify.com/deepmine/google-reviews-scraper), which reads the same input at the same price.
2. **Set `maxReviews` for the first run.** Without it, a busy place can return thousands of reviews.
3. **Compare a small run first.** Key records by `placeId` and `reviewId`, and check the fields your integration reads.

## Cost per 1,000 reviews

Published Apify Store prices on December 21, 2026, in USD per 1,000 reviews. Free, Starter, Scale, and Business are Apify plans; the Store lists them as Free, Bronze, Silver, and Gold.

| | Free | Starter | Scale | Business |
| --- | ---: | ---: | ---: | ---: |
| Compass Google Maps Reviews Scraper | $0.60 | $0.45 | $0.40 | $0.30 |
| **DeepMine Google Maps Reviews Scraper** | **$0.035** | **$0.035** | **$0.030** | **$0.025** |
| Compass as a multiple of DeepMine | 17.1x | 12.9x | 13.3x | 12.0x |

Compass also charges $0.00005 per GB of run memory, at least 1 GB, at each start. DeepMine has no start fee. Runs on Apify's Free plan can return a limited preview of reviews; the run's status message says when that happens. See current rates on the [Compass pricing page](https://apify.com/compass/Google-Maps-Reviews-Scraper/pricing) and [DeepMine pricing page](https://apify.com/deepmine/google-maps-reviews-scraper/pricing).

## What happens when a run finds nothing

When none of the links or place IDs is a Google Maps place, the run stops before it starts work, with nothing charged, and the status message names them. An input with no link, place ID, or search runs the example places, so check the field names in a saved input. When a place has no reviews in your date range, the dataset is empty. You pay only for reviews in the dataset.

[All migration guides](README.md) · [n8n templates](../README.md#import-an-n8n-workflow)
