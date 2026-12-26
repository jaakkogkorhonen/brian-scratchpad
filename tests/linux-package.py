"""Run against the unpacked Linux launcher with no user files or network services."""
import http.client
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

exe = Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory() as root:
    env = dict(HOME=root, PATH=os.environ['PATH'], SCRATCHPAD_PROFILE='pilot',
               SCRATCHPAD_ADDR='127.0.0.1:18769')
    for attempt in range(2):
        app = subprocess.Popen([exe], env=env, stdout=subprocess.PIPE, text=True)
        try:
            assert env['SCRATCHPAD_ADDR'] in app.stdout.readline()
            code = app.stdout.readline().strip().split()[-1]
            def request(path, data=None, headers=None):
                connection = http.client.HTTPConnection(env['SCRATCHPAD_ADDR'], timeout=10)
                connection.request('GET' if data is None else 'POST', path, data, headers or {})
                response = connection.getresponse()
                body = response.read()
                connection.close()
                return response, body
            assert request('/api/state')[0].status == 401
            form = {'Origin': 'http://'+env['SCRATCHPAD_ADDR'], 'Content-Type':'application/x-www-form-urlencoded'}
            response, _ = request('/unlock','code='+code, form)
            assert response.status == 303
            assert request('/unlock','code='+code, form)[0].status != 303
            headers = {'Cookie':response.getheader('Set-Cookie').split(';')[0]}
            assert request('/',headers=headers)[0].status == 200
            state = json.loads(request('/api/state',headers=headers)[1])
            if not attempt:
                headers.update({'X-Scratchpad':state['token'], 'Content-Type':'application/json','Origin':form['Origin']})
                payload = json.dumps({'title':'Linux-paketin käynnistyskoe','kind':'task'})
                assert request('/api/save',payload,headers)[0].status in (200,201)
            else:
                assert state['items'][0]['title'] == 'Linux-paketin käynnistyskoe'
        finally:
            app.kill()
            app.wait()
    backup = Path(root)/'backup.db'
    subprocess.run([exe,'backup',backup],env=env,check=True)
    env['SCRATCHPAD_PROFILE']='restored'
    subprocess.run([exe,'restore',backup],env=env,check=True)
    print('Linux package: session, save, forced restart, backup and restore passed')
