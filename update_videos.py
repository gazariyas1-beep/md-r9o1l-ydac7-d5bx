#!/usr/bin/env python3
"""Reads the channel's public video list and saves it to videos.json (newest first).
The app shows any video here that it does not already have."""
import json, pathlib, sys

CHANNEL = "https://www.youtube.com/@mezmurdebterzetewahedo/videos"
OUT = pathlib.Path(__file__).resolve().parent.parent / "videos.json"


def fmt(sec):
    sec = int(sec)
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


def fetch():
    from yt_dlp import YoutubeDL
    opts = {"extract_flat": True, "quiet": True, "skip_download": True, "ignoreerrors": True}
    with YoutubeDL(opts) as y:
        info = y.extract_info(CHANNEL, download=False) or {}
    flat = []
    for e in info.get("entries") or []:
        if not e:
            continue
        if e.get("entries"):                       # tab nested inside the channel page
            flat.extend(x for x in e["entries"] if x)
        else:
            flat.append(e)
    out = []
    for e in flat:
        vid, title, dur = e.get("id"), (e.get("title") or "").strip(), e.get("duration")
        if not vid or len(vid) != 11 or not title or not dur:   # skips premieres and live streams
            continue
        out.append({"id": vid, "title": title, "dur": fmt(dur)})
    return out


def merge(old, new):
    seen = {v["id"] for v in new}
    return new + [v for v in old if v["id"] not in seen]    # a video never disappears from the file


def main():
    old = json.loads(OUT.read_text("utf-8")) if OUT.exists() else []
    new = fetch()
    if not new:
        print("No videos came back from YouTube; leaving videos.json unchanged.")
        sys.exit(1)
    merged = merge(old, new)
    if merged == old:
        print(f"No changes ({len(old)} videos).")
        return
    OUT.write_text(json.dumps(merged, ensure_ascii=False, indent=1) + "\n", "utf-8")
    print(f"Saved {len(merged)} videos ({len(merged) - len(old)} new).")


if __name__ == "__main__":
    main()
