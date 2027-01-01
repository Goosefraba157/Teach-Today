// Teacher preview only. Never save observations, inferred targets or proposals.
(function(root) {
  "use strict";
  const clean = w => String(w || "").trim().toLowerCase();
  const unique = items => [...new Set(items.filter(Boolean))];
  const key = (g,r) => JSON.stringify([g,r.planId,r.lessonId]);
  function history(state,group,name,index) {
    const id = group.studentIds?.[name];
    if (!id || !group.students.includes(name) || group.schoolYearId !== state.activeSchoolYearId) return null;
    const rows = index.TTPlannerEvidence.linked(state,group,id);
    // Spelling may have been assessed without a reading chart in the same lesson.
    const valid = new Set();
    for (const g of state.groups) {
      if (g.schoolYearId!==group.schoolYearId) continue;
      for(const plan of g.history||[]) {
        if(!plan.id || plan.status==="Test" || plan.excludedFromLessonSequence) continue;
        for(const l of plan.lessons||[]) if(l.id && (!l.individualStudentId || l.individualStudentId===id))
          valid.add(key(g.id,{planId:plan.id,lessonId:l.id}));
      }
    }
    const assessed = new Map();
    for (const g of state.groups) {
      if (g.schoolYearId !== group.schoolYearId) continue;
      for (const d of g.dictationAssessments || []) {
        if (d.studentId !== id || d.schoolYearId !== group.schoolYearId ||
            (d.groupIdAtTime && d.groupIdAtTime !== g.id) || !valid.has(key(g.id,d)) ||
            d.assessmentStatus !== "assessed") continue;
        for (const category of d.assessedCategories || []) {
          const items = d.categories?.[category], misses = d.missesByCategory?.[category];
          if (!Array.isArray(items) || !Array.isArray(misses)) continue;
          assessed.set(key(g.id,d)+category,{category,items:items.map(clean),misses:misses.map(clean),
            date:d.sessionDate || d.date || "",step:d.substep});
        }
      }
    }
    const dict = [...assessed.values()].sort((a,b)=>String(a.date).localeCompare(String(b.date)));
    return {rows,dict};
  }
  // Describe spellings seen in errors. A shared string is a probe, never a diagnosis.
  function features(word) {
    const w = clean(word);
    const onset = w.match(/^(str|scr|spr|spl|shr|thr|[bcfgpt][lr]|s[cklmnptw]|sh|ch|th|wh|ph)/)?.[0];
    const end = w.match(/(tion|tch|dge|ing|ang|ong|ung|[aeiu]nk|ind|ild|old|ost|olt|ed|es|ck|sh|ch|th|st|nd|nt|mp|ft|s)$/)?.[0];
    const vowel = w.match(/ea|ee|ai|oa|oo|ou|ow|ar|or|er|ir|ur|[aeiou]/)?.[0];
    return [onset && onset+"–",end && "–"+end,vowel && "vowel letters "+vowel].filter(Boolean);
  }
  // Compare recorded strings only. A teacher transcription is not a phoneme score.
  function contrast(word,said) {
    if (!/^[a-z]+$/.test(said) || !/^[a-z]+$/.test(word) || word===said) return "";
    if (word.length===said.length+1) {
      if (word.slice(0,-1)===said) return "final letter absent";
      if (word.slice(1)===said) return "initial letter absent";
      if ([...word].some((_,i)=>word.slice(0,i)+word.slice(i+1)===said)) return "internal letter absent";
    }
    const changes=[...word].filter((c,i)=>said[i]!==c);
    if (word.length===said.length && changes.length===1) {
      const at=[...word].findIndex((c,j)=>said[j]!==c);
      if (/[aeiou]/.test(word[at]) && /[aeiou]/.test(said[at])) return "vowel letter changed";
    }
    return "";
  }
  function profile(sessions) {
    const counts = new Map(), responses = new Map(), errors = [], recent = new Set();
    for (const [i,items] of sessions.slice(-8).entries()) {
      for (const {word,miss,said} of items) {
        const difference=miss && said && contrast(word,said);
        if (difference) {
          const pattern=responses.get(difference)||{difference,lessons:new Set(),words:new Set()};
          pattern.lessons.add(i);
          pattern.words.add(word);
          responses.set(difference,pattern);
        }
        if (miss && said===word) continue;
        if (miss) { errors.push({word,said}); recent.add(word); }
        else recent.delete(word);
        for (const label of features(word)) {
          const t = counts.get(label) || {label,n:0,m:0,days:new Set(),words:new Set(),latest:0};
          t.n++;
          if (miss) { t.m++; t.days.add(i); t.words.add(word); t.latest=i; }
          counts.set(label,t);
        }
      }
    }
    const focus = [...counts.values()].filter(t=>t.days.size>=2 && t.words.size>=2 &&
      t.latest>=Math.min(sessions.length,8)-3 && [...t.words].some(w=>recent.has(w)))
      .sort((a,b)=>b.latest-a.latest || b.m/(b.n+2)-a.m/(a.n+2))[0];
    const example = errors.reverse().find(e=>recent.has(e.word) && (!focus || features(e.word).includes(focus.label)));
    const response=[...responses.values()].filter(x=>x.lessons.size>=2 && x.words.size>=2)
      .sort((a,b)=>b.lessons.size-a.lessons.size)[0];
    return {focus,example,response,recent,count:errors.length,total:sessions.slice(-8).flat().length};
  }
  function observations(rows,dict) {
    const reading = rows.filter(r=>r.level!=="N").map(r=>{
      const items=(r.wordRecords||[]).filter(w=>!w.section || w.section===r.chartHalf);
      if (items.length!==15 || items.some(w=>typeof w.correct!=="boolean" || !clean(w.word)) ||
          items.filter(w=>w.correct).length!==r.correct) return [];
      return items.map(w=>({word:clean(w.word),miss:!w.correct,said:clean(w.said)}));
    }).filter(items=>items.length);
    const spelling = dict.filter(d=>d.category==="5 real words" && d.items.length===5 &&
      d.items.every(Boolean) && d.misses.every(w=>d.items.includes(w)))
      .map(d=>d.items.map(word=>({word,miss:d.misses.includes(word)})));
    return {read:profile(reading),spell:profile(spelling)};
  }
  function describe(label,p) {
    const f=p.focus, e=p.example, r=p.response;
    if (!p.total) return label+": baseline needed. Record the first independent attempt.";
    return label+": "+(p.total-p.count)+"/"+p.total+" correct. "+
      (f ? "Probe "+f.label+" ("+f.m+"/"+f.n+" misses across "+f.days.size+" lessons with errors)."
         : "No repeated pattern across distinct words and lessons.")+
      (r ? " Recorded responses: "+r.difference+" across "+r.lessons.size+" lessons. Verify aloud." : "")+
      (e ? " Recheck "+e.word+(e.said && e.said!==e.word ? " (said “"+e.said.slice(0,36)+"”)" : "")+"." : "");
  }
  function plan(state,group,name,base,index,pools={},h=history(state,group,name,index)) {
    if (!h || !base) return null;
    const {targetStep:step=base.step,selection:d}=base;
    const last=h.rows.filter(r=>r.groupId===group.id).at(-1);
    if (!last || last.substep!==base.step || last.date!==base.date || last.correct!==base.score) return null;
    const participation=last.correct===0;
    const ambiguous=h.rows.slice(-3).some(r=>(r.wordRecords||[]).some(w=>w.section===r.chartHalf &&
      w.correct===false && clean(w.said) && clean(w.word)===clean(w.said)));
    const {read,spell}=observations(h.rows.filter(r=>r.correct!==0),h.dict);
    const page=index.readerChartIndex[step][d.type][d.page];
    const check=page[d.half==="top"?"t":"b"];
    if (check?.length!==15) return null;
    const used=new Set(check.map(clean));
    const previous=new Set([...h.dict.flatMap(d=>d.items),...h.rows.flatMap(r=>(r.wordRecords||[])
      .filter(w=>w.section===r.chartHalf).map(w=>clean(w.word)))]);
    const bank=index.teachTodayDictationWordIndex?.substeps?.[step] || {};
    const real=pools.real || bank.r || [], nonsense=pools.nonsense || bank.n || [];
    const target=p=>p.focus?.label || features(p.example?.word)[0];
    const initials=read.response?.difference==="initial letter absent";
    const match=(w,p)=>Boolean(target(p) && features(w).includes(target(p)));
    function take(pool,n,p,independent=false) {
      const score=w=>(match(w,p)?4:0)+(initials && /^s[^aeiou]/.test(w)?3:0) - Math.max(0,w.length-6)*0.3 +(independent ? (previous.has(clean(w))?-8:0) :
        (p.recent.has(clean(w))?8:0));
      const ranked=unique(pool).filter(w=>!used.has(clean(w))).sort((a,b)=>score(b)-score(a));
      // Keep one contrasting item when the bank permits.
      const contrast=ranked.find(w=>!match(w,p));
      const chosen=[];
      for (const word of ranked) {
        if (chosen.length>=n) break;
        if(independent && chosen.some(w=>w.slice(0,3)===word.slice(0,3))) continue;
        chosen.push(word);
      }
      for(const word of ranked) if(chosen.length<n && !chosen.includes(word)) chosen.push(word);
      if (contrast && n>1 && chosen.length===n && chosen.every(w=>match(w,p))) chosen[n-1]=contrast;
      for(const w of chosen) used.add(clean(w));
      return chosen;
    }
    const picks={};
    const other=page[d.half==="top"?"b":"t"] || [];
    const spare=Object.values(index.readerChartIndex[step][d.type]).flatMap(p=>[...p.t||[],...p.b||[]]);
    // Reserve both halves of the planned practice sequence before choosing spelling.
    const candidates=unique(other).filter(w=>!used.has(clean(w)));
    const n=Math.min(6,Math.ceil(candidates.length/2));

    const reviewBanks=pools.reviewBanks || [];
    const reviewSlots=[];
    const eligible=w=>!read.recent.has(clean(w)) && !spell.recent.has(clean(w)) && !used.has(clean(w));
    // Only select inflections from steps that teach them. The first suffix step has no earlier inflected bank.
    const suffix=w=>/[^s]s$/i.test(w) && !/(us|is|ous|ss|as|os)$/i.test(w);
    const inflected=reviewBanks.filter(b=>["1.6","2.1","2.2","2.4","2.5","4.2"].includes(b.step));
    function reserve(banks,predicate){
      for(const b of banks){
        const word=take(b.words.filter(w=>eligible(w)&&predicate(w)),1,spell,true)[0];
        if(word){reviewSlots.push({word,substep:b.step});return;}
      }
    }
    reserve(inflected,suffix);
    if(!reviewSlots.length) reserve(reviewBanks,()=>true);
    reserve(reviewBanks,()=>true);
    const outside=real.filter(w=>eligible(w)&&!candidates.includes(w));
    const need=5-reviewSlots.length;
    const current=take(outside.length>=need?outside:real.filter(eligible),need,spell,true);
    const slots=[...reviewSlots,...current.map(word=>({word,substep:step}))];
    if(slots.length!==5) return null;
    const words=slots.map(s=>s.word);
    picks.section2Current=take(candidates,n,read);
    picks.section2CurrentB2=take(candidates,6,read);
    picks.section7Current=take(real,5,spell);
    // With a small bank, repeat guided examples in spelling after the chart. Never use the independent set.
    for(const w of [...picks.section2Current,...picks.section2CurrentB2]){
      if(picks.section7Current.length>=5) break;
      if(real.includes(w)) picks.section7Current.push(w);
    }
    picks.section7Review=take(pools.reviewSpell||[],5,spell);
    picks.section2Review=take(pools.review||[],6,read);
    picks.section3Current=take(spare,8,read);
    if(!picks.section3Current.length) picks.section3Current=take(real,8,read);
    picks.section3Review=take(pools.review||[],8,read);
    picks.section2ReviewB2=take(pools.review||[],6,read);
    picks.dictationNonsense=take(nonsense,3,spell,true);
    picks.section7Nonsense=take(nonsense,3,spell);
    const targets=pools.targets?.(words);
    const misses=category=>new Set(h.dict.filter(x=>x.category===category).slice(-5).flatMap(x=>x.misses));
    function rank(items,category,n) {
      const missed=misses(category);
      return unique(items).sort((a,b)=>Number(missed.has(clean(b)))-Number(missed.has(clean(a)))).slice(0,n);
    }
    for (const [id,pool,n] of [["section6Vowels",pools.vowels,5],["section6Consonants",pools.consonants,5],
      ["section6Welded",pools.welded,3],["section6Elements",pools.elements,2]]) {
      const priority=id==="section6Elements"?targets?.elements:targets?.sounds;
      const ordered=[...(priority||[]).filter(v=>pool?.includes(v)),...pool||[]];
      picks[id]=rank(ordered,id==="section6Elements"?"5 word elements":"5 sounds",n);
    }
    const phrases=index.dictationPhraseIndex?.[step] || [];
    const hfw=rank([...(pools.hfw||[]),...phrases.map(r=>r.hfw)].filter(w=>!used.has(clean(w))),"HFW from phrase",8);
    picks.section7Hfw=hfw;
    const tokens=s=>clean(s).match(/[a-z]+/g)||[];
    const missedHfw=misses("HFW from phrase");
    const held=new Set([...check,...words].map(clean));
    const score=s=>tokens(s).filter(w=>match(w,spell)||missedHfw.has(w)).length;
    const texts=(pool,n)=>unique(pool).filter(s=>!tokens(s).some(w=>held.has(w)))
      .sort((a,b)=>score(b)-score(a)).slice(0,n);
    picks.dictationPhrases=texts(phrases.flatMap(r=>r.phrases),3);
    picks.dictationSentences=texts(pools.sentences||[],2);
    const reading=index.readerSentenceIndex?.[step]?.[d.type] || {};
    const sentence=Object.keys(reading).filter(k=>pools.pages?.includes(Number(k)))
      .sort((a,b)=>reading[b].s.filter(s=>tokens(s).some(w=>match(w,read))).length-
                   reading[a].s.filter(s=>tokens(s).some(w=>match(w,read))).length);
    const best=sentence.find(k=>reading[k].s.some(s=>tokens(s).some(w=>match(w,read))));
    const chosenPage=best ? Number(best) : d.sentence;
    const example=reading[chosenPage]?.s?.find(s=>tokens(s).some(w=>match(w,read)));
    const show=items=>items.join(", ") || "prior review only";
    const transfer=h.rows.filter(r=>r.level==="N"&&r.substep===step).at(-1);
    const warning=[
      group.substep!==last.substep && "Confirm placement: last chart "+last.substep+", group "+group.substep+".",
      participation && "Check participation before interpreting zero. Start with a familiar item and stop if no independent attempt.",
      ambiguous && "Verify a response that matches the target but was marked incorrect.",
      !candidates.length && "Both halves share the scored words. Use prior review only for building. This chart is a repeat.",
      reviewSlots.length<2 && "Review bank limited. Check independent words.",
      !reviewSlots.some(s=>inflected.some(b=>b.step===s.substep)&&suffix(s.word)) &&
        "No earlier suffix example available. Check an ending in current work.",
      picks.section7Current.length<5 && "Check the short spelling set before teaching."
    ].filter(Boolean).join(" ");
    const recent=h.rows.slice(-3);
    const chartTrend=recent.map(r=>r.substep+" "+r.level+" p."+r.wordlistPage+" "+r.chartHalf+" "+r.correct+"/15").join(" → ");
    const spellTrend=h.dict.filter(r=>r.category==="5 real words"&&r.items.length===5).slice(-3)
      .map(r=>(5-r.misses.length)+"/5").join(" → ");
    const readPages=new Set(h.rows.filter(r=>r.groupId===group.id).map(r=>group.history
      .find(p=>p.id===r.planId)?.lessons?.find(l=>l.id===r.lessonId)?.section9Story?.passageId).filter(Boolean));
    const story=pools.passages?.find(p=>p.substep===step && p.level===(d.type==="B"?"B":"AB") &&
      !readPages.has(p.id));
    const incomplete=Object.entries(picks).some(([id,items])=>!items.length && !id.startsWith("section6"));
    const reason=(warning?warning+" ":"")+(incomplete&&candidates.length?"Some banks are short. Check empty pickers before teaching. ":"")+
      "Last group chart "+last.date.slice(0,10)+" · "+last.correct+"/15. "+"Up to eight linked checks per skill. "+describe("Reading",read)+" "+describe("Spelling",spell);
    const values=[
      "Quick drill • "+(target(read) ? "Contrast "+target(read)+" with a familiar card. Ask for the sound before modeling." : "Sample familiar cards without cues."),
      "Build • "+show(picks.section2Current)+". Change one part at a time. Day 2: "+show(picks.section2CurrentB2)+".",
      "Cards • "+show(picks.section3Current)+". Shuffle and record any self-correction.",
      "Chart • p. "+d.page+" "+d.half+". Avoid previewing the scored half. "+(transfer?"Last nonsense check: "+transfer.correct+"/15.":"No linked nonsense check at this step."),
      "Read • "+(chosenPage?"p. "+chosenPage:"use the selected sentence page")+". "+(example ? "Listen during “"+example+"” " : "")+"Ask for a first read, then reread for phrasing.",
      "Reverse drill • Say the sound first. Have the student write it, then explain the spelling. "+show(picks.section6Vowels)+".",
      "Spell • "+show(picks.section7Current)+". Segment aloud, map sounds to letters, then cover and spell.",
      "Dictate without cues • "+show(words)+". Compare first attempts with guided practice. Record errors before feedback.",
      "Connected text • Use the selected passage. Mark an independent attempt at "+(target(read)||"a practiced word pattern")+" and ask for a retell."
    ];
    if (story) values[8]="Connected text • p. "+story.readerPageStart+" ("+story.title+"). "+
      "No linked use in this group. Ask for a retell and one detail that supports it.";
    values[3]+=" Recent checks: "+chartTrend+".";
    if(spellTrend) values[7]+=" Recent spelling: "+spellTrend+".";
    return {selection:{...d,passage:story?.readerPageStart,sentence:chosenPage,picks,slots},reason,values};
  }
  // A private file adds teacher commentary only to the exact same evidence and selections.
  // Imported data never supplies executable picker values, identities or dates.
  function context(state,group,name,result,index) {
    const h=history(state,group,name,index);
    if(!h) return null;
    return JSON.stringify([group.schoolYearId,group.id,group.studentIds[name],group.substep,result.key,
      h.rows.map(r=>[r.groupId,r.planId,r.lessonId,r.date,r.substep,r.level,r.wordlistPage,r.chartHalf,
        r.correct,r.first,r.notes,(r.wordRecords||[]).map(w=>[w.word,w.section,w.correct,w.said])]),h.dict,
      (group.history||[]).map(p=>[p.id,p.status,p.lessonNumber,p.lessons?.[0]?.individualStudentId])]);
  }
  async function tag(key,selection) {
    const bytes=new TextEncoder().encode(JSON.stringify([key,selection]));
    const hash=await crypto.subtle.digest("SHA-256",bytes);
    return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
  }
  function annotations(text) {
    const data=JSON.parse(text), out=new Map();
    if(data?.format!=="tt-logos-drafts-1" || !Array.isArray(data.lessons) ||
       !data.lessons.length || data.lessons.length>100) throw Error("format");
    for(const item of data.lessons) {
      if(!/^[a-f0-9]{64}$/.test(item?.evidence) || out.has(item.evidence) ||
         typeof item.note!=="string" || !item.note.trim() || item.note.length>2000 ||
         !item.customize || !Array.isArray(item.sections) || item.sections.length!==9) throw Error("format");
      out.set(item.evidence,{note:item.note,selection:JSON.stringify(item.customize)});
    }
    return out;
  }
  const api={history,observations,plan,context,tag,annotations};
  if(typeof module!=="undefined") module.exports=api;
  else root.TTLogos=api;
})(globalThis);
