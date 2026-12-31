const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const root=path.resolve(__dirname,'..');
async function freePort(){const s=net.createServer();s.listen(0,'127.0.0.1');await once(s,'listening');const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function openServer(mode,dir,cloud=false){
 const port=await freePort(),url='http://127.0.0.1:'+port,origin=cloud?'https://fixture.onrender.com':url;
 const env={...process.env,PG_CLOUD:cloud?'1':'0',NODE_ENV:cloud?'production':'test',RENDER:'false',RENDER_EXTERNAL_URL:cloud?origin:'',PUBLIC_ORIGIN:'',PORT:String(port),DB_HOST:'example.invalid',DB_USER:'fixture',DB_PASSWORD:mode==='config'?'':'fixture',DB_NAME:'podologia',DB_SSL_CA:mode==='missing'?path.join(dir,'absent.pem'):'',DB_SSL_CA_PEM:'',ADMIN_EMAIL:'',ADMIN_PASSWORD:'',PG_TEST_MODE:mode,PG_TEST_STATE:path.join(dir,'state.json')};
 const child=spawn(process.execPath,['--require',path.join(__dirname,'mysql-mock.cjs'),path.join(root,'server.js')],{cwd:dir,env,stdio:['ignore','pipe','pipe']});
 let log='';child.stdout.on('data',d=>log+=d);child.stderr.on('data',d=>log+=d);
 let ready=false;for(let i=0;i<120;i++){try{if((await fetch(url+'/healthz')).ok){ready=true;break;}}catch{}if(child.exitCode!==null)break;await new Promise(r=>setTimeout(r,50));}
 if(!ready){child.kill();throw Error('HTTP not available: '+log);}
 const request=(route,{method='GET',body,cookie,extra={}}={})=>fetch(url+route,{method,headers:{...(body!==undefined?{'Content-Type':'application/json','X-PodoGestor-Request':'1',Origin:origin}:{}),...(cookie?{Cookie:cookie}:{}),...extra},body:body===undefined?undefined:JSON.stringify(body)});
 const login=async(email='admin@example.invalid',password='temporary-test-password')=>{
   const r=await request('/api/login',{method:'POST',body:{email,password}});return {r,user:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};
 };
 const close=async()=>{if(child.exitCode===null){child.kill();await once(child,'exit');}};
 return {url,origin,request,login,close,logs:()=>log};
}
async function withServer(mode,fn,cloud=false){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pg-v4-'));let s;
 try{s=await openServer(mode,dir,cloud);await fn(s,dir);}finally{if(s)await s.close();fs.rmSync(dir,{recursive:true,force:true});}
}
test('HTTP alive without MySQL config and safe error',()=>withServer('config',async s=>{
 assert.equal((await s.request('/healthz')).status,200);const r=await s.request('/api/health');assert.equal(r.status,503);assert.equal((await r.json()).code,'CONFIG');
}));
test('custom CA absent and denied credentials show diagnostics',async()=>{
 await withServer('missing',async s=>{const r=await s.request('/api/health');assert.equal((await r.json()).code,'CA_MISSING');});
 await withServer('denied',async s=>{const r=await s.request('/api/health');const j=await r.json();assert.equal(j.code,'ER_ACCESS_DENIED_ERROR');assert.ok(!JSON.stringify(j).includes('secret-fixture'));},true);
});
test('Render mode serves same-origin assets, CSP and Secure cookies; invalid login rejected',()=>withServer('ok',async s=>{
 const page=await s.request('/');assert.equal(page.status,200);assert.match(page.headers.get('content-security-policy'),/script-src 'self'/);assert.ok(!page.headers.get('content-security-policy').includes("script-src 'unsafe-inline'"));assert.match(await page.text(),/app.js/);
 assert.equal((await s.request('/app.js')).status,200);assert.equal((await s.request('/.env')).status,404);
 const h=await (await s.request('/api/health')).json();assert.equal(h.tables,8);assert.equal(h.sessions,true);assert.equal(h.hasActiveUser,null);
 assert.equal((await s.request('/api/tables/pacientes')).status,401);
 assert.equal((await s.login('admin@example.invalid','wrong')).r.status,401);
 const {r,user,cookie}=await s.login();assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/__Host-pg_session=.*HttpOnly.*Secure.*SameSite=Strict/i);assert.ok(!('senha_hash' in user));assert.equal((await s.request('/api/me',{cookie})).status,200);
 assert.equal((await s.request('/api/logout',{method:'POST',body:{},cookie,extra:{Origin:'https://other.invalid'}})).status,403);
 assert.equal((await s.request('/api/logout',{method:'POST',body:{},cookie,extra:{'X-PodoGestor-Request':''}})).status,403);
 assert.equal((await s.request('/api/logout',{method:'POST',body:{},cookie})).status,200);assert.equal((await s.request('/api/me',{cookie})).status,401);
},true));
test('Legacy migration and opaque session survive simulated server restart',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pg-restart-'));let s;
 try{
 s=await openServer('ok',dir);const {r,cookie}=await s.login();assert.equal(r.status,200);await s.close();
 const state=JSON.parse(fs.readFileSync(path.join(dir,'state.json')));assert.match(state.usuarios[0].senha_hash,/^scrypt\$/);assert.notEqual(state.podogestor_sessoes[0].token_hash,cookie.split('=')[1]);
 s=await openServer('ok',dir);assert.equal((await s.request('/api/me',{cookie})).status,200);
 }finally{if(s)await s.close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('Role enforcement: reception cannot read prontuario or change clinical data',()=>withServer('ok',async s=>{
 const {cookie,r}=await s.login('recep@example.invalid');assert.equal(r.status,200);
 assert.equal((await s.request('/api/tables/prontuarios',{cookie})).status,403);
 const rows=await (await s.request('/api/tables/pacientes',{cookie})).json();assert.ok(!('alergias' in rows[0]));
 const p=rows[0];const upd=await s.request('/api/tables/pacientes',{method:'PATCH',cookie,body:{upserts:[{...p,nome:'Nome atualizado',alergias:'APAGAR'}],expected:[p],deletes:[]}});assert.equal(upd.status,200);
 const ad=await s.login();const real=await (await s.request('/api/tables/pacientes',{cookie:ad.cookie})).json();assert.equal(real[0].alergias,'Dado estritamente fictício');assert.equal(real[0].nome,'Nome atualizado');
 assert.equal((await s.request('/api/tables/usuarios',{method:'PATCH',cookie,body:{upserts:[],deletes:[],expected:[]}})).status,403);
}));
test('Optimistic write conflict, audit protected, completion generates revenue once',()=>withServer('ok',async s=>{
 const {cookie}=await s.login();
 const rows=await (await s.request('/api/tables/pacientes',{cookie})).json(),p=rows[0];
 const update={upserts:[{...p,nome:'Novo nome'}],deletes:[],expected:[p]};
 assert.equal((await s.request('/api/tables/pacientes',{method:'PATCH',cookie,body:update})).status,200);
 assert.equal((await s.request('/api/tables/pacientes',{method:'PATCH',cookie,body:update})).status,409);
 assert.equal((await s.request('/api/tables/auditoria_lgpd',{method:'PATCH',cookie,body:{upserts:[],deletes:[],expected:[]}})).status,403);
 const logs=await (await s.request('/api/tables/auditoria_lgpd',{cookie})).json();assert.ok(logs.some(x=>x.acao==='ATUALIZAR'));
 const podo=await s.login('podo@example.invalid');const ag={id:'ag-1',tipo:'CONSULTA',data:'2026-01-01',paciente_id:'pac-1',valor:'120.00',status:'CONCLUIDA'};
 assert.equal((await s.request('/api/tables/agendamentos',{method:'PATCH',cookie:podo.cookie,body:{upserts:[ag],deletes:[],expected:[]}})).status,200);
 assert.equal((await s.request('/api/tables/financeiro',{cookie:podo.cookie})).status,403);
 const fin=await (await s.request('/api/tables/financeiro',{cookie})).json();assert.equal(fin.filter(x=>x.agendamento_id==='ag-1').length,1);
 const agRows=await (await s.request('/api/tables/agendamentos',{cookie})).json();
 assert.equal((await s.request('/api/tables/agendamentos',{method:'PATCH',cookie:podo.cookie,body:{upserts:[{...agRows[0],sala:'Outra'}],deletes:[],expected:agRows}})).status,200);
 assert.equal((await (await s.request('/api/tables/financeiro',{cookie})).json()).length,1);
}));
test('Password change revokes old sessions and hashes new password',()=>withServer('ok',async s=>{
 const first=await s.login(),second=await s.login();
 const r=await s.request('/api/password',{method:'POST',cookie:first.cookie,body:{oldPass:'temporary-test-password',newPass:'another-test-password'}});
 assert.equal(r.status,200);const newCookie=r.headers.get('set-cookie').split(';')[0];
 assert.equal((await s.request('/api/me',{cookie:first.cookie})).status,401);assert.equal((await s.request('/api/me',{cookie:second.cookie})).status,401);
 assert.equal((await s.request('/api/me',{cookie:newCookie})).status,200);assert.equal((await s.login('admin@example.invalid','another-test-password')).r.status,200);
}));
test('Rate limit prevents repeated attempts',()=>withServer('ok',async s=>{
 for(let i=0;i<10;i++)assert.equal((await s.login('admin@example.invalid','wrong')).r.status,401);
 assert.equal((await s.login('admin@example.invalid','wrong')).r.status,429);
}));
