// Teacher Home only. No writes to appState, storage or the network.
(function () {
  "use strict";
  const clock = new Intl.DateTimeFormat("sv-SE", {
    timeZone:"America/Chicago", year:"numeric", month:"2-digit", day:"2-digit",
    hour:"2-digit", minute:"2-digit", second:"2-digit", hourCycle:"h23"
  });
  const minutes = s => Number(s.slice(0,2))*60 + Number(s.slice(3,5));
  const day = value => /^\d{4}-\d\d-\d\d$/.test(value) ? value :
    Number.isFinite(Date.parse(value)) ? clock.format(new Date(value)).slice(0,10) : "";
  const shift = (d,n) => new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10);
  const key = r => JSON.stringify([r.groupId,r.planId,r.lessonId]);
  function windows(text, exception=false) {
    if (!text.trim()) return [];
    return text.split(",").map(part=>{
      const match=/^(\S+)\s+([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/.exec(part.trim());
      if (!match) throw Error("Check the time format. Use 24-hour times and separate entries with commas.");
      const [,days,h,m,endH,endM]=match, start=60*h + +m, end=60*endH + +endM;
      const valid=exception ? /^\d{4}-\d\d-\d\d$/.test(days)&&Number.isFinite(Date.parse(days))&&shift(days,0)===days : /^[MTWR]+$/.test(days);
      if (!valid || start>=end) throw Error("Check the days and start/end times.");
      return {days,start,end};
    });
  }
  function shortCampus(name){
    const base=name.replace(/\s+(?:elementary(?: school)?|new tech academy)$/i,"");
    return base.replace(/^(?:\S+\s+[A-Z]\.\s+|(?:[A-Z]\.\s*){2,})/,"").trim() || name;
  }
  function matchCampus(point,sites) {
    if (!(point.accuracy>=0 && point.accuracy<=100)) return null;
    const near=sites.filter(s=>s.point && Math.hypot(
      (s.point.latitude-point.latitude)*111320,
      (s.point.longitude-point.longitude)*111320*Math.cos(point.latitude*Math.PI/180)
    )<=200);
    return near.length===1 ? near[0] : null;
  }
  function roster(state,calendar) {
    const people=new Map();
    for(const g of calendar.groups(state,state.activeSchoolYearId)){
      if(g.status!=="active") continue;
      for(const name of g.students||[]){
        const id=g.studentIds?.[name];
        if(!id) continue;
        const label=name.trim().split(/\s+/).map((s,i)=>i?s[0]+".":s).join(" ");
        if(!people.has(id)) people.set(id,{id,label,members:[]});
        people.get(id).members.push({g,name});
      }
    }
    return people;
  }
  // A campus belongs to the student. Group membership is only used to find active IDs.
  function readProfile(data,state,calendar){
    if(data?.kind!=="teach-today-campus-v1" || data.year!==state.activeSchoolYearId ||
       !Array.isArray(data.sites) || !data.sites.length) throw Error("Select a campus file for the active year.");
    const active=roster(state,calendar), assignments=new Map(), names=new Set();
    let matched=0;
    const sites=data.sites.map(entry=>{
      const {name,address,point,studentIds}=entry;
      if(typeof name!=="string" || !name.trim() || names.has(name.trim().toLowerCase()) ||
         typeof address!=="string" || !Number.isFinite(point?.latitude) || Math.abs(point.latitude)>90 ||
         !Number.isFinite(point.longitude) || Math.abs(point.longitude)>180 || !Array.isArray(studentIds))
        throw Error("Invalid campus details.");
      names.add(name.trim().toLowerCase());
      const site={name:name.trim(),address,point:{latitude:point.latitude,longitude:point.longitude},blocks:"",count:0};
      for(const id of studentIds){
        if(typeof id!=="string" || !id.trim() || assignments.has(id)) throw Error("Missing or repeated student ID.");
        assignments.set(id,{site,hours:""});
        if(active.has(id)){site.count++;matched++;}
      }
      return site;
    });
    if(!matched) throw Error("No active students matched this file.");
    return {sites,assignments,unassigned:active.size-matched,inactive:assignments.size-matched};
  }
  function evidence(state,person,api,monday,today) {
    const reads=api.linked(state,person.members[0].g,person.id).filter(r=>day(r.date)<=today);
    const spells=new Map();
    for(const g of state.groups){
      if(g.schoolYearId!==state.activeSchoolYearId) continue;
      for(const e of g.dictationAssessments||[]){
        if(e.studentId!==person.id || e.schoolYearId!==g.schoolYearId || e.assessmentStatus!=="assessed" ||
           !e.assessedCategories?.includes("5 real words") || !e.planId || !e.lessonId) continue;
        const d=day(e.sessionDate||e.date), k=key({...e,groupId:g.id});
        if(!d || d>today || d<= (spells.get(k)||"")) continue;
        const p=g.history?.find(p=>p.id===e.planId);
        if(p && !p.excludedFromLessonSequence && p.status!=="Test" &&
           p.lessons?.some(l=>l.id===e.lessonId&&(!l.individualStudentId||l.individualStudentId===person.id))) spells.set(k,d);
      }
    }
    const read=day(reads.at(-1)?.date)||"", spell=[...spells.values()].sort().at(-1)||"";
    const completions=reads.filter(r=>spells.has(key(r))).map(r=>[day(r.date),spells.get(key(r))].sort()[1]);
    const full=completions.filter(d=>d>=monday).length;
    return {read,spell,full,pairedToday:completions.includes(today),oldest:read<spell?read:spell};
  }
  function plan(state,calendar,api,site,settings,duration,now=new Date()){
    const stamp=clock.format(now), today=stamp.slice(0,10), weekday=new Date(today).getUTCDay();
    const year=state.activeSchoolYearId, event=calendar.district(today,year);
    if(year!=="2026-2027" || today<"2026-08-11" || today>"2027-05-26") return {message:"Outside the supported DISD calendar."};
    if(event || weekday<1 || weekday>4) return {message:event?.label || "Outside Monday–Thursday pull days."};
    const monday=shift(today,1-weekday), blocks=windows(site.blocks,true);
    const rows=[], slots=[];
    for(const person of roster(state,calendar).values()){
      const config=settings.get(person.id);
      if(config?.site!==site) continue;
      const ranges=windows(config.hours), data=evidence(state,person,api,monday,today);
      function unavailable(date){
        return calendar.district(date,year) || date>"2027-05-26" || person.members.some(({g,name})=>{
          const session=state.attendanceSessions?.[g.id]?.[date];
          return g.attendanceDayReasons?.[date]?.reason || session?.status==="no-session" || session?.attendance?.[name]===false;
        });
      }
      function starts(date,from){
        const code="SMTWRFS"[new Date(date).getUTCDay()];
        if(unavailable(date)) return [];
        const result=[];
        for(const w of ranges.filter(w=>w.days.includes(code))){
          for(let t=Math.max(from,w.start); t+duration<=w.end; t++){
            if(!blocks.some(b=>b.days===date&&b.start<t+duration&&b.end>t)) result.push(t);
          }
        }
        return result;
      }
      const row={...data,label:person.label,reason:"",times:[],days:0,goal:2};
      if(ranges.length){
        let openDays=0;
        for(let i=0;i<4;i++) if(starts(shift(monday,i),0).length) openDays++;
        row.goal=Math.min(2,Math.max(data.full,openDays));
      }
      rows.push(row);
      if(data.full>=2) row.reason="Goal met";
      else if(row.goal===0) row.reason="No eligible day this week";
      else if(data.full>=row.goal) row.reason="Limited week · target met";
      else if(data.pairedToday) row.reason="Paired today";
      else if(!ranges.length){
        const minute=minutes(stamp.slice(11,16));
        const blocked=blocks.some(b=>b.days===today && b.start<minute+duration && b.end>minute);
        row.reason=unavailable(today) ? "Unavailable today" : blocked ? "Campus blocked" : "Check availability";
      }
      else {
        row.times=starts(today,minutes(stamp.slice(11,16))+(now.getSeconds()||now.getMilliseconds()?1:0));
        row.days=Number(!!row.times.length);
        for(let i=weekday;i<4;i++) if(starts(shift(today,i-weekday),0).length) row.days++;
        if(!row.times.length) row.reason="No opening today";
      }
    }
    const priority=(a,b)=>a.full-b.full || a.days-b.days || a.oldest.localeCompare(b.oldest) ||
      a.times.at(-1)-b.times.at(-1) || a.label.localeCompare(b.label);
    const remaining=rows.filter(r=>r.times.length);
    while(remaining.length){
      const start=Math.min(...remaining.map(r=>r.times[0]));
      const next=remaining.filter(r=>r.times[0]===start).sort(priority)[0];
      slots.push({start,end:start+duration,row:next});
      remaining.splice(remaining.indexOf(next),1);
      for(const r of [...remaining]){
        r.times=r.times.filter(t=>t>=start+duration);
        if(!r.times.length){r.reason="Conflicting window";remaining.splice(remaining.indexOf(r),1);}
      }
    }
    rows.sort(priority);
    // Never invent a time for a student without an availability window.
    const picks=slots.length ? slots.slice(0,3) :
      rows.filter(r=>r.reason==="Check availability").slice(0,3).map(row=>({row}));
    return {slots,rows,picks,stamp};
  }
  if(typeof module!=="undefined" && module.exports) {
    module.exports={plan,windows,matchCampus,readProfile,shortCampus};
    return;
  }
  const panel=document.getElementById("campusPulls");
  if(!panel) return;
  const sites=[], settings=new Map();
  const byId=id=>document.getElementById(id);
  const campus=byId("pullSite"), output=byId("pullResults"), blocks=byId("pullBlocks");
  const picks=byId("pullPicks"), setup=byId("pullSetup"), dayList=byId("pullDay");
  const selected=()=>sites[Number(campus.value)-1];
  const say=text=>{byId("pullNotice").textContent=text;};
  function add(parent,tag,text){
    const el=document.createElement(tag);
    el.textContent=text;
    parent.append(el);
    return el;
  }
  function available(){
    return typeof appState!=="undefined" && appState && window.TeachTodayAttendanceCalendar &&
      window.TTPlannerEvidence && byId("ttHomeSchoolYear").value===appState.activeSchoolYearId;
  }
  function edit(){
    const list=byId("pullRoster");
    list.replaceChildren();
    if(!setup.open || !available()) return;
    for(const person of roster(appState,window.TeachTodayAttendanceCalendar).values()){
      const config=settings.get(person.id)||{hours:""};
      const row=add(list,"div","");
      const label=person.label+" · "+person.members.map(m=>m.g.name).join(", ");
      add(row,"strong",label);
      const select=add(row,"select","");
      select.setAttribute("aria-label",label+" campus");
      select.add(new Option("Unassigned","0"));
      sites.forEach((site,i)=>select.add(new Option(site.name,String(i+1))));
      select.value=String(sites.indexOf(config.site)+1);
      const input=add(row,"input","");
      input.setAttribute("aria-label",label+" availability");
      input.placeholder="MTWR 09:00-10:00";
      input.value=config.hours;
      input.autocomplete="off";
      input.spellcheck=false;
      select.onchange=input.oninput=()=>{
        config.site=sites[Number(select.value)-1];
        config.hours=input.value;
        settings.set(person.id,config);
        refresh();
      };
    }
  }
  const time=t=>((Math.floor(t/60)+11)%12+1)+":"+String(t%60).padStart(2,"0")+(t<720?" am":" pm");
  function refresh(){
    output.replaceChildren();
    picks.replaceChildren();
    dayList.hidden=true;
    panel.hidden=!available();
    if(panel.hidden) return;
    const campusName=byId("pullCampus");
    campusName.title=selected()?.name||"";
    const short=shortCampus(campusName.title);
    campusName.textContent=sites.filter(s=>shortCampus(s.name)===short).length>1 ? campusName.title : short;
    if(!selected()) return void add(picks,"small",sites.length ? "Choose campus" : "Set up campus pulls");
    try{
      const result=plan(appState,window.TeachTodayAttendanceCalendar,window.TTPlannerEvidence,
        selected(),settings,Number(byId("pullDuration").value));
      if(result.message) return void add(picks,"small",result.message);
      const {slots,rows,stamp}=result;
      dayList.hidden=false;
      if(!result.picks.length) add(picks,"small",rows.length ? "No suggested pulls right now." : "Assign students in Setup.");
      result.picks.forEach(({row,start},i)=>{
        if(i) add(picks,"i","→").setAttribute("aria-hidden","true");
        const item=add(picks,"span","");
        item.title=row.label+" · "+(start==null?"Check availability":time(start));
        add(item,"b",row.label);
        if(start!=null) add(item,"time",time(start));
      });
      if(result.picks.length && !slots.length){
        add(output,"small","Priority only · Check availability before pulling.");
      }
      add(output,"strong",selected().name+" · "+stamp.slice(0,16)+" Central");
      if(!rows.length) add(output,"p","Assign students in Setup.");
      const detail=r=>r.full+"/"+r.goal+" paired lessons · Decoding "+(r.read||"—")+" · Encoding "+(r.spell||"—");
      slots.forEach(({start,end,row},i)=>{
        const line=add(output,"p","");
        add(line,"b",(i?"":"Next · ")+time(start)+" – "+time(end)+" · "+row.label);
        add(line,"small",detail(row)+(row.days<row.goal-row.full?" · Limited days left":""));
      });
      for(const row of rows.filter(r=>r.reason)){
        const line=add(output,"p",row.label+" · "+row.reason);
        add(line,"small",detail(row));
      }
    }catch(e){add(picks,"small",e.message);}
  }
  function choose(){
    blocks.disabled=!selected();
    blocks.value=selected()?.blocks||"";
    refresh();
  }
  campus.onchange=()=>{say("");choose();};
  blocks.oninput=()=>{if(selected())selected().blocks=blocks.value;refresh();};
  byId("pullDuration").onchange=refresh;
  const fileInput=byId("pullProfile"), preview=byId("pullPreview"), apply=byId("pullApply");
  let pending=null;
  function inspect(data){
    if(!available()) throw Error("Open the active year.");
    if(sites.length || settings.size) throw Error("Open a fresh tab to load a profile without replacing your setup.");
    return readProfile(data,appState,window.TeachTodayAttendanceCalendar);
  }
  fileInput.onchange=async()=>{
    const file=fileInput.files[0];
    pending=null;
    apply.hidden=true;
    preview.replaceChildren();
    if(!file) return;
    try{
      if(file.size>1000000) throw Error();
      const data=JSON.parse(await file.text());
      if(file!==fileInput.files[0]) return;
      const profile=inspect(data);
      for(const s of profile.sites) add(preview,"div",s.name+" · "+s.count+" matched · "+s.address);
      add(preview,"div",profile.unassigned+" unassigned · "+profile.inactive+" IDs outside this roster");
      pending=data;
      apply.hidden=false;
    }catch(e){
      preview.textContent=sites.length||settings.size ? "Open a fresh tab to preserve your existing setup." :
        "Check the campus file, active year and student IDs. Nothing applied.";
    }
  };
  apply.onclick=()=>{
    try{
      const profile=inspect(pending);
      for(const site of profile.sites){
        sites.push(site);
        campus.add(new Option(site.name,String(sites.length)));
      }
      for(const [id,config] of profile.assignments) settings.set(id,config);
      pending=null;
      apply.hidden=true;
      fileInput.value="";
      preview.replaceChildren();
      setup.open=false;
      say("Loaded by student ID. Choose a campus or tap Find my campus.");
      edit();
      choose();
    }catch{say("Check your active roster and load the file again in a fresh tab.");}
  };
  byId("pullAdd").onclick=()=>{
    const input=byId("pullName"), name=input.value.trim();
    if(!name || sites.some(s=>s.name.toLowerCase()===name.toLowerCase())) return say("Enter a unique campus name.");
    sites.push({name,blocks:""});
    campus.add(new Option(name,String(sites.length)));
    request++;
    campus.value=String(sites.length);
    input.value="";
    say("");
    edit();
    choose();
  };
  let request=0;
  function locate(mark){
    const site=selected(), token=++request;
    if(!sites.length){setup.open=true;return say("Add or load a campus first.");}
    if(mark&&!site) return say("Select a campus first.");
    if(!mark){campus.value="0";choose();}
    const fail=()=>{if(token===request)say("Location unavailable or uncertain. Choose your campus manually.");};
    if(!navigator.geolocation) return fail();
    say("Checking location once…");
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if(token!==request||!available()) return;
      if(!(coords.accuracy<=100)) return fail();
      if(mark){
        site.point={latitude:coords.latitude,longitude:coords.longitude};
        return say("Marked "+site.name+" for this tab.");
      }
      const match=matchCampus(coords,sites);
      if(!match) return fail();
      campus.value=String(sites.indexOf(match)+1);
      say("Matched "+match.name+". Check before pulling.");
      choose();
    },fail,{timeout:10000,maximumAge:0,enableHighAccuracy:true});
  }
  byId("pullMark").onclick=()=>locate(true);
  byId("pullLocate").onclick=()=>locate(false);
  campus.addEventListener("change",()=>request++);
  setup.ontoggle=edit;
  new MutationObserver(()=>{edit();refresh();}).observe(byId("ttHomeGroups"),{childList:true});
  setInterval(()=>{if(!document.hidden && panel.getClientRects().length)refresh();},30000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
  refresh();
})();
