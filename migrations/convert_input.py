#!/usr/bin/env python3
"""Convert a supported Compass input offline. See migrations/README.md."""

import argparse
import json
import math
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROFILES = json.loads((HERE / "profiles.json").read_text(encoding="utf-8"))
CONTRACTS = json.loads((HERE / "actor-input-contracts.json").read_text(encoding="utf-8"))
API_ONLY = json.loads((HERE / "api-only-input-keys.json").read_text(encoding="utf-8"))


def is_inactive(value, default):
    if type(value) is not type(default):
        return False
    if isinstance(default, dict):
        return all(key in default and is_inactive(v, default[key]) for key, v in value.items())
    return value == default


def validate(key, value, spec):
    checks = {
        "string": lambda: isinstance(value, str),
        "boolean": lambda: isinstance(value, bool),
        "integer": lambda: (
            type(value) in (int, float)
            and -9007199254740991 <= value <= 9007199254740991
            and int(value) == value
            and spec.get("minimum", -9007199254740991) <= value
            and value <= spec.get("maximum", 9007199254740991)
        ),
        "array": lambda: isinstance(value, list),
        "object": lambda: isinstance(value, dict),
    }
    if not checks[spec["type"]]() or ("enum" in spec and value not in spec["enum"]):
        raise ValueError(f"Invalid value for {key}; check the destination input schema.")
    if spec["type"] == "array":
        if key == "startUrls":
            valid = all(
                isinstance(item, dict) and item.keys() == {"url"}
                and isinstance(item["url"], str) and re.fullmatch(r"https://[^\s]+", item["url"])
                for item in value
            )
        else:
            valid = all(isinstance(item, str) and item.strip() for item in value)
        if not valid:
            raise ValueError(f"Invalid entries in {key}; use HTTPS URL objects or nonblank strings as documented.")


def convert(source, data):
    """Return a new Actor input dict or raise ValueError if review is needed."""
    if not isinstance(source, str) or source not in PROFILES or not isinstance(data, dict):
        raise ValueError("Select places, reviews, scraperlink, or kaix and supply a JSON object.")
    if source in RIVALS:
        return RIVALS[source](data, [])
    profile = PROFILES[source]
    contract = CONTRACTS[profile["target"]]
    output = dict(profile["defaults"])
    for key, value in data.items():
        if key in profile["copy"]:
            validate(key, value, contract[key])
            if source == "reviews" and key == "maxReviews" and value == 0:
                raise ValueError("Compass Reviews maxReviews must be at least 1.")
            output[key] = int(value) if contract[key]["type"] == "integer" else value
        elif key not in profile["inactive"] or not is_inactive(value, profile["inactive"][key]):
            raise ValueError(f"No automatic mapping for {key}; review the migration guide.")

    if source == "places":
        terms = output.get("searchStringsArray", [])
        ids = [term.removeprefix("place_id:").strip() for term in terms if term.startswith("place_id:")]
        if ids:
            validate("placeIds", ids, contract["placeIds"])
            output["placeIds"] = list(dict.fromkeys([*output.get("placeIds", []), *ids]))
            remaining = [term for term in terms if not term.startswith("place_id:")]
            if remaining:
                output["searchStringsArray"] = remaining
            else:
                del output["searchStringsArray"]
        if output.get("searchStringsArray") and (output.get("startUrls") or output.get("placeIds")):
            raise ValueError("Split keyword searches and direct URLs or IDs into separate inputs.")
        has_search = output.get("searchStringsArray")
    else:
        has_search = False
    if not (has_search or output.get("startUrls") or output.get("placeIds")):
        raise ValueError("Supply at least one search term (Places), URL, or place ID.")
    return output


STARS = {2: "two", 2.5: "twoAndHalf", 3: "three", 3.5: "threeAndHalf", 4: "four", 4.5: "fourAndHalf"}
REVIEW_SORTS = {"most_relevant": "mostRelevant", "newest": "newest", "highest_rating": "highestRanking",
                "lowest_rating": "lowestRanking"}
WEBSITE = {"all": "allPlaces", "withWebsite": "withWebsite", "withoutWebsite": "withoutWebsite"}
TITLE_MATCH = {"all": "all", "contains": "only_includes", "exact": "only_exact"}
MAX_IMAGES = 100


