const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../card-motion.js'), 'utf8');
const teacher = fs.readFileSync(require.resolve('../teach-today.js'), 'utf8');

class Element {
  constructor(tag = 'div') {
    this.tag = tag; this.children = []; this.attrs = {}; this.dataset = {}; this.style = {setProperty(){}};
    this.hidden = false; this._text = ''; this.effects = [];
    this.ownerDocument = {createElementNS: (_, tag) => new Element(tag)};
    this.className = '';
    this.classList = {
      contains: c => this.className.split(' ').includes(c),
      add: c => { if (!this.classList.contains(c)) this.className += ` ${c}`; },
      remove: c => { this.className = this.className.split(' ').filter(x => x !== c).join(' '); },
      toggle: (c, on) => on ? this.classList.add(c) : this.classList.remove(c)
    };
  }
  set textContent(s) { this._text = s; this.children = []; }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  set innerHTML(s) { this._text = s; this.children = []; }
  setAttribute(k, v) { this.attrs[k] = v; if (k === 'class') this.className = v; }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  remove() { this.parent.children = this.parent.children.filter(c => c !== this); }
  querySelectorAll(selector) {
    const classes = selector.split(',').map(x => x.trim().slice(1));
    return this.children.flatMap(c => [ ...(classes.some(x => c.classList.contains(x)) ? [c] : []), ...c.querySelectorAll(selector)]);
  }
  animate(frames, options) {
    const effect = {frames, options, cancelled: false, cancel(){ this.cancelled = true; }};
    this.effects.push(effect); return effect;
  }
}
function setup({reduced = false, saved = null, blocked = false} = {}) {
  const writes = [];
  const context = {window: null, Date, matchMedia:()=>({matches:reduced}), localStorage:{
    getItem:()=> { if (blocked) throw Error('blocked'); return saved; },
    setItem:(...args)=> { if (blocked) throw Error('blocked'); writes.push(args); }
  }};
  context.window = context; vm.createContext(context); vm.runInContext(source, context);
  return {api:context.TTCardMotion, context, writes};
}
function board(items) {
  const root = new Element();
  items.forEach(({text,type}) => { const card = new Element('span'); card.className = `build-card ${type}`; card.textContent = text; root.appendChild(card); });
  return root;
}
const corrected = [
  {text:'be',type:'syllable'}, {text:'long',type:'syllable'}, {text:'ing',type:'suffix'}, {text:'s',type:'suffix'}
];
function signature(root) { return root.children.map(c => ({text:c.textContent, type:c.className.split(' ').filter(x=>x!=='tt-card-written').join(' ')})); }
function functionSource(name) {
  const start = teacher.indexOf(`function ${name}(`);
  const end = teacher.indexOf('\nfunction ', start + 1);
  return teacher.slice(start, end);
}

function setupWordCards(overrides = {}) {
  const fixture = setup({saved:JSON.stringify(overrides)});
  const {context} = fixture;
  const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
  vm.runInContext(app.slice(app.indexOf('const knownPrefixes = '), app.indexOf('function knownVowels(')), context);
  vm.runInContext(app.slice(app.indexOf('function isAtLeastSubstep('), app.indexOf('function wordElementsForStep(')), context);
  for (const name of ['section2CardOverrides', 'section2CardsForWord', 'parseSection2CardInput',
    'section2TypeForPart', 'section2StoredCardText', 'section2ModeForItems', 'section2EditInputText',
    'cleanCardWord', 'knownPrefixValues', 'knownSuffixValues', 'knownLatinBaseValues', 'gluedSoundSet',
    'soundCardsForWord', 'syllableCardsForWord', 'hasKnownPrefixOrBase', 'hasPlausibleSuffixBase',
    'estimatedSyllables', 'verifiedSyllableParts', 'cardTypeForVerifiedPart', 'compoundPartsForWord',
    'prefixForWord', 'splitClosedSyllables', 'splitNearMiddle', 'isDigraphAt', 'section2DisplayCardText']) {
    vm.runInContext(functionSource(name), context);
  }
  return fixture;
}

