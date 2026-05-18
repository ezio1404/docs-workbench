from pathlib import Path
import unittest


class ProjectScaffoldContractTest(unittest.TestCase):
    def test_shared_agent_files_exist(self) -> None:
        root = Path(__file__).resolve().parents[2]

        self.assertTrue((root / "AGENTS.md").exists())
        self.assertTrue((root / ".agent" / "specs" / "SPEC.md").exists())
        self.assertTrue((root / "CLAUDE.md").exists())
        self.assertTrue((root / "CODEX.md").exists())
        self.assertTrue((root / "GEMINI.md").exists())


if __name__ == "__main__":
    unittest.main()

