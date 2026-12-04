// A quiet branch browser and a saved, concept-scoped conversation in the map.
(() => {
 'use strict';
 const root=document.querySelector('[data-investigation]'),map=document.querySelector('[data-mindmap]');if(!root||!map)return;
 const types=new Set(['dream_claim','question','model_idea','association','counter','edge_case','reframing']);
 const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const side=map.querySelector('[data-map-inspector]'),content=side.querySelector('[data-map-inspector-content]');
 let snapshot=null,selected='',verified=true,listStamp='',lastQuery='',threadStamp='',lastTrigger=null,pendingDraft=null;
 let summaryStamp='';
 const drafts=new Map();
 const browser=make('aside',undefined,'map-branch-browser');browser.setAttribute('aria-label','Branches');browser.dataset.branchBrowser='1';
 const heading=make('div',undefined,'map-branch-heading');heading.append(make('h2','Branches'));const count=make('span');count.setAttribute('role','status');heading.append(count);
 const search=make('input',undefined,'form-control');search.type='search';search.placeholder='Find an idea…';search.setAttribute('aria-label','Search branches');
 const list=make('ul',undefined,'map-branch-list');list.dataset.branchList='1';const empty=make('p','Research ideas will appear here.','map-branch-empty');
 browser.append(heading,search,list,empty);map.append(browser);
 const readerBar=make('div',undefined,'map-reader-bar');
 const back=make('button','Branches','btn');back.type='button';back.dataset.branchBack='1';
 const readerNav=make('div',undefined,'map-reader-nav');
 const ideaButton=(text,label,direction)=>{
  const button=make('button',text,'btn map-reader-arrow');button.type='button';button.setAttribute('aria-label',label);button.title=label;button.disabled=true;
  button.addEventListener('click',()=>{
   const target=neighboringIdeas()[direction];
   if(!target)return;
   select(target.dataset.branchId,target,false);
   target.scrollIntoView({block:'nearest'});
  });
  return button;
 };
 const previous=ideaButton('←','Previous idea','previous'),next=ideaButton('→','Next idea','next');
 readerNav.append(back,previous,next);
 const closeButton=side.querySelector('.map-inspector-close');
 readerBar.append(readerNav,closeButton);side.prepend(readerBar);
 const actions=make('div',undefined,'map-concept-actions');actions.setAttribute('role','group');actions.setAttribute('aria-label','Idea actions');
 const expand=make('button','Expand this pathway','btn btn-primary');expand.type='button';expand.dataset.branchExpand='1';expand.title='Generate new ideas under this pathway';expand.disabled=true;expand.hidden=true;
 const branchToggle=side.querySelector('[data-map-toggle-branch]');
 const chat=make('button',undefined,'btn btn-outline-secondary map-concept-chat-toggle');chat.type='button';chat.dataset.conceptChatToggle='1';chat.setAttribute('aria-label','Chat about this concept');chat.setAttribute('aria-expanded','false');chat.setAttribute('aria-controls','map-concept-conversation');
 const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');const path=document.createElementNS(icon.namespaceURI,'path');path.setAttribute('d','M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 2-2ZM7 9h10M7 13h7');icon.append(path);chat.append(icon,'Chat');
 const useSummary=make('label',undefined,'map-use-chat-summary');useSummary.hidden=true;
 const includeSummary=make('input');includeSummary.type='checkbox';includeSummary.dataset.useChatSummary='1';useSummary.append(includeSummary,' Use chat summary');
 actions.append(chat,expand,useSummary,branchToggle);side.insertBefore(actions,content);const problem=side.querySelector('.map-request-error')||make('p','','map-request-error');problem.hidden=true;problem.setAttribute('role','alert');side.insertBefore(problem,content);
 const advanced=make('details',undefined,'map-concept-advanced');advanced.dataset.mapAdvanced='1';advanced.append(make('summary','More options · layers, evidence and priority'));
 for(const child of [...side.children])if(child!==content&&child!==actions&&child!==problem&&child!==readerBar)advanced.append(child);
 side.append(advanced);
 const conversation=make('section',undefined,'map-concept-conversation');conversation.id='map-concept-conversation';conversation.hidden=true;conversation.setAttribute('aria-label','Selected concept conversation');
 conversation.append(make('h4','Talk about this concept'),make('p','Ask for an explanation, challenge an assumption, or explore an implication. AI discussion is not verified evidence.','map-conversation-note'));
 const thread=make('div',undefined,'map-conversation-thread');thread.setAttribute('role','log');thread.setAttribute('aria-live','polite');
 const form=make('form');form.method='post';form.action=root.dataset.entry||location.pathname;form.dataset.researchAction='research_concept_chat';
 for(const [name,value]of Object.entries({action:'research_concept_chat',csrf:root.querySelector('input[name=csrf]')?.value||'',run_id:root.dataset.runId||'',node_id:''})){const input=make('input');input.type='hidden';input.name=name;input.value=value;form.append(input);}
 const label=make('label','Your question');label.htmlFor='map-concept-question';const question=make('textarea',undefined,'form-control');question.id=label.htmlFor;question.name='question';question.rows=3;question.maxLength=2000;question.required=true;question.placeholder='What does this idea mean for the project?';
 const send=make('button','Ask about this concept','btn btn-primary');send.type='submit';send.disabled=true;
 const composer=make('div',undefined,'map-chat-composer');composer.append(send);
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 const mic=make('button',undefined,'btn btn-outline-secondary map-chat-mic');mic.type='button';
 mic.setAttribute('aria-label','Dictate question');mic.setAttribute('aria-pressed','false');mic.title='Dictate question';
 const micIcon=document.createElementNS(icon.namespaceURI,'svg');micIcon.setAttribute('viewBox','0 0 24 24');micIcon.setAttribute('aria-hidden','true');
 const micPath=document.createElementNS(icon.namespaceURI,'path');micPath.setAttribute('d','M12 15a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v7a3 3 0 0 0 3 3Zm7-3a7 7 0 0 1-14 0m7 7v3m-3 0h6');micIcon.append(micPath);mic.append(micIcon);
 mic.hidden=!window.isSecureContext||typeof Recognition!=='function';composer.append(mic);
 const speechStatus=make('p','','map-conversation-note map-dictation-status');speechStatus.setAttribute('role','status');
 const help=make('p','','map-conversation-note');help.setAttribute('role','status');
 form.append(label,question,composer,speechStatus,help);conversation.append(thread,form);side.insertBefore(conversation,advanced);
 let dictation=null;
 const encoder=new TextEncoder();
 function finishDictation(session,message=''){
  if(dictation!==session)return;
  dictation=null;mic.title='Dictate question';mic.setAttribute('aria-pressed','false');
  speechStatus.textContent=message;updateControls();
 }
 function cancelDictation(message=''){
  const session=dictation;
  finishDictation(session,message);
  try{session?.recognition.abort();}catch{/* The browser may already have stopped capturing. */}
 }
 mic.addEventListener('click',()=>{
  if(dictation){
   if(!dictation.stopping){
    const session=dictation;session.stopping=true;speechStatus.textContent='Finishing dictation…';
    try{session.recognition.stop();}catch{finishDictation(session,'Dictation stopped.');}
   }
   return;
  }
  const errors={
   'not-allowed':'Allow microphone access in your browser or type your question.',
   'service-not-allowed':'Browser dictation is unavailable. You can type your question.',
   'audio-capture':'The browser could not find a microphone. You can type your question.',
   'no-speech':'No speech was detected. Try again or type your question.',
  };
  try{
   const recognition=new Recognition();
   const session={recognition,stopping:false,wroteText:false};
   dictation=session;mic.title='Stop dictation';mic.setAttribute('aria-pressed','true');
   speechStatus.textContent='Starting dictation…';updateControls();
   recognition.lang=navigator.language||document.documentElement.lang;
   recognition.continuous=true;
   recognition.onstart=()=>{if(dictation===session&&!session.stopping)speechStatus.textContent='Listening… Click the microphone again to stop.';};
   recognition.onresult=event=>{
    if(dictation!==session)return;
    let text='';
    for(let i=event.resultIndex;i<event.results.length;i++){
     const result=event.results[i];
     if(result.isFinal)text+=' '+result[0].transcript.trim();
    }
    if(!text.trim())return;
    const addition=question.value&&!/\s$/.test(question.value)?' '+text.trim():text.trim();
    const available=Math.max(0,question.maxLength-encoder.encode(question.value).length);
    const {read}=encoder.encodeInto(addition,new Uint8Array(available));
    if(addition.slice(0,read).trim()){
     question.value+=addition.slice(0,read);session.wroteText=true;
     question.dispatchEvent(new Event('input',{bubbles:true}));
    }
    if(read<addition.length)cancelDictation('Question limit reached. Review your draft before sending.');
   };
   recognition.onerror=event=>finishDictation(session,errors[event.error]||'Dictation stopped. Try again or type your question.');
   recognition.onend=()=>finishDictation(session,session.wroteText?'Dictation added to your draft.':session.stopping?'Dictation stopped.':'No speech was detected. Try again or type your question.');
   root.dispatchEvent(new Event('research:dictation-start'));
   recognition.start();
  }catch{finishDictation(dictation,'Browser dictation could not start. You can type your question.');}
 });
 const summary=make('details',undefined,'map-chat-summary');summary.hidden=true;
 summary.append(make('summary','What we learned in chat'));side.insertBefore(summary,conversation);
 const summaryBody=make('div');summary.append(summaryBody);
 function close(){map.dispatchEvent(new Event('research:close-concept'));(lastTrigger?.isConnected?lastTrigger:(list.querySelector(`[data-branch-id="${selected}"]`)||search))?.focus({preventScroll:true});}
 back.addEventListener('click',close);side.querySelector('.map-inspector-close')?.addEventListener('click',()=>list.querySelector(`[data-branch-id="${selected}"]`)?.focus({preventScroll:true}));
 function scrollToLatest(){thread.scrollTop=thread.scrollHeight;}
 function setChatOpen(open){conversation.hidden=!open;chat.setAttribute('aria-expanded',String(open));if(open){renderThread();scrollToLatest();}else cancelDictation();}
 chat.addEventListener('click',()=>{
  setChatOpen(conversation.hidden);
  if(!conversation.hidden)map.dispatchEvent(new CustomEvent('research:reveal-reader',{detail:{target:form,focus:question}}));
 });
 function select(id,trigger,focusTitle=true){
  lastTrigger=trigger;map.dispatchEvent(new CustomEvent('research:inspect-concept',{detail:{nodeId:id}}));const title=content.querySelector('h3');
  if(focusTitle&&title){title.tabIndex=-1;title.focus({preventScroll:true});}
 }
 function neighboringIdeas(){
  const ideas=[...list.querySelectorAll('[data-branch-id]')];
  const index=ideas.findIndex(button=>button.dataset.branchId===selected);
  if(index===-1)return {};
  return {previous:ideas[index-1],next:ideas[index+1]};
 }
 function renderList(){
  if(!snapshot)return;const all=snapshot.nodes.filter(n=>types.has(n.type));const query=search.value.trim().toLocaleLowerCase();
  const suggestions=snapshot.branch_questions||{},outliers=new Set((snapshot.semantic?.outliers||[]).map(String));
  const tags=n=>Object.values(n.classification||{}).flat().join(' ');
  const filtered=all.filter(n=>[n.title,n.content,tags(n),suggestions[n.id]?.text].join(' ').toLocaleLowerCase().includes(query));
  // Old runs may place non-concept records between an idea and its parent.
  const byId=new Map(all.map(n=>[String(n.id),n])),saved=new Map(snapshot.nodes.map(n=>[String(n.id),n])),parents=new Map(),children=new Map();
  for(const n of all){let parent=saved.get(String(n.parent_id));const seen=new Set([String(n.id)]);while(parent&&!seen.has(String(parent.id))&&!byId.has(String(parent.id))){seen.add(String(parent.id));parent=saved.get(String(parent.parent_id));}const id=String(n.id),parentId=parent&&!seen.has(String(parent.id))?String(parent.id):null;parents.set(id,parentId);if(!children.has(parentId))children.set(parentId,[]);children.get(parentId).push(n);}
  const shown=new Set(filtered.map(n=>String(n.id)));if(query)for(const n of filtered){let parent=parents.get(String(n.id));const seen=new Set([String(n.id)]);while(parent&&!seen.has(parent)){seen.add(parent);shown.add(parent);parent=parents.get(parent);}}
  const stamp=JSON.stringify([query,all.map(n=>[n.id,parents.get(String(n.id)),n.title,n.content,n.layer,n.locked_at,tags(n)]),suggestions,[...outliers],snapshot.requests.filter(r=>r.status==='pending').map(r=>r.path_node_id)]);
  if(stamp!==listStamp){
   listStamp=stamp;
   const scroll=query===lastQuery?list.scrollTop:0;
   lastQuery=query;
   const active=document.activeElement,focused=list.contains(active)?active.closest('[data-branch-id]')?.dataset.branchId:null;
   const previousQuestions=new Map([...list.querySelectorAll('[data-branch-questions]')].map(question=>[question.dataset.branchQuestions,question.textContent]));
   list.replaceChildren();
   const graph=window.AIcontrolMap.project(snapshot),families=new Map(graph.nodes.map(n=>[String(n.id),n.knowledge_line_id]));
   const placed=new Set(),matches=new Set(filtered.map(n=>String(n.id)));
   // Depth-first DOM order keeps new descendants beside their parent, not at the end.
   const appendTree=start=>{const stack=[{node:start,container:list,depth:0}];while(stack.length){const {node:n,container,depth}=stack.pop(),id=String(n.id);if(!shown.has(id)||placed.has(id))continue;placed.add(id);
    const row=make('li');row.dataset.branchDepth=String(depth);const button=make('button',undefined,'map-branch-item');button.type='button';button.dataset.branchId=id;button.style.setProperty('--branch-colour',window.AIcontrolMap.familyColour(families.get(id)));
    let title=window.AIcontrolMap.sentence(n.title||n.content).replace(/^(association|counter|reframing|edge case|idea|question|claim)\s*:\s*/i,'')||'Untitled idea';if(title.length>110)title=title.slice(0,107).replace(/\s+\S*$/,'')+'…';button.append(make('strong',title));button.title=n.title;button.setAttribute('aria-label',n.title);
    const working=snapshot.requests.some(r=>r.status==='pending'&&Number(r.path_node_id)===Number(n.id));
    const related=children.get(id)||[],labels=[];
    if(query&&!matches.has(id))labels.push('Parent branch');
    if(working)labels.push('Thinking…');else if(n.locked_at)labels.push('Evidence locked');else if(Number(n.layer)===2)labels.push('Parked');
    if(outliers.has(id))labels.push('Outlier');
    if(related.length)labels.push(`${related.length} child ${related.length===1?'idea':'ideas'}`);
    if(labels.length){
     const status=make('small',labels.join(' · '));
     status.id='map-branch-status-'+id;
     button.setAttribute('aria-describedby',status.id);
     button.append(status);
    }
    button.addEventListener('click',()=>select(id,button));row.append(button);container.append(row);
    const descendants=related.filter(n=>shown.has(String(n.id))&&!placed.has(String(n.id)));if(descendants.length){const nested=make('ul',undefined,'map-branch-children');if(depth>=4)nested.classList.add('map-branch-deep');row.append(nested);for(let i=descendants.length-1;i>=0;i--)stack.push({node:descendants[i],container:nested,depth:depth+1});}
    const suggestion=suggestions[id];
    if(suggestion?.text){
     const question=make('p',suggestion.text,'map-branch-questions');
     question.dataset.branchQuestions=id;
     if(String(suggestion.node_id)!==id&&suggestion.basis)question.title='Based on '+suggestion.basis;
     if(previousQuestions.has(id)&&previousQuestions.get(id)!==suggestion.text)question.classList.add('map-question-updated');
     row.append(question);
    }
   }};
   for(const n of all)if(!shown.has(parents.get(String(n.id))))appendTree(n);
   // Retain orphaned or cyclic legacy records without duplicating any idea.
   for(const n of all)if(!placed.has(String(n.id)))appendTree(n);
   list.scrollTop=scroll;
   if(focused)list.querySelector(`[data-branch-id="${focused}"]`)?.focus({preventScroll:true});
  }
  for(const button of list.querySelectorAll('[data-branch-id]'))button.setAttribute('aria-current',button.dataset.branchId===selected?'true':'false');
  const neighbors=neighboringIdeas();
  previous.disabled=!neighbors.previous;next.disabled=!neighbors.next;
  count.textContent=query?`${filtered.length} of ${all.length}`:`${all.length} ${all.length===1?'idea':'ideas'}`;count.title=query?'Matching ideas; parent branches are shown for context.':'Saved ideas';empty.hidden=filtered.length>0;empty.textContent=query?'No matching branches. Try another word.':'Research ideas will appear here.';
 }
 function chatNotes(){
  return (snapshot?.nodes||[]).filter(n=>{if(n.type!=='learn'||String(n.parent_id)!==selected)return false;try{return JSON.parse(n.data_json).kind==='concept_chat';}catch{return false;}});
 }
 function renderThread(){
  if(!snapshot)return;const notes=chatNotes();
  const scroll=thread.scrollTop,follow=!threadStamp||thread.scrollHeight-thread.clientHeight-scroll<32;
  const stamp=JSON.stringify([selected,notes.map(n=>[n.id,n.status,n.content])]);if(stamp===threadStamp)return;threadStamp=stamp;thread.replaceChildren();
  if(!notes.length)thread.append(make('p','Start a conversation about this idea.'));
  for(const note of notes){const saved=JSON.parse(note.data_json),turn=make('article',undefined,'map-conversation-turn');turn.dataset.chatTurn=String(note.id);turn.tabIndex=-1;turn.append(make('strong','You'),make('p',saved.question),make('strong',note.status==='complete'?'AI response':'AI response · '+note.status));
   const prefix='Question: '+saved.question+'\n\n';turn.append(make('p',note.content.startsWith(prefix)?note.content.slice(prefix.length):(note.content||'Waiting for a response…')));thread.append(turn);
   if(note.status==='complete'&&pendingDraft?.id===selected&&Number(note.id)>pendingDraft.lastTurn&&pendingDraft.text===saved.question){if(question.value.trim()===pendingDraft.text){question.value='';drafts.delete(selected);}pendingDraft=null;}
  }
  if(follow)scrollToLatest();else thread.scrollTop=scroll;
 }
 function renderSummary(){
  const notes=chatNotes(),latest=notes.findLast(note=>note.status==='complete'&&Array.isArray(JSON.parse(note.data_json).summary));
  const data=latest&&JSON.parse(latest.data_json),points=data?.summary||[];
  const stamp=JSON.stringify([selected,latest?.id,points,data?.summary_revision]);
  if(stamp===summaryStamp)return;
  summaryStamp=stamp;summary.hidden=!points.length;useSummary.hidden=!points.length||Number(snapshot?.run.flow_version)<2;
  includeSummary.checked=!!points.length;summaryBody.replaceChildren();
  if(!points.length)return;
  const editor=make('form');editor.method='post';editor.setAttribute('action',form.getAttribute('action'));editor.dataset.researchAction='research_edit_chat_summary';editor.hidden=true;
  for(const [name,value] of Object.entries({action:'research_edit_chat_summary',csrf:form.elements.csrf.value,run_id:snapshot.run.id,node_id:selected,turn_id:latest.id,summary_revision:data.summary_revision??0})){
   const input=make('input');input.type='hidden';input.name=name;input.value=value;editor.append(input);
  }
  const list=make('ul');
  for(const [index,point] of points.entries()){
   const row=make('li',point.text),speaker={user:'You',model:'AI suggestion',researcher:'Your edit'}[point.speaker];
   const source=make('button',speaker+' · View exchange','btn btn-sm');source.type='button';
   source.addEventListener('click',()=>{setChatOpen(true);const turn=thread.querySelector(`[data-chat-turn="${point.turn_id}"]`);turn?.scrollIntoView({block:'nearest'});turn?.focus({preventScroll:true});});
   row.append(source);list.append(row);
   const label=make('label',`Point ${index+1}`),input=make('textarea',undefined,'form-control');input.name='summary_points[]';input.rows=2;input.maxLength=240;input.value=point.text;label.append(input);editor.append(label);
  }
  const edit=make('button','Edit summary','btn btn-sm'),save=make('button','Save summary','btn btn-primary btn-sm');
  edit.type='button';save.type='submit';editor.append(make('p','Clear a point to remove it.','map-conversation-note'),save);
  edit.addEventListener('click',()=>{editor.hidden=!editor.hidden;edit.textContent=editor.hidden?'Edit summary':'Close editor';if(!editor.hidden)editor.querySelector('textarea').focus();});
  summaryBody.append(list,edit,editor);
 }
 function updateControls(){
  if(!snapshot)return;const n=snapshot.nodes.find(n=>String(n.id)===selected),valid=!!n&&types.has(n.type),busy=snapshot.run.busy_since!=null||snapshot.requests.some(r=>r.status==='pending')||root.dataset.requestBusy==='1';
  const capacity=root.dataset.connected!=='0'&&snapshot.budget?.remaining!==0;
  chat.disabled=!valid;form.elements.node_id.value=valid?selected:'';form.elements.run_id.value=snapshot.run.id;
  const phaseBlocked=['pending','running'].includes(snapshot.run.status)&&!['exploring','verification_review'].includes(snapshot.run.phase);
  mic.disabled=!valid;
  send.disabled=!valid||busy||!capacity||!verified||phaseBlocked||!!dictation;
  help.textContent=!valid?'Select a concept first.':!verified?'Reconnect before asking another question.':!capacity?'Check the provider connection and remaining request budget.':busy||phaseBlocked?'Wait for the current research request.':'Uses one model request within the project budget. No web search; no automatic retry.';
 }
 search.addEventListener('input',renderList);question.addEventListener('input',()=>drafts.set(selected,question.value));form.addEventListener('submit',()=>{pendingDraft={id:selected,text:question.value.trim(),lastTurn:Number(chatNotes().at(-1)?.id||0)};scrollToLatest();});
 map.addEventListener('research:concept-selected',event=>{
  const id=String(event.detail.nodeId);
  if(id!==selected){
   cancelDictation();
   if(selected)drafts.set(selected,question.value);
   selected=id;question.value=drafts.get(id)||'';threadStamp='';summary.open=false;
  }
  queueMicrotask(()=>{renderList();renderThread();renderSummary();updateControls();});
 });
 map.addEventListener('research:reader-hidden',()=>cancelDictation());
 root.addEventListener('research:pin-locked',()=>cancelDictation());
 root.addEventListener('research:voice-chat-start',()=>cancelDictation());
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelDictation();});
 window.addEventListener('pagehide',()=>cancelDictation());
 root.addEventListener('research:snapshot',event=>{snapshot=event.detail;verified=true;renderList();renderThread();renderSummary();updateControls();});
 root.addEventListener('research:pathway-expanded',event=>{if(event.detail===selected&&!useSummary.hidden)includeSummary.checked=true;});
 root.addEventListener('research:controls',updateControls);root.addEventListener('research:error',event=>{const message=String(event.detail||'');problem.textContent=message;problem.hidden=!message;if(message)verified=false;updateControls();});root.addEventListener('research:contact',()=>{verified=true;updateControls();});
})();
