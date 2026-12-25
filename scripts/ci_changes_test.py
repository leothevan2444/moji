"""Verify CI path classification for PR scoping and release full gates."""

import sys
import unittest

sys.dont_write_bytecode = True
import ci_changes as classifier


class CIChangesTests(unittest.TestCase):
    def test_non_pr_events_always_run_full_matrix(self):
        for event in ("push", "workflow_dispatch", "schedule"):
            with self.subTest(event=event):
                self.assertEqual(
                    classifier.classify(event, ["README.md"]),
                    {
                        "docs_only": False,
                        "run_web": True,
                        "run_web_e2e": True,
                        "run_docker": True,
                        "docker_matrix": classifier.DOCKER_MATRIX_ALL,
                        "run_indexer_compat": True,
                    },
                )

    def test_pr_with_docs_only_skips_heavy_jobs(self):
        result = classifier.classify(
            "pull_request",
            ["README.md", "docs/docker.md", ".agents/workflows/development.md", ".github/copilot-instructions.md"],
        )
        self.assertEqual(
            result,
            {
                "docs_only": True,
                "run_web": False,
                "run_web_e2e": False,
                "run_docker": False,
                "docker_matrix": classifier.DOCKER_MATRIX_AMD64,
                "run_indexer_compat": False,
            },
        )

    def test_runtime_bundled_markdown_is_not_docs_only(self):
        for path in ("web/src/help/en/index.md", "internal/cardigann/NOTICE.md"):
            with self.subTest(path=path):
                result = classifier.classify("pull_request", [path])
                self.assertFalse(result["docs_only"])
                self.assertTrue(result["run_web"])
                self.assertTrue(result["run_docker"])

    def test_pr_with_regular_code_runs_amd64_without_indexer_compat(self):
        result = classifier.classify("pull_request", ["web/src/v2/V2App.tsx", "internal/taskruntime/service.go"])
        self.assertEqual(
            result,
            {
                "docs_only": False,
                "run_web": True,
                "run_web_e2e": True,
                "run_docker": True,
                "docker_matrix": classifier.DOCKER_MATRIX_AMD64,
                "run_indexer_compat": False,
            },
        )

    def test_pr_touching_indexer_or_ci_runs_indexer_compat(self):
        for path in (
            "internal/cardigann/engine.go",
            "internal/indexer/service.go",
            "internal/indexerdefs/bundle.go",
            "internal/indexeradmin/service.go",
            "cmd/moji-indexer-check/main.go",
            "scripts/indexer-diff/compare.py",
            ".github/workflows/ci.yml",
            "go.mod",
        ):
            with self.subTest(path=path):
                result = classifier.classify("pull_request", [path])
                self.assertTrue(result["run_indexer_compat"])
                self.assertEqual(result["docker_matrix"], classifier.DOCKER_MATRIX_AMD64)

    def test_pr_with_empty_diff_falls_back_safely(self):
        result = classifier.classify("pull_request", [])
        self.assertFalse(result["docs_only"])
        self.assertTrue(result["run_web"])
        self.assertTrue(result["run_web_e2e"])
        self.assertTrue(result["run_docker"])
        self.assertTrue(result["run_indexer_compat"])


if __name__ == "__main__":
    unittest.main()
