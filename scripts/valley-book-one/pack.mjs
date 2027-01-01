// Pass an illustrated demo directory and optionally a separate offline output file.
// Default Site build is sample only. --owner-only is exclusively for the
// approved private preview after checking the live owner-only access policy.
import{readFileSync as read,writeFileSync as write,copyFileSync,readdirSync}from'node:fs';
import {createHash} from 'node:crypto';
import{resolve,join,dirname}from'node:path';
import {lessonReader} from './lesson-reader.mjs';
const [site,out,clipFile,memoryFile,lessonFile,edition]=process.argv.slice(2);
const hosted=edition==='--owner-only';
if(hosted){
 const manifest=JSON.parse(read(join(site,'../.openai/hosting.json'),'utf8'));
 if(!out||manifest.project_id!==process.env.VALLEY_OWNER_SITE||manifest.static.directory!=='dist')throw Error('Verify the private site first');
}
if(!hosted&&site&&readdirSync(site).some(f=>/^mission-.*\.json$/.test(f)))throw Error('Use a separate clean sample directory');
if(!site)throw Error('Supply a preview directory with fox, valley, vertical, rooms, items, trail, stories and paths JPG files plus missions.jpg, finale.jpg, memories.jpg, hd0 through hd6 JPGs, hdbus.jpg and mini.png');
const reader=lessonReader(lessonFile);
write(join(site,'reader.js'),reader);
const src=name=>new URL(name,import.meta.url);
for(const f of ['index.html','classroom.js','game.js','cottage.js','book.js','style.css','voice.js','valley.js','games.js','missions.js','finale.js','lesson-port.js','coda.js','living.js','tap-read.js'])copyFileSync(src(f),join(site,f));
// Supply only the approved sound subset for private previews. Only the owner build below packages lessons.
const bundle=clipFile?JSON.parse(read(clipFile,'utf8')):{};
const clips=bundle.sounds||bundle;
const audio='const previewClips='+JSON.stringify(clips)+';';
write(join(site,'clips.js'),audio);
if(out){
 if(resolve(out).startsWith(resolve(site)+'/'))throw Error('Private output must stay outside preview');
 const data=JSON.parse(read(0,'utf8'));
 if(data.length!==4||data.some(r=>!r.local||r.local.length<200))throw Error('Expected four approved local readings');
 if(bundle.lessons){
  const tokens=s=>s.toLowerCase().match(/[a-z]+/g).join(' ');
  data.forEach((b,i)=>{
   const deck=bundle.lessons[i];
   if(tokens(deck.phrases.join(' '))!==tokens(b.local))throw Error('Lesson text mismatch at '+i);
   b.deck=deck
  })
 }
 // Keep large paintings out of CSS variables with long data URLs.
 // Object URLs stay local to this document and expire when it closes.
 const maps={valley:'--land',vertical:'--tall',hd0:'--pic0',hd1:'--pic1',hd2:'--pic2',hd3:'--pic3',folio:'--bookPaper',foxwalk:'--bookWalk',buddy:'--bookBuddy'};
 const png=new Set(['folio','foxwalk','buddy']);
 const art=Object.entries(maps).map(([file,key])=>[key,png.has(file)?'image/png':'image/jpeg',read(join(site,file+(png.has(file)?'.png':'.jpg'))).toString('base64')]);
 const setup='<script>for(const [key,type,encoded] of '+JSON.stringify(art)+`){
  const raw=atob(encoded),bytes=new Uint8Array(raw.length);
  for(let j=0;j<bytes.length;j++)bytes[j]=raw.charCodeAt(j);
  const url=URL.createObjectURL(new Blob([bytes],{type}));
  document.documentElement.style.setProperty(key,'url('+url+')')
 }</script>`;
 const css=read(src('style.css'),'utf8').replace(/url\((\w+)\.jpg\)/g,(_,name)=>maps[name]?name==='valley'||name==='vertical'?'none':'var('+maps[name]+')':'url(data:image/jpeg;base64,'+read(name==='memories'&&memoryFile?memoryFile:join(site,name+'.jpg')).toString('base64')+')');
 const inlineCSS=css.replace(/url\((mini|mini31|buddy|folio|foxwalk)\.png\)/g,(_,name)=>maps[name]?'var('+maps[name]+')':'url(data:image/png;base64,'+read(join(site,name+'.png')).toString('base64')+')');
 // Bind the reviewed documents by stable ID, independent of the display title.
 const routes=['reader1-1.3-ab-p46-cat-hat','reader1-1.4-ab-p72-cut-lip','reader1-1.5-ab-p89-pam-jam','reader1-1.6-ab-p109-win-nicks-fans'];
 const lessons=['ReadingLab.html','ReadingLab14.html','ReadingLab15.html','ReadingLab16.html'].map((file,i)=>{
  const doc=read(join(dirname(lessonFile),file),'utf8');
  if(!doc.includes('readingLab.reader1.1.'+(i+3)+'.ab.'+[46,72,89,109][i]+'.v1')||
    !doc.includes('function finishStory()')||!doc.includes('id=prize hidden'))throw Error('Review lesson '+i);
  data[i].contentVersion=createHash('sha256').update(doc).digest('hex');
  return [routes[i],Buffer.from(doc).toString('base64')]
 });
 if(hosted){
  // Distinguish the first authenticated Reader release from cached sample scripts.
  write(join(site,'index.html'),read(src('index.html'),'utf8').replace(/(\.(?:js|css))"/g,'$1?edition=reader47"'));
  const entries=Object.fromEntries(lessons);
  for(const id of routes)write(join(site,'mission-'+id+'.json'),JSON.stringify({id,body:entries[id]}));
  const catalog=Object.fromEntries(routes.map((id,i)=>[id,data[i]]));
  write(join(site,'book.js'),read(src('book.js'),'utf8')+'\nif(new URLSearchParams(location.search).get("sample")!=="1"){const catalog='+JSON.stringify(catalog)+';for(const b of book)Object.assign(b,catalog[b.id])}');
 }
 const embed=read(src('index.html'),'utf8')
 .replace('<script src="lesson-port.js"></script>',()=>'<script>const offlineBooks='+JSON.stringify(Object.fromEntries(lessons))+';'+read(src('lesson-port.js'))+'</script>')
 .replace('<script src="reader.js"></script>',()=>'<script>'+reader+'</script>')
 .replace(/<script src="(classroom|valley|games|missions|finale|lesson-port|coda|living|tap-read|cottage).js"><\/script>/g,(_,f)=>'<script>'+read(src(f+'.js'))+'</script>')
 .replace('<script src="clips.js"></script>',()=>'<script>'+audio+'</script>')
 .replace('<script src="voice.js"></script>',()=>'<script>'+read(src('voice.js'))+'</script>').replace(/<link[^>]+>/,()=>'<style>'+inlineCSS+'</style>'+setup).replace(/<script src="book.js".*<\/script>/,()=>'<script>'+read(src('book.js'))+';'+JSON.stringify(data).replaceAll('<','\\u003c')+'.forEach((v,i)=>Object.assign(book[i],v))</script>').replace(/<script src="game.js".*<\/script>/,()=>'<script>'+read(src('game.js'))+'</script>');
 write(out,embed,{mode:0o600})
}
