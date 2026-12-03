<?php
declare(strict_types=1);
namespace AIcontrol;
use AIcontrolWorkspaceUi as Ui;

/** Everyday work is an owner-led pathway, with progressive reading and native forms. */
final class EverydayEngineeringView
{
    private static int $field=0;
    private static string $csrf='';
    private static int $project=0;
    private static function e(mixed $value): string {return Ui::e((string)$value);}
    private static function form(string $action,array $fields=[],bool $ai=false): void
    {
        echo '<form method="post" enctype="multipart/form-data" action="/loader.php?view=nasa" data-everyday-form'.($ai?' data-everyday-ai':'').'>'.self::$csrf;
        foreach(['action'=>$action,'nasa_project'=>self::$project]+$fields as $key=>$value)echo '<input type="hidden" name="'.self::e($key).'" value="'.self::e($value).'">';
    }
    private static function input(string $name,string $label,string $value='',int $max=160,bool $area=false,bool $required=true): void
    {
        $id='everyday-field-'.++self::$field;echo '<label class="form-label" for="'.$id.'">'.self::e($label).'</label>';
        if($area)echo '<textarea class="form-control" id="'.$id.'" name="'.self::e($name).'" maxlength="'.$max.'" rows="4"'.($required?' required':'').'>'.self::e($value).'</textarea>';
        else echo '<input class="form-control" id="'.$id.'" name="'.self::e($name).'" maxlength="'.$max.'" value="'.self::e($value).'"'.($required?' required':'').'>';
    }
    private static function submit(string $label,string $class='btn-outline-primary',bool $disabled=false): void {echo '<button class="btn '.$class.'"'.($disabled?' disabled':'').'>'.self::e($label).'</button></form>';}
    private static function chip(string $label,string $level=''): string {return '<span class="nasa-chip '.self::e($level).'">'.self::e($label).'</span>';}
    private static function select(string $name, string $label, array $choices, string $selected = ''): void
    {
        $id='everyday-field-'.++self::$field;
        echo '<label class="form-label" for="'.$id.'">'.self::e($label).'</label><select class="form-select" id="'.$id.'" name="'.self::e($name).'" required>';
        foreach($choices as $value=>$text)echo '<option value="'.self::e($value).'"'.((string)$value===$selected?' selected':'').'>'.self::e($text).'</option>';
        echo '</select>';
    }

    public static function pathwayChoices(string $prefix, string $selected = EverydayPathway::DEFAULT): void
    {
        echo '<fieldset class="ee-pathway-options"><legend class="form-label">Choose a pathway</legend>';
        foreach(EverydayPathway::CHOICES as $value=>[$label,$description]){
            $id=$prefix.'-'.$value;
            echo '<div><label for="'.$id.'"><input type="radio" id="'.$id.'" name="pathway" value="'.$value.'" aria-describedby="'.$id.'-description" required'.($selected===$value?' checked':'').'> '.self::e($label).'</label><p id="'.$id.'-description">'.self::e($description).'</p></div>';
        }
        echo '</fieldset>';
    }

