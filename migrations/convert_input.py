#!/usr/bin/env python3
"""Convert a supported Compass input offline. See migrations/README.md."""

import argparse
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROFILES = json.loads((HERE / "profiles.json").read_text(encoding="utf-8"))
CONTRACTS = json.loads((HERE / "actor-input-contracts.json").read_text(encoding="utf-8"))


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
        raise ValueError("Select places or reviews and supply a JSON object.")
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


def reject_constant(_value):
    raise ValueError("Input is not valid JSON.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", choices=tuple(PROFILES))
    parser.add_argument("input", nargs="?", default="-", help="JSON file or - for stdin")
    args = parser.parse_args()
    try:
        raw = sys.stdin.read() if args.input == "-" else Path(args.input).read_text(encoding="utf-8")
        output = convert(args.source, json.loads(raw, parse_constant=reject_constant))
    except (json.JSONDecodeError, UnicodeError):
        parser.exit(2, "Conversion failed: Input is not valid UTF-8 JSON.\n")
    except (OSError, ValueError) as exc:
        parser.exit(2, f"Conversion failed: {exc}\n")
    print(json.dumps(output, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
