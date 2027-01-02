import importlib.util
import stat
import tempfile
import unittest
import warnings
import zipfile
from pathlib import Path

spec = importlib.util.spec_from_file_location("extractor", Path(__file__).with_name("visual-approval-extract.py"))
extractor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(extractor)

class ExtractionTests(unittest.TestCase):
    def attempt(self, entries, should_pass=False):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            archive, output = root / "evidence.zip", root / "out"
            with warnings.catch_warnings(), zipfile.ZipFile(archive, "w") as z:
                warnings.simplefilter("ignore")
                for entry, value in entries:
                    z.writestr(entry, value)
            if should_pass:
                extractor.extract(archive, output)
                self.assertTrue((output / "manifest.json").is_file())
            else:
                with self.assertRaises(ValueError):
                    extractor.extract(archive, output)
                self.assertFalse(output.exists())

    def test_exact_allowed_data(self):
        self.attempt([("manifest.json", "{}"), ("changed-gallery/mobile-390/ko-home-mapo/before.png", b"img")], True)

    def test_variant_hash_addressed_files_only(self):
        h = "ab" * 32
        self.attempt([("manifest.json", "{}"), ("variant-manifest.json", "{}"), ("variant-evidence.json", "{}"), ("variants/png/" + h + ".png", b"x"), ("variants/geometry/" + h + ".json", b"{}"), ("variant-diffs/" + h + ".png", b"x")], True)
        for path in ["variants/png/../../evil", "variants/png/not-hash.png", "variants/geometry/" + h + ".js", "variant-diffs/" + h + ".svg"]:
            with self.subTest(path=path):
                self.attempt([(path, b"x")])

    def test_zip_slip(self):
        for path in ["../secret", "/etc/passwd", "changed-gallery/../../secret", "C:\\temp\\evil", "changed-gallery//x"]:
            with self.subTest(path=path):
                self.attempt([(path, b"x")])

    def test_duplicate_path(self):
        self.attempt([("manifest.json", "{}"), ("manifest.json", "{}")])

    def test_executable_payload(self):
        self.attempt([("changed-gallery/run.sh", "echo no")])

    def test_symlink(self):
        link = zipfile.ZipInfo("manifest.json")
        link.create_system = 3
        link.external_attr = (stat.S_IFLNK | 0o777) << 16
        self.attempt([(link, "../secret")])

    def test_file_limit(self):
        old = extractor.MAX_FILE
        try:
            extractor.MAX_FILE = 2
            self.attempt([("manifest.json", "long")])
        finally:
            extractor.MAX_FILE = old

if __name__ == "__main__":
    unittest.main()