    private static function pathwaySuggestion(array $project, array $w = []): void
    {
        $reason = null;
        foreach ($w['working_items'] ?? [] as $item) {
            if($item['created_by']==='ai_draft'||$item['kind']!=='risk'||$item['status']!=='open')continue;
            $score=NasaStore::riskScore($item['data']);
            if ($score === null || $score >= 15) {
                $reason='Consider Structured while '.$item['item_key'].' has high or unassessed exposure.';
                break;
            }
        }
        if ($reason===null &&
            (!empty($project['linked_research_id'])||($project['kind']??'')==='research'||self::promotionFields())) {
            $reason='Consider Focused for linked research. You can record what you observed and verify the promise it supports.';
        }
        if($reason===null&&($w['intent_marked_done']??false))$reason='Scratch suited work you already marked done. Consider it for a follow-up of similar size and risk.';
        $reason??='Focused suits a scoped change and gives you room to record an observation and confirm what works.';
        echo '<details class="ee-pathway-suggestion"><summary>Suggest a pathway</summary><p>'.self::e($reason).' You choose which pathway to use.</p></details>';
    }
    private static function scopeLabel(string $scope): string
    {
        return ['unknown'=>'Not established','fixture'=>'Synthetic fixture only','synthetic_fixture'=>'Synthetic fixture only','local'=>'Local test environment','local_test'=>'Local test environment','live_provider'=>'Live provider request','hosted'=>'Hosted website','hosted_test'=>'Hosted website','manual'=>'Manual user observation','user_observation'=>'Manual user observation','web_source'=>'Captured web source, not a local/hosted test','other'=>'Other explicitly recorded scope'][$scope]??str_replace('_',' ',$scope);
    }
    private static function textList(array $items,string $empty=''): void
    {
        if(!$items){if($empty!=='')echo '<p class="nasa-hint">'.self::e($empty).'</p>';return;}
        echo '<ul>';foreach($items as $item)if(is_scalar($item))echo '<li>'.self::e($item).'</li>';echo '</ul>';
    }
    private static function picker(array $data,?array $source): void
    {
        echo '<form method="get" action="/loader.php" class="nasa-project-picker"><input type="hidden" name="view" value="nasa"><label for="everyday-project">Project</label><select class="form-select" id="everyday-project" name="source">';
        foreach($data['sources']??[] as $candidate){$key=$candidate['kind'].':'.$candidate['id'];$selected=$source&&$key===($source['kind']??$source['source_kind']??'').':'.($source['id']??$source['source_id']??'');echo '<option value="'.self::e($key).'"'.($selected?' selected':'').'>'.self::e($candidate['name'].' · '.($candidate['kind']==='research'?'Research':'Tasks')).'</option>';}
        echo '</select><button class="btn btn-outline-primary">Open project</button></form>';
    }
    private static function promotionFields(): array
    {
        $fields=[];foreach(['promote_run','promote_node'] as $name){$value=$_GET[$name]??null;if(!is_string($value)||!preg_match('/^[1-9][0-9]{0,9}$/D',$value))return [];$fields[$name]=$value;}return $fields;
    }
    private static function cyclePicker(array $cycles,array $selected): void
    {
        echo '<form method="get" action="/loader.php#everyday-cycle" class="nasa-project-picker"><input type="hidden" name="view" value="nasa"><input type="hidden" name="nasa_project" value="'.self::$project.'"><label for="everyday-cycle-inspection">Inspect an adopted cycle</label><select class="form-select" id="everyday-cycle-inspection" name="engineering_cycle">';
        foreach($cycles as $cycle){$key=$cycle['object_key']??$cycle['key'];$forecast=EverydayPathway::isForecast($cycle);echo '<option value="'.self::e($key).'"'.($key===($selected['object_key']??$selected['key'])?' selected':'').'>'.self::e($key.' · '.$cycle['title'].' · '.($forecast?'forecast / no commitments':str_replace('_',' ',$cycle['state']))).'</option>';}
        echo '</select><button class="btn btn-outline-primary">Inspect cycle</button></form><p class="nasa-hint">Inspection changes only what you are reading. Starting or changing a cycle still requires a separate owner decision.</p>';
    }
    public static function welcome(array $data,string $csrf): void
    {
        self::$csrf=$csrf;self::$project=0;self::$field=0;$source=$data['source']??null;
        echo '<div class="nasa-workspace everyday-workspace" data-everyday-workspace><div class="nasa-intro"><h2>Start engineering work</h2></div>';
        self::picker($data,$source);
        echo '<article class="card"><div class="card-body">';
        if($source){
            echo '<h3>'.self::e($source['name']).'</h3>';
            self::form('nasa_everyday_start',['source_kind'=>$source['kind'],'source_id'=>$source['id']]+self::promotionFields());
            self::pathwayChoices('new-pathway');
            self::pathwaySuggestion($source);
            self::input('intent','Intent',mb_strcut($source['brief'],0,5000,'UTF-8'),5000,true);
            self::input('tags','Tags (optional, comma-separated)','',400,false,false);
            self::submit('Start everyday workspace','btn-primary');
            $link='/loader.php?view=nasa&source='.$source['kind'].':'.$source['id'].'&nasa_mode=rigorous';
            foreach(self::promotionFields() as $name=>$value)$link.='&'.$name.'='.$value;
            echo '<p>Use <a href="'.self::e($link).'">NASA Managed</a> for phase gates and baselines.</p>';
        }
        else echo '<p>Create a task or research project first.</p><a class="btn btn-primary" href="/loader.php?view=projects#new-project">Create task project</a> <a class="btn btn-outline-primary" href="/loader.php?view=research&amp;new=1">Create research project</a>';
        echo '</div></article></div>';
    }
    private static function objectData(array $object): array {return is_array($object['payload']??null)?$object['payload']:(is_array($object['data']??null)?$object['data']:[]);}
    private static function details(array $details): void
    {
        $labels=['outcome'=>'Outcome','scope'=>'Scope','exclusions'=>'Outside this cycle','entry_questions'=>'Entry questions','success_questions'=>'Success questions','entry'=>'Entry questions','success'=>'Success questions','planned_checks'=>'Planned checks','goal'=>'Goal','dependencies'=>'Dependencies','promise_refs'=>'Promises','risk_refs'=>'Risks','verification'=>'Verification approach','validation'=>'User validation approach','responsibilities'=>'Responsibilities','review_rhythm'=>'Review rhythm','release_rules'=>'Release agreement','constraints'=>'Constraints','non_goals'=>'Non-goals','users'=>'People this serves','checks'=>'Planned checks','significant_outcome'=>'Significant outcome','why_route'=>'Why this route','uncertainties'=>'Uncertainties that could change the route','cycle_refs'=>'Forecast cycle references','commitment_refs'=>'Chosen commitments','dependency_refs'=>'Dependencies','problem'=>'Problem to solve','boundaries'=>'Boundaries','evidence_rule'=>'Evidence agreement','change_rule'=>'Change agreement','release_rule'=>'Release agreement'];
        foreach($details as $key=>$value){if(!isset($labels[$key]))continue;echo '<h5>'.self::e($labels[$key]).'</h5>';if($key==='dependencies'&&is_array($value)){echo '<ul>';foreach($value as $dependency)if(is_array($dependency))echo '<li>'.self::e(($dependency['cycle_ref']??'Cycle').' depends on '.implode(', ',$dependency['depends_on']??[])).'</li>';echo '</ul>';}elseif(is_array($value))self::textList($value);elseif(is_scalar($value))echo '<p class="nasa-prewrap">'.self::e($value).'</p>';}
    }
    private static function ai(string $operation,string $label,bool $primary=false): void
    {
        self::form('nasa_everyday_ai',['operation'=>$operation],true);self::submit($label,$primary?'btn-primary':'btn-outline-primary',!AgentRunner::configured());
    }
    private static function editObject(array $object,array $s,string $pathway): void
    {
        echo '<details><summary>Edit owner '.self::e($object['kind']==='intent'?'intent':'working agreement').'</summary><p>Save a new owner version. Pending advice based on an older intent or agreement must be reviewed again.</p>';
        $isIntent=$object['kind']==='intent';
        self::form('nasa_everyday_object',['object_key'=>$object['object_key']??$object['key'],'version'=>$object['version'],'revision'=>$s['project']['revision']]);
        if($pathway!=='scratch')self::input('title','Record title',$object['title'],160);
        self::input('content',$isIntent?($pathway==='scratch'?'Intent':'Intent, desired outcome and boundaries'):'Working agreement',$object['content'],$isIntent?5000:3000,true);
        if($isIntent)self::input('tags','Tags (optional, comma-separated)',implode(', ',self::objectData($object)['tags']??[]),400,false,false);
        self::submit('Save owner record version','btn-outline-primary');echo '</details>';
    }
    private static function objectCard(array $object,string $label='',bool $inspect=false): void
    {
        echo '<article class="card everyday-object" data-everyday-object="'.self::e($object['object_key']??$object['key']??'').'"><div class="card-body"><h4>'.self::e($object['title']??$label).'</h4>'.self::chip(str_replace('_',' ',$object['state']??'planned')).'<p class="nasa-prewrap"><strong>Saved planning description:</strong> '.self::e($object['content']??'').'</p>';
        $payload=self::objectData($object);self::details($payload['details']??$payload);echo '<p class="nasa-hint">'.self::e(($object['object_key']??$object['key']??'').' · version '.($object['version']??1).' · '.str_replace('_',' ',$object['created_by']??'owner')).'</p>';if($inspect)echo '<a href="/loader.php?view=nasa&amp;nasa_project='.self::$project.'&amp;engineering_cycle='.self::e($object['object_key']??$object['key']).'#everyday-cycle">Inspect '.self::e($object['object_key']??$object['key']).'</a>';echo '</div></article>';
    }
    private static function route(array $cycles,?array $active,?array $pathway): void
    {
        if(!$cycles)return;$byKey=[];$names=[];foreach($cycles as $cycle){$key=$cycle['object_key']??$cycle['key'];$byKey[$key]=$cycle;$names[$key]=$cycle['title'];}$p=$pathway?self::objectData($pathway):[];$p=$p['details']??$p;$ordered=[];$extra=$byKey;$dependencies=[];
        foreach($p['cycle_refs']??[] as $ref){$parts=explode(':',$ref);if(($parts[0]??'')==='cycle'&&isset($parts[1],$byKey[$parts[1]])){$ordered[$parts[1]]=$byKey[$parts[1]];unset($extra[$parts[1]]);}}
        foreach($p['dependencies']??[] as $dependency)if(is_array($dependency)){$parts=explode(':',$dependency['cycle_ref']??'');if(isset($parts[1]))$dependencies[$parts[1]]=array_merge($dependencies[$parts[1]]??[],$dependency['depends_on']??[]);}
        foreach([['cycles'=>$ordered,'title'=>'Current adopted pathway','ordered'=>true],['cycles'=>$extra,'title'=>'Other retained cycles','ordered'=>false]] as $group){if(!$group['cycles'])continue;echo '<h4>'.self::e($group['title']).'</h4><ol class="ee-route'.($group['ordered']?'':' ee-retained-cycles').'" aria-label="'.self::e($group['title']).'">';$index=0;
            foreach($group['cycles'] as $key=>$cycle){$d=self::objectData($cycle);$d=$d['details']??$d;$forecast=$cycle['state']==='planned'&&EverydayPathway::isForecast($cycle);$isCurrent=$active&&$key===($active['object_key']??$active['key']);$closed=str_starts_with($cycle['state'],'closed');$state=match($cycle['state']){'active'=>'Active cycle','in_review'=>'In owner review','paused'=>'Paused cycle',default=>$forecast?'Forecast · no commitments':str_replace('_',' ',$cycle['state'])};
                echo '<li class="ee-route-step'.($isCurrent?' is-active':($closed?' is-closed':($forecast?' is-forecast':''))).'"><span class="ee-step-number" aria-hidden="true">'.($group['ordered']?++$index:'+').'</span><article class="ee-route-card"><div class="ee-route-heading">'.self::chip($state).'<h4>'.self::e($cycle['title']).'</h4></div><p class="ee-route-outcome">'.self::e($d['outcome']??$cycle['content']).'</p>';
                $descriptions=[];foreach(array_unique(array_merge($d['dependency_refs']??[],$dependencies[$key]??[])) as $ref){$parts=explode(':',$ref);$descriptions[]=isset($parts[1],$names[$parts[1]])?$names[$parts[1]].' ('.$parts[1].')':$ref;}echo '<p class="ee-route-dependencies"><strong>Depends on:</strong> '.self::e($descriptions?implode(' · ',$descriptions):'No explicit dependency recorded').'</p><a class="ee-inspect" href="/loader.php?view=nasa&amp;nasa_project='.self::$project.'&amp;engineering_cycle='.self::e($key).'#everyday-cycle">Inspect '.self::e($key).'</a><details class="ee-route-detail"><summary>Scope, questions and saved plan</summary>';self::objectCard($cycle);echo '</details></article></li>';
            }echo '</ol>';
        }echo '<p class="nasa-hint">Numbered cycles follow the current adopted pathway. Other retained cycles remain available separately. Explicit dependencies show what each cycle relies on; a forecast is not a commitment or completed work.</p>';
    }
    private static function proofTrail(array $r,array $links,array $w,bool $verified): void
    {
        $checks=[];foreach($w['links']??[] as $link){if(($link['relation']??'')!=='planned_check'||($link['status']??'')!=='active')continue;foreach($link['payload']['promise_refs']??[] as $ref)if($ref==='requirement:'.$r['item_key'].':v'.$r['version']){$checks[]=$link['payload']['title']??'Saved planned check';break;}}
        $evidence=array_values(array_filter($links,static fn($l)=>(bool)($l['eligible_evidence']??false)));$currentReviews=array_values(array_filter($evidence,static fn($l)=>($l['reviewed']??false)&&($l['source_current']??false)&&($l['subject_current']??false)));$historicReviews=array_filter($evidence,static fn($l)=>(bool)($l['reviewed']??false));
        $focused=($r['data']['formality']??null)==='focused'&&!($r['data']['configuration_required']??false);
        $verification=$verified?($focused?'Explicit owner confirmation against the reviewed observation':'Owner-confirmed with the required evidence'):'Unverified · explicit owner confirmation and compatible evidence required';
        $steps=[['Promise',$r['item_key'].' · owner-adopted · v'.$r['version'],true],['Planned check',$checks?implode(' · ',$checks).' · saved plan, not a result':'Method · '.$r['data']['method'],(bool)$checks],['Observation',$evidence?count($evidence).' linked evidence record'.(count($evidence)===1?'':'s').' · inspect scope and limitations':'No eligible evidence linked; work reports alone do not qualify',(bool)$evidence],['Owner review',$currentReviews?'Review recorded · current subject/source match':($historicReviews?'Historical review retained · no current match':'No current evidence review recorded'),(bool)$currentReviews],['Verification',$verification,$verified]];
        if($focused)array_splice($steps,1,1);
        echo '<ol class="ee-evidence-trail" aria-label="Evidence trail for '.self::e($r['item_key']).'">';foreach($steps as $index=>[$title,$detail,$recorded])echo '<li class="ee-evidence-step '.($recorded?'is-recorded':'is-missing').($title==='Verification'&&$verified?' is-verified':'').'"><span class="ee-evidence-number" aria-hidden="true">'.($index+1).'</span><strong>'.self::e($title).'</strong><span>'.self::e($detail).'</span></li>';echo '</ol>';
    }
    private static function proposal(array $proposal): void
    {
        $p=$proposal['payload'];$pending=$proposal['status']==='pending';$fresh=(bool)($proposal['fresh']??false);$fields=['proposal_key'=>$proposal['proposal_key'],'version'=>$proposal['version']];
        echo '<article class="card everyday-proposal"><details'.($pending?' open':'').'><summary>'.self::e($proposal['proposal_key'].' · v'.$proposal['version'].' · '.str_replace('_',' ',$proposal['status'])).'</summary><div class="card-body"><h3>'.self::e($p['headline']).'</h3>'.self::chip($pending?'AI proposal · not adopted':'Owner disposition retained',$pending?'medium':'');
        echo '<h4>What next?</h4><p>'.self::e($p['next_move']['summary']).'</p><h4>Why now?</h4><p>'.self::e($p['next_move']['why_now']).'</p><h4>What would increase confidence?</h4><p>'.self::e($p['confidence_gap']).'</p>';
        foreach($p['owner_decisions'] as $decision)echo '<div class="nasa-finding"><h4>Your decision</h4><p>'.self::e($decision['question']).'</p><p class="nasa-hint">'.self::e($decision['consequence']).'</p></div>';
        if($pending&&!$fresh)echo '<p role="status">Project context changed. This proposal is retained for inspection; request a fresh proposal before adopting it.</p>';
        echo '<details><summary>Inspect the proposed change set</summary>';
        foreach($p['payload']['objects'] as $o){echo '<h4>'.self::e(ucfirst($o['kind']).' · '.$o['title']).'</h4><p class="nasa-prewrap">'.self::e($o['content']).'</p>';self::details($o['details']??[]);}
        foreach(['promises'=>'Proposed promises','risks'=>'Proposed risks','decisions'=>'Proposed decisions','checks'=>'Planned checks','findings'=>'Assessment findings','formality'=>'Proposed level of rigor'] as $key=>$title){$rows=$p['payload'][$key]??[];if(!$rows)continue;echo '<h4>'.self::e($title).'</h4>';foreach($rows as $row){echo '<div class="nasa-finding">';foreach($row as $field=>$value)if(is_scalar($value))echo '<p><strong>'.self::e(ucfirst(str_replace('_',' ',$field))).':</strong> '.self::e($value).'</p>';echo '</div>';}}
        echo '</details><details><summary>Assumptions and unknowns</summary><h4>Assumptions to confirm</h4>';self::textList($p['assumptions'],'None recorded in this proposal.');echo '<h4>Unknowns</h4>';self::textList($p['unknowns'],'None recorded; this does not establish completeness.');echo '</details>';
        echo '<a href="#everyday-why" data-everyday-open="why">Why this? Inspect the project and handbook trace</a>';
        if($pending){echo '<div class="nasa-package-actions">';self::form('nasa_everyday_proposal_accept',$fields);self::submit('Adopt this proposal as planning','btn-primary',!$fresh);self::form('nasa_everyday_proposal_reject',$fields);self::submit('Reject proposal','btn-outline-secondary');echo '</div><p class="nasa-hint">Adoption does not start a cycle, verify a promise, accept risk or execute work.</p>';
            if($fresh){echo '<details><summary>Advanced: edit the structured proposal</summary><p>Editing appends a pending version. Review and adopt the saved version separately.</p>';self::form('nasa_everyday_proposal_edit',$fields);self::input('proposal_json','Proposal JSON (compact to fit the bounded review)',json_encode($p,JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR),12000,true);self::submit('Save edited proposal','btn-outline-primary');echo '</details>';}}
        echo '</div></details></article>';
    }
    private static function reference(string $reference,array $s,array $w): void
    {
        $found=null;foreach(array_merge($s['items']??[],$w['objects']??[]) as $r){$key=$r['item_key']??$r['object_key']??$r['key']??'';$kind=$r['kind']??'';if($reference===$kind.':'.$key.':v'.($r['version']??1)){$found=$r;break;}}
        echo '<li><strong>'.self::e($found['title']??$reference).'</strong><p class="nasa-hint">'.self::e($reference).'</p>';if($found)echo '<p class="nasa-prewrap">'.self::e(mb_strcut($found['content']??'',0,1000,'UTF-8')).'</p>';else echo '<p class="nasa-hint">This reference is part of the retained proposal. Inspect its recorded context and version before adoption.</p>';echo '</li>';
    }
    private static function principles(array $ids): void
    {
        $catalog=class_exists(EverydayPrompt::class)?EverydayPrompt::principles():[];
        foreach($ids as $id){$principle=$catalog[$id]??null;if(!$principle){echo '<p>'.self::e(str_replace('_',' ',$id)).'</p>';continue;}
            $title=$principle['title']??$principle['name']??str_replace('_',' ',$id);$ref=$principle['ref']??$principle['reference']??'';$explanation=$principle['application']??$principle['detail']??$principle['description']??$principle['control']??$principle['short']??'';
            echo '<div class="nasa-finding"><h4>'.self::e($title).'</h4>';if(is_string($explanation))echo '<p>'.self::e($explanation).'</p>';echo '<p class="nasa-hint">Handbook '.self::e(is_array($ref)?implode(', ',$ref):$ref).' · knowledge '.self::e(NasaKnowledge::VERSION).'</p></div>';
        }
    }
    private static function cycleControls(array $cycle,array $commitments,array $s): void
    {
        echo '<details><summary>Owner cycle decision</summary><p>State changes retain the commitment configuration and a reason. Unresolved work must be explicitly carried, deferred or superseded when replanning or closing.</p>';
        self::form('nasa_everyday_cycle',['cycle_key'=>$cycle['object_key']??$cycle['key'],'version'=>$cycle['version'],'revision'=>$s['project']['revision']]);
        $focused=(self::objectData($cycle)['formality']??null)==='focused';
        $id='everyday-field-'.++self::$field;echo '<label for="'.$id.'">What should happen to this cycle?</label><select class="form-select" id="'.$id.'" name="transition">';foreach(['start'=>'Start / resume this cycle','review'=>'Move to owner review','pause'=>'Pause this cycle','replan'=>'Replan this cycle','close'=>$focused?'Close this cycle':'Close with reviewed outcomes','close_incomplete'=>'Close as incomplete'] as $key=>$label)echo '<option value="'.$key.'">'.$label.'</option>';echo '</select>';self::input('reason','Reason, observed outcome and remaining limits','',2000,true);self::input('configuration_ref','Project configuration for this cycle (optional; separate from AIcontrol release)','',500,false,false);
        echo '<details><summary>Commitment dispositions for closure or replan</summary><p>Use the exact commitment keys shown below. Record whether each is carried, deferred with a trigger, or superseded by a named replacement.</p>';foreach($commitments as $c){$key=$c['key']??$c['object_key'];echo '<fieldset><legend>'.self::e($key.' · '.$c['title']).'</legend>';$field='everyday-field-'.++self::$field;echo '<label for="'.$field.'">Disposition for '.self::e($key).'</label><select class="form-select" name="dispositions['.self::e($key).'][action]" id="'.$field.'">';foreach(['carried_forward'=>'Carry forward unresolved','deferred'=>'Defer with a revisit trigger','superseded'=>'Supersede with a replacement','removed_from_scope'=>'Remove through an owner-decided scope choice'] as $action=>$label)echo '<option value="'.$action.'">'.$label.'</option>';echo '</select>';self::input('dispositions['.$key.'][reason]','Why this disposition?','',1600,true,false);self::input('dispositions['.$key.'][revisit]','When should it be revisited?','',1000,true,false);self::input('dispositions['.$key.'][replacement_ref]','Replacement or owner decision reference (when required)','',160,false,false);echo '</fieldset>';}echo '</details>';self::submit('Record owner cycle decision','btn-outline-primary');echo '</details>';
    }
    private static function observation(array $commitment,array $s): void
    {
        echo '<details><summary>Record what happened for '.self::e($commitment['title']).'</summary><p>This records an owner-reported work observation. It does not independently verify a promise or close the cycle.</p>';
        self::form('nasa_everyday_observation',['commitment_key'=>$commitment['object_key']??$commitment['key'],'version'=>$commitment['version'],'revision'=>$s['project']['revision']]);
        $field='everyday-field-'.++self::$field;echo '<label for="'.$field.'">Reported work state</label><select class="form-select" id="'.$field.'" name="state">';foreach(['reported_in_progress'=>'Reported in progress','reported_complete'=>'Reported complete','blocked'=>'Blocked','deferred'=>'Deferred'] as $state=>$label)echo '<option value="'.$state.'">'.$label.'</option>';echo '</select>';
        $focused=(self::objectData($commitment)['formality']??null)==='focused';
        self::input('source','Observation source or result reference','',1000,false,!$focused);
        $field='everyday-field-'.++self::$field;echo '<label for="'.$field.'">Observed scope</label><select class="form-select" id="'.$field.'" name="scope">';foreach(['unknown'=>'Not established — choose the observed scope','fixture'=>'Synthetic fixture only','local'=>'Local test environment','live_provider'=>'Live provider request','hosted'=>'Hosted website','manual'=>'Manual user observation'] as $scope=>$label)echo '<option value="'.$scope.'">'.$label.'</option>';echo '</select>';
        self::input('observation','What was actually reported or observed?','',2400,true);self::input('limitations','Limitations and what remains unproven','',1600,true,!$focused);self::input('configuration_ref','Tested project configuration (optional; never assume the control panel version)','',500,false,false);self::submit('Record owner-reported observation','btn-outline-primary');echo '</details>';
    }

