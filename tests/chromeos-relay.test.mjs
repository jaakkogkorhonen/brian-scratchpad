import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveRoute,validRPC,validGrant} from '../scripts/serve-chromeos.mjs';

test('Odoo relay denies time writes, arbitrary tools, and batches',()=>{
  const call=name=>({jsonrpc:'2.0',method:'tools/call',params:{name}});
  assert.equal(validRPC(call('odoo_search_tasks')),true);
  assert.equal(validRPC(call('odoo_create_timesheet')),false);
  assert.equal(validRPC([call('odoo_search_tasks')]),false);
});
test('OAuth exchange binds code to client, resource, PKCE and same origin',()=>{
  const origin='http://127.0.0.1:18766';
  const data=new URLSearchParams({client_id:'scratchpad',code:'code',grant_type:'authorization_code',code_verifier:'a'.repeat(43),redirect_uri:origin+'/callback',resource:'https://gateway.test.gcp.gapps.fi/servers/odoo'});
  assert.ok(validGrant(data,origin));
  assert.ok(!validGrant(data,'https://different.example'));
  data.append('redirect_uri',origin+'/callback');
  assert.ok(!validGrant(data,origin));
});
test('Gitea relay exposes only the configured archive and permitted paths',()=>{
  const archive='https://git.example/owner/scratchpad-drive';
  const accepts=(path,method='GET')=>archiveRoute(archive,'/api/v1/repos/owner/scratchpad-drive'+path,method);
  assert.ok(accepts('/contents','POST'));
  assert.ok(accepts('/contents/test-id/document.txt'));
  assert.ok(!accepts('/contents/test-id/other.txt'));
  assert.ok(!accepts('/contents','DELETE'));
  assert.ok(!accepts('/hooks','POST'));
  assert.ok(!archiveRoute(archive,'/api/v1/repos/other/scratchpad-drive','GET'));
});
test('archive history is scoped to the configured repository',()=>{
  const base='https://git.example/owner/scratchpad-drive';
  const commits='/api/v1/repos/owner/scratchpad-drive/commits/';
  assert.ok(archiveRoute(base,commits+'a'.repeat(40),'GET'));
  assert.ok(!archiveRoute(base,commits+'../another','GET'));
});
test('a single timesheet needs an exact entry and a preview for creation',()=>{
  const entry={date:'2026-01-02',minutes:15,description:'Review',project_id:3,task_id:null};
  const valid=args=>validRPC({jsonrpc:'2.0',method:'tools/call',params:{name:'odoo_create_timesheet',arguments:args}});
  assert.equal(valid({entry}),false);
  assert.equal(valid({entry,preview_id:'review'}),true);
  assert.equal(valid({entry:{...entry,employee_id:2},preview_id:'review'}),false);
});
