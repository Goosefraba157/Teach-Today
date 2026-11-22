/* Generic curriculum selectors only. No classroom state or assessment writes. */
(function(root) {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const bank = () => root.wilsonHighFrequencyWords || {};
  const steps = () => Object.keys(bank());
  function words(from, through, order = 's') {
    const ids = steps(), a = ids.indexOf(from), b = ids.indexOf(through);
    if (a < 0 || b < a) return [];
    const seen = new Set();
    const result = ids.slice(a,b+1).flatMap(step => bank()[step].map(word => ({word,step})))
      .filter(item => !seen.has(item.word) && seen.add(item.word));
    return order === 'a' ? result.sort((a,b) => a.word.localeCompare(b.word, 'en') || a.step.localeCompare(b.step)) : result;
  }
  function decode(variant) {
    const [from,through,order,view,index,epoch] = String(variant || '').split(':');
    const list = words(from,through,order);
    return {from,through,order,view:['wall','card','cover','intro'].includes(view)?view:'wall',index:Math.max(0,Math.min(list.length-1,Number(index)||0)),epoch:Number(epoch)||0,list};
  }
  function render(variant) {
    const s = decode(variant), item = s.list[s.index];
    if (!item) return '<article class="hfw-practice-sheet"><p>No HFW introduced in this range.</p></article>';
    const label = s.from === s.through ? `Substep ${s.from}` : `${s.from}–${s.through}`;
    const header = `<header class="hfw-practice-heading"><span>HIGH-FREQUENCY WORDS</span><h2>${s.view === 'intro' ? 'Small words. Big reading power.' : label}</h2><p>${s.list.length} words · ${s.order === 'a' ? 'Alphabetical' : 'Substep order'}</p></header>`;
    if (s.view === 'intro') return `<article class="hfw-practice-sheet hfw-intro">${header}<div class="hfw-intro-cards">${s.list.slice(0,3).map((w,i)=>`<div class="hfw-practice-card" style="--hfw-delay:${i*130}ms">${esc(w.word)}</div>`).join('')}</div><p class="hfw-routine">Read → Notice → Spell → Check</p></article>`;
    const entries = s.view === 'wall' ? s.list : [item];
    return `<article class="hfw-practice-sheet ${s.view === 'wall'?'':'hfw-single'}">${header}<div class="hfw-practice-wall">${entries.map(w=>`<div class="hfw-practice-card"><strong>${s.view === 'cover'?'?':esc(w.word)}</strong><small>${esc(w.step)}</small></div>`).join('')}</div><p class="hfw-routine">${s.view==='cover'?'Say it. Spell it. Then check.':s.view==='card'?`${s.index+1} of ${s.list.length} · Read. Notice the spelling.`:'Read → Notice → Spell → Check'}</p></article>`;
  }
  function payload(variant) {
    return {mode:'cards',displayMode:'cards',groupName:'Teach Today',cardDisplay:{kind:'hfw-practice',key:`hfw:${variant}`,variant}};
  }
  // Use measured viewport space so every selected card fits; never silently slice a range.
  function fit(container) {
    container.querySelectorAll('.hfw-practice-sheet').forEach(sheet => {
      const wall=sheet.querySelector('.hfw-practice-wall');
      if (!wall) return;
      const cards=[...wall.children], n=cards.length;
      const stage=!!sheet.closest('.stage-hfw-practice');
      const width=wall.clientWidth;
      if (!width || !n) return;
      const height=stage?Math.max(80,innerHeight-sheet.querySelector('header').offsetHeight-sheet.querySelector('.hfw-routine').offsetHeight-48):Math.min(540,Math.max(260,innerHeight*.52));
      let best={size:0,cols:1,rows:n};
      const longest=Math.max(...cards.map(c=>(c.querySelector('strong')?.textContent||'').length));
      for(let cols=1;cols<=n;cols++) {
        const rows=Math.ceil(n/cols), w=(width-(cols-1)*6)/cols, h=(height-(rows-1)*6)/rows;
        const size=Math.min(n===1?220:82,(w-10)/(longest*.7||1),(h-(h<46?10:26))*.78);
        if(size>best.size)best={size,cols,rows};
      }
      wall.style.gridTemplateColumns=`repeat(${best.cols},minmax(0,1fr))`;
      wall.style.gridTemplateRows=`repeat(${best.rows},minmax(0,1fr))`;
      wall.style.height=`${height}px`;
      wall.style.setProperty('--hfw-font',`${Math.max(1,best.size)}px`);
      wall.classList.toggle('hfw-dense',best.size<18 || (height-(best.rows-1)*6)/best.rows<46);
    });
  }
  function install(hooks) {
    let active=false, opener, epoch=0, localStage=false, swipe=null;
    const dialog=document.createElement('dialog');
    dialog.className='hfw-practice-dialog';dialog.setAttribute('aria-label','High-frequency word practice');
    const options='<option value="">Choose substep…</option>'+steps().map(id=>`<option>${id}</option>`).join('');
    dialog.innerHTML=`<div class="hfw-practice-toolbar"><strong>HFW practice</strong><button type="button" data-action="close" aria-label="Close HFW practice">Close</button></div><div class="hfw-practice-controls"><label>From <select data-field="from">${options}</select></label><label>Through <select data-field="through">${options}</select></label><label>Order <select data-field="order"><option value="s">By substep</option><option value="a">Alphabetical</option></select></label><button type="button" data-action="current">Current substep</button><button type="button" data-action="taught">All introduced</button><button type="button" data-action="book">Book 1 · Steps 1–6</button></div><div class="hfw-practice-controls"><button type="button" data-view="intro">Replay intro</button><button type="button" data-view="wall">All cards</button><button type="button" data-view="card">One card</button><button type="button" data-action="prev" aria-label="Previous HFW">←</button><button type="button" data-action="next" aria-label="Next HFW">→</button><button type="button" data-action="cover">Cover · spell</button><button type="button" data-action="reveal">Reveal · check</button><button type="button" data-action="stage-view">Stage view on this screen</button><button type="button" data-action="project">Show on Student Stage</button></div><p class="hfw-teacher-cue">Read the word. Notice regular and unexpected spellings. Cover, spell, then check. Return to the word in a sentence.</p><div class="hfw-practice-preview"></div><button type="button" class="hfw-stage-exit" data-action="exit-stage-view" hidden>← Practice controls</button>`;
    document.body.append(dialog);
    const field=name=>dialog.querySelector(`[data-field="${name}"]`), preview=dialog.querySelector('.hfw-practice-preview');
    let view='intro',index=0;
    function variant(){return [field('from').value,field('through').value,field('order').value,view,index,epoch].join(':');}
    function update(){
      if(steps().indexOf(field('from').value)>steps().indexOf(field('through').value))field('through').value=field('from').value;
      const list=words(field('from').value,field('through').value,field('order').value);
      index=Math.min(index,Math.max(0,list.length-1));
      preview.innerHTML=render(variant()); fit(preview);
      if (localStage) showSwipeHint();
      if(active)hooks.sync();
    }
    function setStageView(enabled, restoreFocus = true) {
      localStage = enabled;
      swipe = null;
      dialog.classList.toggle('hfw-local-stage', enabled);
      preview.classList.toggle('stage-hfw-practice', enabled);
      const exit = dialog.querySelector('[data-action="exit-stage-view"]');
      exit.hidden = !enabled;
      fit(preview);
      if (enabled) { showSwipeHint(); exit.focus(); }
      else { const routine=preview.querySelector('.hfw-routine'); if(routine?.dataset.original) routine.textContent=routine.dataset.original; if (restoreFocus) dialog.querySelector('[data-action="stage-view"]').focus(); }
    }
    function showSwipeHint() {
      const routine=preview.querySelector('.hfw-routine');
      if (!routine) return;
      if (!routine.dataset.original) routine.dataset.original=routine.textContent;
      const count=words(field('from').value,field('through').value).length;
      routine.textContent = view==='wall'||view==='intro' ? 'Swipe ← to start' : `${index+1} of ${count} · Swipe ← / →`;
    }
    function advance(direction) {
      const count=words(field('from').value,field('through').value).length;
      if (!count) return;
      index = view==='intro'||view==='wall' ? (direction>0?0:count-1) : (index+direction+count)%count;
      view='card';
      update();
    }
    preview.addEventListener('pointerdown',event=>{
      if (!localStage || event.isPrimary===false || (event.pointerType==='mouse' && event.button!==0)) { swipe=null; return; }
      swipe={id:event.pointerId,x:event.clientX,y:event.clientY};
      preview.setPointerCapture?.(event.pointerId);
    });
    preview.addEventListener('pointerup',event=>{
      const start=swipe;swipe=null;
      if (!localStage || !start || start.id!==event.pointerId) return;
      const dx=event.clientX-start.x,dy=event.clientY-start.y;
      if (Math.abs(dx)>=55 && Math.abs(dx)>Math.abs(dy)*1.4) advance(dx<0?1:-1);
    });
    ['pointercancel','lostpointercapture'].forEach(type=>preview.addEventListener(type,()=>{swipe=null;}));
    dialog.addEventListener('keydown',event=>{
      if (!localStage || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key==='ArrowLeft'||event.key==='ArrowRight') { event.preventDefault(); advance(event.key==='ArrowRight'?1:-1); }
    });
    function current(){const step=hooks.substep();return steps().includes(step)?step:'';}
    dialog.addEventListener('change',()=>{index=0;update();});
    dialog.addEventListener('click',event=>{
      const b=event.target.closest('button');if(!b)return;
      if(b.dataset.view){view=b.dataset.view;epoch=(epoch+1)%1000;update();return;}
      const action=b.dataset.action;
      if(action==='stage-view'){setStageView(true);return;}
      if(action==='exit-stage-view'){setStageView(false);return;}
      if(action==='close'){dialog.close();return;}
      if(action==='project'){active=true;hooks.project(payload(variant()));return;}
      if(action==='current'){field('from').value=current();field('through').value=current();index=0;}
      if(action==='taught'){field('from').value='1.3';field('through').value=current();index=0;}
      if(action==='book'){field('from').value='1.3';field('through').value='6.4';index=0;}
      if(['current','taught','book'].includes(action))view='wall';
      if(action==='prev'||action==='next'){advance(action==='next'?1:-1);return;}
      if(action==='cover')view='cover';
      if(action==='reveal')view='card';
      update();
    });
    dialog.addEventListener('cancel',event=>{if(localStage){event.preventDefault();setStageView(false);}});
    dialog.addEventListener('close',()=>{setStageView(false, false);const wasActive=active;active=false;if(wasActive)hooks.sync();opener?.focus();});
    function open(button, project = false) {
      setStageView(false, false);opener=button;field('from').value=current();field('through').value=current();view=project?'wall':'intro';index=0;epoch=(epoch+1)%1000;dialog.showModal();update();
      if(project){active=true;hooks.project(payload(variant()));}
    }
    document.querySelectorAll('[data-hfw-practice]').forEach(button=>button.addEventListener('click',()=>open(button)));
    root.addEventListener('resize',()=>{if(dialog.open)fit(preview);});
    return {open,stagePayload:()=>active?payload(variant()):null};
  }
  root.TeachTodayHfwPractice={words,render,payload,decode,fit,install};
})(typeof window !== 'undefined'?window:globalThis);