    private const EVIDENCE_SCOPES = ['unknown'=>'Not captured','fixture'=>'Synthetic fixture','local'=>'Local environment','live_provider'=>'Live provider','hosted'=>'Hosted website','manual'=>'Manual user observation'];

    private static function createPromise(array $s, string $pathway): void
    {
        $structured=$pathway==='structured';
        echo '<details class="card ee-owner-form"><summary>Add a promise</summary><div class="card-body">';
        self::form('nasa_save_record',['kind'=>'requirement','version'=>0,'revision'=>$s['project']['revision'],'status'=>'unverified','source'=>'Owner planning decision']);
        self::input('title','Promise title');
        self::input('content','What behaviour will you verify?','',3000,true);
        self::select('method','How will you check it?',[''=>'Choose a method','test'=>'Test','analysis'=>'Analysis','inspection'=>'Inspection','demonstration'=>'Demonstration']);
        if(!$structured)echo '<details><summary>Evidence constraints (optional)</summary>';
        self::select('required_scope','Required evidence scope',self::EVIDENCE_SCOPES,'unknown');
        self::input('required_configuration_ref','Required project configuration','',500,false,false);
        if(!$structured)echo '</details>';
        else echo '<p class="nasa-hint">Record the required scope and exact configuration before verifying the promise.</p>';
        self::submit('Save unverified promise','btn-primary');
        echo '</div></details>';
    }

