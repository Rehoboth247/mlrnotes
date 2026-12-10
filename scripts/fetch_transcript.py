"""Fetch a timestamped YouTube transcript slice for MLRNOTES.

Usage:
    python scripts/fetch_transcript.py <youtube_url_or_id> <start_hh:mm:ss> <end_hh:mm:ss> [out.txt]
"""
import html
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path


def parse_video_id(raw: str) -> str:
    raw = raw.strip()
    m = re.search(r"(?:v=|/live/|youtu\.be/|/embed/)([A-Za-z0-9_-]{11})", raw)
    return m.group(1) if m else raw


def parse_ts(ts: str) -> float:
    parts = [int(p) for p in ts.strip().split(":")]
    if len(parts) == 3:
        return parts[0] * 3600 + parts[1] * 60 + parts[2]
    if len(parts) == 2:
        return parts[0] * 60 + parts[1]
    return float(parts[0])


def fetch_transcript(video_id: str) -> list[dict]:
    req = urllib.request.Request(
        "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
        data=json.dumps({
            "context": {"client": {"clientName": "ANDROID", "clientVersion": "20.10.38"}},
            "videoId": video_id,
        }).encode(),
        headers={"Content-Type": "application/json", "User-Agent": "com.google.android.youtube/20.10.38"},
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    tracks = ((data.get("captions") or {}).get("playerCaptionsTracklistRenderer") or {}).get("captionTracks") or []
    if not tracks:
        raise RuntimeError("No caption tracks available for this video yet.")
    chosen = next((t for t in tracks if (t.get("languageCode") or "").startswith("en")), tracks[0])
    with urllib.request.urlopen(chosen["baseUrl"], timeout=30) as cresp:
        raw = cresp.read().decode("utf-8", errors="replace")

    entries = []
    if raw.lstrip().startswith("{"):
        for ev in json.loads(raw).get("events") or []:
            txt = "".join(s.get("utf8", "") for s in (ev.get("segs") or [])).replace("\n", " ").strip()
            if txt:
                entries.append({"start": ev.get("tStartMs", 0) / 1000.0, "text": txt})
    else:
        root = ET.fromstring(raw)
        for p in root.findall(".//p"):
            t_ms = p.attrib.get("t")
            txt = html.unescape("".join(p.itertext())).replace("\n", " ").strip()
            if txt and t_ms is not None:
                entries.append({"start": float(t_ms) / 1000.0, "text": txt})
        if not entries:
            for node in root.findall(".//text"):
                txt = html.unescape("".join(node.itertext())).replace("\n", " ").strip()
                if txt:
                    entries.append({"start": float(node.attrib.get("start", 0)), "text": txt})
    return entries


def main() -> None:
    if len(sys.argv) < 4:
        print("Usage: python scripts/fetch_transcript.py <url_or_id> <start> <end> [out.txt]")
        sys.exit(1)
    vid = parse_video_id(sys.argv[1])
    start_s = parse_ts(sys.argv[2])
    end_s = parse_ts(sys.argv[3])
    out_path = Path(sys.argv[4]) if len(sys.argv) > 4 else None

    entries = fetch_transcript(vid)
    sliced = [e for e in entries if start_s <= e["start"] <= end_s]
    lines = []
    for e in sliced:
        s = int(e["start"])
        lines.append(f"[{s // 3600}:{(s % 3600) // 60:02d}:{s % 60:02d}] {e['text']}")
    text = "\n".join(lines)
    if out_path:
        out_path.write_text(text, encoding="utf-8")
        print(f"Wrote {len(lines)} lines ({len(text)} chars) to {out_path}")
    else:
        print(text)


if __name__ == "__main__":
    main()
