import runpy
import unittest
from pathlib import Path

process = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/odoo-test-commit"))["process"]


class OwnerTest(unittest.TestCase):
    def test_account_change_cannot_publish_or_acknowledge(self):
        profile = {k: {"id": i, "name": k} for i, k in enumerate(("user", "employee", "company"), 1)}
        for key in profile:
            for action in ("commit", "preview", "verify"):
                owner = {k+"Id": v["id"] for k, v in profile.items()}
                owner[key+"Id"] = 99
                calls = []

                def call(name, args):
                    calls.append(name)
                    return profile

                result = process(call, dict(action=action, owner=owner, odooId=7))
                self.assertEqual(["odoo_get_my_profile"], calls)
                self.assertEqual("pending" if action == "verify" else "blocked", result["status"])
