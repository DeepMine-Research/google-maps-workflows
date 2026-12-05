"""Checks for the switch guides, rival converters, n8n templates, MCP kit, and Markdown links. No network."""

import ast
import json
import re
import subprocess
import sys
import unittest
from pathlib import Path

from migrations.convert_input import API_ONLY, CONTRACTS, convert_with_notes

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "migrations"
RIVALS = json.loads((MIGRATIONS / "rival-input-schemas.json").read_text(encoding="utf-8"))["actors"]
OUTPUT_FIELDS = json.loads((ROOT / "tests" / "fixtures" / "output-fields.json").read_text(encoding="utf-8"))
CLIS = ([sys.executable, "migrations/convert_input.py"], ["node", "migrations/convert_input.mjs"])

# guide file: (source Actor, destination Actor, converter mode or None for a one-line switch)
GUIDES = {
    "switch-from-compass-crawler-google-places.md": ("compass/crawler-google-places", "google-maps-scraper", None),
    "switch-from-compass-google-maps-reviews-scraper.md": (
        "compass/Google-Maps-Reviews-Scraper", "google-maps-reviews-scraper", None),
    "switch-from-lukaskrivka-google-maps-with-contact-details.md": (
        "lukaskrivka/google-maps-with-contact-details", "google-maps-scraper", None),
    "switch-from-scraperlink-google-maps-scraper.md": ("scraperlink/google-maps-scraper", "google-maps-scraper", "scraperlink"),
    "switch-from-kaix-google-maps-places-scraper.md": ("kaix/google-maps-places-scraper", "google-maps-scraper", "kaix"),
}
TYPES = {"string": str, "boolean": bool, "array": list, "object": dict}


def json_type(value):
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, int):
        return "integer"
    if isinstance(value, float):
        return "number"
    return next(name for name, kind in TYPES.items() if isinstance(value, kind))


def section(text, title):
    match = re.search(r"^## " + re.escape(title) + r"\n(.*?)(?=^## |\Z)", text, re.S | re.M)
    if not match:
        raise AssertionError(f"missing section {title}")
    return match.group(1)


def blocks(text, language):
    return re.findall(r"^```" + language + r"\n(.*?)^```", text, re.S | re.M)


def destination_spec(actor, key):
    return CONTRACTS[actor].get(key) or API_ONLY.get(actor, {}).get(key)


def run(cli, profile, payload):
    return subprocess.run([*cli, profile, "-"], cwd=ROOT, input=json.dumps(payload), capture_output=True, text=True,
                          check=False)


class InputCheck(unittest.TestCase):
    def check_input(self, actor, data):
        for key, value in data.items():
            with self.subTest(actor=actor, key=key):
                spec = destination_spec(actor, key)
                self.assertIsNotNone(spec, f"{actor} does not read {key}")
                self.assertEqual(json_type(value), spec["type"])
                if "enum" in spec:
                    self.assertIn(value, spec["enum"])
                if "minimum" in spec:
                    self.assertGreaterEqual(value, spec["minimum"])
                if "maximum" in spec:
                    self.assertLessEqual(value, spec["maximum"])
                if key == "startUrls":
                    self.assertTrue(all(set(item) == {"url"} for item in value))


