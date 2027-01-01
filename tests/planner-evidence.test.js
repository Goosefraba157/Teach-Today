const {test}=require("node:test");
const assert=require("node:assert/strict");
const {calendar,analyze,proof}=require("../planner-evidence");
const cal=require("../attendance-calendar");
test("the proof strip groups identical misses while retaining other examples",()=>{
  const x=proof([{wrongWords:["cats","hats"],wordlistPage:7},{wrongWords:["hats"],wordlistPage:7}]);
  assert.deepEqual(x.examples,["hats (p. 7) ×2","cats (p. 7)"]);
});
const {planChart}=require("../planner-evidence");
const page={t:Array(15),b:Array(15)};
const routeBank={"1.6":{AB:{93:page,94:page,95:page},N:{100:page,101:page}},
  "2.1":{AB:{2:page},N:{3:page}},"2.2":{AB:{6:page}},"2.3":{A:{8:page}}};
const check=(wordlistPage,correct=12,level="AB",substep="1.6")=>({substep,level,wordlistPage,correct,chartHalf:"bottom"});
test("a repeat adds a lesson but does not replace a missing real page, and only one passing N is needed",()=>{
  const rows=[check(93),check(94,14),check(94,14)];
  const plan=()=>planChart(rows,"1.6",routeBank);
  assert.deepEqual([plan().rows.length,plan().done.length,plan().min,plan().choice.page],[3,2,4,95]);
  rows.push(check(95));
  assert.equal(plan().choice.page,100);
  rows.push(check(100,12,"N"));
  assert.deepEqual(plan().choice,{step:"2.1",page:2,half:"bottom",type:"AB"});
  rows.at(-1).correct=11;
  assert.equal(plan().choice.page,101);
  assert.match(plan().action,/Teacher review/);
});
test("an early N does not bypass coverage and a weak real average does not advance",()=>{
  const rows=[check(93,9),check(94,14),check(100,15,"N")];
  const plan=()=>planChart(rows,"1.6",routeBank);
  assert.equal(plan().choice.page,95);
  rows.push(check(95,10),check(101,13,"N"));
  assert.equal(plan().choice.type,"AB");
  assert.equal(plan().canMove,false);
});
test("a one-page step uses the other half before transfer and respects the normal three checks",()=>{
  const rows=[check(2,15,"AB","2.1")];
  const plan=()=>planChart(rows,"2.1",routeBank);
  assert.equal(plan().choice.half,"top");
  rows.push({...rows[0],chartHalf:"top"});
  assert.equal(plan().choice.type,"N");
  rows.push(check(3,12,"N","2.1"));
  assert.equal(plan().choice.step,"2.2");
});
test("no transfer bank requires no N, and the end of the index never invents a substep",()=>{
  const rows=Array(3).fill(check(6,12,"AB","2.2"));
  assert.equal(planChart(rows,"2.2",routeBank).choice.step,"2.3");
  const end=Array(3).fill(check(8,12,"A","2.3"));
  assert.equal(planChart(end,"2.3",routeBank).choice,null);
});
function setup(){
  const group={id:"group",schoolYearId:"2026-2027",history:[]};
  const state={groups:[group],masterRecords:[]};
  const p={t:Array(15),b:Array(15)};
  const bank={"1.6":{AB:{1:p,2:p,3:p},N:{4:p,5:p}},"2.1":{AB:{1:p}},"3.6":{AB:{1:p}}};
  function record(i,level,correct){
    group.history.push({id:"p"+i,lessons:[{id:"l"+i}]});
    state.masterRecords.push({studentId:"x",groupId:group.id,schoolYearId:group.schoolYearId,planId:"p"+i,lessonId:"l"+i,
      date:"2026-12-0"+i,substep:"1.6",level,wordlistPage:i,total:15,correct});
  }
  return {group,state,record,model:()=>analyze(state,group,"x","1.6",bank,"2027-01-01",cal)};
}
test("traditional dates, conditional days, campus and individual group closures",()=>{
 const {group,state}=setup();
 assert.deepEqual(calendar(state,group,"2027-01-01",cal),{weeks:20,next:"2027-01-06",capacity:40,blocked:10});
 group.attendanceDayReasons={"2027-01-06":{reason:"testing"}};
 state.attendanceSessions={group:{"2027-01-07":{status:"no-session"}}};
 assert.equal(calendar(state,group,"2027-01-01",cal).capacity,38);
 assert.equal(calendar(state,group,"2027-03-29",cal).next,"2027-03-30");
 assert.equal(calendar(state,group,"2027-05-27",cal).weeks,0);
});
test("a rechart counts once, another student and unlinked plans cannot enter the mean",()=>{
 const {record,state,model}=setup();
 record(1,"AB",7);
 const r=state.masterRecords[0];
 state.masterRecords.push({...r,correct:13},{...r,studentId:"y"},{...r,planId:"other"});
 record(2,"AB",15);
 const x=model();
 assert.deepEqual([x.rows.length,x.average,x.remaining,x.extra,x.canMove,x.full],[2,14,2,3,false,0]);
 record(3,"AB",14);record(4,"N",10);
 assert.equal(model().canMove,false);
 record(5,"N",12);
 assert.equal(model().canMove,true);
 assert.equal(model().goal,"3.6");
});
test("proof only uses recorded responses for the correct half",()=>{
 const p=proof([{chartHalf:"top",substep:"1.6",wordlistPage:3,wordRecords:[
   {word:"cats",said:"cat",correct:false,section:"top"},{word:"foxes",correct:false,section:"top"},
   {word:"dog",said:"dig",correct:false,section:"bottom"}]}]);
 assert.equal(p.examples.length,2);
 assert.match(p.examples[0],/cats → cat/);
 assert.doesNotMatch(p.examples[1],/→/);
 assert.match(p.pattern,/2 missed/);
});
test("brief separates taught lessons, open chartings, revisions and repeat pages",()=>{
 const {group,state,record}=setup();
 const {progress}=require("../planner-evidence");
 const read=()=>progress(state,group,"x","1.6");
 record(1,"AB",11);record(2,"AB",12);record(3,"N",14);
 const [first,repeat,last]=state.masterRecords;
 Object.assign(first,{chartHalf:"top"});
 Object.assign(repeat,{wordlistPage:1,chartHalf:"bottom"});
 state.masterRecords.push({...first,correct:14},{...last,studentId:"y"});
 group.history[0].status="Taught";group.history[1].status="Complete";
 group.history[2].status="In progress";
 assert.deepEqual(read(),{lessons:2,charts:3,pages:["AB p. 1 top","AB p. 1 bottom","N p. 3"]});
 group.history[1].excludedFromLessonSequence=true;
 group.history[2].status="Test";
 assert.deepEqual(read(),{lessons:1,charts:1,pages:["AB p. 1 top"]});
 assert.deepEqual(progress(state,group,"x","2.1"),{lessons:0,charts:0,pages:[]});
});
test("brief requires student evidence for group work and ignores proposed individual lessons",()=>{
 const {group,state}=setup();
 const {progress}=require("../planner-evidence");
 for(const [id,student,status] of [["a","x","Complete"],["b","y","Complete"],["c","x","Saved"],["d",null,"Taught"],["e",null,"Complete"]])
   group.history.push({id,status,lessons:[{id,substep:"1.6",individualStudentId:student}]});
 const spelling={studentId:"x",schoolYearId:group.schoolYearId,planId:"d",lessonId:"d",assessmentStatus:"assessed",assessedCategories:["5 real words"]};
 group.dictationAssessments=[spelling,spelling,{...spelling,lessonId:"e",planId:"e",assessmentStatus:"unassessed"}];
 assert.deepEqual(progress(state,group,"x","1.6"),{lessons:2,charts:0,pages:[]});
});
