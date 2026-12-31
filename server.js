'use strict';
require('dotenv').config({path:require('path').join(__dirname,'.env')});
const express=require('express'), mysql=require('mysql2/promise'), fs=require('node:fs'), crypto=require('node:crypto'), path=require('node:path');
const auth=require('./auth');
const tables=require('./tables.json');
const app=express(), cloud=process.env.PG_CLOUD==='1'||process.env.RENDER==='true'||process.env.NODE_ENV==='production';
const port=Number(process.env.PORT||4000), dbName=process.env.DB_NAME||'podologia';
const cookieName=cloud?'__Host-pg_session':'pg_session';
const cookieOptions={httpOnly:true,secure:cloud,sameSite:'strict',path:'/'};
const sessionMs=8*60*60*1000;
const allowedOrigins=new Set([process.env.PUBLIC_ORIGIN,process.env.RENDER_EXTERNAL_URL].filter(Boolean).map(v=>new URL(v).origin));
let pool,ready=false,initializing;
class HttpError extends Error{constructor(status,code,message){super(message);this.status=status;this.code=code;}}
const setup=(code,message)=>new HttpError(503,code,message);
const fail=(status,code,message)=>{throw new HttpError(status,code,message);};
const q=x=>'\x60'+x+'\x60';
const wrap=f=>(req,res,next)=>Promise.resolve(f(req,res,next)).catch(next);
const active=u=>String(u?.ativo||'').trim().toLowerCase()==='true';
const role=u=>String(u?.perfil||'').trim().toUpperCase();
const access={
  ADMIN:Object.keys(tables),
  MANAGER:Object.keys(tables).filter(k=>k!=='prontuarios'),
  PODOLOGIST:['usuarios','servicos','pacientes','agendamentos','prontuarios','estoque'],
  RECEPTIONIST:['usuarios','servicos','pacientes','agendamentos','financeiro']
};
const writeAccess={
  ADMIN:Object.keys(tables).filter(k=>k!=='auditoria_lgpd'),
  MANAGER:['pacientes','agendamentos','financeiro','estoque'],
  PODOLOGIST:['pacientes','agendamentos','prontuarios','estoque'],
  RECEPTIONIST:['pacientes','agendamentos','financeiro']
};
const clinicalCols=['diabetico','hipertenso','anticoagulante','alergias','medicamentos','observacoes_clinicas'];
const clinical=u=>['ADMIN','PODOLOGIST'].includes(role(u));
const emailNorm=v=>typeof v==='string'?v.trim().toLowerCase():'';
const safeEmail=v=>v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
function publicUser(u){const {senha_hash,...rest}=u;return {...rest,perfil:role(u),ativo:active(u)?'true':'false'};}
function publicRow(k,row,user){if(k==='usuarios')return publicUser(row);if(k==='pacientes'&&!clinical(user)){const r={...row};for(const c of clinicalCols)delete r[c];return r;}return row;}

app.disable('x-powered-by');
if(cloud)app.set('trust proxy',1);
app.use((req,res,next)=>{
  res.set({
    'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
    'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    'Cache-Control':'no-store'
  });
  if(cloud)res.set('Strict-Transport-Security','max-age=31536000');
  next();
});
app.use('/api',(req,res,next)=>{
  if(['GET','HEAD','OPTIONS'].includes(req.method))return next();
  const origin=req.get('origin');
  const validOrigin=origin&&(cloud?allowedOrigins.has(origin):origin===req.protocol+'://'+req.get('host'));
  if(req.get('sec-fetch-site')==='cross-site'||(origin&&!validOrigin)||req.get('x-podogestor-request')!=='1'||!req.is('application/json')){
    return res.status(403).json({error:'Requisição de origem não autorizada.'});
  }
  next();
});
app.use('/api',express.json({limit:'10mb'}));

