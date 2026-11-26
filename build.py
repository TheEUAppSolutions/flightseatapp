#!/usr/bin/env python3
"""Render website/src into the folder GitHub Pages serves. No dependencies."""
import hashlib
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"
API = "https://seatguru-flights-eppe5gxjaa-uc.a.run.app"
APPSTORE = "https://apps.apple.com/app/id6824291797"
SITE = "https://flightseatapp.com"
UNLISTED = {"404.html", "flight/index.html"}


def version() -> str:
    digest = hashlib.sha256()
    for path in sorted((ROOT / "assets").rglob("*")):
        if path.is_file():
            digest.update(path.read_bytes())
    return digest.hexdigest()[:10]


def render(text: str, stamp: str) -> str:
    for name in ("header", "footer"):
        partial = (SRC / "partials" / f"{name}.html").read_text()
        text = text.replace("{{" + name + "}}", partial)
    text = text.replace("{{version}}", stamp).replace("{{api}}", API)
    text = re.sub(r"\{\{appstore:([a-z0-9-]+)\}\}", lambda match: f"{APPSTORE}?ct={match.group(1)}", text)
    leftover = re.findall(r"\{\{[^}]+\}\}", text)
    if leftover:
        sys.exit("unreplaced placeholders: " + ", ".join(leftover))
    return text


def main() -> None:
    stamp = version()
    listed = []
    for source in sorted((SRC / "pages").rglob("*.html")):
        relative = source.relative_to(SRC / "pages")
        destination = ROOT / relative
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(render(source.read_text(), stamp))
        key = relative.as_posix()
        if key not in UNLISTED:
            folder = "" if key == "index.html" else str(relative.parent) + "/"
            listed.append(f"{SITE}/{folder}")
    urls = "\n".join(f"  <url><loc>{url}</loc></url>" for url in listed)
    (ROOT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{urls}\n</urlset>\n"
    )
    print(f"rendered {len(listed)} listed pages, assets {stamp}")


if __name__ == "__main__":
    main()
