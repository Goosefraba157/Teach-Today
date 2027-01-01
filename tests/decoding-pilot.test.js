const test = require("node:test");
const assert = require("node:assert/strict");
const recommend = require("../recommended-next.js");
const entry = {t:Array(15).fill("top"),b:Array(15).fill("bottom")};
const indexes = {readerChartIndex:{"2.1":{AB:{2:entry,4:entry},N:{5:entry}}}};
const group = {id:"g",students:["Example","Other"],studentIds:{Example:"s",Other:"o"},schoolYearId:"y",
  lessonSerial:28,history:[1,2,3].map(i=>({id:"p"+i,status:"Taught",lessons:[{id:"l"+i}]}))};
const row = {studentId:"s",planId:"p1",lessonId:"l1",groupId:"g",schoolYearId:"y",level:"AB",
  substep:"2.1",wordlistPage:2,chartHalf:"top",date:"2026-10-01",total:15,correct:11,automaticity:false};
const run = (...masterRecords) => recommend({masterRecords},group,"Example",indexes);
test("a partial lesson gives a private preview without advancing counters or closing the lesson", () => {
  const before = JSON.stringify(group);
  const result = run(row);
  assert.equal(result.page,2);
  assert.equal(result.fields.length,9);
  assert.match(result.fields[3][1],/bottom half/);
  assert.equal(result.encoded,false);
  assert.equal(JSON.stringify(group),before);
});
test("latest attempt counts once, 12 advances despite missing dictation", () => {
  const result = run({...row,date:"2026-10-02",correct:12},row);
  assert.equal(result.page,4);
  assert.equal(result.count,1);
  assert.equal(result.average,12);
});
test("ignore unrelated, unlinked, partial and other student data", () => {
  for (const patch of [{studentId:"o"},{planId:"other"},{lessonId:"other"},{schoolYearId:"other"},{total:5},{correct:null}])
    assert.equal(run({...row,...patch}),null);
  assert.equal(run(row,{...row,studentId:"o",correct:15,wrongWords:["other"]}).page,2);
});
test("follow completed real pages with an N check, then review advancement", () => {
  const next = {...row,planId:"p2",lessonId:"l2",wordlistPage:4,correct:13,date:"2026-10-02"};
  assert.equal(run(row,next).type,"N");
  const n = {...row,planId:"p3",lessonId:"l3",wordlistPage:5,level:"N",correct:12,date:"2026-10-03"};
  assert.match(run(row,next,n).reason,/Review for advancement/);
  assert.doesNotMatch(run(row,next,{...n,correct:11}).reason,/Review for advancement/);
});

test("Mr. Fig lessons require a matching student, current evidence and nine text sections", async () => {
  const state = {masterRecords:[row,{...row,studentId:"o"}]};
  const tag = name => recommend.evidenceTag(state,group,name,recommend(state,group,name,indexes));
  const evidence = await tag("Example");
  const file = {format:"tt-fig-1",focus:"Check the ending",sections:Array(9).fill("practice"),evidence};
  const read = key => recommend.readFig(JSON.stringify(file),key);
  assert.equal(read(evidence).values.length,9);
  const other = await tag("Other");
  assert.throws(()=>read(other),/mismatch/);
  state.masterRecords.push({...row,date:"2026-11-02",correct:13});
  const later = await tag("Example");
  assert.throws(()=>read(later),/mismatch/);
  file.sections.pop();
  assert.throws(()=>read(evidence),/format/);
  assert.throws(()=>recommend.readFig('{"appState":{}}',evidence),/format/);
});
