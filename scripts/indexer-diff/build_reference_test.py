"""Reject missing or changed dependency locks before reference acceptance."""

import copy
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.dont_write_bytecode = True
import build_reference as builder


class PackageLockTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.source = self.root / "source"
        shutil.copytree(builder.DIRECTORY / "nuget-locks", self.source / "nuget-locks")
        self.work = self.root / "work"
        for target in builder.PACKAGE_LOCK_TARGETS:
            (self.work / target).parent.mkdir(parents=True, exist_ok=True)
        self.pins = copy.deepcopy(builder.LOCK)
        self.directory_patch = patch.object(builder, "DIRECTORY", self.source)
        self.lock_patch = patch.object(builder, "LOCK", self.pins)
        self.directory_patch.start()
        self.lock_patch.start()
        self.addCleanup(self.directory_patch.stop)
        self.addCleanup(self.lock_patch.stop)

    def test_current_lock_set_is_complete_and_installs_exact_bytes(self):
        builder.install_package_locks(self.work)
        builder.verify_package_locks(self.work)

    def test_missing_and_changed_source_lock_cannot_be_installed(self):
        target = self.source / "nuget-locks" / builder.PACKAGE_LOCK_TARGETS[0]
        target.write_text("{}")
        with self.assertRaisesRegex(ValueError, "source lock checksum"):
            builder.install_package_locks(self.work)
        target.unlink()
        with self.assertRaisesRegex(ValueError, "source lock checksum"):
            builder.install_package_locks(self.work)

    def test_changed_or_removed_installed_lock_invalidates_reference(self):
        builder.install_package_locks(self.work)
        target = self.work / builder.PACKAGE_LOCK_TARGETS[0]
        target.write_text("{}")
        with self.assertRaisesRegex(ValueError, "installed lock checksum"):
            builder.verify_package_locks(self.work)
        target.unlink()
        with self.assertRaisesRegex(ValueError, "installed lock checksum"):
            builder.verify_package_locks(self.work)

    def test_unknown_target_cannot_escape_work_directory(self):
        self.pins["nugetLocks"]["../outside"] = "synthetic"
        with self.assertRaisesRegex(ValueError, "unknown NuGet lock targets"):
            builder.install_package_locks(self.work)
        self.assertFalse((self.root / "outside").exists())

    def test_missing_target_cannot_silently_leave_unlocked_project(self):
        del self.pins["nugetLocks"][builder.PACKAGE_LOCK_TARGETS[0]]
        with self.assertRaisesRegex(ValueError, "incomplete"):
            builder.install_package_locks(self.work)

    def test_print_sdk_image_matches_lock(self):
        with patch.object(sys, "argv", ["build_reference.py", "--print-sdk-image"]):
            from io import StringIO
            captured = StringIO()
            with patch.object(sys, "stdout", captured):
                builder.main()
        self.assertEqual(captured.getvalue().strip(), self.pins["sdkImage"])

    def test_verify_only_accepts_valid_provenance_and_rejects_missing_dir(self):
        shutil.copytree(Path(__file__).resolve().parent / "reference", self.source / "reference")
        builder.install_package_locks(self.work)
        binaries = self.work / "moji-reference/bin/Release/net9.0"
        binaries.mkdir(parents=True, exist_ok=True)
        (binaries / "Jackett.Common.dll").write_bytes(b"jackett")
        (binaries / "IndexerReference.dll").write_bytes(b"runner")
        builder.write_provenance(self.work)
        with patch.object(sys, "argv", ["build_reference.py", "--verify-only", "--work-dir", str(self.work)]):
            builder.main()
        missing = self.root / "missing-work"
        with patch.object(sys, "argv", ["build_reference.py", "--verify-only", "--work-dir", str(missing)]):
            with self.assertRaises(FileNotFoundError):
                builder.main()


if __name__ == "__main__":
    unittest.main()