    private static function focusedVerification(array $r,array $s): void
    {
        echo '<details><summary>Verify '.self::e($r['item_key']).' with an observation</summary>';
        self::form('nasa_everyday_verify',['item_key'=>$r['item_key'],'version'=>$r['version'],'revision'=>$s['project']['revision']]);
        self::input('observation','What did you observe when you checked the promise?','',3000,true);
        self::input('evidence','Source or result reference','',1000);
        $optionalScope=($r['data']['required_scope']??'unknown')==='unknown';
        if($optionalScope)echo '<details><summary>Scope, tested build and limits (optional)</summary>';
        self::select('scope','Observed evidence scope',$optionalScope?self::EVIDENCE_SCOPES:[''=>'Choose the observed scope']+array_diff_key(self::EVIDENCE_SCOPES,['unknown'=>true]),$optionalScope?'unknown':'');
        self::input('configuration_ref','Tested project configuration','',500,false,false);
        self::input('limitations','Limitations','',1600,true,false);
        if($optionalScope)echo '</details>';
        echo '<label class="form-check"><input class="form-check-input" type="checkbox" name="verification_confirmed" value="1" required> I reviewed the observation and confirm it supports this promise.</label>';
        self::submit('Confirm promise verification','btn-primary');
        echo '</details>';
    }

