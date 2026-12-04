<?php
declare(strict_types=1);
require __DIR__.'/investigation_fixtures.php';
try{
 [$dir,$engine,$research,$db]=fixture(true);$run=$engine->createRun(1);$db->exec("UPDATE research_runs SET phase='exploring' WHERE id=$run");
 $a=$engine->appendNode($run,null,'model_idea','complete','Repair training','Explain practical volunteer training, not proven evidence.');$b=$engine->appendNode($run,null,'model_idea','complete','Battery storage','OTHER-BRANCH-CANARY');
 $before=$db->query("SELECT * FROM research_nodes WHERE id=$a")->fetch(PDO::FETCH_ASSOC);
 \AIcontrol\InvestigationWire::$handler=static fn($body)=>reply('A bounded synthetic explanation.');
 denied(fn()=>$engine->discussConcept($run,$a,''),'Empty chat accepted');denied(fn()=>$engine->discussConcept($run,$a,str_repeat('x',2001)),'Oversize chat accepted');denied(fn()=>$engine->discussConcept($run,999999,'Why?'),'Unknown node accepted');
 $project=$research->create('Separate context','OTHER-PROJECT-PRIVATE');$db->exec("INSERT INTO research_runs(project_id,status,phase,started_at,model) VALUES($project,'complete','complete',".time().",'gpt-4.1-mini')");$other=(int)$db->lastInsertId();$foreign=$engine->appendNode($other,null,'model_idea','complete','Other project node','FOREIGN-CONCEPT-PRIVATE');
 denied(fn()=>$engine->discussConcept($run,$foreign,'Why?'),'Cross-run node accepted');
 $snapshot=$engine->discussConcept($run,$a,'FIRST-QUESTION: explain the trade-off.');$body=end(\AIcontrol\InvestigationWire::$bodies);
 verify(!isset($body['tools'])&&$body['max_output_tokens']===1200&&$body['store']===false,'Chat tool/token/storage boundary changed');verify(str_contains($body['input'],'Repair training')&&!str_contains($body['input'],'OTHER-BRANCH-CANARY')&&!str_contains($body['input'],'OTHER-PROJECT-PRIVATE'),'Chat included unrelated context');
 verify(str_contains($body['instructions'],'Lead with the answer')&&str_contains($body['instructions'],'your own model-generated hypotheses')&&str_contains($body['instructions'],'supplied branch as your main reference')&&str_contains($body['input'],'"origin":'),'Chat lost its concise style, map focus or authorship context');
 verify($snapshot['run']['phase']==='exploring'&&$snapshot['run']['status']==='running'&&!$snapshot['sources'],'Chat advanced research or created evidence');verify($db->query("SELECT * FROM research_nodes WHERE id=$a")->fetch(PDO::FETCH_ASSOC)===$before,'Chat mutated selected concept');
 $notes=array_values(array_filter($snapshot['nodes'],static fn($n)=>$n['type']==='learn'));verify(count($notes)===1&&(int)$notes[0]['parent_id']===$a&&$notes[0]['status']==='complete','Chat not persisted under exact concept');verify(json_decode($notes[0]['data_json'],true)['kind']==='concept_chat'&&str_contains($notes[0]['content'],'FIRST-QUESTION'),'Question or reply lost');
 $engine->discussConcept($run,$a,'Follow up on the explanation.');$body=end(\AIcontrol\InvestigationWire::$bodies);verify(str_contains($body['input'],'FIRST-QUESTION')&&str_contains($body['input'],'A bounded synthetic explanation'),'Follow-up lost its concept conversation');
 $engine->discussConcept($run,$b,'Explain this other concept.');$body=end(\AIcontrol\InvestigationWire::$bodies);verify(!str_contains($body['input'],'FIRST-QUESTION'),'Conversation leaked across concepts');
 $db->exec("INSERT INTO research_messages(project_id,role,text,status,created_at) SELECT 1,'assistant','BUDGET-FIXTURE','complete',".time()." FROM (SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7)");$calls=count(\AIcontrol\InvestigationWire::$bodies);denied(fn()=>$engine->discussConcept($run,$a,'Over limit'),'Shared hourly budget bypassed');verify(count(\AIcontrol\InvestigationWire::$bodies)===$calls,'Rejected question dispatched');$db->exec("DELETE FROM research_messages WHERE text='BUDGET-FIXTURE'");
 $db->exec("UPDATE research_runs SET status='complete',phase='complete',evidence_frozen=1 WHERE id=$run");$engine->discussConcept($run,$a,'Explain the frozen result.');verify((int)$engine->getRunSnapshot($run)['run']['evidence_frozen']===1,'Chat thawed frozen evidence');verify($db->query("SELECT * FROM research_nodes WHERE id=$a")->fetch(PDO::FETCH_ASSOC)===$before,'Frozen concept changed');
 $cost=$db->query('SELECT estimated_usd FROM research_requests ORDER BY id LIMIT 1')->fetchColumn();$db->exec('UPDATE research_requests SET estimated_usd=1 WHERE id=(SELECT MIN(id) FROM research_requests)');$db->exec('UPDATE research_projects SET spend_cap_usd=0.05 WHERE id=1');$calls=count(\AIcontrol\InvestigationWire::$bodies);
 $capped=$engine->discussConcept($run,$a,'A capped question must not dispatch.');$note=end($capped['nodes']);verify($note['status']==='incomplete'&&count(\AIcontrol\InvestigationWire::$bodies)===$calls,'Project spend cap bypassed');
 $db->exec('UPDATE research_requests SET estimated_usd='.(float)$cost.' WHERE id=(SELECT MIN(id) FROM research_requests)');$db->exec('UPDATE research_projects SET spend_cap_usd=5 WHERE id=1');
 \AIcontrol\InvestigationWire::$handler=static function($body)use($engine,$run){$engine->stop($run);return reply('LATE-RESPONSE-CANARY');};
 $snapshot=$engine->discussConcept($run,$a,'Stop this pending question.');$last=end($snapshot['nodes']);verify($last['status']==='uncertain'&&!str_contains($last['content'],'LATE-RESPONSE-CANARY'),'Late response applied after Stop');
 verify($snapshot['run']['status']==='complete'&&(int)$snapshot['run']['evidence_frozen']===1,'Stopping a conversation changed the completed research result');verify(count(\AIcontrol\InvestigationWire::$bodies)===5,'Unexpected automatic provider retry');
 $db->exec('UPDATE research_requests SET created_at=1');
 \AIcontrol\InvestigationWire::$handler=static function($body){
  preg_match('/\nCurrent turn ID: (\d+)\n/',$body['input'],$match);$id=(int)$match[1];
  return reply(json_encode(['answer'=>'Rural travel costs may matter.','summary'=>[
   ['text'=>'Focus on rural hubs.','speaker'=>'user','turn_id'=>$id],
   ['text'=>'Foreign exchange.','speaker'=>'user','turn_id'=>999999],
  ]]));
 };
 $snapshot=$engine->discussConcept($run,$a,'PRIVATE CHAT TEXT: focus on rural hubs.');
 $latest=end($snapshot['nodes']);$turn=(int)$latest['id'];$saved=json_decode($latest['data_json'],true);
 verify($saved['summary']===[['text'=>'Focus on rural hubs.','speaker'=>'user','turn_id'=>$turn]]&&str_ends_with($latest['content'],'Rural travel costs may matter.'),'Chat reply and scoped summary were not saved separately');
 denied(fn()=>$engine->editChatSummary($run,$b,$turn,0,['Cross-branch edit']),'Cross-branch edit accepted');
 $engine->editChatSummary($run,$a,$turn,0,['Compare shared pickup with individual trips.']);
 denied(fn()=>$engine->editChatSummary($run,$a,$turn,0,['Stale edit']),'Stale summary edit accepted');
 $storeLegacyTurn=$db->prepare('UPDATE research_nodes SET data_json=? WHERE id=?');
 for($i=0;$i<7;$i++){
  $legacy=$engine->appendNode($run,$a,'learn','complete','Older conversation','Ordinary discussion.');
  $storeLegacyTurn->execute([json_encode(['kind'=>'concept_chat','question'=>'Routine detail '.$i]),$legacy]);
 }
 \AIcontrol\InvestigationWire::$handler=static function($body)use($turn){
  verify(str_contains($body['input'],'Compare shared pickup with individual trips.')&&!str_contains($body['input'],'PRIVATE CHAT TEXT'),'A correction outside the six-turn window was lost or the history exceeded its scope');
  return reply(json_encode(['answer'=>'Compare fuel costs on the same routes.','summary'=>[
   ['text'=>'Compare shared pickup with individual trips.','speaker'=>'researcher','turn_id'=>$turn],
  ]]));
 };
 $engine->discussConcept($run,$a,'What could the test measure?');
 $captures=[];
 \AIcontrol\InvestigationWire::$handler=static function($body)use(&$captures){$captures[]=json_decode($body['input'],true);return reply('{"ideas":[]}');};
 $engine->expandPathway($run,$a,true);$engine->expandPathway($run,$a);$engine->expandPathway($run,$b,true);
 verify($captures[0]['branch_chat_summary']===[['text'=>'Compare shared pickup with individual trips.','speaker'=>'researcher']],'Expansion lost the corrected summary or included the linked exchange');
 verify(!str_contains(json_encode($captures[0]),'PRIVATE CHAT TEXT')&&!isset($captures[1]['branch_chat_summary'],$captures[2]['branch_chat_summary'])&&!isset($captures[1]['branch_chat_summary'])&&!isset($captures[2]['branch_chat_summary']),'Raw chat or opted-out or sibling summary leaked into expansion');
 echo "PASS: $checks scoped concept chat, persistence, isolation, no tools/evidence mutations, frozen results, shared budget and Stop checks (synthetic provider)\n";
}catch(Throwable $error){fwrite(STDERR,$error->getMessage()."\n".$error->getTraceAsString()."\n");exit(1);}finally{foreach($dirs as $dir){foreach(glob($dir.'/*') as $file)@unlink($file);@rmdir($dir);}}
