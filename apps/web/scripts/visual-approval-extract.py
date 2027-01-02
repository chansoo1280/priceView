"""Read-only visual evidence extraction. Never execute an artifact's files."""
import re
import shutil
import stat
import sys
import zipfile
from pathlib import Path, PurePosixPath

SINGLE_FILES = {"manifest.json", "revisions.txt", "environment.txt",
                "base-report.json", "head-report.json", "review-record.json",
                "changed-gallery/summary.json", "changed-gallery/index.html", "legacy-review-record.json",
                "variant-manifest.json", "variant-evidence.json", "variant-gallery.html"}
PNG_PATH = re.compile(r"changed-gallery/(mobile-320|mobile-390|desktop-1280)/[a-z0-9][a-z0-9-]{0,100}/(before|after|diff)\.png")
DIR_PATH = re.compile(r"changed-gallery(?:/(mobile-320|mobile-390|desktop-1280)(?:/[a-z0-9][a-z0-9-]{0,100})?)?")
VARIANT_PATH = re.compile(r"(?:variants/png/[a-f0-9]{64}\.png|variants/geometry/[a-f0-9]{64}\.json|variant-diffs/[a-f0-9]{64}\.png)")
VARIANT_DIR = re.compile(r"(?:variants(?:/png|/geometry)?|variant-diffs)")
MAX_FILES = 5000
MAX_FILE = 32 * 1024 * 1024
MAX_TOTAL = 256 * 1024 * 1024

def extract(archive, destination):
    dest = Path(destination)
    if dest.exists():
        raise ValueError("Destination must not exist")
    with zipfile.ZipFile(archive) as bundle:
        infos = bundle.infolist()
        if not infos or len(infos) > MAX_FILES:
            raise ValueError("Invalid archive entry count")
        seen, total = set(), 0
        for info in infos:
            raw = info.filename.rstrip("/")
            pieces = raw.split("/")
            if ("\\" in raw or not raw or PurePosixPath(raw).is_absolute()
                    or any(part in ("", ".", "..") for part in pieces)
                    or raw in seen):
                raise ValueError("Unsafe or duplicate archive path")
            seen.add(raw)
            mode = stat.S_IFMT(info.external_attr >> 16)
            if mode not in (0, stat.S_IFREG, stat.S_IFDIR):
                raise ValueError("Non-regular artifact entry")
            if info.is_dir():
                if not (DIR_PATH.fullmatch(raw) or VARIANT_DIR.fullmatch(raw)):
                    raise ValueError("Unexpected artifact directory")
            else:
                if raw not in SINGLE_FILES and not (PNG_PATH.fullmatch(raw) or VARIANT_PATH.fullmatch(raw)):
                    raise ValueError("Unexpected artifact file")
                total += info.file_size
                if info.file_size > MAX_FILE or total > MAX_TOTAL:
                    raise ValueError("Artifact is too large")
        dest.mkdir(parents=True)
        root = dest.resolve()
        for info in infos:
            target = (root / info.filename.rstrip("/")).resolve()
            if not target.is_relative_to(root):
                raise ValueError("Unsafe extracted path")
            if info.is_dir():
                target.mkdir(parents=True, exist_ok=True)
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                with bundle.open(info) as source, target.open("xb") as output:
                    shutil.copyfileobj(source, output)
    return dest

if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: visual-approval-extract.py ARCHIVE DESTINATION")
    extract(sys.argv[1], sys.argv[2])