    private static function verify(array $r,array $s): void
    {
        $d=$r['data'];$focused=($d['formality']??null)==='focused'&&!($d['configuration_required']??false);
        if($focused)self::focusedVerification($r,$s);
        echo '<details><summary>'.($focused?'Edit constraints or use separately reviewed evidence for ':'Owner verification decision for ').self::e($r['item_key']).'</summary><p>Use evidence reviewed against the current promise and its recorded constraints.</p>';
        self::form('nasa_save_record',['kind'=>'requirement','item_key'=>$r['item_key'],'version'=>$r['version'],'revision'=>$s['project']['revision'],'title'=>$r['title'],'content'=>$r['content'],'source'=>$d['source'],'method'=>$d['method'],'configuration_required'=>($d['configuration_required']??false)?'1':'0']);
        self::input('evidence','Actual evidence / result reference',$d['evidence']??'',2000,true,false);
        self::select('required_scope','Required evidence scope',self::EVIDENCE_SCOPES,$d['required_scope']??'unknown');
        self::input('required_configuration_ref','Project configuration required by this promise',$d['required_configuration_ref']??'',500,false,false);
        $id='everyday-field-'.++self::$field;echo '<label for="'.$id.'">Verification state</label><select class="form-select" id="'.$id.'" name="status"><option value="unverified">Unverified</option><option value="verified">Verified — explicitly confirmed by me</option></select>';
        $id='everyday-field-'.++self::$field;echo '<label for="'.$id.'"><input id="'.$id.'" type="checkbox" name="verification_confirmed" value="1"> I confirm the reviewed evidence supports this promise and its recorded constraints.</label>';self::submit('Save owner verification decision','btn-outline-primary');echo '</details>';
    }
    private static function risks(array $s,array $w): void
    {
        $risks=array_values(array_filter($w['working_items']??$s['items']??[],static fn($r)=>$r['kind']==='risk'&&$r['status']!=='closed'&&$r['created_by']!=='ai_draft'));
        echo '<article class="card"><div class="card-body"><h3>What could still get in the way?</h3>';
        if(!$risks)echo '<p>No owner-adopted risk assessment is recorded. This does not establish low risk or absence of uncertainty.</p>';
        foreach($risks as $risk){$d=$risk['data'];$assessed=($d['rating_status']??'assessed')!=='not_assessed'&&is_numeric($d['residual_likelihood']??null)&&is_numeric($d['residual_consequence']??null);echo '<div class="nasa-finding"><h4>'.self::e($risk['title']).'</h4>'.self::chip($assessed?'Recorded residual exposure: '.($d['residual_likelihood']*$d['residual_consequence']).'/25':'Residual exposure not assessed','medium').'<p>'.self::e($risk['content']).'</p><p><strong>Response:</strong> '.self::e($d['mitigation']??'Not recorded').'</p><p class="nasa-hint">State: '.self::e($risk['status']).'. A proposed response is not an observed reduction in risk.</p></div>';}
        echo '</div></article>';
    }
    private static function results(array $s,array $w): void
    {
        $pathway=EverydayPathway::active($w['profile']);
        $intent=$w['groups']['intent'][0]??null;
        $promises=array_values(array_filter($w['working_items']??$s['items']??[],static fn($r)=>$r['kind']==='requirement'&&$r['created_by']!=='ai_draft'));
        if($pathway!=='structured'&&$intent){
            echo '<h3>Observations and results</h3>';
            self::form('nasa_everyday_intent_result',['version'=>$intent['version'],'revision'=>$s['project']['revision']]);
            self::select('state','Record type',['observation'=>'Observation','result'=>'Result'],'observation');
            self::input('observation','What did you observe or learn?','',3000,true);
            self::submit('Save observation or result','btn-primary');
        }else echo '<h3>Results and verification</h3><p>Check each observation against the promise and its required scope and configuration.</p>';
        if($pathway!=='scratch')self::createPromise($s,$pathway);
        if($promises&&$pathway!=='structured')echo '<h3>Promises and verification</h3>';
        if(count($promises)>=3&&count(array_filter($s['items']??[],static fn($r)=>$r['verification_confirmed']??false))*2<count($promises)){
            echo '<p class="nasa-hint">Several promises are still unverified. Review the observations for any promises ready to confirm.</p>';
        }
        foreach($promises as $r){$verified=(bool)($r['verification_confirmed']??false);foreach($s['items']??[] as $current)if($current['kind']==='requirement'&&$current['item_key']===$r['item_key']&&(int)$current['version']===(int)$r['version'])$verified=(bool)($current['verification_confirmed']??false);$links=array_values(array_filter($s['provenance']??[],static fn($l)=>$l['item_kind']==='requirement'&&$l['item_key']===$r['item_key']));echo '<article class="card everyday-result ee-proof"><div class="card-body"><h4>'.self::e($r['title']).'</h4>'.self::chip($verified?'Owner-confirmed for this promise':'Unverified',$verified?'low':'medium').'<p>'.self::e($r['content']).'</p><p><strong>Check:</strong> '.self::e($r['data']['method']).' · <strong>Required scope:</strong> '.self::e(self::scopeLabel($r['data']['required_scope']??'unknown')).' · <strong>Promise version:</strong> '.(int)$r['version'].'</p>';
            self::proofTrail($r,$links,$w,$verified);
            if(!$links)echo '<p><strong>Recorded observation:</strong> none linked to this promise.</p><p class="nasa-hint">A planned check or completed task alone cannot establish verification.</p>';
            foreach($links as $l){$source=$l['source_snapshot']??$l['snapshot']??[];$meta=$l['evidence_metadata']??[];$current=($l['source_current']??false)&&($l['subject_current']??false);echo '<div class="nasa-finding"><h5>'.self::e($source['title']??'Captured evidence record').'</h5><p><strong>Observation:</strong> '.self::e($source['content']??'No observation text retained.').'</p><p><strong>Scope:</strong> '.self::e(self::scopeLabel($meta['evidence_scope']??$source['evidence_scope']??'unknown')).'</p><p><strong>Review:</strong> '.self::e(($l['reviewed']??false)?'Owner review retained':'Not owner-reviewed').' · '.self::e($current?'Current subject/source match':'Historical or changed subject/source').'</p><p class="nasa-hint">'.self::e($source['reference']??'').'</p><p><strong>Tested project configuration:</strong> '.self::e(($meta['configuration_ref']??$source['configuration_ref']??'')?:'Not recorded').'</p><p><strong>Limitations:</strong> '.self::e(($meta['limitations']??$source['limitations']??'')?:'Not recorded; retain the source limits.').'</p></div>';}
            echo '<details><summary>Evidence and provenance details</summary>';if(class_exists(NasaIntegrationView::class))NasaIntegrationView::links($s,$r,self::$csrf);echo '</details>';self::verify($r,$s);echo '</div></article>';
        }
        if($w['results']??[])echo '<h3 class="ee-section-heading">Saved observations and work reports</h3>';
        foreach($w['results']??[] as $result){
            echo '<article class="card everyday-observation"><div class="card-body">';
            if(isset($result['snapshot']['intent_ref']))self::intentResult($result);
            else echo '<h4>Reported work · '.self::e($result['commitment_key']).'</h4>'.self::chip(str_replace('_',' ',$result['work_state'])).'<p><strong>Observation:</strong> '.self::e($result['observation']).'</p><p><strong>Source:</strong> '.self::e($result['source']).'</p><p><strong>Scope:</strong> '.self::e(self::scopeLabel($result['scope'])).'</p><p><strong>Tested project configuration:</strong> '.self::e($result['configuration_ref']??'Unknown').'</p><p><strong>Limitations:</strong> '.self::e($result['limitations']?:'Not captured').'</p><p class="nasa-hint">This work report is separate from promise verification.</p>';
            echo '</div></article>';
        }
    }
    private static function intentResultTitle(array $result): string
    {
        return $result['work_state']==='owner_marked_done'?'Owner marked done':ucfirst($result['work_state']);
    }
    private static function intentResult(array $result): void
    {
        echo '<h4>'.self::e(self::intentResultTitle($result)).'</h4>';
        if($result['observation']!=='')echo '<p class="nasa-prewrap">'.self::e($result['observation']).'</p>';
        echo '<p class="nasa-hint">Owner entry for intent version '.(int)substr($result['snapshot']['intent_ref'],strrpos($result['snapshot']['intent_ref'],':v')+2).'</p>';
    }
    private static function history(array $w): void
    {
        $events=[];foreach(['result_history'=>'result','cycle_events'=>'cycle','history'=>'object','proposal_history'=>'proposal','profile_history'=>'profile'] as $group=>$type)foreach($w[$group]??[] as $row)$events[]=['type'=>$type,'row'=>$row,'time'=>(int)($row['created_at']??0),'order'=>count($events)];
        usort($events,static fn($a,$b)=>($b['time']<=>$a['time'])?:($a['order']<=>$b['order']));
        echo '<ol class="ee-history-list" aria-label="Retained decisions and records, newest first">';
        $profiles=array_column($w['profile_history']??[],null,'version');
        foreach($events as $event){$r=$event['row'];$type=$event['type'];$intentResult=isset($r['snapshot']['intent_ref']);$title=match($type){'result'=>$intentResult?self::intentResultTitle($r).' · '.$r['result_key']:'Owner-reported observation · '.$r['result_key'].' v'.$r['version'].' · '.$r['commitment_key'],'cycle'=>'Cycle owner event · '.($r['cycle_key']??'').' · '.str_replace('_',' ',$r['event']??'decision'),'object'=>($r['object_key']??$r['key']??'').' v'.($r['version']??1).' · '.($r['title']??'').' · '.str_replace('_',' ',$r['state']??'recorded'),'proposal'=>$r['proposal_key'].' v'.$r['version'].' · '.$r['operation'].' · '.$r['status'],'profile'=>self::profileHistoryTitle($r,$profiles[(int)$r['version']-1]??null)};
            echo '<li class="ee-history-entry">';if($event['time'])echo '<time datetime="'.gmdate('c',$event['time']).'">'.self::e(gmdate('d M Y, H:i:s',$event['time'])).' UTC</time>';echo '<details class="card'.($type==='result'?' everyday-observation-history':'').'"><summary>'.self::e($title).'</summary><div class="card-body">';
            if($type==='result'&&$intentResult)self::intentResult($r);
            elseif($type==='result')echo '<p><strong>Reported state:</strong> '.self::e(str_replace('_',' ',$r['work_state']??'reported')).'</p><p><strong>Observation:</strong> '.self::e($r['observation']??'').'</p><p><strong>Source:</strong> '.self::e($r['source']??'Owner report').'</p><p><strong>Scope:</strong> '.self::e(self::scopeLabel($r['scope']??'unknown')).'</p><p><strong>Tested project configuration:</strong> '.self::e(($r['configuration_ref']??'')?:'Unknown / not captured').'</p><p><strong>Limitations:</strong> '.self::e($r['limitations']??'Not recorded').'</p><p class="nasa-hint">This retained owner report does not independently verify a promise or close a cycle.</p>';
            elseif($type==='cycle'){$configuration=$r['configuration']??json_decode($r['configuration_json']??'{}',true);$dispositions=$r['dispositions']??json_decode($r['dispositions_json']??'{}',true);echo '<p>'.self::e($r['reason']??'').'</p><p><strong>Managed project configuration:</strong> '.self::e(($configuration['project_code_ref']??'')?:'Unknown / not captured').'</p><p class="nasa-hint">AIcontrol release: '.self::e(($configuration['control_panel_sha']??'')?:'Not available').'. This is separate from the project version.</p>';if(is_array($dispositions))foreach($dispositions as $key=>$d)if(is_array($d))echo '<p><strong>'.self::e($key).':</strong> '.self::e(str_replace('_',' ',$d['action']??'')).' · '.self::e($d['reason']??'').' Revisit: '.self::e($d['revisit']??'').'</p>';}
            elseif($type==='object')self::objectCard($r);
            elseif($type==='proposal')echo '<h4>'.self::e($r['payload']['headline']??'Retained recommendation').'</h4><p>'.self::e($r['payload']['next_move']['why_now']??'').'</p><p class="nasa-hint">'.self::e(str_replace('_',' ',$r['created_by']??'')).' · input context '.self::e($r['context_hash']??'not available').'</p>';
            else echo '<p>'.self::e($r['created_by']==='system_migration'?$r['pathway_change_reason']:$r['reason']).'</p><p><strong>Remaining exposure:</strong> '.self::e($r['exposure']).'</p><p><strong>Revisit:</strong> '.self::e($r['revisit']).'</p>';
            echo '</div></details></li>';
        }echo '</ol>';
    }
    private static function profileHistoryTitle(array $profile, ?array $previous): string
    {
        $current=EverydayPathway::label(EverydayPathway::active($profile));
        if($profile['created_by']==='system_migration')return 'Pathway assigned during upgrade · '.$current;
        if(!$previous||($previous['pathway']??null)===($profile['pathway']??null)&&$previous['mode']===$profile['mode'])return 'Owner operating decision · '.$current;
        return 'Owner pathway decision · '.EverydayPathway::label(EverydayPathway::active($previous)).' → '.$current;
    }

