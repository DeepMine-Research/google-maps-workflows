"""Run a small Places or Reviews query and print its dataset as JSON Lines."""

import argparse
import json
import os
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ACTORS = {"places": "google-maps-scraper", "reviews": "google-reviews-scraper"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", choices=ACTORS)
    args = parser.parse_args()
    token = os.environ.get("APIFY_TOKEN")
    if not token:
        parser.error("Set APIFY_TOKEN in your environment.")
    body = Path(__file__).with_name(f"{args.kind}-input.json").read_bytes()
    slug = ACTORS[args.kind]
    url = (
        f"https://api.apify.com/v2/acts/deepmine~{slug}/run-sync-get-dataset-items"
        "?maxTotalChargeUsd=0.10&timeout=240&limit=100"
    )
    request = Request(url, data=body, headers={"Content-Type": "application/json"})
    request.add_unredirected_header("Authorization", f"Bearer {token}")
    try:
        with urlopen(request, timeout=290) as response:
            rows = json.load(response)
    except HTTPError as error:
        parser.exit(1, f"Apify returned HTTP {error.code}. Check the run in Apify Console.\n")
    except (URLError, TimeoutError, ValueError):
        parser.exit(1, "Could not read the dataset. Check Apify Console before retrying.\n")
    if not isinstance(rows, list):
        parser.exit(1, "Expected an Apify dataset array.\n")
    for row in rows:
        print(json.dumps(row, ensure_ascii=False))


if __name__ == "__main__":
    main()
