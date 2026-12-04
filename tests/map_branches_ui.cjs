// Real local PHP actions with synthetic provider replies; no billed AI calls.
const {chromium}=require('playwright'),fs=require('fs'),os=require('os'),path=require('path'),net=require('net');const {spawn,spawnSync}=require('child_process');
(async()=>{
 const root=path.resolve(__dirname,'..'),php=process.env.PHP_BINARY||'php',tmp=fs.mkdtempSync(path.join(os.tmpdir(),'aicontrol-living-')),home=path.join(tmp,'private');
 const env={...process.env,AICONTROL_PRIVATE_DIR:home,AICONTROL_LOCAL_DEV:'1',AICONTROL_PIN_VERIFIED:'1',AICONTROL_PIN_REFRESH:'1',AICONTROL_OPENAI_API_KEY:'synthetic-only',AICONTROL_RESEARCH_HOURLY_LIMIT:'30'};
 const setup=spawnSync(php,['bin/setup.php','--access-mode=local','--private-dir='+home,'--public-root='+root],{cwd:root,env,encoding:'utf8'});if(setup.status)throw Error(setup.stderr);
 const seed=spawnSync(php,['-r',`require 'src/Vault.php';require 'src/AgentRunner.php';require 'src/Research.php';$r=new \\AIcontrol\\Research(getenv('AICONTROL_PRIVATE_DIR'));$r->create('Living map fixture','How might repair expand our options?');`],{cwd:root,env,encoding:'utf8'});if(seed.status)throw Error(seed.stderr);
 const port=await new Promise(r=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});const url=`http://127.0.0.1:${port}/loader.php`;
 const server=spawn(php,['-S',`127.0.0.1:${port}`,'tests/fixtures/exploration_router.php'],{cwd:root,env,stdio:'ignore'});let browser;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||['/usr/bin/google-chrome','/usr/bin/chromium'].find(fs.existsSync),args:['--no-sandbox']});const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    window.SpeechRecognition=undefined;
    window.webkitSpeechRecognition=class {
      start(){window.currentDictation=this;this.onstart?.();}
      stop(){this.stopping=true;}
      abort(){this.aborted=true;this.onend?.();}
      transcript(text,isFinal=true){this.onresult?.({resultIndex:0,results:[{0:{transcript:text},isFinal}]});}
    };
  });
  await page.goto(url+'?view=research&project=1');await page.getByRole('button',{name:'Start research',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[data-investigation]')?.dataset.phase==='exploring');
  const list=page.locator('[data-branch-list]'),rows=list.locator('[data-branch-id]');await rows.first().waitFor();if(await rows.count()!==2)throw Error('Concept branches missing');
  const overlayLayout=()=>page.evaluate(()=>{
    const map=document.querySelector('[data-mindmap]'), canvas=map.querySelector('[data-map-viewport]');
    const branches=map.querySelector('[data-branch-browser]'), reader=map.querySelector('[data-map-inspector]');
    const {width,height}=canvas.getBoundingClientRect();
    const translucent=panel=>getComputedStyle(panel).backgroundColor.startsWith('rgba(');
    return {width,height,windowWidth:innerWidth,readerWidth:reader.offsetWidth,readerHeight:reader.offsetHeight,
      branchWidth:branches.offsetWidth,canvasVisible:canvas.checkVisibility({visibilityProperty:true}),
      translucent:translucent(branches)&&translucent(reader)};
  });
  const a=await rows.nth(0).getAttribute('data-branch-id'),b=await rows.nth(1).getAttribute('data-branch-id');
  const possible=id=>list.locator(`[data-branch-questions="${id}"]`);
  await possible(a).waitFor({state:'visible'});
  if(await possible(a).textContent()!=='Which outcome would change the decision?'||
    await possible(a).evaluate(n=>n.tagName!=='P'))throw Error('A branch question is hidden behind a disclosure');
  await rows.nth(0).click();await page.locator('[data-map-inspector]').waitFor({state:'visible'});if(await page.locator('[data-map-advanced]').evaluate(n=>n.open))throw Error('Advanced controls crowded the reading window');
  const desktop=await overlayLayout();
  if(!desktop.translucent||desktop.width!==desktop.windowWidth||desktop.branchWidth>300||
    desktop.readerWidth>460||desktop.width-desktop.readerWidth-desktop.branchWidth<desktop.width*.46)
    throw Error('Desktop panels obscure too much of the canvas');
  const emptyMapPoint=()=>page.locator('.map-viewport').evaluate(viewport=>{const r=viewport.getBoundingClientRect();for(const x of [.08,.2,.4,.6])for(const y of [.2,.6,.8]){const point={x:r.left+r.width*x,y:r.top+r.height*y},target=document.elementFromPoint(point.x,point.y);if(target&&viewport.contains(target)&&!target.closest('[data-map-node],button,input,label,a'))return point;}throw Error('No exposed map background');});
  let point=await emptyMapPoint();await page.mouse.move(point.x,point.y);await page.mouse.down();await page.mouse.move(point.x+35,point.y+12,{steps:5});await page.mouse.up();if(!await page.locator('[data-map-inspector]').isVisible())throw Error('Orbit drag dismissed the concept reader');
  point=await emptyMapPoint();await page.mouse.click(point.x,point.y);await page.locator('[data-map-inspector]').waitFor({state:'hidden'});
  await page.getByRole('button',{name:'Map controls',exact:true}).click();point=await emptyMapPoint();await page.mouse.click(point.x,point.y);await page.locator('#map-controls-tray').waitFor({state:'hidden'});
  await page.locator(`[data-map-node="${a}"] .map-node-button`).click();await page.locator('[data-map-inspector]').waitFor({state:'visible'});
  const composerQuestion=page.getByLabel('Your question',{exact:true});
  const dictate=page.getByRole('button',{name:'Dictate question',exact:true});
  const sendQuestion=page.getByRole('button',{name:'Ask about this concept',exact:true});
  let chatRequests=0;page.on('request',request=>{if((request.postData()||'').includes('research_concept_chat'))chatRequests++;});
  await page.setViewportSize({width:390,height:844});
  const reader=page.locator('[data-map-inspector]');
  await reader.evaluate(el=>el.scrollTop=0);
  const initialPageScroll=await page.evaluate(()=>window.scrollY);
  await page.locator('[data-concept-chat-toggle]').click();
  if(!await composerQuestion.evaluate(input=>{
    const reader=input.closest('[data-map-inspector]'),bar=reader.querySelector('.map-reader-bar').getBoundingClientRect(),bounds=input.getBoundingClientRect();
    return reader.scrollTop>0&&document.activeElement===input&&bounds.top>=bar.bottom-1&&bounds.bottom<=reader.getBoundingClientRect().bottom+1;
  })||await page.evaluate(()=>window.scrollY)!==initialPageScroll)throw Error('Opening Chat did not reveal and focus its composer inside the mobile reader');
  await composerQuestion.fill('FIRST-BRANCH-QUESTION:');
  await dictate.click();
  await page.evaluate(()=>window.currentDictation.transcript('unfinished',false));
  if(await composerQuestion.inputValue()!=='FIRST-BRANCH-QUESTION:'||!await sendQuestion.isDisabled())throw Error('Dictation applied interim text or allowed an early send');
  await dictate.click();
  await page.evaluate(()=>{
    if(!window.currentDictation.stopping)throw Error('Microphone toggle did not stop recognition');
    window.currentDictation.transcript('explain this idea simply.');
    window.currentDictation.onend();
  });
  if(await composerQuestion.inputValue()!=='FIRST-BRANCH-QUESTION: explain this idea simply.'||chatRequests!==0||await dictate.getAttribute('aria-pressed')!=='false')throw Error('Dictation lost typed text or sent a question');
  await dictate.click();
  await page.evaluate(()=>window.currentDictation.onerror({error:'not-allowed'}));
  await page.getByText(/Allow microphone access in your browser/).waitFor();
  if(await composerQuestion.inputValue()!=='FIRST-BRANCH-QUESTION: explain this idea simply.')throw Error('Denied microphone permission lost the draft');
  await page.setViewportSize({width:1440,height:1000});
  await page.getByRole('button',{name:'Ask about this concept',exact:true}).click();await page.locator('.map-conversation-turn').getByText(/Synthetic concept reply/).waitFor();
  const thread=page.locator('.map-conversation-thread');
  await thread.evaluate(node=>node.style.maxHeight='60px');
  await page.locator('[data-concept-chat-toggle]').click();await page.locator('[data-concept-chat-toggle]').click();
  const atBottom=node=>node.scrollHeight>node.clientHeight&&node.scrollHeight-node.scrollTop-node.clientHeight<2;
  if(!await thread.evaluate(atBottom))throw Error('Opening chat did not scroll to the latest reply');
  await page.getByLabel('Your question',{exact:true}).fill('What travel condition should we test?');
  await page.getByRole('button',{name:'Ask about this concept',exact:true}).click();
  await page.locator('.map-conversation-turn').nth(1).getByText(/Synthetic concept reply/).waitFor();
  if(!await thread.evaluate(atBottom))throw Error('The chat did not follow a new reply');
  await page.getByText('What we learned in chat',{exact:true}).click();
  await page.getByRole('button',{name:'You · View exchange',exact:true}).click();
  if(!await thread.locator('[data-chat-turn]').last().evaluate(turn=>turn===document.activeElement))throw Error('Summary source did not focus its exchange');
  await page.getByRole('button',{name:'Edit summary'}).click();await page.getByLabel('Point 1').fill('Compare fuel costs on the same rural route.');
  const editResponse=page.waitForResponse(response=>(response.request().postData()||'').includes('research_edit_chat_summary'),{timeout:6000});
  await page.getByRole('button',{name:'Save summary'}).click();
  const edited=await editResponse;if(!edited.ok())throw Error('Summary edit was rejected: '+(await edited.text()));
  await page.locator('.map-chat-summary li').filter({hasText:'Compare fuel costs on the same rural route.'}).waitFor();
  if(!await page.getByLabel('Use chat summary').isChecked())throw Error('Expansion did not offer to include the saved summary');
  await dictate.click();await page.locator('[data-branch-back]').click();await rows.nth(1).click();
  await page.evaluate(()=>{
    if(!window.currentDictation.aborted)throw Error('Closing the reader left dictation active');
    window.currentDictation.transcript('LATE DICTATION');
  });
  if((await page.locator('.map-conversation-thread').innerText()).includes('FIRST-BRANCH-QUESTION')||await composerQuestion.inputValue())throw Error('Thread or late dictation leaked across concepts');
  await page.getByLabel('Your question',{exact:true}).fill('Draft for second concept');await page.locator('[data-branch-back]').click();await rows.nth(0).click();if(!(await page.locator('.map-conversation-thread').innerText()).includes('FIRST-BRANCH-QUESTION'))throw Error('Saved thread lost');
  const previousIdea=page.getByRole('button',{name:'Previous idea',exact:true});
  const nextIdea=page.getByRole('button',{name:'Next idea',exact:true});
  if(!await previousIdea.isDisabled())throw Error('Previous is available before the first idea');
  await nextIdea.click();
  if(await page.getByLabel('Your question',{exact:true}).inputValue()!=='Draft for second concept'||await page.getByLabel('Use chat summary').isVisible())throw Error('Next idea lost its draft or showed another branch’s summary');
  if(!await nextIdea.isDisabled())throw Error('Next is available after the last idea');
  await previousIdea.click();
  if(!await page.getByLabel('Use chat summary').isVisible())throw Error('Previous idea did not restore its chat summary');
  await page.locator('[data-branch-back]').click();await rows.nth(1).click();if(await page.getByLabel('Your question',{exact:true}).inputValue()!=='Draft for second concept')throw Error('Switching lost draft');
  await page.locator('[data-branch-back]').click();await page.getByLabel('Search branches',{exact:true}).fill('no-such-concept');if(await rows.count())throw Error('Search did not filter');await page.getByLabel('Search branches',{exact:true}).fill('');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await rows.nth(0).click();
  await page.waitForFunction(()=>!document.querySelector('[data-mindmap]').camera.getState().transitioning);
  await page.evaluate(parentId=>{
    const world=document.querySelector('[data-map-world]');
    const parent=world.querySelector(`[data-map-node="${parentId}"]`);
    const existingStars=[...world.querySelectorAll('[data-map-node]')].map(node=>[node,node.style.left,node.style.top,node.dataset.worldZ]);
    const existingLinks=[...world.querySelectorAll('[data-link-kind]')];
    window.branchMotion=new Promise(resolve=>{
      const observer=new MutationObserver(()=>{
        const star=world.querySelector('[data-map-arriving=true]');
        if(!star)return;
        observer.disconnect();
        const centre=node=>{const r=node.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];};
        const first=centre(star),origin=centre(parent);
        const initialOpacity=Number(star.style.opacity);
        let visibleFrames=0;
        const sample=()=>{
          if(star.dataset.mapArriving){if(Number(star.style.opacity)>.1)visibleFrames++;requestAnimationFrame(sample);return;}
          const last=centre(star);
          resolve({initialOpacity,fromParent:Math.hypot(first[0]-origin[0],first[1]-origin[1])<5,
            travelled:Math.hypot(last[0]-first[0],last[1]-first[1]),visibleFrames,
            existingStarsStable:existingStars.every(([node,x,y,z])=>node.isConnected&&node.style.left===x&&node.style.top===y&&node.dataset.worldZ===z),
            existingLinksStable:existingLinks.every(link=>link.isConnected)});
        };
        requestAnimationFrame(sample);
      });
      observer.observe(world,{subtree:true,attributes:true,attributeFilter:['data-map-arriving']});
    });
  },a);
  await page.getByLabel('Use chat summary').uncheck();
  const optedOut=page.waitForRequest(request=>(request.postData()||'').includes('research_expand_pathway'));
  await page.getByRole('button',{name:'Expand this pathway',exact:true}).click();
  if(!/name="use_chat_summary"\r\n\r\n0\r\n/.test((await optedOut).postData()))throw Error('Unchecked chat summary was sent to expansion');
  await page.waitForFunction(()=>document.querySelectorAll('[data-branch-id]').length>2);
  const motion=await page.evaluate(()=>Promise.race([window.branchMotion,new Promise((_,reject)=>setTimeout(()=>reject(Error('Growth never transitioned')),5000))]));
  if(motion.initialOpacity>=.2||!motion.fromParent||motion.travelled<15||motion.visibleFrames<3||!motion.existingStarsStable||!motion.existingLinksStable)
    throw Error('New idea did not unfold smoothly from its parent '+JSON.stringify(motion));
  await page.emulateMedia({reducedMotion:'reduce'});
  const child=await list.locator(`[data-branch-id="${a}"]`).evaluate(button=>button.parentElement.querySelector(':scope > ul > li > button')?.dataset.branchId);if(!child)throw Error('Growth was appended outside its parent branch');
  const placement=await possible(a).evaluate(n=>({last:n.parentElement.lastElementChild===n,previous:n.previousElementSibling.tagName}));
  if(!placement.last||placement.previous!=='UL')throw Error('Branch question placement changed '+JSON.stringify(placement));
  if(!/How would .* repair training change the parent idea/i.test(await possible(a).textContent()))throw Error('The parent question did not update with growth');
  const bInitial=await possible(b).innerText();
  if(!bInitial.endsWith('?'))throw Error('Sibling branch has no visible question');
  let order=await rows.evaluateAll(buttons=>buttons.map(b=>b.dataset.branchId));if(order.indexOf(child)>order.indexOf(b))throw Error('New child appeared after an unrelated root');
  const childStar=page.locator(`[data-map-node="${child}"]`);
  const collapse=page.getByRole('button',{name:'Collapse pathway',exact:true});
  const restore=page.getByRole('button',{name:'Expand pathway',exact:true});
  await collapse.waitFor({state:'visible'});
  if(await collapse.isDisabled()||!await childStar.count())throw Error('Non-leaf pathway toggle is unavailable');
  const coordinates=await childStar.evaluate(n=>[n.style.left,n.style.top,n.dataset.worldZ]);
  await collapse.click();await restore.waitFor({state:'visible'});
  if(await restore.getAttribute('aria-expanded')!=='false'||await childStar.count()||!await list.locator(`[data-branch-id="${child}"]`).count())throw Error('Collapse did not hide the descendant in the canvas while retaining the saved idea');
  // Reopening the selected parent reader must retain its collapsed state.
  await page.locator('[data-branch-back]').click();await list.locator(`[data-branch-id="${a}"]`).click();
  if(await restore.isDisabled()||await childStar.count())throw Error('Selected parent lost its collapsed state');
  await restore.click();await collapse.waitFor({state:'visible'});
  if(await collapse.getAttribute('aria-expanded')!=='true'||JSON.stringify(await childStar.evaluate(n=>[n.style.left,n.style.top,n.dataset.worldZ]))!==JSON.stringify(coordinates))throw Error('Expanding moved the saved descendant or left it collapsed');
  await collapse.click();
  await list.locator(`[data-branch-id="${child}"]`).click();
  if(await page.locator('[data-map-toggle-branch]').isVisible())throw Error('Leaf offered a toggle with no descendants');
  await page.getByRole('button',{name:'Expand this pathway',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('[data-branch-id]').length>3);
  if(!await childStar.count())throw Error('Selecting a hidden descendant did not open its ancestry');
  const grandchild=await list.locator(`[data-branch-id="${child}"]`).evaluate(button=>button.parentElement.querySelector(':scope > ul > li > button')?.dataset.branchId);if(!grandchild)throw Error('Second-level growth did not nest');
  const expectSelected=async id=>{
    if(await list.locator('[aria-current=true]').getAttribute('data-branch-id')!==id)throw Error('Arrow did not select the adjacent idea in branch order');
  };
  await list.locator(`[data-branch-id="${a}"]`).click();
  await nextIdea.click();await expectSelected(child);
  await nextIdea.click();await expectSelected(grandchild);
  await nextIdea.click();await expectSelected(b);
  await previousIdea.click();await expectSelected(grandchild);
  const trail=page.getByRole('navigation',{name:'Research pathway'});
  if(await trail.getByRole('listitem').count()!==4)throw Error('Pathway missed a saved ancestor');
  await page.getByText('This tests one specific mechanism in its parent.',{exact:true}).waitFor();
  if(await possible(grandchild).textContent()!=='Would this mechanism change the outcome?')throw Error('Descendant question is missing');
  await page.getByText('Idea tags',{exact:true}).click();
  await page.getByText('parts availability',{exact:true}).waitFor();
  await page.locator('.map-path-note summary').click();
  const note='Compare failure modes before selecting a pilot.';
  await page.getByLabel('Why keep this branch?').fill(note);
  await page.getByRole('button',{name:'Save note'}).click();
  await page.locator('.map-path-note p').filter({hasText:note}).waitFor();
  await trail.getByRole('button',{name:'Research brief'}).click();
  if(await trail.count())throw Error('Research brief navigation stayed on a branch');
  await page.reload();
  await list.locator(`[data-branch-id="${grandchild}"]`).click();
  await page.locator('.map-path-note summary').click();
  if(await page.getByLabel('Why keep this branch?').inputValue()!==note)throw Error('Pathway note did not survive reload');
  const parentTitle=await list.locator(`[data-branch-id="${child}"]`).getAttribute('aria-label');
  await trail.getByRole('button',{name:parentTitle,exact:true}).click();
  if(await trail.getByRole('listitem').count()!==3)throw Error('Breadcrumb did not select its saved ancestor');
  await page.locator('[data-branch-back]').click();const grandTitle=await list.locator(`[data-branch-id="${grandchild}"]`).getAttribute('aria-label');await page.getByLabel('Search branches',{exact:true}).fill(grandTitle);
  if(await rows.count()!==3||!await list.locator(`[data-branch-id="${a}"]`).count()||!await list.locator(`[data-branch-id="${child}"]`).count())throw Error('Search lost the matching idea’s ancestry');
  await page.getByLabel('Search branches',{exact:true}).fill('');await list.locator(`[data-branch-id="${b}"]`).click();await page.getByRole('button',{name:'Expand this pathway',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('[data-branch-id]').length>4);
  if(!await list.locator(`[data-branch-id="${b}"]`).evaluate(button=>button.parentElement.querySelector(':scope > ul > li > button')!==null))throw Error('Growth on the second root joined the wrong family');
  const csrf=await page.locator('input[name=csrf]').first().inputValue();const run=await page.locator('[data-investigation]').getAttribute('data-run-id');
  let response=await page.request.post(url+'?research_api=1',{form:{csrf:'invalid',action:'research_concept_chat',run_id:run,node_id:a,question:'Should fail'}});if(response.status()!==403)throw Error('Chat bypassed CSRF');
  response=await page.request.post(url+'?research_api=1',{form:{csrf,action:'research_concept_chat',run_id:run,node_id:'999999',question:'Should fail'}});if(response.status()!==422)throw Error('Chat accepted another node');
  if((await page.request.post(url+'?research_api=1',{form:{csrf:'invalid',action:'research_index_ideas',run_id:run}})).status()!==403)throw Error('Embedding index bypassed CSRF');
  const positions=()=>page.locator('[data-map-node]').evaluateAll(cards=>Object.fromEntries(cards.map(card=>[card.dataset.mapNode,[card.style.left,card.style.top,card.dataset.worldZ]])));
  const structure=await positions();
  await page.getByRole('button',{name:'Map controls',exact:true}).click();
  await page.getByText('Ideas by meaning',{exact:true}).click();
  await page.getByRole('button',{name:'Index ideas with OpenAI'}).click();
  await page.getByText('5 of 5 ideas indexed.',{exact:false}).waitFor();
  if(!await page.locator('[data-link-kind="semantic_similarity"]').count()||!await page.locator('[data-outlier="true"]').count())throw Error('The real map did not get the similarity links and outlier');
  if(JSON.stringify(await positions())===JSON.stringify(structure))throw Error('Grouping did not move any related ideas or outliers');
  const group=page.getByRole('button',{name:'Group related ideas'});
  await group.click();
  if(await group.getAttribute('aria-pressed')!=='false'||JSON.stringify(await positions())!==JSON.stringify(structure))throw Error('Returning to branch layout did not restore saved coordinates');
  await group.click();
  await page.getByRole('button',{name:'Turn off indexing'}).click();
  await page.getByText('Idea indexing is off for this project.',{exact:true}).waitFor();
  await page.reload();await list.locator(`[data-branch-id="${a}"]`).waitFor();await list.locator(`[data-branch-id="${a}"]`).click();await page.locator('[data-concept-chat-toggle]').click();await page.locator('.map-conversation-turn').getByText(/FIRST-BRANCH-QUESTION/).waitFor();
  const pinFixture='734219';let locked=true,logins=0;
  const pinRoute=async route=>{
    if(route.request().method()!=='POST')return route.continue();
    const correct=(route.request().postData()||'').includes(pinFixture);
    if(correct)locked=false;logins++;
    await route.fulfill({status:correct?200:401,json:correct?{signed_in:true}:{pin_required:true,pin_csrf:'fixture-token',error:'Incorrect PIN.'}});
  };
  const progressRoute=route=>locked&&route.request().postData()?.includes('research_status')
    ? route.fulfill({status:401,json:{pin_required:true,pin_csrf:'fixture-token'}}):route.continue();
  const draft=page.getByLabel('Your question',{exact:true});await draft.fill('Keep this unsent draft.');
  await page.evaluate(()=>{window.expiryDocument=document.querySelector('[data-investigation]');});
  const mapUrl=page.url();
  await page.route('**/loader.php?pin_api=1',pinRoute);
  await page.route('**/loader.php?view=research&research_api=1',progressRoute);
  const pinDialog=page.getByRole('dialog',{name:'Your session expired',exact:true});
  await pinDialog.waitFor();await pinDialog.getByLabel('PIN',{exact:true}).fill('000000');
  await pinDialog.getByRole('button',{name:'Sign in',exact:true}).click();await pinDialog.getByText('Incorrect PIN.',{exact:true}).waitFor();
  await pinDialog.getByLabel('PIN',{exact:true}).fill(pinFixture);await pinDialog.getByRole('button',{name:'Sign in',exact:true}).click();await pinDialog.waitFor({state:'hidden'});
  if(logins!==2||await draft.inputValue()!=='Keep this unsent draft.'||page.url()!==mapUrl||
    !await page.evaluate(()=>window.expiryDocument===document.querySelector('[data-investigation]')))
    throw Error('PIN sign-in replaced the map or lost the draft');
  await page.unroute('**/loader.php?pin_api=1',pinRoute);await page.unroute('**/loader.php?view=research&research_api=1',progressRoute);
  const audit=async()=>{await page.waitForTimeout(500);await page.evaluate(require('axe-core').source);const issues=await page.evaluate(async()=>(await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})));if(issues.length)throw Error(JSON.stringify(issues));};
  await audit();fs.mkdirSync(path.join(root,'test-artifacts'),{recursive:true});await page.screenshot({path:path.join(root,'test-artifacts','ui-branch-reading-chat-desktop.png')});
  await page.locator('[data-branch-back]').click();await page.screenshot({path:path.join(root,'test-artifacts','ui-branch-list-desktop.png')});
  await page.setViewportSize({width:390,height:844});await audit();await list.locator(`[data-branch-id="${a}"]`).click();await audit();const mobile=await overlayLayout();
  if(!mobile.canvasVisible||!mobile.translucent||mobile.width!==mobile.windowWidth||mobile.readerHeight>mobile.height/2)
    throw Error('Mobile reader obscures too much of the canvas');
  const labels=await page.evaluate(focus=>{
    const map=document.querySelector('[data-mindmap]'),camera=map.camera;
    const root=map.querySelector('[data-map-node=root]'),title=node=>node.querySelector('.map-node-title');
    const focused=map.querySelector(`[data-map-node="${focus}"]`);
    const original=camera.positions.get('root');
    const {width,height}=camera.viewport;
    const isVisible=node=>getComputedStyle(title(node)).visibility==='visible';
    const placeRoot=(dx,dy)=>{
      const marker=camera.screenToWorld({x:width/2+dx,y:height/2+dy});
      camera.positions.set('root',{...original,x:marker.x-original.w/2,y:marker.y-original.h/2,z:marker.z});
      camera.focus(focus,{animate:false});
    };
    // Put a real ancestor inside the focused title's space, then move it free.
    placeRoot(10,10);
    const collision={focusVisible:isVisible(focused),ancestorSuppressed:!isVisible(root),ancestorStillInScene:!root.hidden};
    placeRoot(-5,-110);
    const released=isVisible(root);
    camera.panBy(14-width/2,0);
    const nearEdge=title(focused).getBoundingClientRect();
    const edgeFits=isVisible(focused)&&nearEdge.left>=0&&nearEdge.right<=width;
    camera.positions.set('root',original);
    camera.focus(focus,{animate:false});
    return {...collision,released,edgeFits};
  },a);
  if(!Object.values(labels).every(Boolean))throw Error('Phone labels did not resolve a collision or fit the canvas '+JSON.stringify(labels));
  await page.screenshot({path:path.join(root,'test-artifacts','ui-branch-chat-mobile.png')});
  await page.getByLabel('Your question',{exact:true}).focus();await page.keyboard.press('Escape');if(!await page.locator('[data-map-inspector]').isHidden())throw Error('Escape did not return to branches');
  await page.getByRole('button',{name:'Project overview',exact:true}).click();
  const projectTitle=page.getByRole('heading',{name:'Living map fixture',exact:true});
  const openMap=page.getByRole('button',{name:'Open map',exact:true});
  if(!await projectTitle.evaluate(heading=>document.activeElement===heading)||
    !await openMap.evaluate(button=>button.getBoundingClientRect().bottom<=innerHeight))throw Error('The project overview lost focus or the map entrance is below the mobile fold');
  await page.locator('.research-brief > summary').click();
  await page.getByText('How might repair expand our options?',{exact:true}).first().waitFor();
  await audit();
  await openMap.focus();await page.keyboard.press('Enter');
  await page.getByRole('dialog',{name:'Full screen research map'}).waitFor();
  await page.getByText('Map guide',{exact:true}).click();
  await page.getByText(/Brighter stars show/).waitFor();
  await page.keyboard.press('Escape');
  if(!await page.getByRole('dialog',{name:'Full screen research map'}).isVisible()||await page.locator('#map-star-help').isVisible())
    throw Error('Escape closed the map instead of its guide');
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('Branch view overflows mobile');if(errors.length)throw Error(errors.join('\n'));
  console.log('PASS: branch navigation, chat summary, mobile composer scrolling, dictation draft and microphone cleanup, in-place PIN renewal, growth, grouping, and desktop/mobile axe (synthetic provider and browser fixtures)');
 }finally{if(browser)await browser.close();server.kill();await new Promise(r=>server.exitCode!==null?r():server.once('exit',r));fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
