# Switch from Compass Google Maps Scraper

Source: [`compass/crawler-google-places`](https://apify.com/compass/crawler-google-places/input-schema). Destination: [`deepmine/google-maps-scraper`](https://apify.com/deepmine/google-maps-scraper/input-schema).

## Before: Compass

```json
{
  "searchStringsArray": [
    "coffee shop"
  ],
  "locationQuery": "Boise, Idaho, USA",
  "maxCrawledPlacesPerSearch": 25,
  "scrapeContacts": true,
  "maxImages": 0,
  "maximumLeadsEnrichmentRecords": 0,
  "verifyLeadsEnrichmentEmails": false
}
```

## After: DeepMine

```json
{
  "searchStringsArray": [
    "coffee shop"
  ],
  "locationQuery": "Boise, Idaho, USA",
  "maxCrawledPlacesPerSearch": 25,
  "scrapeContacts": true,
  "maxImages": 0
}
```

Run `python3 migrations/convert_input.py places migrations/examples/compass-places.json` or use the [Node.js converter](README.md).

| Input | What to check |
| --- | --- |
| Search terms, location, place limit | Keep them. The limit is per search term; it doesn't cap direct place URLs or IDs. |
| Category, title match, rating, website, closed flags | The keys carry over, but matching can differ. Check a sample against your scope. |
| `startUrls`, `placeIds` | Keep individual Google Maps links or IDs. The converter moves `place_id:…` terms into `placeIds`. Split direct URLs or IDs and keyword searches into separate runs. Review saved Maps lists manually. |
| `scrapeContacts`, `maxImages` | Omitted values become `false` and `0` to preserve Compass defaults. Set `scrapeContacts: true` for business website contacts. The destination includes these in the per-place charge. |
| Person-level leads and verification | Active `maximumLeadsEnrichmentRecords` or `verifyLeadsEnrichmentEmails` stops conversion. Company website contacts do not replace individual employee records or mailbox verification. |
| Custom geometry and other add-ons | Review `customGeolocation`, map-wide mode, social enrichment, optional detail features, and custom proxy settings manually. The converter will not silently drop them. |

## Price per 1,000 places

USD on December 11, 2026. See [Compass pricing](https://apify.com/compass/crawler-google-places/pricing) and [DeepMine pricing](https://apify.com/deepmine/google-maps-scraper/pricing) for current rates.

| Actor and options | Free | Bronze | Silver | Gold |
| --- | ---: | ---: | ---: | ---: |
| Compass base | $4.00 | $3.00 | $2.00 | $1.50 |
| Compass company contacts add-on | $2.00 | $2.00 | $1.50 | $1.05 |
| Compass base + company contacts | $6.00 | $5.00 | $3.50 | $2.55 |
| DeepMine Google Maps Scraper, with or without website contacts | $0.07 | $0.07 | $0.06 | $0.05 |
| DeepMine Google Maps Email Extractor, with syntax and mail-server checks | $0.49 | $0.45 | $0.39 | $0.35 |

The Compass combined row assumes one company-contact event per place. Compass also charges $0.00005 per GB of run memory at each start, at least 1 GB, so $0.0002 at its default 4 GB. It requires a maximum charge per run (`maxTotalChargeUsd`) of at least $0.50; that is a spending cap, not a fee. Filters, detail pages, individual business leads, and decisive email verifications can incur separate charges. Leads are billed per lead and verifications per decisive check: $100 per 1,000 of each on Free, and at Bronze $5 per 1,000 leads and $4 per 1,000 decisive checks.

The two DeepMine Actors above have **no start fee and no separate website contact event**. In [Google Maps Email Extractor](https://apify.com/deepmine/google-maps-email-extractor/input-schema), `scrapeContacts: true` finds website contacts and `verifyEmails: true` includes syntax and mail-server checks at no additional charge. A place row may have zero emails; a passing check doesn't prove that the mailbox accepts mail. Compare per-place charges separately from the cost per usable contact.
