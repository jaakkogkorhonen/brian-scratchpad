import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


class ClientImport(unittest.TestCase):
    def test_isolated_desktop_import(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / 'client.json'
            target = root / 'google' / 'calendar-client.json'
            script = Path(__file__).resolve().parents[1] / 'scripts/calendar-auth.py'
            def run():
                return subprocess.run([sys.executable, '-I', str(script), 'install-client', str(source)],
                    env={**os.environ, 'SCRATCHPAD_GOOGLE_CONFIG': str(target.parent)},
                    capture_output=True)
            data = dict(client_id='example', client_secret='PRIVATE',
                auth_uri='https://accounts.google.com/o/oauth2/auth',
                token_uri='https://oauth2.googleapis.com/token', refresh_token='ignored')
            source.write_text(json.dumps({'installed':data}))
            result = run()
            if b'ModuleNotFoundError' in result.stderr:
                self.skipTest('Run with the calendar runtime')
            self.assertEqual(result.returncode, 0)
            self.assertNotIn(b'PRIVATE', result.stdout+result.stderr)
            before = target.read_bytes()
            self.assertNotIn(b'ignored', before)
            self.assertEqual(target.stat().st_mode & 0o777, 0o600)
            data['token_uri'] = 'https://invalid.example'
            source.write_text(json.dumps({'installed':data}))
            self.assertNotEqual(run().returncode, 0)
            self.assertEqual(target.read_bytes(), before)
