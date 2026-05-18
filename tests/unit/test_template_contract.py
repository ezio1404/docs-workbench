import unittest

from src.template_contract import project_contract


class TemplateContractTest(unittest.TestCase):
    def test_contract_exposes_required_docs(self) -> None:
        contract = project_contract()

        self.assertEqual(contract["status"], "template")
        self.assertIn("docs/1-product/prd.md", contract["required_docs"])


if __name__ == "__main__":
    unittest.main()

