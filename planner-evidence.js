// Teacher-only. Compute on demand without writing lesson, attendance or assessment data.
(function(root) {
  "use strict";
  const unique = a => [...new Set(a)];
  const mean = a => a.length ? a.reduce((x,y)=>x+y,0)/a.length : null;
  const fmt = n => n == null ? "—" : String(+n.toFixed(1));
  const day = d => d.toISOString().slice(0,10);
  const date = key => new Date(key+"T12:00:00Z");
  const plus = (key,n) => day(new Date(+date(key)+n*86400000));
  const week = d => plus(d,1-date(d).getUTCDay());
  const order = s => {const [b,p]=s.split("."); return Number(b)*100+Number(p);};
  function calendar(state,group,start,calendar) {
    if(group.schoolYearId!=="2026-2027" || !calendar || !Number.isFinite(+date(start))) return null;
    const weeks = new Map(), dates=[];
    let blocked=0;
    // V1 pullout schedule is Monday through Thursday. Reserve weather dates unless confirmed.
    for(let d=start<"2026-08-11"?"2026-08-11":start;d<="2027-05-26";d=plus(d,1)){
      const dow=date(d).getUTCDay();
      if(dow<1 || dow>4) continue;
      const status=state.attendanceSessions?.[group.id]?.[d]?.status;
      if(calendar.district(d,group.schoolYearId)?.blackout || group.attendanceDayReasons?.[d]?.reason ||
          status==="no-session" || (["2027-03-29","2027-04-19"].includes(d)&&status!=="confirmed")){blocked++;continue;}
      dates.push(d);
      weeks.set(week(d),(weeks.get(week(d))||0)+1);
    }
    return {next:dates[0],weeks:weeks.size,capacity:[...weeks.values()].reduce((n,x)=>n+Math.min(x,2),0),blocked};
  }
  function linked(state,group,id) {
    const valid=new Map();
    const dictation=new Set();
    for(const g of state.groups||[]){
      if(g.schoolYearId!==group.schoolYearId)continue;
      for(const plan of g.history||[]){
        if(!plan.id||plan.excludedFromLessonSequence||plan.status==="Test")continue;
        for(const l of plan.lessons||[]) if(l.id&&(!l.individualStudentId||l.individualStudentId===id))
          valid.set(JSON.stringify([g.id,plan.id,l.id]),true);
      }
      for(const e of g.dictationAssessments||[]) if(e.studentId===id&&e.assessmentStatus==="assessed"&&
        e.assessedCategories?.includes("5 real words")) dictation.add(JSON.stringify([g.id,e.planId,e.lessonId]));
    }
    const rows=(state.masterRecords||[]).filter(r=>r.studentId===id&&r.schoolYearId===group.schoolYearId&&
      !r.historicalBaseline&&r.total===15&&Number.isInteger(r.correct)&&r.correct>=0&&r.correct<=15&&
      ["AB","A","N"].includes(r.level)&&Number.isFinite(Date.parse(r.date))&&
      valid.has(JSON.stringify([r.groupId,r.planId,r.lessonId]))).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
    const latest=new Map();
    for(const r of rows) {
      const key=JSON.stringify([r.groupId,r.planId,r.lessonId]);
      latest.set(key,{...r,full:dictation.has(key),first:latest.get(key)?.first??r.correct});
    }
    return [...latest.values()].sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
  }
  // A group plan alone cannot establish that this student participated.
  function progress(state,group,id,step,records=linked(state,group,id)) {
    const rows=records.filter(r=>r.substep===step);
    const key=(g,p,l)=>JSON.stringify([g,p,l]);
    const charted=new Set(rows.map(r=>key(r.groupId,r.planId,r.lessonId)));
    const taught=new Set();
    for(const g of state.groups||[]){
      if(g.schoolYearId!==group.schoolYearId)continue;
      const spelling=new Set((g.dictationAssessments||[]).filter(d=>
        d.studentId===id && d.schoolYearId===group.schoolYearId &&
        (!d.groupIdAtTime||d.groupIdAtTime===g.id) && d.assessmentStatus==="assessed" &&
        d.assessedCategories?.length && (!d.substep||d.substep===step)
      ).map(d=>key(g.id,d.planId,d.lessonId)));
      for(const plan of g.history||[]){
        if(!plan.id||plan.excludedFromLessonSequence||!["Taught","Complete"].includes(plan.status))continue;
        for(const l of plan.lessons||[]){
          if(!l.id||(l.individualStudentId&&l.individualStudentId!==id))continue;
          const k=key(g.id,plan.id,l.id);
          if(charted.has(k)||(l.substep===step&&(spelling.has(k)||l.individualStudentId===id)))taught.add(k);
        }
      }
    }
    const pages=rows.map(r=>{
      const half=["top","bottom"].includes(r.chartHalf)?" "+r.chartHalf:"";
      return r.level+" "+(Number(r.wordlistPage)>0?"p. "+r.wordlistPage:"page unknown")+half;
    });
    return {lessons:taught.size,charts:rows.length,pages};
  }
  function proof(rows) {
    const buckets=new Map(),misses=[];
    for(const r of rows){
      const records=(r.wordRecords||[]).filter(w=>w.word&&(!w.section||w.section===r.chartHalf));
      const words=records.length?records:(r.wrongWords||[]).map(word=>({word,correct:false}));
      for(const w of words){
        if(typeof w.word!=="string")continue;
        const word=w.word.toLowerCase(),said=typeof w.said==="string"?w.said.trim().slice(0,36):"";
        const start=word.match(/^(str|spr|scr|spl|thr|shr|[bcdfgkpst][rl]|s[ktp])/);
        const end=word.match(/(ive|ing|ank|ink|unk|ang|ong|ung|ind|ild|old|ost|olt|tch|ed|es|s)$/);
        const tags=[start&&start[0]+"–",end&&"–"+end[0],/^(th|sh|ch|ph)/.test(word)&&word.slice(0,2)+"–"];
        if(r.substep==="1.6"&&/s$/.test(word))tags.push("–s / –es");
        const example={word,said:said&&said.toLowerCase()!==word?said:"",r};
        if(w.correct===false)misses.push(example);
        for(const label of tags.filter(Boolean)){
          const b=buckets.get(label)||{label,errors:[],n:0,complete:true};
          b.complete &&= records.length===15 && records.every(v=>typeof v.correct==="boolean");
          b.n++;
          if(w.correct===false)b.errors.push(example);
          buckets.set(label,b);
        }
      }
    }
    const top=[...buckets.values()].filter(x=>x.errors.length>=2).sort((a,b)=>b.errors.length-a.errors.length)[0];
    const examples=(top?.errors||misses).slice().reverse().sort((a,b)=>Number(Boolean(b.said))-Number(Boolean(a.said)));
    const labels=new Map();
    for(const x of examples){
      const label=x.word+(x.said?" → "+x.said:"")+" (p. "+x.r.wordlistPage+")";
      labels.set(label,(labels.get(label)||0)+1);
    }
    return {pattern:top?top.label+" · "+top.errors.length+(top.complete?" of "+top.n:"")+" missed":misses.length?"Recorded misses":"No misses recorded",
      examples:[...labels].slice(0,3).map(([label,n])=>label+(n>1?" ×"+n:""))};
  }
  function pageLoad(bank,s) {
    const pages=k=>Object.keys(bank[s]?.[k]||{}).filter(p=>{
      const v=bank[s][k][p];return v.t?.length===15||v.b?.length===15;
    }).sort((a,b)=>a-b);
    const ab=pages("AB"),n=pages("N"),level=ab.length?"AB":"A";
    const real=ab.length?ab:pages("A");
    return {level,real,n,min:Math.max(3,real.length+Number(n.length>0)),max:Math.max(3,real.length+n.length)};
  }
  // Teach Today pacing. Other planners can display the evidence without adopting this choice.
  function planChart(all,step,bank) {
    const rows=all.filter(r=>r.substep===step);
    if(!rows.length||!bank?.[step])return null;
    const {level,real,n,min,max}=pageLoad(bank,step);
    const ab=rows.filter(r=>r.level!=="N"),ns=rows.filter(r=>r.level==="N"),last=rows.at(-1);
    const done=real.filter(p=>ab.some(r=>r.level===level&&String(r.wordlistPage)===p));
    const nDone=n.filter(p=>ns.some(r=>String(r.wordlistPage)===p));
    const average=mean(ab.map(r=>r.correct)),pass=average>=12;
    const covered=real.length>0&&done.length===real.length;
    const transfer=n.length===0 || (last.level==="N"&&nDone.includes(String(last.wordlistPage))&&last.correct>=12);
    const canMove=covered&&pass&&transfer&&rows.length>=3&&last.correct>0;
    const needsReview=!canMove&&rows.length>=min&&(!pass||last.correct<12);
    const need=real.length-done.length+Number(n.length>0&&(!transfer||!covered||!pass));
    const remaining=canMove?0:Math.max(1,3-rows.length,need,Number(!pass)+Number(!transfer));
    const extra=canMove?0:Math.max(remaining+(pass&&last.correct>=12?0:1),need+Math.max(0,n.length-nDone.length-1));
    const next=Object.keys(bank).sort((a,b)=>order(a)-order(b)).find(s=>order(s)>order(step));
    let target=step,type=level,pages=real,why="Recheck accuracy";
    if(canMove){
      if(!next||!pageLoad(bank,next).real.length) return {rows,level,real,n,min,max,done,nDone,average,remaining,extra,canMove,
        action:"Review for advancement · no next chart available",choice:null};
      target=next;
      ({level:type,real:pages}=pageLoad(bank,next));
      why="Advance to "+next;
    }else if(covered&&pass&&n.length&&rows.length>=2&&last.correct>0){
      type="N";pages=n;
      why=last.level==="N"?"Recheck transfer":"Check transfer";
    }else if(!covered&&(pass||last.correct>=12)&&last.correct>0){
      pages=real.filter(p=>!done.includes(p));
      why="Next page";
    }else if(covered&&pass&&last.correct>0){
      why="Confirm accuracy";
    }else if(last.level===level&&real.includes(String(last.wordlistPage))){
      pages=[String(last.wordlistPage)];
    }
    const seen=all.filter(r=>r.substep===target&&r.level===type);
    const choices=pages.flatMap(p=>["bottom","top"].filter(h=>bank[target][type][p][h[0]]?.length===15)
      .map(half=>({step:target,type,page:Number(p),half})));
    const same=(r,c)=>Number(r.wordlistPage)===c.page;
    const choice=choices.find(c=>!seen.some(r=>same(r,c))) ||
      choices.find(c=>!seen.some(r=>same(r,c)&&r.chartHalf===c.half)) ||
      choices.find(c=>!same(last,c)||last.chartHalf!==c.half) || choices[0] || null;
    const action=choice?(needsReview?"Teacher review · ":"")+why+" · "+type+" p. "+choice.page+" "+choice.half:"Check chart availability";
    return {rows,level,real,n,min,max,done,nDone,average,remaining,extra,canMove,action,choice};
  }
  function analyze(state,group,id,step,bank,start,cal) {
    const all=linked(state,group,id),decision=planChart(all,step,bank);
    if(!decision)return null;
    const {rows,level,real,n,min,max,done,nDone,average,remaining,extra,canMove,action,choice}=decision;
    const load=s=>pageLoad(bank,s);
    const range=(lo,hi)=>lo===hi?String(lo):lo+"–"+hi;
    const estimate=canMove?"":("About "+range(remaining,extra)+" more lesson"+(extra===1?"":"s"));
    const earlier=unique(all.map(r=>r.substep)).filter(s=>bank[s]&&order(s)<order(step));
    const actual=mean(earlier.map(s=>all.filter(r=>r.substep===s).length));
    const expected=mean(earlier.map(s=>load(s).min));
    const counts=real.length+" "+level+" + "+n.length+" N available · "+range(min,max)+" planned";
    const stats=earlier.length?fmt(actual)+" lessons/substep vs "+fmt(expected)+" page-based baseline across "+earlier.length+" earlier substeps":"No earlier substep average yet";
    const dates=calendar(state,group,start,cal);
    const origin=all[0].substep,[book,part]=origin.split(".").map(Number);
    const keys=Object.keys(bank).sort((a,b)=>order(a)-order(b));
    const goal=keys.find(s=>order(s)===(book+2)*100+part) || keys.filter(s=>Math.floor(order(s)/100)===book+2).at(-1);
    const future=keys.filter(s=>goal&&order(s)>order(step)&&order(s)<order(goal));
    const reached=goal&&order(step)>=order(goal);
    const target=reached?0:remaining+future.reduce((x,s)=>x+load(s).min,0);
    const full=all.filter(r=>r.full).length;
    const span=calendar(state,group,all[0].date.slice(0,10),cal);
    const weeks=span&&dates?span.weeks-dates.weeks:0;
    const rate=weeks>0?full/weeks:null;
    const chartRate=weeks>0?all.length/weeks:null;
    const horizon=chartRate&&dates?Math.ceil(remaining/chartRate):null;
    const timing=remaining&&horizon&&all.length>=3?"~"+horizon+" week"+(horizon===1?"":"s")+" at "+fmt(chartRate)+" charted/week":"";
    const previousEstimate=actual&&future.length&&goal&&!reached?Math.ceil(remaining+future.length*actual):null;
    const projection=goal&&dates&&real.length&&future.every(s=>load(s).real.length)?
      reached?"Two-book goal reached":goal+" goal · ~"+target+" lessons needed · "+(target>dates.capacity?(target-dates.capacity)+" short at goal pace":target>dates.weeks?"aim for two per week":"one per week may fit"):"Year estimate unavailable";
    const pace=dates?dates.weeks+" weeks · "+range(dates.weeks,dates.capacity)+" lessons at 1–2/week":"Calendar unavailable";
    return {rows,level,min,choice,average,action,estimate,timing,previousEstimate,counts,stats,dates,projection,pace,remaining,extra,canMove,done:done.length,total:real.length,
      nDone:nDone.length,n:n.length,proof:proof(rows),origin,goal,full,rate,history:all.length,
      baseline:origin+" → "+(goal||"end of indexed books")+" · "+full+" full lessons / "+all.length+" charted"+
        (rate==null?"":" · ~"+fmt(rate)+" full/week at recorded pace (~"+Math.round(rate*dates.weeks)+" more)")};
  }
  const api={analyze,calendar,proof,linked,progress,planChart,pageLoad};
  if(typeof module!=="undefined")module.exports=api;
  else root.TTPlannerEvidence=api;
})(globalThis);
