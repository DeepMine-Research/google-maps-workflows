# Google Maps Workflows

Find local businesses, export company contacts to a spreadsheet or CRM, and monitor low-star reviews. This MIT-licensed kit includes Apify quickstarts in Python and Node.js, n8n imports, and an offline Compass migration kit.

- [Choose an Actor](#choose-an-actor)
- [Run a small query](#run-a-small-query)
- [Migrate from Compass](migrations/)
- [Import an n8n workflow](#import-an-n8n-workflow)
- [Connect an AI assistant with MCP](#connect-an-ai-assistant-with-mcp)
- [Keep review citations in LangChain](#keep-review-citations-in-langchain)

## Choose an Actor

| Actor and input schema | Use it for | Key inputs |
| --- | --- | --- |
| [Google Maps Scraper](https://apify.com/deepmine/google-maps-scraper/input-schema) | General place search with optional website contacts, reviews, and photos | `searchStringsArray`, `locationQuery`, `startUrls`, `scrapeContacts` |
| [Google Maps Extractor](https://apify.com/deepmine/google-maps-extractor/input-schema) | Place data without website contact enrichment | `searchStringsArray`, `locationQuery`, `maxCrawledPlacesPerSearch` |
| [Google Maps Business Leads](https://apify.com/deepmine/google-maps-business-leads/input-schema) | Keep businesses with a website, phone, or public email | `onlyWithWebsite`, `onlyWithPhone`, `onlyWithEmail` |
| [Google Maps Email Extractor](https://apify.com/deepmine/google-maps-email-extractor/input-schema) | Find website emails and optionally check syntax and mail servers | `scrapeContacts`, `verifyEmails` |
| [Google Maps No-Website Leads](https://apify.com/deepmine/google-maps-no-website-leads/input-schema) | Find businesses without a listed website | `searchStringsArray`, `locations`, `onlyWithPhone` |
| [Google Maps Place Details Scraper](https://apify.com/deepmine/google-maps-place-details-scraper/input-schema) | Look up known places and request extra place details | `placeIds`, `startUrls`, `maxReviews`, `maxImages` |
| [Google Maps Instagram Leads](https://apify.com/deepmine/google-maps-instagram-leads/input-schema) | Find businesses with an Instagram profile | `searchStringsArray`, `locationQuery`, `onlyWithInstagram` |
| [Google Maps Photos Scraper](https://apify.com/deepmine/google-maps-photos-scraper/input-schema) | Export place photos and videos | `startUrls`, `maxPhotosPerPlace`, `photoCategories` |
| [Google Reviews Scraper](https://apify.com/deepmine/google-reviews-scraper/input-schema) | Read Google reviews by publication date | `startUrls`, `reviewsStartDate`, `reviewsSort`, `personalData` |
| [Google Maps Reviews Scraper](https://apify.com/deepmine/google-maps-reviews-scraper/input-schema) | Read reviews with date filters based on posting or editing | `startUrls`, `reviewsStartDate`, `reviewsEndDate` |
| [Google Maps Reviews by Keyword](https://apify.com/deepmine/google-maps-reviews-by-keyword/input-schema) | Search reviews for a specific phrase or topic | `keywords`, `keywordsWholeWords`, `maxReviewsScanned` |
| [Google Maps Negative Reviews](https://apify.com/deepmine/google-maps-negative-reviews/input-schema) | Read reviews within a rating range | `reviewsMinStars`, `reviewsMaxStars`, `reviewsStartDate` |

Google Maps Scraper includes website contacts in its per-place price. Google Maps Email Extractor includes syntax and mail-server checks when you enable them. See the [Places pricing comparison](migrations/from-compass-places.md#price-per-1000-places) and [Reviews pricing comparison](migrations/from-compass-reviews.md#price-per-1000-review-rows).

The [Google Maps](https://apify.com/deepmine/google-maps/input-schema), [Google Maps Crawler](https://apify.com/deepmine/google-maps-crawler/input-schema), [Google Places API](https://apify.com/deepmine/google-places-api/input-schema), [Maps Scraper](https://apify.com/deepmine/maps-scraper/input-schema), and [Contact Details Scraper](https://apify.com/deepmine/google-maps-contact-details-scraper/input-schema) listings also use the general Maps input fields. Check the pricing of the listing you call.

## Run a small query

Create an [Apify API token](https://console.apify.com/settings/integrations) and set it in your environment as `APIFY_TOKEN`. In Bash, you can paste it without printing it or saving it in shell history:

```bash
read -rs APIFY_TOKEN
export APIFY_TOKEN
```

From the repository root, run either quickstart. No package install is required for Python 3.10+ or Node.js 20+.

```sh
python3 examples/maps_quickstart.py places
node examples/maps-quickstart.mjs reviews
```

Both quickstarts accept `places` or `reviews`. Edit [places-input.json](examples/places-input.json) or [reviews-input.json](examples/reviews-input.json) for your query. A request starts a billable run, caps Actor event charges at $0.10, and prints up to 100 dataset rows as JSON Lines. For longer runs, [start the Actor asynchronously](https://docs.apify.com/api/v2/act-runs-post), wait for success, then read and paginate its default dataset.

## Import an n8n workflow

1. Choose **Import from File** in a recent n8n release and select a template below. Both are inactive on import.
2. Create an n8n **Bearer Auth** credential for Apify and select it on **Start Actor**, **Get Run Status**, and **Read Dataset**. Edit the sample input in **Start Actor**. Each run caps Actor event charges at $0.10 and reads at most 100 rows.
3. Configure the destination. Use a test sheet, webhook, or Slack channel for the first execution. A manual test can start a billable Actor run and write to enabled destinations.
4. Activate when ready. Schedules use UTC.

### Local leads to Google Sheets and HubSpot or Clay

Import [Google Maps Local Leads to Sheets and CRM](n8n/google-maps-local-leads-sheets-crm.json). It runs daily at 09:00 UTC. It keeps emails with passing syntax and MX checks and requires the same phone number on Maps and the website after removing formatting. These checks do not establish mailbox deliverability, phone ownership, or reachability. Rows without both checks are skipped.

Select a Google Sheets credential and replace the spreadsheet ID in **Upsert Leads in Google Sheets**. Create a tab named `Leads`; paste these headers into A1:

```text
place_id	business_name	email	email_check	phone	phone_check	website	maps_url	address
```

The workflow deduplicates each run by `place_id` and uses that key to update the sheet. To also send each row to HubSpot or Clay, enable **Send to HubSpot or Clay Webhook**, replace the placeholder with your HTTPS receiver, and configure the authentication it expects. Use an incoming HubSpot workflow webhook where available, a Clay webhook source, or a receiver that calls your CRM API. Upsert by `place_id` at the receiver; scheduled searches can send the same place again.

### Low-star Google Reviews to Slack

Import [Google Reviews Reputation Alerts to Slack](n8n/google-reviews-reputation-alerts-slack.json). Set the Maps URL in **Start Actor**. Connect your Slack OAuth2 credential and channel ID on **Send Review Alerts to Slack**. Give the Slack app permission to post there.

Every 15 minutes the workflow looks back 24 hours and sends one linked digest if it finds unseen 1- or 2-star reviews. The first run can alert on earlier reviews in that window. It remembers delivered review IDs after Slack confirms the post in an active workflow; manual tests don't persist that history. Run one execution at a time. Increase the lookback or result limits if you expect downtime or bursts; the starter is a bounded alert feed with up to 20 alerts per poll.

## Connect an AI assistant with MCP

Merge the server entry from [mcp/server.json](mcp/server.json) into a client that supports remote HTTP MCP and Apify OAuth. For Claude Code, put the entry in `.mcp.json` and connect it with `/mcp`. For an OAuth client that accepts a URL directly, use the same URL.

Fetch the Actor schema before calling it. Ask your assistant to cap spend and rows, and keep `reviewUrl` for citations. For example: “List up to 10 recent reviews for this Google Maps URL. Leave out reviewer profile fields, and cite a review URL for each theme you mention.”

The [Claude skill](.claude/skills/preternix-google-maps/SKILL.md) gives the assistant a routing guide for this suite. Copy the skill folder into your project's `.claude/skills/` if you use it outside this repository.

## Keep review citations in LangChain

Point the loader at a Google Reviews Scraper JSON Lines export, such as the output of the reviews quickstart:

```sh
python3 -m pip install 'langchain-core>=1,<2'
python3 examples/langchain_reviews.py reviews.jsonl
```

The loader turns review text into LangChain documents and stores the Google Maps review URL in `metadata["source"]`. It skips rows without review text or a usable source link. Keep this metadata when you index and retrieve documents so answers can cite the original reviews.

## Verify locally

```sh
python3 -m unittest discover -s tests
node --test tests/*.test.mjs
node scripts/build-workflows.mjs --check
```

These checks run without credentials and never start an Actor. They validate the examples and converter outputs against the checked-in schema contracts. Set `MAPS_SNAPSHOT_SCHEMA`, `REVIEWS_SNAPSHOT_SCHEMA`, and `EMAIL_SNAPSHOT_SCHEMA` to paths to current Actor input schema files to compare the contracts directly.

Code in this repository is [MIT licensed](LICENSE). Review your source and destination terms before collecting or using business contact or review data.
