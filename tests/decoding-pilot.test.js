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
test("a passing transfer previews the next book without changing the evidence, last group or sequence",()=>{
  const idx={readerChartIndex:{"2.5":indexes.readerChartIndex["2.1"],"3.1":{AB:{7:{t:Array(15).fill("target"),b:[]}}}}};
  const g={...group,substep:"2.5"};
  const state={groups:[g],masterRecords:[2,4,5].map((page,i)=>({...row,substep:"2.5",planId:"p"+(i+1),lessonId:"l"+(i+1),
    level:i===2?"N":"AB",wordlistPage:page,correct:12,wrongWords:["target"],date:"2026-11-0"+(i+1)}))};
  const before=JSON.stringify(state);
  const result=recommend(state,g,"Example",idx);
  const independent=recommend.logosChartBase(state,g,"Example",{...idx,TTPlannerEvidence:require("../planner-evidence")});
  assert.deepEqual([independent.step,independent.type,independent.page],["2.5","N",5]);
  assert.equal(independent.targetStep,undefined);
  assert.deepEqual(independent.selection.picks,{});
  assert.deepEqual([result.step,result.targetStep,result.page,result.type,result.selection.half,result.encoded],["2.5","3.1",7,"AB","top",false]);
  assert.equal(result.selection.picks.section2Review.includes("target"),false);
  assert.equal(JSON.stringify(state),before);
  state.masterRecords.at(-1).correct=11;
  assert.equal(recommend(state,g,"Example",idx).targetStep,"2.5");
});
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
  assert.equal(run(row,{...row,level:"B",date:"2026-10-02"}),null);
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

const folder = {id:"root-folder",ownedByMe:true,shared:false};
const inbox = {...folder,id:"inbox",mimeType:"application/json",size:"1024"};
const listing = (...files) => ({files});
test("only creates an empty inbox in a single private owned backup folder", async () => {
  const created=[];
  const read = (...responses) => recommend.readInbox(async()=>responses.shift(),async parent=>created.push(parent));
  for (const responses of [[listing()],[listing(folder,folder)],[listing({...folder,shared:true})],
    [listing(folder),listing({...inbox,shared:true})],[listing(folder),listing({...inbox,size:"99999999"})],
    [listing(folder),{files:[],nextPageToken:"more"}],[listing(folder),listing(inbox),{format:"bad"}]]) {
    await assert.rejects(read(...responses));
  }
  assert.deepEqual(created,[]);
  assert.deepEqual(await read(listing(folder),listing()),[]);
  assert.deepEqual(created,[folder.id]);
});
test("Drive matches only current evidence with no changes to official records", async () => {
  const g={...group,status:"active"};
  const state={groups:[g],activeSchoolYearId:"y",masterRecords:[row,{...row,studentId:"o"}]};
  const before=JSON.stringify(state);
  const evidence=await recommend.evidenceTag(state,g,"Example",run(row));
  const lesson={format:"tt-fig-1",evidence,focus:"Review",sections:Array(9).fill("check")};
  const read = (...lessons)=>{
    const replies=[listing(folder),listing(inbox),{format:"tt-fig-inbox-1",lessons}];
    return recommend.readInbox(async()=>replies.shift(),()=>assert.fail("unexpected write"));
  };
  await assert.rejects(read(lesson,lesson));
  const items=await read(lesson);
  const matches=await recommend.matchInbox(state,items,indexes);
  assert.equal(matches.size,1);
  assert.equal(before,JSON.stringify(state));
  state.masterRecords.push({...row,date:"2026-10-02",correct:12});
  assert.equal((await recommend.matchInbox(state,items,indexes)).size,0);
});