class SwitchGuides(InputCheck):
    def test_every_guide_is_listed_and_swaps_the_actor_id(self):
        listed = (MIGRATIONS / "README.md").read_text(encoding="utf-8") + (ROOT / "README.md").read_text(encoding="utf-8")
        self.assertEqual({path.name for path in MIGRATIONS.glob("switch-from-*.md")}, set(GUIDES))
        for name, (source, target, _) in GUIDES.items():
            with self.subTest(guide=name):
                text = (MIGRATIONS / name).read_text(encoding="utf-8")
                self.assertIn(name, listed)
                diffs = blocks(text, "diff")
                self.assertEqual(len(diffs), 3)
                for diff, old, new in zip(diffs, (source, source, source.replace("/", "~")),
                                          (f"deepmine/{target}", f"deepmine/{target}", f"deepmine~{target}")):
                    removed, added = diff.strip().splitlines()
                    self.assertTrue(removed.startswith("- ") and added.startswith("+ "))
                    self.assertIn(old, removed)
                    self.assertEqual(removed.replace(old, new)[1:], added[1:])

    def test_every_source_field_is_covered_by_its_guide(self):
        for name, (source, _, _) in GUIDES.items():
            text = (MIGRATIONS / name).read_text(encoding="utf-8")
            for key in RIVALS[source]:
                with self.subTest(guide=name, key=key):
                    self.assertIn(f"`{key}`", text)

    def test_one_line_inputs_run_as_they_are(self):
        for name, (source, target, mode) in GUIDES.items():
            if mode:
                continue
            with self.subTest(guide=name):
                text = (MIGRATIONS / name).read_text(encoding="utf-8")
                saved = json.loads(blocks(text, "json")[0])
                self.assertTrue(set(saved) <= set(RIVALS[source]), set(saved) - set(RIVALS[source]))
                self.check_input(target, saved)
                python = blocks(text, "python")[0]
                literal = re.search(r"run_input = (\{.*?\n\})", python, re.S).group(1)
                self.assertEqual(ast.literal_eval(literal), saved)
                self.assertIn(f'client.actor("deepmine/{target}")', python)
                curl = blocks(text, "bash")[0]
                self.assertEqual(json.loads(re.search(r"-d '(.*)'", curl).group(1)), saved)
                self.assertIn(f"/acts/deepmine~{target}/", curl)

    def test_fields_that_carry_over_match_the_destination_schema(self):
        for name, (source, target, mode) in GUIDES.items():
            if mode:
                continue
            text = (MIGRATIONS / name).read_text(encoding="utf-8")
            carried = set(re.findall(r"`(\w+)`", section(text, "Input fields that work as they are")))
            checks = section(text, "Check before you switch")
            for key in sorted(carried & set(RIVALS[source])):
                with self.subTest(guide=name, key=key):
                    theirs, ours = RIVALS[source][key], destination_spec(target, key)
                    self.assertIsNotNone(ours, f"{target} does not read {key}")
                    self.assertEqual(theirs["type"], ours["type"])
                    if "enum" in ours:
                        self.assertTrue(set(theirs.get("enum", ["?"])) <= set(ours["enum"]))
                    if "minimum" in ours and theirs.get("minimum", 0) < ours["minimum"]:
                        self.assertIn(f"`{key}`", checks, f"{key} has a stricter minimum; say so")
            ignored = set(RIVALS[source]) - carried
            for key in sorted(ignored):
                with self.subTest(guide=name, ignored=key):
                    self.assertIsNone(CONTRACTS[target].get(key), f"{key} is read; list it as carried over")

    def test_converter_guides_show_the_converter_output(self):
        for name, (source, target, mode) in GUIDES.items():
            if not mode:
                continue
            with self.subTest(guide=name):
                text = (MIGRATIONS / name).read_text(encoding="utf-8")
                before, after = (json.loads(block) for block in blocks(text, "json")[:2])
                self.assertEqual(before, json.loads((MIGRATIONS / "examples" / f"{mode}-places.json").read_text()))
                self.assertEqual(after, json.loads((MIGRATIONS / "examples" / f"deepmine-from-{mode}.json").read_text()))
                self.assertTrue(set(before) <= set(RIVALS[source]))
                self.check_input(target, after)
                for cli in CLIS:
                    result = run(cli, mode, before)
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual(json.loads(result.stdout), after)
                self.assertIn(f"migrations/convert_input.py {mode} ", text)
                self.assertIn(f"migrations/convert_input.mjs {mode} ", text)


