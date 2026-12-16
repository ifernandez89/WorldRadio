"""Check the actual APK, including lazy-loaded playback code and fonts."""
import json
import sys
from pathlib import Path
from zipfile import ZipFile


def verify(apk, dist):
    config = json.loads(apk.read("assets/capacitor.config.json"))
    if config.get("server", {}).get("url"):
        raise ValueError("The app must start from packaged assets")

    files = [p for p in dist.rglob("*") if p.is_file()]
    for suffix in (".js", ".css", ".woff2"):
        if not any(p.suffix == suffix for p in files):
            raise ValueError(f"Missing {suffix} files in the web build")
    for path in files:
        name = path.relative_to(dist).as_posix()
        if apk.read("assets/public/" + name) != path.read_bytes():
            raise ValueError(f"APK content differs from build: {name}")

    html = apk.read("assets/public/index.html").decode()
    if "fonts.googleapis.com" in html or "fonts.gstatic.com" in html:
        raise ValueError("Fonts must be available offline")
    print(f"Verified {len(files)} packaged files and local Capacitor startup")


if __name__ == "__main__":
    with ZipFile(sys.argv[1]) as archive:
        verify(archive, Path("dist"))
