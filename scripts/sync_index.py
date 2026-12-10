"""Validate all session JSONs and sync data/index.json into index.html's inline __MLR_INDEX__."""
import json
import re
from pathlib import Path

root = Path(__file__).resolve().parent.parent
idx = json.loads((root / "data" / "index.json").read_text(encoding="utf-8"))

for s in idx["sessions"]:
    slug = s["slug"]
    session_file = root / "data" / "sessions" / f"{slug}.json"
    if not session_file.exists():
        raise FileNotFoundError(f"Missing session file: {session_file}")
    json.loads(session_file.read_text(encoding="utf-8"))

html_path = root / "index.html"
html = html_path.read_text(encoding="utf-8")
inline_js = "window.__MLR_INDEX__ = " + json.dumps(idx, ensure_ascii=False) + ";"
new_html, count = re.subn(
    r"window\.__MLR_INDEX__\s*=\s*\{.*?\};",
    lambda _m: inline_js,
    html,
    count=1,
    flags=re.S,
)
if count != 1:
    raise RuntimeError("Could not locate window.__MLR_INDEX__ block in index.html")
html_path.write_text(new_html, encoding="utf-8")
print(f"Validated and synced {len(idx['sessions'])} sessions into index.html")
