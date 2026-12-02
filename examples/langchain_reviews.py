"""Load a reviews JSON Lines export into LangChain documents with source URLs."""

import argparse
import json
from urllib.parse import urlsplit


def review_records(rows):
    """Project reviews that have text, a stable ID, and a Google Maps link."""
    seen = set()
    for row in rows:
        if not isinstance(row, dict):
            continue
        source, review_id = row.get("reviewUrl"), row.get("reviewId")
        body = row.get("text") or row.get("textTranslated")
        if not all(isinstance(item, str) and item.strip() for item in (source, review_id, body)):
            continue
        try:
            url = urlsplit(source)
        except ValueError:
            continue
        if (
            url.scheme != "https" or url.netloc not in {"www.google.com", "google.com"}
            or not (url.path == "/maps" or url.path.startswith("/maps/"))
        ):
            continue
        place = row.get("placeId") or row.get("url")
        if not isinstance(place, str) or (place, review_id) in seen:
            continue
        seen.add((place, review_id))
        metadata = {
            key: value for key, value in {
                "source": source, "place_id": row.get("placeId"), "review_id": review_id,
                "stars": row.get("stars"), "published_at": row.get("publishedAtDate"),
            }.items() if value is not None
        }
        yield body.strip(), metadata


def load_documents(rows):
    from langchain_core.documents import Document

    return [Document(page_content=body, metadata=metadata) for body, metadata in review_records(rows)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("export", type=argparse.FileType("r", encoding="utf-8"))
    args = parser.parse_args()
    with args.export as source:
        rows = (json.loads(line) for line in source if line.strip())
        for doc in load_documents(rows):
            print(json.dumps({"text": doc.page_content, "metadata": doc.metadata}, ensure_ascii=False))


if __name__ == "__main__":
    main()
