"""Small replaceable example used by the template tests."""


def project_contract() -> dict[str, object]:
    return {
        "status": "template",
        "required_docs": [
            "docs/1-product/prd.md",
            "docs/2-architecture/system-design.md",
            "docs/4-qa/test-plan.md",
        ],
    }