test('bare ive uses the shared glued card and -ive stays a suffix', () => {
  const legacy = { mode: 'syllables', items: [{text:'l',type:'consonant'}, {text:'ive',type:'syllable'}] };
  const {context, writes} = setupWordCards({live:legacy});
  for (const [word, split] of [['give', 'g ive'], ['live', 'l ive']]) {
    const cards = context.section2CardsForWord(word, '4.4');
    assert.equal(cards.mode, 'sounds');
    assert.equal(cards.items.map(context.section2EditInputText).join(' '), split);
    assert.equal(cards.items.map(item => item.type).join(' '), 'consonant glued');
  }
  for (const part of ['ive', 'all', 'ing', 'ind']) {
    assert.equal(context.parseSection2CardInput(part, '4.4')[0].type, 'glued');
  }
  const suffixSplit = 'con- -struct- -ive';
  const items = context.parseSection2CardInput(suffixSplit, '4.4');
  assert.equal(items.map(item => item.type).join(' '), 'prefix latin suffix');
  assert.equal(items.map(context.section2EditInputText).join(' '), suffixSplit);
  assert.deepEqual(writes, []);
});

test('automatic sound cards keep stle and ph together and color vowel y by context', () => {
  const {context} = setupWordCards();
  for (const [word, step, expected] of [
    ['bostle', '6.4', 'b:consonant o:vowel stle:glued'],
    ['whistles', '7.3', 'wh:consonant i:vowel stle:glued s:suffix'],
    ['forecastle', '7.3', 'fore:prefix ca:syllable stle:glued'],
    ['Ralph', '7.3', 'r:consonant a:vowel l:consonant ph:consonant'],
    ['sly', '5.1', 's:consonant l:consonant y:vowel'],
    ['spry', '7.3', 's:consonant p:consonant r:consonant y:vowel'],
    ['myth', '7.3', 'm:consonant y:vowel th:consonant'],
    ['yes', '7.3', 'y:consonant e:vowel s:consonant'],
    ['windy', '7.3', 'w:consonant ind:glued y:suffix']
  ]) {
    const {items} = context.section2CardsForWord(word, step);
    assert.equal(items.map(({text, type}) => text + ':' + type).join(' '), expected, word);
  }
});

test('split corrections round-trip vowel-y, keep consonant y and suffix -y, and repair old whole sound cards on display', () => {
  const {context, writes} = setupWordCards({
    ralph: {mode:'syllables',items:[{text:'ral',type:'syllable'}, {text:'ph',type:'syllable'}]},
    bostle: {mode:'syllables',items:[{text:'b',type:'consonant'}, {text:'o',type:'vowel'}, {text:'stle',type:'syllable'}]}
  });
  for (const [split, text, type] of [
    ['s l vowel-y', 'y', 'vowel'],
    ['s l y', 'y', 'consonant'],
    ['wind -y', 'y', 'suffix'],
    ['b o stle', 'stle', 'glued'],
    ['r a l ph', 'ph', 'consonant']
  ]) {
    const items = context.parseSection2CardInput(split, '7.3');
    assert.equal(items.at(-1).type, type);
    assert.equal(context.section2DisplayCardText(items.at(-1)), text);
    assert.equal(items.map(context.section2EditInputText).join(' '), split);
  }
  assert.equal(context.section2CardsForWord('ralph', '7.3').items.at(-1).type, 'consonant');
  const bostle = context.section2CardsForWord('bostle', '7.3');
  assert.equal(bostle.items.at(-1).type, 'glued');
  assert.equal(bostle.mode, 'sounds');
  assert.deepEqual(writes, []);
});

