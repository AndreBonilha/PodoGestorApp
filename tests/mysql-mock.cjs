'use strict';
// Only loaded by tests with --require; never used by production npm start.
const fs=require('node:fs');
const mysql=require('mysql2/promise'),auth=require('../auth'),schema=require('../tables.json');
const filename=process.env.PG_TEST_STATE;
const initial=Object.fromEntries(Object.entries(schema).map(([k,cols])=>[k,[]]));
const user=(id,perfil,email)=>Object.fromEntries(schema.usuarios.map(c=>[c,({id,nome:perfil,email,senha_hash:auth.legacyHash('temporary-test-password'),perfil,ativo:'true',criado_em:'2026-01-01T00:00:00Z',cor_agenda:'#0F4C5C'})[c]??'']));
if(process.env.PG_TEST_MODE!=='empty'){
 initial.usuarios=[user('admin-test','ADMIN','admin@example.invalid'),user('recep-test','RECEPTIONIST','recep@example.invalid'),user('podo-test','PODOLOGIST','podo@example.invalid')];
 initial.pacientes=[Object.fromEntries(schema.pacientes.map(c=>[c,({id:'pac-1',nome:'Paciente Teste',status:'ATIVO',alergias:'Dado estritamente fictício',diabetico:'true',telefone:'000'})[c]??'']))];
}
initial.podogestor_sessoes=[];
let state=filename&&fs.existsSync(filename)?JSON.parse(fs.readFileSync(filename,'utf8')):initial;
const clone=x=>JSON.parse(JSON.stringify(x));let inside=false,snapshot;
function save(){if(filename&&!inside)fs.writeFileSync(filename,JSON.stringify(state));}
function result(rows){return [clone(rows)];}
const active=u=>String(u.ativo).toLowerCase()==='true';
const fromId=(table,id)=>state[table].find(r=>r.id===id);
async function run(sql,p=[]){
 if(process.env.PG_TEST_MODE==='denied')throw Object.assign(new Error('secret-fixture'),{code:'ER_ACCESS_DENIED_ERROR'});
 if(sql.includes('INFORMATION_SCHEMA.TABLES'))return result(Object.keys(state).map(table_name=>({table_name})));
 if(sql==='SELECT 1'||sql.includes('LIMIT 0'))return result([]);
 if(/^CREATE TABLE/i.test(sql.trim())||sql.includes('CREATE TABLE IF NOT EXISTS'))return [{affectedRows:0}];
 if(sql.startsWith('SELECT u.*,s.password_version')){
   const s=state.podogestor_sessoes.find(r=>r.token_hash===p[0]&&r.expires_at>p[1]);const u=s&&fromId('usuarios',s.usuario_id);return result(u?[{...u,password_version:s.password_version}]:[]);
 }
 if(sql.startsWith('SELECT * FROM usuarios WHERE LOWER(TRIM(email))'))return result(state.usuarios.filter(r=>r.email.trim().toLowerCase()===p[0]).slice(0,2));
 if(sql.startsWith('SELECT id FROM usuarios WHERE LOWER(TRIM(email))'))return result(state.usuarios.filter(r=>r.email.trim().toLowerCase()===p[0]&&r.id!==p[1]).map(r=>({id:r.id})).slice(0,1));
 if(sql==="SELECT id FROM usuarios WHERE LOWER(TRIM(ativo))='true' LIMIT 1")return result(state.usuarios.filter(active).slice(0,1).map(r=>({id:r.id})));
 if(sql==='SELECT id FROM usuarios LIMIT 1')return result(state.usuarios.slice(0,1).map(r=>({id:r.id})));
 if(sql.startsWith('SELECT id FROM financeiro WHERE agendamento_id'))return result(state.financeiro.filter(r=>r.agendamento_id===p[0]).slice(0,1).map(r=>({id:r.id})));
 let m=/^SELECT (?:\*|id) FROM `?(\w+)`? WHERE id=\?/.exec(sql);
 if(m)return result(state[m[1]].filter(r=>r.id===p[0]));
 m=/^SELECT \* FROM `(\w+)`$/.exec(sql);if(m)return result(state[m[1]]);
 if(sql.startsWith('UPDATE usuarios SET senha_hash=')){
   const u=fromId('usuarios',p[1]);if(!u||(p.length===3&&u.senha_hash!==p[2]))return [{affectedRows:0}];
   u.senha_hash=p[0];save();return [{affectedRows:1}];
 }
 m=/^INSERT INTO `?(\w+)`? \(([^)]+)\) VALUES /.exec(sql);
 if(m){const table=m[1],cols=m[2].split(',').map(s=>s.trim().replaceAll('`',''));const row=Object.fromEntries(cols.map((c,i)=>[c,p[i]]));
   const key=table==='podogestor_sessoes'?'token_hash':'id';const i=state[table].findIndex(r=>r[key]===row[key]);
   if(i===-1)state[table].push(row);else state[table][i]={...state[table][i],...row};save();return [{affectedRows:1}];
 }
 if(sql.startsWith('DELETE FROM podogestor_sessoes WHERE expires_at'))state.podogestor_sessoes=state.podogestor_sessoes.filter(s=>s.expires_at>p[0]);
 else if(sql.startsWith('DELETE FROM podogestor_sessoes WHERE usuario_id'))state.podogestor_sessoes=state.podogestor_sessoes.filter(s=>s.usuario_id!==p[0]);
 else if(sql.startsWith('DELETE FROM podogestor_sessoes WHERE token_hash'))state.podogestor_sessoes=state.podogestor_sessoes.filter(s=>s.token_hash!==p[0]);
 else if((m=/^DELETE FROM `(\w+)` WHERE id=\?/.exec(sql)))state[m[1]]=state[m[1]].filter(r=>r.id!==p[0]);
 else throw Error('Query not implemented by mock: '+sql);
 save();return [{affectedRows:1}];
}
const connection={query:run,execute:run,beginTransaction:async()=>{snapshot=clone(state);inside=true;},commit:async()=>{inside=false;save();},rollback:async()=>{state=snapshot;inside=false;},release(){}};
mysql.createPool=opts=>{if(!opts.ssl.rejectUnauthorized||!opts.ssl.verifyIdentity)throw Error('TLS validation disabled');return {...connection,getConnection:async()=>connection,end:async()=>{save();}};};
