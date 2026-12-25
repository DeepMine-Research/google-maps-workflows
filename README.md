# Google Maps Workflows

## Switch from Compass in 10 seconds

**From $0.05/1K places, all-in, $0 start, no login. 30x cheaper than the most used Google Maps scraper on Apify.** Across the five jobs below the gap is 6x to 30x. For the first row, change one Actor ID and keep your input:

```diff
- run = client.actor("compass/crawler-google-places").call(run_input=run_input)
+ run = client.actor("deepmine/google-maps-scraper").call(run_input=run_input)
```

<!-- price-sync: ignore -->
| Job | You use today | Preternix Actor | Starter | Business | Cheaper |
| --- | --- | --- | ---: | ---: | ---: |
| Google Maps places | `compass/crawler-google-places` | [`deepmine/google-maps-scraper`](https://apify.com/deepmine/google-maps-scraper) | $3.00 to **$0.07** | $1.50 to **$0.05** | **30x** |
| Google Maps reviews | `compass/Google-Maps-Reviews-Scraper` | [`deepmine/google-maps-reviews-scraper`](https://apify.com/deepmine/google-maps-reviews-scraper) | $0.45 to **$0.035** | $0.30 to **$0.025** | **12x** |
| Places with checked emails | `lukaskrivka/google-maps-with-contact-details` | [`deepmine/google-maps-email-extractor`](https://apify.com/deepmine/google-maps-email-extractor) | $4.00 to **$0.35** | $2.10 to **$0.19** | **10x** |
| Place photos | `solidcode/google-maps-photos-scraper` | [`deepmine/google-maps-photos-scraper`](https://apify.com/deepmine/google-maps-photos-scraper) | $1.80 to **$0.12** | $1.40 to **$0.09** | **15x** |
| Known places by ID | `beatanalytics/google-maps-place-details-scraper` | [`deepmine/google-maps-place-details-scraper`](https://apify.com/deepmine/google-maps-place-details-scraper) | $2.00 to **$0.22** | $1.50 to **$0.22** | **6x** |

USD per 1,000 results, Apify Store list prices checked December 24, 2026. "Cheaper" is the smallest gap over the Free, Starter, Scale and Business plans, rounded down. Start fees and add-ons of the other Actors are left out.

**Input mapping, first row:** `searchStringsArray`, `locationQuery`, `maxCrawledPlacesPerSearch`, `startUrls`, `placeIds` and `maxReviews` keep their names. Website emails, phones, social links and every filter are in the price. Not offered: named employee leads and AI competitor analysis.

What you pay on each plan, with a $0 start fee:

| Preternix price per 1,000 | Free | Starter | Scale | Business |
| --- | ---: | ---: | ---: | ---: |
| `deepmine/google-maps-scraper` (places) | $0.07 | $0.07 | $0.06 | $0.05 |
| `deepmine/google-maps-reviews-scraper` (reviews) | $0.035 | $0.035 | $0.03 | $0.025 |
| `deepmine/google-maps-email-extractor` (places) | $0.35 | $0.35 | $0.29 | $0.19 |
| `deepmine/google-maps-photos-scraper` (photos and videos) | $0.12 | $0.12 | $0.10 | $0.09 |
| `deepmine/google-maps-place-details-scraper` (places) | $0.22 | $0.22 | $0.22 | $0.22 |

You need an Apify account and token to run the Actors. The other rows can use different field names, so check the [input guides](migrations/README.md) before you switch them.

**Ready to import:** [n8n](https://github.com/Preternix/apify-n8n-templates/blob/main/drop-in/n8n/google-maps.json), [Make](https://github.com/Preternix/apify-n8n-templates/blob/main/drop-in/make/google-maps.json) and [MCP](https://github.com/Preternix/apify-n8n-templates/blob/main/drop-in/mcp/google-maps.json) files for this job, the [switch guide](https://preternix.com/switch/google-maps/) on [preternix.com](https://preternix.com), or [all templates](https://preternix.com/templates/).

Find local businesses, build B2B lead lists with checked emails, track competitors and popular times, and monitor reviews and owner replies. This MIT-licensed kit includes switch guides from other Google Maps Actors, Apify quickstarts in Python and Node.js, n8n imports, MCP configs for AI agents, and offline input converters.

- [Choose an Actor](#choose-an-actor)
- [Switch from another Google Maps Actor](#switch-from-another-google-maps-actor)
- [Run a small query](#run-a-small-query)
- [Import an n8n workflow](#import-an-n8n-workflow)
- [Connect an AI assistant with MCP](#connect-an-ai-assistant-with-mcp)
- [Keep review citations in LangChain](#keep-review-citations-in-langchain)

> **Running 100k+ rows a month?** Email [enterprise@preternix.com](mailto:enterprise@preternix.com) for a free 1,000-row side-by-side test and a Business plan cost projection.

### Switch from other Compass Actors in 10 seconds

Change the Actor ID the same way. The last column says what happens to a saved input.

<!-- price-sync: ignore -->
| Job | You use today | Change to | Starter | Business | Cheaper | Your input |
| --- | --- | --- | ---: | ---: | ---: | --- |
| Places, Maps Extractor | `compass/google-maps-extractor` | [`deepmine/google-maps-scraper`](https://apify.com/deepmine/google-maps-scraper) | $4.00 to **$0.07** | $2.10 to **$0.05** | **42x** | The same search, location and filter names |

USD per 1,000 results, Apify Store list prices checked December 24, 2026. "Cheaper" is the smallest gap over the Free, Starter, Scale and Business plans, rounded down. Start fees and add-ons of the other Actors are left out. Compare a small run with the columns your code reads before you move a schedule.

## Copy-paste quickstart

Each snippet runs [Google Maps Scraper](https://apify.com/deepmine/google-maps-scraper) by its permanent Actor ID, `tCSAxbHnQ5BBxJOFK`, which stays the same even if the Actor is renamed. `maxTotalChargeUsd` stops the run at $0.05, well above what this small test costs at the price above.

Copy your `APIFY_TOKEN` from the [Apify integrations settings](https://console.apify.com/settings/integrations) first.

**Python** (`pip install "apify-client>=2.5"`)

```python
import os
from decimal import Decimal

from apify_client import ApifyClient

client = ApifyClient(os.environ["APIFY_TOKEN"])
run = client.actor("tCSAxbHnQ5BBxJOFK").call(  # Google Maps Scraper
    run_input={
        "searchStringsArray": ["coffee shops"],
        "locationQuery": "Austin, TX",
        "maxCrawledPlacesPerSearch": 10,
    },
    max_total_charge_usd=Decimal("0.05"),
)
if not isinstance(run, dict):  # apify-client 3 returns an object
    run = {"defaultDatasetId": run.default_dataset_id}
for item in client.dataset(run["defaultDatasetId"]).iterate_items():
    print(item)
```

**Node.js or TypeScript** (`npm install apify-client`, save as `quickstart.mjs` or `quickstart.mts`)

```typescript
import { ApifyClient } from 'apify-client';

const client = new ApifyClient({ token: process.env.APIFY_TOKEN });
const run = await client.actor('tCSAxbHnQ5BBxJOFK').call( // Google Maps Scraper
  {
    searchStringsArray: ['coffee shops'],
    locationQuery: 'Austin, TX',
    maxCrawledPlacesPerSearch: 10,
  },
  { maxTotalChargeUsd: 0.05 },
);
const { items } = await client.dataset(run.defaultDatasetId).listItems();
console.log(items);
```

**cURL** (waits for the run, then prints the dataset as JSON)

```bash
curl -sS -X POST "https://api.apify.com/v2/acts/tCSAxbHnQ5BBxJOFK/run-sync-get-dataset-items?maxTotalChargeUsd=0.05" \
  -H "Authorization: Bearer $APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"searchStringsArray":["coffee shops"],"locationQuery":"Austin, TX","maxCrawledPlacesPerSearch":10}'
```

**n8n** (copy the block, click the canvas, press Ctrl+V)

```json
{
  "nodes": [
    {
      "parameters": {
        "method": "POST",
        "url": "https://api.apify.com/v2/acts/tCSAxbHnQ5BBxJOFK/run-sync-get-dataset-items?maxTotalChargeUsd=0.05",
        "authentication": "genericCredentialType",
        "genericAuthType": "httpBearerAuth",
        "sendBody": true,
        "specifyBody": "json",
        "jsonBody": "{\"searchStringsArray\":[\"coffee shops\"],\"locationQuery\":\"Austin, TX\",\"maxCrawledPlacesPerSearch\":10}",
        "options": {
          "timeout": 310000
        }
      },
      "id": "57b65b78-d890-5f49-ab08-9c5c608d3f02",
      "name": "Google Maps Scraper",
      "type": "n8n-nodes-base.httpRequest",
      "typeVersion": 4.2,
      "position": [
        0,
        0
      ]
    }
  ],
  "connections": {}
}
```

Open the node and create a **Bearer Auth** credential with your Apify token. Every result row becomes one n8n item.

**Make** (add the **HTTP** app, module **Make a request**)

| Setting | Value |
| --- | --- |
| URL | `https://api.apify.com/v2/acts/tCSAxbHnQ5BBxJOFK/run-sync-get-dataset-items?maxTotalChargeUsd=0.05` |
| Method | `POST` |
| Header | Name `Authorization`, value `Bearer YOUR_APIFY_TOKEN` |
| Body type | `Raw`, content type `JSON (application/json)` |
| Request content | `{"searchStringsArray":["coffee shops"],"locationQuery":"Austin, TX","maxCrawledPlacesPerSearch":10}` |
| Parse response | `Yes` |
| Timeout | `300` |

Add an **Iterator** on `Data` to get one bundle per row. The n8n node and the Make module wait up to 5 minutes. For longer runs, start the run with `/runs` and read its dataset when it has finished.

**Claude, Cursor and other MCP clients** (sign in to Apify when asked)

```json
{
  "mcpServers": {
    "apify-google-maps-scraper": {
      "type": "http",
      "url": "https://mcp.apify.com/?tools=call-actor,deepmine/google-maps-scraper"
    }
  }
}
```

`call-actor` is the tool that accepts a spend cap, so ask your assistant to cap the run at $0.05.

Ready inputs in [examples/presets](examples/presets), each checked against the Actor's input schema on December 24, 2026:

- [`quickstart.json`](examples/presets/quickstart.json): the input above, 10 coffee shops in Austin.
- [`dentist-leads-with-email.json`](examples/presets/dentist-leads-with-email.json): up to 50 Chicago dentists that publish an email address.
- [`restaurant-reviews.json`](examples/presets/restaurant-reviews.json): 10 Boston restaurants with their 15 newest reviews each.

The same ID is on the Actor's **API** tab in Apify Console. The name `deepmine/google-maps-scraper` works too (`deepmine~google-maps-scraper` in REST URLs).

## Choose an Actor

| Actor and input schema | Use it for | Key inputs |
| --- | --- | --- |
| [Google Maps Scraper](https://apify.com/deepmine/google-maps-scraper/input-schema) | General place search with optional website contacts, reviews, and photos; set `scrapeContacts: false` for place data only | `searchStringsArray`, `locationQuery`, `startUrls`, `scrapeContacts` |
| [Google Maps Scraper](https://apify.com/deepmine/google-maps-scraper/input-schema) | Keep businesses with a website, phone, or public email | `website: "withWebsite"`, `onlyWithPhone`, `onlyWithEmail` |
| [Google Maps Email Extractor](https://apify.com/deepmine/google-maps-email-extractor/input-schema) | Find website emails and optionally check syntax and mail servers | `scrapeContacts`, `verifyEmails` |
| [Google Maps Scraper](https://apify.com/deepmine/google-maps-scraper/input-schema) | Find businesses without a listed website | `searchStringsArray`, `locationQuery`, `website: "withoutWebsite"`, `onlyWithPhone` |
| [Google Maps Place Details Scraper](https://apify.com/deepmine/google-maps-place-details-scraper/input-schema) | Look up known places and request extra place details | `placeIds`, `startUrls`, `maxReviews`, `maxImages` |
| [Google Maps Scraper](https://apify.com/deepmine/google-maps-scraper/input-schema) | Find businesses with an Instagram profile and its follower count | `searchStringsArray`, `locationQuery`, `enrichSocialProfiles` |
| [Google Maps Photos Scraper](https://apify.com/deepmine/google-maps-photos-scraper/input-schema) | Export place photos and videos | `startUrls`, `maxPhotosPerPlace`, `photoCategories` |
| [Google Reviews Scraper](https://apify.com/deepmine/google-reviews-scraper/input-schema) | Read Google reviews by publication date | `startUrls`, `reviewsStartDate`, `reviewsSort`, `personalData` |
| [Google Maps Reviews Scraper](https://apify.com/deepmine/google-maps-reviews-scraper/input-schema) | Read reviews and owner replies with reply dates; date filters count posting or editing | `startUrls`, `reviewsStartDate`, `reviewsEndDate` |
| [Google Maps Reviews Scraper](https://apify.com/deepmine/google-maps-reviews-scraper/input-schema) | Search reviews for a specific phrase or topic | `startUrls`, `reviewsFilterString` |
| [Google Maps Reviews Scraper](https://apify.com/deepmine/google-maps-reviews-scraper/input-schema) | Read the lowest-rated reviews first | `startUrls`, `reviewsSort: "lowestRanking"`, `reviewsStartDate` |

Google Maps Scraper includes website contacts in its per-place price. Google Maps Email Extractor includes syntax and mail-server checks when you enable them. See the [Places pricing comparison](migrations/from-compass-places.md#price-per-1000-places) and [Reviews pricing comparison](migrations/from-compass-reviews.md#price-per-1000-review-rows).

The [Google Maps Crawler](https://apify.com/deepmine/google-maps-crawler/input-schema), [Maps Scraper](https://apify.com/deepmine/maps-scraper/input-schema), and [Contact Details Scraper](https://apify.com/deepmine/google-maps-contact-details-scraper/input-schema) listings also use the general Maps input fields. Check the pricing of the listing you call.

## Switch from another Google Maps Actor

Each guide shows the Actor ID change in Python, Node.js, cURL, and n8n, the input fields that carry over, and published prices checked December 24, 2026.

| Switching from | Guide |
| --- | --- |
| `compass/crawler-google-places` | [Change one line; contacts, filters, and reviews included](migrations/switch-from-compass-crawler-google-places.md) |
| `compass/Google-Maps-Reviews-Scraper` | [Switch review exports and keep owner reply dates](migrations/switch-from-compass-google-maps-reviews-scraper.md) |
| `lukaskrivka/google-maps-with-contact-details` | [Change one line; contacts included](migrations/switch-from-lukaskrivka-google-maps-with-contact-details.md) |
| `scraperlink/google-maps-scraper` | [Change the Actor ID and convert the input; popular times and reviews included](migrations/switch-from-scraperlink-google-maps-scraper.md) |
| `kaix/google-maps-places-scraper` | [Change the Actor ID and convert the input; reviews in the same row](migrations/switch-from-kaix-google-maps-places-scraper.md) |

The [migration index](migrations/README.md) lists the offline converters for saved inputs.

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

1. Choose **Import from File** in a recent n8n release and select a template below. Every template is inactive on import.
2. Create an n8n **Bearer Auth** credential for Apify and select it on **Start Actor**, **Get Run Status**, and **Read Dataset**. Edit the sample input in **Start Actor**. Each run caps Actor event charges at $0.10.
3. Configure the destination. Use a test sheet, webhook, or Slack channel for the first execution. A manual test can start a billable Actor run and write to enabled destinations.
4. Activate when ready. Schedules use UTC.

| Workflow | Actor | Schedule | Destination |
| --- | --- | --- | --- |
| [B2B lead pipeline](n8n/google-maps-b2b-lead-pipeline.json) | Google Maps Email Extractor | Mondays 09:00 | Google Sheets, then HubSpot (optional) |
| [Review and owner reply monitor](n8n/google-maps-review-reply-monitor.json) | Google Maps Reviews Scraper | Every 3 hours | Slack, with an optional email copy |
| [Competitor and popular times tracker](n8n/google-maps-competitor-popular-times.json) | Google Maps Scraper | Mondays 07:00 | Google Sheets and a Slack digest |
| [No-website lead finder](n8n/google-maps-no-website-leads.json) | Google Maps Scraper | Mondays 08:00 | Google Sheets |
| [Local leads to Sheets and CRM](n8n/google-maps-local-leads-sheets-crm.json) | Google Maps Email Extractor | Daily 09:00 | Google Sheets, then a webhook (optional) |
| [Low-star review alerts](n8n/google-reviews-reputation-alerts-slack.json) | Google Reviews Scraper | Every 15 minutes | Slack |

The Google Sheets nodes update rows by the first column below and write values as raw text. Create the named tab and paste the tab-separated headers into cell A1; a missing column stops the node instead of dropping data.

### B2B lead pipeline

Searches a business type in an area, reads each website, and keeps places with at least one email that was found on the website and passed the syntax and mail-server check. It prefers an address on the business's own domain. Edit `searchStringsArray`, `locationQuery`, and `maxCrawledPlacesPerSearch` in **Start Actor**.

Select a Google Sheets credential and spreadsheet ID in **Upsert Leads in Google Sheets**, on a tab named `B2B Leads`:

```text
place_id	business_name	category	email	email_check	other_emails	phone	website	rating	reviews	address	city	state	postal_code	country	linkedin	facebook	instagram	unclaimed_profile	search	maps_url
```

To create or update HubSpot contacts, create a HubSpot private app with the `crm.objects.contacts.write` scope, store its token in a second n8n **Bearer Auth** credential, select it on **Upsert Contacts in HubSpot**, and enable that node. It sends up to 100 contacts per run to HubSpot's batch upsert and matches existing contacts by email, so weekly runs update instead of duplicating. A passing check means the address is well formed and its domain accepts mail; it does not prove that a person reads the mailbox.

### Review and owner reply monitor

Reads the newest reviews of your locations from the past 14 days and posts one Slack message when something changed:

- a new review of 2 stars or lower, with whether the owner has replied,
- a low-star review still without an owner reply 48 hours after it was posted,
- an owner reply to a review it alerted on, with the hours from review to reply when Google provides `responseFromOwnerDate`.

Set your Google Maps links in **Start Actor**. Select a Slack OAuth2 credential and channel ID in **Send Review Alerts to Slack**. To also email the digest, select an SMTP credential, set the addresses in **Email a Copy**, and enable it. Change `MAX_STARS` and `REPLY_HOURS` at the top of **Track Reviews and Owner Replies**. The workflow remembers what it reported for 30 days, but only after Slack confirms the post in an active workflow; manual tests don't save that history. Run one execution at a time.

### Competitor and popular times tracker

Takes a weekly snapshot of the top places for a search in each of your markets: rank, rating, review count, the busiest hour of the week from Google's popular times, live busyness, and open or closed status. From the second run on, it adds the reviews gained and the rating change since the last snapshot. Edit `searchStringsArray` and `locations` in **Start Actor**; each search term runs in each location.

Select a Google Sheets credential and spreadsheet ID in **Upsert Snapshot in Google Sheets**, on a tab named `Competitors`, and a Slack channel in **Send Snapshot to Slack**:

```text
snapshot_key	snapshot_date	market	rank	place_id	business_name	category	rating	rating_change	reviews	new_reviews	price_level	busiest_day	busiest_hour	busiest_percent	live_busyness	live_text	status	maps_url
```

Busiest hours are in each place's local time. Live busyness is empty when Google shows no live data.

### No-website lead finder

Finds businesses with no website listed on Google Maps, keeps those with a phone number, and ranks them for outreach by web design and local SEO agencies. A lead scores higher with 10 or more reviews, a rating of 4 or more, an unclaimed Google profile, or fewer than 10 photos, and the `pitch` column says which apply. Each place is delivered once every 60 days. Edit the trades and area in **Start Actor**.

Select a Google Sheets credential and spreadsheet ID in **Upsert Leads in Google Sheets**, on a tab named `No Website`:

```text
place_id	business_name	category	phone	rating	reviews	photos	unclaimed_profile	pitch	lead_score	address	city	state	search	maps_url	found_on
```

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

Start with the [four-tool MCP guide](mcp/README.md): ready-to-copy configs for Claude Desktop, Cursor, and Claude Code with places, reviews, emails, and photos, agent rules, empty-result handling, and [prompt examples](mcp/agent-prompts.md).

For every specialist Actor in one server, merge the entry from [mcp/server.json](mcp/server.json) into a client that supports remote HTTP MCP and Apify OAuth. For Claude Code, put the entry in `.mcp.json` and connect it with `/mcp`. A long tool list makes it harder for an agent to pick the right Actor, so prefer the four-tool config unless you need a specialist.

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

These checks run without credentials and never start an Actor. They validate the examples, switch guides, MCP prompts, and converter outputs against the checked-in schema contracts, run each n8n template's code on sample rows with every field the Actors write, check that templates read only fields the Actors write, and check every Markdown link. Set `MAPS_SNAPSHOT_SCHEMA`, `REVIEWS_SNAPSHOT_SCHEMA`, and `EMAIL_SNAPSHOT_SCHEMA` to paths to current Actor input schema files to compare the contracts directly.

Code in this repository is [MIT licensed](LICENSE). Review your source and destination terms before collecting or using business contact or review data.