test('custom vowel-y splits save under the displayed word on either day', () => {
  for (const suffix of ['', 'B']) {
    const {context, writes} = setupWordCards();
    const input = {value:'s l vowel-y'};
    const word = 'ttUseCustomSection2' + suffix + 'Word';
    const show = 'ttShowSection2' + suffix + 'Word';
    let displayed;
    Object.assign(context, {
      ttById: () => input,
      ttLesson: {substep:'5.1'},
      [show]: value => { displayed = value; }
    });
    vm.runInContext(functionSource(word), context);
    context[word]();
    assert.equal(displayed, 'sly');
    const saved = JSON.parse(writes[0][1]);
    assert.deepEqual(saved.sly.items.at(-1), {text:'y',type:'vowel'});
    assert.equal(saved.sly.mode, 'sounds');
  }
});

test('Classic is the default; preference writes only a separate device key and handles denied storage', () => {
  const {api,writes} = setup(); assert.equal(api.style(),'classic'); assert.deepEqual(writes,[]);
  api.setStyle('animated'); assert.deepEqual(writes,[['teachToday.cardMotion.v1','animated']]);
  assert.equal(setup({saved:'animated'}).api.style(),'animated');
  const denied = setup({blocked:true}).api; denied.setStyle('animated'); assert.equal(denied.style(),'animated');
});

test('animation, replay, Show all and Classic preserve the exact corrected card nodes/text/order/types', () => {
  const {api} = setup(); const root = board(corrected); const original = signature(root); const nodes = [...root.children];
  api.apply(root,{animated:true}); assert.deepEqual(signature(root),original); assert.deepEqual(root.children,nodes);
  assert.equal(root.querySelectorAll('.tt-card-ink').length,4);
  assert.ok(root.querySelectorAll('.tt-card-ink').every(svg=>svg.attrs['aria-hidden']==='true'));
  const old = root.children.flatMap(c=>c.effects);
  api.apply(root,{animated:true}); assert.ok(old.every(x=>x.cancelled)); assert.equal(root.querySelectorAll('.tt-card-ink').length,4);
  api.apply(root,{animated:true,still:true}); assert.equal(api.snapshot(root).variant,'still');
  assert.deepEqual(signature(root),original);
  api.apply(root,{animated:false}); assert.deepEqual(signature(root),original); assert.equal(root.querySelectorAll('.tt-card-ink').length,0);
  assert.equal(root.classList.contains('tt-physical-cards'),false);
});

test('reduced motion and missing animation APIs keep the complete word available', () => {
  const {api} = setup({reduced:true}); const root=board(corrected); api.apply(root,{animated:true});
  assert.equal(api.snapshot(root).variant,'still'); assert.equal(root.children.flatMap(c=>c.effects).length,0);
  const plain=board(corrected); plain.children[0].animate=undefined; api.apply(plain,{animated:true});
  assert.equal(plain.textContent,'belongings'); assert.equal(plain.querySelectorAll('.tt-card-ink').length,0);
});

test('unsupported glyphs and animation errors fall back to readable original text', () => {
  const {api} = setup(); const root=board([{text:'Élan',type:'syllable'}]); api.apply(root,{animated:true});
  assert.equal(root.textContent,'Élan'); assert.equal(root.querySelectorAll('.tt-card-ink').length,0);
  const failure=board(corrected); failure.children[1].animate=()=>{throw Error('cancelled');};
  api.apply(failure,{animated:true}); assert.equal(failure.textContent,'belongings');
  assert.equal(failure.querySelectorAll('.tt-card-ink').length,0); assert.equal(failure.classList.contains('tt-physical-cards'),false);
});

test('Stage can resume an existing build epoch rather than restart on repeated payloads', () => {
  const {api} = setup(); const root=board([{text:'t',type:'consonant'},{text:'a',type:'vowel'}]);
  const epoch=Date.now()-10000; api.apply(root,{animated:true,startedAt:epoch});
  assert.equal(api.snapshot(root).variant,String(epoch));
  assert.ok(root.children.every(c=>c.effects.at(-1).options.delay < -9000));
  assert.equal(root.querySelectorAll('.tt-card-ink').length,0); // Sound cards remain printed.
});