def blank(value):
    return value is None or value == "" or value == [] or value == {}


def get(data, key, default):
    """The saved value, or the source Actor's default when the key is missing or null."""
    return default if data.get(key) is None else data[key]


def one(key, value):
    need(isinstance(value, str), f"{key} must be text.")
    return value.strip()


def need(condition, message):
    if not condition:
        raise ValueError(message)


def text_list(key, value):
    """A string or a list of nonblank strings, trimmed, each once."""
    items = [value] if isinstance(value, str) else value
    need(isinstance(items, list) and all(isinstance(item, str) for item in items), f"Invalid value for {key}.")
    return list(dict.fromkeys(item.strip() for item in items if item.strip()))


def whole(key, value, minimum):
    need(type(value) in (int, float) and math.isfinite(value) and int(value) == value and value >= minimum,
         f"{key} must be a whole number of at least {minimum}.")
    return int(value)


def number(key, value):
    need(type(value) in (int, float) and math.isfinite(value), f"{key} must be a number.")
    return value


def switch(key, value):
    need(isinstance(value, bool), f"{key} must be true or false.")
    return value


def country(key, value):
    need(isinstance(value, str) and re.fullmatch(r"[A-Za-z]{2}", value.strip()) is not None,
         f"{key} must be a two-letter country code such as us.")
    return value.strip().lower()


def start_urls(value):
    urls = []
    for item in value if isinstance(value, list) else [value]:
        url = item.get("url") if isinstance(item, dict) else item
        need(isinstance(url, str) and re.fullmatch(r"https://[^\s]+", url.strip()) is not None,
             "Invalid entries in startUrls; use HTTPS Google Maps links.")
        urls.append(url.strip())
    return [{"url": url} for url in dict.fromkeys(urls)]


def point(lat, lng, radius_km):
    need(type(lat) in (int, float) and type(lng) in (int, float) and -90 <= lat <= 90 and -180 <= lng <= 180,
         "latitude and longitude must both be set to coordinates.")
    area = {"type": "Point", "coordinates": [lng, lat]}
    if radius_km is not None:
        need(radius_km > 0, "The search radius must be above 0.")
        area["radiusKm"] = round(radius_km, 3)
    return area


def images(enabled, count, notes, zero_is_all=False):
    if not enabled:
        return 0
    if count == 0 and zero_is_all:
        notes.append(f"maxPhotos 0 means every photo; maxImages is {MAX_IMAGES} at most, so it becomes {MAX_IMAGES}.")
        return MAX_IMAGES
    if count > MAX_IMAGES:
        notes.append(f"maxImages is {MAX_IMAGES} at most; {count} becomes {MAX_IMAGES}.")
    return min(count, MAX_IMAGES)


def refuse_active(data, defaults):
    for key, default in defaults.items():
        if key in data and not blank(data[key]) and data[key] != default:
            raise ValueError(f"No automatic mapping for {key}; review the migration guide.")


def finish(output, data, handled):
    unknown = [key for key in data if key not in handled]
    if unknown:
        raise ValueError(f"No automatic mapping for {unknown[0]}; review the migration guide.")
    has_direct = output.get("startUrls") or output.get("placeIds")
    if output.get("searchStringsArray") and has_direct:
        raise ValueError("Split keyword searches and direct URLs or IDs into separate inputs.")
    need(output.get("searchStringsArray") or has_direct, "Supply at least one search term, URL, or place ID.")
    if not output.get("searchStringsArray"):
        for key in ("locationQuery", "locations", "maxCrawledPlacesPerSearch", "customGeolocation"):
            output.pop(key, None)
    for key, value in output.items():
        spec = CONTRACTS["google-maps-scraper"].get(key) or API_ONLY["google-maps-scraper"][key]
        validate(key, value, spec)
    return output


