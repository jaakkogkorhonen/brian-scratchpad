"""Small, standalone Google Drive/Docs adapter for Scratchpad."""
import base64
import http.server
import json
import os
import secrets
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path

SCOPES = ['https://www.googleapis.com/auth/drive.readonly',
          'https://www.googleapis.com/auth/documents']
ROOT = Path(os.environ.get('SCRATCHPAD_GOOGLE_CONFIG', Path.home()/'.config/brian-scratchpad/google'))
TOKEN_FILE = ROOT/'drive-user.json'
CLIENT_FILE = ROOT/'calendar-client.json'
AUTH_URI = 'https://accounts.google.com/o/oauth2/auth'
TOKEN_URI = 'https://oauth2.googleapis.com/token'
API = 'https://www.googleapis.com/drive/v3'
DOCS = 'https://docs.googleapis.com/v1'
SHEETS = 'https://sheets.googleapis.com/v4'
SLIDES = 'https://slides.googleapis.com/v1'
FIELDS = 'id,name,mimeType,version,modifiedTime,parents,webViewLink,headRevisionId'


class DriveError(Exception):
    pass


def load_client():
    if CLIENT_FILE.exists():
        value = json.loads(CLIENT_FILE.read_text())
    else:
        cal = json.loads((ROOT/'calendar-user.json').read_text())
        value = {'installed': {'client_id': cal['client_id'], 'client_secret': cal['client_secret'],
                  'auth_uri': AUTH_URI, 'token_uri': TOKEN_URI, 'redirect_uris': ['http://localhost']}}
    item = value.get('installed') or value.get('web')
    if not item or item.get('auth_uri') != AUTH_URI or item.get('token_uri') != TOKEN_URI:
        raise DriveError('Google OAuth client config is missing or has unexpected endpoints')
    return item


def save_token(token):
    ROOT.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile('w', dir=ROOT, delete=False) as fp:
        json.dump(token, fp)
        os.chmod(fp.name, 0o600)
    os.replace(fp.name, TOKEN_FILE)


def google_http(url, method='GET', data=None, headers=None):
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=60) as response:
            return response.read(), response.headers
    except urllib.error.HTTPError as exc:
        raise DriveError('Google API request failed (%s)' % exc.code) from None


def token_request(url, fields):
    body, _ = google_http(url, 'POST', urllib.parse.urlencode(fields).encode(),
                   {'Content-Type': 'application/x-www-form-urlencoded'})
    return json.loads(body)


