const test=require("node:test"), assert=require("node:assert/strict");
const {plan,matchCampus,windows}=require("../campus-pulls");
const calendar=require("../attendance-calendar"), api=require("../planner-evidence");
const year="2026-2027", today="2027-01-12";
function fixture(){
  const site={blocks:""},settings=new Map();
  const g={id:"g",schoolYearId:year,status:"active",name:"Green",students:["Blue A","Amber B","Red C"],
    studentIds:{"Blue A":"a","Amber B":"b","Red C":"c"},history:[{id:"p",lessons:[{id:"1"},{id:"2"}]}],dictationAssessments:[]};
  const state={groups:[g],activeSchoolYearId:year,masterRecords:[],attendanceSessions:{g:{}}};
  for(const id of ["a","b","c"])settings.set(id,{site:id==="c"?{}:site,hours:"MTWR 09:00-10:00"});
  function add(id,lessonId,date,spell){
    const r={studentId:id,groupId:"g",schoolYearId:year,planId:"p",lessonId,date};
    if(spell)g.dictationAssessments.push({...r,assessmentStatus:"assessed",assessedCategories:["5 real words"]});
    else state.masterRecords.push({...r,level:"AB",total:15,correct:10});
  }
  const run=(d=today,time="09:00",duration=25)=>plan(state,calendar,api,site,settings,duration,new Date(d+"T"+time+":00-06:00"));
  return {state,g,site,settings,add,run};
}
test("campus identification rejects uncertain, distant and ambiguous fixes",()=>{
  const p={latitude:32,longitude:-96,accuracy:15},s={point:p};
  assert.equal(matchCampus(p,[s]),s);
  for(const list of [[],[s,s],[{point:{...p,latitude:33}}]])assert.equal(matchCampus(p,list),null);
  assert.equal(matchCampus({...p,accuracy:101},[s]),null);
});
test("same campus, no overlap, exact duration and no writes",()=>{
  const {state,run}=fixture(),before=structuredClone(state);
  assert.deepEqual(run().slots.map(s=>[s.start,s.end]),[[540,565],[565,590]]);
  assert.equal(run(today,"09:31",30).slots.length,0);
  assert.equal(run(today,"09:40",20).slots.length,1);
  assert.deepEqual(before,state);
});
test("campus testing, absence, no session, day reason, break and Friday",()=>{
  const {run,site,state,g}=fixture();
  site.blocks=today+" 09:00-09:35";
  assert.deepEqual(run().slots.map(s=>s.start),[575]);
  state.attendanceSessions.g[today]={attendance:{"Amber B":false}};
  assert.equal(run().slots[0].row.label,"Blue A.");
  state.attendanceSessions.g[today]={status:"no-session"};
  assert.equal(run().slots.length,0);
  state.attendanceSessions.g={};
  g.attendanceDayReasons={[today]:{reason:"testing"}};
  assert.equal(run().slots.length,0);
  assert.match(run("2027-01-04").message,/Winter/);
  assert.match(run("2027-01-08").message,/Monday/);
});
test("only distinct linked pairs count, including split days",()=>{
  const {add,run}=fixture();
  add("a","1","2026-12-17");add("a","2",today,true);
  assert.equal(run().rows.find(r=>r.label==="Blue A.").full,0);
  add("a","1",today,true);add("a","1",today,true);
  assert.equal(run().rows.find(r=>r.label==="Blue A.").full,1);
  add("a","2",today);
  assert.equal(run().slots.length,1);
});
test("oldest strand and constrained days break ties, unknown schedules stay unscheduled",()=>{
  const {add,run,settings}=fixture();
  for(const id of ["a","b"]){
    add(id,"1","2026-12-17");add(id,"1",id==="a"?"2026-12-10":"2026-12-16",true);
  }
  assert.equal(run().slots[0].row.label,"Blue A.");
  settings.get("b").hours="T 09:00-09:30";
  assert.equal(run().slots[0].row.label,"Amber B.");
  settings.get("b").hours="";
  assert.equal(run().slots.length,1);
  assert.throws(()=>windows("MT 08:50-08:00"));
  assert.throws(()=>windows("2027-02-30 09:00-10:00",true));
});
test("short week adjusts the feasible target and finished pairs are not suggested again today",()=>{
  const {run,add,site,settings}=fixture();
  add("a","1",today);add("a","1",today,true);
  assert.equal(run().rows.find(r=>r.label==="Blue A.").reason,"Paired today");
  settings.get("a").hours="TW 09:00-10:00";
  site.blocks="2027-01-13 00:00-23:59";
  assert.equal(run().rows.find(r=>r.label==="Blue A.").goal,1);
  assert.equal(run().slots.length,1);
  assert.match(run("2027-01-05").message,/Staff/);
});
const {readProfile}=require("../campus-pulls");
function profile(){
  return {kind:"teach-today-campus-v1",year,sites:["North","East"].map((name,i)=>({
    name,address:"School "+i,point:{latitude:30+i,longitude:-90},studentIds:i?["b"]:["a"]
  }))};
}
test("campus follows student ID after a group transfer, rename and new enrollment",()=>{
  const {state,g}=fixture(),data=profile(),before=structuredClone(state);
  const loaded=readProfile(data,state,calendar);
  assert.deepEqual(state,before);
  assert.equal(loaded.unassigned,1);
  g.students=["Amber B","Blue A"];
  g.studentIds["Blue A"]="new";
  state.groups.push({...g,id:"other",students:["Renamed Z"],studentIds:{"Renamed Z":"a"}});
  for(const config of loaded.assignments.values()) config.hours="T 09:00-10:00";
  const result=plan(state,calendar,api,loaded.sites[0],loaded.assignments,25,new Date(today+"T15:00:00Z"));
  assert.deepEqual(result.rows.map(r=>r.label),["Renamed Z."]);
  const reloaded=readProfile(data,state,calendar);
  assert.equal(reloaded.assignments.get("a").site.name,"North");
  assert.equal(reloaded.assignments.has("new"),false);
});
test("reject wrong year, overlapping IDs, invalid points and unrelated rosters",()=>{
  const {state}=fixture();
  for(const change of [d=>d.year="other",d=>d.sites[1].studentIds.push("a"),
    d=>d.sites[0].point.latitude=91,d=>d.sites.forEach(s=>s.studentIds=[])]){
    const data=profile();change(data);
    assert.throws(()=>readProfile(data,state,calendar));
  }
});
test("Home shows two timed suggestions and never assigns a time without a schedule",()=>{
  const {run,settings,add}=fixture();
  assert.deepEqual(run().picks.map(p=>p.start),[540,565]);
  settings.get("a").hours="";
  assert.equal(run().picks.length,1);
  settings.get("b").hours="";
  add("a","1","2026-12-10");add("b","1","2026-12-16");
  add("a","1","2026-12-10",true);add("b","1","2026-12-16",true);
  const picks=run().picks;
  assert.deepEqual(picks.map(p=>p.row.label),["Blue A.","Amber B."]);
  assert.ok(picks.every(p=>p.start===undefined));
});
test("untimed priorities respect absence, campus testing and day closures",()=>{
  const {run,settings,state,site,g}=fixture();
  for(const c of settings.values()) c.hours="";
  state.attendanceSessions.g[today]={attendance:{"Blue A":false}};
  assert.deepEqual(run().picks.map(p=>p.row.label),["Amber B."]);
  site.blocks=today+" 09:00-10:30";
  assert.equal(run().picks.length,0);
  g.attendanceDayReasons={[today]:{reason:"testing"}};
  assert.equal(run(today,"11:00").picks.length,0);
});
test("compact strip limits timed and untimed suggestions to the first three",()=>{
  const {run,settings,site,g}=fixture();
  settings.get("c").site=site;
  g.students.push("Gold D");g.studentIds["Gold D"]="d";
  settings.set("d",{site});
  for(const c of settings.values()) c.hours="T 09:00-11:00";
  const timed=run();
  assert.equal(timed.slots.length,4);
  assert.deepEqual(timed.picks.map(p=>p.start),[540,565,590]);
  for(const c of settings.values()) c.hours="";
  const unknown=run();
  assert.equal(unknown.picks.length,3);
  assert.ok(unknown.picks.every(p=>p.start===undefined));
});
test("short campus labels retain the identifying name",()=>{
  const {shortCampus}=require("../campus-pulls");
  assert.equal(shortCampus("Faye J. Oak Elementary School"),"Oak");
  assert.equal(shortCampus("E.M. Field Elementary School"),"Field");
  assert.equal(shortCampus("Lee A. Park New Tech Academy"),"Park");
  assert.equal(shortCampus("North Ridge"),"North Ridge");
});
