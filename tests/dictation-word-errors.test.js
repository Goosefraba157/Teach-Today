const assert = require('node:assert/strict');
const test = require('node:test');
const pilot = require('../dictation-word-errors.js');
const profile = require('../dictation-profile.js');
const card = (text, type = 'consonant') => ({text, type});

const canonical = {items: [card('s'), card('c'), card('old', 'glued'), card('s', 'suffix')]};
const cards = pilot.buildCards('scolds', canonical);
const old = cards[2];

test('pilot defaults off and uses canonical card ranges, including grouped sounds and hyphenated syllables', () => {
  assert.equal(pilot.enabled(), false);
  assert.deepEqual(cards.map(({label,start,end}) => [label,start,end]), [['s',0,1],['c',1,2],['old',2,5],['-s',5,6]]);
  assert.deepEqual(old.children.map(({text,start,end}) => [text,start,end]), [['o',2,3],['l',3,4],['d',4,5]]);
  const pocket = pilot.buildCards('pocket-size', {items:[card('pock','syllable'),card('et','syllable'),card('size','syllable')]},
    text => text === 'pock' ? [card('p'),card('o','vowel'),card('ck')] : []);
  assert.deepEqual(pocket[0].children.map(part => part.text), ['p','o','ck']);
  assert.equal(pocket[2].start,6);
  assert.deepEqual(pilot.buildCards('scolds', {items:[card('s'),card('cold')]}), []);
  assert.equal(pilot.isWordCategory('5 real words'), true);
  assert.equal(pilot.isWordCategory('3 nonsense words'), true);
  assert.equal(pilot.isWordCategory('5 sounds'), false);
  assert.equal(pilot.isWordCategory('HFW from phrase'), false);
});

test('whole glued replacements, nested omissions, vowel sounds and sequence retain every distinct mark', () => {
  let detail = pilot.readDetail('scolds', null);
  detail = pilot.editDetail(detail, old, 'written', 'olt');
  assert.equal(detail.parts[0].written, 'olt');
  detail = pilot.editDetail(detail, old.children[0], 'heard', 'ü');
  detail = pilot.editDetail(detail, old.children[1], 'omit');
  detail = pilot.editDetail(detail, old.children[2], 'written', 't');
  detail = pilot.editDetail(detail, null, 'sequence');
  const saved = pilot.savedValue(detail);
  assert.equal(saved.missed, true);
  assert.equal(detail.parts.length, 3);
  assert.deepEqual(detail.parts.map(pilot.markText), ['ü', '', 't']);
  assert.deepEqual(pilot.readDetail('scolds', {spellingDetails: JSON.parse(JSON.stringify(saved.spellingDetails))}), detail);
  assert.equal(detail.sequence, true);
  const replacement = pilot.editDetail(detail, old, 'written', 'ild');
  assert.equal(replacement.parts.length, 1);
  assert.equal(replacement.parts[0].written, 'ild');
});

test('an unspecified wrong part records no invented omission or replacement and may be refined', () => {
  const vowel = old.children[0];
  const generic = pilot.editDetail(pilot.readDetail('scolds', null), vowel, 'wrong');
  assert.deepEqual(generic.parts, [{start:2,end:3,expected:'o',unspecified:true}]);
  assert.equal(pilot.savedValue(generic).missed,true);
  assert.deepEqual(pilot.readDetail('scolds',{spellingDetails:generic}),generic);
  assert.equal(pilot.readDetail('scolds',{spellingDetails:{...generic,parts:[{...generic.parts[0],written:''}]}}),null);
  const written = pilot.editDetail(generic,vowel,'written','a');
  assert.deepEqual(written.parts,[{start:2,end:3,expected:'o',written:'a'}]);
  const heard = pilot.editDetail(generic,vowel,'heard','ă');
  assert.deepEqual(heard.parts,[{start:2,end:3,expected:'o',heard:'ă'}]);
  const omitted = pilot.editDetail(generic,vowel,'omit');
  assert.deepEqual(omitted.parts,[{start:2,end:3,expected:'o',written:''}]);
  assert.deepEqual(pilot.readDetail('scolds',{spellingDetails:omitted}),omitted,'previously saved explicit omissions retain their meaning');
  assert.deepEqual(pilot.editDetail(omitted,vowel,'wrong'),generic);
  assert.equal(pilot.savedValue(pilot.editDetail(generic,vowel,'clear')).missed,false);
});