def login():
    client = load_client()
    state, verifier = secrets.token_urlsafe(24), secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(__import__('hashlib').sha256(verifier.encode()).digest()).decode().rstrip('=')
    received = {}

    class Callback(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            query = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
            if query.get('state', [''])[0] != state:
                self.send_response(400)
                self.end_headers()
                return
            ok = bool(query.get('code')) and not query.get('error')
            if ok:
                try:
                    result = token_request(TOKEN_URI, {'grant_type': 'authorization_code', 'client_id': client['client_id'],
                        'client_secret': client.get('client_secret', ''), 'code': query['code'][0], 'redirect_uri': redirect,
                        'code_verifier': verifier})
                    if set(result.get('scope', '').split()) != set(SCOPES) or 'refresh_token' not in result:
                        raise DriveError('Google returned unexpected Drive permissions')
                    result['scopes'] = result['scope'].split()
                    result['expires_at'] = time.time() + int(result.get('expires_in', 3600))
                    save_token(result)
                    received['saved_ok'] = True
                except Exception as exc:
                    received['failure'] = type(exc).__name__
                    ok = False
            else:
                received['failure'] = 'OAuth denied'
            self.send_response(200 if ok else 400)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            message = 'Drive-yhteys on valmis. Palaa Muistilehtiöön.' if ok else 'Drive-kirjautuminen epäonnistui. Palaa Muistilehtiöön.'
            self.wfile.write(('<title>Scratchpad</title><script>history.replaceState(null,"","/")</script>'+message).encode())
        def log_message(self, *_):
            pass

    server = http.server.HTTPServer(('127.0.0.1', 0), Callback)
    redirect = 'http://127.0.0.1:%d/' % server.server_port
    params = {'client_id': client['client_id'], 'redirect_uri': redirect, 'response_type': 'code',
              'scope': ' '.join(SCOPES), 'access_type': 'offline', 'prompt': 'consent select_account',
              'state': state, 'code_challenge': challenge, 'code_challenge_method': 'S256'}
    url = AUTH_URI + '?' + urllib.parse.urlencode(params)
    if os.environ.get('SCRATCHPAD_LOGIN_IN_TAB') == '1':
        print(url, flush=True)
    else:
        webbrowser.open(url)
    server.timeout = 1
    deadline = time.monotonic() + 180
    try:
        while not received and time.monotonic() < deadline:
            server.handle_request()
    finally:
        server.server_close()
    if received.get('saved_ok') is not True:
        raise DriveError('Google Drive login was not completed')


class Client:
    def __init__(self, browser_access=None):
        if browser_access:
            self.token = {'access_token': browser_access, 'expires_at': float('inf')}
            return
        if not TOKEN_FILE.exists():
            raise DriveError('Google Drive sign-in required; run drive --login')
        self.client = load_client()
        self.token = json.loads(TOKEN_FILE.read_text())
        if set(self.token.get('scopes', [])) != set(SCOPES):
            raise DriveError('Drive grant scope mismatch; run drive --login')
        self.refresh()

    def refresh(self):
        if self.token.get('expires_at', 0) > time.time() + 60:
            return
        result = token_request(TOKEN_URI, {'grant_type':'refresh_token', 'client_id':self.client['client_id'],
            'client_secret':self.client.get('client_secret', ''), 'refresh_token':self.token['refresh_token']})
        self.token.update(result)
        self.token['expires_at'] = time.time() + int(result.get('expires_in', 3600))
        save_token(self.token)

    def request(self, url, method='GET', data=None, content_type='application/json'):
        self.refresh()
        headers = {'Authorization': 'Bearer '+self.token['access_token']}
        if data is not None:
            headers['Content-Type'] = content_type
        body, _ = google_http(url, method, data, headers)
        return body

    def json(self, url, method='GET', data=None):
        return json.loads(self.request(url, method, data))

    def account(self):
        return self.json(API+'/about?fields=user(permissionId)').get('user', {}).get('permissionId', '')


def metadata(client, file_id):
    q = urllib.parse.urlencode({'fields': FIELDS})
    return client.json('%s/files/%s?%s' % (API, urllib.parse.quote(file_id, safe=''), q))


def list_all(client):
    cursor = client.json(API+'/changes/startPageToken')['startPageToken']
    result, todo = [], ['root']
    seen = set()
    while todo:
        parents = [item for item in todo[:40] if item not in seen]
        del todo[:40]
        if not parents:
            continue
        seen.update(parents)
        clauses = ["'%s' in parents" % item.replace("'", "\\'") for item in parents]
        token = None
        while True:
            args = {'q': '('+' or '.join(clauses)+') and trashed = false',
                    'pageSize': '1000', 'fields': 'nextPageToken,incompleteSearch,files('+FIELDS+')'}
            if token: args['pageToken'] = token
            data = client.json(API+'/files?'+urllib.parse.urlencode(args))
            if data.get('incompleteSearch'):
                raise DriveError('Incomplete file list')
            for f in data.get('files', []):
                result.append(f)
                if f.get('mimeType') == 'application/vnd.google-apps.folder':
                    todo.append(f['id'])
            token = data.get('nextPageToken')
            if not token: break
    return {'files': result, 'cursor': cursor, 'account': client.account()}


def changes(client, cursor):
    latest, token = {}, cursor
    try:
        while True:
            args = {'pageToken': token, 'pageSize': '1000', 'restrictToMyDrive': 'true', 'includeRemoved': 'true',
                    'fields': 'nextPageToken,newStartPageToken,changes(fileId,removed,file('+FIELDS+',trashed))'}
            page = client.json(API+'/changes?'+urllib.parse.urlencode(args))
            for change in page.get('changes', []):
                f = change.get('file')
                if f and f.get('mimeType') == 'application/vnd.google-apps.folder':
                    full = list_all(client)
                    full['incremental'] = False
                    return full
                if change.get('removed') or not f or f.get('trashed'):
                    latest[change['fileId']] = None
                else:
                    latest[change['fileId']] = f
            if not page.get('nextPageToken'):
                token = page.get('newStartPageToken', token)
                break
            token = page['nextPageToken']
    except DriveError as exc:
        if '410' in str(exc) or '400' in str(exc) or 'invalid' in str(exc).lower():
            full = list_all(client)
            full['incremental'] = False
            return full
        raise
    return {'files': [f for f in latest.values() if f],
            'removed': [key for key, f in latest.items() if not f], 'cursor': token,
            'incremental': True, 'account': client.account()}


def export(client, file_id, mime):
    url = API+'/files/'+urllib.parse.quote(file_id, safe='')+'/export?'+urllib.parse.urlencode({'mimeType':mime})
    return client.request(url)


def doc_structure(client, file_id):
    return client.json(DOCS+'/documents/'+urllib.parse.quote(file_id, safe='')+'?includeTabsContent=true')


def doc_text(content):
    return ''.join(el.get('textRun', {}).get('content', '') for element in content
                   for el in element.get('paragraph', {}).get('elements', []))


def fetch(client, file_id):
    file = metadata(client, file_id)
    kind = file.get('mimeType')
    assets = {}
    text = ''
    if kind == 'application/vnd.google-apps.document':
        structure = doc_structure(client, file_id)
        tabs = structure.get('tabs', [])
        content = tabs[0]['documentTab']['body']['content'] if len(tabs) == 1 and not tabs[0].get('childTabs') else []
        if content and all('paragraph' in item or 'sectionBreak' in item for item in content):
            text = doc_text(content)
        else:
            text = export(client, file_id, 'text/plain').decode('utf-8-sig', 'replace')
        assets['document.txt'] = base64.b64encode(text.encode()).decode()
        assets['document.md'] = base64.b64encode(export(client, file_id, 'text/markdown')).decode()
        assets['document.json'] = base64.b64encode(json.dumps(structure, ensure_ascii=False).encode()).decode()
    elif kind == 'application/vnd.google-apps.spreadsheet':
        sheet = client.json(SHEETS+'/spreadsheets/'+urllib.parse.quote(file_id, safe='')+'?includeGridData=true')
        csv = export(client, file_id, 'text/csv')
        text = csv.decode('utf-8', 'replace')
        assets['spreadsheet.csv'] = base64.b64encode(csv).decode()
        assets['spreadsheet.json'] = base64.b64encode(json.dumps(sheet, ensure_ascii=False).encode()).decode()
    elif kind == 'application/vnd.google-apps.presentation':
        slides = client.json(SLIDES+'/presentations/'+urllib.parse.quote(file_id, safe=''))
        text = export(client, file_id, 'text/plain').decode('utf-8', 'replace')
        assets['presentation.txt'] = base64.b64encode(text.encode()).decode()
        assets['presentation.json'] = base64.b64encode(json.dumps(slides, ensure_ascii=False).encode()).decode()
    elif kind and kind.startswith('application/vnd.google-apps.'):
        raise DriveError('Unsupported Google Workspace file type: '+kind)
    else:
        body = client.request(API+'/files/'+urllib.parse.quote(file_id, safe='')+'?alt=media')
        assets['original.bin'] = base64.b64encode(body).decode()
    if metadata(client, file_id).get('version') != file.get('version'):
        raise DriveError('file changed while it was being fetched; retry')
    return {'file': file, 'files': assets, 'text': text, 'account': client.account()}


class SourceChanged(DriveError):
    pass


def publish(client, request):
    file_id = request.get('id')
    if not file_id or request.get('version') is None or not isinstance(request.get('text'), str):
        raise DriveError('publish requires id, version, and text')
    account = client.account()
    if not request.get('account') or request['account'].casefold() != account.casefold():
        raise DriveError('publish account mismatch')
    file = metadata(client, file_id)
    if file.get('mimeType') != 'application/vnd.google-apps.document':
        raise DriveError('publish supports Google Docs only')
    doc = doc_structure(client, file_id)
    # Drive metadata may advance again after Docs has persisted the same revision.
    if request.get('docsRevision'):
        if doc.get('revisionId') != request['docsRevision']:
            raise SourceChanged('Docs revision changed')
    elif str(file.get('version')) != str(request['version']):
        raise SourceChanged('Drive version changed')
    if len(doc.get('tabs', [])) != 1 or doc['tabs'][0].get('childTabs'):
        raise DriveError('refusing to publish a document with multiple tabs')
    tab = doc['tabs'][0]
    body = tab['documentTab']['body']['content']
    if body and 'sectionBreak' in body[0] and body[0].get('endIndex') == 1:
        body = body[1:]
    if any('table' in e or 'tableOfContents' in e for e in body):
        raise DriveError('refusing to edit a document containing tables or a table of contents')
    for element in body:
        paragraph = element.get('paragraph')
        if paragraph is None:
            raise DriveError('refusing to edit a document with unsupported structural content')
        if any('textRun' not in item for item in paragraph.get('elements', [])):
            raise DriveError('refusing to edit a document with inline nontext content')
    current = doc_text(body)
    if not current.endswith('\n'):
        raise DriveError('Cannot verify document structure')
    if not request['text'].endswith('\n'):
        request['text'] += '\n'
    # Edit only the changed middle so existing paragraphs and styles survive.
    prefix = 0
    while prefix < min(len(current), len(request['text'])) and current[prefix] == request['text'][prefix]:
        prefix += 1
    suffix = 0
    while suffix < min(len(current)-prefix, len(request['text'])-prefix) and current[-1-suffix] == request['text'][-1-suffix]:
        suffix += 1
    old_end = len(current) - suffix
    new_end = len(request['text']) - suffix
    to_units = lambda s: len(s.encode('utf-16-le')) // 2
    start_index = 1 + to_units(current[:prefix])
    end_index = 1 + to_units(current[:old_end])
    # Legacy single-tab documents may omit tabId. An unqualified location
    # targets the first tab, which is the only one accepted above.
    target = {'tabId': tab['tabId']} if tab.get('tabId') else {}
    requests = []
    if end_index > start_index:
        requests.append({'deleteContentRange': {'range': {**target, 'startIndex': start_index, 'endIndex': end_index}}})
    if new_end > prefix:
        requests.append({'insertText': {'location': {**target, 'index': start_index}, 'text': request['text'][prefix:new_end]}})
    if metadata(client, file_id).get('version') != file.get('version'):
        raise SourceChanged('Drive version changed before publish')
    payload = json.dumps({'requests': requests, 'writeControl': {'requiredRevisionId': doc['revisionId']}}).encode()
    if requests:
        client.json(DOCS+'/documents/'+urllib.parse.quote(file_id, safe='')+':batchUpdate', 'POST', payload)
    verified = fetch(client, file_id)
    if verified['text'] != request['text'] and verified['text'] != request['text']+'\n':
        raise DriveError('publish completed but verification did not match submitted text')
    verified['account'] = account
    return verified


def main():
    os.umask(0o077)
    if sys.argv[1:] == ['--login']:
        login()
        return
    if sys.argv[1:]:
        raise DriveError('usage: drive [--login]')
    request = json.load(sys.stdin)
    if not isinstance(request, dict): raise DriveError('request must be a JSON object')
    client = Client(request.pop('browser_access', None)) if 'browser_access' in request else Client()
    action = request.get('action')
    if request.get('account') is not None and request['account'].casefold() != client.account().casefold():
        raise DriveError('request account mismatch')
    if action == 'list': result = list_all(client)
    elif action == 'changes': result = changes(client, request.get('cursor', ''))
    elif action == 'fetch': result = fetch(client, request.get('id', ''))
    elif action == 'publish': result = publish(client, request)
    else: raise DriveError('unknown action')
    print(json.dumps(result, ensure_ascii=False))


if __name__ == '__main__':
    try:
        main()
    except SourceChanged:
        sys.exit(3)
    except Exception as exc:
        print('Drive helper failed (%s): %s' % (type(exc).__name__, exc), file=sys.stderr)
        sys.exit(1)