class RivalConverters(InputCheck):
    CASES = json.loads((ROOT / "tests" / "rival-converter-cases.json").read_text(encoding="utf-8"))

    def test_supported_inputs_convert_the_same_in_python_and_node(self):
        for case in self.CASES["supported"]:
            with self.subTest(case=case["input"]):
                output, notes = convert_with_notes(case["profile"], case["input"])
                self.assertEqual(output, case["output"])
                self.assertEqual(notes, case["notes"])
                self.check_input("google-maps-scraper", output)
                for cli in CLIS:
                    result = run(cli, case["profile"], case["input"])
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual(json.loads(result.stdout), output)
                    self.assertEqual(re.findall(r"^Note: (.*)$", result.stderr, re.M), notes)

    def test_unsupported_inputs_stop_without_output(self):
        for case in self.CASES["unsupported"]:
            with self.subTest(case=case["input"]):
                with self.assertRaisesRegex(ValueError, re.escape(case["error"])):
                    convert_with_notes(case["profile"], case["input"])
                for cli in CLIS:
                    result = run(cli, case["profile"], case["input"])
                    self.assertEqual(result.returncode, 2)
                    self.assertEqual(result.stdout, "")
                    self.assertIn(case["error"], result.stderr)

    def converted(self, profile, data):
        """Convert in Python and through both CLIs; all three must agree."""
        output, notes = convert_with_notes(profile, data)
        for cli in CLIS:
            result = run(cli, profile, data)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(json.loads(result.stdout), output)
            self.assertEqual(re.findall(r"^Note: (.*)$", result.stderr, re.M), notes)
        return output, notes

    def test_scraperlink_languages_take_precedence_over_hl(self):
        output, _ = self.converted("scraperlink", {"query": ["cafe"], "hl": "en", "languages": ["fr"]})
        self.assertEqual(output["language"], "fr")
        output, _ = self.converted("scraperlink", {"query": ["cafe"], "hl": "de", "languages": []})
        self.assertEqual(output["language"], "de")
        with self.assertRaisesRegex(ValueError, "Run one input per language; the destination reads one."):
            convert_with_notes("scraperlink", {"query": ["cafe"], "hl": "en", "languages": ["en", "fr"]})

    def test_scraperlink_locations_replace_location(self):
        output, _ = self.converted("scraperlink", {"query": ["cafe"], "location": "Ignored, TX", "locations": ["Dallas, TX"]})
        self.assertEqual(output["locationQuery"], "Dallas, TX")
        self.assertNotIn("locations", output)
        output, _ = self.converted("scraperlink", {"query": ["cafe"], "location": "Ignored, TX",
                                                   "locations": ["Austin, TX", "Dallas, TX"]})
        self.assertEqual(output["locations"], ["Austin, TX", "Dallas, TX"])
        self.assertNotIn("locationQuery", output)
        output, _ = self.converted("scraperlink", {"query": ["cafe"], "location": "Austin, TX", "locations": []})
        self.assertEqual(output["locationQuery"], "Austin, TX")

    def test_kaix_zero_limits_mean_all(self):
        output, notes = self.converted("kaix", {"query": "cafe", "maxResults": 0, "includePhotos": True, "maxPhotos": 0})
        self.assertNotIn("maxCrawledPlacesPerSearch", output)
        self.assertEqual(output["maxImages"], 100)
        self.assertTrue(any("maxResults 0" in note for note in notes))
        self.assertTrue(any("maxPhotos 0" in note and "100" in note for note in notes))
        output, _ = self.converted("kaix", {"query": "cafe", "includePhotos": False, "maxPhotos": 0})
        self.assertEqual((output["maxImages"], output["maxCrawledPlacesPerSearch"]), (0, 20))
        guide = (MIGRATIONS / "switch-from-kaix-google-maps-places-scraper.md").read_text(encoding="utf-8")
        self.assertIn("`maxResults` of `0`", guide)
        self.assertIn("`maxPhotos` of `0`", guide)

    def test_every_source_field_maps_or_stops_cleanly(self):
        samples = {"string": "sample", "boolean": True, "integer": 3, "number": 4.5, "array": ["sample"],
                   "object": {"sample": 1}}
        for mode, source in (("scraperlink", "scraperlink/google-maps-scraper"), ("kaix", "kaix/google-maps-places-scraper")):
            for key, spec in RIVALS[source].items():
                values = [spec.get("default"), samples[spec["type"]], *spec.get("enum", [])]
                for value in values:
                    data = {"query": ["dentist"] if mode == "scraperlink" else "dentist", key: value}
                    with self.subTest(mode=mode, key=key, value=value):
                        try:
                            output, _ = convert_with_notes(mode, data)
                        except ValueError:
                            continue
                        self.check_input("google-maps-scraper", output)


class Templates(InputCheck):
    def test_templates_send_valid_input_and_read_only_written_fields(self):
        for path in sorted((ROOT / "n8n").glob("*.json")):
            workflow = json.loads(path.read_text(encoding="utf-8"))
            with self.subTest(template=path.name):
                self.assertIs(workflow["active"], False)
                start = next(node for node in workflow["nodes"] if node["name"] == "Start Actor")["parameters"]
                actor = re.search(r"/acts/deepmine~([\w-]+)/runs\?timeout=\d+&maxTotalChargeUsd=0\.10$", start["url"]).group(1)
                self.check_input(actor, json.loads(start["jsonBody"]))
                for node in workflow["nodes"]:
                    if node["type"] == "n8n-nodes-base.code":
                        for key in re.findall(r"\brow\??\.([A-Za-z_]\w*)", node["parameters"]["jsCode"]):
                            self.assertIn(key, OUTPUT_FIELDS[actor], f"{node['name']} reads {key}")


class LiveSchemaCheck(unittest.TestCase):
    def test_workflow_tests_pass_with_supplied_schema_files(self):
        """API-only keys such as locations must still be accepted when fresh schema files replace the contracts."""
        import os
        import tempfile

        with tempfile.TemporaryDirectory() as folder:
            env = dict(os.environ)
            for slug, variable in (("google-maps-scraper", "MAPS_SNAPSHOT_SCHEMA"),
                                   ("google-reviews-scraper", "REVIEWS_SNAPSHOT_SCHEMA"),
                                   ("google-maps-email-extractor", "EMAIL_SNAPSHOT_SCHEMA")):
                path = Path(folder) / f"{slug}.json"
                path.write_text(json.dumps({"properties": CONTRACTS[slug]}), encoding="utf-8")
                env[variable] = str(path)
            result = subprocess.run([sys.executable, "-m", "unittest", "tests.test_workflows"], cwd=ROOT, env=env,
                                    capture_output=True, text=True, check=False)
            self.assertEqual(result.returncode, 0, result.stderr[-2000:])