def from_scraperlink(data, notes):
    out = {}
    terms = text_list("query", get(data, "query", []))
    if terms:
        out["searchStringsArray"] = terms
    # ScraperLink reads location only when locations is empty.
    places = text_list("locations", get(data, "locations", [])) or text_list("location", get(data, "location", ""))
    if len(places) == 1:
        out["locationQuery"] = places[0]
    elif places:
        out["locations"] = places
        notes.append("Each search term runs in each location; locations is read from API input.")
    out["maxCrawledPlacesPerSearch"] = whole("num", get(data, "num", 200), 1)
    if not blank(data.get("gl")):
        out["countryCode"] = country("gl", data["gl"])
    # ScraperLink ignores hl when languages is set.
    languages = text_list("languages", get(data, "languages", []))
    need(len(languages) <= 1, "Run one input per language; the destination reads one.")
    if languages:
        out["language"] = languages[0]
    elif not blank(data.get("hl")) and one("hl", data["hl"]):
        out["language"] = one("hl", data["hl"])
    if not blank(data.get("placeIds")):
        out["placeIds"] = text_list("placeIds", data["placeIds"])
    if not blank(data.get("startUrls")):
        out["startUrls"] = start_urls(data["startUrls"])
    if data.get("skipClosedPlaces") is not None:
        out["skipClosedPlaces"] = switch("skipClosedPlaces", data["skipClosedPlaces"])
    out["scrapeContacts"] = False
    out["maxImages"] = images(switch("includeImages", get(data, "includeImages", False)),
                              whole("maxImages", get(data, "maxImages", 20), 0), notes)
    if switch("reviews", get(data, "reviews", False)):
        out["maxReviews"] = whole("maxReviews", get(data, "maxReviews", 10), 0)
        sort = get(data, "reviewsSort", "most_relevant")
        need(sort in REVIEW_SORTS, "Invalid value for reviewsSort.")
        out["reviewsSort"] = REVIEW_SORTS[sort]
    else:
        out["maxReviews"] = 0
    if any(data.get(key) is not None for key in ("latitude", "longitude", "radiusKm")):
        need(blank(data.get("customGeolocation")), "Use either latitude and longitude or customGeolocation.")
        radius = data.get("radiusKm")
        out["customGeolocation"] = point(data.get("latitude"), data.get("longitude"),
                                         None if radius is None else number("radiusKm", radius))
    refuse_active(data, {"customGeolocation": None, "boundingBox": None, "polygon": None, "resumeState": None,
                         "includeImageAuthors": False, "geoStrictMatch": True, "keepUnverifiedLocations": True,
                         "skipPlacesNotMatchingSearch": False})
    for key in ("placeDetails", "popularTimes"):
        if data.get(key) is True:
            notes.append(f"{key} is included in every place row.")
    if not blank(data.get("fields")):
        notes.append("fields is not needed: every row has all output fields.")
    handled = {"query", "location", "locations", "num", "gl", "hl", "languages", "placeIds", "startUrls",
               "skipClosedPlaces", "includeImages", "maxImages", "reviews", "maxReviews", "reviewsSort", "latitude",
               "longitude", "radiusKm", "customGeolocation", "boundingBox", "polygon", "resumeState",
               "includeImageAuthors", "geoStrictMatch", "keepUnverifiedLocations", "skipPlacesNotMatchingSearch",
               "placeDetails", "popularTimes", "fields", "gridSpacingKm", "searchWorkers"}
    return finish(out, data, handled)


