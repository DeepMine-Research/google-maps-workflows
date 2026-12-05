import importlib.util
import json
import os
import re
import subprocess
import sys
import unittest
from pathlib import Path

from examples.langchain_reviews import review_records
from migrations.convert_input import API_ONLY, CONTRACTS, PROFILES, convert

ROOT = Path(__file__).resolve().parents[1]
EXAMPLES = ROOT / "migrations" / "examples"
FIELDS = ("type", "enum", "minimum", "maximum")
SCHEMA_PATHS = {
    "google-maps-scraper": "MAPS_SNAPSHOT_SCHEMA",
    "google-reviews-scraper": "REVIEWS_SNAPSHOT_SCHEMA",
    "google-maps-email-extractor": "EMAIL_SNAPSHOT_SCHEMA",
}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def actor_contract(slug):
    path = os.environ.get(SCHEMA_PATHS.get(slug, ""))
    if not path:
        return CONTRACTS[slug]
    properties = read_json(Path(path))["properties"]
    return {name: {field: spec[field] for field in FIELDS if field in spec} for name, spec in properties.items()}


class Verification(unittest.TestCase):
    def check_schema(self, slug, data):
        # Keys the Actor reads from API input without showing them on its form (see api-only-input-keys.json).
        fields = {**actor_contract(slug), **API_ONLY.get(slug, {})}
        for key, value in data.items():
            with self.subTest(actor=slug, key=key):
                self.assertIn(key, fields)
                spec = fields[key]
                classes = {"string": str, "integer": int, "boolean": bool, "array": list, "object": dict}
                self.assertIs(type(value), classes[spec["type"]])
                if "enum" in spec:
                    self.assertIn(value, spec["enum"])
                if "minimum" in spec:
                    self.assertGreaterEqual(value, spec["minimum"])
                if "maximum" in spec:
                    self.assertLessEqual(value, spec["maximum"])

    def test_snapshots_match_supplied_schemas(self):
        for slug in SCHEMA_PATHS:
            self.assertEqual(CONTRACTS[slug], actor_contract(slug), slug)

    def test_documented_examples_and_cli_output(self):
        for name, slug in (("places", "google-maps-scraper"), ("reviews", "google-reviews-scraper")):
            before = read_json(EXAMPLES / f"compass-{name}.json")
            after = read_json(EXAMPLES / f"deepmine-{name}.json")
            guide = (ROOT / "migrations" / f"from-compass-{name}.md").read_text(encoding="utf-8")
            blocks = [json.loads(block) for block in re.findall(r"```json\n(.*?)\n```", guide, re.S)]
            self.assertEqual(blocks, [before, after])
            self.assertEqual(convert(name, before), after)
            result = subprocess.run(
                [sys.executable, "migrations/convert_input.py", name, "-"],
                cwd=ROOT, input=json.dumps(before), capture_output=True, text=True, check=True,
            )
            self.assertEqual(json.loads(result.stdout), after)
            self.check_schema(slug, after)

    def test_all_converter_fields_are_generated_and_schema_checked(self):
        cases = read_json(ROOT / "tests" / "converter-cases.json")
        for profile, inputs in cases["supported"].items():
            seen = set()
            for entry in inputs:
                output = convert(profile, entry["input"])
                self.assertEqual(output, entry["output"])
                self.check_schema(PROFILES[profile]["target"], output)
                seen.update(output)
            self.assertEqual(seen, set(PROFILES[profile]["copy"]) | set(PROFILES[profile]["defaults"]))

    def test_refuses_unmapped_or_invalid_options(self):
        cases = read_json(ROOT / "tests" / "converter-cases.json")
        for entry in cases["unsupported"]:
            with self.subTest(entry=entry):
                with self.assertRaisesRegex(ValueError, entry["error"]):
                    convert(entry["profile"], entry["input"])

    def test_quickstart_and_workflow_inputs(self):
        for profile in ("places", "reviews"):
            self.check_schema(PROFILES[profile]["target"], read_json(ROOT / "examples" / f"{profile}-input.json"))
        for workflow in sorted((ROOT / "n8n").glob("*.json")):
            node = next(item for item in read_json(workflow)["nodes"] if item["name"] == "Start Actor")
            slug = re.search(r"/deepmine~([^/]+)/", node["parameters"]["url"]).group(1)
            self.check_schema(slug, json.loads(node["parameters"]["jsonBody"]))

    def test_langchain_record_projection(self):
        record = {
            "placeId": "abc",
            "reviewId": "r1",
            "reviewUrl": "https://www.google.com/maps/reviews/123",
            "text": " Slow service ",
            "name": "Reviewer name omitted",
            "stars": 2,
        }
        rows = [record, record, {"reviewId": "r2"}, {**record, "reviewUrl": "https://example.invalid/maps/reviews/999"}]
        projection = list(review_records(rows))
        self.assertEqual(projection, [("Slow service", {
            "source": record["reviewUrl"], "place_id": "abc", "review_id": "r1", "stars": 2,
        })])
        if importlib.util.find_spec("langchain_core"):
            from examples.langchain_reviews import load_documents

            self.assertEqual(load_documents(rows)[0].metadata, projection[0][1])
