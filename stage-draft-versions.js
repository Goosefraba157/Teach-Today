// Private Stage reference copies. No official IDs, sequences, assessment keys or executable markup.
(function(root){
  "use strict";
  const sources=["app","fig","logos"];
  function scope(state,group,id,source){
    if(!group?.id || !id || !sources.includes(source) || !state.activeSchoolYearId ||
      group.schoolYearId!==state.activeSchoolYearId || !state.groups.includes(group) ||
      !group.students.some(n=>group.studentIds?.[n]===id))return null;
    return JSON.stringify([state.activeSchoolYearId,group.id,id,source]);
  }
  function list(state,key){
    if(!key||!Array.isArray(state.stagePlannerVersions))return [];
    return state.stagePlannerVersions.filter(v=>v?.key===key&&typeof v.text==="string"&&typeof v.title==="string");
  }
  function entry(lesson,item,preview){
    const half=Number(lesson.wordlistPageNumber)===item.page?item.half:"bottom";
    const title=[item.number?item.number+"i*":"Draft",lesson.substep,lesson.readerLevel,"p. "+lesson.wordlistPageNumber,half].filter(Boolean).join(" · ");
    const sections=Array.from(preview.querySelectorAll(".planner-preview-paper section"),s=>
      Array.from(s.querySelectorAll("h3,p"),e=>e.textContent.trim()).join("\n"));
    if(!sections.length)throw Error("Incomplete preview");
    const text=[item.draft.scheduledDate,preview.querySelector("header span")?.textContent,
      preview.querySelector("header em")?.textContent,item.reason,...sections,
      ...(item.notes?.length?["Original section notes",...item.notes]:[])].filter(Boolean).join("\n\n");
    return {title,text};
  }
  async function append(state,key,copy,persist){
    if(!key || !copy?.text || !copy.title)throw Error("Missing draft");
    const prior=state.stagePlannerVersions;
    if(prior!==undefined&&!Array.isArray(prior))throw Error("Unknown archive");
    const last=list(state,key).at(-1);
    if(last?.title===copy.title&&last.text===copy.text)return false;
    const safety=typeof document==="undefined"?require("./sync-safety"):root.TeachTodaySyncSafety;
    const draftId=safety.uniqueId("draft");
    const versions=[...(prior||[]),{key,draftId,title:copy.title,text:copy.text,at:new Date().toISOString()}];
    state.stagePlannerVersions=versions;
    try{await persist();}
    catch(error){
      if(state.stagePlannerVersions===versions){
        if(prior===undefined)delete state.stagePlannerVersions;
        else state.stagePlannerVersions=prior;
      }
      throw error;
    }
    return true;
  }
  if(typeof document==="undefined"){module.exports={scope,list,entry,append};return;}
  let queue=Promise.resolve(),backupTimer,visible,drawer,status;
  const enabled=()=>typeof ttStageLocalOnlyMode==="function"&&ttStageLocalOnlyMode();
  const pending=new Map(),errors=new Set();
  function render(){
    if(!visible)return;
    const versions=list(appState,visible);
    status.textContent=errors.has(visible)?"Draft not saved. Check iPad storage.":
      pending.has(visible)?"Saving draft on iPad…":versions.length?"Saved on iPad · Check Drive backup in Records":"";
    drawer.hidden=!versions.length;
    const summary=document.createElement("summary");
    summary.textContent="Saved drafts · "+versions.length+" · View only";
    drawer.replaceChildren(summary);
    for(const [i,row] of versions.entries()){
      const details=document.createElement("details"),label=document.createElement("summary");
      const source={app:"Teach Today",fig:"Mr. Fig",logos:"Logos"}[JSON.parse(visible)[3]];
      label.textContent=source+" v"+(i+1)+" · "+row.title+" · "+new Date(row.at).toLocaleString();
      details.append(label);
      details.ontoggle=()=>{
        if(!details.open||details.children.length>1)return;
        const body=document.createElement("div");
        body.style.whiteSpace="pre-wrap";body.style.overflowWrap="anywhere";
        body.textContent=row.text;
        details.append(body);
      };
      summary.after(details);
    }
  }
  function show(host,group,id,source){
    visible=null;
    if(drawer){drawer.hidden=true;status.textContent="";drawer.replaceChildren();}
    if(!enabled())return;
    visible=scope(appState,group,id,source);
    if(!visible)return;
    if(!drawer){
      status=document.createElement("small");status.setAttribute("role","status");
      drawer=document.createElement("details");drawer.className="src-versions";
      host.append(status,drawer);
    }
    drawer.open=false;
    render();
  }
  function record(group,item,lesson,preview){
    if(!enabled()||!item||!visible)return;
    const state=appState,id=item.studentId,source=item.draft.individualSource;
    const key=scope(state,group,id,source);
    if(!key||key!==visible||lesson.individualStudentId!==id||lesson.groupId!==group.id)return;
    let copy;
    try{copy=entry(lesson,item,preview);}
    catch{errors.add(key);render();return;}
    const last=pending.get(key)||list(state,key).at(-1);
    if(last?.title===copy.title&&last.text===copy.text&&!errors.has(key))return;
    pending.set(key,copy);
    errors.delete(key);
    render();
    queue=queue.then(async()=>{
      if(ttStageStorageUpgradePromise)await ttStageStorageUpgradePromise;
      if(state!==appState||!enabled()||scope(state,group,id,source)!==key)return;
      if(await append(state,key,copy,()=>saveState())){
        // Let a series of picker edits settle before preparing the entire device backup.
        clearTimeout(backupTimer);
        backupTimer=setTimeout(()=>{
          if(state===appState&&enabled())ttQueueStageNativeBackup().catch(()=>{});
        },12000);
      }
      errors.delete(key);
    }).catch(()=>errors.add(key)).finally(()=>{
      if(pending.get(key)===copy)pending.delete(key);
      if(visible===key)render();
    });
  }
  root.TTStageDraftVersions={show,record};
})(globalThis);