test('suffixes are whole spelling units; prefixes and syllables still open into sounds', () => {
  const wishes = pilot.buildCards('wishes',{items:[card('w'),card('i','vowel'),card('sh'),card('es','suffix')]},
    word => [...word].map(letter => card(letter, 'aeiou'.includes(letter) ? 'vowel' : 'consonant')));
  const ending = wishes.at(-1);
  assert.deepEqual(ending,{text:'es',type:'suffix',label:'-es',start:4,end:6,children:[]});
  const generic = pilot.editDetail(pilot.readDetail('wishes',null),ending,'wrong');
  assert.deepEqual(generic.parts,[{start:4,end:6,expected:'es',unspecified:true}]);
  const replaced = pilot.editDetail(generic,ending,'written','s');
  assert.equal(pilot.markText(replaced.parts[0],ending),'-s');
  const oldPartial = {version:1,targetLetters:'wishes',baseMiss:false,sequence:false,parts:[{start:4,end:5,expected:'e',written:''}]};
  assert.deepEqual(pilot.readDetail('wishes',{spellingDetails:oldPartial}),oldPartial);
  const prefix = pilot.buildCards('untwist',{items:[card('un','prefix'),card('twist','syllable')]},
    word => [...word].map(letter => card(letter, 'aeiou'.includes(letter) ? 'vowel' : 'consonant')));
  assert.deepEqual(prefix[0].children.map(part=>part.text),['u','n']);
  assert.equal(prefix[1].children.length,5);
});

test('syllable cards align corrections to their marked letter ranges without repeating the target', () => {
  const [pho, bic] = pilot.buildCards('phobic',{items:[card('pho','syllable'),card('bic','syllable')]},
    text => text === 'pho' ? [card('ph'),card('o','vowel')] : [card('b'),card('i','vowel'),card('c')]);
  const detail = pilot.editDetail(pilot.readDetail('phobic',null),pho.children[1],'heard','ŏ');
  const marked = detail.parts[0];
  assert.deepEqual(pilot.cardSegments(pho,pilot.marksForCard(detail,pho)),[{text:'ph'},{text:'o',mark:marked,correction:'ŏ'}]);
  assert.deepEqual(pilot.cardSegments(bic,pilot.marksForCard(detail,bic)),[{text:'bic'}]);
  const whole = pilot.editDetail(pilot.readDetail('phobic',null),pho,'wrong');
  assert.deepEqual(pilot.cardSegments(pho,pilot.marksForCard(whole,pho)),[{text:'pho',mark:whole.parts[0],correction:''}]);
  assert.deepEqual(pilot.marksForCard(whole,pho.children[0],pho),[],'whole syllable error does not identify an individual sound');
  const revised = pilot.buildCards('phobic',{items:[card('p'),card('h'),card('o','vowel'),card('bic','syllable')]});
  const priorWhole = pilot.editDetail(pilot.readDetail('phobic',null),pho,'written','fo');
  assert.deepEqual(revised.slice(0,3).map(part => pilot.cardSegments(part,pilot.marksForCard(priorWhole,part))[0].correction),['fo','','']);
});

test('clearing a detailed mark preserves a preexisting plain miss, and an unknown details version is read-only', () => {
  const previous = {id:'old-observation', item:'scolds'};
  const base = pilot.readDetail('scolds', previous);
  const edit = pilot.editDetail(base, old, 'omit');
  assert.deepEqual(pilot.savedValue(pilot.editDetail(edit, old, 'clear')), {missed:true, spellingDetails:undefined});
  assert.deepEqual(pilot.savedValue(pilot.editDetail(pilot.editDetail(pilot.readDetail('scolds',null), old,'omit'),old,'clear')), {missed:false,spellingDetails:undefined});
  assert.equal(pilot.readDetail('scolds', {spellingDetails:{version:2}}), null);
  assert.deepEqual(previous, {id:'old-observation', item:'scolds'});
});

