// Spatial view of the same persisted nodes. No provider or database operations live here.
(() => {
  'use strict';
  const root = document.querySelector('[data-investigation]');
  if (!root) return;
  const Engine=window.AIcontrolMap;if(!Engine)return;
  const map = root.querySelector('[data-mindmap]'), world = map.querySelector('[data-map-world]');
  const viewport = map.querySelector('[data-map-viewport]'), space = map.querySelector('[data-map-space]');
  const inspector = map.querySelector('[data-map-inspector-content]');
  const mobileTitleWidth=192;
  world.style.setProperty('--map-mobile-title-width',mobileTitleWidth+'px');
  const originLabel=value=>({model_latent:'Model idea',web_evidence:'Web evidence',user:'Your idea',synthesis:'Model assessment'}[value]||'Historical record');
  const provenanceLabel=value=>({provisional_model:'Provisional / unchecked',locked:'Locked for Evidence',grounded:'Grounded within source scope'}[value]||'Unchecked');
  const conceptTypes=['dream_claim','question','model_idea','association','counter','edge_case','reframing'];
  const dimLayers=new Set(),recededBranches=new Set(),receded=new Set(),handoffReceded=new Set();
  const collapsed = new Set(), selectedSources = new Set();
  let lastCameraPaint=0,framePressure=0,activityVerified=true,relations=[],overviewGraph={nodes:[],edges:[]};
  let showRelated=true,pendingKeyboardFocus=null;
  const flightKeys=new Set(),flightPressed=new Set();
  let sceneCards=new Map(),presentation=new Map(),growthTimer=null,skipClick=false;
  let sceneTargets=new Map(),paintedPositions=new Map(),sceneFrame=null;
  const sceneMotion=new Map(),edges=new Map();
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('width','1');svg.setAttribute('height','1');svg.setAttribute('aria-hidden','true');
  const defs=document.createElementNS(svg.namespaceURI,'defs');
  svg.append(defs);world.prepend(svg);
  let nextGradient=0;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const camera=new window.AIcontrolCamera.CameraController({reducedMotion:()=>motion.matches,onChange:(state,extra)=>renderCamera(state,extra)});
  map.camera=camera;
  const branchPositions=new Map(),sizes=new Map(),reading=new Engine.ReadingQueue();
  let positions=branchPositions,layoutSignature='',semanticSignature='',semanticPositions=null,semanticPreference=true,initialCamera=true;
  const byMeaning=()=>semanticPreference&&!!snapshot?.semantic?.enabled&&
    !!(snapshot.semantic.edges?.length||snapshot.semantic.outliers?.length);
  const debug=new URLSearchParams(location.search).get('map_debug')==='1';
  let snapshot, nodes = [], visible = [], selected = 'root', filter = 'all', scale = 1, width = 600, height = 400, count = -1;
  const mapOption=new URLSearchParams(location.search).get('map');
  let view = ['1','stable'].includes(mapOption) || (mapOption!=='0' && matchMedia('(min-width: 900px)').matches) ? 'map' : 'list';
  const el = (tag, text, className) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (className) node.className = className; return node; };
  const data = node => { try { return JSON.parse(node?.data_json || '{}') || {}; } catch (_) { return {}; } };
  const safe = value => { try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password; } catch (_) { return false; } };
  const claimInputs = () => [...root.querySelectorAll('[data-dream-cards] input')];
  const reviewing = () => snapshot?.run.status === 'running' && snapshot.run.phase === 'dream_review';
  const home = document.createComment('Map location'); map.before(home);
  const header=el('header',undefined,'map-screen-header');
  const projectTitle=document.querySelector('#research-project-title');
  const projectMapButton=document.querySelector('[data-research-open-map]');
  const projectName=projectTitle?.textContent||'Research map';
  const brand=el('div',undefined,'map-project-heading');
  const overview=el('button',undefined,'btn map-overview-button');overview.type='button';overview.dataset.mapScreenAction='overview';overview.title='Project overview';overview.setAttribute('aria-label','Project overview');
  const backArrow=el('span','‹');backArrow.setAttribute('aria-hidden','true');overview.append(backArrow);
  const mapTitle=el('h2',projectName);mapTitle.title=projectName;brand.append(overview,mapTitle);
  const heading=el('div',undefined,'map-project-label');heading.append(el('strong','Map controls'),el('span','','map-screen-status'));
  heading.querySelector('span').setAttribute('role','status');
  const ticker=el('button',undefined,'map-idea-sentence');ticker.type='button';ticker.dataset.ideaSentence='1';ticker.setAttribute('aria-label','Pause idea rotation');ticker.setAttribute('aria-pressed','false');
  const currentIdea=document.querySelector('[data-research-now] [data-idea-sentence] span');
  ticker.append(el('span',currentIdea?.textContent||'Research ideas will appear here as the map develops.'));ticker.querySelector('span').setAttribute('role','status');ticker.querySelector('span').setAttribute('aria-live','polite');
  const handle=el('button',undefined,'map-controls-handle btn');handle.type='button';handle.dataset.mapControls='1';handle.setAttribute('aria-label','Map controls');handle.setAttribute('aria-expanded','false');handle.setAttribute('aria-controls','map-controls-tray');
  handle.append(el('span','Map controls','map-control-label'));
  const tray=el('div',undefined,'map-controls-tray');tray.id='map-controls-tray';tray.hidden=true;tray.setAttribute('role','group');tray.setAttribute('aria-label','Map controls and usage');
  const actions=el('div',undefined,'map-screen-actions');
  const screenButton=(label,action,style='btn-outline-secondary')=>{const button=el('button',label,'btn '+style);button.type='button';button.dataset.mapScreenAction=action;return button;};
  actions.append(screenButton('Continue planned search','step'),screenButton('Finish and freeze','finish','btn-primary'),screenButton('Review gaps once','repair'),screenButton('Project menu','menu'),screenButton('Details','details'),screenButton('Export for chatbot review','handover'),screenButton('List','list'));
  actions.querySelector('[data-map-screen-action=handover]').hidden=!document.querySelector('[data-research-handover]');
  const quickControls=el('div',undefined,'map-quick-controls');quickControls.setAttribute('role','group');quickControls.setAttribute('aria-label','Research and automatic growth');
  const runToggle=screenButton('','resume','map-compact-button');runToggle.dataset.mapRunToggle='1';runToggle.setAttribute('aria-label','Resume research');runToggle.title='Resume research';runToggle.disabled=true;
  const runLabel=el('span','Resume','map-control-label');runToggle.append(runLabel);
  const stopButton=screenButton('','stop','map-compact-button');stopButton.append(el('span','Stop','map-control-label'));
  stopButton.hidden=true;stopButton.dataset.stopping='true';stopButton.setAttribute('aria-label','Stop research');stopButton.title='Stop research (Alt+S)';stopButton.setAttribute('aria-keyshortcuts','Alt+S');
  const autoGrow=el('button',undefined,'btn map-compact-button');autoGrow.type='button';autoGrow.dataset.mapAutoGrow='1';autoGrow.setAttribute('aria-label','Start automatic growth');autoGrow.setAttribute('aria-pressed','false');autoGrow.disabled=true;
  const autoLabel=el('span','Auto-grow','map-control-label');autoGrow.append(autoLabel);
  const growRounds=el('input',undefined,'map-grow-rounds');growRounds.type='number';growRounds.min='1';growRounds.max='20';growRounds.step='1';growRounds.required=true;growRounds.value='5';growRounds.inputMode='numeric';growRounds.dataset.mapGrowRounds='1';growRounds.setAttribute('aria-label','Automatic growth rounds');growRounds.title='Model-only growth rounds (1–20)';
  const growProgress=el('span','','map-grow-progress');growProgress.dataset.mapGrowProgress='1';growProgress.setAttribute('role','status');growProgress.setAttribute('aria-live','polite');growProgress.hidden=true;
  let growthState={active:false,completed:0,total:0,busy:false};
  autoGrow.addEventListener('click',()=>{if(growthState.active){root.dispatchEvent(new Event('research:auto-grow-cancel'));return;}if(!growRounds.reportValidity())return;root.dispatchEvent(new CustomEvent('research:auto-grow',{detail:{rounds:Number(growRounds.value),focusNodeId:selected}}));});
  growRounds.addEventListener('input',()=>screenControls());
  root.addEventListener('research:auto-grow-state',event=>{growthState=event.detail;growProgress.hidden=!growthState.total;growProgress.textContent=growthState.total?`${growthState.completed}/${growthState.total}`:'';growProgress.setAttribute('aria-label',growthState.message||'');growProgress.title=growthState.message||'';screenControls();updateWorkingBanner();});
  quickControls.append(runToggle,stopButton,autoGrow,growRounds,growProgress);
  tray.append(heading,actions,map.querySelector('.mindmap-toolbar'),map.querySelector('[data-map-outcomes]'));
  const layerControls=el('div',undefined,'map-layer-controls');layerControls.setAttribute('role','group');layerControls.setAttribute('aria-label','Map layers');
  for(const [layer,label] of [[1,'Dim Secondary'],[2,'Dim Tertiary']]){const button=el('button',label,'btn btn-outline-secondary');button.type='button';button.setAttribute('aria-pressed','false');button.addEventListener('click',()=>{dimLayers.has(layer)?dimLayers.delete(layer):dimLayers.add(layer);button.setAttribute('aria-pressed',String(dimLayers.has(layer)));renderCamera(camera.getState());});layerControls.append(button);}
  const activeFocus=el('button','Focus Active','btn btn-outline-secondary');activeFocus.type='button';activeFocus.addEventListener('click',()=>{const node=visible.find(n=>n.type!=='root'&&Number(n.layer||0)===0)||visible[0];if(node){inspect(node.id);world.querySelector(`[data-map-node="${node.id}"] button`)?.focus({preventScroll:true});}});layerControls.append(activeFocus);tray.append(layerControls);
  const starNavigator=el('div',undefined,'map-star-navigator'),findLabel=el('label','Find an idea or evidence card');findLabel.htmlFor='map-star-target';const targetPicker=el('select',undefined,'form-select');targetPicker.id='map-star-target';const focusButton=el('button','Focus selected star','btn btn-outline-secondary');focusButton.type='button';focusButton.addEventListener('click',()=>inspect(targetPicker.value));starNavigator.append(findLabel,targetPicker,focusButton);tray.append(starNavigator);
  const rotationControls=el('div',undefined,'map-rotation-controls');rotationControls.setAttribute('role','group');rotationControls.setAttribute('aria-label','3D navigation');
  const orbitMode=el('button','Orbit focused idea','btn btn-outline-secondary'),flyMode=el('button','Fly freely','btn btn-outline-secondary');for(const [button,mode]of[[orbitMode,'orbit'],[flyMode,'fly']]){button.type='button';button.setAttribute('aria-pressed',String(mode==='orbit'));button.addEventListener('click',()=>{clearFlight();if(mode==='orbit')camera.focus(selected);else camera.setMode(mode);});rotationControls.append(button);}
  for(const [label,yaw,pitch]of [['Turn left',Math.PI/12,0],['Turn right',-Math.PI/12,0],['Tilt up',0,-Math.PI/12],['Tilt down',0,Math.PI/12],['Reset view',0,0]]){const button=el('button',label,'btn btn-outline-secondary');button.type='button';button.addEventListener('click',()=>{clearFlight();yaw||pitch?camera.turnBy(yaw,pitch):camera.resetRotation();queueGrowth();});rotationControls.append(button);}
  const rotationOutput=el('output','3D orbit');rotationOutput.dataset.mapRotation='1';rotationOutput.setAttribute('aria-label','3D camera heading');rotationOutput.setAttribute('aria-live','off');rotationControls.append(rotationOutput);tray.append(rotationControls);
  const flightControls=el('div',undefined,'map-flight-controls');flightControls.setAttribute('role','group');flightControls.setAttribute('aria-label','Fly through space');
  const directions={Forward:{forward:1},Back:{forward:-1},Left:{right:-1},Right:{right:1},Up:{down:-1},Down:{down:1}};
  for(const [name,input] of Object.entries(directions)){
    const button=el('button',name,'btn btn-outline-secondary');
    button.type='button';button.dataset.flightDirection=name;button.setAttribute('aria-label','Fly '+name.toLowerCase());
    let heldFrom=null;
    button.addEventListener('pointerdown',event=>{
      event.preventDefault();flightPressed.clear();flightPressed.add(name);
      heldFrom={...camera.getState(),time:performance.now()};
      button.setPointerCapture(event.pointerId);syncFlight();
    });
    const release=event=>{
      flightPressed.delete(name);
      if(button.hasPointerCapture(event.pointerId))button.releasePointerCapture(event.pointerId);
      syncFlight();
      if(event.type==='pointerup'&&heldFrom){
        const {x,y,z}=camera.getState();
        const travelled=Math.hypot(x-heldFrom.x,y-heldFrom.y,z-heldFrom.z);
        if(performance.now()-heldFrom.time<120||travelled<20)camera.flyBy((input.right||0)*90,(input.down||0)*90,(input.forward||0)*90);
      }
      heldFrom=null;
    };
    button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);
    button.addEventListener('lostpointercapture',()=>{flightPressed.delete(name);syncFlight();});
    button.addEventListener('click',event=>{if(event.detail===0){clearFlight();camera.flyBy((input.right||0)*150,(input.down||0)*150,(input.forward||0)*150);}});
    flightControls.append(button);
  }
  const stopMotion=el('button','Stop camera movement','btn btn-outline-secondary');stopMotion.type='button';stopMotion.addEventListener('click',()=>{clearFlight();camera.interact();});flightControls.append(stopMotion);tray.append(flightControls);
  tray.append(el('p','Drag to orbit or look in 3D. Shift-drag pans. W/S fly forward/back, A/D strafe, R/F move up/down; Shift boosts speed. Arrow keys or Q/E turn; 0 resets. On touch, one finger orbits/looks and two fingers pan/pinch. Use Fit to return to the ideas.','map-space-help'));
  const connectionLegend=el('details',undefined,'map-connection-legend');connectionLegend.append(el('summary','Connection colours and line styles'),el('p','Nodes in the same idea family share a colour. Gold marks Evidence lock-in or sources; grey marks parked ideas. Solid lines are parent/child paths; short dashes share a family; dotted lines match wording; long dashes share a cited source. Fine blue dashes connect ideas related by meaning. These links do not establish truth or independent corroboration.'));
  const familyLegend=el('ul');familyLegend.dataset.mapFamilyLegend='1';familyLegend.tabIndex=0;familyLegend.setAttribute('aria-label','Idea family colours');connectionLegend.append(familyLegend);
  const relatedToggle=el('button','Show related idea links','btn btn-outline-secondary');relatedToggle.type='button';relatedToggle.setAttribute('aria-pressed','true');relatedToggle.addEventListener('click',()=>{showRelated=!showRelated;relatedToggle.setAttribute('aria-pressed',String(showRelated));renderCamera(camera.getState());});connectionLegend.append(relatedToggle);tray.append(connectionLegend);
  const semanticControls=el('details',undefined,'map-semantic-controls');
  semanticControls.append(el('summary','Ideas by meaning'));
  const semanticStatus=el('p');
  semanticStatus.setAttribute('role','status');
  const semanticToggle=el('button','Group related ideas','btn btn-outline-secondary');
  semanticToggle.type='button';
  semanticToggle.dataset.mapSemanticToggle='1';
  semanticToggle.setAttribute('aria-pressed','false');
  semanticToggle.addEventListener('click',()=>{
    semanticPreference=!semanticPreference;
    draw();
    if(selected==='root')fit();else camera.focus(selected);
  });
  semanticControls.append(semanticStatus,semanticToggle);
  const indexForms=[];
  if(root.hasAttribute('data-idea-index-controls')){
    semanticControls.append(el('p','Indexing sends idea titles and statements to OpenAI using your configured key and research budget. It also indexes new ideas in this project.','map-index-help'));
    const actions=el('div',undefined,'map-semantic-actions');
    for(const [action,label] of [['research_index_ideas','Index ideas with OpenAI'],['research_pause_idea_index','Turn off indexing']]){
      const form=el('form');
      form.method='post';
      form.action=root.dataset.entry||location.pathname;
      form.dataset.researchAction=action;
      for(const [name,value] of Object.entries({action,run_id:root.dataset.runId,csrf:root.querySelector('input[name=csrf]').value})){
        const input=el('input');
        input.type='hidden';input.name=name;input.value=value;form.append(input);
      }
      const button=el('button',label,'btn btn-outline-secondary');
      button.type='submit';
      form.append(button);actions.append(form);indexForms.push({form,button});
    }
    semanticControls.append(actions);
  }
  tray.append(semanticControls);
  const activityPanel=el('details',undefined,'map-current-work'),activitySummary=el('summary','Current model work · idle'),activityList=el('div');activityPanel.append(activitySummary,activityList);tray.append(activityPanel);
  const workingNow=el('div',undefined,'map-working-now');workingNow.dataset.mapWorkingNow='1';workingNow.setAttribute('role','status');workingNow.setAttribute('aria-live','polite');workingNow.hidden=true;const workingButton=el('button','','btn');workingButton.type='button';workingNow.append(workingButton);map.append(workingNow);workingButton.addEventListener('click',()=>{if(workingButton.dataset.nodeId){inspect(workingButton.dataset.nodeId);const context=inspector.querySelector('.map-concept-context');if(context)context.open=true;}else controls(true);});
  const guide=el('details',undefined,'map-canvas-guide');
  const legend=el('div',undefined,'map-star-legend');legend.id='map-star-help';
  legend.append(el('p','Drag to orbit. Scroll or pinch to zoom. Shift-drag to pan. Use arrow keys to turn, W/A/S/D to fly and R/F to move up or down.'),
    el('p','Brighter stars show where you’re focused. Brightness and size indicate attention, independent of evidence.'));
  guide.append(el('summary','Map guide'),legend);map.append(guide);viewport.setAttribute('aria-describedby','map-star-help');

  const live=el('p');live.dataset.liveActivity='1';live.setAttribute('role','status');const clock=el('small');clock.dataset.liveClock='1';clock.setAttribute('aria-live','off');const spend=el('p');spend.dataset.projectSpend='1';
  const history=el('details',undefined,'map-idea-history'),historyTitle=el('summary','Idea history'),historyList=el('ol');history.append(historyTitle,historyList);tray.append(live,clock,spend,map.querySelector('[data-map-evidence-help]'),history);
  const notification=el('button','','map-state-notice');notification.type='button';notification.hidden=true;notification.addEventListener('click',()=>{controls(true);tray.querySelector('[data-map-screen-action=details]').focus();});
  const commandBar=el('div',undefined,'map-command-bar');commandBar.append(quickControls,ticker);
  const statusControls=el('div',undefined,'map-status-controls');statusControls.append(notification,handle);
  header.append(brand,commandBar,statusControls,tray);map.prepend(header);
  const voice=root.hasAttribute('data-voice-available')&&window.AIcontrolResearchVoice?.mount({
    root, map, controls:quickControls,
    getContext:()=>({snapshot, selected, conceptTypes, projectName}),
  });
  const mapError=el('p','','map-request-error');mapError.hidden=true;mapError.setAttribute('role','alert');tray.prepend(mapError);
  const focusError=el('p','','map-request-error');focusError.hidden=true;focusError.setAttribute('role','alert');map.querySelector('[data-map-focus]').before(focusError);
  let requestError='';
  root.addEventListener('research:error',event=>{requestError=String(event.detail||'');for(const node of [mapError,focusError]){node.textContent=requestError;node.hidden=!requestError;}if(requestError)activityVerified=false;if(snapshot){updateActivity();renderCamera(camera.getState());}screenControls();});
  let controlsTimer,hoverTimer,firstIdeas=true;const knownIdeas=new Set();
  function controls(open){clearTimeout(controlsTimer);tray.hidden=!open;handle.setAttribute('aria-expanded',String(open));if(snapshot&&!map.hidden)renderCamera(camera.getState());}
  handle.addEventListener('click',()=>{clearTimeout(hoverTimer);controls(tray.hidden);});handle.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')hoverTimer=setTimeout(()=>controls(true),180);});
  const leaveControls=()=>{clearTimeout(hoverTimer);controlsTimer=setTimeout(()=>{if(!tray.contains(document.activeElement)&&document.activeElement!==handle)controls(false);},450);};handle.addEventListener('pointerleave',leaveControls);tray.addEventListener('pointerenter',()=>clearTimeout(controlsTimer));tray.addEventListener('pointerleave',leaveControls);
  let finishFade=null,fadeTimer;
  const tickers=[ticker,...document.querySelectorAll('[data-research-now] [data-idea-sentence]')];
  for(const button of tickers)button.addEventListener('click',()=>{const paused=!reading.paused;if(paused&&finishFade){clearTimeout(fadeTimer);finishFade();}reading.paused=paused;for(const item of tickers){item.setAttribute('aria-pressed',String(reading.paused));item.setAttribute('aria-label',reading.paused?'Resume idea rotation':'Pause idea rotation');}});
  setInterval(()=>{
    const next=reading.tick(Date.now(),!document.hidden);if(!next)return;historyTitle.textContent='Idea history · '+reading.items.length+' queued';
    for(const button of tickers)button.classList.add('idea-fading');finishFade=()=>{for(const button of tickers){button.querySelector('span').textContent=next;button.title=next;button.classList.remove('idea-fading');}finishFade=null;};
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)finishFade();else fadeTimer=setTimeout(()=>finishFade?.(),220);
  },250);
  document.addEventListener('visibilitychange',()=>reading.tick(Date.now(),false));
  function enqueueIdeas(){
    const findings=[...(snapshot.findings||[])].filter(f=>f.status!=='collecting');
    const preview=finding=>(finding.provisional?'Provisional idea: ':({'supported':'Evidence suggests: ','weakened':'Reconsidering: ','contradicted':'Counter-evidence: ','open':'Open question: '}[finding.status]||finding.status+': '))+finding.text;
    if(firstIdeas)for(const finding of findings)reading.add(preview(finding));
    for(const node of snapshot.nodes.filter(n=>conceptTypes.includes(n.type))){if(!knownIdeas.has(node.id)&&(!firstIdeas||!findings.length))reading.add((node.type==='question'?'Untested idea: ':'Idea to test: ')+(data(node).claim||node.title));knownIdeas.add(node.id);}
    if(!firstIdeas)for(const finding of findings.reverse())reading.add(preview(finding));
    firstIdeas=false;historyTitle.textContent='Idea history · '+reading.items.length+' queued';historyList.replaceChildren();for(const text of reading.history){const item=el('li',text);const idea=snapshot.nodes.find(n=>conceptTypes.includes(n.type)&&text.includes(Engine.sentence(data(n).claim||n.title)));if(idea){const button=el('button','Focus idea','btn btn-outline-secondary');button.type='button';button.addEventListener('click',()=>{inspect(String(idea.id));world.querySelector(`[data-map-node="${idea.id}"] button`)?.focus({preventScroll:true});});item.append(button);}historyList.append(item);}
  }
  const side=map.querySelector('[data-map-inspector]');side.hidden=true;const closeSide=el('button','×','map-inspector-close btn');closeSide.type='button';closeSide.setAttribute('aria-label','Close details');closeSide.addEventListener('click',()=>{details(false);viewport.focus();});side.prepend(closeSide);
  let underlay=[],previousFocus=null,manualViewport=false;
  function showView(next) {
    const wasOpen=document.body.classList.contains('research-map-open');
    view=next;map.hidden=view!=='map';if(view!=='map'){map.dispatchEvent(new Event('research:reader-hidden'));voice?.stop?.();root.dispatchEvent(new Event('research:auto-grow-cancel'));clearFlight();camera.cancel();clearTimeout(growthTimer);}root.querySelector('[data-investigate-list]').hidden=view!=='list';
    root.querySelectorAll('[data-investigate-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.investigateView===view)));
    if(view==='map'){
      controls(false);details(false);previousFocus=document.activeElement;document.body.append(map);document.body.classList.add('research-map-open');
      map.setAttribute('role','dialog');map.setAttribute('aria-modal','true');map.setAttribute('aria-label','Full screen research map');
      underlay=[...document.body.children].filter(node=>node!==map).map(node=>({node,inert:node.inert,hidden:node.getAttribute('aria-hidden')}));
      underlay.forEach(({node})=>{node.inert=true;node.setAttribute('aria-hidden','true');node.classList.add('map-underlay');});
      viewport.focus({preventScroll:true});requestAnimationFrame(()=>{if(snapshot)draw();if(initialCamera&&visible.length){fit(false);initialCamera=false;}});
    }else{
      underlay.forEach(({node,inert,hidden})=>{node.inert=inert;hidden===null?node.removeAttribute('aria-hidden'):node.setAttribute('aria-hidden',hidden);node.classList.remove('map-underlay');});underlay=[];
      document.body.classList.remove('research-map-open');home.after(map);map.removeAttribute('role');map.removeAttribute('aria-modal');
      if(wasOpen){
        const back=previousFocus?.isConnected&&previousFocus!==document.body?previousFocus:projectMapButton||root.querySelector('[data-investigate-view=list]');
        back?.focus({preventScroll:true});
      }
    }
  }
  function updateSemanticControls() {
    const state=snapshot.semantic;
    semanticControls.hidden=!state||(!state.eligible&&!state.enabled);
    if(!state)return;
    const active=byMeaning();
    semanticToggle.hidden=!state.enabled||!(state.edges.length||state.outliers.length);
    semanticToggle.setAttribute('aria-pressed',String(active));
    let message=state.enabled?`${state.indexed} of ${state.eligible} ideas indexed.`:'Idea indexing is off for this project.';
    if(state.enabled){
      if(state.status==='pending')message+=' Indexing ideas…';
      else if(state.status==='uncertain')message+=' The last indexing request had an unknown outcome. It was not retried.';
      else if(state.status==='failed')message+=' The last indexing batch failed.';
      if(state.outliers.length)message+=` ${state.outliers.length} outlier ${state.outliers.length===1?'idea':'ideas'}.`;
    }
    if(semanticStatus.textContent!==message)semanticStatus.textContent=message;
    if(indexForms.length){
      const [index,pause]=indexForms;
      index.form.hidden=state.enabled&&state.indexed===state.eligible;
      index.button.textContent=state.enabled?'Index remaining ideas':'Index ideas with OpenAI';
      index.button.disabled=!state.eligible||state.status==='pending'||snapshot.requests.some(r=>r.status==='pending')||
        root.dataset.requestBusy==='1'||root.dataset.connected==='0'||snapshot.budget?.remaining===0;
      pause.form.hidden=!state.enabled;
      pause.button.disabled=root.dataset.requestBusy==='1';
    }
  }
  function screenControls(){
    if(!snapshot)return;
    updateSemanticControls();
    const active=['pending','running'].includes(snapshot.run.status),pending=snapshot.requests.some(request=>request.status==='pending');
    const idle=active&&snapshot.run.status==='running'&&!snapshot.run.busy_since&&!pending&&['exploring','verification_review'].includes(snapshot.run.phase),living=Number(snapshot.run.flow_version)>=2;
    const pathway=living&&snapshot.nodes.some(node=>String(node.id)===selected&&conceptTypes.includes(node.type));
    const canStop=active||pending;
    const canExpand=pathway&&(idle||!canStop);
    const stopping=canStop&&!canExpand;
    const latest=!canStop&&living?snapshot.nodes.findLast(node=>node.status==='complete'&&conceptTypes.includes(node.type)):null;
    const resumeNode=canExpand?selected:latest?.id;
    const resumeDream=!canStop&&snapshot.run.status==='interrupted'&&snapshot.run.phase==='dream';
    const label=stopping?'Stop research':canExpand?'Continue from selected pathway':'Resume research';
    const blocked=root.dataset.requestBusy==='1'||root.dataset.connected==='0'||growthState.busy||snapshot.budget?.remaining===0;
    runToggle.dataset.mapScreenAction=stopping?'stop':resumeNode?'continue-pathway':'resume';
    runToggle.dataset.resumeNode=resumeNode??'';
    runLabel.textContent=stopping?'Stop':'Continue';runToggle.setAttribute('aria-label',label);
    runToggle.title=stopping?label+' (Alt+S)':latest&&!canExpand?`Resume from ${latest.title}`:!resumeNode&&!resumeDream?'No resumable step in this investigation':label;
    runToggle.dataset.stopping=String(stopping);
    runToggle.disabled=stopping?root.dataset.stopBusy==='1':blocked||!activityVerified||(!resumeNode&&!resumeDream);
    if(stopping)runToggle.setAttribute('aria-keyshortcuts','Alt+S');else runToggle.removeAttribute('aria-keyshortcuts');
    stopButton.hidden=!canStop||stopping;stopButton.disabled=root.dataset.stopBusy==='1';
    const expand=map.querySelector('[data-branch-expand]');
    if(expand){expand.hidden=!pathway;expand.disabled=!canExpand||blocked||!activityVerified;}
    autoGrow.disabled=!growthState.active&&(!living||!idle||!activityVerified||growthState.busy||root.dataset.requestBusy==='1'||root.dataset.connected==='0'||!growRounds.checkValidity()||snapshot.budget?.remaining===0);
    autoLabel.textContent=growthState.active?'Pause growth':'Auto-grow';autoGrow.setAttribute('aria-label',growthState.active?'Pause automatic growth':'Start automatic growth');autoGrow.setAttribute('aria-pressed',String(growthState.active));autoGrow.title=growthState.active?'Pause after the current growth request':!living?'Automatic growth is available in exploration-first runs':!idle?'Start research and wait for idle model exploration':'Run the chosen number of model-only growth rounds; no automatic web Evidence';growRounds.disabled=growthState.active;
    actions.querySelector('[data-map-screen-action=step]').hidden=!active||!!snapshot.run.busy_since||snapshot.run.phase!=='evidence';
    const verificationReview=active&&snapshot.run.phase==='verification_review';
    map.querySelector('[data-map-command=collapse]').textContent=living?'Recede all':'Collapse all';
    map.querySelector('[data-map-command=expand]').textContent=living?'Restore all':'Expand all';
    map.querySelector('[data-map-focus]').hidden=Number(snapshot.run.flow_version)>=2;
    for(const action of ['finish','repair']){const button=actions.querySelector(`[data-map-screen-action=${action}]`);button.hidden=!verificationReview;button.disabled=root.querySelector(`[data-research-action=research_${action}] button`).disabled||pending;}
    map.querySelector('[data-map-evidence-help]').textContent=Number(snapshot.run.flow_version)?'Choose a direction for the next remaining planned search. Priority and model budgets still apply.':Number(snapshot.run.rigour_version)===1?'Choose a direction or continue the planned search. The reserved Challenge always seeks counter-evidence, including when redirected.':'Choose a direction or continue the planned search. Each uses a remaining slot; at most two searches per run.';
    notification.hidden=!requestError&&!['failed','uncertain','incomplete','interrupted'].includes(snapshot.run.status)&&!verificationReview;
    const notice=requestError?'Check status':verificationReview?'Review findings':snapshot.run.status[0].toUpperCase()+snapshot.run.status.slice(1);
    notification.textContent=notice;notification.setAttribute('aria-label',notice+' · Review research status');handle.dataset.state=snapshot.run.status;handle.title=active?'Research active · open controls to stop (Alt+S)':'Map controls and usage';
    heading.querySelector('span').textContent=`${reviewing()?'Review claims to continue':verificationReview?'Review verification findings · finish or review gaps':snapshot.run.status+' · '+snapshot.run.phase} · ${snapshot.run.token_input} in / ${snapshot.run.token_output} out tokens${snapshot.run.usage_unknown?' · some usage unknown':''}${snapshot.budget?' · '+snapshot.budget.remaining+'/'+(snapshot.budget.limit||10)+' requests remaining':''}`;
  }
  function expandPathway(nodeId=selected){
    const form=root.querySelector('[data-research-action=research_expand_pathway]');
    if(collapsed.delete(String(nodeId)))draw();
    form.elements.node_id.value=nodeId;
    const summary=map.querySelector('[data-use-chat-summary]');
    form.elements.use_chat_summary.value=String(nodeId)===selected&&summary?.checked?'1':'0';
    form.requestSubmit();
  }
  function details(open){map.dataset.readerOpen=String(open);if(open)controls(false);side.hidden=!open;if(!open)map.dispatchEvent(new Event('research:reader-hidden'));if(open&&!side.contains(document.activeElement))closeSide.focus({preventScroll:true});map.classList.toggle('map-details-open',open);actions.querySelector('[data-map-screen-action=details]').setAttribute('aria-expanded',String(open));if(snapshot&&!map.hidden){geometry();renderCamera(camera.getState());}}
  header.addEventListener('click',event=>{
    const action=event.target.closest('[data-map-screen-action]')?.dataset.mapScreenAction;if(!action)return;
    if(action==='handover'){document.querySelector('[data-research-handover]')?.requestSubmit();return;}
    if(action==='overview'){showView('list');scrollTo(0,0);projectTitle?.focus({preventScroll:true});return;}
    if(action==='list'){showView('list');return;}
    if(action==='menu'){showView('list');const menu=document.querySelector('[data-project-menu]');menu.open=true;menu.querySelector('summary').focus();menu.scrollIntoView({block:'start'});return;}
    if(action==='details'){details(side.hidden);if(!side.hidden)closeSide.focus();return;}
    if(action==='continue-pathway'){expandPathway(runToggle.dataset.resumeNode);return;}
    const form=root.querySelector(`[data-research-action=research_${action}]`);
    form?.requestSubmit();
  });
  map.addEventListener('keydown',event=>{
    if(event.altKey&&event.key.toLowerCase()==='s'){event.preventDefault();root.querySelector('[data-research-action=research_stop]')?.requestSubmit();return;}
    if(event.key==='Escape'){event.preventDefault();if(camera.getState().transitionType==='flight'){clearFlight();camera.interact();viewport.focus({preventScroll:true});return;}if(!tray.hidden){controls(false);handle.focus();}else if(guide.open){guide.open=false;guide.querySelector('summary').focus();}else if(!side.hidden){details(false);viewport.focus();}else showView('list');return;}
    if(event.key!=='Tab')return;
    const stops=[...map.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],details > summary,[tabindex="0"]')].filter(node=>node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden');
    const first=stops[0],last=stops.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus({preventScroll:true});}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus({preventScroll:true});}
  });
  viewport.addEventListener('wheel',event=>{event.preventDefault();pendingKeyboardFocus=null;manualViewport=true;const r=viewport.getBoundingClientRect();if(event.shiftKey)camera.panBy(-event.deltaY,-event.deltaX);else camera.zoomBy(Math.exp(-Math.max(-160,Math.min(160,event.deltaY))*.002),{x:event.clientX-r.left,y:event.clientY-r.top});queueGrowth();},{passive:false});
  viewport.addEventListener('scroll',()=>{if(viewport.scrollLeft||viewport.scrollTop){viewport.scrollLeft=0;viewport.scrollTop=0;}},{passive:true});
  let drag=null,pinch=null;const pointers=new Map();
  const localPoint=event=>{const r=viewport.getBoundingClientRect();return {x:event.clientX-r.left,y:event.clientY-r.top};};
  const gesture=()=>{const [a,b]=[...pointers.values()];return {anchor:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},distance:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)),angle:Math.atan2(b.y-a.y,b.x-a.x)};};
  viewport.addEventListener('pointerdown',event=>{if(event.button!==0||event.target.closest('input,label,a'))return;if(!pointers.size)skipClick=false;pendingKeyboardFocus=null;manualViewport=true;if(camera.getState().transitionType!=='flight')camera.interact();pointers.set(event.pointerId,localPoint(event));if(pointers.size>=2){pinch=gesture();drag=null;for(const id of pointers.keys())viewport.setPointerCapture(id);return;}drag={id:event.pointerId,x:event.clientX,y:event.clientY,last:performance.now(),vx:0,vy:0,moved:false,pan:event.shiftKey};});
  viewport.addEventListener('pointermove',event=>{
    if(!pointers.has(event.pointerId))return;pointers.set(event.pointerId,localPoint(event));
    if(pinch&&pointers.size>=2){const next=gesture();camera.transformBy({anchor:pinch.anchor,nextAnchor:next.anchor,zoom:next.distance/pinch.distance});pinch=next;skipClick=true;queueGrowth();return;}
    if(!drag||event.pointerId!==drag.id)return;const now=performance.now(),dx=event.clientX-drag.x,dy=event.clientY-drag.y,dt=Math.max(1,now-drag.last);if(Math.abs(dx)+Math.abs(dy)>3||drag.moved){if(!drag.moved)viewport.setPointerCapture(event.pointerId);drag.moved=true;if(drag.pan)camera.panBy(dx,dy);else camera.turnBy(-dx*.006,dy*.006);drag.vx=dx/dt;drag.vy=dy/dt;}drag.x=event.clientX;drag.y=event.clientY;drag.last=now;
  });
  const release=event=>{pointers.delete(event.pointerId);if(viewport.hasPointerCapture(event.pointerId))viewport.releasePointerCapture(event.pointerId);if(pinch){pinch=null;drag=null;skipClick=true;setTimeout(()=>skipClick=false,0);queueGrowth();return;}if(!drag||event.pointerId!==drag.id)return;if(drag.moved){skipClick=true;setTimeout(()=>skipClick=false,0);if(drag.pan)camera.release(drag.vx,drag.vy);}drag=null;queueGrowth();};
  viewport.addEventListener('pointerup',release);viewport.addEventListener('pointercancel',event=>{pointers.delete(event.pointerId);if(drag?.id===event.pointerId||pinch){pinch=null;drag=null;camera.interact();skipClick=false;}});
  function syncFlight(){const values={right:(flightKeys.has('d')?1:0)-(flightKeys.has('a')?1:0),down:(flightKeys.has('f')?1:0)-(flightKeys.has('r')?1:0),forward:(flightKeys.has('w')?1:0)-(flightKeys.has('s')?1:0),boost:flightKeys.has('shift')};for(const name of flightPressed){const input=directions[name];for(const k of ['right','down','forward'])values[k]+=input[k]||0;}camera.setFlightInput(values);}
  function clearFlight(){flightKeys.clear();flightPressed.clear();camera.setFlightInput({});}
  viewport.addEventListener('keydown',event=>{if(event.target!==viewport||event.altKey||event.ctrlKey||event.metaKey)return;pendingKeyboardFocus=null;const key=event.key.toLowerCase();if(['w','a','s','d','r','f','shift'].includes(key)){event.preventDefault();if(!event.repeat){flightKeys.add(key);syncFlight();}return;}const turns={ArrowLeft:[.12,0],ArrowRight:[-.12,0],ArrowUp:[0,-.12],ArrowDown:[0,.12],q:[.12,0],e:[-.12,0]};const pair=turns[event.key]||turns[key];if(pair){event.preventDefault();if(event.shiftKey&&event.key.startsWith('Arrow')){const moves={ArrowLeft:[70,0],ArrowRight:[-70,0],ArrowUp:[0,70],ArrowDown:[0,-70]};camera.panBy(...moves[event.key]);}else camera.turnBy(...pair);queueGrowth();}if(['+','=','-','Home','0'].includes(event.key)){event.preventDefault();clearFlight();if(event.key==='Home')fit();else if(event.key==='0')camera.resetRotation();else camera.zoomBy(event.key==='-'?1/1.2:1.2);}});
  window.addEventListener('keyup',event=>{const key=event.key.toLowerCase();if(flightKeys.delete(key))syncFlight();});window.addEventListener('blur',clearFlight);
  world.addEventListener('focusin',event=>{const card=event.target.closest('[data-map-node]');if(card&&event.target.matches('.map-node-button:focus-visible')&&card.dataset.mapNode!==selected){inspect(card.dataset.mapNode);}});
  root.querySelector('[data-mindmap-switch]').hidden = false;
  root.querySelectorAll('[data-investigate-view]').forEach(button => button.addEventListener('click', () => showView(button.dataset.investigateView)));
  if(projectMapButton){projectMapButton.hidden=false;projectMapButton.addEventListener('click',()=>showView('map'));}
  const sheetLayout=matchMedia('(max-width: 760px)');
  guide.addEventListener('toggle',()=>renderCamera(camera.getState()));
  function normalize() {
    nodes = [{id:'root', parent_id:null, type:'root', status:snapshot.run.status, title:`Investigation #${snapshot.run.id}`, content:snapshot.run.stop_reason || 'Unchecked prior → review → plan → evidence → findings.'}, ...snapshot.nodes.map(node => ({...node,id:String(node.id),parent_id:node.parent_id === null ? 'root' : String(node.parent_id)}))];
    for (const source of snapshot.sources) {
      if (!nodes.some(node => node.id === String(source.node_id))) nodes.push({id:`source-${source.id}`,parent_id:'root',type:'source',title:source.title,content:source.extract,status:'complete',source_ids:[Number(source.id)]});
    }
    for (const node of nodes) if(node.type==='dream_claim')node.confidence ??= data(node).confidence || 'unknown';
    for(const passage of snapshot.ledger?.passages||[]){const source=snapshot.sources.find(s=>Number(s.id)===Number(passage.source_id));nodes.push({id:`passage-${passage.id}`,parent_id:source?String(source.node_id):'root',type:'passage',status:'complete',title:`Passage #${passage.id} · ${passage.fetch_scope}`,content:passage.exact_text+'\nLocator: '+(passage.locator||'not supplied')+'\nSHA-256: '+passage.content_hash,source_ids:[Number(passage.source_id)]});}
    for(const edge of snapshot.ledger?.edges||[])nodes.push({id:`edge-${edge.id}`,parent_id:String(edge.claim_id),type:'edge',status:'complete',title:edge.relation+' · '+(edge.strength||'unrated')+' model assessment',content:edge.rationale,source_ids:[Number(edge.source_id)],linked_claim_ids:[Number(edge.claim_id)]});
    overviewGraph=Engine.project(snapshot);for(const concept of overviewGraph.nodes){const saved=nodes.find(n=>n.id===concept.id);if(saved)Object.assign(saved,concept);}
    const ids = new Set(nodes.map(node => node.id));
    for (const node of nodes) if (node.id !== 'root' && !ids.has(node.parent_id)) node.parent_id = 'root';
  }
  function sourceIds(node) {
    return [...new Set([...(node.source_ids || []), ...snapshot.sources.filter(source => String(source.node_id) === node.id).map(source => Number(source.id))])].map(Number);
  }
  function links(node) {
    const ids=new Set((node.linked_claim_ids||[]).map(Number));
    const persisted=new Map(snapshot.nodes.map(item=>[String(item.id),item]));let current=persisted.get(node.id),seen=new Set();
    while(current&&!seen.has(current.id)){seen.add(current.id);if(current.type==='dream_claim')ids.add(Number(current.id));current=persisted.get(String(current.parent_id));}
    for(const edge of snapshot.ledger.edges)if(sourceIds(node).includes(Number(edge.source_id)))ids.add(Number(edge.claim_id));
    return [...ids].filter(id=>persisted.get(String(id))?.type==='dream_claim').sort((a,b)=>a-b);
  }
  function geometry(){
    let height=viewport.clientHeight;
    if(sheetLayout.matches){
      const sheet=side.hidden?map.querySelector('[data-branch-browser]'):side;
      if(sheet?.getClientRects().length)height=Math.min(height,sheet.getBoundingClientRect().top-viewport.getBoundingClientRect().top-12);
    }
    camera.setGeometry(positions,Math.max(280,viewport.clientWidth),Math.max(200,height));
  }
  function setScale(value){camera.zoomBy(value/camera.getState().scale);}
  function fit(animate=true){clearFlight();if(!map.hidden){geometry();camera.fitGroup(visible.map(n=>n.id),{animate,fitPadding:.1});}}
  function queueGrowth(){clearTimeout(growthTimer);if(camera.pendingGrowth!==null&&!map.hidden)growthTimer=setTimeout(()=>{camera.flushGrowth();if(camera.pendingGrowth!==null)queueGrowth();},4200);}

  function updateSceneMotion(){
    const previous=sceneTargets;
    sceneTargets=new Map(visible.map(node=>[node.id,positions.get(node.id)]));
    if(initialCamera||motion.matches||document.hidden)return;

    const now=performance.now(),moving=new Set(sceneMotion.keys());
    const lastPosition=id=>moving.has(id)?paintedPositions.get(id)||previous.get(id):previous.get(id);
    let arrivals=0;
    for(const node of visible){
      const target=sceneTargets.get(node.id),old=previous.get(node.id);
      if(!target||old&&old.x===target.x&&old.y===target.y&&(old.z||0)===(target.z||0))continue;
      const parent=lastPosition(node.parent_id)||sceneMotion.get(node.parent_id)?.from||sceneTargets.get(node.parent_id);
      const origin=lastPosition(node.id)||parent||target;
      const from={...origin,x:origin.x+(origin.w-target.w)/2,y:origin.y+(origin.h-target.h)/2};
      const opacity=old?(sceneMotion.get(node.id)?.opacity??1):0;
      sceneMotion.set(node.id,{from,target,opacity,startOpacity:opacity,start:now+(old?0:Math.min(arrivals++*70,280)),duration:old?540:760});
    }
  }

  function paintScene(now){
    if(!sceneMotion.size)return positions;
    const painted=new Map(positions);
    for(const [id,entry] of sceneMotion){
      const card=sceneCards.get(id);
      const elapsed=motion.matches?1:Math.min(1,Math.max(0,(now-entry.start)/entry.duration));
      if(!card||elapsed===1){
        sceneMotion.delete(id);
        if(card){card.style.removeProperty('opacity');delete card.dataset.mapArriving;}
        continue;
      }
      const {from,target}=entry,progress=elapsed*elapsed*(3-2*elapsed);
      painted.set(id,{...target,x:from.x+(target.x-from.x)*progress,y:from.y+(target.y-from.y)*progress,z:(from.z||0)+((target.z||0)-(from.z||0))*progress});
      if(entry.startOpacity<1){
        entry.opacity=entry.startOpacity+(1-entry.startOpacity)*progress;
        card.style.opacity=String(entry.opacity);
        card.dataset.mapArriving='true';
      }
    }
    return painted;
  }

  function queueScenePaint(){
    if(!sceneMotion.size||sceneFrame!==null||map.hidden||document.hidden)return;
    sceneFrame=requestAnimationFrame(()=>{
      sceneFrame=null;
      const state=camera.getState();
      if(state.transitioning)queueScenePaint();else renderCamera(state);
    });
  }

  function fadeOut(element,key,gradient){
    const remove=()=>{element.remove();gradient?.remove();};
    if(initialCamera||map.hidden||motion.matches||document.hidden||element.hidden||element.style.display==='none'){remove();return;}
    element.removeAttribute(key);
    element.setAttribute('aria-hidden','true');
    element.inert=true;
    element.style.pointerEvents='none';
    const animation=element.animate([{opacity:element.style.opacity||1},{opacity:0}],{duration:220,easing:'ease-out'});
    animation.finished.then(remove,remove);
  }

  function layoutLabels(focus,projections,blocked,w,h){
    const compact=sheetLayout.matches;
    const allowed=[],hidden=new Set(),margin=8;
    const overlaps=(a,b,gap=0)=>a.left<b.right+gap&&a.right+gap>b.left&&a.top<b.bottom+gap&&a.bottom+gap>b.top;
    const fits=box=>box.left>=margin&&box.right<=w-margin&&box.top>=margin&&box.bottom<=h-margin&&
      !blocked.some(panel=>overlaps(box,panel,4));
    const candidates=visible.filter(node=>{
      const light=presentation.get(node.id);
      return light&&!light.distant&&projections.get(node.id)?.visible;
    });
    candidates.sort((a,b)=>{
      const first=presentation.get(a.id),second=presentation.get(b.id);
      return (b.id===focus)-(a.id===focus)||Number(second.working)-Number(first.working)||
        Number(second.logic_line)-Number(first.logic_line)||second.size_factor-first.size_factor;
    });

    for(const node of candidates){
      const {x,y}=projections.get(node.id),light=presentation.get(node.id),card=sceneCards.get(node.id);
      const focused=node.id===focus,factor=Math.max(.28,light.size_factor,card?._size||0);
      let box={left:x-115*factor,right:x+115*factor,top:y+14*factor,bottom:y+75*factor};
      if(compact){
        // The phone layout reserves only the title. Match its CSS line limits
        // and keep the focused title inside the canvas near a screen edge.
        const half=mobileTitleWidth*factor/2,titleHeight=(focused?70:37)*factor;
        const centre=focused?Math.max(half+margin,Math.min(w-half-margin,x)):x;
        const below=y+15*factor,above=y-15*factor;
        box={left:centre-half,right:centre+half,top:below,bottom:below+titleHeight};
        const flip=focused&&!fits(box);
        if(flip)box={...box,top:above-titleHeight,bottom:above};
        if(focused&&card){
          card.style.setProperty('--map-mobile-title-offset',(centre-x)/factor+'px');
          card.dataset.titleAbove=String(flip);
        }
        if(x<0||x>w||y<0||y>h||!fits(box)){hidden.add(node.id);continue;}
      }else if(x < -230||x>w+230||y < -150||y>h+150)continue;
      if(allowed.some(occupied=>overlaps(box,occupied,margin)))hidden.add(node.id);
      else allowed.push(box);
    }
    return hidden;
  }

  function renderCamera(state,extra={}){
    if(map.hidden||!visible.length||visible.some(node=>!positions.has(node.id)))return;
    const paintStarted=performance.now(),gap=paintStarted-lastCameraPaint;lastCameraPaint=paintStarted;if(state.transitioning&&gap>28&&gap<250)framePressure=Math.min(8,framePressure+1);else if(gap<23)framePressure=Math.max(0,framePressure-.25);
    const viewportRect=viewport.getBoundingClientRect(),blocked=[side,tray,workingNow,guide,guide.open?legend:null,map.querySelector('[data-map-review]')].filter(element=>element&&!element.hidden&&element.getClientRects().length).map(element=>{const r=element.getBoundingClientRect();return {left:r.left-viewportRect.left,right:r.right-viewportRect.left,top:r.top-viewportRect.top,bottom:r.bottom-viewportRect.top};});
    scale=state.scale;const w=camera.viewport.width,h=camera.viewport.height;
    const heading=`Yaw ${Math.round(state.yaw*180/Math.PI)}° · Pitch ${Math.round(state.pitch*180/Math.PI)}° · ${state.mode==='fly'?'Fly':'Orbit'}`;if(rotationOutput.textContent!==heading)rotationOutput.textContent=heading;orbitMode.setAttribute('aria-pressed',String(state.mode==='orbit'));flyMode.setAttribute('aria-pressed',String(state.mode==='fly'));viewport.dataset.spaceMode=state.mode;
    world.style.transform='translate(0px, 0px)';
    map.dataset.cameraTransition=state.transitionType||'idle';map.dataset.cameraFocus=state.focusNodeId;map.dataset.spaceCamera='perspective-3d';
    if(extra.reducedMotion){world.classList.remove('map-short-crossfade');void world.offsetWidth;world.classList.add('map-short-crossfade');}
    map.dataset.detailLevel=visible.length>300||framePressure>=2?'compact':'full';
    paintedPositions=paintScene(paintStarted);
    const projections=new Map(visible.map(n=>[n.id,camera.worldToScreen(camera.centre(paintedPositions.get(n.id)))]));
    presentation=Engine.starPresentation(visible,paintedPositions,state,camera.viewport,{receded,dimLayers,handoffReceded,activityVerified,projections});
    if(reviewing())for(const node of visible)if(node.type==='dream_claim'){
      const light=presentation.get(node.id);
      if(light){light.size_factor=1;light.brightness_factor=1;light.distant=false;}
    }
    const depthOrder=new Map([...projections].filter(([,p])=>p.visible).sort((a,b)=>b[1].depth-a[1].depth).map(([id],i)=>[id,i+1]));
    // Perspective can place distant stars behind one another. Keep their light
    // visible, but offer only fully exposed hit targets; the full-size picker
    // and List can still focus every saved idea, including an occluded one.
    const hitBlocked=new Set(),hitBoxes=[];
    const hitOrder=visible.filter(n=>projections.get(n.id)?.visible).sort((a,b)=>(b.id===state.focusNodeId)-(a.id===state.focusNodeId)||projections.get(a.id).depth-projections.get(b.id).depth);
    for(const node of hitOrder){const point=projections.get(node.id),light=presentation.get(node.id),card=sceneCards.get(node.id);if(!light||!card)continue;const f=Math.max(.28,card._size||0,light.size_factor),box={left:point.x-105*f,right:point.x+105*f,top:point.y-63*f,bottom:point.y+63*f};if((sceneMotion.get(node.id)?.opacity??1)<.45||box.left<0||box.top<0||box.right>w||box.bottom>h||[...blocked,...hitBoxes].some(r=>box.left<r.right+2&&box.right+2>r.left&&box.top<r.bottom+2&&box.bottom+2>r.top))hitBlocked.add(node.id);else hitBoxes.push(box);}
    const labelHidden=layoutLabels(state.focusNodeId,projections,blocked,w,h);
    const cards=sceneCards;
    for(const node of visible){const card=cards.get(node.id),light=presentation.get(node.id),point=projections.get(node.id);if(!card||!light||!point)continue;const p=positions.get(node.id);card.dataset.worldZ=String(p.z||0);card.dataset.cameraDepth=String(point.depth);card.hidden=!point.visible;const hitButton=card.querySelector('.map-node-button');if(!point.visible){hitButton.disabled=true;continue;}
      const sx=point.x,sy=point.y;card.style.transform=`translate(${sx-p.x-p.w/2}px, ${sy-p.y-p.h/2}px)`;const obscured=hitBlocked.has(node.id);if(obscured&&document.activeElement===hitButton)viewport.focus({preventScroll:true});hitButton.disabled=obscured;if(!light.logic_line&&!light.working&&(sx < -230||sx>w+230||sy < -150||sy>h+150))continue;
      card.dataset.selected=String(node.id===state.focusNodeId);hitButton.setAttribute('aria-pressed',String(node.id===state.focusNodeId));if(card._size===undefined||Math.abs(card._size-light.size_factor)>.015){card._size=light.size_factor;card.style.setProperty('--star-size',Math.max(.28,light.size_factor));card.style.setProperty('--star-glyph-size',light.size_factor/Math.max(.28,light.size_factor));}if(card._light===undefined||Math.abs(card._light-light.brightness_factor)>.025){card._light=light.brightness_factor;card.style.setProperty('--star-light',light.brightness_factor);}if(card._colour!==light.colour){card._colour=light.colour;card.style.setProperty('--star-colour',light.colour);}card.dataset.starSize=light.size_factor.toFixed(4);card.dataset.starBrightness=light.brightness_factor.toFixed(4);card.dataset.logicLine=String(light.logic_line);card.dataset.distant=String(light.distant);card.dataset.labelSuppressed=String(labelHidden.has(node.id));card.style.zIndex=String((depthOrder.get(node.id)||1)+(node.id===state.focusNodeId?1000:0));
    }
    for(const connection of edges.values()){const {path,edge,gradient,startStop,endStop}=connection,a=presentation.get(edge.from),b=presentation.get(edge.to),pa=paintedPositions.get(edge.from),pb=paintedPositions.get(edge.to);if(!a||!b||!pa||!pb)continue;const segment=camera.projectSegment(camera.centre(pa),camera.centre(pb));if(!segment){path.style.display='none';continue;}path.setAttribute('d',`M${segment.from.x},${segment.from.y} L${segment.to.x},${segment.to.y}`);if(gradient){gradient.setAttribute('x1',segment.from.x);gradient.setAttribute('y1',segment.from.y);gradient.setAttribute('x2',segment.to.x);gradient.setAttribute('y2',segment.to.y);}const relatedLink=['knowledge_family','idea_match','semantic_similarity'].includes(edge.kind),active=a.logic_line&&b.logic_line,quiet=map.dataset.detailLevel==='compact'&&state.transitioning&&!(a.logic_line||b.logic_line||a.working||b.working);path.style.display=relatedLink&&(!showRelated||quiet||edge.kind==='semantic_similarity'&&!byMeaning())?'none':'';
      if(gradient){if(connection.startColour!==a.colour){connection.startColour=a.colour;startStop.setAttribute('stop-color',a.colour);}if(connection.endColour!==b.colour){connection.endColour=b.colour;endStop.setAttribute('stop-color',b.colour);}if(!connection.gradientSet){path.style.stroke=`url(#${gradient.id})`;connection.gradientSet=true;}}else{const colour=edge.kind==='semantic_similarity'?'#80cfff':b.colour;if(connection.colour!==colour){connection.colour=colour;path.style.stroke=colour;}}
      const light=active?.85:Math.max(.06,Math.min(a.brightness_factor,b.brightness_factor)*.55);
      const reveal=Math.min(sceneMotion.get(edge.from)?.opacity??1,sceneMotion.get(edge.to)?.opacity??1),opacity=light*reveal;
      if(connection.opacity===undefined||reveal!==connection.reveal||Math.abs(connection.opacity-opacity)>.025){connection.opacity=opacity;path.style.opacity=String(opacity);}
      connection.reveal=reveal;
      path.style.strokeWidth=String(active?1.7:1);
    }
    if(pendingKeyboardFocus){const target=sceneCards.get(pendingKeyboardFocus)?.querySelector('.map-node-button');if(document.activeElement!==viewport)pendingKeyboardFocus=null;else if(target&&!target.disabled&&!target.closest('[hidden]')){pendingKeyboardFocus=null;target.focus({preventScroll:true});}}
    map.lastCameraPaintMs=performance.now()-paintStarted;
    queueScenePaint();
  }
  function pathIds(node) {
    const path = new Set([node.id, ...links(node).map(String)]);
    for (const id of sourceIds(node)) for (const source of snapshot.sources) if (Number(source.id) === id) path.add(String(source.node_id));
    for (const id of [...path]) { let current = nodes.find(item => item.id === id); const seen = new Set(); while (current && !seen.has(current.id)) { seen.add(current.id); path.add(current.id); current = nodes.find(parent => parent.id === current.parent_id); } }
    return path;
  }
  function syncSelection() {
    const inputs = claimInputs(), checked = new Set(inputs.filter(input => input.checked).map(input => input.value));
    for (const card of world.querySelectorAll('[data-map-node]')) {
      const node = nodes.find(item => item.id === card.dataset.mapNode)||visible.find(item=>item.id===card.dataset.mapNode);
      const input = card.querySelector('[data-map-claim]');
      if (input) { input.checked = checked.has(node.id); input.disabled = !reviewing(); }
      card.dataset.excluded = String(Number(snapshot.run.flow_version)<2 && node.type === 'dream_claim' && !(reviewing() ? checked.has(node.id) : Number(node.selected ?? 1) === 1));
    }
    map.querySelector('[data-map-review]').hidden = !reviewing();
    map.querySelector('[data-map-selection-count]').textContent = `${checked.size} of ${inputs.length} claims selected · ${Number(snapshot.run.rigour_version)===1?'up to '+snapshot.run.normal_search_limit+' normal searches + 1 challenge':'up to two searches'}`;
    map.querySelector('[data-map-continue]').disabled = !reviewing() || !checked.size;
  }
  function updateSceneEdges(links) {
    const stale=new Set(edges.keys());
    for(const edge of links){
      const key=[edge.kind,edge.from,edge.to,edge.source_id||''].join('|');
      stale.delete(key);
      let connection=edges.get(key);
      if(!connection){
        const path=document.createElementNS(svg.namespaceURI,'path');
        path.setAttribute('class','map-edge'+(edge.kind==='shared_source'?' map-edge-shared':''));
        path.dataset.linkKind=edge.kind;
        const title=document.createElementNS(svg.namespaceURI,'title');
        path.append(title);
        connection={path,title,edge};
        if(edge.kind!=='concept'&&edge.kind!=='semantic_similarity'){
          const gradient=document.createElementNS(svg.namespaceURI,'linearGradient');
          gradient.id='map-link-'+nextGradient++;
          gradient.setAttribute('gradientUnits','userSpaceOnUse');
          const startStop=document.createElementNS(svg.namespaceURI,'stop'),endStop=document.createElementNS(svg.namespaceURI,'stop');
          startStop.setAttribute('offset','0%');endStop.setAttribute('offset','100%');
          gradient.append(startStop,endStop);defs.append(gradient);
          Object.assign(connection,{gradient,startStop,endStop});
        }
        edges.set(key,connection);svg.append(path);
        if(!initialCamera&&!motion.matches&&!document.hidden&&!sceneMotion.has(edge.from)&&!sceneMotion.has(edge.to))
          path.animate([{strokeOpacity:0},{strokeOpacity:1}],{duration:380,easing:'ease-out'});
      }
      connection.edge=edge;
      const title=edge.reason||(edge.kind==='shared_source'?'Shared citation, not independent corroboration.':'Saved parent/child idea path.');
      if(connection.title.textContent!==title)connection.title.textContent=title;
    }
    for(const key of stale){const {path,gradient}=edges.get(key);edges.delete(key);fadeOut(path,'data-link-kind',gradient);}
  }

  function draw() {
    const projectionStart=performance.now();
    const graph=Engine.project(snapshot,filter),byId=new Map(graph.nodes.map(n=>[n.id,n])),children=new Map(graph.nodes.map(n=>[n.id,[]]));
    for(const node of graph.nodes){const saved=nodes.find(n=>n.id===node.id);if(!saved)nodes.push({...node});else if(!['root','dream_claim','question'].includes(node.type)){saved.source_ids=node.source_ids;saved.linked_claim_ids=node.linked_claim_ids;}}
    for(const node of graph.nodes)if(node.parent_id&&children.has(node.parent_id))children.get(node.parent_id).push(node);
    const active=pathIds(nodes.find(n=>n.id===selected)||nodes[0]);active.add(Engine.owner(snapshot,selected));
    visible=[];receded.clear();const visited=new Set();
    function collect(node,dim=false){
      if(!node||visited.has(node.id))return;
      visited.add(node.id);visible.push(node);if(dim)receded.add(node.id);
      if(!collapsed.has(node.id))for(const child of children.get(node.id)||[])collect(child,dim||recededBranches.has(node.id));
    }
    collect(byId.get('root'));
    const visibleIDs=new Set(visible.map(n=>n.id));
    const cards=new Map([...world.querySelectorAll('[data-map-node]')].map(card=>[card.dataset.mapNode,card]));
    for(const [id,card] of cards)if(!visibleIDs.has(id)){cards.delete(id);sceneMotion.delete(id);fadeOut(card,'data-map-node');}
    for (const node of visible) {
      let card = cards.get(node.id);
      if (!card) {
        card = el('article',undefined,'map-node'); card.dataset.mapNode=node.id;
        const button=el('button',undefined,'map-node-button'); button.type='button'; button.append(el('span','','map-node-type'),el('strong','','map-node-title'),el('span','','map-node-status')); card.append(button); world.append(card);
        cards.set(node.id,card);
      }
      card.dataset.outlier=String(!!node.semantic_outlier&&byMeaning());card.dataset.locked=String(!!node.locked_at);card.dataset.layer=String(node.layer||0);card.dataset.origin=node.origin||'';card.dataset.type=node.type;card.dataset.working=String(!!node.working&&activityVerified);card.dataset.activity=node.activity||''; card.dataset.status=node.status; card.dataset.path=String(active.has(node.id));
      const priority=Number(node.path_weight||50);card.dataset.priority=priority>=75?'high':priority<40?'low':'normal';card.dataset.speculative=String(Number(node.speculative||0));
      const button=card.querySelector('button'); button.setAttribute('aria-pressed',String(node.id===selected));
      button.title=node.title;
      button.querySelector('.map-node-type').textContent=(node.type==='dream_claim'?'concept':node.type==='root'?'project':node.type.replaceAll('_',' ')) + (node.semantic_outlier&&byMeaning()?' · Outlier':'') + (collapsed.has(node.id)?' · collapsed':'');
      if(!button.querySelector('[data-map-work-badge]')){const badge=el('span','','map-node-work-badge');badge.dataset.mapWorkBadge='1';const ring=el('span',undefined,'map-node-work-ring');ring.setAttribute('aria-hidden','true');button.append(badge,ring);}
      button.querySelector('.map-node-title').textContent=Engine.shortNote(node.title);button.dataset.baseLabel=`${node.title}. ${node.type.replaceAll('_',' ')}. ${node.status}. ${originLabel(node.origin)}. ${provenanceLabel(node.provenance_tag)}${node.semantic_outlier?' Outlier idea.':''}`;button.setAttribute('aria-label',button.dataset.baseLabel);
      const source=snapshot.sources.find(source => sourceIds(node).includes(Number(source.id)));
      button.querySelector('.map-node-status').textContent=source?`${source.domain} · ${links(node).map(id=>'claim #'+id).join(', ')}`:`${node.status}${node.confidence?' · '+node.confidence+' prior confidence':''}`;
      if(conceptTypes.includes(node.type))button.querySelector('.map-node-status').textContent+=(node.type==='question'?' · untested':'')+' · priority '+priority;
      if(node.type==='root'&&node.working)button.querySelector('.map-node-status').textContent=({planning:'Planning concepts',evidence:'Researching',discovery:'Discovering concepts',verification:'Checking findings',indexing:'Indexing ideas'}[node.activity]||'Working');
      if(conceptTypes.includes(node.type)){button.querySelector('.map-node-status').textContent=(node.working?({planning:'Planning',evidence:'Researching',discovery:'Exploring',verification:'Checking',indexing:'Indexing'}[node.activity]||'Working')+' · ':node.verdict?node.verdict+' · ':'')+((node.source_ids||[]).length?node.source_ids.length+' sources · ':'')+'priority '+priority+(Number(node.speculative)?' · untested':'');}
      if(Number(snapshot.run.flow_version)>=2&&conceptTypes.includes(node.type)){button.querySelector('.map-node-status').textContent=`${['Active','Secondary','Tertiary'][Number(node.layer)||0]} · ${originLabel(node.origin)} · ${provenanceLabel(node.provenance_tag)}`;}
      if (node.type==='dream_claim' && !card.querySelector('[data-map-claim]')) {
        const label=el('label',undefined,'map-node-check'),input=el('input');input.type='checkbox';input.dataset.mapClaim=node.id;
        label.append(input,document.createTextNode(`Keep claim #${node.id}`));card.append(label);
      }
      if (source && node.type==='source' && !card.querySelector('[data-map-source]')) {
        const label=el('label',undefined,'map-node-check'),input=el('input');input.type='checkbox';input.dataset.mapSource=source.id;input.checked=selectedSources.has(Number(source.id));
        label.append(input,document.createTextNode(`Select source #${source.id}`));card.append(label);
      }
    }
    const relationKeys=new Set();relations=[...overviewGraph.edges,...graph.edges].filter(edge=>{const key=[edge.from,edge.to,edge.kind,edge.source_id||''].join('|');if(relationKeys.has(key))return false;relationKeys.add(key);return true;});
    syncSelection();updateInspector();updateFamilyLegend();
    const pickerStamp=JSON.stringify([...new Map([...Engine.project(snapshot).nodes,...graph.nodes].map(n=>[n.id,n])).values()].map(n=>[n.id,n.title,!!n.semantic_outlier]));if(targetPicker.dataset.stamp!==pickerStamp){const old=targetPicker.value;targetPicker.replaceChildren();for(const node of [...new Map([...Engine.project(snapshot).nodes,...graph.nodes].map(n=>[n.id,n])).values()]){const option=el('option',(node.semantic_outlier?'Outlier · ':'')+node.title);option.value=node.id;option.selected=node.id===old;targetPicker.append(option);}targetPicker.dataset.stamp=pickerStamp;}
    const empty=map.querySelector('[data-map-empty]');if(empty){empty.hidden=!graph.empty;empty.textContent=graph.empty_reason||'No matching records stored for this run yet.';}
    if(map.hidden)return false;
    sceneCards=cards;updateActivity();
    for(const node of visible){let size=sizes.get(node.id);if(!size){const card=cards.get(node.id);size={w:210,h:126};sizes.set(node.id,size);}Object.assign(node,size);}
    const linksToDraw=graph.edges.filter(e=>visibleIDs.has(e.from)&&visibleIDs.has(e.to));
    // Layout inputs are structure and viewport only. Usage, stage badges and title updates do not move cards.
    const structuralLinks=linksToDraw.filter(e=>e.kind!=='semantic_similarity');
    const nextLayout=JSON.stringify([visible.map(n=>n.id).sort(),structuralLinks.map(e=>[e.from,e.to,e.kind]).sort(),viewport.clientWidth,viewport.clientHeight]);
    const layoutRan=nextLayout!==layoutSignature;
    if(layoutRan){
      layoutSignature=nextLayout;
      const layoutStart=performance.now();
      const packed=Engine.layout(visible,structuralLinks,Math.max(280,viewport.clientWidth-12),Math.max(260,viewport.clientHeight-(reviewing()?88:12)),branchPositions,{constellations:true,spatial:true});
      for(const [id,position] of packed.positions)branchPositions.set(id,position);
      width=packed.width;height=packed.height;
      if(debug)console.debug('Research map layout',JSON.stringify({nodes:visible.length,edges:linksToDraw.length,reused:packed.reused,new_count:packed.new_count,layout_ms:Number((performance.now()-layoutStart).toFixed(2))}));
    }
    positions=branchPositions;
    if(byMeaning()){
      const signature=JSON.stringify([overviewGraph.nodes.map(n=>n.id),snapshot.semantic.edges,snapshot.semantic.outliers]);
      if(signature!==semanticSignature){
        semanticSignature=signature;
        const shapes=overviewGraph.nodes.map(n=>({...n,w:210,h:126}));
        const base=Engine.spatialLayout(shapes,overviewGraph.edges,width,height,branchPositions).positions;
        semanticPositions=Engine.semanticLayout(base,overviewGraph.edges,snapshot.semantic.outliers);
      }
      positions=new Map(branchPositions);
      for(const [id,position] of semanticPositions)positions.set(id,position);
    }
    for(const node of visible){const p=positions.get(node.id);if(!p)continue;Object.assign(node,p);const card=cards.get(node.id);card.style.left=p.x+'px';card.style.top=p.y+'px';card.style.width=p.w+'px';card.style.height=p.h+'px';}
    updateSceneMotion();
    visible.sort((a,b)=>a.y-b.y||a.x-b.x);world.style.width='1px';world.style.height='1px';geometry();
    updateSceneEdges(linksToDraw);renderCamera(camera.getState());
    if(debug)console.debug('Research map projection',JSON.stringify({nodes:graph.nodes.length,edges:graph.edges.length,layout_ran:layoutRan,cached_positions:positions.size,total_ms:Number((performance.now()-projectionStart).toFixed(2))}));
    return layoutRan;
  }
  const activityLabel=node=>({discovery:'model exploration',planning:'planning',evidence:'searching for evidence',verification:'checking evidence',learning:'explaining saved sources',indexing:'indexing ideas'}[node.activity]||'model request');
  function updateFamilyLegend(){
    const stamp=JSON.stringify(overviewGraph.nodes.map(n=>[n.id,n.knowledge_line_id,n.title]));if(familyLegend.dataset.stamp===stamp)return;familyLegend.dataset.stamp=stamp;familyLegend.replaceChildren();const seen=new Set();for(const node of overviewGraph.nodes){if(node.type==='root'||seen.has(node.knowledge_line_id))continue;seen.add(node.knowledge_line_id);const item=el('li'),swatch=el('span',undefined,'map-family-swatch');swatch.style.backgroundColor=Engine.familyColour(node.knowledge_line_id);swatch.setAttribute('aria-hidden','true');item.append(swatch,document.createTextNode(node.title));familyLegend.append(item);}
  }
  function updateNodeActivity(node){
    const panel=inspector.querySelector('[data-map-node-activity]');if(!panel)return;panel.replaceChildren();
    if(!activityVerified){panel.append(el('p','Current activity cannot be verified. Check connection status before treating the last saved marker as active.'));return;}
    const requests=snapshot.requests.filter(r=>r.status==='pending'&&(node.working_request_ids||[]).includes(String(r.id)));if(!node.working||!requests.length){panel.append(el('p','No model request is currently pending for this node.'));return;}
    panel.append(el('h4','Working now · '+activityLabel(node)));
    for(const request of requests)panel.append(el('p',`${request.worker_role||request.kind} · ${request.model||snapshot.run.model||'model not yet reported'} · ${request.activity||'Waiting for provider'}${request.output_chars?' · '+Number(request.output_chars).toLocaleString()+' response characters received':''}${node.work_scope==='shared'?' · one shared request covers the marked branches':''}. Token totals are confirmed after the response.`));
  }
  function updateWorkingBanner(working=overviewGraph.nodes.filter(node=>node.working)){
    const verified=activityVerified&&working.length>0;
    const ids=new Set(working.flatMap(node=>node.working_request_ids||[]));
    const sending=growthState.active||root.dataset.requestBusy==='1'&&root.dataset.stopBusy!=='1';
    const progress=!activityVerified?'unverified':verified?'working':sending?'sending':'idle';
    workingNow.dataset.progress=progress;
    let text=progress==='unverified'?'Activity unverified · open controls':progress==='sending'?'Sending request…':'';
    if(verified){
      const receiving=snapshot.requests.some(request=>ids.has(String(request.id))&&Number(request.output_chars)>0);
      const scope=working.length===1?working[0].title:working.length+' marked branches · '+ids.size+' shared request'+(ids.size===1?'':'s');
      text=`Working now: ${activityLabel(working[0])} · ${scope}${receiving?' · Receiving response':''}`;
    }
    if(text!==workingButton.textContent)workingButton.textContent=text;workingButton.dataset.nodeId=verified?working[0].id:'';workingNow.hidden=!text;if(workingNow.hidden&&document.activeElement===workingButton)viewport.focus({preventScroll:true});
  }
  function updateActivity(){
    if(!snapshot)return;const working=overviewGraph.nodes.filter(n=>n.working),verified=activityVerified&&working.length>0;
    const pendingCount=new Set(working.flatMap(n=>n.working_request_ids||[])).size;
    updateWorkingBanner(working);
    activitySummary.textContent=activityVerified?(verified?'Current model work · '+pendingCount+' request'+(pendingCount===1?'':'s'):'Current model work · idle'):'Current model work · unverified';
    const stamp=JSON.stringify([activityVerified,working.map(n=>[n.id,n.activity,n.work_scope,n.working_request_ids])]);if(activityList.dataset.stamp!==stamp){activityList.dataset.stamp=stamp;activityList.replaceChildren();if(!activityVerified)activityList.append(el('p','Progress could not be verified. Markers are paused until a successful status check.'));else if(!working.length)activityList.append(el('p','No model request is currently pending.'));else for(const node of working){const button=el('button',node.title+' · '+activityLabel(node),'btn btn-outline-secondary');button.type='button';button.addEventListener('click',()=>inspect(node.id));activityList.append(button);}}
    for(const [id,card]of sceneCards){const node=nodes.find(n=>n.id===id),active=!!node?.working&&activityVerified;card.dataset.working=String(active);const badge=card.querySelector('[data-map-work-badge]');if(badge){const label=active?'Working · '+activityLabel(node):'';badge.hidden=!active;if(badge.textContent!==label)badge.textContent=label;}const button=card.querySelector('.map-node-button');if(button?.dataset.baseLabel)button.setAttribute('aria-label',button.dataset.baseLabel+(active?' Working now: '+activityLabel(node)+'.':''));}
    updateNodeActivity(nodes.find(n=>n.id===selected)||nodes[0]);
  }
  function pathway(node) {
    const saved = new Map(snapshot.nodes.map(item => [String(item.id), item]));
    const trail = [node], seen = new Set([node.id]);
    let parent = saved.get(node.id)?.parent_id;
    while (parent != null && !seen.has(String(parent))) {
      const item = saved.get(String(parent));
      if (!item) break;
      seen.add(String(parent));
      if (conceptTypes.includes(item.type)) trail.unshift({...item, id:String(item.id)});
      parent = item.parent_id;
    }
    trail.unshift({id:'root', title:'Research brief'});
    return trail;
  }

  function addPathway(trail) {
    const nav = el('nav', undefined, 'map-pathway');
    nav.setAttribute('aria-label','Research pathway');
    const list = el('ol');
    for (const step of trail) {
      const item = el('li');
      if (step.id === selected) {
        const current = el('span', 'Current idea');
        current.setAttribute('aria-current','step');
        item.append(current);
      } else {
        const button = el('button', step.title);
        button.type = 'button';
        button.addEventListener('click', () => {
          inspect(step.id);
          const heading = inspector.querySelector('h3');
          heading.tabIndex = -1;
          heading.focus();
        });
        item.append(button);
      }
      list.append(item);
    }
    nav.append(list);
    inspector.append(nav);
  }

  function addConceptDetails(node) {
    if(node.semantic_outlier)inspector.append(el('p','Outlier idea · Its nearest match in this map is weak. It may open a different line of inquiry.','map-outlier-explanation'));
    const {connection} = data(node);
    if (connection) inspector.append(el('h4','How this follows'),el('p',connection));
    if (node.classification) {
      const tags=el('details',undefined,'map-idea-classification');
      tags.append(el('summary','Idea tags'));
      const labels=el('dl');
      const fields=[['Role',node.classification.role?.replaceAll('_',' ')],...['topics','mechanisms','outcomes','conditions']
        .map(name=>[name[0].toUpperCase()+name.slice(1),node.classification[name]?.join(', ')])];
      for(const [label,value] of fields)if(value)labels.append(el('dt',label),el('dd',value));
      tags.append(labels);
      inspector.append(tags);
    }

    const notes = el('details',undefined,'map-path-note');
    notes.append(el('summary','Researcher note'));
    if (node.path_note) notes.append(el('p',node.path_note,'map-inspector-text'));
    const form = el('form');
    form.method = 'post';
    const destination = new URL(root.dataset.entry,location.href);
    destination.searchParams.set('view','research');
    form.action = destination;
    form.dataset.researchAction = 'research_path_note';
    for (const [name,value] of [['action','research_path_note'],['node_id',node.id],
      ['run_id',root.dataset.runId],['csrf',root.querySelector('input[name=csrf]').value]]) {
      const input = el('input');
      input.type = 'hidden';
      input.name = name;
      input.value = value;
      form.append(input);
    }
    const label = el('label','Why keep this branch?');
    label.htmlFor = 'pathway-note';
    const field = el('textarea',undefined,'form-control');
    field.id = 'pathway-note';
    field.name = 'path_note';
    field.rows = 2;
    field.maxLength = 1000;
    field.value = node.path_note || '';
    const submit = el('button','Save note','btn btn-outline-secondary');
    submit.type = 'submit';
    form.append(label,field,submit);
    notes.append(form);
    inspector.append(notes);
  }

  function updateInspector() {
    const node=nodes.find(node=>node.id===selected)||nodes[0];
    screenControls();
    map.dispatchEvent(new CustomEvent('research:concept-selected',{detail:{nodeId:node.id}}));
    const linked=links(node),sourceIDs=sourceIds(node),sources=snapshot.sources.filter(source=>sourceIDs.includes(Number(source.id)));
    const passages=snapshot.ledger.passages.filter(p=>sourceIDs.includes(Number(p.source_id)));
    const edges=snapshot.ledger.edges.filter(edge=>node.type==='edge'?`edge-${edge.id}`===node.id:linked.includes(Number(edge.claim_id))||sourceIDs.includes(Number(edge.source_id)));
    const stages=snapshot.nodes.filter(n=>['plan_step','search','dead_end','synthesis'].includes(n.type)&&Engine.owner(snapshot,n.id)===node.id);
    // Keep open details and keyboard focus stable on heartbeats, token accounting and pending-request updates.
    const {working,activity,activity_text,status,...savedNode}=node;
    const living=map.querySelector('[data-living-controls]');
    if(living&&living.dataset.selectedNode!==node.id){living.dataset.selectedNode=node.id;for(const option of living.querySelector('[data-living-nodes]').options)option.selected=option.value===String(node.id);living.dispatchEvent(new Event('change'));}
    const connections=relations.filter(e=>(e.from===node.id||e.to===node.id)&&!(e.kind==='concept'&&(e.from==='root'||e.to==='root')));
    const trail=conceptTypes.includes(node.type)?pathway(node):[];
    const statusLabel=trail.length&&node.status==='complete'?provenanceLabel(node.provenance_tag):`${node.type.replaceAll('_',' ')} · ${node.status}`;
    const stamp=JSON.stringify([trail.map(step=>[step.id,step.title]),connections,savedNode,sources,passages,edges,stages,[...selectedSources].sort()]);
    if(inspector.dataset.stamp!==stamp){
      const opened=new Set([...inspector.querySelectorAll('details[open]')].map(item=>item.querySelector('summary')?.textContent));
      const title=el('h3',node.title),detail=el('p',statusLabel,'map-inspector-status');
      title.setAttribute('aria-label',node.title);title.dataset.originalOutput='1';inspector.replaceChildren(title,detail);
      if(trail.length)addPathway(trail);
      inspector.append(el('p',node.dead_end_reason||node.content||'No details saved yet.','map-inspector-text'));
      if(trail.length)addConceptDetails(node);
      const primaryCount=inspector.children.length;
      const original=snapshot.nodes.find(item=>String(item.id)===String(node.id));if(original){inspector.dataset.termKind='node';inspector.dataset.termNode=String(original.id);inspector.dataset.termVersion=JSON.stringify([original.updated_at,original.title,original.content,original.data_json]);}else{delete inspector.dataset.termKind;delete inspector.dataset.termNode;delete inspector.dataset.termVersion;}
      if(conceptTypes.includes(node.type))inspector.append(el('p',`Priority ${node.path_weight||50} · ${node.model_tier||'primary'} model tier. ${node.weight_reason||'Priority is separate from evidence strength.'}${Number(node.speculative)?' Untested idea — may be wrong.':''}`));
      if(Number(snapshot.run.flow_version)>=2)inspector.append(el('p',`${['Active','Secondary','Tertiary'][Number(node.layer)||0]} · ${originLabel(node.origin)} · ${provenanceLabel(node.provenance_tag)}${node.park_reason?' · Park reason: '+node.park_reason:''}`));
      if(stages.length){const history=el('details');history.append(el('summary','Planning, evidence and findings history'));for(const stage of stages)history.append(el('h4',stage.title+' · '+stage.status),el('p',stage.content));inspector.append(history);}
      const current=el('div');current.dataset.mapNodeActivity='1';current.setAttribute('aria-live','off');inspector.append(current);
      const usage=el('p');usage.dataset.mapPathUsage='1';inspector.append(usage);
      if(connections.length){const details=el('details',undefined,'map-connections');details.dataset.mapConnections='1';details.append(el('summary',`Connected ideas · ${connections.length}`));for(const edge of connections){const id=edge.from===node.id?edge.to:edge.from,target=nodes.find(n=>n.id===id);if(!target)continue;const button=el('button',target.title,'btn btn-outline-secondary');button.type='button';button.addEventListener('click',()=>inspect(id));details.append(button,el('p',edge.reason||(edge.kind==='shared_source'?'Uses the same cited source; not independent corroboration.':'Saved parent/child path.')));}inspector.append(details);}
      if(linked.length)inspector.append(el('p',`Linked claims: ${linked.map(id=>'#'+id).join(', ')}`));
      for(const source of sources){
        const card=el('article',undefined,'research-source');card.append(el('h4',source.title));
        if(safe(source.url)){const link=el('a',source.url);link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';card.append(link);}
        for(const passage of passages.filter(p=>Number(p.source_id)===Number(source.id)))card.append(el('h5',`Passage #${passage.id} · ${passage.fetch_scope||'captured text'}`),el('blockquote',passage.exact_text),el('small','Locator: '+(passage.locator||'not supplied')));
        if(!passages.some(p=>Number(p.source_id)===Number(source.id)))card.append(el('p','Citation only: no exact passage stored for this source.'));
        const choice=el('label',undefined,'map-source-choice'),checkbox=el('input');checkbox.type='checkbox';checkbox.dataset.mapSource=source.id;checkbox.checked=selectedSources.has(Number(source.id));choice.append(checkbox,document.createTextNode('Use source #'+source.id+' for Learn'));card.append(choice);
        card.append(el('p',source.extract||''),el('small',source.domain||''));inspector.append(card);
      }
      if(edges.length){const block=el('section',undefined,'map-edge-details');block.append(el('h4','Stored evidence relations'));
        for(const edge of edges)block.append(el('h5',`${edge.relation} · ${edge.strength||'unrated'} · claim #${edge.claim_id}`),el('p',edge.rationale||'No rationale stored.'),el('small',edge.passage_id?'Passage #'+edge.passage_id:'No passage linked; this is not passage-backed evidence.'));
        inspector.append(block);
      }
      const persistedIDs=new Set(snapshot.nodes.map(row=>String(row.id)));
      const listID=persistedIDs.has(node.id)?node.id:sources.find(source=>persistedIDs.has(String(source.node_id)))?.node_id;
      if(listID){const jump=el('button','Jump to List entry','btn btn-outline-secondary');jump.type='button';jump.dataset.mapListNode=String(listID);inspector.append(jump);}
      if(conceptTypes.includes(node.type)){
        const more=el('details',undefined,'map-concept-context');more.append(el('summary','Connections, sources and activity'));
        while(inspector.children.length>primaryCount)more.append(inspector.children[primaryCount]);inspector.append(more);
      }
      for(const detail of inspector.querySelectorAll('details'))if(opened.has(detail.querySelector('summary')?.textContent))detail.open=true;
      inspector.dataset.stamp=stamp;
    }
    updateNodeActivity(node);
    inspector.querySelector('.map-inspector-status').textContent=statusLabel;
    const pathRequests=snapshot.requests.filter(q=>Number(q.path_node_id)===Number(node.id));
    const usage=inspector.querySelector('[data-map-path-usage]');usage.hidden=!pathRequests.length;
    if(pathRequests.length){const input=pathRequests.reduce((sum,q)=>sum+Number(q.token_input||0),0),output=pathRequests.reduce((sum,q)=>sum+Number(q.token_output||0),0),cost=pathRequests.reduce((sum,q)=>sum+Number(q.estimated_usd||0),0);usage.textContent=`${input.toLocaleString()} input / ${output.toLocaleString()} output tokens · $${cost.toFixed(6)} USD known estimate; unknown calls remain in the usage ledger.`;}
    const mapLedger=map.querySelector('[data-map-ledger]'),checks=snapshot.nodes.filter(n=>n.type==='phase'&&['Verification','Repair'].includes(n.title));
    const ledgerStamp=JSON.stringify([checks,snapshot.run.phase,snapshot.run.status]);
    if(mapLedger.dataset.stamp!==ledgerStamp){
      const opened=new Set([...mapLedger.querySelectorAll('details[open]')].map(item=>item.querySelector('summary')?.textContent));mapLedger.replaceChildren();
      for(const saved of checks){const record=data(saved),block=el('details');block.append(el('summary',saved.title+' findings'));for(const defect of record.defects||[])block.append(el('p',defect.severity+' · '+defect.kind+' · '+defect.description));for(const check of record.calculations||[])block.append(el('p',`Arithmetic ${check.operation}: ${check.arithmetic_correct?'passed':'failed'} on supplied operands; source accuracy remains unverified.`));if(saved.status==='complete'&&!(record.defects||[]).length)block.append(el('p','No defects reported by this grouped model check. This is not independent source verification.'));block.open=opened.has(saved.title+' findings');mapLedger.append(block);}
      if(snapshot.run.phase==='verification_review'&&snapshot.run.status==='running')for(const [action,label] of [['research_finish','Finish and freeze evidence'],['research_repair','Review high-impact gaps once']]){const button=el('button',label,'btn btn-primary');button.type='button';button.dataset.mapReviewAction=action;button.addEventListener('click',()=>root.querySelector(`[data-research-action=${action}]`).requestSubmit());mapLedger.append(button);}
      mapLedger.dataset.stamp=ledgerStamp;
    }
    for(const button of mapLedger.querySelectorAll('[data-map-review-action]'))button.disabled=root.querySelector(`[data-research-action=${button.dataset.mapReviewAction}] button`).disabled;
    const pending=snapshot.requests.some(request=>request.status==='pending'),busy=snapshot.run.busy_since!=null||pending;
    const capacity=root.dataset.connected!=='0'&&(!snapshot.budget||snapshot.budget.remaining>0);
    const rank=map.querySelector('[data-map-rank]'),pathNode=['dream_claim','question'].includes(node.type);
    rank.hidden=!pathNode||Number(node.selected??1)!==1||snapshot.run.status!=='running'||busy||!Number(snapshot.run.flow_version);
    const rankStamp=JSON.stringify([selected,node.path_weight,node.model_tier]);if(rank.dataset.stamp!==rankStamp&&!rank.contains(document.activeElement)){rank.querySelector('[name=node_id]').value=node.id;rank.querySelector('[name=path_weight]').value=node.path_weight||50;rank.querySelector('[name=model_tier]').value=node.model_tier||'primary';rank.dataset.stamp=rankStamp;}
    const promotion=map.querySelector('[data-map-promote]');if(promotion){const eligible=/^\d+$/.test(node.id)&&['dream_claim','question','model_idea','association','counter','edge_case','reframing','synthesis'].includes(node.type);promotion.hidden=!eligible;if(eligible){const url=new URL(promotion.href,location.href);url.searchParams.set('promote_run',snapshot.run.id);url.searchParams.set('promote_node',node.id);promotion.href=url.href;}}
    const persisted=/^\d+$/.test(node.id),rawByID=new Map(snapshot.nodes.map(row=>[String(row.id),row]));
    let focusAncestor=rawByID.get(node.id);const seenAncestors=new Set();
    while(focusAncestor&&focusAncestor.type!=='dream_claim'&&!seenAncestors.has(String(focusAncestor.id))){seenAncestors.add(String(focusAncestor.id));focusAncestor=rawByID.get(String(focusAncestor.parent_id));}
    const focusable=persisted&&['dream_claim','question','dead_end','synthesis'].includes(node.type)&&focusAncestor?.type==='dream_claim'&&Number(focusAncestor.selected??1)===1&&(node.type!=='question'||Number(node.selected??1)===1)&&(node.type!=='synthesis'||(data(node).verdict!=null?data(node).verdict==='open':node.title.toLowerCase().startsWith('open')));
    const plans=snapshot.nodes.filter(n=>n.type==='plan_step'),limit=Number(snapshot.run.flow_version)?6:Number(snapshot.run.rigour_version)===1?3:2;
    const slots=Number(snapshot.run.evidence_index||0)<Math.min(limit,plans.length)&&(!Number(snapshot.run.flow_version)||plans.some(n=>n.status==='pending'));
    const spend=snapshot.usage?.project,cap=Number(snapshot.usage?.cap_usd||0),capped=cap>0&&Number(spend?.estimated_usd||0)+Number(spend?.reserved_usd||0)>=cap;
    let reason='';
    if(!focusable)reason=persisted?'Select an included concept, question or linked dead end to choose a direction.':'Evidence display cards cannot be search targets. Select their owning concept.';
    else if(snapshot.run.status!=='running')reason='Available when a research run is active and its next Evidence search is ready.';
    else if(snapshot.run.phase!=='evidence')reason='Available when the next Evidence search is ready. Current stage: '+snapshot.run.phase+'.';
    else if(busy)reason='A provider request is pending. Wait for it to finish or stop research.';
    else if(root.dataset.connected==='0')reason='Connect a provider before searching this direction.';
    else if(!capacity)reason='The hourly request budget is exhausted. Wait for a slot to become available.';
    else if(capped)reason='The tracked project spend cap has been reached.';
    else if(!slots)reason='No planned Evidence search slots remain. This action does not add slots.';
    const canSearch=!reason,form=map.querySelector('[data-map-focus]'),help=map.querySelector('[data-map-focus-help]');
    form.hidden=Number(snapshot.run.flow_version)>=2;help.id='map-focus-help';help.textContent=reason||'Uses the next remaining planned search. The reserved Challenge still seeks counter-evidence.';
    map.querySelector('[data-map-search]').disabled=!canSearch;map.querySelector('[name=focus_note]').disabled=!canSearch;map.querySelector('[name=focus_node_id]').value=canSearch?node.id:'';map.querySelector('[data-map-search]').setAttribute('aria-describedby',help.id);
    for(const input of map.querySelectorAll('[data-map-source]'))input.checked=selectedSources.has(Number(input.dataset.mapSource));
    const learnIds=(selectedSources.size?[...selectedSources]:sourceIDs).filter(id=>snapshot.sources.some(source=>Number(source.id)===Number(id)));
    const inputs=map.querySelector('[data-map-source-inputs]'),inputStamp=learnIds.join(',');if(inputs.dataset.stamp!==inputStamp){inputs.replaceChildren();for(const id of learnIds){const input=el('input');input.type='hidden';input.name='source_ids[]';input.value=id;inputs.append(input);}inputs.dataset.stamp=inputStamp;}
    map.querySelector('[data-map-learn]').hidden=!learnIds.length;
    const learn=map.querySelector('[data-map-learn-button]');learn.disabled=!learnIds.length||busy||!capacity||capped||['pending','running'].includes(snapshot.run.status)||(Number(snapshot.run.rigour_version)===1&&!Number(snapshot.run.evidence_frozen));
    learn.textContent=selectedSources.size?`Learn from ${selectedSources.size} selected source${selectedSources.size===1?'':'s'}`:'Learn from this source';
    const toggle=map.querySelector('[data-map-toggle-branch]');
    toggle.disabled=!relations.some(edge=>edge.kind==='concept'&&edge.from===node.id);
    toggle.hidden=toggle.disabled;
    const expanded=!collapsed.has(node.id);
    toggle.textContent=expanded?'Collapse pathway':'Expand pathway';
    toggle.title=expanded?'Hide saved descendants on the map':'Show saved descendants on the map';
    toggle.setAttribute('aria-expanded',String(expanded));
    map.querySelector('[data-map-copy]').hidden=!sources.some(source=>safe(source.url));
  }
  function inspect(id) {
    pendingKeyboardFocus=null;clearFlight();id=String(id);if(!nodes.some(n=>n.id===id))return;
    const showTitle=selected!==id||side.hidden;
    handoffReceded.clear();
    let ancestor=nodes.find(n=>n.id===id).parent_id;
    const seen=new Set([id]);
    while(ancestor&&!seen.has(ancestor)){
      seen.add(ancestor);collapsed.delete(ancestor);
      ancestor=nodes.find(n=>n.id===ancestor)?.parent_id;
    }
    if(!visible.some(n=>n.id===id)){filter='all';map.querySelectorAll('[data-map-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mapFilter==='all')));}
    for(const ancestor of seen)recededBranches.delete(ancestor);
    controls(false);selected=id;details(true);draw();geometry();camera.focus(id);targetPicker.value=id;
    if(showTitle)side.scrollTop=0;
    root.dispatchEvent(new CustomEvent('research:interest',{detail:{nodeId:id}}));
    voice?.focus?.();
  }
  map.addEventListener('research:inspect-concept',event=>inspect(event.detail.nodeId));
  map.addEventListener('research:close-concept',()=>details(false));
  map.addEventListener('research:reveal-reader',({detail:{target,focus}})=>{
    if(side.hidden||map.hidden||!side.contains(target))return;
    focus?.focus({preventScroll:true});
    const inset=parseFloat(getComputedStyle(side).scrollPaddingTop)||0;
    const reader=side.getBoundingClientRect(),section=target.getBoundingClientRect(),top=reader.top+inset;
    const visibleIntro=Math.min(section.height,reader.height-inset,160);
    if(section.top<top||section.top+visibleIntro>reader.bottom)side.scrollTop+=section.top-top;
  });
  map.addEventListener('click',async event=>{
    const command=event.target.closest('[data-map-command]');
    if(command){
      const key=command.dataset.mapCommand;
      if(key==='fit'){manualViewport=false;fit();}
      if(key==='in'){manualViewport=true;setScale(scale*1.2);}
      if(key==='out'){manualViewport=true;setScale(scale/1.2);}
      if(key==='reset'){branchPositions.clear();sizes.clear();layoutSignature='';semanticSignature='';manualViewport=false;draw();fit();}
      if(key==='collapse'){
        const branches=Number(snapshot.run.flow_version)>=2?recededBranches:collapsed;
        nodes.filter(node=>node.id!=='root').forEach(node=>branches.add(node.id));
        draw();fit();
      }
      if(key==='expand'){recededBranches.clear();collapsed.clear();draw();fit();}
      return;
    }
    const chip=event.target.closest('[data-map-filter]');if(chip){filter=chip.dataset.mapFilter;controls(false);details(false);map.querySelectorAll('[data-map-filter]').forEach(button=>button.setAttribute('aria-pressed',String(button===chip)));draw();fit();return;}
    const listJump=event.target.closest('[data-map-list-node]');if(listJump){showView('list');const entry=document.getElementById('research-node-'+listJump.dataset.mapListNode);if(entry){for(let parent=entry;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;entry.setAttribute('tabindex','-1');entry.focus();entry.scrollIntoView({block:'center'});}return;}
    const nodeButton=event.target.closest('.map-node-button');if(nodeButton){if(skipClick)return;inspect(nodeButton.closest('[data-map-node]').dataset.mapNode);return;}
    if(viewport.contains(event.target)&&!event.target.closest('[data-map-node],button,input,label,a')){if(!skipClick){details(false);controls(false);viewport.focus({preventScroll:true});}return;}
    const branchToggle=event.target.closest('[data-map-toggle-branch]');
    if(branchToggle&&!branchToggle.disabled){collapsed.has(selected)?collapsed.delete(selected):collapsed.add(selected);draw();return;}
    const pathwayExpand=event.target.closest('[data-branch-expand]');
    if(pathwayExpand&&!pathwayExpand.disabled){expandPathway();return;}
    const selection=event.target.closest('[data-map-select]');if(selection){claimInputs().forEach(input=>input.checked=selection.dataset.mapSelect==='all');claimInputs()[0]?.dispatchEvent(new Event('change',{bubbles:true}));syncSelection();return;}
    if(event.target.closest('[data-map-continue]'))root.querySelector('[data-research-action=research_continue]').requestSubmit();
    const outcome=event.target.closest('[data-map-jump]');if(outcome){recededBranches.clear();collapsed.clear();filter='all';inspect(Engine.owner(snapshot,outcome.dataset.mapJump));world.querySelector(`[data-map-node="${outcome.dataset.mapJump}"] button`)?.focus({preventScroll:true});}
    if(event.target.closest('[data-map-copy]')){
      const node=nodes.find(node=>node.id===selected),source=snapshot.sources.find(source=>sourceIds(node).includes(Number(source.id))&&safe(source.url));
      try {await navigator.clipboard.writeText(source.url);map.querySelector('[data-map-announcement]').textContent='Source link copied.';}catch(_){map.querySelector('[data-map-announcement]').textContent='Copy the source URL from the inspector link.';}
    }
  });
  map.addEventListener('change',event=>{
    const input=event.target;if(input.dataset.mapClaim){const original=claimInputs().find(item=>item.value===input.dataset.mapClaim);if(original){original.checked=input.checked;original.dispatchEvent(new Event('change',{bubbles:true}));}}
    if(input.dataset.mapSource){const id=Number(input.dataset.mapSource),inside=side.contains(input);input.checked?selectedSources.add(id):selectedSources.delete(id);updateInspector();if(inside)side.querySelector(`[data-map-source="${id}"]`)?.focus({preventScroll:true});}
  });
  root.addEventListener('change',event=>{if(event.target.matches('[data-dream-cards] input'))syncSelection();});
  world.addEventListener('keydown',event=>{
    const button=event.target.closest('.map-node-button');if(!button)return;
    const node=visible.find(node=>node.id===button.closest('[data-map-node]').dataset.mapNode);let next;
    if(event.key==='ArrowRight'){if(collapsed.has(node.id)){collapsed.delete(node.id);draw();}next=visible.find(child=>child.parent_id===node.id);}
    if(event.key==='ArrowLeft')next=visible.find(parent=>parent.id===node.parent_id);
    if(event.key==='ArrowDown')next=visible[visible.indexOf(node)+1];if(event.key==='ArrowUp')next=visible[visible.indexOf(node)-1];
    if(next){event.preventDefault();const reading=!side.hidden;inspect(next.id);if(!reading)details(false);const target=world.querySelector(`[data-map-node="${next.id}"] button`);if(target&&!target.disabled&&!target.closest('[hidden]'))target.focus({preventScroll:true});else{pendingKeyboardFocus=next.id;viewport.focus({preventScroll:true});}}
  });
  root.addEventListener('research:contact',()=>{if(!activityVerified&&snapshot){activityVerified=true;updateActivity();renderCamera(camera.getState());screenControls();}});
  root.addEventListener('research:pin-locked',()=>voice?.stop?.());
  root.addEventListener('research:snapshot',event=>{
    const wasByMeaning=byMeaning();
    activityVerified=true;const incoming=event.detail,oldFocus=snapshot?.nodes.find(n=>String(n.id)===selected),newFocus=incoming.nodes?.find(n=>String(n.id)===selected);
    const demoted=oldFocus&&newFocus&&Number(newFocus.layer)>Number(oldFocus.layer);
    const oldIDs=new Set(snapshot?.nodes.map(n=>String(n.id))||[]);const growth=!!snapshot&&incoming.nodes.some(n=>!oldIDs.has(String(n.id))&&conceptTypes.includes(n.type));
    snapshot={...incoming,nodes:incoming.nodes||[],sources:incoming.sources||[],requests:incoming.requests||[],ledger:{...(incoming.ledger||{}),passages:incoming.ledger?.passages||[],edges:incoming.ledger?.edges||[]}};
    normalize();screenControls();enqueueIdeas();
    if(demoted){handoffReceded.add(selected);const here=positions.get(selected);const alternatives=snapshot.nodes.filter(n=>conceptTypes.includes(n.type)&&Number(n.layer||0)===0&&String(n.id)!==selected);alternatives.sort((a,b)=>{const pa=positions.get(String(a.id))||here,pb=positions.get(String(b.id))||here;return here&&pa&&pb?Math.hypot(pa.x-here.x,pa.y-here.y)-Math.hypot(pb.x-here.x,pb.y-here.y):Number(a.id)-Number(b.id);});selected=alternatives.length?String(alternatives[0].id):'root';}
    const handedTo=selected;draw();
    if(!map.hidden&&initialCamera&&visible.length){fit(false);initialCamera=false;}
    else if(!map.hidden&&!wasByMeaning&&byMeaning()){if(selected==='root')fit();else camera.focus(selected);}
    else if(demoted&&!map.hidden){geometry();camera.focus(handedTo);}
    else if(growth&&!map.hidden){geometry();camera.growthFor(visible.map(n=>n.id));queueGrowth();}

    if(count!==nodes.length){count=nodes.length;map.querySelector('[data-map-announcement]').textContent=`${snapshot.nodes.length} saved nodes · ${snapshot.sources.length} citation sources. ${snapshot.run.phase==='evidence'?'Choose the direction for your next search.':''}`;}
    map.querySelector('[data-map-evidence-help]').hidden=Number(snapshot.run.flow_version)>=2||snapshot.run.status!=='running'||snapshot.run.phase!=='evidence';
    const strip=map.querySelector('[data-map-outcomes]');strip.replaceChildren();
    for(const verdict of ['supported','weakened','contradicted','open']){
      const latest=new Map();for(const node of nodes.filter(n=>n.type==='synthesis'&&n.parent_id&&nodes.some(c=>c.id===n.parent_id&&c.type==='dream_claim')))latest.set(node.parent_id,node);
      const outcomes=[...latest.values()].filter(node=>data(node).verdict===verdict||node.title.toLowerCase().startsWith(verdict+' ·'));
      const button=el('button',`${verdict}: ${outcomes.length}`,'map-outcome');button.type='button';button.disabled=!outcomes.length;if(outcomes.length)button.dataset.mapJump=outcomes[0].id;strip.append(button);
    }
  });
  root.addEventListener('research:controls',()=>{if(snapshot){updateInspector();screenControls();updateWorkingBanner();}});
  root.addEventListener('research:budget',event=>{if(snapshot){snapshot.budget=event.detail;updateInspector();screenControls();}});
  // Initialize after the status request; live processes are never assumed to survive navigation.
  let resizeTimer;new ResizeObserver(()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(!map.hidden&&snapshot){draw();geometry();renderCamera(camera.getState());}},160);}).observe(viewport);
  motion.addEventListener('change',()=>{if(motion.matches&&camera.transition){const state=camera.getState();camera.cancel();if(state.transitionType==='focus'&&positions.has(state.focusNodeId))camera.focus(state.focusNodeId);else camera.restoreState(state);}renderCamera(camera.getState());});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearFlight();camera.cancel();}else renderCamera(camera.getState());});
  showView(view);
})();
