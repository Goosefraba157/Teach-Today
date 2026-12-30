const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const local of [false,true]){
  const p=await browser.newPage({viewport:local?{width:768,height:1024}:{width:1024,height:768},hasTouch:true,reducedMotion:'reduce'});
  p.setDefaultTimeout(7500);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(local?pathToFileURL(process.argv[3]).href:process.argv[2]);
  const tap=s=>p.locator(s).first().tap(),go=g=>tap('[data-g="'+g+'"]'),act=a=>tap('[data-a="'+a+'"]');
  const snap=async n=>{if(!local&&process.env.PREVIEW)await p.screenshot({path:process.env.PREVIEW+n+'.jpg'})};
  await p.evaluate(()=>{
   window.spoken=[];
   window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
   Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{lang:'en-US',localService:true}],speak:u=>{spoken.push(u.text);u.onend?.()},cancel:()=>{}}});
   // Exhaustively check every allowed division of all four stories.
   for(let i=0;i<4;i++)for(const parts of votingLines(deckFor(i)[3])){
    const w=parts.join(' ').split(/\s+/);if(w.length<4)continue;
    function visit(start,cuts){
     const mine=groupWords(w,new Set(cuts)),alt=otherReading(parts,mine);
     if(alt.join(' ')!==w.join(' ')||alt.join('|')===mine.join('|')||alt.some(s=>!s.includes(' ')))throw Error('invalid comparison');
     for(let j=start+2;j<=w.length-2;j++)visit(j,[...cuts,j])
    }
    visit(0,[])
   }
  });
  await act('pick');await act('user0');await act('visit0');await act('games0');
  await go('play1');
  const expected=await p.evaluate(()=>deckFor(0).slice(1,3).flat().sort());
  const seen=[];
  for(const word of expected){
   seen.push(await p.locator('.wordCard').textContent());await go('next')
  }
  assert.deepEqual(seen.sort(),expected);
  assert.deepEqual(await p.evaluate(()=>window.document.querySelector('.fragment')!==null),true);
  await go('menu');await go('play5');
  await tap('.dividerLine button');await go('compare');
  assert.match(await p.locator('.cue').textContent(),/partner/);
  await tap('.dividerLine button');await p.locator('.dividerLine button').nth(1).tap();
  await go('compare');assert(await p.locator('[data-g=vote0]').isDisabled());
  await go('listen0');await p.waitForFunction(()=>!labReader.busy());await go('listen1');await go('vote1');
  assert.equal(await p.locator('.take.favorite').count(),1);await snap('voting');await go('vote0');await go('next');await go('menu');
  await go('play2');await snap('builder');
  const keys=await p.evaluate(()=>splitCard(spoken.at(-1),0).parts);
  for(const key of keys)await p.locator('.rack button:enabled').filter({hasText:new RegExp('^'+key+'$')}).first().tap();
  await go('next');await go('menu');
  await go('play0');await go('streak');await go('match');await go('next');await go('menu');
  await go('play0');await go('duel');
  for(let j=0;j<6;j++){
   await p.waitForSelector('.answers button:enabled');
   if(j===1)await snap('duel');
   await go('match');assert.equal(await p.locator('.answers .used').count(),1);await go('next')
  }
  assert.match(await p.locator('.arcSky h2').innerText(),/wins|tie/);
  assert.deepEqual(await p.evaluate(()=>[points(),count()]),[10,0]);assert.deepEqual(errors,[]);
  console.log(local?'offline':'sample','comparison, voting, combined deck, word building, streak and duel passed');
  await p.close()
 }
 }finally{await browser.close()}
})()
