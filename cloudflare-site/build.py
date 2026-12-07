"""Build the public iLiam frontend for parallel Cloudflare Pages hosting."""
from pathlib import Path
import shutil
import subprocess

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = HERE / "dist"
PUBLIC_DIRS = {"assets", "files", "images", "stock-safe", "vendor", "videos", "vr-forge"}
PUBLIC_SUFFIXES = {".html", ".css", ".js", ".json"}
EXCLUDE = {"firebase.json"}
files = subprocess.check_output(["git", "-C", str(ROOT), "ls-files", "-z"]).decode().split("\0")
if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir()
count = 0
for name in files:
    if not name:
        continue
    path = Path(name)
    if not (path.parts[0] in PUBLIC_DIRS or
            (len(path.parts) == 1 and path.suffix in PUBLIC_SUFFIXES and name not in EXCLUDE)):
        continue
    source = ROOT / path
    if source.is_symlink() or not source.is_file():
        raise RuntimeError("Invalid public file: " + name)
    if source.stat().st_size > 25 * 1024 * 1024:
        raise RuntimeError("Cloudflare asset exceeds 25 MiB: " + name)
    target = OUT / path
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)
    count += 1
if not (OUT / "index.html").is_file():
    raise RuntimeError("Missing index.html")
# Avoid treating this multi-page site as a single-page app.
(OUT / "404.html").write_text('<!doctype html><meta charset="utf-8"><title>Not found - iLiam</title><h1>Page not found</h1><a href="/">Return to iLiam</a>', encoding="utf-8")
print(f"Prepared {count} public files for Cloudflare Pages.")
