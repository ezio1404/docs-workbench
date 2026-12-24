from pathlib import Path
import unittest


class EnvContractSecurityTest(unittest.TestCase):
    def test_example_env_does_not_contain_filled_secret(self) -> None:
        root = Path(__file__).resolve().parents[2]
        env_example = root / "envs" / ".env.example"
        content = env_example.read_text(encoding="utf-8")

        forbidden_values = [
            "SECRET_KEY=changeme",
            "SECRET_KEY=secret",
            "DB_PASSWORD=password",
            "API_KEY=sk-",
        ]

        for value in forbidden_values:
            self.assertNotIn(value, content)


if __name__ == "__main__":
    unittest.main()
