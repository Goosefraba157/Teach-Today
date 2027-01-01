const test=require("node:test"), assert=require("node:assert/strict");
const logos=require("../logos-planner"), evidence=require("../planner-evidence");
const index={TTPlannerEvidence:evidence,readerChartIndex:{"2.1":{AB:{2:{
  t:["stop","still","star","run","slip","dog","sit","red","hut","fit","dig","tip","fun","win","sun"],
  b:Array(15).fill("held")}}}},teachTodayDictationWordIndex:{substeps:{"2.1":{
    r:["held","ship","shut","shop","cat","dog","hit","red","sit","tip","cut","hot","fox","pen","run","pig"]}}}};
function fixture(){
  const group={id:"g",schoolYearId:"y",students:["Test"],studentIds:{Test:"s"},substep:"2.2",history:[],dictationAssessments:[]};
  const state={activeSchoolYearId:"y",groups:[group],masterRecords:[]};
  for(const i of [1,2]){
    const link={studentId:"s",schoolYearId:"y",groupId:"g",planId:"p"+i,lessonId:"l"+i,substep:"2.1",date:"2026-11-0"+i};
    group.history.push({id:link.planId,lessons:[{id:link.lessonId}]});
    const wordRecords=[{word:i===1?"stick":"step",said:"sip",correct:false,section:"top"},
      ...Array(14).fill({word:"fish",correct:true,section:"top"}),{word:"omit",correct:false,section:"bottom"}];
    state.masterRecords.push({...link,total:15,correct:14,level:"AB",chartHalf:"top",wordRecords});
    const word=i===1?"shell":"shed";
    group.dictationAssessments.push({...link,assessmentStatus:"assessed",assessedCategories:["5 real words"],
      categories:{"5 real words":[word,"a","b","c","d"]},missesByCategory:{"5 real words":[word]}});
  }
  const base={date:"2026-11-02",step:"2.1",score:14,selection:{page:2,type:"AB",half:"bottom"}};
  return {group,state,base,run:()=>logos.plan(state,group,"Test",base,index)};
}
test("separate reading and encoding, reserve scored items and explain nine sections",()=>{
  const {state,run}=fixture(), before=JSON.stringify(state), result=run();
  assert.equal(result.values.length,9);
  assert.match(result.reason,/Confirm placement.*st–.*sip.*sh–/);
  assert.doesNotMatch(result.reason,/omit/);
  const {slots,picks}=result.selection;
  assert.equal(slots.length,5);
  assert.equal(slots[0].word,"ship");
  const words=[...slots.map(s=>s.word),...Object.values(picks).flat()];
  assert.ok(!words.includes("held"));
  assert.equal(new Set(words).size,words.length);
  assert.equal(JSON.stringify(state),before);
});
test("exclude other learners, unassessed categories and mismatched lesson links",()=>{
  const {group,run}=fixture();
  const [a,b]=group.dictationAssessments;
  group.dictationAssessments=[{...a,studentId:"other"},{...b,assessedCategories:[]},{...a,lessonId:"wrong"}];
  assert.match(run().reason,/Spelling: baseline/);
  group.history[1].lessons[0].individualStudentId="other";
  assert.equal(run(),null);
});
test("a correction and a duplicate assessment cannot inflate repetition",()=>{
  const {state,group,run}=fixture();
  const row=state.masterRecords[0];
  state.masterRecords.push({...row,correct:15,wordRecords:row.wordRecords.map(w=>({...w,correct:true}))});
  group.dictationAssessments.push(group.dictationAssessments[0]);
  assert.match(run().reason,/29\/30.*No repeated.*8\/10/);
});
test("stale school year and insufficient independent words fail closed",()=>{
  const {group,state,run,base}=fixture();
  assert.equal(logos.plan(state,group,"Test",base,index,{real:["held"]}),null);
  state.activeSchoolYearId="next";
  assert.equal(run(),null);
});
