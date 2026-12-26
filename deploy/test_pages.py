import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import bundle


class PagesTests(unittest.TestCase):
    def test_pages_and_azure_have_identical_verified_app_bytes(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            dist = root / "dist"
            (dist / "runtime").mkdir(parents=True)
            (dist / "sample").mkdir()
            payload = b"<!doctype html>\n"
            (dist / "index.html").write_bytes(payload)
            expected = {"index.html": bundle.sha(payload)}
            site = root / "pages"
            with patch.object(bundle, "manifest", return_value=expected):
                bundle.stage(dist, root / "azure")
                bundle.stage(dist, site, pages=True)
                (dist / "unexpected.jpg").write_bytes(b"unapproved")
                with self.assertRaises(SystemExit):
                    bundle.stage(dist, root / "bad", pages=True)
            self.assertEqual((site / "index.html").read_bytes(), payload)
            self.assertEqual((root / "azure/index.html").read_bytes(), payload)
            self.assertTrue((root / "azure/staticwebapp.config.json").is_file())
            self.assertEqual({p.name for p in site.iterdir()},
                             {"index.html", ".nojekyll", ".gitattributes"})
            self.assertEqual((site / ".gitattributes").read_bytes(), b"* -text\n")