function getPool(){
  if(pool)return pool;
  const missing=['DB_HOST','DB_USER','DB_PASSWORD'].filter(k=>!process.env[k]||/<PASSWORD>|COLOQUE_A|SUA_SENHA/.test(process.env[k]));
  if(missing.length)throw setup('CONFIG','Preencha as variáveis '+missing.join(', ')+'.');
  const dbPort=Number(process.env.DB_PORT||4000);
  if(!Number.isInteger(dbPort)||dbPort<1||dbPort>65535)throw setup('CONFIG','DB_PORT inválida.');
  let ca;
  if(process.env.DB_SSL_CA_PEM){ca=process.env.DB_SSL_CA_PEM.replace(/\\n/g,'\n');}
  else if(process.env.DB_SSL_CA){
    const file=path.resolve(__dirname,process.env.DB_SSL_CA);
    if(!fs.existsSync(file))throw setup('CA_MISSING','Certificado CA indicado não foi encontrado.');
    ca=fs.readFileSync(file);
  }
  if(ca&&!String(ca).includes('-----BEGIN CERTIFICATE-----'))throw setup('CA_INVALID','Certificado CA deve estar no formato PEM.');
  // Sem CA customizada, Node usa sua cadeia de confiança pública; TLS e hostname continuam verificados.
  pool=mysql.createPool({host:process.env.DB_HOST,port:dbPort,user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:dbName,
    ssl:{rejectUnauthorized:true,verifyIdentity:true,minVersion:'TLSv1.2',...(ca?{ca}:{})},
    connectionLimit:5,queueLimit:30,connectTimeout:8000,waitForConnections:true,charset:'utf8mb4'});
  return pool;
}
function diagnostic(err){
  if(err instanceof HttpError)return {code:err.code,error:err.message,status:err.status};
  const code=String(err?.code||'DB_ERROR').replace(/[^A-Z0-9_]/g,'').slice(0,64)||'DB_ERROR';
  const messages={ER_ACCESS_DENIED_ERROR:'Confira DB_USER e DB_PASSWORD.',ER_DBACCESS_DENIED_ERROR:'Usuário sem acesso ao banco.',
    ER_BAD_DB_ERROR:'Banco não encontrado. Confira DB_NAME.',ER_NO_SUCH_TABLE:'Tabela obrigatória ausente. Confira os scripts SQL.',
    ER_BAD_FIELD_ERROR:'Colunas incompatíveis com o schema.',ER_TABLEACCESS_DENIED_ERROR:'Permissão SQL insuficiente.',
    ENOTFOUND:'Confira o endereço DB_HOST.',ETIMEDOUT:'Confira rede e regras de acesso do TiDB.',ECONNREFUSED:'Conexão recusada. Confira host e porta.',
    ECONNRESET:'Conexão interrompida. Confira rede e TLS.',ERR_TLS_CERT_ALTNAME_INVALID:'Certificado não corresponde ao host.',
    UNABLE_TO_VERIFY_LEAF_SIGNATURE:'Confirme o certificado CA.',HANDSHAKE_SSL_ERROR:'Falha na conexão TLS.'};
  return {code,error:messages[code]||'Falha na operação. Confira os logs do servidor.',status:503};
}
function report(err){const d=diagnostic(err);console.error('[PodoGestor]',d.code,d.status>=500?d.error:'');return d;}
async function ensureReady(){
  if(ready)return getPool();
  if(!initializing){initializing=(async()=>{
    const db=getPool();
    await db.query('SELECT 1');
    const [existing]=await db.query('SELECT TABLE_NAME AS table_name FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE()');
    const names=new Set(existing.map(r=>r.table_name));
    const allowCreate=process.env.DB_AUTO_CREATE!=='false';
    if(Object.keys(tables).some(k=>!names.has(k))){
      if(!allowCreate)throw setup('SCHEMA_MISSING','Execute schema.sql no banco existente.');
      for(const sql of fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8').split(';').filter(x=>x.trim()))await db.query(sql);
    }
    if(!names.has('podogestor_sessoes')){
      if(!allowCreate)throw setup('SESSION_SCHEMA','Execute SESSOES_V4.sql no banco existente.');
      await db.query(fs.readFileSync(path.join(__dirname,'SESSOES_V4.sql'),'utf8'));
    }
    for(const [k,cols] of Object.entries(tables))await db.query('SELECT '+cols.map(q).join(',')+' FROM '+q(k)+' LIMIT 0');
    await db.query('SELECT token_hash,usuario_id,password_version,expires_at FROM podogestor_sessoes LIMIT 0');
    if(!process.argv.includes('--import')&&!process.argv.includes('--reset-password')&&process.env.ADMIN_EMAIL&&process.env.ADMIN_PASSWORD){
      const [r]=await db.query('SELECT id FROM usuarios LIMIT 1');
      if(!r.length){
        const email=emailNorm(process.env.ADMIN_EMAIL);
        if(!safeEmail(email)||!auth.validPassword(process.env.ADMIN_PASSWORD))throw setup('ADMIN_CONFIG','Informe e-mail válido e senha inicial de 12 a 256 bytes.');
        await put(db,'usuarios',{id:crypto.randomUUID(),nome:'Administrador',email,senha_hash:await auth.hashPassword(process.env.ADMIN_PASSWORD),perfil:'ADMIN',ativo:'true',criado_em:new Date().toISOString()});
      }
    }
    ready=true;return db;
  })().finally(()=>{initializing=null;});}
  return initializing;
}
async function transaction(db,fn){
  const conn=await db.getConnection();
  try{await conn.beginTransaction();const result=await fn(conn);await conn.commit();return result;}
  catch(e){await conn.rollback().catch(()=>{});throw e;}finally{conn.release();}
}
async function put(conn,k,r){
  const cols=tables[k];await conn.execute('INSERT INTO '+q(k)+' ('+cols.map(q).join(',')+') VALUES ('+cols.map(()=>'?').join(',')+') ON DUPLICATE KEY UPDATE '+cols.filter(c=>c!=='id').map(c=>q(c)+'=VALUES('+q(c)+')').join(','),cols.map(c=>String(r[c]??'')));
}
async function audit(conn,user,action,table,id,detail){
  const data={id:crypto.randomUUID(),data_hora:new Date().toISOString(),usuario_email:user.email||'',usuario_nome:user.nome||'',acao:action,tabela:table,registro_id:id||'-',detalhes:detail||''};
  await conn.execute('INSERT INTO auditoria_lgpd ('+tables.auditoria_lgpd.map(q).join(',')+') VALUES ('+tables.auditoria_lgpd.map(()=>'?').join(',')+')',tables.auditoria_lgpd.map(c=>data[c]));
}
async function issueSession(conn,res,user){
  const token=crypto.randomBytes(32).toString('hex'),expires=Date.now()+sessionMs;
  await conn.execute('INSERT INTO podogestor_sessoes (token_hash,usuario_id,password_version,expires_at) VALUES (?,?,?,?)',[auth.digest(token),user.id,auth.digest(user.senha_hash),expires]);
  // Token em claro existe apenas no cookie; o banco armazena seu hash.
  res.cookie(cookieName,token,{...cookieOptions,maxAge:sessionMs});
}
function getToken(req){const cookies=String(req.headers.cookie||'').split(';').map(s=>s.trim());const raw=cookies.find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);return /^[a-f0-9]{64}$/.test(raw||'')?auth.digest(raw):null;}
const attempts=new Map(), WINDOW=15*60*1000;
function rate(key,limit){
  const now=Date.now();let item=attempts.get(key);
  if(!item||item.exp<=now){if(attempts.size>=20000){for(const [k,v] of attempts)if(v.exp<=now)attempts.delete(k);if(attempts.size>=20000)return false;}item={exp:now+WINDOW,n:0};attempts.set(key,item);}
  item.n++;return item.n<=limit;
}
setInterval(()=>{const now=Date.now();for(const [k,v] of attempts)if(v.exp<=now)attempts.delete(k);},60000).unref();
let cryptoJobs=0;
async function limitedHashWork(fn){if(cryptoJobs>=3)fail(429,'AUTH_BUSY','Aguarde alguns instantes e tente novamente.');cryptoJobs++;try{return await fn();}finally{cryptoJobs--;}}