    private static function pathwaySettings(array $s, array $w, string $pathway): void
    {
        echo '<details id="engineering-pathway-settings" class="card ee-owner-form"><summary>Change pathway</summary><div class="card-body">';
        echo '<p>Current pathway · '.self::e(EverydayPathway::label($pathway)).'</p>';
        $fields = ['revision'=>$s['project']['revision']] + self::promotionFields();
        $lower = [];
        echo '<div class="nasa-package-actions">';
        foreach (EverydayPathway::CHOICES as $choice => [$label,$example]) {
            if (EverydayPathway::level($choice) > EverydayPathway::level($pathway)) {
                self::form('nasa_everyday_pathway', ['pathway'=>$choice]+$fields);
                self::submit('Promote to '.$label);
            }
            if (EverydayPathway::level($choice) < EverydayPathway::level($pathway)) {
                $lower[$choice] = $label;
            }
        }
        echo '<a href="/loader.php?view=nasa&amp;nasa_project='.self::$project.'&amp;engineering_mode_choice=rigorous#engineering-mode-settings">Use NASA Managed</a></div>';
        if ($lower) {
            self::form('nasa_everyday_pathway', $fields);
            self::select('pathway', 'Lower the pathway', [''=>'Choose a pathway']+$lower);
            self::input('reason','Why is a lighter pathway appropriate?','',1000,true);
            self::submit('Record pathway change');
            echo '<p class="nasa-hint">Resolve high or unassessed open risks before lowering formality. Scratch also requires resolving open promises with formal evidence constraints.</p>';
        }
        self::pathwaySuggestion($s['project'], $w);
        echo '</div></details>';
    }

