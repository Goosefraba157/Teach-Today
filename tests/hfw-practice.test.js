const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
function setup(){const ctx=vm.createContext({window:{}});for(const file of ['wilson-hfw-data.js','hfw-practice.js'])vm.runInContext(fs.readFileSync(file,'utf8'),ctx);return ctx;}
const plain=x=>JSON.parse(JSON.stringify(x));
test('all 61 substep banks match independently extracted supplied PDF membership',()=>{
 const bank=setup().window.wilsonHighFrequencyWords, fixture=require('./hfw-source-manifest.json');
 assert.equal(Object.keys(bank).length,61);assert.equal(Object.values(bank).flat().length,517);
 for(const [step,data] of Object.entries(fixture.substeps)){
  const words=[...bank[step]].sort();assert.equal(words.length,data.count,step);
  assert.equal(crypto.createHash('sha256').update(words.join('\n')).digest('hex'),data.sha256,step);
 }
});
test('ranges retain complete sets, case-sensitive cards and numeric substep order',()=>{
 const api=setup().window.TeachTodayHfwPractice;
 assert.equal(api.words('4.2','4.2').length,14);
 assert.equal(api.words('1.3','6.4').length,require('./hfw-source-manifest.json').bookOneCount);
 assert.equal(api.words('6.4','1.3').length,0);assert.equal(api.words('unknown','6.4').length,0);
 const words=plain(api.words('6.2','6.2'));assert(words.some(x=>x.word==='earth'));assert(words.some(x=>x.word==='Earth'));
 const ordered=plain(api.words('1.3','12.6'));assert(ordered.findIndex(w=>w.step==='9.7')<ordered.findIndex(w=>w.step==='10.1'));
 const alpha=plain(api.words('1.3','6.4','a')).map(w=>w.word);assert.deepEqual(alpha,[...alpha].sort((a,b)=>a.localeCompare(b,'en')));
});
test('corrupted indexed and fallback page labels cannot enter new lesson HFW lists',()=>{
 const ctx=setup(),source=fs.readFileSync('app.js','utf8');
 ctx.window.readerSentenceIndex={'4.2':{AB:{66:{h:['WRS','STUDENT','FOURSUBSTEP','because'],s:['The kids were sad.']}}}};
 vm.runInContext(source.slice(source.indexOf('function sentencePageEntry('),source.indexOf('function dictationValues(')),ctx);
 vm.runInContext(source.slice(source.indexOf('function sentenceDataForPage('),source.indexOf('function dictationSelection(')),ctx);
 const result=ctx.sentenceDataForPage({id:'4.2'},{level:'AB',page:66});assert.deepEqual(plain(result.highFrequency),plain(ctx.window.wilsonHighFrequencyWords['4.2']));assert.deepEqual(plain(result.sentences),['The kids were sad.']);
 ctx.window.readerSentenceIndex={};ctx.window.readerSentences={'4.2':{AB:{66:{highFrequency:['WRS'],sentences:['Original sentence']}}}};
 assert.equal(ctx.sentenceDataForPage({id:'4.2'},{level:'AB',page:66}).highFrequency.length,14);
});
test('practice selector fits installed native whitelist without transmitting identity or a truncated word array',()=>{
 const api=setup().window.TeachTodayHfwPractice;
 for(const variant of ['1.3:6.4:a:wall:0:999','1.3:12.6:s:cover:516:999']){
  const payload=plain(api.payload(variant));assert(variant.length<=32);
  assert.deepEqual(Object.keys(payload.cardDisplay).sort(),['key','kind','variant']);assert.equal(payload.mode,'cards');
  assert.equal((api.render(variant.replace('cover','wall')).match(/class="hfw-practice-card"/g)||[]).length,api.decode(variant).list.length);
 }
 assert(!api.render('4.2:4.2:s:cover:0:0').includes('<strong>never</strong>'));
});
