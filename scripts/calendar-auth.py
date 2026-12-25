"""Desktop authorization for one private Scratchpad profile. Run via the shell wrappers."""
import json
import os
import sys
import tempfile
from pathlib import Path
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow

SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly'
ROOT = Path(os.environ.get('SCRATCHPAD_GOOGLE_CONFIG', Path.home()/'.config/brian-scratchpad/google'))
FILE = ROOT/'calendar-user.json'


def store(credentials):
    if not credentials.refresh_token:
        raise ValueError('Missing refresh token')
    ROOT.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode='w', dir=ROOT, delete=False) as fp:
        fp.write(credentials.to_json())
    os.replace(fp.name, FILE)


def main():
    os.umask(0o077)
    if len(sys.argv)==3 and sys.argv[1]=='connect':
        config = json.loads(Path(sys.argv[2]).read_text())
        installed = config['installed']
        if installed['auth_uri'] != 'https://accounts.google.com/o/oauth2/auth' or installed['token_uri'] != 'https://oauth2.googleapis.com/token':
            raise ValueError('Unexpected OAuth endpoint')
        flow = InstalledAppFlow.from_client_config(config, scopes=[SCOPE], autogenerate_code_verifier=True)
        credentials = flow.run_local_server(
            host='127.0.0.1', port=0, authorization_prompt_message=None,
            success_message='Scratchpad: Voit sulkea tämän välilehden.',
            timeout_seconds=1200, access_type='offline', prompt='select_account consent')
        if set(credentials.granted_scopes or credentials.scopes or []) != {SCOPE}:
            raise ValueError('Unexpected scopes')
        store(credentials)
        print('Kalenterin lukuvaltuutus tallennettu.')
    elif len(sys.argv)==2 and sys.argv[1]=='token':
        if sys.stdout.isatty():
            raise ValueError('Use through Scratchpad')
        credentials = Credentials.from_authorized_user_file(str(FILE))
        if set(credentials.scopes or []) != {SCOPE}:
            raise ValueError('Unexpected scopes')
        if not credentials.valid:
            credentials.refresh(Request())
            store(credentials)
        print(credentials.token)
    else:
        raise ValueError('Invalid arguments')


if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        print('Kalenterin valtuutus epäonnistui ('+type(exc).__name__+').', file=sys.stderr)
        sys.exit(1)
