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
  assert.deepEqual(detail.parts.map(pilot.markText), ['→ /ü/', '', '→ t']);
  assert.deepEqual(pilot.readDetail('scolds', {spellingDetails: JSON.parse(JSON.stringify(saved.spellingDetails))}), detail);
  assert.equal(detail.sequence, true);
  const replacement = pilot.editDetail(detail, old, 'written', 'ild');
  assert.equal(replacement.parts.length, 1);
  assert.equal(replacement.parts[0].written, 'ild');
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
