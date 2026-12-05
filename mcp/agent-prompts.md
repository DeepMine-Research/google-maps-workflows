# Google Maps Prompts for MCP Agents

Use these with the [four-tool MCP config](README.md#connect-a-client) in Claude, Cursor, or another MCP client. Paste the [agent rules](README.md#rules-for-the-agent) first. Replace `PASTE_A_GOOGLE_MAPS_PLACE_URL` before you send a prompt that has it.

## 1. Build a short local lead list

> Use `deepmine/google-maps-scraper` with `{"searchStringsArray":["dentist"],"locationQuery":"Austin, Texas, USA","maxCrawledPlacesPerSearch":20,"website":"withWebsite","skipClosedPlaces":true}`. List each practice with its phone, website, first email in `emails`, and Google Maps `url`. Mark places with no email instead of guessing one.

## 2. Find emails that pass a mail-server check

> Use `deepmine/google-maps-email-extractor` with `{"searchStringsArray":["accounting firm"],"locationQuery":"Denver, Colorado, USA","maxCrawledPlacesPerSearch":20,"verifyEmails":true}`. Keep only emails whose `emailChecks` entry has `valid` set to true. Say how many places had no email on their website.

## 3. Summarize recent complaints

> Use `deepmine/google-maps-reviews-scraper` with `{"startUrls":[{"url":"PASTE_A_GOOGLE_MAPS_PLACE_URL"}],"maxReviews":30,"reviewsSort":"newest","reviewsStartDate":"3 months","personalData":false}`. Group the 1- to 3-star reviews into recurring themes and cite one `reviewUrl` per theme.

## 4. Measure owner response time

> Use `deepmine/google-maps-reviews-scraper` with `{"startUrls":[{"url":"PASTE_A_GOOGLE_MAPS_PLACE_URL"}],"maxReviews":50,"reviewsSort":"newest","personalData":false}`. For reviews with both `publishedAtDate` and `responseFromOwnerDate`, report the median hours to reply and how many low-star reviews have no `responseFromOwnerText`.

## 5. Compare competitors in one area

> Use `deepmine/google-maps-scraper` with `{"searchStringsArray":["coffee shop"],"locationQuery":"Portland, Oregon, USA","maxCrawledPlacesPerSearch":15,"scrapeContacts":false,"maxImages":0}`. Rank the places by `totalScore` and `reviewsCount`, and name each one's busiest hour from `popularTimesHistogram`.

## 6. Find businesses that need a website

> Use `deepmine/google-maps-scraper` with `{"searchStringsArray":["plumber"],"locationQuery":"Tulsa, Oklahoma, USA","maxCrawledPlacesPerSearch":20,"website":"withoutWebsite","scrapeContacts":false,"skipClosedPlaces":true}`. List each business with its phone, rating, review count, and whether `claimThisBusiness` is true.

## 7. Look up a known place

> Use `deepmine/google-maps-scraper` with `{"startUrls":[{"url":"PASTE_A_GOOGLE_MAPS_PLACE_URL"}],"scrapeContacts":true,"maxImages":0}`. Give the opening hours, the rating breakdown in `reviewsDistribution`, and every contact channel found on the website.

## 8. Collect menu photos

> Use `deepmine/google-maps-photos-scraper` with `{"startUrls":[{"url":"PASTE_A_GOOGLE_MAPS_PLACE_URL"}],"photoCategories":["menu"],"maxPhotosPerPlace":10,"imageSize":"large"}`. Return the image links with their upload dates. If the place has no menu photos, say so.
