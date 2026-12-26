import importlib.util
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

MODULE = Path(__file__).parents[1] / 'scripts' / 'drive.py'
spec = importlib.util.spec_from_file_location('scratchpad_drive', MODULE)
drive = importlib.util.module_from_spec(spec)
spec.loader.exec_module(drive)


class FakeClient:
    def __init__(self):
        self.calls = []

    def account(self):
        return 'person@example.com'

    def json(self, url, method='GET', data=None):
        self.calls.append((url, method, data))
        if '/files? ' in url:
            return {}
        if '/files?' in url:
            from urllib.parse import parse_qs, urlsplit
            parent = parse_qs(urlsplit(url).query)['q'][0]
            if "'root'" in parent:
                return {'files': [{'id':'folder', 'name':'Folder', 'mimeType':'application/vnd.google-apps.folder'}]}
            if "'folder'" in parent:
                return {'files': [{'id':'doc', 'name':'Doc', 'mimeType':'application/vnd.google-apps.document'}]}
            return {'files': []}
        if '/changes/startPageToken' in url:
            return {'startPageToken':'next'}
        if 'tokeninfo' in url:
            return {'email':'person@example.com'}
        raise AssertionError(url)


class DriveTests(unittest.TestCase):
    def test_list_walks_my_drive_tree_and_returns_cursor(self):
        client = FakeClient()
        with patch.object(drive, 'metadata'):
            result = drive.list_all(client)
        self.assertEqual([f['id'] for f in result['files']], ['folder', 'doc'])
        self.assertEqual(result['cursor'], 'next')
        self.assertEqual(result['account'], 'person@example.com')

    def test_publish_requires_matching_account_before_metadata(self):
        client = FakeClient()
        with self.assertRaisesRegex(drive.DriveError, 'account mismatch'):
            drive.publish(client, {'id':'doc','version':'1','text':'hello','account':'other@example.com'})
        self.assertEqual(client.calls, [])

    def test_publish_refuses_non_docs_after_account_check(self):
        client = FakeClient()
        with patch.object(drive, 'metadata', return_value={'id':'f','mimeType':'text/plain'}):
            with self.assertRaisesRegex(drive.DriveError, 'Google Docs only'):
                drive.publish(client, {'id':'f','version':'1','text':'hello','account':'person@example.com'})


    def test_login_builds_loopback_handler(self):
        class StopBeforeNetwork(Exception):
            pass
        def start(address, handler):
            self.assertEqual(address, ('127.0.0.1', 0))
            self.assertTrue(issubclass(handler, drive.http.server.BaseHTTPRequestHandler))
            raise StopBeforeNetwork
        with patch.object(drive,'load_client',return_value={}), patch.object(drive.http.server,'HTTPServer',side_effect=start):
            with self.assertRaises(StopBeforeNetwork):
                drive.login()

    def test_tab_revision_and_utf16_offsets(self):
        client = FakeClient()
        doc = {'revisionId':'revision', 'tabs':[{'tabId':'tab1','documentTab':{'body':{'content':[
            {'sectionBreak':{}, 'endIndex':1},
            {'paragraph':{'elements':[{'textRun':{'content':'🌱A\n'}}]}}
        ]}}}]}
        file = {'id':'doc','version':'1','mimeType':'application/vnd.google-apps.document'}
        def capture(url, method='GET', data=None):
            self.assertEqual(method, 'POST')
            payload = json.loads(data)
            self.assertEqual(payload['writeControl']['requiredRevisionId'], 'revision')
            self.assertEqual(payload['requests'][0]['deleteContentRange']['range'],
                             {'tabId':'tab1','startIndex':3,'endIndex':4})
            self.assertEqual(payload['requests'][1]['insertText']['text'], 'B')
        client.json = capture
        with patch.object(drive,'metadata',return_value=file), patch.object(drive,'doc_structure',return_value=doc), patch.object(drive,'fetch',return_value={'text':'🌱B\n'}):
            drive.publish(client, {'id':'doc','account':client.account(),'version':'1','text':'🌱B'})
            with self.assertRaises(drive.SourceChanged):
                drive.publish(client, {'id':'doc','account':client.account(),'version':'1','text':'B','docsRevision':'older'})
            with self.assertRaises(drive.SourceChanged):
                drive.publish(client, {'id':'doc','account':client.account(),'version':'0','text':'B'})
            file['version']='2'
            del doc['tabs'][0]['tabId']
            calls = []
            client.json = lambda url, method, data: calls.append(json.loads(data))
            drive.publish(client, {'id':'doc','account':client.account(),'version':'1','text':'🌱B','docsRevision':'revision'})
            self.assertEqual(calls[0]['requests'][0]['deleteContentRange']['range'], {'startIndex':3,'endIndex':4})
            self.assertEqual(calls[0]['requests'][1]['insertText']['location'], {'index':3})
            self.assertEqual(calls[0]['writeControl']['requiredRevisionId'], 'revision')
            file['version']='1'
            doc['tabs'].append({'tabId':'tab2'})
            with self.assertRaisesRegex(drive.DriveError, 'multiple tabs'):
                drive.publish(client, {'id':'doc','account':client.account(),'version':'1','text':'🌱B'})

    def test_last_change_wins(self):
        client = FakeClient()
        client.json = lambda url: {'changes':[{'fileId':'id','file':{'id':'id'}},{'fileId':'id','removed':True}],'newStartPageToken':'next'}
        result = drive.changes(client,'current')
        self.assertEqual(result['files'],[])
        self.assertEqual(result['removed'],['id'])

if __name__ == '__main__':
    unittest.main()