def from_kaix(data, notes):
    out = {}
    terms = text_list("query", get(data, "query", "")) + text_list("searchTerms", get(data, "searchTerms", []))
    if terms:
        out["searchStringsArray"] = list(dict.fromkeys(terms))
    if not blank(data.get("location")) and one("location", data["location"]):
        out["locationQuery"] = one("location", data["location"])
    limit = whole("maxResults", get(data, "maxResults", 20), 0)
    if limit:
        out["maxCrawledPlacesPerSearch"] = limit
    else:
        notes.append("maxResults 0 means no limit; maxCrawledPlacesPerSearch is left out.")
    if data.get("minRating") is not None:
        rating = data["minRating"]
        if isinstance(rating, str):
            need(re.fullmatch(r"\d(?:\.\d+)?", rating.strip()) is not None, "minRating must be a number.")
            rating = float(rating)
        need(number("minRating", rating) in STARS, "minRating maps only from 2, 2.5, 3, 3.5, 4 or 4.5.")
        out["placeMinimumStars"] = STARS[rating]
    if data.get("skipClosedPlaces") is not None:
        out["skipClosedPlaces"] = switch("skipClosedPlaces", data["skipClosedPlaces"])
    if data.get("websiteFilter") is not None:
        need(data["websiteFilter"] in WEBSITE, "Invalid value for websiteFilter.")
        out["website"] = WEBSITE[data["websiteFilter"]]
    if data.get("titleMatch") is not None:
        need(data["titleMatch"] in TITLE_MATCH, "Invalid value for titleMatch.")
        out["searchMatching"] = TITLE_MATCH[data["titleMatch"]]
    if not blank(data.get("categoryFilters")):
        out["categoryFilterWords"] = text_list("categoryFilters", data["categoryFilters"])
    if not blank(data.get("country")):
        out["countryCode"] = country("country", data["country"])
    for key in ("state", "county", "city", "postalCode", "language"):
        if not blank(data.get(key)) and one(key, data[key]):
            out[key] = one(key, data[key])
    out["maxImages"] = images(switch("includePhotos", get(data, "includePhotos", False)),
                              whole("maxPhotos", get(data, "maxPhotos", 200), 0), notes, zero_is_all=True)
    out["scrapeContacts"] = switch("includeContacts", get(data, "includeContacts", False))
    if not blank(data.get("placeIds")):
        out["placeIds"] = text_list("placeIds", data["placeIds"])
    if not blank(data.get("proxyConfiguration")):
        need(isinstance(data["proxyConfiguration"], dict), "proxyConfiguration must be an object.")
        out["proxyConfiguration"] = data["proxyConfiguration"]
    if data.get("latitude") is not None or data.get("longitude") is not None:
        need(blank(data.get("customGeolocation")), "Use either latitude and longitude or customGeolocation.")
        unit = get(data, "radiusUnit", "km")
        need(unit in ("km", "mi"), "Invalid value for radiusUnit.")
        radius = number("radius", get(data, "radius", 20)) * (1.609344 if unit == "mi" else 1)
        out["customGeolocation"] = point(data.get("latitude"), data.get("longitude"), radius)
    refuse_active(data, {"customGeolocation": None, "companies": None, "includePlacesInside": False,
                         "includeWebResults": False, "openNow": None, "priceLevels": None})
    if data.get("includeRichFields") is True:
        notes.append("includeRichFields is included in every place row.")
    handled = {"query", "searchTerms", "location", "maxResults", "minRating", "skipClosedPlaces", "websiteFilter",
               "titleMatch", "categoryFilters", "country", "state", "county", "city", "postalCode", "language",
               "includePhotos", "maxPhotos", "includeContacts", "placeIds", "proxyConfiguration", "latitude",
               "longitude", "radius", "radiusUnit", "searchType", "customGeolocation", "companies",
               "maxResultsPerCompany", "includePlacesInside", "includeWebResults", "openNow", "priceLevels",
               "includeRichFields"}
    return finish(out, data, handled)


RIVALS = {"scraperlink": from_scraperlink, "kaix": from_kaix}


def convert_with_notes(source, data):
    """Return (Actor input, notes) or raise ValueError if review is needed."""
    if source in RIVALS and isinstance(data, dict):
        notes = []
        return RIVALS[source](data, notes), notes
    return convert(source, data), []


def reject_constant(_value):
    raise ValueError("Input is not valid JSON.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", choices=tuple(PROFILES))
    parser.add_argument("input", nargs="?", default="-", help="JSON file or - for stdin")
    args = parser.parse_args()
    try:
        raw = sys.stdin.read() if args.input == "-" else Path(args.input).read_text(encoding="utf-8")
        output, notes = convert_with_notes(args.source, json.loads(raw, parse_constant=reject_constant))
    except (json.JSONDecodeError, UnicodeError):
        parser.exit(2, "Conversion failed: Input is not valid UTF-8 JSON.\n")
    except (OSError, ValueError) as exc:
        parser.exit(2, f"Conversion failed: {exc}\n")
    for note in notes:
        print(f"Note: {note}", file=sys.stderr)
    print(json.dumps(output, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
