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
CLIENT_FILE = ROOT/'calendar-client.json'
AUTH_URI = 'https://accounts.google.com/o/oauth2/auth'
TOKEN_URI = 'https://oauth2.googleapis.com/token'


def load_client_config(source=None):
    if source is not None:
        return json.loads(Path(source).read_text())
    if CLIENT_FILE.exists():
        return json.loads(CLIENT_FILE.read_text())
    # Older installs stored these client fields in the authorized-user token.
    # Build the installed-app config in memory so reconnect can use its own client.
    user = json.loads(FILE.read_text())
    return {'installed': {
        'client_id': user['client_id'],
        'client_secret': user['client_secret'],
        'auth_uri': AUTH_URI,
        'token_uri': TOKEN_URI,
        'redirect_uris': ['http://localhost'],
    }}


def store_client_config(config):
    ROOT.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode='w', dir=ROOT, delete=False) as fp:
        json.dump(config, fp)
        os.chmod(fp.name, 0o600)
    os.replace(fp.name, CLIENT_FILE)


def store(credentials):
    if not credentials.refresh_token:
        raise ValueError('Missing refresh token')
    ROOT.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode='w', dir=ROOT, delete=False) as fp:
        fp.write(credentials.to_json())
    os.replace(fp.name, FILE)


def main():
    os.umask(0o077)
    if len(sys.argv) == 3 and sys.argv[1] == 'install-client':
        source = Path(sys.argv[2])
        if not source.is_file() or source.stat().st_size > 65536:
            raise ValueError('Invalid client file')
        installed = load_client_config(source)['installed']
        if installed['auth_uri'] != AUTH_URI or installed['token_uri'] != TOKEN_URI:
            raise ValueError('Unexpected OAuth endpoint')
        if not all(isinstance(installed.get(k), str) and installed[k].strip()
                   for k in ('client_id', 'client_secret')):
            raise ValueError('Invalid desktop client')
        fields = {k: installed[k] for k in ('client_id','client_secret','auth_uri','token_uri')}
        fields['redirect_uris'] = ['http://localhost']
        store_client_config({'installed': fields})
        return
    if len(sys.argv) in (2, 3) and sys.argv[1]=='connect':
        explicit_client = len(sys.argv) == 3
        config = load_client_config(sys.argv[2] if explicit_client else None)
        installed = config['installed']
        if installed['auth_uri'] != AUTH_URI or installed['token_uri'] != TOKEN_URI:
            raise ValueError('Unexpected OAuth endpoint')
        flow = InstalledAppFlow.from_client_config(config, scopes=[SCOPE], autogenerate_code_verifier=True)
        credentials = flow.run_local_server(
            host='127.0.0.1', port=0, authorization_prompt_message=None,
            success_message='Scratchpad: Voit sulkea tämän välilehden.',
            timeout_seconds=1200, access_type='offline', prompt='select_account consent')
        if set(credentials.granted_scopes or credentials.scopes or []) != {SCOPE}:
            raise ValueError('Unexpected scopes')
        store(credentials)
        if explicit_client:
            store_client_config(config)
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