app.get('/healthz',(_req,res)=>res.json({ok:true,version:'4.0.0'}));
app.get('/api/health',wrap(async(_req,res)=>{
  try{const db=await ensureReady();await db.query('SELECT 1');
    if(cloud)return res.json({ok:true,database:'MySQL',tables:8,sessions:true,hasActiveUser:null,version:'4.0.0'});
    const [rows]=await db.query("SELECT id FROM usuarios WHERE LOWER(TRIM(ativo))='true' LIMIT 1");
    res.json({ok:true,database:dbName,tables:8,sessions:true,hasActiveUser:rows.length>0,version:'4.0.0'});
  }catch(err){const d=report(err);res.status(503).json({ok:false,code:d.code,error:cloud?'Banco indisponível. Confira os logs do Render ('+d.code+').':d.error});}
}));
app.post('/api/login',wrap(async(req,res)=>{
  const email=emailNorm(req.body?.email),password=req.body?.password;
  if(!safeEmail(email)||!auth.validLoginPassword(password))fail(400,'INPUT','Informe e-mail e senha válidos.');
  if(!rate('ip:'+req.ip,25)||!rate('account:'+auth.digest(email),10)){res.set('Retry-After','900');fail(429,'RATE_LIMIT','Muitas tentativas. Aguarde 15 minutos.');}
  const db=await ensureReady();
  const [rows]=await db.execute('SELECT * FROM usuarios WHERE LOWER(TRIM(email))=? LIMIT 2',[email]);
  const user=rows.length===1?rows[0]:null;
  const ok=await limitedHashWork(async()=>{
    if(!user||!active(user)||!Object.hasOwn(access,role(user))||!auth.knownHash(user.senha_hash)){await auth.hashPassword(password);return false;}
    return auth.verifyPassword(password,user.senha_hash);
  });
  if(!ok)fail(401,'LOGIN','E-mail ou senha incorretos, ou usuário inativo.');
  if(auth.isLegacy(user.senha_hash)){
    const old=user.senha_hash,newHash=await limitedHashWork(()=>auth.hashPassword(password));
    const [changed]=await db.execute('UPDATE usuarios SET senha_hash=? WHERE id=? AND senha_hash=?',[newHash,user.id,old]);
    if(changed.affectedRows!==1)fail(409,'LOGIN_RETRY','A senha mudou durante o login. Tente novamente.');
    user.senha_hash=newHash;
  }
  await db.execute('DELETE FROM podogestor_sessoes WHERE expires_at<=?',[Date.now()]);
  await audit(db,user,'LOGIN_SUCESSO','usuarios',user.id,'Acesso autenticado.');
  // Não reduzir o limite IP por um login válido, mas liberar o contador da conta.
  attempts.delete('account:'+auth.digest(email));
  await issueSession(db,res,user);res.json(publicUser(user));
}));
app.use('/api',wrap(async(req,res,next)=>{
  const tokenHash=getToken(req);
  if(!tokenHash)fail(401,'SESSION','Faça login para continuar.');
  const db=await ensureReady();
  const [rows]=await db.execute('SELECT u.*,s.password_version FROM podogestor_sessoes s JOIN usuarios u ON u.id=s.usuario_id WHERE s.token_hash=? AND s.expires_at>? LIMIT 1',[tokenHash,Date.now()]);
  const user=rows[0];
  if(!user||!active(user)||!Object.hasOwn(access,role(user))||user.password_version!==auth.digest(user.senha_hash)){
    res.clearCookie(cookieName,cookieOptions);fail(401,'SESSION','Sessão expirada ou encerrada. Entre novamente.');
  }
  delete user.password_version;req.user=user;req.tokenHash=tokenHash;next();
}));
app.get('/api/me',(req,res)=>res.json(publicUser(req.user)));
app.post('/api/logout',wrap(async(req,res)=>{await pool.execute('DELETE FROM podogestor_sessoes WHERE token_hash=?',[req.tokenHash]);res.clearCookie(cookieName,cookieOptions);res.json({ok:true});}));
app.post('/api/password',wrap(async(req,res)=>{
  if(!auth.validPassword(req.body?.newPass)||!auth.validLoginPassword(req.body?.oldPass))fail(400,'PASSWORD','Nova senha: mínimo 12 caracteres e máximo 256 bytes.');
  if(!rate('change:'+req.user.id,10))fail(429,'RATE_LIMIT','Muitas tentativas. Aguarde 15 minutos.');
  const ok=await limitedHashWork(()=>auth.verifyPassword(req.body.oldPass,req.user.senha_hash));if(!ok)fail(400,'PASSWORD','Senha atual incorreta.');
  const nextHash=await limitedHashWork(()=>auth.hashPassword(req.body.newPass));
  await transaction(pool,async conn=>{const [r]=await conn.execute('UPDATE usuarios SET senha_hash=? WHERE id=? AND senha_hash=?',[nextHash,req.user.id,req.user.senha_hash]);if(r.affectedRows!==1)fail(409,'CONFLICT','Senha alterada por outra sessão. Entre novamente.');await conn.execute('DELETE FROM podogestor_sessoes WHERE usuario_id=?',[req.user.id]);await audit(conn,req.user,'ALTERAR_SENHA','usuarios',req.user.id,'Senha atualizada; sessões anteriores revogadas.');});
  req.user.senha_hash=nextHash;await issueSession(pool,res,req.user);res.json({ok:true});
}));
app.get('/api/tables/:k',wrap(async(req,res)=>{
  const k=req.params.k;if(!Object.hasOwn(tables,k))fail(404,'TABLE','Tabela não encontrada.');
  if(!access[role(req.user)].includes(k))fail(403,'ROLE','Seu perfil não tem acesso a esta tabela.');
  const [rows]=await pool.query('SELECT * FROM '+q(k));res.json(rows.map(r=>publicRow(k,r,req.user)));
}));
const validId=v=>typeof v==='string'&&v.length>0&&v.length<=191&&!/[\x00-\x1f]/.test(v);
function validatePatch(body,k){
  const {upserts=[],deletes=[],expected=[],importMode=false}=body||{};
  if(!Array.isArray(upserts)||!Array.isArray(deletes)||!Array.isArray(expected)||typeof importMode!=='boolean'||upserts.length+deletes.length>1000||expected.length>1000)fail(400,'INPUT','Lote inválido (máximo 1000 registros por operação).');
  const ids=new Set();
  for(const item of [...upserts,...deletes.map(id=>({id}))]){
    if(!item||Array.isArray(item)||typeof item!=='object'||!validId(item.id)||ids.has(item.id))fail(400,'INPUT','Identificador inválido ou duplicado no lote.');
    ids.add(item.id);
    for(const [key,value] of Object.entries(item)){
      if(!tables[k].includes(key)&&!(k==='usuarios'&&key==='newPassword'))fail(400,'INPUT','Coluna não permitida.');
      if(value!==null&&(typeof value!=='string'&&typeof value!=='number'&&typeof value!=='boolean'))fail(400,'INPUT','Campo inválido.');
      if(typeof value==='string'&&Buffer.byteLength(value,'utf8')>131072)fail(400,'INPUT','Campo muito longo.');
    }
  }
  const base=new Map();
  for(const old of expected){if(!old||!validId(old.id)||base.has(old.id))fail(400,'INPUT','Versão de registro inválida.');base.set(old.id,old);}
  return {upserts,deletes,base,importMode};
}
const same=(a,b,cols)=>cols.every(k=>String(a[k]??'')===String(b[k]??''));
async function getExisting(conn,k,id){const [rows]=await conn.execute('SELECT * FROM '+q(k)+' WHERE id=? FOR UPDATE',[id]);return rows[0]||null;}
async function generateRevenue(conn,record){
  // A linha do agendamento já está bloqueada pela transação. Geração fica no servidor, sem conceder acesso financeiro ao podólogo.
  if(record.status!=='CONCLUIDA'||record.tipo==='BLOQUEIO'||!(Number(record.valor)>0))return;
  const [existing]=await conn.execute('SELECT id FROM financeiro WHERE agendamento_id=? LIMIT 1',[record.id]);
  if(existing.length)return;
  await put(conn,'financeiro',{id:'AUTO_FIN_'+auth.digest(record.id).slice(0,32),tipo:'RECEITA',categoria:'Atendimento Podológico',descricao:'Consulta Concluída',paciente_id:record.paciente_id,agendamento_id:record.id,data_vencimento:record.data,forma_pagamento:'PIX',valor:record.valor,status:'PENDENTE',criado_em:new Date().toISOString()});
}
app.patch('/api/tables/:k',wrap(async(req,res)=>{
  const k=req.params.k, who=req.user;
  if(!Object.hasOwn(tables,k))fail(404,'TABLE','Tabela não encontrada.');
  if(!writeAccess[role(who)].includes(k))fail(403,'ROLE','Seu perfil não pode modificar esta tabela.');
  const {upserts,deletes,base,importMode}=validatePatch(req.body,k);
  if(importMode&&(role(who)!=='ADMIN'||deletes.length))fail(403,'IMPORT','Importação exclusiva do administrador, sem exclusões.');
  if(k==='usuarios'&&deletes.length)fail(400,'USERS','Desative usuários; não os exclua.');
  if(k==='prontuarios'&&deletes.length)fail(403,'CLINICAL','Exclusão de prontuários não permitida nesta interface.');
  const ids=[...upserts.map(r=>r.id),...deletes].sort();
  await transaction(pool,async conn=>{
    const oldById=new Map();
    for(const id of ids){
      const old=await getExisting(conn,k,id);oldById.set(id,old);
      if(!importMode){
        const previous=base.get(id);
        if((old&&!previous)||(!old&&previous)||(!old&&deletes.includes(id))||(old&&previous&&!same(publicRow(k,old,who),previous,Object.keys(publicRow(k,old,who)))))fail(409,'CONFLICT','Registro alterado por outro usuário. Recarregue a tela antes de repetir.');
      }
    }
    for(const incoming of upserts){
      const old=oldById.get(incoming.id),r={...old,...incoming};
      if(k==='usuarios'){
        r.email=emailNorm(r.email);r.perfil=String(r.perfil||'').toUpperCase();r.ativo=String(r.ativo||'').toLowerCase();
        if(!safeEmail(r.email)||!Object.hasOwn(access,r.perfil)||!['true','false'].includes(r.ativo))fail(400,'USERS','E-mail, perfil ou situação inválida.');
        if(r.id===who.id&&(r.perfil!=='ADMIN'||r.ativo!=='true'))fail(400,'USERS','Não é permitido remover seu próprio acesso de administrador.');
        const [duplicates]=await conn.execute('SELECT id FROM usuarios WHERE LOWER(TRIM(email))=? AND id<>? LIMIT 1',[r.email,r.id]);if(duplicates.length)fail(409,'USERS','E-mail já cadastrado.');
        if(incoming.newPassword!==undefined){if(!auth.validPassword(incoming.newPassword))fail(400,'PASSWORD','Senha inicial: mínimo 12 caracteres e máximo 256 bytes.');r.senha_hash=await limitedHashWork(()=>auth.hashPassword(incoming.newPassword));}
        else if(importMode&&incoming.senha_hash){if(!auth.knownHash(incoming.senha_hash))fail(400,'PASSWORD','Hash de usuário incompatível no CSV.');r.senha_hash=incoming.senha_hash;}
        else if(old)r.senha_hash=old.senha_hash;
        else fail(400,'PASSWORD','Novo usuário exige senha inicial.');
        delete r.newPassword;
      }
      if(k==='pacientes'&&!clinical(who)){for(const col of clinicalCols)r[col]=old?.[col]??'';}
      await put(conn,k,r);
      if(k==='usuarios'&&old&&(old.senha_hash!==r.senha_hash||old.ativo!==r.ativo||old.perfil!==r.perfil))await conn.execute('DELETE FROM podogestor_sessoes WHERE usuario_id=?',[r.id]);
      if(k==='agendamentos'&&!importMode&&old?.status!=='CONCLUIDA')await generateRevenue(conn,r);
      await audit(conn,who,importMode?'IMPORTAR':old?'ATUALIZAR':'CRIAR',k,r.id,'Registro gravado pelo servidor.');
    }
    for(const id of deletes){await conn.execute('DELETE FROM '+q(k)+' WHERE id=?',[id]);await audit(conn,who,'EXCLUIR',k,id,'Registro excluído pelo servidor.');}
  });
  res.json({ok:true,updated:upserts.length,deleted:deletes.length});
}));
app.use('/api',(_req,res)=>res.status(404).json({error:'Rota não encontrada.'}));
app.use(express.static(path.join(__dirname,'public'),{index:'index.html',dotfiles:'deny'}));
app.use((_req,res)=>res.status(404).send('Página não encontrada.'));
app.use((err,_req,res,_next)=>{
  const d=report(err);const status=err.type==='entity.too.large'?413:err.type==='entity.parse.failed'?400:d.status;
  res.status(status).json({ok:false,code:d.code,error:status===413?'Arquivo ou lote muito grande.':status===400&&err.type==='entity.parse.failed'?'JSON inválido.':status>=500&&cloud?'Operação indisponível. Confira os logs do Render ('+d.code+').':d.error});
});
async function importCsv(){
  const db=await ensureReady();const {parse}=require('csv-parse/sync');
  for(const k of Object.keys(tables)){
    const f=path.join(__dirname,'data',k+'.csv');if(!fs.existsSync(f))continue;
    const raw=fs.readFileSync(f,'utf8'),rows=parse(raw,{bom:true,columns:true,skip_empty_lines:true,delimiter:raw.split(/\r?\n/)[0].includes(';')?';':','});
    await transaction(db,async conn=>{for(const r of rows){
      if(!validId(r.id)||!tables[k].every(c=>Object.hasOwn(r,c)))throw Error('CSV inválido');
      if(k==='usuarios'&&!auth.knownHash(r.senha_hash))throw Error('Hash incompatível; use cadastro na aplicação');
      if(k==='auditoria_lgpd'){const [existing]=await conn.execute('SELECT id FROM auditoria_lgpd WHERE id=?',[r.id]);if(existing.length)continue;}
      await put(conn,k,r);
      if(k==='usuarios')await conn.execute('DELETE FROM podogestor_sessoes WHERE usuario_id=?',[r.id]);
    }});console.log('[IMPORTAÇÃO]',k,rows.length);
  }
}
async function resetPassword(){
  const db=await ensureReady(),email=emailNorm(process.env.RESET_EMAIL),password=process.env.RESET_PASSWORD;
  if(!safeEmail(email)||!auth.validPassword(password))throw setup('RESET_CONFIG','Defina RESET_EMAIL e RESET_PASSWORD (12 caracteres ou mais).');
  const [rows]=await db.execute('SELECT * FROM usuarios WHERE LOWER(TRIM(email))=? LIMIT 2',[email]);if(rows.length!==1)throw setup('RESET_USER','Usuário não encontrado ou e-mail duplicado.');
  const u=rows[0],h=await auth.hashPassword(password);
  await transaction(db,async conn=>{await conn.execute('UPDATE usuarios SET senha_hash=? WHERE id=?',[h,u.id]);await conn.execute('DELETE FROM podogestor_sessoes WHERE usuario_id=?',[u.id]);await audit(conn,u,'RESET_OPERACIONAL','usuarios',u.id,'Redefinição efetuada pelo operador do servidor.');});
  console.log('Senha redefinida. Remova RESET_PASSWORD da configuração.');
}
async function start(){
  if(!Number.isInteger(port)||port<1||port>65535)throw setup('PORT','PORT inválida.');
  if(process.argv.includes('--import')||process.argv.includes('--reset-password')){
    try{if(process.argv.includes('--import'))await importCsv();else await resetPassword();}finally{if(pool)await pool.end();}return;
  }
  if(cloud&&(!allowedOrigins.size||[...allowedOrigins].some(x=>!x.startsWith('https://'))))throw setup('ORIGIN','Configure PUBLIC_ORIGIN HTTPS ou utilize RENDER_EXTERNAL_URL.');
  const host=cloud?'0.0.0.0':'127.0.0.1',url=cloud?[...allowedOrigins][0]:'http://127.0.0.1:'+port;
  const server=app.listen(port,host,()=>{
    console.log('PodoGestor V4 - '+url);
    if(!cloud&&process.argv.includes('--open')&&process.platform==='win32'){const child=require('node:child_process').spawn('cmd.exe',['/d','/s','/c','start "" "'+url+'"'],{windowsVerbatimArguments:true,detached:true,stdio:'ignore'});child.on('error',()=>console.log('Abra manualmente '+url));child.unref();}
    ensureReady().then(()=>console.log('MySQL conectado; 8 tabelas + sessões verificadas.')).catch(report);
  });
  server.on('error',err=>{console.error('Falha HTTP:',err.code);process.exitCode=1;});
  const shutdown=()=>{server.close(async()=>{if(pool)await pool.end().catch(()=>{});process.exit(0);});setTimeout(()=>process.exit(1),10000).unref();};
  process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);
}
start().catch(err=>{report(err);process.exitCode=1;if(pool)pool.end().catch(()=>{});});
