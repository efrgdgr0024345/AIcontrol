<?php
declare(strict_types=1);

require __DIR__.'/investigation_fixtures.php';
require_once __DIR__.'/../src/PanelStore.php';
require_once __DIR__.'/../src/NasaProvider.php';

use AIcontrol\EverydayPathway;
use AIcontrol\NasaProvider;
use AIcontrol\NasaStore;
use AIcontrol\PanelStore;

function advice(string $intent): array
{
    return [
        'headline'=>'Observe the route after changing the label',
        'next_move'=>['summary'=>'Check the label on a narrow screen.','why_now'=>'The owner is changing a label.','record_refs'=>[$intent],'principle_ids'=>[]],
        'confidence_gap'=>'Narrow-screen behaviour is still unknown.',
        'assumptions'=>[],'unknowns'=>[],'owner_decisions'=>[],
        'payload'=>['objects'=>[],'promises'=>[],'risks'=>[],'decisions'=>[],'checks'=>[],'findings'=>[],'formality'=>[]],
    ];
}

try {
    [$dir]=fixture(true);
    $panel=new PanelStore($dir.'/panel.sqlite',true);
    $source=$panel->createProject('Small fix','Correct the archive label.');
    $store=new NasaStore($dir);
    denied(fn()=>$store->startEverydayForSource('project',$source,''),'A workspace started without an explicit selection');
    verify(!$store->rows('SELECT id FROM nasa_projects'),'Failed start reserved a workspace');
    $id=$store->startEverydayForSource('project',$source,'scratch','Correct one label.','UI, tiny, UI');
    $revision=static fn()=> (int)$store->project($id)['revision'];
    $state=$store->engineeringState($id);
    $intent=$state['groups']['intent'][0];
    verify($state['profile']['pathway']==='scratch'&&count($state['objects'])===1&&$intent['payload']['tags']===['UI','tiny']&&!$store->items($id),'Scratch acquired formal records or lost its owner tags');
    denied(fn()=>$store->startEverydayForSource('project',$source,'structured'),'A second start silently changed the pathway');

    $store->recordIntentResult($id,1,$revision(),'observation','The label wraps at 320 pixels.');
    $store->recordIntentResult($id,1,$revision(),'result','The corrected label is readable.');
    $store->recordIntentResult($id,1,$revision(),'owner_marked_done','');
    verify($store->engineeringWorkspace($id)['intent_marked_done']&&!$store->items($id),'Owner completion created or verified a promise');
    $pack=$store->contextPack($id);
    verify($pack['pathway']==='scratch'&&$pack['posture']['single_next_move']['action']==='review_scratch_result'&&$pack['operating_model']['results'][0]['intent_ref']===$intent['ref']&&$pack['operating_model']['results'][0]['commitment_ref']===null,'Scratch context pack lost its intent result or requested formal planning');

    $calls=0;
    $reply=advice($intent['ref']);
    $provider=new NasaProvider($store,static function (array $body) use (&$calls,&$reply): array {
        $calls++;
        return reply(json_encode($reply,JSON_THROW_ON_ERROR));
    });
    denied(fn()=>$provider->run($id,'cycle'),'Scratch requested a formal cycle');
    denied(fn()=>$provider->run($id,'review'),'Scratch requested the NASA Managed proposal contract');
    verify($calls===0,'A disallowed action reached the provider');
    $scratchBody=$provider->body($id,'posture',[]);
    verify($scratchBody['text']['format']['schema']['properties']['payload']['properties']['objects']['maxItems']===0&&str_contains($scratchBody['instructions'],'owner chose Scratch'),'Scratch prompt or schema inherited formal objects');
    $reply['pathway']='structured';
    denied(fn()=>$provider->run($id,'posture'),'Provider selected a pathway through the response');
    unset($reply['pathway']);
    $pending='EPROP-'.$provider->run($id,'posture');
    verify($store->engineeringProfile($id)['pathway']==='scratch'&&$store->everydayProposal($id,$pending)['status']==='pending','Advice changed the owner pathway');

    $before=$store->engineeringState($id,true);
    $store->setEngineeringPathway($id,'focused','',$revision());
    $focused=$store->engineeringState($id,true);
    verify($focused['object_history']===$before['object_history']&&$focused['result_history']===$before['result_history']&&$focused['profile']['pathway']==='focused','Scratch promotion modified earlier records');
    verify($focused['profile']['pathway_changed_at']>0&&str_contains($focused['profile']['pathway_change_reason'],'Scratch'),'Owner promotion lacked an audit trail');
    denied(fn()=>$store->decideEverydayProposal($id,$pending,1,'adopt'),'Advice based on Scratch remained adoptable');
    $store->decideEverydayProposal($id,$pending,1,'reject');

    $reply=advice($intent['ref']);
    $reply['next_move']['principle_ids']=['planning'];
    $reply['payload']['objects']=[
        ['local_id'=>'cycle','kind'=>'cycle','title'=>'Check the label','content'=>'Look at one narrow screen.','record_refs'=>[],'principle_ids'=>[],
            'details'=>['outcome'=>'Read the label.','scope'=>'','exclusions'=>'','entry_questions'=>[],'success_questions'=>[],'commitment_refs'=>[],'dependency_refs'=>[]]],
        ['local_id'=>'route','kind'=>'pathway','title'=>'One quick check','content'=>'Observe the label.','record_refs'=>[],'principle_ids'=>[],
            'details'=>['significant_outcome'=>'Readable label.','why_route'=>'The change is small.','cycle_refs'=>['new:cycle'],'dependencies'=>[],'uncertainties'=>[]]],
    ];
    $key='EPROP-'.$provider->run($id,'pathway');
    $store->decideEverydayProposal($id,$key,1,'adopt');
    $cycle=$store->engineeringWorkspace($id)['current_cycle'];
    verify($cycle['state']==='planned'&&$cycle['payload']['formality']==='focused'&&!EverydayPathway::isForecast($cycle),'A one-cycle Focused pathway was formal, empty or auto-started');
    $store->transitionCycle($id,$cycle['key'],1,'start','Check the label.',[],$revision());
    $store->transitionCycle($id,$cycle['key'],2,'close','The owner reviewed the result.',[],$revision());

    $promise=$store->saveRecord($id,'requirement','','Readable label','The archive label remains readable.','unverified',
        ['source'=>'Owner intent','method'=>'inspection','required_scope'=>'manual'],0);
    $data=json_decode($store->current($id,'requirement',$promise)['data_json'],true,64,JSON_THROW_ON_ERROR);
    verify($data['formality']==='focused'&&!isset($data['configuration_required'])&&!$store->isVerifiedRequirement($id,$store->current($id,'requirement',$promise)),'Focused creation forced an exact configuration or confirmed itself');
    $observation=['content'=>'The label was readable on one screen.','reference'=>'Owner screen check','scope'=>'manual'];
    denied(fn()=>$store->verifyFocusedPromise($id,$promise,1,$revision(),$observation,''),'Focus closed a promise without owner confirmation');
    denied(fn()=>$store->verifyFocusedPromise($id,$promise,1,$revision(),array_replace($observation,['scope'=>'fixture']),'1'),'Wrong evidence scope satisfied a Focused promise');
    verify(!$store->provenance($id,'requirement',$promise),'Rejected verification saved supporting evidence');
    $store->verifyFocusedPromise($id,$promise,1,$revision(),$observation,'1');
    $verified=$store->current($id,'requirement',$promise);
    verify($store->isVerifiedRequirement($id,$verified),'A Focused observation with matching scope required an exact build');

    $before=$store->engineeringState($id,true);
    $risk=$store->saveRecord($id,'risk','','Unreviewed release risk','A release dependency may fail.','open',
        ['owner'=>'Owner','mitigation'=>'Confirm the dependency.','likelihood'=>5,'consequence'=>5,'residual_likelihood'=>5,'residual_consequence'=>4],0);
    $store->setEngineeringPathway($id,'structured','Release now affects another workspace.',$revision());
    $after=$store->engineeringState($id,true);
    verify($after['object_history']===$before['object_history']&&$after['result_history']===$before['result_history']&&$store->current($id,'requirement',$promise)===$verified&&$store->isVerifiedRequirement($id,$verified),'Promotion invented configuration, modified history or changed lower-formality proof');
    $formal=$store->saveRecord($id,'requirement','','Release check','The release shall retain the archive.','unverified',['source'=>'Owner','method'=>'test'],0);
    $formalData=json_decode($store->current($id,'requirement',$formal)['data_json'],true,64,JSON_THROW_ON_ERROR);
    verify($formalData['configuration_required']&&$formalData['formality']==='structured','New Structured promise escaped formal proof rules');
    denied(fn()=>$store->verifyFocusedPromise($id,$formal,1,$revision(),$observation,'1'),'A Structured promise used lightweight verification');
    denied(fn()=>$store->setEngineeringPathway($id,'focused','',$revision()),'A demotion omitted the owner reason');
    denied(fn()=>$store->setEngineeringPathway($id,'focused','Reduce ceremony.',$revision()),'Demotion bypassed an open high-severity risk');
    $store->saveRecord($id,'risk',$risk,'Unreviewed release risk','A release dependency may fail.','closed',
        ['owner'=>'Owner','mitigation'=>'Dependency reviewed.','likelihood'=>5,'consequence'=>5,'residual_likelihood'=>1,'residual_consequence'=>1],1);
    denied(fn()=>$store->setEngineeringPathway($id,'scratch','Return to notes.',$revision()),'Demotion orphaned a formal promise');
    $store->setEngineeringPathway($id,'focused','Continue the focused fix with the release promise visible.',$revision());
    verify($store->engineeringProfile($id)['pathway']==='focused'&&$store->current($id,'requirement',$formal)['data_json']===json_encode($formalData,JSON_THROW_ON_ERROR),'Soft demotion loosened the formal promise');

    $freshLegacy=$store->start('project',$panel->createProject('Legacy intent only','An early brief.'));
    $formalLegacy=$store->start('project',$panel->createProject('Legacy formal work','A saved release artifact.'));
    $managed=$store->start('project',$panel->createProject('Legacy NASA Managed','Keep NASA Managed.'));
    $store->saveArtifact($formalLegacy,'conops','Retained artifact','reviewed',0);
    $store->db->exec('DROP TABLE engineering_profile_versions;
        CREATE TABLE engineering_profile_versions(
        id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES nasa_projects(id) ON DELETE CASCADE, version INTEGER NOT NULL,
        mode TEXT NOT NULL, reason TEXT NOT NULL, exposure TEXT NOT NULL, revisit TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL,
        UNIQUE(project_id,version))');
    foreach([$freshLegacy,$formalLegacy] as $legacy){
        $store->execute("INSERT INTO engineering_profile_versions(project_id,version,mode,reason,exposure,revisit,created_by,created_at)
            VALUES(?,1,'everyday','Prior decision','Unknown','Next release','owner',?)",[$legacy,100]);
    }
    $upgraded=new NasaStore($dir);
    verify($upgraded->engineeringProfile($freshLegacy)['pathway']==='focused'&&$upgraded->engineeringProfile($formalLegacy)['pathway']==='structured','Migration did not keep the prior formal policy and offer Focused for intent-only work');
    verify($upgraded->engineeringProfile($managed)['mode']==='rigorous','Migration changed a NASA Managed workspace');
    $history=$upgraded->engineeringState($formalLegacy,true)['profile_history'];
    verify(count($history)===2&&$history[0]['created_at']===100&&$history[0]['pathway']===null&&$history[1]['created_by']==='system_migration','Migration overwrote history or attributed itself to the owner');
    verify((new NasaStore($dir))->engineeringProfile($formalLegacy)['version']===2,'Repeated opening reran the migration');
    echo "PASS: $checks pathway guards, light and formal verification, promotion, history, advice and migration checks\n";
} catch(Throwable $error) {
    fwrite(STDERR,$error->getMessage()."\n".$error->getTraceAsString()."\n");
    exit(1);
} finally {
    foreach($dirs as $directory){
        foreach(glob($directory.'/*') as $file)@unlink($file);
        @rmdir($directory);
    }
}
