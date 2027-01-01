const test=require("node:test");
const assert=require("node:assert/strict");
const {append,scope,list}=require("../stage-draft-versions");
const sync=require("../sync-safety");
function fixture(){
  const g={id:"group",schoolYearId:"year",students:["One","Two"],studentIds:{One:"a",Two:"b"},lessonSerial:4,history:[]};
  const state={groups:[g],activeSchoolYearId:"year",lessonDrafts:{group:{original:true}}};
  return {state,g,key:scope(state,g,"a","app")};
}
test("separate versions survive a backup round trip without changing manual drafts or allocating numbers",async()=>{
  const {state,g,key}=fixture();
  const before=JSON.stringify(state);
  const copy={title:"1.6",text:"Example",lessonId:"excluded"};
  let saves=0;
  const persist=async()=>{saves++};
  await append(state,key,copy,persist);
  await append(state,key,copy,persist);
  await append(state,key,{...copy,text:"Edited"},persist);
  for(const source of ["fig","logos"])await append(state,scope(state,g,"a",source),copy,persist);
  assert.equal(saves,4);
  assert.equal(new Set(state.stagePlannerVersions.map(v=>v.draftId)).size,4);
  assert.ok(state.stagePlannerVersions.every(v=>v.draftId.startsWith("draft-")));
  const read=JSON.parse(JSON.stringify(state));
  assert.deepEqual(list(read,key).map(x=>x.text),["Example","Edited"]);
  assert.equal(list(read,key)[0].lessonId,undefined);
  assert.equal(list(read,scope(state,g,"b","app")).length,0);
  assert.equal(list(read,scope(state,g,"a","logos")).length,1);
  assert.equal(scope(state,g,"a","manual"),null);
  assert.equal(scope(state,g,"missing","app"),null);
  assert.equal(scope(state,{...g},"a","app"),null);
  assert.equal(sync.sharedState(state).stagePlannerVersions,undefined);
  assert.deepEqual(sync.applySharedState(state,sync.sharedState(state)).stagePlannerVersions,read.stagePlannerVersions);
  delete read.stagePlannerVersions;
  assert.equal(JSON.stringify(read),before);
  state.activeSchoolYearId="other";
  assert.equal(scope(state,g,"a","app"),null);
});
test("a storage failure preserves the preceding versions and counts",async()=>{
  const {state,key}=fixture();
  await append(state,key,{title:"1.6",text:"First"},async()=>{});
  const before=JSON.stringify(state);
  await assert.rejects(append(state,key,{title:"1.6",text:"Second"},async()=>{throw Error("full")}),/full/);
  assert.equal(JSON.stringify(state),before);
});