test('detailed evidence remains one Section 8 word miss without inferring a written response', () => {
  const assessment = {id:'assessment',studentId:'demo',lessonId:'lesson',section:'section8',assessmentStatus:'assessed',categories:{'5 real words':['scolds','struck','gold','brand','crept']}};
  const mark = {id:'miss',studentId:'demo',lessonId:'lesson',section:'section8',category:'5 real words',item:'scolds',note:'encoding miss',observationCode:'Miss'};
  let details = pilot.editDetail(pilot.readDetail('scolds',null), old.children[0], 'heard', 'ă');
  details = pilot.editDetail(details,old.children[1],'omit');
  assert.deepEqual(profile.score(assessment,'5 real words',[mark]), profile.score(assessment,'5 real words',[{...mark,spellingDetails:details}]));
  assert.equal(profile.score(assessment,'5 real words',[{...mark,spellingDetails:details}]).correct,4);
});

test('insertions use independent letter-boundary offsets and can be refined or cleared', () => {
  const base=pilot.readDetail('scolds',null);
  const generic=pilot.editInsertion(base,1,'mark');
  assert.deepEqual(generic.insertions,[{offset:1}]);
  assert.equal(pilot.savedValue(generic).missed,true);
  const specified=pilot.editInsertion(generic,1,'written','e');
  let multiple=pilot.editInsertion(specified,0,'mark');
  multiple=pilot.editInsertion(multiple,6,'written','s');
  multiple=pilot.editDetail(multiple,old.children[0],'heard','ŭ');
  assert.deepEqual(multiple.insertions,[{offset:0},{offset:1,written:'e'},{offset:6,written:'s'}]);
  assert.deepEqual(pilot.readDetail('scolds',{spellingDetails:multiple}),multiple);
  assert.equal(pilot.readDetail('scolds',{spellingDetails:{...multiple,insertions:[{offset:1},{offset:1}]}}),null);
  assert.equal(pilot.editInsertion(base,-1,'mark'),null);
  assert.equal(pilot.editInsertion(base,7,'mark'),null);
  assert.equal(pilot.editInsertion(base,1,'written',''),null);
  assert.deepEqual(pilot.savedValue(pilot.editInsertion(generic,1,'clear')),{missed:false,spellingDetails:undefined});
  const previousMiss=pilot.editInsertion(pilot.readDetail('scolds',{id:'old'}),1,'mark');
  assert.deepEqual(pilot.savedValue(pilot.editInsertion(previousMiss,1,'clear')),{missed:true,spellingDetails:undefined});
  assert.deepEqual(pilot.insertionChoices('scolds',1).slice(0,2),['s','c']);
  const whole=pilot.editDetail(base,old,'wrong');
  const refined=pilot.editInsertion(whole,3,'mark',undefined,old);
  assert.equal(refined.parts.length,0);
  assert.deepEqual(refined.insertions,[{offset:3}]);
  assert.deepEqual(pilot.cardSegments(old,[],[{offset:3,written:'e'}]),[{text:'o'},{insertion:{offset:3,written:'e'}},{text:'ld'}]);
});

test('custom written corrections preserve short syllables and accented spelling through reload', () => {
  const base=pilot.readDetail('scolds',null);
  const part=pilot.editDetail(base,old,'written','ŏld-uh');
  const inserted=pilot.editInsertion(part,3,'written','bră');
  assert.deepEqual(pilot.readDetail('scolds',{spellingDetails:inserted}),inserted);
  assert.equal(pilot.markText(inserted.parts[0]),'ŏld-uh');
  assert.equal(pilot.editDetail(base,old,'written','<script>'),null);
  assert.equal(pilot.editInsertion(base,3,'written','a'.repeat(25)),null);
});
