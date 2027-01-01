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
test("repeated response differences require two distinct words and lessons",()=>{
  const {state,run}=fixture();
  for (const r of state.masterRecords) {
    const w=r.wordRecords[0];
    w.said=w.word.slice(0,-1);
  }
  assert.match(run().reason,/final letter absent across 2 lessons/);
  state.masterRecords[0].wordRecords[0].said="";
  assert.doesNotMatch(run().reason,/final letter absent/);
});
test("repeated chart halves leave scored words out of practice, including when banks are short",()=>{
  const {state,base,group}=fixture();
  const banks=structuredClone(index.readerChartIndex);
  const page=banks["2.1"].AB[2];
  page.t=page.b;
  const result=logos.plan(state,group,"Test",base,{...index,readerChartIndex:banks},
    {passages:[{id:"a",title:"Sample",level:"AB",substep:"2.1",readerPageStart:4}]});
  assert.equal(result.selection.passage,4);
  assert.equal(result.selection.picks.section2Current.length,0);
  assert.ok(!Object.values(result.selection.picks).flat().includes("held"));
  assert.match(result.reason,/Both halves/);
});
test("Customize switches learners, restores edits and rejects changed evidence",()=>{
  const {group,state,base}=fixture();
  group.status="active";
  group.students.push("Second");
  group.studentIds.Second="s2";
  state.masterRecords.push(...state.masterRecords.map(r=>({...r,studentId:"s2"})));
  const controls={};
  function el(){
    return {children:[],dataset:{},setAttribute(){},append(...items){this.children.push(...items)},
      replaceChildren(...items){this.children=items},querySelector:s=>controls[s] ||= el()};
  }
  const host=el(), buttons=["manual","app","fig","logos"].map(source=>({...el(),dataset:{source}}));
  host.querySelectorAll=()=>buttons;
  const env={
    document:{getElementById:id=>id==="ttSources"?host:null,createElement:el,createTextNode:String},
    appState:state,scopeMap:[{id:"2.1"}],ttPlannerDraft:{lessonType:"group"},ttPickerSelections:{manual:true},
    ttPickerSubstepCache:{},ttReviewWordFilters:{},ttSectionReviewSubsteps:{},ttSentencePickOrder:[],
    ttSection8RealSlots:[],ttSection8SoundElementsManual:false,ttPlannerChartPreview:{},ttAssistantNotice:"",
    ttPlannerActionPending:false,ttPlannerEditingPlanId:null,ttPlannerGroup:()=>group,ttClone:structuredClone,
    ttRenderHomeModePicker(){},ttRenderPlannerPanel:()=>render(),ttSuggestedLessonStartDate:()=>"2026-11-03",
    ttLessonDate:String,ttDateFromKey:String,ttLessonStartDateWarnings:()=>[],ttDefaultSectionReviewSubsteps:()=>({}),
    ttDefaultPassageFor:()=>null,pageList:()=>[2],priorSubstep:s=>s,ttDictationBookWordsFor:()=>index.teachTodayDictationWordIndex.substeps["2.1"].r,
    window:{...index,TeachTodaySyncSafety:require("../sync-safety"),TTLogos:logos,TTRecommendations:{native:()=>false,logosChartBase:()=>base,recommend:()=>null,get:()=>null,evidenceKey:()=>"key"}}
  };
  for (const fn of ["ttDictationBookNonsensePool","readerWordsFromSubstep","ttDictationBookReviewWordPool",
    "vowelSoundList","consonantSoundList","ttKnownWeldedValues","wordElementList","currentDictationSentencesForLesson",
    "ttPassagesForSubstep"]) env[fn]=()=>[];
  require("node:vm").runInNewContext(require("node:fs").readFileSync(require.resolve("../planner-sources"),"utf8"),env);
  const api=env.window.TTPlannerSources, render=()=>api.render(group,null,false);
  assert.equal(render(),"");
  buttons[3].onclick();
  const choose=i=>controls[".src-student"].children[i].onclick();
  choose(0);
  assert.equal(api.selected()?.studentId,"s");
  assert.equal(env.ttPlannerDraft.individualSource,"logos");
  env.ttPickerSelections.section2Current=["edit"];
  choose(1);
  assert.equal(api.selected().studentId,"s2");
  assert.ok(!env.ttPickerSelections.section2Current.includes("edit"));
  choose(0);
  assert.deepEqual(env.ttPickerSelections.section2Current,["edit"]);
  group.dictationAssessments[0].missesByCategory["5 real words"]=[];
  assert.equal(api.valid(api.selected()),false);
  buttons[0].onclick();
  assert.equal(env.ttPickerSelections.manual,true);
});
test("building stays on page and independent spelling includes two prior words",()=>{
  const {group,state,base}=fixture();
  const result=logos.plan(state,group,"Test",base,index,{reviewBanks:[
    {step:"1.6",words:["cats","hats"]},{step:"1.5",words:["ham","can"]}]});
  const {picks,slots}=result.selection;
  assert.equal(slots.filter(s=>s.substep!=="2.1").length,2);
  assert.ok(slots.some(s=>s.substep==="1.6"&&s.word.endsWith("s")));
  assert.ok([...picks.section2Current,...picks.section2CurrentB2].every(w=>index.readerChartIndex["2.1"].AB[2].t.includes(w)));
  assert.ok(slots.every(s=>!Object.values(picks).flat().includes(s.word)));
});
test("assessed spelling survives missing chart without counting another reading lesson",()=>{
  const {group,state}=fixture();
  state.masterRecords.pop();
  const h=logos.history(state,group,"Test",index);
  assert.equal(h.rows.length,1);
  assert.equal(h.dict.length,2);
  group.history[1].status="Test";
  assert.equal(logos.history(state,group,"Test",index).dict.length,1);
});
test("published Logos notes still match without Teach Today placement or a Fig draft",async()=>{
  const {group,state}=fixture();
  for(const r of state.masterRecords) r.wordlistPage=2;
  const idx={...index,TTPlannerEvidence:{...evidence,planChart:()=>assert.fail("unexpected automatic chart")}};
  const base=require("../recommended-next").logosChartBase(state,group,"Test",idx);
  const expected={step:"2.1",date:"2026-11-02",score:14,key:JSON.stringify(["y","g","s","p2","2026-11-02",14,true]),
    selection:{page:2,type:"AB",sentence:null,half:"bottom",picks:{section2Current:["ignored"]},slots:[]}};
  const pools={passages:[{id:"a",title:"Sample",level:"AB",substep:"2.1",readerPageStart:4}]};
  const tagFor=b=>logos.tag(logos.context(state,group,"Test",b,idx),logos.plan(state,group,"Test",b,idx,pools).selection);
  assert.equal(await tagFor(base),await tagFor(expected));
});
test("private journal notes require exact learner, evidence and selections",async()=>{
  const {group,state,base,run}=fixture();
  const k=()=>logos.context(state,group,"Test",base,index);
  const customize=run().selection;
  const evidence=await logos.tag(k(),customize);
  const row={evidence,customize,note:"Check the ending.",sections:run().values};
  const pack=lessons=>JSON.stringify({format:"tt-logos-drafts-1",lessons});
  const notes=logos.annotations(pack([row]));
  assert.equal(notes.get(evidence).note,row.note);
  assert.throws(()=>logos.annotations(pack([row,row])));
  assert.throws(()=>logos.annotations(JSON.stringify({format:"tt-fig-inbox-1",lessons:[row]})));
  assert.notEqual(await logos.tag(k(),{...customize,half:"top"}),evidence);
  state.masterRecords[0].wordRecords[0].said="corrected";
  assert.notEqual(await logos.tag(k(),customize),evidence);
  group.studentIds.Test="other";
  assert.notEqual(await logos.tag(k(),customize),evidence);
});
