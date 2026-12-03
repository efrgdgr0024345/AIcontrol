// UI test fixtures contain synthetic data only. No provider or GitHub calls.
const {chromium}=require('playwright');
const fs=require('fs'),os=require('os'),path=require('path'),crypto=require('crypto');
const {spawn,spawnSync}=require('child_process');
(async()=>{
 const root=path.resolve(__dirname,'..'),php=process.env.PHP_BINARY||'php';
 const artifacts=process.env.UI_ARTIFACT_DIR||path.join(root,'test-artifacts');fs.mkdirSync(artifacts,{recursive:true});
 const net=require('net');const freePort=()=>new Promise(resolve=>{const server=net.createServer();server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(()=>resolve(port));});});
 const pinPort=await freePort(),appPort=await freePort(),pinUrl=`http://127.0.0.1:${pinPort}`,appUrl=`http://127.0.0.1:${appPort}`;
 const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'aicontrol-ui-'));
 const privateDir=path.join(temporary,'private'),publicDir=path.join(temporary,'public'),sessions=path.join(temporary,'sessions');
 fs.mkdirSync(publicDir);fs.mkdirSync(sessions,{mode:0o700});fs.copyFileSync(path.join(root,'loader.php'),path.join(publicDir,'loader.php'));
 const setup=spawnSync(php,['bin/setup.php','--access-mode=local',`--private-dir=${privateDir}`,`--public-root=${root}`],{cwd:root,encoding:'utf8'});
 if(setup.status!==0)throw new Error(setup.stderr);
 const first=spawn(php,['-d',`session.save_path=${sessions}`,'-S',`127.0.0.1:${pinPort}`,'-t',publicDir],{env:{...process.env,AICONTROL_OPENAI_API_KEY:'',AICONTROL_LOCAL_DEV:'1'},stdio:'ignore'});
 const second=spawn(php,['-S',`127.0.0.1:${appPort}`,'bin/dev-router.php'],{cwd:root,env:{...process.env,AICONTROL_OPENAI_API_KEY:'',AICONTROL_LOCAL_DEV:'1',AICONTROL_PRIVATE_DIR:privateDir,AICONTROL_PIN_VERIFIED:'1',AICONTROL_UPDATE_STATUS_URL:'/loader.php?update_api=status'},stdio:'ignore'});
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||['/usr/bin/google-chrome','/usr/bin/chromium'].find(file=>fs.existsSync(file)),headless:true,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[],accessibility=[],auditedViews=[];let expectedFocusErrors=0;
  const openMapControls=async()=>{const handle=page.locator('[data-map-controls]');if(await handle.getAttribute('aria-expanded')!=='true')await handle.click();};
  const showSources=async()=>{await openMapControls();await page.locator('[data-map-filter=source]').click();};
  let updateFixture={state:'up_to_date',installed_sha:'a'.repeat(40),latest_sha:'a'.repeat(40),checked_at:Math.floor(Date.now()/1000)};
  await page.route('**/loader.php?update_api=status*',route=>route.fulfill({contentType:'application/json',body:JSON.stringify(updateFixture)}));
  await page.route('**/loader.php?asset=*', route=>route.abort());
  page.on('request',request=>{const url=new URL(request.url());if(['http:','https:'].includes(url.protocol)&&!['127.0.0.1','localhost'].includes(url.hostname))errors.push('Unexpected external UI request: '+url.hostname);});
  const audit=async(name)=>{await page.waitForFunction(()=>document.getAnimations().every(animation=>animation.playState!=='running'||animation.effect.getComputedTiming().iterations===Infinity));auditedViews.push(name);await page.evaluate(require('axe-core').source);const result=await page.evaluate(async()=>await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}}));for(const violation of result.violations)accessibility.push({page:name,id:violation.id,impact:violation.impact,nodes:violation.nodes.map(node=>({target:node.target,summary:node.failureSummary}))});};
  page.on('pageerror',error=>{errors.push(error.message);console.error('Browser script error:',error.stack||error.message);});
  page.on('console',message=>{if(message.type()==='error'&&expectedFocusErrors>0&&message.text().includes('status of 409')){expectedFocusErrors--;return;}if(message.type()==='error'&& !message.text().includes('favicon')&&!message.text().includes('status of 401')) errors.push(message.text());});
  await page.goto(pinUrl+'/loader.php');
  await page.screenshot({path:path.join(artifacts,'ui-pin-desktop.png'),fullPage:true});await audit('PIN setup');
  await page.setViewportSize({width:390,height:844});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw new Error('PIN screen overflows');await page.screenshot({path:path.join(artifacts,'ui-pin-mobile.png'),fullPage:true});await page.setViewportSize({width:1440,height:1000});
  const pin=String(crypto.randomInt(100000,999999));
  await page.getByLabel('PIN',{exact:true}).fill(pin);await page.getByLabel('Confirm PIN',{exact:true}).fill(pin);
  await page.getByRole('button',{name:'Set PIN',exact:true}).click();
  await page.getByRole('link',{name:'Continue to sign in',exact:true}).click();
  await page.getByLabel('PIN',{exact:true}).fill('000000');await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.getByRole('alert').filter({hasText:'Incorrect PIN'}).waitFor();await audit('PIN login error');
  await page.getByLabel('PIN',{exact:true}).fill(pin);await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.getByRole('button',{name:'Check GitHub',exact:true}).waitFor();
  await page.screenshot({path:path.join(artifacts,'ui-installer-desktop.png'),fullPage:true});await audit('Installer');
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(artifacts,'ui-installer-mobile.png'),fullPage:true});
  await page.setViewportSize({width:1440,height:1000});await page.goto(appUrl+'/loader.php');if(await page.locator('link[rel=stylesheet],script[src]').count())throw new Error('Workspace still depends on separate assets');if(await page.locator('.app-sidebar').evaluate(element=>getComputedStyle(element).position)!=='fixed')throw new Error('Embedded workspace CSS missing');await page.setViewportSize({width:1440,height:1000});
  await page.screenshot({path:path.join(artifacts,'ui-empty-desktop.png'),fullPage:true});
  const navigation=page.getByRole('navigation',{name:'Main navigation'});
  const expectedOrder=['Overview','Projects & tasks','Research projects','Engineering','Systems','Agent runs','Activity','Admin'];
  const rail=page.locator('.project-desk .app-sidebar');
  const favicon=await page.locator('link[rel=icon]').getAttribute('href');
  if(await rail.locator('.site-mark').getAttribute('src')!==favicon||!(await page.title()).endsWith('Project Desk'))throw Error('Project Desk lost the site icon or display name');
  const railWidth=()=>rail.evaluate(element=>element.getBoundingClientRect().width);
  const mainLeft=()=>page.locator('.app-main').evaluate(element=>element.getBoundingClientRect().left);
  const collapsedLeft=await mainLeft();
  if(JSON.stringify(await navigation.getByRole('link').allTextContents())!==JSON.stringify(expectedOrder)||await railWidth()>70)throw Error('Icon rail does not start collapsed');
  await navigation.getByRole('link',{name:'Projects & tasks',exact:true}).hover();
  await page.waitForFunction(()=>document.querySelector('.app-sidebar').getBoundingClientRect().width>=230);
  await page.locator('summary[aria-label="Projects & tasks sublist"]').click();
  const taskLink=navigation.getByRole('link',{name:'Task proposals',exact:true});
  await taskLink.waitFor({state:'visible'});
  if(await taskLink.getAttribute('href')!=='/loader.php?view=projects#task-list'||await mainLeft()!==collapsedLeft)throw Error('Inline navigation shifted the workspace or lost the task anchor');
  await page.locator('summary[aria-label="Admin sublist"]').click();
  const lock=navigation.locator('.sidebar-admin').getByRole('link',{name:'Lock panel',exact:true});
  if(await lock.getAttribute('href')!=='/loader.php?pin=manage')throw Error('Admin group lost its PIN lock action');
  await page.mouse.move(700,50);
  await page.waitForFunction(()=>document.querySelector('.app-sidebar').getBoundingClientRect().width<=70);
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Menu',exact:true}).click();
  if(!await lock.isVisible()||await page.getByRole('link',{name:'Lock panel',exact:true}).count()!==1)throw Error('Mobile menu lost or duplicated the Admin lock');
  await page.keyboard.press('Escape');
  if(await rail.isVisible())throw Error('Escape did not close the touch menu');
  await page.setViewportSize({width:1440,height:1000});
  await page.reload();
  await page.keyboard.press('Tab');if(await page.evaluate(()=>document.activeElement.textContent.trim())!=='Skip to content')throw new Error('Skip link is not keyboard accessible');await page.keyboard.press('Enter');
  await page.getByRole('link',{name:'Projects & tasks',exact:true}).click();
  for(const [name,brief] of [['AIcontrol launch','Build a useful control panel, then verify the installation and first task workflow.'],['Client website','Refresh the website structure and make the first-time experience clearer.'],['Reporting toolkit','Define a simple reporting workflow with observable, reviewable results.']]){
   await page.getByLabel('Name',{exact:true}).fill(name);await page.getByLabel('Brief and intended outcome').fill(brief);await page.getByRole('button',{name:'Create project',exact:true}).click();
  }
  for(const [project,title,criteria] of [['AIcontrol launch','Review the installation experience','Verify PIN setup, automatic settings and a clear checked-release installation.'],['Client website','Draft the homepage structure','Propose a concise page structure. List what needs client confirmation.'],['Reporting toolkit','Define reporting acceptance criteria','Describe the inputs, expected result and a repeatable validation method.']]){
   await page.getByLabel('Project',{exact:true}).selectOption({label:project});await page.getByLabel('Task',{exact:true}).fill(title);await page.getByLabel('Acceptance criteria').fill(criteria);await page.getByRole('button',{name:'Save proposal',exact:true}).click();
  }
  const seed=spawnSync(php,['-r',`require 'src/PanelStore.php'; $store=new \\AIcontrol\\PanelStore(getenv('TEST_UI_DB')); $run=$store->startAgent(1,'ui-test-fixture'); $store->finishAgent($run['id'],'in_review',"UI test fixture only. No provider request or code execution.\\nProposed next steps:\\n1. Verify the PIN flow.\\n2. Review the checked commit.\\n3. Confirm task results remain available.");`],{env:{...process.env,TEST_UI_DB:path.join(privateDir,'panel.sqlite')},encoding:'utf8'});
  if(seed.status!==0)throw new Error(seed.stderr||seed.stdout);
  await page.getByRole('link',{name:'Admin',exact:true}).click();
  await page.getByLabel('Entry name',{exact:true}).fill('shared_guidance');
  await page.getByLabel('Entry type',{exact:true}).selectOption('note');
  await page.getByLabel('New value',{exact:true}).fill('Synthetic private guidance');
  await page.getByLabel('Share this note with AI', {exact:false}).check();
  await page.getByRole('button',{name:'Save private entry',exact:true}).click();
  await page.getByRole('heading',{name:'shared_guidance',exact:true}).waitFor({timeout:5000}).catch(async()=>{throw new Error('Admin save result: '+await page.locator('main').innerText());});
  if((await page.content()).includes('Synthetic private guidance'))throw new Error('Vault plaintext returned to browser');
  await page.getByRole('link',{name:'Research projects',exact:true}).click();
  await page.getByRole('heading',{name:'What do you want to find out?',exact:true}).waitFor();
  await audit('Research first project');
  await page.getByLabel('Working title',{exact:true}).fill('Research fixture project');
  await page.getByLabel('Research brief',{exact:true}).fill('Explore a test idea without a provider call.');
  await page.getByRole('button',{name:'Create and start research',exact:true}).click();
  await page.getByRole('heading',{name:'Research fixture project',exact:true}).waitFor();
  await page.getByRole('button',{name:'Start research',exact:true}).waitFor();
  if(!await page.getByRole('button',{name:'Start research',exact:true}).isDisabled())throw new Error('Disconnected research enabled');
  for(const [name,file] of [['Overview','overview'],['Projects & tasks','projects'],['Agent runs','runs'],['Systems','systems'],['Activity','activity'],['Admin','admin'],['Research projects','research']]){
   await page.getByRole('link',{name,exact:true}).click();
   if(await page.locator('[data-update-status-url]').count()!==(file==='admin'?1:0))throw new Error('Update status escaped Admin: '+name);
   if(await page.locator('.sidebar-note').count()||await page.locator('.app-sidebar a[href*=installer], .app-footer a[href*=installer]').count())throw new Error('Sidebar/footer clutter returned');
   await page.screenshot({path:path.join(artifacts,`ui-${file}-desktop.png`),fullPage:true});await audit(name);
  }
  await page.getByRole('link',{name:'Projects & tasks',exact:true}).click();
  await page.getByRole('textbox',{name:'Search projects and tasks'}).fill('homepage');await page.getByRole('button',{name:'Search',exact:true}).click();
  await page.getByRole('heading',{name:'Draft the homepage structure',exact:true}).waitFor();
  if(await page.getByRole('heading',{name:'Review the installation experience',exact:true}).count())throw new Error('Project/task search did not filter');
  await page.getByRole('link',{name:'Clear search',exact:true}).click();
  await page.getByRole('link',{name:'Admin',exact:true}).click();
  updateFixture={state:'update_available',app_update:true,loader_update:true,installed_sha:'a'.repeat(40),latest_sha:'b'.repeat(40),release_title:'UI fixture release',checked_at:Math.floor(Date.now()/1000)};
  await page.getByRole('button',{name:'Check again',exact:true}).click();
  await page.getByText('An update is available',{exact:true}).waitFor();
  await page.getByRole('link',{name:'Review update',exact:true}).waitFor();await audit('Update available');
  const updateResults = {
    success: {event:'complete',message:'UI fixture installation completed.',summary:{loader_updated:true,changes:{added:['example.php'],changed:['app.php'],removed:[]}}},
    'loader-only': {event:'complete',message:'UI fixture loader installation completed.',summary:{loader_updated:true,changes:{added:[],changed:[],removed:[]}}},
    'up-to-date': {event:'up_to_date',message:'The workspace and loader match the checked release.'},
    failure: {event:'error',message:'UI fixture stopped safely. Prior code retained.'}
  };
  for(const [scenario, outcome] of Object.entries(updateResults)){
    const events=[{event:'progress',step:1,total:9,label:'Verify selection',detail:'UI fixture only.'},{event:'progress',step:2,total:9,label:'Verify hashes',detail:'UI fixture only.'},outcome];
    await page.route('**/loader.php?ui_test_stream='+scenario+'&stream=1',route=>route.fulfill({contentType:'application/x-ndjson',body:events.map(event=>JSON.stringify(event)).join('\n')+'\n'}));
    await page.evaluate(({url,scenario})=>{const form=document.createElement('form');form.action=url+'/loader.php?ui_test_stream='+scenario;form.method='post';form.dataset.updateInstall='';const action=document.createElement('input');action.type='hidden';action.name='action';action.value='install';form.append(action);const button=document.createElement('button');button.textContent='Test '+scenario;form.append(button);document.querySelector('main').append(form);},{url:appUrl,scenario});
    await page.getByRole('button',{name:'Test '+scenario,exact:true}).click();
    const dialog=page.getByRole('dialog');
    const heading={complete:'Update installed',up_to_date:'You’re up to date',error:'Update stopped'}[outcome.event];
    await dialog.getByRole('heading',{name:heading,exact:true}).waitFor();
    if(scenario==='failure'&&await dialog.locator('progress').getAttribute('value')==='9')throw new Error('Failed update displayed 100%');
    if(scenario==='loader-only'){
      await dialog.getByText('Loader updated and its saved hash verified.',{exact:true}).waitFor();
      await dialog.getByText('Workspace files already matched the checked release.',{exact:true}).waitFor();
    }
    if(scenario==='up-to-date'){
      if(await dialog.locator('progress').isVisible())throw new Error('Skipped update displayed installation progress');
      await dialog.getByRole('link',{name:'Open panel',exact:true}).waitFor();
    }
    await audit('Update '+scenario);await page.screenshot({path:path.join(artifacts,'ui-update-'+scenario+'.png'),fullPage:true});await page.keyboard.press('Escape');
  }
  updateFixture={state:'up_to_date',installed_sha:'a'.repeat(40),latest_sha:'a'.repeat(40),checked_at:Math.floor(Date.now()/1000)};
  await page.getByRole('button',{name:'Check again',exact:true}).click();
  await page.getByText('You’re up to date',{exact:true}).waitFor();

  await page.getByRole('link',{name:'Projects & tasks',exact:true}).click();
  await page.locator('summary').filter({hasText:'Agent run #1'}).click();
  await page.getByText('UI test fixture only.',{exact:false}).waitFor();
  for(const [name,file] of [['Overview','overview'],['Projects & tasks','projects'],['Agent runs','runs'],['Systems','systems'],['Activity','activity'],['Admin','admin'],['Research projects','research']]){
   await page.setViewportSize({width:390,height:844});
   await page.getByRole('button',{name:'Menu',exact:true}).click();
   await navigation.getByRole('link',{name,exact:true}).click();
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)){
    await page.screenshot({path:path.join(artifacts,'ui-overflow.png'),fullPage:true});
    const metrics=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,body:document.body.scrollWidth}));const bad=await page.evaluate(()=>[...document.querySelectorAll('body *')].map(element=>({tag:element.tagName,class:element.className,left:element.getBoundingClientRect().left,right:element.getBoundingClientRect().right})).filter(item=>item.right>innerWidth+1||item.left< -1).slice(0,15));
    throw new Error(`Horizontal overflow on ${name}: `+JSON.stringify({metrics,bad}));
   }
   await page.screenshot({path:path.join(artifacts,`ui-${file}-mobile.png`),fullPage:true});
  }
  await page.setViewportSize({width:1440,height:1000});
  const researchSeed=spawnSync(php,['-r',`require 'src/Vault.php'; (new \\AIcontrol\\Vault(getenv('TEST_RESEARCH_HOME')))->change('openai_api_key','key','synthetic-browser-fixture',false);`],{env:{...process.env,TEST_RESEARCH_HOME:privateDir},encoding:'utf8'});
  if(researchSeed.status!==0)throw new Error(researchSeed.stderr||researchSeed.stdout);
  let investigation={budget:{remaining:9,retry_after_seconds:0},run:{id:1,project_id:1,status:'running',phase:'dream',busy_since:null,token_input:0,token_output:0,usage_unknown:0,stop_reason:''},nodes:[],sources:[],requests:[]};
  let stepCalls=0,stopped=false,pollCalls=0,reviewMode=false,continued=false,focusedMode=false,focusedCalls=0,rigourMode=false;
  const clone=()=>JSON.parse(JSON.stringify(investigation));
  await page.route('**/loader.php?research_api=status*',route=>route.fulfill({status:403,contentType:'text/html',body:'Legacy header-based polling blocked by synthetic host'}));
  let focusReject=false;
  await page.route('**/loader.php?view=research&research_api=1',async route=>{
    const body=route.request().postData()||'';
    if(body.includes('research_status')){pollCalls++;return route.fulfill({contentType:'application/json',body:JSON.stringify(clone())});}
    if(body.includes('research_start'))return route.continue();
    if(focusReject&&body.includes('focus_node_id')){focusReject=false;expectedFocusErrors++;return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({error:'Synthetic focus conflict: another request is pending.'})});}
    if(rigourMode&&(body.includes('research_finish')||body.includes('research_rank'))){const response=await route.fetch();const result=await response.json();if(response.ok())investigation=result;return route.fulfill({response,json:result});}
    if(body.includes('research_stop')){stopped=true;investigation.run.status='interrupted';investigation.run.busy_since=null;investigation.run.usage_unknown=1;investigation.run.stop_reason='Stopped fixture; provider outcome unknown.';investigation.requests.forEach(request=>request.status='uncertain');investigation.nodes.forEach(node=>{if(node.status==='running')node.status='interrupted';});}
    else if(body.includes('research_continue')){
      const ids=[...body.matchAll(/name="claim_ids\[\]"\r?\n\r?\n(\d+)/g)].map(match=>Number(match[1]));
      if(ids.length!==1||ids[0]!==2||!body.includes('selection_explicit'))throw new Error('Review submitted incorrect claims: '+JSON.stringify(ids));
      continued=true;investigation.run.phase='plan';investigation.nodes.find(node=>node.id===9).selected=0;
    }
    else if(body.includes('research_step')){
      if(focusedMode){
        if(!body.includes('focus_node_id')||!body.includes('counter-evidence'))throw new Error('Focused map request lost context');
        focusedCalls++;investigation.nodes.push({id:45,parent_id:2,type:'search',status:'complete',title:'Focused evidence search',content:'Completed synthetic search',data_json:JSON.stringify({focus_node_id:2,note:'counter-evidence'})},{id:46,parent_id:45,type:'source',status:'complete',title:'Focused citation',content:'Synthetic citation'});
        investigation.sources.push({id:2,node_id:46,url:'https://example.com/focused-map',title:'Focused citation',extract:'Synthetic focus summary',domain:'example.com',retrieved_at:Math.floor(Date.now()/1000)});
        investigation.run.status='complete';investigation.run.phase='reconciliation';
        return route.fulfill({contentType:'application/json',body:JSON.stringify(clone())});
      }
      if(reviewMode){
        if(!continued)throw new Error('Plan started before claim approval');
        investigation.run.status='complete';investigation.run.phase='reconciliation';
        investigation.nodes.push({id:10,parent_id:2,type:'plan_step',status:'dead_end',title:'Verify local tariff savings',content:'Compare measured local tariff data'},{id:11,parent_id:10,type:'dead_end',status:'dead_end',title:'Local evidence still missing',content:'No useful source for the local tariff claim.'},{id:12,parent_id:2,type:'synthesis',status:'complete',title:'Open · claim #2',content:'Local applicability remains uncertain.',data_json:JSON.stringify({verdict:'open',source_ids:[]})});
        return route.fulfill({contentType:'application/json',body:JSON.stringify(clone())});
      }
      stepCalls++;investigation.run.busy_since=Math.floor(Date.now()/1000);investigation.requests=[{id:1,kind:'dream',status:'pending'}];
      investigation.nodes=[{id:1,parent_id:null,type:'phase',status:'running',title:'Dream',content:'Model’s prior thoughts — not yet checked.'}];
      setTimeout(()=>{if(!stopped)investigation.nodes.push({id:2,parent_id:1,type:'dream_claim',status:'complete',title:'Fixture unchecked claim',content:'Uncertainty: needs evidence.'});},600);
      await new Promise(resolve=>setTimeout(resolve,4000));
    } else if(body.includes('research_learn')){
      if(rigourMode){if(!investigation.run.evidence_frozen||!body.includes('source_ids[]'))throw new Error('Rigour Learn omitted frozen source scope');}
      if(focusedMode){const ids=[...body.matchAll(/name="source_ids\[\]"\r?\n\r?\n(\d+)/g)].map(match=>Number(match[1]));if(ids.length!==1||ids[0]!==2)throw new Error('Map Learn sent incorrect source scope');}
      investigation.nodes.push({id:8,parent_id:null,type:'learn',status:'complete',title:'Learn: compare',content:'Fixture explanation uses collected evidence only.'});
    } else return route.abort();
    await route.fulfill({contentType:'application/json',body:JSON.stringify(clone())});
  });
  await page.goto(appUrl+'/loader.php?view=research');
  if(await page.locator('.project-desk').count()||await page.locator('link[rel=icon]').getAttribute('href')!==favicon)throw Error('Research inherited the Project Desk shell or lost its favicon');
  await page.getByRole('button',{name:'Start research',exact:true}).click();
  await openMapControls();await page.getByRole('button',{name:'List',exact:true}).click();
  await page.getByRole('heading',{name:'Fixture unchecked claim',exact:true}).waitFor();
  if(pollCalls<2)throw new Error('Tree did not grow through status polling');
  await audit('Investigation growing');
  await page.getByRole('button',{name:'Map',exact:true}).click();
  await openMapControls();await page.locator('.map-screen-header').getByRole('button',{name:'Stop research',exact:true}).click();
  await openMapControls();await page.getByRole('button',{name:'List',exact:true}).click();
  await page.locator('[data-investigation][data-status=interrupted]').waitFor();
  await new Promise(resolve=>setTimeout(resolve,4200));
  if(stepCalls!==1||!stopped)throw new Error('Stop did not prevent phase continuation');
  await page.getByRole('button',{name:'Start a new investigation from this project',exact:true}).waitFor();
  await audit('Investigation interrupted');
  // Audit the least opaque sentence state deterministically, including when an
  // automatic update begins while an accessibility scan is already running.
  const sentence=page.locator('.research-idea-sentence');
  const wasPaused=await sentence.getAttribute('aria-pressed')==='true';
  if(!wasPaused)await sentence.click();
  await sentence.evaluate(n=>n.classList.add('idea-fading'));
  await audit('Idea update contrast');
  await sentence.evaluate(n=>n.classList.remove('idea-fading'));
  if(!wasPaused)await sentence.click();
  investigation.run={...investigation.run,status:'complete',phase:'reconciliation',token_input:55,token_output:120,usage_unknown:0,busy_since:null};
  investigation.nodes.push({id:3,parent_id:2,type:'plan_step',status:'dead_end',title:'Verify fixture claim',content:'No useful second source.'},{id:4,parent_id:3,type:'dead_end',status:'dead_end',title:'No usable cited source',content:'The branch remains open.'});
  investigation.nodes.push({id:5,parent_id:3,type:'search',status:'complete',title:'Evidence search',content:'Completed search'},{id:6,parent_id:5,type:'source',status:'complete',title:'Collected source fixture',content:'Provider summary'},{id:7,parent_id:2,type:'synthesis',status:'complete',title:'Open · claim #2',content:'A useful source exists, but local applicability remains uncertain.',data_json:JSON.stringify({verdict:'open',reason:'A useful source exists, but local applicability remains uncertain.',source_ids:[1]})});
  investigation.sources=[{id:1,node_id:6,url:'https://example.com/research-fixture',title:'Collected source fixture',extract:'Provider summary, not a quotation.',domain:'example.com',retrieved_at:Math.floor(Date.now()/1000)}];
  investigation.requests=[{id:1,status:'complete',kind:'dream'}];
  await page.reload();
  await showSources();await page.locator('[data-map-node="6"] .map-node-button').waitFor();
  await page.locator('[data-map-node="6"] .map-node-button').click();
  await page.getByRole('complementary',{name:'Node inspector'}).getByRole('link',{name:'https://example.com/research-fixture',exact:true}).waitFor();
  await audit('Map source inspector');
  await openMapControls();await page.getByRole('button',{name:'List',exact:true}).click();
  await page.locator('.source-catalog > summary').click();
  await page.locator('[data-research-sources]').getByRole('link',{name:'https://example.com/research-fixture',exact:true}).waitFor();
  await page.locator('[data-dream-cards]').getByRole('heading',{name:'⚑ Dead end · No usable cited source',exact:true}).waitFor();
  await audit('Investigation evidence');await page.screenshot({path:path.join(artifacts,'ui-investigate-desktop.png'),fullPage:true});
  await page.getByRole('link',{name:'Learn',exact:true}).click();
  await page.getByLabel('Learning action',{exact:true}).selectOption('compare');
  await page.getByRole('button',{name:'Learn from collected evidence',exact:true}).click();
  await page.getByRole('region',{name:'Saved learning responses',exact:true}).getByText('Fixture explanation uses collected evidence only.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Explain this caveat further',exact:true}).click();
  await audit('Research Learn result');
  await page.getByRole('link',{name:'Investigate',exact:true}).click();
  await page.setViewportSize({width:390,height:844});
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw new Error('Investigation tree overflows mobile viewport');
  await page.screenshot({path:path.join(artifacts,'ui-investigate-mobile.png'),fullPage:true});
  // Review mode must pause automatic progression and preserve checkbox state through polls.
  reviewMode=true;continued=false;stopped=false;
  const rich=(claim,confidence,uncertainty,verify,priority)=>JSON.stringify({claim,confidence,uncertainty,verify,priority});
  investigation={budget:{remaining:8,retry_after_seconds:0},run:{id:1,project_id:1,status:'running',phase:'dream_review',busy_since:null,token_input:90,token_output:210,usage_unknown:0,stop_reason:''},nodes:[
    {id:1,parent_id:null,type:'phase',status:'complete',title:'Dream',content:'Unchecked prior',data_json:JSON.stringify({competing_angles:['Self-consumption may matter more than panel size.'],least_confident:'Future export tariffs and installation cost.',background_assumptions:['A suitable unshaded roof is available.']})},
    {id:2,parent_id:1,type:'dream_claim',status:'complete',title:'Solar savings depend on local tariffs',content:'Unchecked prior',selected:1,data_json:rich('Solar savings depend on local tariffs','medium','Future export prices may change.','Compare current local tariffs and measured household use.','high')},
    {id:9,parent_id:1,type:'dream_claim',status:'complete',title:'Upfront cost may dominate payback',content:'Unchecked prior',selected:1,data_json:rich('Upfront cost may dominate payback','low','Installation cost varies by site.','Find independent installed-cost ranges.','normal')}
  ],sources:[],requests:[{id:1,kind:'dream',status:'complete'}]};
  await page.setViewportSize({width:1440,height:1000});await page.reload();
  await page.locator('[data-map-node="2"] .map-node-button').waitFor();
  await page.locator('[data-map-node="2"] .map-node-button').click();
  await page.getByRole('complementary',{name:'Node inspector'}).getByRole('heading',{name:'Solar savings depend on local tariffs',exact:true}).waitFor();
  await page.locator('[data-map-claim="9"]').uncheck();
  await new Promise(resolve=>setTimeout(resolve,1800));
  if(await page.locator('[data-map-claim="9"]').isChecked())throw new Error('Map poll lost claim selection');
  await page.getByRole('button',{name:'Select none',exact:true}).click();
  if(!await page.locator('[data-map-continue]').isDisabled())throw new Error('Map allows empty selection');
  await page.getByRole('button',{name:'Select all',exact:true}).click();
  await page.getByRole('button',{name:'Close details',exact:true}).click();await page.locator('[data-map-node="2"] .map-node-button').focus();await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(()=>document.querySelector('[data-map-node="root"] .map-node-button')===document.activeElement);
  const full=await page.locator('[data-mindmap]').boundingBox();
  if(!full||full.x!==0||full.y!==0||full.width<1439||full.height<999)throw new Error('Map does not fill the screen');
  await openMapControls();const mapHeader=page.locator('.map-screen-header');
  if(await mapHeader.getByRole('button',{name:'Start research',exact:true}).count())throw new Error('Active map should show only the Stop toggle');
  if(await mapHeader.getByRole('button',{name:'Stop research',exact:true}).isDisabled())throw new Error('Map Stop unavailable');
  const overlap=await page.evaluate(()=>{const a=document.querySelector('[data-map-node="2"]').getBoundingClientRect(),b=document.querySelector('[data-map-node="9"]').getBoundingClientRect();return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;});
  if(overlap)throw new Error('Concept cards overlap');
  const canvas=await page.locator('[data-map-viewport]').boundingBox();const branchPanel=await page.locator('[data-branch-browser]').boundingBox();if(canvas.height<930||canvas.width<1439||branchPanel.width>300||canvas.x>=branchPanel.x)throw new Error('Full-width canvas does not extend under the compact branch browser');
  await page.locator('[data-map-controls]').click();if(await page.getByRole('button',{name:'Close details',exact:true}).isVisible())await page.getByRole('button',{name:'Close details',exact:true}).click();
  await audit('Map claim review');await page.screenshot({path:path.join(artifacts,'ui-mindmap-review.png'),fullPage:false});
  await openMapControls();await page.getByRole('button',{name:'List',exact:true}).click();
  await page.getByRole('button',{name:'Continue with selected claims',exact:true}).waitFor();
  if(await page.locator('[data-project-menu]').evaluate(n=>n.open))throw new Error('Project controls did not start in the on-demand menu');
  await page.locator('[data-research-now] [data-current-findings]').waitFor();
  await page.locator('[data-project-menu] > summary').click();
  await page.locator('[data-request-budget]').filter({hasText:'8 of 10 requests remaining'}).waitFor();
  const claims=page.locator('[data-dream-cards]');
  await page.getByRole('button',{name:'Keep high-priority only',exact:true}).click();
  if(await claims.getByLabel('Include claim #9',{exact:true}).isChecked())throw new Error('Priority shortcut kept normal priority');
  await page.getByRole('button',{name:'Keep all',exact:true}).click();
  if(!await claims.getByLabel('Include claim #9',{exact:true}).isChecked())throw new Error('Keep all failed');
  await page.getByRole('button',{name:'Exclude low-confidence',exact:true}).click();
  if(await claims.getByLabel('Include claim #9',{exact:true}).isChecked())throw new Error('Low confidence shortcut failed');
  await page.locator('[data-phase-rail] a').first().click();
  await page.getByText('1 of 2 claims selected · will use up to 2 searches',{exact:true}).waitFor();
  await claims.getByLabel('Include claim #2',{exact:true}).focus();
  await new Promise(resolve=>setTimeout(resolve,3200));
  if(continued||await claims.getByLabel('Include claim #9',{exact:true}).isChecked())throw new Error('Review poll lost selection or auto-continued');
  if(!await claims.getByLabel('Include claim #2',{exact:true}).evaluate(node=>node===document.activeElement))throw new Error('Review poll stole keyboard focus');
  if(!await page.getByRole('button',{name:'Start new investigation',exact:true}).isDisabled())throw new Error('Active review allowed Start');
  await page.locator('[data-project-menu] > summary').click();
  if(await page.getByRole('link',{name:'Learn',exact:true}).isVisible())throw new Error('Learn visible without sources');
  await audit('Dream claim review');await page.screenshot({path:path.join(artifacts,'ui-dream-review-desktop.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw new Error('Dream board overflows mobile');
  await claims.scrollIntoViewIfNeeded();
  const stopBounds=await page.getByRole('button',{name:'Stop research',exact:true}).boundingBox();
  if(!stopBounds||stopBounds.y<0||stopBounds.y+stopBounds.height>844)throw new Error('Mobile Stop is out of reach');
  await page.screenshot({path:path.join(artifacts,'ui-dream-review-mobile.png'),fullPage:true});
  await claims.getByLabel('Include claim #2',{exact:true}).uncheck();
  if(!await page.getByRole('button',{name:'Continue with selected claims',exact:true}).isDisabled())throw new Error('Empty review selection enabled Continue');
  await claims.getByLabel('Include claim #2',{exact:true}).check();
  await page.getByRole('button',{name:'Map',exact:true}).click();
  await page.locator('[data-map-continue]').click();
  await page.locator('[data-investigation][data-status=complete]').waitFor({state:'attached'});
  await openMapControls();await page.getByRole('button',{name:'List',exact:true}).click();
  if(!continued)throw new Error('Continue did not submit selected claims');
  await claims.getByText('Excluded from verification',{exact:true}).waitFor();
  await claims.getByRole('heading',{name:'⚑ Dead end · Local evidence still missing',exact:true}).waitFor();
  if(await claims.locator('[data-claim-id="9"] .claim-event').count())throw new Error('Excluded claim has verification events');
  await audit('Selected claim outcomes');
  await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:path.join(artifacts,'ui-claim-outcomes-desktop.png'),fullPage:true});
  // A chosen map branch spends only the next explicit Evidence slot.
  focusedMode=true;investigation.run.status='running';investigation.run.phase='evidence';investigation.run.evidence_index=0;
  investigation.nodes=investigation.nodes.filter(node=>![10,11,12].includes(node.id));
  investigation.nodes.push({id:40,parent_id:2,type:'plan_step',status:'pending',title:'First bounded search',content:'Original planned angle'},{id:41,parent_id:2,type:'plan_step',status:'pending',title:'Second bounded search',content:'Second planned angle'});
  await page.reload();
  await page.locator('[data-map-node="2"] .map-node-button').click();
  await new Promise(resolve=>setTimeout(resolve,1700));
  if(focusedCalls)throw new Error('Evidence spent a search without explicit steering');
  await page.locator('[data-map-advanced]').evaluate(n=>n.open=true);await page.getByLabel('Focus for this search only (optional)',{exact:true}).fill('counter-evidence');
  focusReject=true;await page.getByRole('button',{name:'Search this direction',exact:true}).click();
  await page.locator('[data-map-inspector] [role=alert]').filter({hasText:'Synthetic focus conflict'}).waitFor();
  if(focusedCalls)throw new Error('Rejected focus dispatched a search');
  await page.getByRole('button',{name:'Search this direction',exact:true}).click();
  await showSources();await page.locator('[data-map-node="46"] .map-node-button').waitFor();
  if(focusedCalls!==1)throw new Error('Map ran extra searches');
  await page.locator('[data-map-node="46"] .map-node-button').click();
  if(!await page.locator('[data-map-search]').isDisabled()||!(await page.locator('[data-map-focus-help]').innerText()).includes('Select an included'))throw new Error('Completed source inspection did not explain unavailable focus');
  await page.getByRole('button',{name:'Jump to List entry',exact:true}).click();
  if(!await page.locator('#research-node-46').evaluate(node=>node===document.activeElement))throw new Error('New source did not jump to its authoritative List entry');
  await page.getByRole('button',{name:'Map',exact:true}).click();await showSources();await page.locator('[data-map-node="46"] .map-node-button').click();
  await page.locator('[data-map-inspector] [data-map-source="2"]').check();
  if(!await page.locator('[data-map-node="46"] [data-map-source="2"]').isChecked())throw new Error('Inspector source selection did not synchronize with canvas');
  await page.getByRole('button',{name:'Learn from 1 selected source',exact:true}).click();
  await audit('Map focused result');
  await showSources();
  await page.locator('[data-map-node="46"] .map-node-button').waitFor();
  await openMapControls();await page.getByRole('button',{name:'Collapse all',exact:true}).click();
  if(await page.locator('[data-map-node="46"]').count())throw new Error('Map collapse failed');
  await page.getByRole('button',{name:'Expand all',exact:true}).click();
  await page.getByRole('button',{name:'Fit',exact:true}).click();
  await page.screenshot({path:path.join(artifacts,'ui-mindmap-evidence.png'),fullPage:false});
  await page.setViewportSize({width:390,height:844});await page.reload();
  await page.getByRole('button',{name:'Map',exact:true}).waitFor();
  if(await page.locator('[data-mindmap]').isVisible())throw new Error('Mobile did not default to list');
  await page.getByRole('button',{name:'Map',exact:true}).click();
  await showSources();await page.locator('[data-map-node="46"] .map-node-button').click();
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw new Error('Mind map overflows mobile page');
  await audit('Mobile map inspector');await page.screenshot({path:path.join(artifacts,'ui-mindmap-mobile.png'),fullPage:false});
  await page.keyboard.press('Escape');if(await page.locator('[data-map-inspector]').isVisible())throw new Error('Escape did not close details');
  await page.keyboard.press('Escape');if(await page.locator('[data-mindmap]').isVisible())throw new Error('Escape did not restore List');
  await page.getByRole('button',{name:'Map',exact:true}).click();
  const csrfForRestart=await page.locator('input[name=csrf]').first().inputValue();
  const stopOriginal=await page.request.post(appUrl+'/loader.php?view=research&research_api=1',{form:{csrf:csrfForRestart,action:'research_stop',run_id:'1'}});
  if(!stopOriginal.ok())throw new Error('Could not close underlying fixture run');
  await openMapControls();await page.getByRole('button',{name:'Project menu',exact:true}).click();
  await page.getByRole('button',{name:'Start new investigation',exact:true}).click();
  await page.waitForURL(url=>Number(url.searchParams.get('run'))>1);
  const newRunMap=new URL(page.url());newRunMap.searchParams.set('map','1');
  await page.goto(newRunMap.href);
  await page.locator('[data-mindmap][aria-modal=true]').waitFor();
  await openMapControls();await page.getByRole('button',{name:'List',exact:true}).click();
  const noJs=await browser.newContext({javaScriptEnabled:false});const fallback=await noJs.newPage();
  await fallback.goto(appUrl+'/loader.php?view=research');
  if(!await fallback.locator('[data-investigate-list]').isVisible()||await fallback.locator('[data-mindmap]').isVisible())throw new Error('No-JS list fallback unavailable');
  if(!await fallback.getByRole('button',{name:'Continue next phase',exact:true}).isVisible())throw new Error('No-JS phase form unavailable');
  // Persist a synthetic verified ledger, then exercise actual finish/export endpoints and both UI paths.
  const rigourRun=Number(await page.locator('[data-investigation]').getAttribute('data-run-id'));
  rigourMode=true;focusedMode=false;reviewMode=false;
  const now=Math.floor(Date.now()/1000),exact='Captured provider snippet: results apply to the studied population only.';
  const node=(id,parent_id,type,title,content,data={})=>({id,run_id:rigourRun,parent_id,type,title,content,status:'complete',data_json:JSON.stringify(data),created_at:now,updated_at:now,selected:1});
  const rigourNodes=[node(100,null,'dream_claim','Rigour fixture claim','Unchecked prior',{claim:'Rigour fixture claim',confidence:'medium',priority:'high',uncertainty:'Population',verify:'Check source scope'}),node(101,100,'plan_step','Challenge · claim #100','Seek counter-evidence',{challenge:true}),node(102,101,'search','Challenge search','Completed synthetic challenge',{challenge:true}),node(103,102,'source','Rigour source','Citation captured'),node(104,null,'phase','Verification','Grouped check',{defects:[{claim_id:100,severity:'high',kind:'scope',description:'Population qualification remains unresolved.'}],calculations:[]}),node(105,100,'synthesis','Open · claim #100','Scope remains open',{verdict:'open',reason:'Scope remains open',source_ids:[100]})];
  rigourNodes[0].path_weight=85;rigourNodes[0].model_tier='primary';
  rigourNodes.push({...node(106,100,'question','Could an alternative mechanism explain the result?','Untested idea; compare independent counterexamples.'),speculative:1,path_weight:25,model_tier:'economy'});
  const rigourRequests=[{id:100,run_id:rigourRun,node_id:102,kind:'evidence',status:'complete',created_at:now,finished_at:now,token_input:100,token_output:50,cached_tokens:40,tool_calls:1,estimated_usd:0.025108,model:'gpt-4.1-mini',claim_id:100,path_node_id:100,worker_role:'Path researcher',activity:'Response received and recorded'},{id:101,run_id:rigourRun,node_id:104,kind:'verification',status:'complete',created_at:now,finished_at:now,token_input:20,token_output:40,cached_tokens:5,tool_calls:0,estimated_usd:0.0003525,model:'gpt-4.1',claim_id:null,path_node_id:null,worker_role:'Verifier',activity:'Response received and recorded'}];
  const rigourSource={id:100,run_id:rigourRun,node_id:103,url:'https://example.com/rigour-fixture',title:'Rigour source',extract:'Citation captured',domain:'example.com',retrieved_at:now,meta_json:JSON.stringify({claim_ids:[100]})};
  const rigourPassage={id:100,run_id:rigourRun,source_id:100,exact_text:exact,locator:'Results section',fetch_scope:'provider_snippet',content_hash:crypto.createHash('sha256').update(exact).digest('hex'),created_at:now};
  const rigourEdge={id:100,run_id:rigourRun,claim_id:100,source_id:100,passage_id:100,relation:'supports',rationale:'Limited population support',strength:'moderate',created_at:now,version:1};
  const versions=[{id:100,run_id:rigourRun,claim_id:100,status:'supported',rationale:'Provisional support',evidence_strength:'moderate',created_at:now,created_by:'system'},{id:101,run_id:rigourRun,claim_id:100,status:'open',rationale:'Scope remains open',evidence_strength:null,created_at:now,created_by:'verifier'}];
  const seedLedger=spawnSync(php,['-r',`$db=new PDO('sqlite:'.getenv('TEST_LEDGER_DB')); $data=json_decode(getenv('TEST_LEDGER_ROWS'),true); $db->beginTransaction(); foreach($data as $table=>$rows){foreach($rows as $row){$keys=array_keys($row);$query=$db->prepare('INSERT INTO '.$table.'('.implode(',',$keys).') VALUES('.implode(',',array_fill(0,count($keys),'?')).')');$query->execute(array_values($row));}} $query=$db->prepare("UPDATE research_runs SET status='running',phase='verification_review',flow_version=1,rigour_version=1,verification_status='complete',evidence_frozen=0,evidence_version=1,busy=NULL,busy_since=NULL WHERE id=?");$query->execute([(int)getenv('TEST_LEDGER_RUN')]); $db->commit();`],{cwd:root,env:{...process.env,TEST_LEDGER_DB:path.join(privateDir,'research.sqlite'),TEST_LEDGER_RUN:String(rigourRun),TEST_LEDGER_ROWS:JSON.stringify({research_nodes:rigourNodes,research_sources:[rigourSource],research_passages:[rigourPassage],research_edges:[rigourEdge],research_claim_versions:versions,research_requests:rigourRequests})},encoding:'utf8'});
  if(seedLedger.status!==0)throw new Error(seedLedger.stderr||seedLedger.stdout);
  investigation={budget:{remaining:8,retry_after_seconds:0},run:{id:rigourRun,project_id:1,status:'running',phase:'verification_review',rigour_version:1,verification_status:'complete',evidence_version:1,evidence_frozen:0,repair_count:0,normal_search_limit:2,busy_since:null,token_input:0,token_output:0,usage_unknown:0,stop_reason:''},nodes:rigourNodes,sources:[rigourSource],requests:[],ledger:{claims:[rigourNodes[0]],sources:[rigourSource],passages:[rigourPassage],edges:[rigourEdge],claim_versions:versions}};
  const seededResponse=await page.request.get(appUrl+'/loader.php?research_api=status&run_id='+rigourRun,{headers:{'X-CSRF-Token':csrfForRestart}});if(!seededResponse.ok())throw new Error('Could not inspect persisted usage fixture');investigation=await seededResponse.json();
  if(investigation.usage.project.total_tokens!==210||Math.abs(investigation.usage.project.estimated_usd-0.0254605)>1e-9)throw new Error('Project usage fixture did not aggregate exact API tokens/costs');
  await fallback.reload();
  await fallback.getByRole('button',{name:'Finish and freeze evidence',exact:true}).waitFor();
  await fallback.locator('[data-evidence-ledger] summary').filter({hasText:'Passage #100'}).click();
  await fallback.locator('[data-evidence-ledger] blockquote').filter({hasText:exact}).waitFor();
  await page.setViewportSize({width:1440,height:1000});await page.reload();
  await openMapControls();await page.locator('.map-screen-header').getByRole('button',{name:'Finish and freeze',exact:true}).waitFor();
  await page.locator('[data-map-node="100"] .map-node-button').waitFor();
  if(await page.locator('[data-map-node="101"], [data-map-node][data-type=phase], [data-map-node][data-type=search]').count())throw new Error('Process boxes still occupy the concept canvas');
  await openMapControls();await page.locator('.map-screen-header').getByRole('button',{name:'Project menu',exact:true}).click();
  await page.getByLabel('High-impact and verification model',{exact:true}).waitFor();
  await page.getByLabel('Tracked project spend cap (USD)',{exact:true}).waitFor();
  await page.locator('[data-project-menu] > summary').click();
  await page.locator('[data-research-now] [data-idea-sentence]').waitFor();
  if(await page.locator('[data-research-now] [data-current-findings] li').count())throw new Error('Findings still render as a running list');
  await page.locator('.research-usage > summary').click();
  await page.locator('[data-usage-total]').filter({hasText:'120 input / 90 output'}).waitFor();
  await page.locator('[data-usage-requests]').getByText('gpt-4.1-mini',{exact:true}).waitFor();
  await audit('Research findings and usage');await page.screenshot({path:path.join(artifacts,'ui-research-usage.png'),fullPage:true});
  await page.getByRole('button',{name:'Map',exact:true}).click();
  await page.locator('[data-map-node="106"][data-speculative="1"][data-priority=low] .map-node-button').click();
  await page.locator('[data-map-advanced]').evaluate(n=>n.open=true);await page.getByLabel('Research priority weight (10–100)',{exact:true}).fill('20');
  await page.locator('[data-map-rank]').getByRole('button',{name:'Update path priority',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[data-map-node="106"] .map-node-status').textContent.includes('priority 20'));
  if(!investigation.nodes.some(node=>node.id===106&&node.path_weight===20&&node.speculative===1))throw new Error('Path priority edit lost its untested status');
  await openMapControls();await page.locator('[data-map-filter=passage]').click();await page.locator('[data-map-node="passage-100"] .map-node-button').click();
  await page.getByRole('complementary',{name:'Node inspector'}).getByText(exact,{exact:true}).waitFor();
  await openMapControls();await page.locator('[data-map-filter=edge]').click();await page.locator('[data-map-node="edge-100"] .map-node-button').click();
  await page.locator('[data-map-inspector-content]').getByText('Limited population support',{exact:true}).first().waitFor();
  if(!await page.locator('[data-map-search]').isDisabled()||!(await page.locator('[data-map-focus-help]').innerText()).includes('display cards'))throw new Error('Synthetic edge card allowed steering');
  await page.locator('[data-map-ledger] summary').filter({hasText:'Verification findings'}).click();
  await page.locator('[data-map-ledger]').getByText('high · scope · Population qualification remains unresolved.',{exact:true}).waitFor();
  if(!await page.locator('[data-map-learn-button]').isDisabled())throw new Error('Learn enabled before evidence freeze');
  await openMapControls();if(await page.locator('.map-screen-header').getByRole('button',{name:'Review gaps once',exact:true}).isDisabled())throw new Error('High-impact review unavailable');
  await audit('Rigour map verification');await page.screenshot({path:path.join(artifacts,'ui-rigour-map.png'),fullPage:false});
  await openMapControls();await page.locator('.map-screen-header').getByRole('button',{name:'Finish and freeze',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[data-investigation]').dataset.status==='complete');
  if(investigation.run.evidence_frozen!==1||investigation.run.evidence_version!==2)throw new Error('Finish endpoint did not freeze evidence');
  await openMapControls();await page.getByRole('button',{name:'List',exact:true}).click();
  await page.locator('[data-ledger-freeze]').filter({hasText:'Frozen evidence version 2'}).waitFor();
  await page.locator('[data-matrix-rows] summary').filter({hasText:'supports · moderate'}).click();
  await page.locator('[data-matrix-rows] blockquote').filter({hasText:exact}).waitFor();
  await page.locator('.verification-panel > summary').click();
  await audit('Rigour ledger frozen');await page.screenshot({path:path.join(artifacts,'ui-rigour-ledger.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw new Error('Rigour ledger overflows mobile');
  await audit('Rigour ledger mobile');
  const exportResponse=await page.request.post(appUrl+'/loader.php?view=research',{form:{csrf:csrfForRestart,action:'research_export',run_id:String(rigourRun)}});const markdown=await exportResponse.text();
  if(!exportResponse.ok()||!markdown.includes(exact)||!markdown.includes(rigourSource.url)||!markdown.includes('Verification findings')||!markdown.includes('open'))throw new Error('Actual export omitted ledger provenance');
  await page.getByRole('button',{name:'Map',exact:true}).click();await showSources();await page.locator('[data-map-node="103"] .map-node-button').click();await page.locator('[data-map-inspector] [data-map-source="100"]').check();
  await page.getByRole('button',{name:'Learn from 1 selected source',exact:true}).click();
  investigation.run.status='running';investigation.run.phase='evidence';investigation.run.busy_since=Math.floor(Date.now()/1000);investigation.requests.push({id:200,kind:'evidence',status:'pending',model:'gpt-4.1-mini',worker_role:'Path researcher',activity:'Searching external sources',created_at:investigation.run.busy_since,heartbeat_at:investigation.run.busy_since,output_chars:128});
  investigation.usage.project.reserved_usd=0.08;investigation.usage.project.pending_requests=1;
  await page.reload();
  await openMapControls();await page.locator('[data-mindmap] [data-live-activity]').filter({hasText:'Searching external sources'}).waitFor();
  await page.locator('[data-mindmap] [data-live-clock]').filter({hasText:'Request running'}).waitFor();
  await audit('Research live activity');await page.screenshot({path:path.join(artifacts,'ui-research-live.png'),fullPage:false});
  // A dense concept network keeps process records off-canvas and preserves reading time.
  await page.setViewportSize({width:1440,height:1000});
  for(let i=0;i<4;i++)investigation.nodes.push({...node(110+i,null,'dream_claim','Research concept '+(i+2),'Unchecked alternative mechanism'),path_weight:55,model_tier:'primary'});
  const parents=[100,110,111,112,113];
  for(let i=0;i<11;i++)investigation.nodes.push({...node(150+i,parents[i%5],'question','Could alternative mechanism '+(i+1)+' explain the observed pattern?','Untested question; compare independent measurements.'),speculative:1,path_weight:30,model_tier:'economy'});
  investigation.requests.at(-1).path_node_id=100;investigation.requests.at(-1).claim_id=100;
  await page.reload();await page.locator('[data-map-node="160"] .map-node-button').waitFor();
  if(await page.locator('[data-map-node]').count()!==18)throw new Error('Concept overview includes technical process boxes or loses ideas');
  if(await page.locator('[data-map-node][data-type=phase], [data-map-node][data-type=search], [data-map-node][data-type=plan_step]').count())throw new Error('Stages still take their own boxes');
  await page.locator('[data-map-node="100"][data-working=true][data-activity=evidence]').waitFor();
  // Perspective may align stars at different depths; Fit still contains them.
  const density=await page.evaluate(()=>{const viewport=document.querySelector('[data-map-viewport]').getBoundingClientRect(),cards=[...document.querySelectorAll('[data-map-node] .map-node-button')].map(n=>{const r=n.getBoundingClientRect();return {left:r.left+r.width/2-5,right:r.left+r.width/2+5,top:r.top+r.height/2-5,bottom:r.top+r.height/2+5};});let overlap=false;for(let i=0;i<cards.length;i++)for(let j=i+1;j<cards.length;j++){const a=cards[i],b=cards[j];if(a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1)overlap=true;}return {canvasRatio:viewport.width*viewport.height/(innerWidth*innerHeight),overlap,contained:cards.every(r=>r.left>=viewport.left-1&&r.top>=viewport.top-1&&r.right<=viewport.right+1&&r.bottom<=viewport.bottom+1)};});
  if(density.canvasRatio<0.9||!density.contained)throw new Error('Dense map wastes space or clips concepts: '+JSON.stringify(density));
  if(await page.locator('.map-controls-tray').isVisible())throw new Error('Controls occupy the canvas by default');
  await audit('Dense concept canvas');await page.screenshot({path:path.join(artifacts,'ui-neural-concepts.png'),fullPage:false});
  // Live accounting/activity updates must preserve coordinates, camera and open inspector DOM.
  const coordinates=()=>page.locator('[data-map-node]').evaluateAll(cards=>Object.fromEntries(cards.map(card=>[card.dataset.mapNode,[card.style.left,card.style.top]])));
  const stableCoordinates=await coordinates();
  // The full-size work marker retrieves its star even if another star occludes it.
  await page.locator('[data-map-working-now] button').click();
  const historySummary=page.locator('[data-map-inspector-content] details > summary').filter({hasText:'Planning, evidence and findings history'});
  await historySummary.click();
  await page.waitForFunction(()=>!document.querySelector('[data-mindmap]').camera.getState().transitioning);
  await historySummary.evaluate(summary=>{const engine=window.AIcontrolMap,layout=engine.layout;window.mapLayoutCalls=0;engine.layout=(...args)=>{window.mapLayoutCalls++;return layout(...args);};window.stableSummary=summary;window.mapCameraPose=()=>{const c=document.querySelector('[data-mindmap]').camera.getState();return JSON.stringify([c.x,c.y,c.z,c.yaw,c.pitch,c.distance]);};window.stableCamera=window.mapCameraPose();window.stableSummary.focus();});
  investigation.run.token_input+=17;investigation.requests.at(-1).token_input=17;investigation.requests.at(-1).heartbeat_at+=1;investigation.requests.at(-1).activity='Inspecting captured evidence';
  await page.waitForFunction(()=>document.querySelector('[data-map-path-usage]').textContent.includes('117 input'));
  if(JSON.stringify(await coordinates())!==JSON.stringify(stableCoordinates))throw new Error('Usage/activity poll moved existing map cards');
  if(!await page.evaluate(()=>window.mapLayoutCalls===0&&window.stableSummary===document.activeElement&&window.stableSummary.parentElement.open&&window.stableCamera===window.mapCameraPose()))throw new Error('Usage/activity poll re-laid out the map, changed camera or replaced inspector focus');
  await page.getByRole('button',{name:'Close details',exact:true}).click();
  if(await page.locator('[data-map-node="100"]').evaluate(n=>n.getAnimations().some(a=>a.effect.getComputedTiming().iterations===Infinity)))throw new Error('Active concept has a continuous animation');
  await openMapControls();const fitCalls=await page.evaluate(()=>window.mapLayoutCalls);await page.getByRole('button',{name:'Fit',exact:true}).click();
  if(await page.evaluate(()=>window.mapLayoutCalls)!==fitCalls)throw new Error('Fit ran a layout instead of changing camera only');
  await page.keyboard.press('Escape');
  const idea=page.locator('[data-mindmap] [data-idea-sentence]');await idea.click();
  const currentIdea=await idea.innerText();
  investigation.nodes.push({...node(999,110,'question','Fresh alternative: a different mechanism could explain this pattern.','Untested idea; seek independent disconfirmation.'),speculative:1,path_weight:30,model_tier:'economy'});
  await page.locator('[data-map-node="999"] .map-node-button').waitFor();await new Promise(resolve=>setTimeout(resolve,5500));
  if(await idea.innerText()!==currentIdea)throw new Error('Paused idea was interrupted by a new concept');
  const expandedCoordinates=await coordinates();
  for(const [id,position] of Object.entries(stableCoordinates))if(JSON.stringify(expandedCoordinates[id])!==JSON.stringify(position))throw new Error('A new question moved existing concept '+id);
  await showSources();await openMapControls();await page.locator('[data-map-filter=all]').click();
  const restoredCoordinates=await coordinates();for(const [id,position] of Object.entries(expandedCoordinates))if(JSON.stringify(restoredCoordinates[id])!==JSON.stringify(position))throw new Error('Evidence filter discarded position memory for '+id);
  await openMapControls();const resetCalls=await page.evaluate(()=>window.mapLayoutCalls);await page.getByRole('button',{name:'Reset layout',exact:true}).click();
  if(await page.evaluate(()=>window.mapLayoutCalls)<=resetCalls)throw new Error('Reset layout did not rebuild positions');
  await page.keyboard.press('Escape');
  await idea.click();await idea.filter({hasText:'Fresh alternative'}).waitFor({timeout:15000});
  if(await idea.locator('span').count()!==1)throw new Error('Headline queue renders multiple sentences at once');
  investigation.findings.push({status:'search observation',text:'Another plausible mechanism may be worth testing.',reason:'Unverified fixture observation',provisional:true});
  const pausedFade=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const target=document.querySelector('[data-mindmap] [data-idea-sentence]'),timeout=setTimeout(()=>{observer.disconnect();reject(new Error('No queued fade arrived'));},15000);
    const observer=new MutationObserver(()=>{if(!target.classList.contains('idea-fading'))return;target.click();observer.disconnect();clearTimeout(timeout);resolve({text:target.innerText,paused:target.getAttribute('aria-pressed'),fading:target.classList.contains('idea-fading')});});observer.observe(target,{attributes:true,attributeFilter:['class']});
  }));
  await new Promise(resolve=>setTimeout(resolve,700));
  if(pausedFade.paused!=='true'||pausedFade.fading||await idea.innerText()!==pausedFade.text)throw new Error('Pausing during a fade allowed a later sentence change');
  await idea.click();
  await page.locator('[data-map-controls]').hover();await page.locator('.map-controls-tray').waitFor();
  await page.keyboard.press('Escape');await page.locator('[data-map-controls]').focus();await page.keyboard.press('Enter');
  if(!await page.locator('.map-controls-tray').isVisible())throw new Error('Keyboard cannot reveal controls');
  await page.emulateMedia({reducedMotion:'reduce'});
  if(await page.locator('[data-map-node="100"]').evaluate(n=>n.getAnimations().some(a=>a.effect.getComputedTiming().iterations===Infinity)))throw new Error('Reduced motion still flashes the active concept');
  await audit('Concept controls and reduced motion');
  await openMapControls();await page.locator('.map-screen-header').getByRole('button',{name:'Stop research',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[data-investigation]').dataset.status==='interrupted');if(await page.locator('[data-map-node][data-working=true]').count())throw new Error('Stopped research still pulses as working');
  // Old/partial snapshots are a supported display case, with truthful empty evidence filters.
  investigation={...investigation,nodes:[node(500,null,'dream_claim','Older saved concept','Unchecked prior'),node(501,502,'phase','Legacy parent A','Old process record'),node(502,501,'phase','Legacy parent B','Old process record')],sources:[],requests:[],ledger:null};
  await page.goto(appUrl+'/loader.php?view=research&run='+rigourRun+'&map=stable');
  await page.locator('[data-map-node="500"] .map-node-button').waitFor();
  await openMapControls();await page.locator('[data-map-filter=passage]').click();
  await page.locator('[data-map-empty]').filter({hasText:'No passages'}).waitFor();
  if(await page.locator('[data-map-node][data-type=passage]').count())throw new Error('Old snapshot invented passages');
  if(await page.evaluate(()=>{const message=document.querySelector('[data-map-empty]').getBoundingClientRect(),root=document.querySelector('[data-map-node="root"]').getBoundingClientRect();return message.left<root.right&&message.right>root.left&&message.top<root.bottom&&message.bottom>root.top;}))throw new Error('Empty evidence message obscures the project card');
  await audit('Old run empty evidence');await page.screenshot({path:path.join(artifacts,'ui-map-empty-evidence.png'),fullPage:false});
  investigation.sources=[{id:900,node_id:500,url:'https://example.com/legacy-source',title:'Legacy fallback source',extract:'Citation only',domain:'example.com',retrieved_at:now}];
  await page.reload();await showSources();await page.locator('[data-map-node="source-900"] .map-node-button').click();
  await page.locator('[data-map-inspector-content]').getByRole('heading',{name:'Legacy fallback source',level:3,exact:true}).waitFor();
  await page.locator('[data-map-inspector-content]').getByRole('link',{name:'https://example.com/legacy-source',exact:true}).waitFor();
  if(!await page.locator('[data-map-search]').isDisabled())throw new Error('Synthetic legacy source allowed steering');
  await audit('Legacy source inspector');
  // A host returning HTML for status must be diagnosed without dispatching a provider step.
  const stepsBeforeFailure=stepCalls;
  await page.route('**/loader.php?view=research&research_api=1',async route=>{
    if((route.request().postData()||'').includes('research_status'))return route.fulfill({status:200,contentType:'text/html',body:'PRIVATE-HOST-RESPONSE-MUST-NOT-BE-LOGGED'});
    return route.fallback();
  });
  const diagnosticRequest=page.waitForRequest(request=>(request.postData()||'').includes('diagnostic_client'));
  await page.reload();
  const diagnosticBody=(await diagnosticRequest).postData();
  for(const expected of ['http_status','200','content_type','text/html','error_kind','non_json'])if(!diagnosticBody.includes(expected))throw new Error('Response diagnostics missing '+expected);
  if(diagnosticBody.includes('PRIVATE-HOST-RESPONSE-MUST-NOT-BE-LOGGED'))throw new Error('Raw host HTML entered diagnostics');
  await page.waitForFunction(()=>document.querySelector('[data-research-error]')?.textContent.includes('HTTP 200, text/html'));
  if(stepCalls!==stepsBeforeFailure)throw new Error('Failed polling dispatched a provider phase');
  await noJs.close();
  fs.writeFileSync(path.join(artifacts,'ui-accessibility.json'),JSON.stringify({tool:'axe-core',version:require('axe-core/package.json').version,views:auditedViews,violations:accessibility},null,2));if(accessibility.length)throw new Error('Accessibility checks failed; inspect test-artifacts/ui-accessibility.json.');
  if(errors.length)throw new Error(errors.join('\n'));
  console.log('PASS: PIN/setup, all workspace views, project/task forms, search, agent-result fixture, mobile overflow and browser errors.');
 }finally{
  if(browser)await browser.close();const stop=server=>server.exitCode!==null?Promise.resolve():new Promise(resolve=>{server.once('exit',resolve);server.kill();});await Promise.all([stop(first),stop(second)]);
  const marker=path.join(publicDir,'.aicontrol-pin.php');if(fs.existsSync(marker)){const d=JSON.parse(fs.readFileSync(marker,'utf8').split('\n').slice(1).join('\n')).directory;if(d.startsWith('/tmp/aicontrol-pin-'))fs.rmSync(d,{recursive:true,force:true});}
  fs.rmSync(temporary,{recursive:true,force:true});
 }
})().catch(error=>{console.error(error.stack||error.message);process.exitCode=1});
