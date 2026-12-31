'use strict';
const crypto=require('node:crypto');
const {promisify}=require('node:util');
const scrypt=promisify(crypto.scrypt);
const PARAMS={N:32768,r:8,p:3,maxmem:64*1024*1024};
const LEGACY=/^[a-f0-9]{64}$/i;
const MODERN=/^scrypt\$([a-f0-9]{32})\$([a-f0-9]{128})$/;
const digest=v=>crypto.createHash('sha256').update(v).digest('hex');
const legacyHash=p=>digest('PodoGestorPro_2026_Salt#'+p);
const validPassword=p=>typeof p==='string'&&p.length>=12&&Buffer.byteLength(p,'utf8')<=256;
const validLoginPassword=p=>typeof p==='string'&&p.length>0&&Buffer.byteLength(p,'utf8')<=256;
const knownHash=v=>typeof v==='string'&&(LEGACY.test(v)||MODERN.test(v));
function equalHex(a,b){if(a.length!==b.length)return false;return crypto.timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));}
async function hashPassword(p){if(!validLoginPassword(p))throw Error('Invalid password');const salt=crypto.randomBytes(16);const key=await scrypt(p,salt,64,PARAMS);return 'scrypt$'+salt.toString('hex')+'$'+key.toString('hex');}
async function verifyPassword(p,stored){if(!validLoginPassword(p))return false;if(typeof stored!=='string')return false;if(LEGACY.test(stored))return equalHex(legacyHash(p),stored.toLowerCase());const m=MODERN.exec(stored);if(!m)return false;const key=await scrypt(p,Buffer.from(m[1],'hex'),64,PARAMS);return equalHex(key.toString('hex'),m[2]);}
module.exports={digest,legacyHash,knownHash,isLegacy:v=>typeof v==='string'&&LEGACY.test(v),validPassword,validLoginPassword,hashPassword,verifyPassword};
