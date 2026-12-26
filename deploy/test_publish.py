"""Offline only. No login, resource creation or real CLI process."""

import io
import unittest
from argparse import Namespace
from contextlib import redirect_stdout
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from uuid import UUID

import bundle
import publish


class PublicationTests(unittest.TestCase):
    def setUp(self):
        self.options = Namespace(
            host="sample.1.azurestaticapps.net", app=None, group=None, subscription=UUID(int=0)
        )
        self.details = {
            "id": f"/subscriptions/{UUID(int=0)}/resourceGroups/rg/providers/Microsoft.Web/staticSites/demo",
            "type": "Microsoft.Web/staticSites",
            "properties": {"defaultHostname": self.options.host},
            "sku": {"name": "Free", "tier": "Free"},
        }

    def find(self, sites):
        with (
            patch.object(publish, "resources", return_value=sites),
            patch.object(publish, "arm_request", return_value=self.details),
        ):
            return publish.find_site(self.options, "dummy")

    def test_explicit_target_only(self):
        self.assertEqual(self.find([self.details]), (self.details["id"], self.options.host))
        for result in ([], [self.details] * 2):
            with self.assertRaises(SystemExit):
                self.find(result)
        self.options.host = "other.1.azurestaticapps.net"
        with self.assertRaises(SystemExit):
            self.find([self.details])

    def test_paid_sku_is_refused(self):
        self.details["sku"]["name"] = "Standard"
        with self.assertRaises(SystemExit):
            self.find([self.details])

    def test_only_deployment_child_receives_token(self):
        output = io.StringIO()
        with patch.object(publish.subprocess, "run") as run, redirect_stdout(output):
            run.return_value.returncode = 0
            publish.deploy("swa", "mock-up", "dummy-placeholder")
        self.assertNotIn("dummy-placeholder", output.getvalue())
        self.assertNotIn("dummy-placeholder", str(run.call_args.args))
        self.assertEqual(
            run.call_args.kwargs["env"]["SWA_CLI_DEPLOYMENT_TOKEN"], "dummy-placeholder"
        )
        self.assertIn("production", run.call_args.args[0])

    def test_no_target_no_login(self):
        with (
            patch("sys.argv", ["publish.py", "--publish"]),
            patch.object(publish, "authorize") as auth,
            patch("sys.stderr", io.StringIO()),
            self.assertRaises(SystemExit),
        ):
            publish.main()
        auth.assert_not_called()

    def test_unknown_or_substituted_photos_block_publication(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "dist"
            (source / "sample").mkdir(parents=True)
            (source / "runtime").mkdir()
            photo = source / "sample" / "board.jpg"
            photo.write_bytes(b"other")
            expected = {"sample/board.jpg": bundle.sha(b"expected")}
            with patch.object(bundle, "manifest", return_value=expected):
                with self.assertRaises(SystemExit):
                    bundle.stage(source, root / "snapshot")
                photo.write_bytes(b"expected")
                (source / ".env").write_bytes(b"private")
                with self.assertRaises(SystemExit):
                    bundle.stage(source, root / "snapshot-2")
