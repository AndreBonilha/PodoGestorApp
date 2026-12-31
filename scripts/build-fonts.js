'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),dest=path.join(root,'public','fonts'),source=path.join(root,'node_modules','@fontsource','inter');
fs.mkdirSync(dest,{recursive:true});let css='';
for(const weight of [400,500,600,700,800])for(const subset of ['latin','latin-ext']){
 const name='inter-'+subset+'-'+weight+'-normal.woff2';
 fs.copyFileSync(path.join(source,'files',name),path.join(dest,name));
 const original=fs.readFileSync(path.join(source,subset+'-'+weight+'.css'),'utf8');
 css+=original.replaceAll('./files/','./').replace(/,\s*url\([^)]*\.woff\)\s*format\('woff'\)/g,'')+'\n';
}
fs.writeFileSync(path.join(dest,'inter.css'),css);
if(fs.existsSync(path.join(source,'LICENSE')))fs.copyFileSync(path.join(source,'LICENSE'),path.join(dest,'LICENSE.txt'));