    private static function promotionChecklist(array $w, string $pathway): void
    {
        $profiles=$w['profile_history']??[];
        if (count($profiles)<2 || $profiles[0]['created_by']!=='owner' ||
            EverydayPathway::level(EverydayPathway::active($profiles[1])) >= EverydayPathway::level($pathway)) {
            return;
        }
        echo '<section id="engineering-pathway-checklist" class="card"><div class="card-body"><h3>'.self::e(EverydayPathway::label($pathway)).' setup checklist</h3><ul>';
        echo '<li><a href="#engineering-intent">Review the saved intent</a> and add any boundaries or unknowns that matter now.</li>';
        if ($pathway === 'focused') {
            echo '<li><a href="#everyday-cycle" data-everyday-open="cycle">Add a short cycle</a> if it helps organise the work.</li><li><a href="#everyday-results" data-everyday-open="results">Add promises and record observations</a> for behaviour you want to verify.</li>';
        } else {
            echo '<li><a href="#everyday-pathway" data-everyday-open="pathway">Review the pathway and open risks.</a></li><li><a href="#everyday-cycle" data-everyday-open="cycle">Review the working agreement and cycle plan.</a></li>';
            echo '<li><a href="#everyday-results" data-everyday-open="results">Check each promise’s evidence scope, required build and owner review.</a> Treat missing values as not captured.</li>';
        }
        echo '</ul>';
        echo '</div></section>';
    }

    private static function mission(array $s, array $w, string $pathway, ?array $intent): void
    {
        $scratch=$pathway==='scratch';
        $active=$w['active_cycle'];
        $planned=$w['current_cycle'] && !EverydayPathway::isForecast($w['current_cycle']);
        $pending=(bool)array_filter($w['proposals'],static fn($p)=>$p['status']==='pending'&&$p['fresh']);
        $operation=null;
        $subject=$intent['content']??$s['project']['source']['brief'];
        echo '<article class="ee-hero'.($scratch?' ee-hero-scratch':'').'"><div class="ee-hero-main">'.self::chip(EverydayPathway::label($pathway)).
            '<h3 class="ee-mission-title">'.self::e($s['project']['source']['name']).'</h3><p class="ee-intent nasa-prewrap">'.self::e($subject).'</p>';
        if($tags=$intent['payload']['tags']??[])echo '<p>'.self::e(implode(' · ',$tags)).'</p>';
        if(!$scratch){
            $label=$active?$active['key'].' · '.$active['title']:($planned?'Planned · '.$w['current_cycle']['title']:'No cycle is active.');
            echo '<p class="ee-active"><strong>Current cycle:</strong> '.self::e($label).'</p>';
        }
        echo '<a href="#engineering-pathway-settings">Pathway settings</a></div><div class="ee-hero-actions">';
        if ($scratch) {
            $done=$w['intent_marked_done'];
            if($done)echo '<p>Owner marked done</p>';
            echo '<a class="btn btn-primary" href="#everyday-results" data-everyday-open="results">Record an observation</a>';
            if(!$done&&$intent){
                self::form('nasa_everyday_intent_result',['version'=>$intent['version'],'revision'=>$s['project']['revision'],'state'=>'owner_marked_done']);
                self::submit('Mark done');
                if(time()-(int)($w['profile']['pathway_changed_at']??$w['profile']['created_at'])>=30*86400)echo '<p>If the scope has grown, review the pathway settings.</p>';
            }
        } elseif ($pending) {
            echo '<a class="btn btn-primary" href="#everyday-pathway" data-everyday-open="pathway">Review the proposed next move</a>';
        } elseif ($active || $planned) {
            echo '<a class="btn btn-primary" href="#everyday-cycle" data-everyday-open="cycle">'.($active?'Review the current cycle':'Choose the next cycle').'</a>';
        } elseif ($pathway === 'focused') {
            echo '<a class="btn btn-primary" href="#everyday-results" data-everyday-open="results">Record an observation</a>';
        } else {
            $operation=empty($w['groups']['pathway'])?'pathway':'cycle';
            self::ai($operation,$operation==='pathway'?'Propose pathway':'Design next cycle',true);
        }
        echo '</div>';
        if(!$scratch){
            echo '<div class="ee-toolbar" role="group" aria-label="Planning tools">';
            foreach(['pathway'=>'Propose pathway','cycle'=>'Design next cycle','posture'=>'Review current posture'] as $action=>$label)if($action!==$operation)self::ai($action,$label);
            echo '</div><p class="ee-hero-note">AI advice stays pending until an owner decision. '.(!AgentRunner::configured()?'<a href="/loader.php?view=admin">Connect OpenAI in Admin</a> to request advice.':'').'</p>';
        }
        echo '<p role="status" aria-live="polite" data-everyday-operation></p></article>';
    }

    private static function cyclePanel(array $s,array $w,string $pathway,?array $current): void
    {
        $cycles=$w['groups']['cycle'];
        echo '<section id="everyday-cycle" data-everyday-panel="cycle"><h3>'.($pathway==='scratch'?'Retained cycles':'Current cycle').'</h3>';
        if ($pathway==='focused') {
            echo '<details class="card ee-owner-form"'.(!$cycles?' open':'').'><summary>Add a cycle</summary><div class="card-body">';
            self::form('nasa_everyday_cycle_create',['revision'=>$s['project']['revision']]);
            self::input('title','Cycle title');
            self::input('content','Outcome for this cycle','',1600,true);
            self::submit('Save planned cycle');
            echo '</div></details>';
        }
        if(!$cycles&&$pathway==='structured')echo '<p>No cycle has been adopted yet. Review a proposed cycle on Pathway.</p>';
        if ($current) {
            self::cyclePicker($cycles,$current);
            self::objectCard($current);
            $key=$current['key'];
            $obligations=$w['cycle_obligations_by_cycle'][$key]??($key===($w['current_cycle']['key']??null)?$w['cycle_obligations']:[]);
            if(!EverydayPathway::isForecast($current))self::cycleControls($current,$obligations,$s);
            else echo '<p class="nasa-hint">This is a forecast without concrete commitments. Review and adopt a detailed cycle before starting it.</p>';
            $keys=array_map(static fn($ref)=>explode(':',$ref)[1]??'',self::objectData($current)['commitment_refs']??[]);
            $commitments=array_filter($w['groups']['commitment'],static fn($c)=>in_array($c['key'],$keys,true));
            if($commitments)echo '<h3>Chosen commitments</h3>';
            foreach($commitments as $commitment){
                self::objectCard($commitment);
                self::observation($commitment,$s);
            }
        }
        foreach($w['groups']['agreement'] as $agreement){
            echo '<details><summary>Our working agreement</summary>';
            self::objectCard($agreement);
            self::editObject($agreement,$s,$pathway);
            echo '</details>';
        }
        if ($pathway === 'structured' && empty($w['groups']['agreement'])) {
            echo '<details class="card ee-owner-form"><summary>Add a working agreement</summary><div class="card-body">';
            self::form('nasa_everyday_object',['object_key'=>'AGR-001','version'=>0,'revision'=>$s['project']['revision']]);
            self::input('content','Working agreement (responsibilities, review and evidence)','',3000,true);
            self::submit('Save working agreement');
            echo '</div></details>';
        }
        echo '</section>';
    }

