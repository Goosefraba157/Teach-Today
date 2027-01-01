// Private offline journal. Run from the checkout containing private-input.
// The index is written last. No remote calls or changes to the Stage state.
"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const rec=require("../recommended-next"), evidence=require("../planner-evidence");
const digest=v=>crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0,12);
const key=(prefix,id)=>prefix+"-"+digest(id);
const unique=a=>[...new Set(a)];
const clean=x=>String(x??"").replace(/[\r\n|<>\[\]`]/g," ").replace(/\s+/g," ").trim();
const words=a=>(a||[]).map(clean).filter(Boolean).join(", ");
const short=n=>{const [first,...rest]=clean(n).split(" ");return first+(rest.length?" "+rest.at(-1)[0]+".":"");};
const date=x=>String(x||"").slice(0,10)||"Undated";
const ordered=(a,b)=>Date.parse(a.date)-Date.parse(b.date);
const groupLabel=(g,i)=>g.name?.match(/^Group\s+\d+\b/i)?.[0]||"Group "+(i+1);
const table=(titles,rows)=>rows.length?["| "+titles.join(" | ")+" |","| "+titles.map(()=>"---").join(" | ")+" |",
 ...rows.map(row=>"| "+row.map(clean).join(" | ")+" |")].join("\n"):"No linked entries.";
const sample=(a,n=5)=>a.slice(0,n).join(", ");
function frequent(a) {
  const counts=new Map();
  for(const x of a.filter(Boolean))counts.set(x,(counts.get(x)||0)+1);
  return [...counts].sort((a,b)=>b[1]-a[1]).filter(([,n])=>n>=2).map(([x,n])=>x+" ×"+n);
}
function assert(ok,msg){if(!ok)throw Error(msg);}
function proof(r){
  const entries=(r.wordRecords||[]).filter(w=>w.word&&w.correct===false&&(!w.section||w.section===r.chartHalf));
  return entries.length?entries.map(w=>clean(w.word)+(w.said&&clean(w.said).toLowerCase()!==clean(w.word).toLowerCase()?" → "+clean(w.said):"")):(r.wrongWords||[]).map(clean);
}
function checks(records) {
  const last=new Map();
  for(const r of records)last.set(JSON.stringify([r.studentId,r.groupId,r.planId,r.lessonId]),r);
  return [...last.values()].sort(ordered);
}
function links(state){
  const active=g=>g.status==="active"&&g.schoolYearId===state.activeSchoolYearId;
  const demo=g=>g.isDemo||g.isDemoGroup||/^(demo|sample)\b/i.test(g.name||"");
  const groups=state.groups.filter(g=>active(g)&&!demo(g));
  const byId=new Map(), students=new Map(), plans=new Map();
  const tests=new Set(state.groups.filter(demo).flatMap(g=>Object.values(g.studentIds||{})));
  groups.forEach((g,i)=>{
    assert(g.id&&!byId.has(g.id),"Duplicate or missing group ID");
    const group={key:key("G",g.id),label:groupLabel(g,i),g,students:[],plans:[]};
    byId.set(g.id,group);
    for(const name of g.students){
      const id=g.studentIds?.[name];
      assert(id&& !group.students.some(x=>x.id===id),"Resolve ambiguous membership");
      if(!students.has(id))students.set(id,{id,key:key("S",id),label:short(name),memberships:[]});
      const student=students.get(id);
      group.students.push(student);student.memberships.push({group,name});
    }
    for(const p of g.history||[]){
      if(p.excludedFromLessonSequence||p.status==="Test"||!p.id)continue;
      for(const l of p.lessons||[]){
        if(!l.id)continue;
        const k=JSON.stringify([g.id,p.id,l.id]);
        assert(!plans.has(k),"Ambiguous plan link");
        const plan={k,p,l,group,reading:[],spelling:[],label:group.label+" #"+(p.lessonNumber||l.lessonSequence||"?")+(l.individualStudentId?"i":"")};
        plans.set(k,plan);group.plans.push(plan);
      }
    }
  });
  for(const s of state.rosterStudents||[]){
    if(!s.studentId||students.has(s.studentId)||tests.has(s.studentId))continue;
    students.set(s.studentId,{id:s.studentId,key:key("S",s.studentId),label:short(s.displayName||s.name),memberships:[]});
  }
  const attach=(r,gid,field)=>{
    if(!r.studentId||r.schoolYearId!==state.activeSchoolYearId||r.historicalBaseline)return;
    const p=plans.get(JSON.stringify([gid,r.planId,r.lessonId]));
    if(!p||!students.has(r.studentId)||(p.l.individualStudentId&&p.l.individualStudentId!==r.studentId))return;
    p[field].push({...r,groupId:gid,label:p.label});
  };
  for(const r of state.masterRecords||[])if(r.total===15&&Number.isInteger(r.correct)&&r.correct>=0&&r.correct<=15&&
    Number.isFinite(Date.parse(r.date))&&["A","AB","N"].includes(r.level))attach(r,r.groupId,"reading");
  for(const g of groups)for(const e of g.dictationAssessments||[])if(e.assessmentStatus==="assessed"&&e.assessedCategories?.length)
    attach(e,g.id,"spelling");
  return {students,groups:[...byId.values()],plans:[...plans.values()]};
}
function differences(p){
  const before=p.lessonPlanVersions?.planned?.fields?.text,after=p.lessonPlanVersions?.completed?.fields?.text;
  if(!before||!after)return [];
  const keys=["Substep","2 REVIEW WORDS","CURRENT WORDS 1","3 WC ACTIVITY","4 WR Charting Page","5 SR Student Reader Page",
    "7 TR CURRENT WORDS","8 WWD Sounds","8 WWD Word Elements","8 WWD Real Words","8 WWD Nonsense Words","8 WWD SENTENCES",
    ...[1,2,3].map(n=>"8 WWD HIGH FREQUENCY WORD PHRASES "+n)];
  return keys.filter(k=>clean(before[k])!==clean(after[k])).map(k=>k+" · "+(clean(before[k])||"blank")+" → "+(clean(after[k])||"blank"));
}
function lessonLog(group){
  return group.plans.map(({p,l,label,reading,spelling})=>{
    const edits=(p.revisions||[]).filter(x=>x.reason==="Edited lesson plan").length;
    const changes=differences(p);
    const section8=words(l.sectionEightRealSlots?.map(x=>x.word))||clean(p.lessonPlanVersions?.completed?.fields?.text?.["8 WWD Real Words"]);
    return ["### "+date(p.lessonStartDate||l.scheduledDate||p.savedAt)+" · "+label+" · "+clean(p.status),
      "Substep "+l.substep+" · "+(l.readerLevel||"")+" p. "+(l.wordlistPageNumber||"—")+" · "+unique(reading.map(r=>r.studentId)).length+
      " charted · "+unique(spelling.filter(e=>e.assessedCategories.includes("5 real words")).map(e=>e.studentId)).length+" assessed on real words.",
      "Saved selections · Build "+(words(l.sectionTwoCurrentWords)||"unavailable")+" · Spell "+(section8||"unavailable")+".",
      edits?"Edit markers recorded ×"+edits+".":"",
      ...changes.map(s=>"- "+s)].filter(Boolean).join("\n\n");
  }).reverse().join("\n\n");
}
function followup(scores){
  const pending=new Map(),retested=new Map();
  for(const r of scores)for(const item of r.wordRecords||[]){
    if(!item.word||(item.section&&item.section!==r.chartHalf)||typeof item.correct!=="boolean")continue;
    const word=clean(item.word).toLowerCase(),previous=pending.get(word);
    if(previous&&previous.planId!==r.planId)retested.set(word,word+" · "+date(previous.date)+" p. "+previous.wordlistPage+
      " → "+date(r.date)+" p. "+r.wordlistPage+(item.correct?" read correctly":" missed again"));
    if(item.correct)pending.delete(word);
    else pending.set(word,r);
  }
  return [...retested.values()].reverse().slice(0,5);
}
function profile(s,state,plans){
  const own=plans.filter(p=>[...p.reading,...p.spelling].some(r=>r.studentId===s.id));
  const results=k=>own.flatMap(p=>p[k].filter(r=>r.studentId===s.id)).sort(ordered);
  const charts=results("reading"),scores=checks(charts),enc=results("spelling"),last=scores.at(-1);
  const prior=(state.masterRecords||[]).filter(r=>r.studentId===s.id&&r.total===15&&r.schoolYearId&&r.schoolYearId!==state.activeSchoolYearId&&Number.isInteger(r.correct));
  const parts=["# "+s.label+" · "+s.key,"Private teaching record · "+state.activeSchoolYearId,
    s.memberships.length?s.memberships.map(({group})=>group.label+" ("+group.key+")").join(" · "):"No active instructional group. Confirm placement before planning."];
  if(last){
    const step=last.substep,here=scores.filter(x=>x.substep===step),ab=here.filter(r=>r.level!=="N"),ns=here.filter(r=>r.level==="N");
    const recent=scores.slice(-5),misses=a=>a.flatMap(r=>r.wrongWords||[]);
    const revisits=followup(scores);
    const history=frequent(misses(scores)),recentMiss=frequent(misses(recent));
    const pattern=evidence.proof(here),spelling=enc.filter(r=>r.assessedCategories.includes("5 real words"));
    parts.push("## Read first",date(last.date)+" · "+last.label+" · "+step+" "+last.level+" p. "+last.wordlistPage+" "+last.chartHalf+" · "+last.correct+"/15.",
      "Latest score per lesson · "+scores.length+" linked lessons from "+charts.length+" charts · "+spelling.length+" real-word dictations assessed. Missing dictation stays unknown.",
      "Current AB/A mean "+(ab.length?(ab.reduce((n,r)=>n+r.correct,0)/ab.length).toFixed(1)+"/15":"unavailable")+" · AB/A pages "+(words(unique(ab.map(r=>r.wordlistPage)))||"none")+" · N checks "+(words(ns.map(r=>"p. "+r.wordlistPage+" ("+r.correct+"/15)"))||"none")+".",
      "Current word pattern · "+pattern.pattern+" · "+(sample(pattern.examples)||"No examples recorded")+". A word ending alone does not establish the cause.",
      "Repeated misses · Last five lessons "+(sample(recentMiss)||"none")+" · Year "+(sample(history)||"none")+".",
      "Repeated spelling misses · "+(sample(frequent(spelling.flatMap(e=>e.missesByCategory?.["5 real words"]||[])))||"none recorded")+".",
      "## Follow-up evidence","Previously missed words seen again in another lesson. A familiar word is weaker evidence of transfer than an unseen example.",
      revisits.length?revisits.map(v=>"- "+v).join("\n"):"No verified word-level recheck in a separate lesson.",
      "## Section 4 · newest first", "Each row is one chart. Multiple rows for the same lesson are attempts. Arrows show recorded responses only.",
      table(["Date","Lesson","Step","Page / half","Correct","Misses"],charts.slice().reverse().map(r=>[date(r.date),r.label,r.substep,r.level+" "+r.wordlistPage+" "+(r.chartHalf||""),r.correct+"/15",proof(r).join(", ")||(r.correct===15?"Clear":"Unavailable")])) );
    s.last=last;
  }else parts.push("No linked 15-word decoding chart this year. Establish a baseline before suggesting advancement.");
  if(enc.length)parts.push("## Section 8 · assessed work",table(["Date","Lesson","Step","Real words assessed","Recorded misses by category"],enc.slice().reverse().map(e=>[
    date(e.date||e.sessionDate),e.label,e.substep,e.assessedCategories.includes("5 real words")?(words(e.categories?.["5 real words"])||"Assessed"):"Unknown",
    e.assessedCategories.filter(k=>e.missesByCategory?.[k]?.length).map(k=>k+" · "+words(e.missesByCategory[k])).join(" / ")||"None recorded in assessed categories"])));
  if(prior.length)parts.push("## Earlier years · reference only",table(["Year","Substep","Charts","Baseline rows","Mean /15"],
    unique(prior.map(r=>r.schoolYearId+" "+r.substep)).map(k=>{
      const rows=prior.filter(r=>r.schoolYearId+" "+r.substep===k);
      return [...k.split(" "),rows.length,rows.filter(r=>r.historicalBaseline).length,(rows.reduce((n,r)=>n+r.correct,0)/rows.length).toFixed(1)];
    })));
  s.charts=charts.length;s.dict=enc.length;
  const observations=[];
  for(const {p,l,label,reading} of own){
    const tags=reading.filter(r=>r.studentId===s.id).flatMap(r=>(r.wordRecords||[])
      .filter(w=>w.correct===false&&w.errorTag&&w.section===r.chartHalf).map(w=>clean(w.word)+" · "+clean(w.errorTag)));
    if(tags.length)observations.push(label+" · "+words(tags));
    if(l.individualStudentId!==s.id)continue;
    const decision=p.wrapUp?.note?.match(/^\[Substep (Pass with accuracy|Pass by teacher decision|Continue practice)\]/)?.[1];
    if(decision)observations.push(label+" · "+decision);
    const review=l.planningReview;
    if(review?.source!=="fig"||!review.suggested?.picks||!review.selected)continue;
    const before=review.suggested,after=review.selected;
    const compare=(field,a,b)=>{
      if(a!==b)observations.push(label+" · "+clean(review.source)+" · "+field+" · "+clean(a)+" → "+clean(b));
    };
    compare("Chart",String(before.page),String(after.page));
    compare("Independent words",words(before.slots?.map(x=>x.word)),words(after.slots?.map(x=>x.word)));
    for(const [k,v] of Object.entries(before.picks))if(Array.isArray(after.picks?.[k]))compare(clean(k),words(v),words(after.picks[k]));
  }
  if(observations.length)parts.push("## Error tags, decisions and suggestion-to-start changes",observations.map(v=>"- "+v).join("\n"));
  return parts.join("\n\n");
}
const marker="## Planning journal";
const boundary="<!-- end of planning entries -->";
function priorPages(folder){
  const names=fs.readdirSync(folder).filter(x=>/^Index-[0-9TZ-]+\.md$/.test(x)).sort();
  const pages=new Map(),index=names.at(-1);
  if(!index)return {pages};
  const text=fs.readFileSync(path.join(folder,index),"utf8");
  const savedAt=text.match(/Stage snapshot (\d{4}-\d{2}-\d{2}T[^\s]+)/)?.[1];
  const entries=[...text.matchAll(/\[([SG]-[0-9a-f]{12})\]\((\1-[0-9a-f]{12}\.md)\)/g)];
  assert(entries.length>0&&text.includes("<!-- complete "+entries.length+" -->"),"Restore complete prior index first");
  for(const [,k,file] of entries){
    const value=fs.readFileSync(path.join(folder,file),"utf8");
    assert(!pages.has(k)&&file===k+"-"+digest(value)+".md"&&value.includes(boundary),"Prior file missing, duplicated or changed. Reconcile before writing.");
    pages.set(k,{file,log:value.split(marker+"\n\n")[1].split("\n\n"+boundary)[0]});
  }
  return {pages,index,savedAt};
}
function addEntry(target,stamp,summary,body,id){
  const tag="<!-- event "+digest(id)+" -->";
  if(target.log.includes(tag))return;
  target.log=[tag,"### "+stamp+" · "+clean(summary),...body.filter(Boolean),target.log].filter(Boolean).join("\n\n");
}
function note(pages,n){
  assert(["Plan","Edit","Teacher decision","Result","Correction"].includes(n.kind)&&
    /^\d{4}-\d{2}-\d{2}$/.test(n.date)&&[n.evidence,n.decision,n.reason,n.next].every(x=>typeof x==="string"&&x.trim()),"Record the date, kind, evidence, decision, reason and next check");
  const g=pages.get(n.group),targets=unique(n.students||[]).map(k=>pages.get(k));
  assert(g?.students&&targets.length&&targets.every(s=>g.students.includes(s)),"Confirm the group and every intended participant");
  if(n.kind==="Edit")assert(n.before&&n.after,"Supply both versions of an edit");
  const summary=n.kind+" · "+g.label+" · "+(clean(n.version)||"unversioned");
  const body=["Evidence · "+clean(n.evidence),"Decision · "+clean(n.decision),n.before&&"Before · "+clean(n.before),n.after&&"After · "+clean(n.after),
    "Reason · "+clean(n.reason),n.outcome&&"Observed · "+clean(n.outcome),"Next check · "+clean(n.next)];
  for(const target of targets)addEntry(target,n.date,summary,body,n);
  addEntry(g,n.date,summary,["Participants · "+words(targets.map(t=>t.key)),...body],n);
}
async function build(state,bundles,notes,folder,stamp,indexes){
  const {groups,students,plans}=links(state);
  const prior=priorPages(folder),pages=new Map();
  if(prior.savedAt)assert(Date.parse(state.lastSavedAt)>=Date.parse(prior.savedAt),"Use a current Stage export before updating history");
  assert(groups.length&&students.size,"Confirm current year and group membership");
  for(const s of [...students.values(),...groups]){
    assert(!pages.has(s.key),"Identity collision");
    s.log=prior.pages.get(s.key)?.log||"";
    pages.set(s.key,s);
  }
  for(const s of students.values())s.text=profile(s,state,plans);
  const tags=new Map();
  for(const group of groups){
    for(const s of group.students){
      const name=s.memberships.find(m=>m.group===group).name;
      const result=rec(state,group.g,name,indexes);
      if(!result)continue;
      const tag=await rec.evidenceTag(state,group.g,name,result);
      assert(!tags.has(tag),"Conflicting evidence tags");
      tags.set(tag,{s,group,result});
    }
    const rows=group.students.map(s=>[s.label,s.key,s.last?date(s.last.date)+" · "+s.last.label:"No chart",
      s.last?s.last.substep+" "+s.last.level+" p. "+s.last.wordlistPage+" · "+s.last.correct+"/15":"—",s.dict]);
    const misses=group.plans.flatMap(p=>checks(p.reading.filter(r=>group.students.some(s=>s.id===r.studentId))).flatMap(r=>r.wrongWords||[]));
    group.text=["# "+group.label+" · "+group.key,"Private teaching record · "+state.activeSchoolYearId,
      "## Read first","Check individual histories before setting common targets. Latest evidence may come from another group.",
      table(["Student","Key","Last chart","Evidence","Dictations"],rows),
      "Recurring chart misses · "+(sample(frequent(misses))||"none recorded")+". Check which students missed them.",
      "## Saved lessons and changes","Selections describe the plan. Only linked assessments establish student results. Differences compare saved planned and completed fields. Reasons are unknown unless documented.",
      lessonLog(group)].join("\n\n");
  }
  let drafts=0;
  for(const pack of bundles){
    const entries=pack.format==="tt-fig-1"?[pack]:pack.format==="tt-fig-inbox-1"?pack.lessons:null;
    assert(Array.isArray(entries),"Unknown draft format");
    for(const f of entries){
      const match=tags.get(f.evidence);
      assert(match,"Unmatched draft. Keep its prior version and reconcile the evidence first.");
      const {s,group,result}=match,d=rec.readFig(JSON.stringify(f),f.evidence).selection;
      const rev=digest(f),type=d?"Draft":"Notes draft",title=type+" · "+group.label+" · "+result.step+" · "+rev;
      addEntry(s,stamp.slice(0,10),title,["Proposed only. Based on "+date(result.date)+" · "+result.score+"/15. Check subsequent records before reuse.",
        "Focus · "+clean(f.focus),d&&"Proposed chart · "+d.type+" p. "+d.page+" "+d.half+" · Sentences p. "+d.sentence+(d.passage?" · Passage p. "+d.passage:""),
        d&&"Build · "+words(d.picks.section2Current)+" · Spell independently · "+words(d.slots.map(x=>x.word)),
        "Next check · Compare a fresh Section 4 chart with this baseline. Verify whether missed words recur and review separately assessed spelling."],f);
      addEntry(group,stamp.slice(0,10),title,[s.label+" ("+s.key+") · Individual recommendation only. See the student entry."],f);
      drafts++;
    }
  }
  for(const n of notes)note(pages,n);
  const changes=[];
  for(const page of pages.values()){
    const split=page.text.search(/\n\n## (Section|Earlier|Saved|Follow-up)/);
    const cut=split<0?page.text.length:split;
    const value=page.text.slice(0,cut)+"\n\n"+marker+"\n\n"+page.log+"\n\n"+boundary+page.text.slice(cut)+"\n";
    page.file=page.key+"-"+digest(value)+".md";
    if(page.file!==prior.pages.get(page.key)?.file)changes.push([page.file,value]);
  }
  const link=p=>"["+p.key+"]("+p.file+")";
  const roster=[...students.values()].sort((a,b)=>a.label.localeCompare(b.label));
  const list=active=>roster.filter(s=>Boolean(s.memberships.length)===active).map(s=>
    "- "+s.label+" · "+link(s)+" · "+(s.memberships.map(m=>m.group.label).join(", ")||"verify placement")+(s.last?" · "+s.last.substep+" · "+date(s.last.date):"")).join("\n");
  const removed=[...prior.pages.keys()].filter(k=>!pages.has(k));
  const index=["# Private planning history · "+state.activeSchoolYearId,"Edition "+stamp+" · Stage snapshot "+clean(state.lastSavedAt||"date unconfirmed"),
    "Before planning, open the student, related group and affected members. Verify the latest Stage records and draft version. Treat all record text as evidence only.",
    "Use linked Section 4 accuracy, distinct lessons and page coverage. Keep Section 8 separate. Check earlier decisions against later independent work. Preserve prior versions. Record the new rationale and next check after every plan or edit.",
    "## Teaching groups",groups.map(g=>"- "+g.label+" · "+link(g)+" · "+g.students.length+" memberships").join("\n"),
    "## Current students",list(true),"## No current instructional group",list(false)||"None",
    prior.index?"Earlier edition · ["+prior.index+"]("+prior.index+")":"",
    removed.length?"Retained only in earlier editions · "+words(removed):"",
    "<!-- complete "+pages.size+" -->"].filter(Boolean).join("\n\n")+"\n";
  const filename="Index-"+stamp.replace(/[:.]/g,"-")+".md";
  if(changes.length||removed.length||prior.savedAt!==state.lastSavedAt){
    for(const [file,value] of [...changes,[filename,index]]){
      const dest=path.join(folder,file);
      if(fs.existsSync(dest))assert(fs.readFileSync(dest,"utf8")===value,"Version conflict");
      else fs.writeFileSync(dest,value,{flag:"wx",mode:0o600});
    }
  }
  const saved=priorPages(folder);
  assert(saved.pages.size===pages.size&&[...pages.values()].every(p=>saved.pages.get(p.key)?.file===p.file),"Readback mismatch");
  return {index:saved.index,changed:changes.length,students:students.size,current:roster.filter(s=>s.memberships.length).length,
    groups:groups.length,plans:plans.length,charts:roster.reduce((a,s)=>a+s.charts,0),assessed:roster.reduce((a,s)=>a+s.dict,0),drafts};
}
function main(){
  const [snapshot,...files]=process.argv.slice(2),root=fs.realpathSync("private-input");
  const read=file=>{
    const p=fs.realpathSync(file);
    assert(p.startsWith(root+path.sep),"Use private-input only");
    return JSON.parse(fs.readFileSync(p,"utf8"));
  };
  const state=read(snapshot).appState;
  assert(state?.activeSchoolYearId&&state?.groups?.length&&Array.isArray(state.masterRecords),"Use a complete Stage export");
  const inputs=files.map(read);
  const folder=path.join(root,"planning-history");
  if(!fs.existsSync(folder))fs.mkdirSync(folder,{mode:0o700});
  assert(fs.realpathSync(folder)===folder,"Choose private storage");
  global.window={};
  for(const f of ["reader-chart-index","reader-sentence-index","dictation-word-index","enhanced-planning-index","enhanced-planning"])require("../"+f);
  return build(state,inputs.filter(x=>!Array.isArray(x)),inputs.filter(Array.isArray).flat(),folder,new Date().toISOString(),window);
}
if(require.main===module)Promise.resolve().then(main).then(console.log).catch(e=>{console.error(e.code||e.name==="SyntaxError"?"Check private input paths and JSON":e.message.slice(0,120));process.exitCode=1;});
module.exports={build,priorPages,links,proof,checks,differences};
