// Offline preflight for a teacher-requested Mr. Fig delivery. No network, roster export or official save.
"use strict";
const fs=require("node:fs"), path=require("node:path"),assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const api=require("../recommended-next"), evidence=require("../planner-evidence"),calendar=require("../attendance-calendar");
const {nextNumber}=require("../planner-sources");
const {PDFDocument,StandardFonts}=require("../vendor/pdf-lib.min.js");
const version=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0,12);
function draftFileName(number,label,step,entry) {
  const safe=label.replace(/[^a-zA-Z '-]/g,"");
  return number+"i-D-"+version(entry)+" - "+safe+" - "+step+" p"+entry.customize.page+".pdf";
}
function short(name){
  const [first,...rest]=name.trim().split(/\s+/);
  return first+(rest.length?" "+rest.at(-1)[0]+".":"");
}
const join=(list,sep=", ")=>(list||[]).join(sep);
function fields(entry,info,label,step,number,date,rev) {
  const d=entry.customize,p=d.picks,lines=x=>join(x,"\n"),real=d.slots.map(x=>x.word);
  const notes=[
    entry.focus,
    "DECODING   /   "+(info.rows.at(-1)?.substep||step)+"     "+info.rows.length+" charted lessons",
    ...info.rows.slice(-5).map(r=>r.date.slice(0,10)+"   "+r.level+" p. "+r.wordlistPage+" "+(r.chartHalf||"")+"    "+r.correct+"/15"),
    info.proof.pattern+"    "+join(info.proof.examples,"    "),
    info.action+"    "+info.estimate,info.counts,info.stats,info.baseline,info.projection,info.pace,
    "Use accuracy and an available N check before moving. Review any exception with the teacher.",
    "Additional building review   "+join(p.section2ReviewB2),"Additional building words   "+join(p.section2CurrentB2),"TEACHING PLAN",...entry.sections.map((s,i)=>(i+1)+". "+s)
  ];
  return {"Student Name/Group":label,DATE:date,"Lesson Number":number+"i",Substep:step,
    "CONCEPTS TO WEAVE":entry.focus.split(". ")[0],"TROUBLE SPOTS":join(info.proof.examples,"  "),
    "1 SQD Vowels":join(p.section6Vowels),"1 SQD CONSONANTS":join(p.section6Consonants),"1 SQD WELDED":join(p.section6Welded),
    "1 SQD ADD TO NOTEBOOK":join(p.section6Elements),"2 REVIEW WORDS":lines(p.section2Review),"CURRENT WORDS 1":lines(p.section2Current),

    "3 SUBSTEPS":step,"3 WC ACTIVITY":join(p.section3Review)+"\n"+join(p.section3Current),
    "3 WC HIGH FREQUENCY WORDS":join(p.section7Hfw),"4 WR Charting Page":String(d.page),
    "4 WR Activity":d.type+" "+d.half+" half. Aim for 12/15 accurate.","5 SR Student Reader Page":String(d.sentence),
    "5 SR Notes":join(p.readerSentences)||entry.sections[4],
    "6 QD VOWELS":join(p.section6Vowels),"6 QD CONSONANTS":join(p.section6Consonants),
    "6 QD WELDED":join(p.section6Welded),"6 QD WORD ELEMENTS":join(p.section6Elements),
    "7 TR Review Words":lines(p.section7Review),"7 TR CURRENT WORDS":lines(p.section7Current),
    "7 TR HIGH FREQUENCY WORDS":join(p.section7Hfw),"7 TR CURRENT CONCEPTS":join(p.section7Nonsense),
    "8 WWD Sounds":lines(p.dictationSounds),"8 WWD Word Elements":lines(p.dictationElements),
    "8 WWD Real Words":lines(real),"8 WWD Nonsense Words":lines(p.dictationNonsense),
    "8 WWD HIGH FREQUENCY WORD PHRASES 1":p.dictationPhrases?.[0],"8 WWD HIGH FREQUENCY WORD PHRASES 2":p.dictationPhrases?.[1],
    "8 WWD HIGH FREQUENCY WORD PHRASES 3":p.dictationPhrases?.[2],"8 WWD SENTENCES":lines(p.dictationSentences),
    "9 CTP Source Student Reader Text":d.passage?"Reader p. "+d.passage:"",
    "9 CTP Follow Up ?":entry.sections[8],"Additional Notes":notes.join("\n")};
}
async function render(template,data,d) {
  const doc=await PDFDocument.load(template), form=doc.getForm(),font=await doc.embedFont(StandardFonts.Helvetica);
  for(const f of form.getFields()){
    if(f instanceof require("../vendor/pdf-lib.min.js").PDFTextField)f.setText("");
    else if(f instanceof require("../vendor/pdf-lib.min.js").PDFCheckBox)f.uncheck();
  }
  for(const [name,value] of Object.entries(data)){
    if(!value)continue;
    const f=form.getTextField(name);
    const text=value.replace(/[ăĕĭŏŭ]/g,v=>"short "+v).replace(/[āēīōū]/g,v=>"long "+v).replaceAll("→","->").replaceAll("–","-").replaceAll("·","-").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\x20-\x7e\n]/g," ");
    if(text.includes("\n"))f.enableMultiline();
    f.setText(text);
    const box=f.acroField.getWidgets()[0].getRectangle();
    let size=name==="Additional Notes"?9:10;
    while(size>6){
      const width=box.width-6;
      const rows=text.split("\n").reduce((n,line)=>n+Math.max(1,Math.ceil(font.widthOfTextAtSize(line,size)/width)),0);
      if(rows*size*1.32<=box.height-3 && (f.isMultiline()||font.widthOfTextAtSize(text,size)<width))break;
      size-=0.5;
    }
    f.setFontSize(size);
  }
  for(const field of ["Accuracy Check","4 WR Student Reader "+(d.type==="A"?"A":"AB")+" Check","5 SR Student Reader AB","4 WR Student Reader "+(d.type==="N"?"Nonsense":"Real"),
    "4 WR Charting Page "+(d.half==="top"?"Top":"Bottom")+" Check","9 CTP Source Student Reader Check"]){
    form.getCheckBox(field).check();
  }
  form.updateFieldAppearances(font);
  const bytes=await doc.save();
  const reread=await PDFDocument.load(bytes);
  assert.equal(reread.getPageCount(),3);
  for(const k of ["8 WWD Real Words","4 WR Charting Page","Lesson Number","Substep"])assert.equal(reread.getForm().getTextField(k).getText(),data[k]);
  return bytes;
}
async function batch(snapshot,inbox,folder,start) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start))throw Error("Use an ISO planning date");
  const root=fs.realpathSync("private-input")+path.sep;
  if(![snapshot,inbox,folder].every(p=>fs.realpathSync(p).startsWith(root)||fs.realpathSync(p)+path.sep===root))throw Error("Keep inputs and output inside private-input");
  global.window={};
  for(const file of ["reader-chart-index","reader-sentence-index","dictation-word-index","enhanced-planning-index","enhanced-planning","wilson-lp-template"])require("../"+file);
  const template=Buffer.from(window.wilsonLessonPlanTemplateBase64,"base64");
  const state=JSON.parse(fs.readFileSync(snapshot)).appState,pack=JSON.parse(fs.readFileSync(inbox));
  assert.equal(pack.format,"tt-fig-inbox-1");
  const matches=await api.matchInbox(state,pack.lessons,window);
  assert.equal(matches.size,pack.lessons.length);
  const plans=[];
  for(const group of state.groups.filter(g=>g.schoolYearId===state.activeSchoolYearId&&g.status==="active")){
    for(const name of group.students){
      const r=api(state,group,name,window);
      if(!r)continue;
      const tag=await api.evidenceTag(state,group,name,r),entry=pack.lessons.find(e=>e.evidence===tag);
      if(!entry)continue;
      const info=evidence.analyze(state,group,group.studentIds[name],r.step,window.readerChartIndex,start,calendar);
      const number=nextNumber(group),rev=version(entry),label=short(name);
      if(!number||!info?.dates?.next)throw Error("Check dates and numbering");
      const target=entry.customize.substep || r.step;
      assert(target===r.step || target===r.targetStep,"Recheck the draft placement");
      const data=fields(entry,info,label,target,number,info.dates.next,rev);
      plans.push({data,d:entry.customize,file:draftFileName(number,label,target,entry)});
    }
  }
  assert.equal(plans.length,pack.lessons.length);
  assert.equal(new Set(plans.map(p=>p.file)).size,plans.length,"Draft identity collision. Check the source files.");
  const stamp=new Date().toISOString().replace(/[:.]/g,"-");
  const dir=path.join(folder,"Mr Fig "+stamp+" "+version(pack));
  fs.mkdirSync(dir,{mode:0o700});
  const write=(name,bytes)=>fs.writeFileSync(path.join(dir,name),bytes,{flag:"wx",mode:0o600});
  write("Drafts "+stamp+" "+version(pack)+".json",JSON.stringify(pack));
  for(const plan of plans)write(plan.file,await render(template,plan.data,plan.d));
  console.log(JSON.stringify({dir,count:plans.length}));
}
module.exports={fields,version,render,draftFileName};
if(require.main===module)batch(...process.argv.slice(2)).catch(error=>{console.error(error.message.slice(0,90));process.exitCode=1;});
