// Stateless, portable HTTPS reverse-proxy backend for the Scratchpad PWA.
// Bind only to loopback. A TLS frontend must preserve the configured public Host.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const issuer='https://gateway.test.gcp.gapps.fi';
const allowed=new Set(['odoo_search_projects','odoo_search_tasks','odoo_get_my_profile','odoo_get_capabilities']);
export function validRPC(data){
  if(data?.jsonrpc!=='2.0'||Array.isArray(data))return false;
  if(['initialize','notifications/initialized'].includes(data.method))return true;
  if(data.method==='tools/call'){
    const {name,arguments:a}=data.params||{};
    if(name==='odoo_list_my_timesheets')return !!a?.start_date && a.start_date===a.end_date && Object.keys(a).length===2;
    if(name==='odoo_preview_timesheet'||name==='odoo_create_timesheet'){
      const e=a?.entry;
      const create=name==='odoo_create_timesheet';
      return !!e && Object.keys(a).length===(create?2:1) && (!create || (typeof a.preview_id==='string' && !!a.preview_id.trim()))
        && Object.keys(e).length===5 && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && Number.isInteger(e.minutes) && e.minutes>0
        && Number.isInteger(e.project_id) && e.project_id>0 && (e.task_id===null || Number.isInteger(e.task_id)&&e.task_id>0)
        && typeof e.description==='string' && !!e.description.trim();
    }
  }
  return data.method==='tools/call' && allowed.has(data.params?.name);
}
export function validGrant(body,origin){
  const p=new URLSearchParams(body);
  const fields={grant_type:'authorization_code',client_id:'scratchpad',resource:issuer+'/servers/odoo',redirect_uri:origin+'/callback'};
  return [...p.keys()].length===6 && Object.entries(fields).every(([k,v])=>p.get(k)===v)
    && !!p.get('code') && /^[A-Za-z0-9._~-]{43,128}$/.test(p.get('code_verifier'));
}
const types={'.md':'text/plain','.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
export function archiveRoute(archive,path,method){
  if(!archive)return false;
  const repo=new URL(archive);
  if(repo.protocol!=='https:' && !(repo.protocol==='http:' && ['127.0.0.1','localhost'].includes(repo.hostname)))return false;
  if(!/^\/[\w.-]+\/scratchpad-drive$/.test(repo.pathname)||repo.username||repo.password||repo.search||repo.hash)return false;
  const root='/api/v1/repos'+repo.pathname;
  if(method==='POST')return path===root+'/contents';
  return method==='GET' && (path==='/api/v1/user'||path===root||path===root+'/contents'||path===root+'/commits'||
    (path.startsWith(root+'/commits/')&&/^[a-f0-9]{40,64}$/i.test(path.slice(root.length+9)))||(path.startsWith(root+'/contents/') &&
    /^[a-zA-Z0-9_-]+\/(metadata\.json|document\.(txt|md|json)|draft\.md|spreadsheet\.(csv|json)|presentation\.(txt|json)|original\.bin)$/.test(path.slice(root.length+10))));
}
export function serve(root,origin,archive=process.env.SCRATCHPAD_GITEA_REPO){
  const site=new URL(origin);
  if(site.origin!==origin || (site.protocol!=='https:' && site.hostname!=='127.0.0.1'))throw Error('Use an HTTPS origin or loopback.');
  return createServer(async(req,res)=>{
    const end=(status,body='')=>{res.statusCode=status;res.end(body)};
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"frame-ancestors 'none'");
    try{
      const path=new URL(req.url,origin).pathname;
      // GKE's HTTP health probe may use a service IP Host header. Keep this
      // endpoint independent of the public app Host while protecting app routes.
      if(path==='/healthz')return req.method==='GET'?end(200,'ok'):end(405);
      if(req.headers.host!==site.host)return end(403);
      if(path.startsWith('/relay/gitea/')){
        const target=path.slice('/relay/gitea'.length);
        if(!archiveRoute(archive,target,req.method)||req.headers['x-scratchpad-archive']!==archive ||
           req.headers['sec-fetch-site']!=='same-origin'||(req.method==='POST'&&req.headers.origin!==origin)||
           !/^token [a-zA-Z0-9_-]+$/.test(req.headers.authorization||''))return end(403);
        const headers={Authorization:req.headers.authorization,Accept:'application/json'};
        let body;
        if(req.method==='POST'){
          body='';
          req.setEncoding('utf8');
          for await(const part of req){body+=part;if(body.length>8388608)return end(413)}
          const change=JSON.parse(body);
          if(!Array.isArray(change.files)||!change.files.length||!change.files.every(f=>
            ['create','update'].includes(f.operation)&&/^[\w-]+\/(metadata\.json|document\.txt|draft\.md)$/.test(f.path)))return end(400);
          headers['Content-Type']='application/json';
        }
        const dest=new URL(target,archive);
        const params=new URL(req.url,origin).searchParams;
        if(target.endsWith('/commits')){
          const document=params.get('path')||'';
          if(!/^[\w-]+\/metadata\.json$/.test(document))return end(400);
          dest.searchParams.set('path',document);
          dest.searchParams.set('limit','100');
        }
        const ref=params.get('ref');
        if(ref)dest.searchParams.set('ref',ref);
        const upstream=await fetch(dest,{method:req.method,headers,body,redirect:'error',signal:AbortSignal.timeout(30000)});
        res.setHeader('Content-Type','application/json');
        return end(upstream.status,Buffer.from(await upstream.arrayBuffer()));
      }
      if(['/relay/odoo/token','/relay/odoo/mcp'].includes(path)){
        if(req.method!=='POST'||req.headers.origin!==origin)return end(403);
        let body='';
        req.setEncoding('utf8');
        for await(const part of req){body+=part;if(body.length>65536)return end(413)}
        const token=path.endsWith('/token');
        const headers={};
        if(token){
          if(!validGrant(body,origin))return end(400);
          headers['Content-Type']='application/x-www-form-urlencoded';
        }else{
          if(!validRPC(JSON.parse(body))||!/^Bearer [^\s]+$/.test(req.headers.authorization||''))return end(403);
          headers['Content-Type']='application/json';
          headers.Accept='application/json, text/event-stream';
          for(const k of ['authorization','mcp-session-id','mcp-protocol-version'])if(req.headers[k])headers[k]=req.headers[k];
        }
        const result=await fetch(issuer+(token?'/token':'/servers/odoo'),{method:'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(30000)});
        for(const k of ['content-type','mcp-session-id'])if(result.headers.has(k))res.setHeader(k,result.headers.get(k));
        return end(result.status,Buffer.from(await result.arrayBuffer()));
      }
      if(!['GET','HEAD'].includes(req.method))return end(405);
      const file=path==='/'?'index.html':path==='/callback'?'odoo-callback.html':path.slice(1);
      if(!/^[a-zA-Z0-9_-][a-zA-Z0-9_./-]*$/.test(file)||file.includes('..')||!Object.hasOwn(types,extname(file)))return end(404);
      const content=await readFile(resolve(root,file));
      res.setHeader('Content-Type',types[extname(file)]);
      end(200,content);
    }catch(error){end(error.code==='ENOENT'?404:error instanceof SyntaxError?400:502)}
  });
}
export async function start(){
  if (!process.argv[2]) throw Error("Usage: node serve-web.mjs APP_DIRECTORY");
  const port=Number(process.env.PORT||18766);
  const origin=process.env.SCRATCHPAD_ORIGIN||'http://127.0.0.1:'+port;
  const root=resolve(process.argv[2]);
  await readFile(resolve(root,'manifest.webmanifest'));
  const bind=process.env.SCRATCHPAD_BIND==='0.0.0.0'?'0.0.0.0':'127.0.0.1';
  serve(root,origin).listen(port,bind,()=>console.log(origin));
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await start();