test('both real teacher renderers reuse canonical corrected cards and preserve classroom state in either style', () => {
  for (const day2 of [false,true]) {
    const {api,context} = setup(); const ids = {};
    const displayId=day2?'ttSection2BDisplay':'ttSection2Display';
    for (const id of [displayId,day2?'ttSection2BHint':'ttSection2Hint',day2?'ttSection2EditorB2':'ttSection2Editor']) ids[id]=new Element();
    const lesson = {id:'synthetic',substep:'6.4',chartRecords:[],attendance:{},sectionTwoCurrentWords:['belongings']};
    Object.assign(context, {
      ttLesson:lesson, ttById:id=>ids[id], ttActiveGroup:()=>({substep:'6.4'}),
      ttSection2Deck:[{word:'belongings'}], ttSection2BDeck:[{word:'belongings'}],
      section2CardsForWord:()=>({mode:'syllables',items:corrected}),
      section2DisplayCardText:item=>item.text, ttRenderSection2Count(){},ttRenderSection2BCount(){},
      ttRenderMarkedWords(){},ttSyncFollowingStudentDisplay(){},
      document:{createElement:tag=>new Element(tag)}
    });
    const before=JSON.stringify(lesson); vm.runInContext(functionSource('ttApplyCardMotion'),context);
    const fn=day2?'ttShowSection2BWord':'ttShowSection2Word'; vm.runInContext(functionSource(fn),context);
    context[fn]('belongings','6.4'); const classic=signature(ids[displayId]);
    api.setStyle('animated'); context[fn]('belongings','6.4'); assert.deepEqual(signature(ids[displayId]),classic);
    assert.equal(JSON.stringify(lesson),before); assert.equal(corrected.length,4);
  }
});

test('style switching and Stage payloads do not alter lesson evidence or stored split overrides', () => {
  const {api,context,writes}=setup(); const day1=board(corrected),day2=board(corrected);
  const lesson={id:'synthetic',substep:'6.4',chartRecords:[],attendance:{},sectionProgress:{}};
  const before=JSON.stringify(lesson); const splits=JSON.stringify(corrected);
  Object.assign(context, {ttLesson:lesson, ttById:id=>id==='ttSection2Display'?day1:day2,
    ttUpdateCardMotionControls(){},ttSyncStudentDisplay(){},ttIntro21Open:false,
    ttSection2Word:'belongings',ttSection2BWord:'belongings',ttSection2Index:0,ttSection2BIndex:0,
    ttSection2Deck:[{}],ttSection2BDeck:[{}],ttStudentDisplaySectionLabel:id=>id,
    section2CardsForWord:()=>({mode:'syllables',items:corrected}),section2DisplayCardText:item=>item.text
  });
  for(const fn of ['ttApplyCardMotion','ttSetCardMotionStyle','ttStudentDisplayCardPayload']) vm.runInContext(functionSource(fn),context);
  context.ttSetCardMotionStyle('animated');
  for(const id of ['section2','section2b']) {
    const payload=context.ttStudentDisplayCardPayload(id,lesson,{id:'6.4'});
    assert.equal(payload.layout,'physical-cards'); assert.equal(payload.items.map(i=>i.text).join(''),'belongings');
    assert.deepEqual(Object.keys(api.snapshot(id==='section2'?day1:day2)).sort(),['layout','variant']);
  }
  context.ttSetCardMotionStyle('classic'); assert.equal(context.ttStudentDisplayCardPayload('section2',lesson,{id:'6.4'}).layout,undefined);
  assert.equal(JSON.stringify(lesson),before); assert.equal(JSON.stringify(corrected),splits);
  assert.ok(writes.every(([key])=>key==='teachToday.cardMotion.v1'));
});
