<?php
declare(strict_types=1);
namespace AIcontrol;
use AIcontrolWorkspaceUi as Ui;
require_once __DIR__.'/BriefSuggestions.php';
require_once __DIR__.'/BandwidthPreview.php';
final class ResearchView
{
    private static bool $ownerControls=false;
    private static int $researchProject=0;
    private static function dashboard(array $project,?array $snapshot,string $start): void
    {
        $usage=$snapshot['usage']['project']??$project['usage'];
        $idea='Research ideas will appear here when an investigation saves them.';
        foreach($snapshot['nodes']??[] as $node){
            if(!in_array($node['type'],['dream_claim','question','model_idea','association','counter','edge_case','reframing'],true))continue;
            $idea='Idea to test · '.$node['title'];
            break;
        }
        foreach($snapshot['findings']??[] as $finding){
            if($finding['status']==='collecting')continue;
            $idea=($finding['provisional']?'Provisional · ':ucfirst($finding['status']).' · ').$finding['text'];
            break;
        }
        echo '<section class="research-now research-project-brief" data-research-now aria-labelledby="research-project-title"><div class="research-project-heading"><h1 id="research-project-title" tabindex="-1">'.Ui::e($project['name']).'</h1>';
        if($snapshot)echo '<button class="btn btn-primary research-open-map" type="button" data-research-open-map hidden>Open map</button>';
        else echo $start;
        echo '</div><details class="research-brief"><summary>Research brief</summary><p class="text-break" data-term-kind="brief" data-term-node="0">'.Ui::e($project['brief']).'</p></details>';
        if($snapshot)echo '<div class="research-current-idea" data-current-findings data-sentence-host><h2>Current idea</h2><button type="button" class="research-idea-sentence" data-idea-sentence aria-label="Pause idea rotation" aria-pressed="false"><span role="status">'.Ui::e($idea).'</span></button></div>';
        echo '<details class="research-now-metadata"><summary>Activity &amp; spend</summary><p data-project-spend>'.Ui::e(UsageMeter::label($usage)).' · '.number_format($usage['total_tokens']).' tokens</p><div class="research-live" data-live-activity role="status">'.($snapshot?'Saved state · '.Ui::e($snapshot['run']['status'].' · '.$snapshot['run']['phase']):'Ready when you are.').'</div><small data-live-clock aria-live="off"></small></details></section>';
    }
    private static function settings(array $project,string $csrf): void
    {
        echo '<form class="research-settings" method="post" action="/loader.php?view=research" data-research-action="research_settings">'.$csrf.'<input type="hidden" name="action" value="research_settings"><input type="hidden" name="project_id" value="'.(int)$project['id'].'"><h3>Research pace and model budget</h3><label for="research-primary-model">High-impact and verification model</label><select class="form-select" id="research-primary-model" name="primary_model">';
        foreach(['gpt-4.1'=>'GPT-4.1 · higher-quality priority paths','gpt-4.1-mini'=>'GPT-4.1 mini · lower-cost priority paths'] as $model=>$label)echo '<option value="'.$model.'"'.($project['primary_model']===$model?' selected':'').'>'.$label.'</option>';
        echo '</select>';if(getenv('AICONTROL_OPENAI_MODEL'))echo '<p>Server override: '.Ui::e((string)getenv('AICONTROL_OPENAI_MODEL')).' controls the primary model.</p>';echo '<label for="research-spend-cap">Tracked project spend cap (USD)</label><input class="form-control" id="research-spend-cap" name="spend_cap_usd" type="number" min="0.05" max="1000" step="0.01" value="'.Ui::e((string)$project['spend_cap_usd']).'" required><label for="research-growth">Additional searches for new questions</label><select id="research-growth" name="growth_searches" class="form-select">';
        for($i=0;$i<=3;$i++)echo '<option value="'.$i.'"'.((int)$project['growth_searches']===$i?' selected':'').'>'.$i.'</option>';
        echo '</select><label class="form-check"><input class="form-check-input" type="checkbox" name="auto_search" value="1"'.((int)$project['auto_search']?' checked':'').'><span>Automatically research ranked paths after claim review</span></label><p>One specialist request at a time; '.UsageMeter::hourlyLimit().' requests/hour shared across research. Lower-ranked searches use GPT-4.1 mini; unconventional questions use GPT-4.1 nano. At most two creative passes, twelve new questions and six searches per investigation. Model and pace settings apply to new runs; the spend cap applies immediately.</p><p>The cap includes tracked estimates and reserved maximum request costs. Historical unpriced calls, invoice adjustments and taxes are not included. Unknown outcomes keep their reservation.</p><button class="btn btn-primary">Save research settings</button></form>';
    }
    private static function paths(array $snapshot,string $csrf): void
    {
        foreach($snapshot['nodes'] as $node)if(in_array($node['type'],['dream_claim','question'],true)){
            $id=(int)$node['id'];echo '<article data-speculative="'.(int)$node['speculative'].'"><h4>'.Ui::e($node['title']).'</h4><p>Priority '.(int)$node['path_weight'].' · '.Ui::e($node['model_tier']).' model tier · '.Ui::e($node['speculative']?'Untested idea — may be wrong.':$node['weight_reason']).'</p>';
            $direct=UsageMeter::summary(array_values(array_filter($snapshot['requests'],static fn(array $q):bool=>(int)($q['path_node_id']??0)===$id)));echo '<p>Direct path searches: '.Ui::e(UsageMeter::label($direct)).' · '.$direct['total_tokens'].' tokens</p>';
            if($node['type']==='question')echo '<p>'.Ui::e($node['content']).'</p>';
            if((int)$snapshot['run']['flow_version']===1&&$snapshot['run']['status']==='running'&&$snapshot['run']['busy_since']===null&&(int)$node['selected']===1){
                echo '<form class="path-priority-form" method="post" action="/loader.php?view=research" data-research-action="research_rank">'.$csrf.'<input type="hidden" name="action" value="research_rank"><input type="hidden" name="run_id" value="'.(int)$snapshot['run']['id'].'"><input type="hidden" name="node_id" value="'.$id.'"><label>Priority weight<input class="form-control" type="number" name="path_weight" min="10" max="100" value="'.(int)$node['path_weight'].'"></label><label>Model budget<select name="model_tier" class="form-select"><option value="primary"'.($node['model_tier']==='primary'?' selected':'').'>Automatic by priority</option><option value="economy"'.($node['model_tier']==='economy'?' selected':'').'>Economy · GPT-4.1 mini</option></select></label><button class="btn btn-outline-primary">Update path priority</button></form>';
            }
            echo '</article>';
        }
    }
    private static function usage(array $snapshot): void
    {
        $usage=$snapshot['usage'];
        echo '<details class="research-usage"><summary>Tokens &amp; spend · '.Ui::e(UsageMeter::label($usage['project'])).'</summary><p data-usage-total>'.Ui::e(UsageMeter::label($usage['project'])).' · '.number_format($usage['project']['input_tokens']).' input / '.number_format($usage['project']['output_tokens']).' output tokens · $'.number_format($usage['project']['reserved_usd'],4).' reserved or uncertain risk · $'.number_format($usage['cap_usd'],2).' cap</p><p>USD estimates from returned API usage and saved pricing checked '.UsageMeter::CHECKED.'. Cached input is part of input; reasoning tokens are part of output. Shared planning, mapping, verification and Learn are not silently attributed to a single path. <a href="'.UsageMeter::SOURCE.'" target="_blank" rel="noopener noreferrer">Official pricing</a></p><div data-usage-areas>';
        foreach($usage['areas'] as $area)echo '<p>'.Ui::e($area['title']).' · weight '.$area['weight'].' · '.Ui::e(UsageMeter::label($area['usage'])).' · '.$area['usage']['total_tokens'].' tokens</p>';
        echo '</div><div class="usage-table-scroll" tabindex="0" role="region" aria-label="Provider usage table"><table class="table"><caption>Provider requests in this investigation</caption><thead><tr><th scope="col">Role / area</th><th scope="col">Model</th><th scope="col">Input</th><th scope="col">Cached</th><th scope="col">Output</th><th scope="col">Searches</th><th scope="col">USD estimate</th><th scope="col">State</th></tr></thead><tbody data-usage-requests>';
        foreach($snapshot['requests'] as $request)echo '<tr><th scope="row">'.Ui::e(($request['worker_role']??$request['kind']).($request['claim_id']?' · claim #'.$request['claim_id']:' · shared')).'</th><td>'.Ui::e($request['model']??'Historical model unknown').'</td><td>'.($request['token_input']??'Unknown').'</td><td>'.($request['cached_tokens']??'Unknown').'</td><td>'.($request['token_output']??'Unknown').'</td><td>'.($request['tool_calls']??'Unknown').'</td><td>'.($request['estimated_usd']===null?'Unknown':'$'.number_format((float)$request['estimated_usd'],6)).'</td><td>'.Ui::e($request['status']).'</td></tr>';
        echo '</tbody></table></div><div data-usage-groups></div></details>';
    }
    private static function form(string $csrf,string $action,int $run,string $label,string $class='btn-primary',bool $disabled=false):string
    {
        return '<form method="post" action="/loader.php?view=research" data-research-action="'.$action.'">'.$csrf.'<input type="hidden" name="action" value="'.$action.'"><input type="hidden" name="run_id" value="'.$run.'"><button class="btn '.$class.'"'.($disabled?' disabled':'').'>'.$label.'</button></form>';
    }
    public static function nodes(array $nodes,?int $parent=null):void
    {
        foreach($nodes as $node)if($node['type']!=='learn' && (($node['parent_id']===null?null:(int)$node['parent_id'])===$parent)){
            echo '<details class="investigation-node" id="research-node-'.(int)$node['id'].'" data-node-id="'.(int)$node['id'].'" data-status="'.Ui::e($node['status']).'" open><summary><span>'.Ui::e($node['title']).'</span> <small>'.Ui::e($node['type'].' · '.$node['status']).'</small></summary><div class="node-content" data-term-kind="node" data-term-node="'.(int)$node['id'].'" data-term-version="'.(int)$node['updated_at'].'">'.Ui::e($node['content']).'</div><div class="node-children">';
            if(self::$ownerControls&&in_array($node['type'],Investigation::ideaTypes(),true))echo '<p><a href="/loader.php?view=nasa&amp;source=research:'.self::$researchProject.'&amp;promote_run='.(int)$node['run_id'].'&amp;promote_node='.(int)$node['id'].'">Promote this idea into NASA planning</a></p>';
            self::nodes($nodes,(int)$node['id']);echo '</div></details>';
        }
    }
    public static function sources(array $sources,array $passages=[]):void
    {
        foreach($sources as $source){
            if(!Investigation::sourceUrl($source['url']))continue;
            echo '<article class="research-source" data-source-id="'.(int)$source['id'].'"><div class="source-domain"><span class="source-monogram" aria-hidden="true">'.Ui::e(strtoupper(substr($source['domain'],0,1))).'</span>'.Ui::e($source['domain']).' · Cited source</div><h4>Source #'.(int)$source['id'].' · '.Ui::e($source['title']).'</h4><a href="'.Ui::e($source['url']).'" target="_blank" rel="noopener noreferrer">'.Ui::e($source['url']).'</a><p>'.Ui::e($source['extract']).'</p><small>'.Ui::e($source['domain']).' · Citation captured '.Ui::e(Ui::time((int)$source['retrieved_at'])).'</small>';
            echo '<section data-source-passages><h5>Captured passages</h5>';
            $found=false;foreach($passages as $passage)if((int)$passage['source_id']===(int)$source['id']){$found=true;self::passage($passage);}if(!$found)echo '<p>No captured source passage. Citation-only material.</p>';echo '<p>'.Ui::e($source['shared_origin']??'Source independence not assessed.').'</p></section></article>';
        }
    }
    public static function claimSources(array $snapshot, int $claim): array
    {
        $parents=[]; foreach ($snapshot['nodes'] as $node) $parents[(int)$node['id']]=$node['parent_id'];
        return array_values(array_filter($snapshot['sources'], static function(array $source) use ($parents,$claim,$snapshot): bool {
            foreach($snapshot['ledger']['edges']??[] as $edge)if((int)$edge['claim_id']===$claim&&(int)$edge['source_id']===(int)$source['id'])return true;
            $meta=json_decode($source['meta_json']??'{}',true)??[];
            if (in_array($claim,array_map('intval',$meta['claim_ids']??[]),true)) return true;
            $id=(int)$source['node_id']; $seen=[];
            while ($id && !isset($seen[$id])) { if ($id===$claim) return true; $seen[$id]=true; $id=(int)($parents[$id]??0); }
            return false;
        }));
    }
    public static function board(array $snapshot): void
    {
        foreach ($snapshot['nodes'] as $claim) if ($claim['type']==='dream_claim') {
            $data=Investigation::claimData($claim);$id=(int)$claim['id'];
            echo '<article class="dream-card" data-claim-id="'.$id.'"><div class="claim-number">PRIOR / '.str_pad((string)$id,2,'0',STR_PAD_LEFT).'</div><label class="claim-selection"'.((int)$snapshot['run']['flow_version']>=2?' hidden':'').'><input type="checkbox" name="claim_ids[]" value="'.$id.'"'.((int)($claim['selected']??1)?' checked':'').'><span>Include claim #'.$id.'</span></label><h4>'.Ui::e($data['claim']).'</h4><p class="claim-badges"><span class="claim-badge" data-confidence="'.Ui::e($data['confidence']).'">'.Ui::e(ucfirst($data['confidence'])).' prior confidence</span>'.($data['priority']==='high'?'<span class="claim-badge">High priority</span>':'').'</p><p><strong>Uncertainty: </strong>'.Ui::e($data['uncertainty']).'</p><p><strong>Verify: </strong>'.Ui::e($data['verify']).'</p>';
            if (!(int)($claim['selected']??1)) echo (int)$snapshot['run']['flow_version']>=2?'<p>Available in the living map; outside the current grounding selection.</p>':'<p>Excluded from verification</p>';
            echo '<div class="claim-trail">';
            $descendants=[$id];foreach($snapshot['nodes'] as $node) if(in_array((int)$node['parent_id'],$descendants,true)) {$descendants[]=(int)$node['id'];if(in_array($node['type'],['plan_step','dead_end','synthesis'],true)) echo '<article class="claim-event" data-status="'.Ui::e($node['status']).'"><h5>'.($node['type']==='dead_end'?'⚑ Dead end · ':'').Ui::e($node['title']).'</h5><p>'.Ui::e($node['type']==='synthesis'?(json_decode($node['data_json']??'{}',true)['reason']??$node['content']):$node['content']).'</p></article>';}
            foreach(self::claimSources($snapshot,$id) as $source) {echo '<p class="source-relevance">Evidence collected to test claim #'.$id.'</p>';self::sources([$source],$snapshot['ledger']['passages']??[]);}
            echo '</div></article>';
        }
    }
    public static function matrix(array $snapshot): void
    {
        foreach($snapshot['nodes'] as $claim) if($claim['type']==='dream_claim') {
            $verdict=null;foreach($snapshot['nodes'] as $node)if((int)$node['parent_id']===(int)$claim['id']&&$node['type']==='synthesis')$verdict=$node;
            $data=json_decode($verdict['data_json']??'{}',true)??[];
            $outcome=$data['verdict']??($verdict?strtolower(explode(' · ',$verdict['title'])[0]):'open');
            if(!(int)($claim['selected']??1))$outcome=(int)$snapshot['run']['flow_version']>=2?($verdict?$outcome:'Provisional model idea; not yet grounded'):'Excluded from verification';
            echo '<tr><th scope="row">'.Ui::e(Investigation::claimData($claim)['claim']).'</th><td>'.Ui::e(ucfirst($outcome)).'</td><td>';
            $sources=self::claimSources($snapshot,(int)$claim['id']);
            if(isset($data['source_ids']))$sources=array_filter($sources,static fn(array $source):bool=>in_array((int)$source['id'],$data['source_ids'],true));
            if(!$sources)echo 'No useful source';
            foreach($sources as $source)if(Investigation::sourceUrl($source['url']))echo '<a href="'.Ui::e($source['url']).'" target="_blank" rel="noopener noreferrer">'.Ui::e($source['title']).'</a> ';
            foreach($snapshot['ledger']['edges']??[] as $edge)if((int)$edge['claim_id']===(int)$claim['id']){echo '<details class="matrix-relation"><summary>'.Ui::e($edge['relation'].' · '.($edge['strength']??'unrated')).'</summary><p>'.Ui::e($edge['rationale']).'</p>';if($edge['passage_id']===null)echo '<p>Citation-only relation; no captured passage.</p>';foreach($snapshot['ledger']['passages'] as $passage)if((int)$passage['id']===(int)$edge['passage_id'])self::passage($passage);echo '</details>';}
            echo '</td></tr>';
        }
    }
    public static function budgetLabel(array $budget): string
    {
        $label=$budget['remaining'].' of '.($budget['limit']??10).' requests remaining this hour · shared across search, verification and Learn';
        if($budget['remaining']===0)$label.=' · Next request available in about '.(int)ceil($budget['retry_after_seconds']/60).' minutes';
        return $label;
    }
    private static function followups(string $csrf,int $run,bool $disabled): void
    {
        echo '<div class="learn-followups"><h4>Keep exploring the evidence</h4>';
        foreach(['caveats'=>'Explain this caveat further','compare'=>'Compare the collected sources side-by-side'] as $action=>$label){
            echo '<form method="post" action="/loader.php?view=research" data-research-action="research_learn">'.$csrf.'<input type="hidden" name="action" value="research_learn"><input type="hidden" name="run_id" value="'.$run.'"><input type="hidden" name="learn_action" value="'.$action.'"><button class="btn btn-outline-secondary" data-learn-followup'.($disabled?' disabled':'').'>'.$label.'</button></form>';
        }
        echo '</div>';
    }
    private static function livingControls(array $snapshot,string $csrf,bool $map=false): void
    {
        if((int)$snapshot['run']['flow_version']<2)return;
        $id=$map?'map':'list';
        echo '<form class="living-controls" method="post" action="/loader.php?view=research" data-research-action="research_living" data-living-controls="'.$id.'">'.$csrf.'<input type="hidden" name="run_id" value="'.(int)$snapshot['run']['id'].'"><h3>Grow and steer the living map</h3><p>Model ideas are provisional and unchecked. Explore with no branches selected to grow from the brief. Select up to five branches for a focused action. Web Evidence runs only after explicit lock-in.</p><label for="'.$id.'-living-nodes">Branches (Ctrl/Cmd or Shift to select several)</label><select class="form-select" multiple size="5" id="'.$id.'-living-nodes" name="node_ids[]" data-living-nodes>';
        foreach($snapshot['nodes'] as $node)if(in_array($node['type'],Investigation::ideaTypes(),true))echo '<option value="'.(int)$node['id'].'">#'.(int)$node['id'].' · '.Ui::e($node['title']).' · '.['Active','Secondary','Tertiary'][(int)$node['layer']].' · '.Ui::e(ucfirst(str_replace('_',' ',$node['provenance_tag']??'legacy'))).'</option>';
        echo '</select><label for="'.$id.'-living-action">Action</label><select class="form-select" name="action" id="'.$id.'-living-action"><option value="research_explore">Explore further (model only)</option><option value="research_promote_layer">Promote one layer</option><option value="research_demote_layer">Demote one layer</option><option value="research_park">Park in Tertiary</option><option value="research_lock_evidence">Lock in with Evidence</option></select><label for="'.$id.'-living-mode">Model exploration mode</label><select class="form-select" name="explore_mode" id="'.$id.'-living-mode"><option value="explore">Explore further</option><option value="association">Generate associations</option><option value="counter">Surface counters</option><option value="edge_case">Find edge cases</option><option value="reframing">Reframe</option></select><label for="'.$id.'-park-reason">Park reason (optional)</label><textarea class="form-control" rows="2" maxlength="1000" name="park_reason" id="'.$id.'-park-reason"></textarea><button class="btn btn-primary"'.'>Apply selected action</button><p data-living-help>Growth and lock-in require an idle exploration or verification-review stage. Lock only unlocked Active/Secondary branches; a bounded plan and challenge use the usual request and spend limits. Layer changes never call AI or remove saved nodes.</p></form>';
    }
    private static function mindMap(string $csrf,int $run,array $snapshot): void
    {
        echo '<div class="mindmap-switch" data-mindmap-switch hidden role="group" aria-label="Investigation view"><button type="button" class="btn btn-outline-secondary" data-investigate-view="map" aria-pressed="false">Map</button><button type="button" class="btn btn-outline-secondary" data-investigate-view="list" aria-pressed="true">List</button></div><section class="mindmap" data-mindmap hidden aria-label="Research mind map"><div class="mindmap-toolbar"><div class="map-filters" role="group" aria-label="Map filters">';
        foreach(['all'=>'All','dream_claim'=>'Claims','source'=>'Sources','passage'=>'Passages','edge'=>'Edges','question'=>'Untested ideas','dead_end'=>'Dead ends','open'=>'Open'] as $key=>$label)echo '<button type="button" class="btn btn-outline-secondary" data-map-filter="'.$key.'" aria-pressed="'.($key==='all'?'true':'false').'">'.$label.'</button>';
        echo '</div><div class="map-navigation" role="group" aria-label="Map navigation"><button type="button" class="btn btn-outline-secondary" data-map-command="fit">Fit</button><button type="button" class="btn btn-outline-secondary" data-map-command="reset">Reset layout</button><button type="button" class="btn btn-outline-secondary" data-map-command="in" aria-label="Zoom in">+</button><button type="button" class="btn btn-outline-secondary" data-map-command="out" aria-label="Zoom out">−</button><button type="button" class="btn btn-outline-secondary" data-map-command="collapse">Collapse all</button><button type="button" class="btn btn-outline-secondary" data-map-command="expand">Expand all</button></div></div><div class="map-outcomes" data-map-outcomes role="group" aria-label="Claim outcomes"></div><p class="map-announcement" data-map-announcement role="status" aria-live="polite"></p><div class="map-workspace"><div class="map-viewport" data-map-viewport tabindex="0" aria-label="Scrollable investigation map"><div class="map-space" data-map-space><div class="map-world" data-map-world></div></div><p class="map-empty" data-map-empty role="status" hidden></p></div><aside class="map-inspector" data-map-inspector aria-label="Node inspector"><div data-map-inspector-content><h3>Explore the investigation</h3><p>Select a node to inspect its claims, evidence and status.</p></div>'.(self::$ownerControls?'<p><a class="btn btn-outline-secondary" data-map-promote href="/loader.php?view=nasa&amp;source=research:'.self::$researchProject.'" hidden>Promote selected idea into NASA planning</a></p>':'').'<div data-map-ledger></div><form method="post" action="/loader.php?view=research" data-research-action="research_rank" data-map-rank hidden>'.$csrf.'<input type="hidden" name="action" value="research_rank"><input type="hidden" name="run_id" value="'.$run.'"><input type="hidden" name="node_id"><label for="map-path-weight">Research priority weight (10–100)</label><input class="form-control" id="map-path-weight" name="path_weight" type="number" min="10" max="100"><label for="map-path-tier">Model budget</label><select class="form-select" id="map-path-tier" name="model_tier"><option value="primary">Automatic by priority</option><option value="economy">Economy · GPT-4.1 mini</option></select><button class="btn btn-outline-primary">Update path priority</button></form>'; self::livingControls($snapshot,$csrf,true); echo '<div class="map-inspector-actions"><button type="button" class="btn btn-outline-secondary" data-map-toggle-branch disabled hidden>Collapse pathway</button><button type="button" class="btn btn-outline-secondary" data-map-copy hidden>Copy source link</button></div><form method="post" action="/loader.php?view=research" data-research-action="research_step" data-map-focus>'.$csrf.'<input type="hidden" name="action" value="research_step"><input type="hidden" name="run_id" value="'.$run.'"><input type="hidden" name="focus_node_id"><label for="map-focus-note" class="form-label">Focus for this search only (optional)</label><textarea id="map-focus-note" class="form-control" name="focus_note" rows="2" maxlength="1000" placeholder="For example: find counter-evidence"></textarea><button class="btn btn-primary" data-map-search disabled>Search this direction</button><p data-map-focus-help>Available during Evidence with a remaining planned search. No new search slots are added.</p></form><form method="post" action="/loader.php?view=research" data-research-action="research_learn" data-map-learn>'.$csrf.'<input type="hidden" name="source_selection_explicit" value="1"><input type="hidden" name="action" value="research_learn"><input type="hidden" name="run_id" value="'.$run.'"><input type="hidden" name="learn_action" value="explain"><div data-map-source-inputs></div><button class="btn btn-outline-primary" data-map-learn-button disabled>Learn from selected sources</button></form></aside></div><div class="map-review" data-map-review hidden><p>Unchecked prior — choose the claims to verify. Excluded claims remain in List and cannot be restored to this run after Continue.</p><button type="button" class="btn btn-outline-secondary" data-map-select="all">Select all</button><button type="button" class="btn btn-outline-secondary" data-map-select="none">Select none</button><span data-map-selection-count role="status"></span><button type="button" class="btn btn-primary" data-map-continue>Continue with selected claims</button></div><p class="map-evidence-help" tabindex="0" data-map-evidence-help hidden>Select a claim, its question or linked dead end and choose Search this direction, or use Continue next phase for the planned search. Each focused search replaces a remaining planned slot; priority and model budgets still apply.</p></section>';
    }
    public static function ledger(array $snapshot,string $csrf): void
    {
        $ledger=$snapshot['ledger']??['edges'=>[],'passages'=>[],'claim_versions'=>[],'sources'=>[]];
        echo '<section class="evidence-ledger" data-evidence-ledger'.(!(int)($snapshot['run']['rigour_version']??0)&&!$ledger['edges']?' hidden':'').'><h3>Claim–evidence ledger</h3><p>Typed relations are model assessments, not proof. Captured snippets are not independently fetched or verified page text.</p><div data-ledger-entries>';
        foreach($ledger['edges'] as $edge){
            echo '<article class="ledger-edge"><h4>Claim #'.(int)$edge['claim_id'].' · '.Ui::e($edge['relation']).'</h4><p>'.Ui::e($edge['rationale']).'</p><small>'.Ui::e($edge['strength']??'Unrated').' strength · edge #'.(int)$edge['id'].'</small>';
            foreach($ledger['passages'] as $passage)if((int)$passage['id']===(int)$edge['passage_id'])self::passage($passage);
            if($edge['passage_id']===null)echo '<p>Citation-only relation — no captured source passage.</p>';
            foreach($ledger['sources'] as $source)if((int)$source['id']===(int)$edge['source_id']&&Investigation::sourceUrl($source['url']))echo '<a href="'.Ui::e($source['url']).'" target="_blank" rel="noopener noreferrer">'.Ui::e($source['title']).'</a><p>'.Ui::e($source['shared_origin']??'Independence not assessed.').'</p>';
            echo '</article>';
        }
        echo '</div><details><summary>Claim assessment history</summary><div data-ledger-history>';
        foreach($ledger['claim_versions'] as $version)echo '<p>Claim #'.(int)$version['claim_id'].' · '.Ui::e($version['status'].' · '.$version['created_by'].' · '.$version['rationale']).'</p>';
        echo '</div></details><details class="verification-panel"><summary>Verification findings</summary><div data-verification-results>';
        $high=false;
        foreach($snapshot['nodes'] as $node)if($node['type']==='phase'&&in_array($node['title'],['Verification','Repair'],true)){
            $data=json_decode($node['data_json'],true)??[];echo '<h4>'.Ui::e($node['title'].' · '.$node['status']).'</h4>';
            foreach($data['defects']??[] as $defect){if($node['title']==='Verification'&&$defect['severity']==='high')$high=true;echo '<p>'.Ui::e($defect['severity'].' · '.$defect['kind'].' · '.$defect['description']).'</p>';}
            foreach($data['calculations']??[] as $check)echo '<p>'.Ui::e('Arithmetic '.$check['operation'].' ('.$check['a'].', '.$check['b'].'): reported '.$check['reported'].'; expected '.($check['expected']??'undefined').' · '.($check['arithmetic_correct']?'passed':'failed').'. Operands still require source validation.').'</p>';
            if($node['status']==='complete'&&!($data['defects']??[]))echo '<p>No defects reported by the grouped model check. This is not independent source verification.</p>';
        }
        echo '</div></details><p data-ledger-freeze>'.((int)($snapshot['run']['evidence_frozen']??0)?'Frozen evidence version '.(int)$snapshot['run']['evidence_version']:'Evidence is still provisional.').'</p><div data-verification-controls'.($snapshot['run']['phase']!=='verification_review'||$snapshot['run']['status']!=='running'?' hidden':'').'>';
        echo self::form($csrf,'research_finish',(int)$snapshot['run']['id'],'Finish and freeze evidence');
        echo self::form($csrf,'research_repair',(int)$snapshot['run']['id'],'Review high-impact gaps once','btn-outline-secondary',!$high||(int)$snapshot['run']['repair_count']>0||$snapshot['budget']['remaining']<1);
        echo '<p>Finish uses no provider request. Optional repair uses one bounded request, has no search tools, and cannot retry an unknown outcome.</p></div></section>';
    }
    public static function passage(array $passage): void
    {
        echo '<details class="evidence-passage"><summary>Passage #'.(int)$passage['id'].' · '.Ui::e($passage['fetch_scope']).'</summary><blockquote>'.Ui::e($passage['exact_text']).'</blockquote><small>'.Ui::e($passage['locator']??'No locator supplied').' · SHA-256 '.Ui::e($passage['content_hash']).'</small></details>';
    }
    private static function createCard(string $csrf,array $values=[]): void
    {
        $allowance='';if(self::$ownerControls)try{$allowance=BriefSuggestions::usageLabel((new BriefSuggestions((string)getenv('AICONTROL_PRIVATE_DIR')))->usage());}catch(\Throwable){$allowance='Writing-help usage is unavailable. No allowance was reset.';}
        $starters=[
            'Decision'=>'Is [option A] better than [option B] for [person or organisation] in [place and timeframe], given [budget or constraint]? What evidence would settle it?',
            'Claim check'=>'How well supported is the claim that “[claim]”? Focus on primary sources and recent data. What evidence would weaken it? Mark indirect evidence clearly.',
            'Compare approaches'=>'Compare [approach A] with [approach B] for [goal] in [context]. Prefer primary sources and identify where evidence is thin or contradictory.',
            'Local / practical'=>'For a [household or business] in [city or region], is [action] worthwhile under current prices and rules? What numbers or rules would change the answer?',
            'Open investigation'=>'What is currently known about [topic], what remains uncertain, and what would be the highest-value next question to test?',
            'Perth solar'=>'Is rooftop solar worthwhile for a typical Perth household in 2026 under current Synergy tariffs and feed-in rates? Focus on payback, system size and bill impact. Prefer independent numbers. Out of scope: commercial and off-grid systems.'
        ];
        echo '<section class="card research-create-card" aria-labelledby="research-create-title" data-brief-create data-connected="'.(AgentRunner::configured()?'1':'0').'"><div class="card-body"><div class="research-eyebrow">START WITH A QUESTION</div><h2 id="research-create-title">What do you want to find out?</h2><p class="create-intro">A focused brief produces better hypotheses, sharper searches and clearer dead ends. You can refine your question before starting research.</p><div class="brief-create-layout"><form method="post" action="/loader.php?view=research" data-create-research>'.$csrf.'<input type="hidden" name="action" value="research_project"><input type="hidden" name="start_research" value="1"><label class="form-label" for="research-name">Working title</label><input id="research-name" name="name" class="form-control mb-3" maxlength="160" required value="'.Ui::e($values['name']??'').'" placeholder="A short name you will recognise"><label class="form-label" for="research-brief">Research brief</label><textarea id="research-brief" name="brief" class="form-control brief-draft" rows="8" maxlength="4000" required aria-describedby="brief-guidance brief-count">'.Ui::e($values['brief']??'').'</textarea><p id="brief-guidance" class="brief-guidance">Write a specific question, the place or timeframe that matters, and what evidence would change your mind. Add what is out of scope.</p><p id="brief-count" class="brief-count" data-brief-count>Up to 4,000 bytes for your saved brief. Live writing help reads drafts up to 2,000 bytes.</p><div class="brief-starters" role="group" aria-label="Quick starters">';
        foreach($starters as $label=>$text)echo '<button type="button" class="brief-chip" data-brief-starter="'.Ui::e($text).'" hidden>'.Ui::e($label).'</button>';
        echo '</div><p data-starter-hint hidden>Starters replace the brief. You can undo the last replacement.</p><button type="button" class="btn btn-sm btn-outline-secondary mb-3" data-brief-undo hidden>Undo last change</button><details class="brief-examples"><summary>Read or copy starter examples</summary><dl>';
        foreach($starters as $label=>$text)echo '<dt>'.Ui::e($label).'</dt><dd>'.Ui::e($text).'</dd>';
        echo '</dl></details><section class="brief-live" data-brief-live hidden aria-labelledby="brief-live-title"><div class="brief-live-heading"><h3 id="brief-live-title">Suggestions for a sharper brief</h3><label class="form-check"><input type="checkbox" class="form-check-input" data-brief-enabled'.(AgentRunner::configured()?' checked':' disabled').'><span class="form-check-label">Automatic suggestions while typing</span></label></div><p>Suggestions update after a 2-second typing pause, or 1 second after mouse or scroll activity. Activity updates are combined and spaced at least 8 seconds apart. Choosing an alternative requests one replacement; Refresh suggestions requests a full new set. Uses API credits, up to 20 requests and $0.01 USD per rolling hour across this workspace. Suggestions never start research.</p><p data-brief-allowance>'.Ui::e($allowance).'</p><p role="status" aria-live="polite" data-brief-status>Type at least 16 characters for live suggestions.</p><pre class="brief-stream" data-brief-stream hidden aria-label="Suggestion being received"></pre><div class="brief-suggestions" data-brief-suggestions role="region" aria-label="Suggested briefs" aria-live="polite"></div><button type="button" class="btn btn-sm btn-outline-secondary" data-brief-refresh>Refresh suggestions</button></section><button class="btn btn-primary mt-3" data-create-submit>Create and start research</button><p class="form-hint">Saves your brief, opens the map and starts model-based exploration. API credits apply. Use Stop on the map to pause; web Evidence still requires your explicit branch selection.</p></form><aside class="brief-coach"><details open data-brief-tips><summary>What makes a strong brief</summary><p>Give your investigation four things to work with.</p><ul class="brief-checklist"><li data-quality="question">A clear, specific question</li><li data-quality="context">A relevant place, timeframe or audience</li><li data-quality="evidence">Evidence that could change the answer</li><li data-quality="focus">A focused scope, rather than everything about a topic</li></ul><p class="form-hint">These are writing prompts, not a score. They never prevent you from creating a project.</p><h3>From broad to testable</h3><p><strong>Broad:</strong> Research solar power.</p><p><strong>Focused:</strong> Is rooftop solar worthwhile for a Perth household in 2026? Compare payback under current tariffs with independent data. Out of scope: commercial systems.</p></details></aside></div></div></section>';
    }
    private static function bandwidthPreview(string $entry, string $csrf): void
    {
        $directory = BandwidthPreview::destination($entry, $_SERVER['SCRIPT_FILENAME'] ?? null);
        if (!self::$ownerControls || $directory === null) {
            return;
        }
        echo '<div class="mb-3" role="group" aria-label="Bandwidth preview">';
        if (is_file($directory . '/index.html')) {
            echo '<a class="btn btn-outline-secondary me-2" href="'.BandwidthPreview::PATH.'" target="_blank" rel="noopener noreferrer">Open Bandwidth preview</a>';
        }
        if (is_file($directory . '/loader.php')) {
            echo '<a class="btn btn-outline-secondary" href="'.BandwidthPreview::PATH.'loader.php" target="_blank" rel="noopener noreferrer">Bandwidth installer</a>';
        } elseif (getenv('AICONTROL_PIN_VERIFIED') === '1') {
            echo '<form method="post" action="'.BandwidthPreview::ENTRY.'?view=research">'.$csrf.'<button class="btn btn-outline-secondary" name="action" value="research_prepare_bandwidth">Prepare Bandwidth installer</button></form>';
        }
        echo '</div>';
    }
    public static function render(array $data,string $csrf):void
    {
        $workspace=$data['workspace'];$project=$workspace['project'];self::$ownerControls=(bool)($data['owner_controls']??false);self::$researchProject=(int)($project['id']??0);$snapshot=$workspace['snapshot'];$run=$snapshot['run']??null;
        $review=$run && $run['status']==='running' && $run['phase']==='dream_review';
        $entry=$_SERVER['SCRIPT_NAME']??'/loader.php';
        if(!preg_match('~^/[A-Za-z0-9_./-]+\.php$~D',$entry))$entry='/loader.php';
        self::bandwidthPreview($entry, $csrf);
        if($project&&self::$ownerControls)echo '<div hidden data-term-help-config data-entry="'.Ui::e($entry).'" data-project-id="'.(int)$project['id'].'"></div>';
        if(!$project)self::createCard($csrf,$data['create_values']??[]);
        else {
            $start='<form method="post" action="/loader.php?view=research" data-research-action="research_start">'.$csrf.'<input type="hidden" name="action" value="research_start"><input type="hidden" name="project_id" value="'.(int)$project['id'].'"><button class="btn btn-primary"'.(!AgentRunner::configured()||($run&&in_array($run['status'],['pending','running'],true))?' disabled':'').'>'.($run?'Start new investigation':'Start research').'</button></form>';
            self::dashboard($project,$snapshot,$start);
            echo '<div class="research-project-actions"><a class="btn btn-outline-secondary" href="/loader.php?view=research&amp;new=1">New research</a>';
            if(self::$ownerControls)echo '<form method="post" target="_blank" action="/loader.php?view=research" data-research-handover>'.$csrf.'<input type="hidden" name="action" value="research_handover"><input type="hidden" name="project_id" value="'.(int)$project['id'].'"><input type="hidden" name="format" value="view"><button class="btn btn-outline-secondary">Export for chatbot review</button></form>';
            echo '</div><details class="research-project-menu" data-project-menu><summary>Projects &amp; settings</summary>';
        }
        echo '<p data-request-error class="research-error" role="alert"></p><div class="research-budget-notice" data-request-budget role="status">'.Ui::e(self::budgetLabel($workspace['budget'])).'</div>';
        if($data['projects']) {
            echo '<section class="card mb-3 research-project-picker"><div class="card-body"><h2>'.(!$project?'Open an existing project':'Your projects').'</h2><div class="research-project-list">';
            foreach($data['projects'] as $p)echo '<a class="btn btn-outline-secondary" href="/loader.php?view=research&amp;project='.(int)$p['id'].'"'.($project && $p['id']===$project['id']?' aria-current="page"':'').'>'.Ui::e($p['name']).' · '.Ui::e(UsageMeter::label($p['usage'])).'</a>';
            echo '</div></div></section>';
        }
        if(!AgentRunner::configured())echo '<div class="alert alert-info">Connect OpenAI in <a href="/loader.php?view=admin">Admin</a> to start an investigation or use live writing help. You can create projects now.</div>';
        if(!$project)return;
        if($run)echo $start;
        self::settings($project,$csrf);
        if($workspace['runs'])echo '<a href="#research-history">Investigation history</a>';
        echo '</details>';
        if($run){
            $active=in_array($run['status'],['pending','running'],true);$pending=(bool)array_filter($snapshot['requests'],static fn(array $r):bool=>$r['status']==='pending');$busy=$run['busy_since']!==null;
            echo '<section class="card mb-3 investigation" data-investigation '.(getenv('AICONTROL_PIN_REFRESH')==='1'?'data-research-pin-refresh ':'').(self::$ownerControls?'data-voice-available data-idea-index-controls ':'').'data-connected="'.(AgentRunner::configured()?'1':'0').'" data-phase="'.Ui::e($run['phase']).'" data-review="'.($review?'1':'0').'" data-entry="'.Ui::e($entry).'" data-run-id="'.(int)$run['id'].'" data-status="'.Ui::e($run['status']).'" data-busy="'.($busy?'1':'0').'"><div class="card-body"><div class="investigation-heading"><div><h2>Investigation #'.(int)$run['id'].'</h2><p data-research-summary role="status" aria-live="polite">'.Ui::e($run['status'].' · '.($review?'Dream complete — review claims':$run['phase'])).' · '.(int)$run['token_input'].' input / '.(int)$run['token_output'].' output tokens confirmed'.($run['usage_unknown']?' · some usage unknown':'').'</p></div><div class="research-controls">';
            echo '<div data-stop-control'.(!$active&&!$pending?' hidden':'').'>'.self::form($csrf,'research_stop',(int)$run['id'],'Stop research','btn-outline-danger').'</div><div data-step-control'.(!$active||$busy||$review||in_array($run['phase'],['verification_review','exploring'],true)?' hidden':'').'>'.self::form($csrf,'research_step',(int)$run['id'],'Continue next phase','btn-outline-secondary').'</div>';
            echo '<form method="post" action="/loader.php?view=research" data-research-action="research_expand_pathway" hidden>'.$csrf.'<input type="hidden" name="action" value="research_expand_pathway"><input type="hidden" name="run_id" value="'.(int)$run['id'].'"><input type="hidden" name="node_id"><input type="hidden" name="use_chat_summary" value="0"><button type="submit">Expand this pathway</button></form>';
            echo '<div hidden>'.self::form($csrf,'research_resume',(int)$run['id'],'Resume research','btn-outline-secondary').'</div>';
            echo self::form($csrf,'research_export',(int)$run['id'],'Export Markdown','btn-outline-secondary').'</div></div>';
            echo '<p data-research-reason>'.Ui::e($run['stop_reason']).'</p><p class="research-error" data-research-error role="alert"></p><div class="research-recovery" data-recovery'.(!in_array($run['status'],['interrupted','uncertain','incomplete','failed'],true)?' hidden':'').'><p>Saved ideas and evidence remain available. An in-flight call may still be billed.</p><form method="post" action="/loader.php?view=research" data-research-action="research_start">'.$csrf.'<input type="hidden" name="action" value="research_start"><input type="hidden" name="project_id" value="'.(int)$project['id'].'"><button class="btn btn-outline-primary">Start a new investigation from this project</button></form></div>';
            echo '<details class="research-run-notes"><summary>Usage &amp; Stop behavior</summary><p>Tokens are confirmed after each response. Stop prevents the next phase; an in-flight call may finish or be billed. Saved evidence remains available.</p></details><ol class="research-phase-rail" aria-label="Investigation stages" data-phase-rail>';
            $completed=array_column(array_filter($snapshot['nodes'],static fn(array $n):bool=>$n['type']==='phase'&&$n['status']==='complete'),'title');
            foreach(['dream'=>'01 · Dream','dream_review'=>'02 · Review','plan'=>'03 · Plan','evidence'=>'04 · Evidence',((int)$run['rigour_version']===1?'verification':'reconciliation')=>'05 · Findings'] as $phase=>$label){ $done=in_array(ucfirst($phase),$completed,true)||($phase==='dream_review'&&$run['phase']!=='dream'&&$run['phase']!=='dream_review');$target=in_array($phase,['dream','dream_review'],true)?'board':($phase==='reconciliation'?'outcomes':'tree');echo '<li data-phase="'.$phase.'"'.($done?' data-done="1"':'').($run['phase']===$phase?' aria-current="step"':'').'><a href="#research-'.$target.'"'.(!$done?' aria-disabled="true" tabindex="-1"':'').'>'.Ui::e($label).'</a></li>'; }
            echo '</ol><p class="research-live-progress" data-live-progress role="status"></p><div class="research-metrics" data-research-metrics><div><strong>'.count(array_filter($snapshot['nodes'],static fn(array $n):bool=>$n['type']==='dream_claim')).'</strong><span>prior claims</span></div><div><strong>'.count($snapshot['sources']).'</strong><span>collected sources</span></div><div><strong>'.Ui::e($run['status']).'</strong><span>run status</span></div></div><div class="research-subtabs"><a href="#investigate-'.(int)$run['id'].'">Investigate</a><a href="#learn-'.(int)$run['id'].'" data-learn-link'.(!$snapshot['sources']?' hidden':'').'>Learn</a></div><section id="investigate-'.(int)$run['id'].'">';self::mindMap($csrf,(int)$run['id'],$snapshot);echo '<div data-investigate-list>';self::livingControls($snapshot,$csrf);self::usage($snapshot);echo '<details class="research-paths"><summary>Research paths · priority, model budget and untested questions</summary><p>Priority controls attention and model budget, not probability or evidence strength. High priority uses green; lower priority uses grey; purple dashed paths are untested ideas.</p><div data-research-paths>';self::paths($snapshot,$csrf);echo '</div></details>';self::ledger($snapshot,$csrf);echo '<section id="research-outcomes" data-claim-matrix'.($run['status']!=='complete'?' hidden':'').'><h3>Claim outcomes</h3><div class="claim-matrix-scroll"><table class="table"><thead><tr><th scope="col">Claim</th><th scope="col">Outcome</th><th scope="col">Key sources</th></tr></thead><tbody data-matrix-rows>';self::matrix($snapshot);echo '</tbody></table></div></section><div class="research-section-heading"><span class="research-eyebrow">CLAIMS &amp; EVIDENCE</span><p>Each claim starts as a hypothesis. Sources and findings appear beneath the claim they test.</p></div><section id="research-board" class="dream-board" aria-label="Dream claim board"><h3>Model’s prior — not yet checked</h3><p class="dream-empty" data-dream-empty'.(array_filter($snapshot['nodes'],static fn(array $n):bool=>$n['type']==='dream_claim')?' hidden':'').'>'.Ui::e($active&&$run['phase']==='dream'?'Generating prior hypotheses… Claims will appear as they are saved. No evidence has been established yet.':'No prior claims were saved. Inspect the saved status before starting again.').'</p><div class="dream-skeleton" data-dream-skeleton aria-hidden="true"'.($run['phase']!=='dream'||!$active?' hidden':'').'><span></span><span></span></div><p data-review-copy'.(!$review?' hidden':'').'>Choose what to verify. Uncheck weak claims, then continue. Unselected claims are excluded from Plan, Evidence and Reconciliation for this run; this selection cannot be changed after Continue.</p><form method="post" action="/loader.php?view=research" data-research-action="research_continue">'.$csrf.'<input type="hidden" name="action" value="research_continue"><input type="hidden" name="run_id" value="'.(int)$run['id'].'"><div class="review-shortcuts" data-review-shortcuts hidden><button type="button" class="btn btn-outline-secondary" data-keep="all">Keep all</button><button type="button" class="btn btn-outline-secondary" data-keep="priority">Keep high-priority only</button><button type="button" class="btn btn-outline-secondary" data-keep="confidence">Exclude low-confidence</button></div><div class="dream-grid" data-dream-cards>';self::board($snapshot);
            echo '</div><div class="claim-review-actions"><span data-selection-count aria-live="polite"></span><button class="btn btn-primary" data-continue-claims'.(!$review?' hidden':'').'>Continue with selected claims</button></div><noscript><p>'.((int)$run['flow_version']>=2?'Use the living-map form above to explore or explicitly lock selected branches with Evidence.':'Continue uses all claims when JavaScript is unavailable.').'</p></noscript></form><div class="prior-context" data-prior-context>';
            foreach($snapshot['nodes'] as $node){$context=json_decode($node['data_json']??'{}',true);if(isset($context['least_confident']))echo '<h4>Prior context</h4><p><strong>Competing angles: </strong>'.Ui::e(implode('; ',$context['competing_angles'])).'</p><p><strong>Least confident: </strong>'.Ui::e($context['least_confident']).'</p><p><strong>Background assumptions: </strong>'.Ui::e(implode('; ',$context['background_assumptions'])).'</p>';}
            echo '</div></section><details id="research-tree" class="full-research-tree"><summary>Full investigation tree</summary><div data-research-tree>';self::nodes($snapshot['nodes']);
            echo '</div></details><details class="source-catalog"><summary>Source library</summary><p>Links come from completed provider web-search citations. Summaries are model paraphrases, not independently verified quotations.</p><div data-research-sources>';self::sources($snapshot['sources'],$snapshot['ledger']['passages']??[]);echo '</div></details><p data-source-empty'.($snapshot['sources']?' hidden':'').'>No source cards collected yet. Learn becomes available once evidence exists.</p></div></section><section id="learn-'.(int)$run['id'].'" data-learn-panel'.(!$snapshot['sources']?' hidden':'').'><h3>Learn</h3><p>Uses only this run’s collected cards and project brief. No new web search or shared Admin notes are sent. Available after the investigation stops.</p><form method="post" action="/loader.php?view=research" data-research-action="research_learn">'.$csrf.'<input type="hidden" name="action" value="research_learn"><input type="hidden" name="run_id" value="'.(int)$run['id'].'"><label class="form-label" for="learn-action">Learning action</label><select id="learn-action" class="form-select mb-3" name="learn_action"><option value="explain">Explain findings</option><option value="caveats">Caveats and limitations</option><option value="compare">Compare sources</option><option value="deeper">Go deeper</option><option value="check">Check my understanding</option></select><label class="form-label" for="learn-question">Question or your understanding (optional)</label><textarea id="learn-question" name="question" class="form-control mb-3" rows="3" maxlength="2000"></textarea><button class="btn btn-primary" data-learn-submit'.($active||$pending||!AgentRunner::configured()?' disabled':'').'>Learn from collected evidence</button></form><div data-learn-results role="region" aria-label="Saved learning responses">';
            foreach($snapshot['nodes'] as $learn)if($learn['type']==='learn')echo '<article class="research-message" data-learning-id="'.(int)$learn['id'].'"><h4>'.Ui::e($learn['title'].' · '.$learn['status']).'</h4><p>'.Ui::e($learn['content']).'</p></article>';
            echo '</div><div data-learn-followups'.(!array_filter($snapshot['nodes'],static fn(array $n):bool=>$n['type']==='learn'&&$n['status']==='complete')?' hidden':'').'>';self::followups($csrf,(int)$run['id'],$active||$pending||!AgentRunner::configured());echo '</div></section></div></section>';
        } else { echo '<div class="alert alert-info">No investigation yet. Start research to build a visible tree of unchecked claims, searches, source cards and findings.</div>'; }
        if($workspace['runs']){
            echo '<details class="card mb-3" id="research-history"><summary class="card-body">Investigation history</summary><div class="card-body">';
            foreach($workspace['runs'] as $old)echo '<p><a href="/loader.php?view=research&amp;project='.(int)$project['id'].'&amp;run='.(int)$old['id'].'">Run #'.(int)$old['id'].' · '.Ui::e($old['status']).' · '.Ui::e(Ui::time((int)$old['started_at'])).'</a></p>';
            echo '</div></details>';
        }
        echo '<details class="card"><summary class="card-body">Simple chat and earlier conversations</summary><div class="card-body"><p>Legacy project chat remains available. Investigations and Learn share its request limit.</p><div class="research-conversation" role="region" aria-label="Earlier research conversation">';
        foreach($data['messages'] as $message)if((int)$message['project_id']===(int)$project['id']){
            echo '<article class="research-message"><h3>'.($message['role']==='user'?'You':'Research assistant').' · '.Ui::e($message['status']).'</h3><p>'.Ui::e($message['text']?:'Waiting for the provider outcome.').'</p>';
            if($message['status']==='pending' && (int)$message['created_at']<time()-120)echo '<form method="post" action="/loader.php?view=research">'.$csrf.'<input type="hidden" name="action" value="research_resolve"><input type="hidden" name="message_id" value="'.(int)$message['id'].'"><button class="btn btn-outline-secondary">Mark interrupted request as uncertain</button></form>';
            echo '</article>';
        }
        echo '</div><form method="post" action="/loader.php?view=research" data-research-chat>'.$csrf.'<input type="hidden" name="action" value="research_chat"><input type="hidden" name="project_id" value="'.(int)$project['id'].'"><label class="form-label" for="simple-research-message">Message</label><textarea id="simple-research-message" name="message" class="form-control mb-3" rows="3" maxlength="4000" required></textarea><label class="form-check mb-3"><input class="form-check-input" type="checkbox" name="web" value="1" checked><span class="form-check-label">Search the web for current sources (provider charges apply)</span></label><button class="btn btn-primary"'.(!AgentRunner::configured()?' disabled':'').'>Send research message</button><span class="ms-2" data-research-status role="status"></span></form></div></details>';
    }
}