class McpKit(InputCheck):
    TOOLS = ["deepmine/google-maps-scraper", "deepmine/google-maps-reviews-scraper",
             "deepmine/google-maps-email-extractor", "deepmine/google-maps-photos-scraper", "get-dataset-items"]

    def test_slim_configs_wire_the_same_four_actors(self):
        mcp = ROOT / "mcp"
        remote = json.loads((mcp / "server-slim.json").read_text())["mcpServers"]["google-maps"]["url"]
        cursor = json.loads((mcp / "cursor_mcp.json").read_text())["mcpServers"]["google-maps"]["url"]
        desktop = json.loads((mcp / "claude_desktop_config.json").read_text())["mcpServers"]["google-maps"]
        self.assertEqual(remote, cursor)
        self.assertEqual(remote, "https://mcp.apify.com/?tools=" + ",".join(self.TOOLS))
        self.assertEqual(desktop["args"], ["-y", "@apify/actors-mcp-server", "--tools", ",".join(self.TOOLS)])
        self.assertEqual(desktop["env"], {"APIFY_TOKEN": "YOUR_APIFY_TOKEN"})
        guide = (mcp / "README.md").read_text(encoding="utf-8")
        for tool in self.TOOLS:
            self.assertIn(f"`{tool}`", guide)

    def test_prompt_inputs_match_the_actor_schemas(self):
        prompts = (ROOT / "mcp" / "agent-prompts.md").read_text(encoding="utf-8")
        found = re.findall(r"Use `deepmine/([\w-]+)` with `(\{.*?\})`\.", prompts)
        self.assertEqual(len(found), len(re.findall(r"^## \d+\.", prompts, re.M)))
        for actor, raw in found:
            with self.subTest(actor=actor, input=raw):
                data = json.loads(raw)
                self.check_input(actor, data)
                cap = {"google-maps-reviews-scraper": "maxReviews", "google-maps-photos-scraper": "maxPhotosPerPlace"}
                if "startUrls" not in data or actor in cap:
                    self.assertGreater(data[cap.get(actor, "maxCrawledPlacesPerSearch")], 0)


def slug(title):
    text = re.sub(r"[^\w\- ]", "", title.strip().lower())
    return text.replace(" ", "-")


class Docs(unittest.TestCase):
    FILES = sorted(path for path in ROOT.rglob("*.md") if ".git" not in path.parts and "node_modules" not in path.parts)
    BANNED = re.compile("[\u2013\u2014]|" r"\b(?:whales?|conquest|teardown|cogs|margin|securitron|mycelium|neon|"
                        r"wave [0-9]|T-\d{3,5}|D-\d{2,4}|INC-\d{3,5})\b", re.I)

    def anchors(self, path):
        text = re.sub(r"^```.*?^```", "", path.read_text(encoding="utf-8"), flags=re.S | re.M)
        seen = {}
        out = set()
        for title in re.findall(r"^#{1,6} (.+)$", text, re.M):
            base = slug(title)
            count = seen.get(base, 0)
            seen[base] = count + 1
            out.add(base if count == 0 else f"{base}-{count}")
        return out

    def test_internal_links_resolve(self):
        for path in self.FILES:
            text = re.sub(r"^```.*?^```", "", path.read_text(encoding="utf-8"), flags=re.S | re.M)
            for target in re.findall(r"\]\(([^)\s]+)\)", text):
                if re.match(r"[a-z]+:", target):
                    continue
                with self.subTest(file=str(path.relative_to(ROOT)), link=target):
                    file, _, anchor = target.partition("#")
                    resolved = (path.parent / file).resolve() if file else path
                    self.assertTrue(resolved.exists(), resolved)
                    if anchor:
                        self.assertTrue(resolved.suffix == ".md")
                        self.assertIn(anchor, self.anchors(resolved))

    def test_text_has_no_dashes_or_internal_terms(self):
        tracked = subprocess.run(["git", "ls-files", "--cached", "--others", "--exclude-standard"], cwd=ROOT,
                                 capture_output=True, text=True, check=True).stdout.split()
        for name in tracked:
            if not name.endswith((".md", ".json", ".mjs", ".py")) or name.startswith("tests/"):
                continue
            text = (ROOT / name).read_text(encoding="utf-8")
            with self.subTest(file=name):
                self.assertIsNone(self.BANNED.search(text), self.BANNED.search(text))


if __name__ == "__main__":
    unittest.main()
