import importlib.machinery
import importlib.util
import os
import stat
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


SCRIPT = Path(__file__).parents[1] / "scripts" / "odoo-test-read"
loader = importlib.machinery.SourceFileLoader("odoo_helper", str(SCRIPT))
spec = importlib.util.spec_from_loader(loader.name, loader)
odoo = importlib.util.module_from_spec(spec)
loader.exec_module(odoo)


class OdooHelperTests(unittest.TestCase):
    def test_tokens_are_saved_in_scratchpad_state_with_private_mode(self):
        with tempfile.TemporaryDirectory() as root, patch.dict(os.environ, {"XDG_STATE_HOME": root}):
            odoo.save_tokens({"access_token": "fixture", "expires_at": 10})
            path = odoo.token_path()
            self.assertEqual(0o600, stat.S_IMODE(path.stat().st_mode))
            self.assertEqual("fixture", odoo.load_tokens()["access_token"])
            self.assertEqual("brian-scratchpad", path.parent.name)

    def test_scratchpad_registration_and_grant_isolation(self):
        self.assertEqual("scratchpad", odoo.CLIENT_ID)
        self.assertEqual(18766, odoo.CALLBACK_PORT)
        with tempfile.TemporaryDirectory() as root, patch.dict(os.environ, {"XDG_STATE_HOME": root}):
            self.assertEqual("odoo-scratchpad-oauth.json", odoo.token_path().name)
            odoo.save_tokens({"access_token": "fixture"})
            with patch.object(odoo, "CLIENT_ID", "other"):
                self.assertEqual({}, odoo.load_tokens())

    def test_mcp_call_uses_direct_http_and_session_header(self):
        client = odoo.AppServer.__new__(odoo.AppServer)
        client.tokens = {"access_token": "fixture", "expires_at": 9_999_999_999}
        client.session = "session-1"
        client.req_id = 0
        client.server = odoo.ENDPOINT
        with patch.object(odoo, "http_json", return_value=({"result": {"ok": True}}, {"mcp-session-id": "session-2"})) as call:
            response = client._rpc("tools/call", {"name": "odoo_get_my_profile", "arguments": {}})
        self.assertEqual({"result": {"ok": True}}, response)
        args, kwargs = call.call_args
        self.assertEqual(odoo.ENDPOINT, args[0])
        self.assertEqual("Bearer fixture", kwargs["headers"]["Authorization"])
        self.assertEqual("session-1", kwargs["headers"]["Mcp-Session-Id"])
        self.assertEqual("session-2", client.session)

    def test_refresh_keeps_old_refresh_token_when_rotation_omits_it(self):
        from io import BytesIO
        with patch.object(odoo.urllib.request, "build_opener") as opener, patch.object(odoo,"save_tokens") as save:
            opener.return_value.open.return_value = BytesIO(b'{"access_token":"new","expires_in":600}')
            odoo.token_request(odoo.OAUTH_ISSUER + "/token", {"grant_type":"refresh_token","refresh_token":"original"})
            self.assertEqual("original", save.call_args.args[0]["refresh_token"])

    def test_expired_session_requests_refresh(self):
        old = {"access_token": "old", "refresh_token": "refresh-old", "expires_at": 0}
        with patch.object(odoo, "load_tokens", return_value=old), \
             patch.object(odoo, "oauth_metadata", return_value=("https://issuer.example", {"token_endpoint": "https://issuer.example/token"})), \
             patch.object(odoo, "token_request", return_value={"access_token": "new", "expires_at": 9_999_999_999}) as refresh:
            client = odoo.AppServer()
        refresh.assert_called_once()
        self.assertEqual("refresh-old", refresh.call_args.args[1]["refresh_token"])
        self.assertEqual("new", client.tokens["access_token"])


if __name__ == "__main__":
    unittest.main()
