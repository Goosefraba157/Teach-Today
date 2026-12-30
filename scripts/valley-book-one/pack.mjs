// Pass an illustrated demo directory and optionally a separate offline output file.
// Only stdin may provide local Reader content. It never enters the Site directory.
import{readFileSync as read,writeFileSync as write,copyFileSync}from'node:fs';
import{resolve,join}from'node:path';
const [site,out,clipFile]=process.argv.slice(2);
if(!site)throw Error('Supply a preview directory with fox, valley, vertical, rooms, items, trail, stories and paths JPG files');
const src=name=>new URL(name,import.meta.url);
for(const f of ['index.html','game.js','book.js','style.css','voice.js'])copyFileSync(src(f),join(site,f));
// Supply only the approved sound subset for private previews. Never package a lesson file.
const clips=clipFile?JSON.parse(read(clipFile,'utf8')):{};
const audio='const previewClips='+JSON.stringify(clips)+';';
write(join(site,'clips.js'),audio);
if(out){
 if(resolve(out).startsWith(resolve(site)+'/'))throw Error('Private output must stay outside preview');
 const data=JSON.parse(read(0,'utf8'));
 if(data.length!==4||data.some(r=>!r.local||r.local.length<200))throw Error('Expected four approved local readings');
 const css=read(src('style.css'),'utf8').replace(/url\((\w+)\.jpg\)/g,(_,name)=>'url(data:image/jpeg;base64,'+read(join(site,name+'.jpg')).toString('base64')+')');
 const embed=read(src('index.html'),'utf8')
 .replace('<script src="clips.js"></script>',()=>'<script>'+audio+'</script>')
 .replace('<script src="voice.js"></script>',()=>'<script>'+read(src('voice.js'))+'</script>').replace(/<link[^>]+>/,()=>'<style>'+css+'</style>').replace(/<script src="book.js".*<\/script>/,()=>'<script>'+read(src('book.js'))+';'+JSON.stringify(data).replaceAll('<','\\u003c')+'.forEach((v,i)=>Object.assign(book[i],v))</script>').replace(/<script src="game.js".*<\/script>/,()=>'<script>'+read(src('game.js'))+'</script>');
 write(out,embed,{mode:0o600})
}
