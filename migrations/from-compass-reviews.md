# Switch from Compass Google Maps Reviews Scraper

Source: [`compass/Google-Maps-Reviews-Scraper`](https://apify.com/compass/Google-Maps-Reviews-Scraper/input-schema). Destination: [`deepmine/google-reviews-scraper`](https://apify.com/deepmine/google-reviews-scraper/input-schema).

## Before: Compass

```json
{
  "startUrls": [
    {
      "url": "https://www.google.com/maps?cid=3545816279418932458"
    }
  ],
  "maxReviews": 50,
  "reviewsSort": "newest",
  "reviewsStartDate": "2026-11-01",
  "reviewsOrigin": "google",
  "personalData": false
}
```

## After: DeepMine

```json
{
  "startUrls": [
    {
      "url": "https://www.google.com/maps?cid=3545816279418932458"
    }
  ],
  "maxReviews": 50,
  "reviewsSort": "newest",
  "reviewsStartDate": "2026-11-01",
  "reviewsOrigin": "google",
  "personalData": false
}
```

Run `node migrations/convert_input.mjs reviews migrations/examples/compass-reviews.json` or use the [Python converter](README.md).

Keep the same `startUrls` objects or `placeIds`. Keep explicit `maxReviews` and `reviewsSort` values to bound the first run. If you omit `maxReviews`, both Actors can return a large review history. DeepMine's `reviewsEndDate` is an optional addition after conversion.

- Set `reviewsOrigin: "google"` when you want Google reviews only. The destination's public guest review list currently supplies Google's reviews, so `"all"` is not a promise of partner coverage.
- Review keyword matching may differ. The destination matches comma-separated words or phrases in original or translated text. Use a small sample to confirm.
- Keep `personalData: false` when reviewer identity is unnecessary. Key downstream records by place and `reviewId`; retain `reviewUrl` when present. Use `publishedAtDate` for the publication-time edition in this guide.

## Price per 1,000 review rows

USD on December 2, 2026. See [Compass pricing](https://apify.com/compass/Google-Maps-Reviews-Scraper/pricing) and [DeepMine pricing](https://apify.com/deepmine/google-reviews-scraper/pricing).

| Actor | Free | Bronze | Silver | Gold | Platinum | Diamond | Start |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Compass Google Maps Reviews Scraper | $0.60 | $0.45 | $0.40 | $0.30 | $0.20 | $0.15 | $0.00005 |
| DeepMine Google Reviews Scraper | $0.039 | $0.035 | $0.030 | $0.025 | $0.025 | $0.025 | $0 |

This compares standalone review Actors, billed per review row. Compass Places has different review add-on pricing.