    private static function whyPanel(array $s,array $w,bool $scratch): void
    {
        echo '<section id="everyday-why" data-everyday-panel="why"><h3>Why this?</h3>';
        if ($scratch) {
            echo '<p>Scratch keeps the intent, your observations and your decision to mark it done.</p>';
            foreach($w['proposals'] as $proposal)self::proposal($proposal);
            self::ai('posture','Ask for a short review');
        } else {
            foreach($w['proposals'] as $proposal){
                $payload=$proposal['payload'];
                echo '<article class="card"><div class="card-body"><h4>'.self::e($payload['headline']).'</h4><p><strong>Why now:</strong> '.self::e($payload['next_move']['why_now']).'</p><h5>Project records used</h5><ol>';
                foreach($payload['next_move']['record_refs'] as $ref)self::reference($ref,$s,$w);
                echo '</ol><h5>Handbook principles applied</h5>';
                self::principles($payload['next_move']['principle_ids']);
                echo '<p><strong>Practical consequence:</strong> '.self::e($payload['next_move']['summary']).'</p><p><strong>Evidence or confidence still needed:</strong> '.self::e($payload['confidence_gap']).'</p><details><summary>Recorded context and versions</summary><pre class="nasa-prewrap">'.self::e(json_encode($proposal['manifest']??[],JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR)).'</pre></details></div></article>';
            }
            if(!$w['proposals'])echo '<p>Request a proposal to see which records, assumptions and handbook principles it uses.</p>';
            echo '<p><a href="'.NasaKnowledge::SOURCE.'" target="_blank" rel="noopener noreferrer">NASA Systems Engineering Handbook</a></p><div class="nasa-package-actions">';
            self::ai('drift','Inspect possible drift');
            self::ai('formality','Review the level of rigor');
            echo '</div>';
        }
        echo '</section>';
    }

    public static function operatingHistory(array $w): void
    {
        if(!empty($w['profile_history'])){
            echo '<h3>Pathway and mode decisions</h3>';
            self::history(['profile_history'=>$w['profile_history']]);
        }
    }

    public static function render(array $data,string $csrf): void
    {
        self::$csrf=$csrf;self::$field=0;
        $s=$data['workspace'];self::$project=(int)$s['project']['id'];
        $w=$s['everyday'];
        $pathway=EverydayPathway::active($w['profile']);
        $scratch=$pathway==='scratch';
        $intent=$w['groups']['intent'][0]??null;
        $route=$w['groups']['pathway'][0]??null;
        $cycles=$w['groups']['cycle'];
        $current=$w['current_cycle'];
        $selection=$_GET['engineering_cycle']??null;
        foreach($cycles as $cycle)if($cycle['key']===$selection){$current=$cycle;break;}
        $showRoute=!$scratch||$route||$cycles;
        $showCycles=$showRoute||$w['groups']['agreement'];
        echo '<div class="nasa-workspace everyday-workspace" data-everyday-workspace data-engineering-pathway="'.$pathway.'"><div class="nasa-intro"><div><h2>'.($pathway==='structured'?'A clear route, with evidence you can follow.':self::e(EverydayPathway::label($pathway)).' engineering').'</h2></div></div>';
        self::picker($data,['kind'=>$s['project']['source_kind'],'id'=>$s['project']['source_id']]);
        self::mission($s,$w,$pathway,$intent);
        self::pathwaySettings($s,$w,$pathway);
        self::promotionChecklist($w,$pathway);
        if($intent){
            echo '<details id="engineering-intent" class="card ee-intent-editor"><summary>Read and correct the intent</summary><div class="card-body">';
            if(!$scratch)self::objectCard($intent);
            self::editObject($intent,$s,$pathway);
            echo '</div></details>';
        }
        if(!$scratch&&self::promotionFields()&&class_exists(NasaIntegrationView::class))NasaIntegrationView::promote($s,self::$csrf);
        $planningTabs=[];
        if($showRoute)$planningTabs['pathway']=$scratch?'Retained planning':'Pathway';
        if($showCycles)$planningTabs['cycle']=$scratch?'Retained cycles':'Current cycle';
        $tabs=$scratch?['results'=>'Results']+$planningTabs:$planningTabs+['results'=>'Results'];
        echo '<nav class="nasa-tabs" aria-label="Everyday engineering views" data-everyday-tabs>';
        foreach($tabs+['why'=>'Why this?','history'=>'History'] as $key=>$label)echo '<a href="#everyday-'.$key.'" id="everyday-tab-'.$key.'" data-everyday-tab="'.$key.'">'.$label.'</a>';
        echo '</nav>';
        if($showRoute){
            echo '<section id="everyday-pathway" data-everyday-panel="pathway"><h3>'.($scratch?'Retained planning':'Pathway and open risks').'</h3>';
            if(!$w['proposals']&&!$route&&!$cycles){
                echo $pathway==='focused'?'<p>Use a short pathway when you need to plan one to three cycles.</p>':'<p>Propose a pathway to plan cycles, scoped promises and checks.</p>';
            }
            if(!$scratch)foreach($w['proposals'] as $proposal)self::proposal($proposal);
            self::route($cycles,$w['active_cycle'],$route);
            if($route){echo '<details class="ee-route-rationale"><summary>Review route, dependencies and uncertainties</summary>';self::objectCard($route,'Adopted pathway');echo '</details>';}
            self::risks($s,$w);
            echo '</section>';
        }
        if($showCycles)self::cyclePanel($s,$w,$pathway,$current);
        echo '<section id="everyday-results" data-everyday-panel="results">';
        self::results($s,$w);
        echo '</section>';
        self::whyPanel($s,$w,$scratch);
        echo '<section id="everyday-history" class="ee-history" data-everyday-panel="history"><h3>History</h3>';
        foreach($w['system_mismatches'] as $m)echo '<p class="nasa-hint">'.self::e($m['observation'].' '.$m['consequence']).'</p>';
        self::history($w);
        echo '</section>';
        echo '<footer class="card nasa-package"><div class="card-body"><h3>Export project records</h3><div class="nasa-package-actions">';
        foreach(['json'=>'Download project JSON','markdown'=>'Download readable project package','context_json'=>'SE Context Pack JSON','context_markdown'=>'SE Context Pack Markdown'] as $format=>$label){
            self::form('nasa_export',['format'=>$format]);self::submit($label,'btn-outline-secondary');
        }
        echo '</div></div></footer></div>';
    }
}
