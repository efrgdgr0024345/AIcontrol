# Everyday engineering beside NASA Managed

An owner chooses a pathway before saving the first intent. **Focused** is the
selected starting option for new Everyday workspaces. The owner confirms it by
saving the intent. The optional suggestion uses saved context and leaves the
selection to the owner.

| Pathway | How the owner works |
| --- | --- |
| Scratch | Save an intent and optional tags. Add observations or results as short notes. Marking an intent done records owner completion for that version. |
| Focused | Record promises and observations. Plan a cycle manually or ask for a short pathway of one to three cycles. Confirm a promise with an actual observation and its source. Scope and configuration can remain unknown where the promise permits it. |
| Structured | Use a working agreement, multi-cycle planning, scoped promises, separate owner evidence review, and exact expected and tested configuration for new promises. |

**NASA Managed** remains a separate mode with phase gates, artifacts, reviewed
baselines and tailoring. Moving to it uses the existing owner mode decision
with a reason, remaining exposure and a revisit trigger.

Promotion preserves earlier records and opens a checklist for the new pathway.
Missing agreement, scope, configuration and evidence stay unrecorded until the
owner supplies them. Lowering a pathway requires an owner reason and is blocked
by high or unassessed open risks. Moving to Scratch also checks for unverified
promises with a required configuration. Earlier promises and cycles retain
their recorded rules. History and the project JSON show the decision, reason
and timestamp. Saved advice based on an earlier profile stays available for
inspection or rejection.

The database upgrade appends a migration profile for existing Everyday
workspaces. Projects with saved cycles, a route, commitments, adopted formal
records or a baseline move to Structured. Intent-only work moves to Focused.
Existing NASA Managed projects continue in their saved mode.

Five views keep the result understandable: Pathway, Current cycle, Results,
Why this?, History. The “Why” view retains exact project references, a concise
rationale, known handbook principle and practical control. Results distinguish
reported work, evidence scope/configuration, review and effective owner verification.
Unknown exposure stays unknown; document completion is not product confidence.

## Authority, records and context

Private additive engineering_* version tables hold profiles, intent/agreement,
pathway/cycle/commitment objects, links, pending proposals, cycle configurations
and owner-reported observations. Persistent requirements/risks/decisions reuse
nasa_items; commitments reference exact versions rather than copying promises.

Everyday AI operations produce tool-free pending proposals with strict schemas,
declared local IDs, exact known references and supplied handbook IDs. Scratch
allows short advice on the intent and observations. Focused allows short
planning with lightweight cycles. The saved pathway governs both provider and
owner-edited proposal validation. AI cannot change pathways. All operations share
NASA's existing eight workspace calls/hour, $1/source-project rolling-day budget,
120,000 input-byte and 6,000 output-token caps, ProviderGate and no automatic retry.
Responses/edits are capped at 10,000 UTF-8 JSON bytes so the complete proposal can
be inspected and edited through the normal bounded owner POST form.

The authoritative context includes current adopted intent/commitments/decisions,
selected task/research/evidence scope, result/configuration references and a
coverage manifest. Legacy ai_draft material is quarantined and read-only.
Full-scope hashes protect beyond bounded summaries. Input plus manifest plus
hash compile under the protected panel/research transaction. Staging and owner
adoption recheck revisions/full digest; a changed context supersedes advice.

Owner adoption validates every member/reference/dependency and appends one atomic
change set. Promises remain unverified, cycles planned and risks unaccepted.
Existing obligations must be structurally carried or explicitly disposed of;
mentioning a commitment in explanatory prose is insufficient. Dependencies must
be closed before a dependent cycle starts. Only the owner starts/reviews/pauses/
replans/closes; no next cycle starts automatically. Scope removal needs an explicit
owner decision, and incomplete closure retains unresolved promises and risks.

Starting/replanning captures exact intent/pathway/item/agreement versions and
available project configuration. The managed project's code reference is separate
from AIcontrol’s own installed SHA; unknown configuration is never invented.
Formal baselines additionally retain the engineering context for comparison;
restoring formal items does not silently restart or roll back cycles/mode.

## Evidence and unknowns

Focused verification records the observation, its reference and the owner's
explicit confirmation. It enforces any chosen scope. Owners can capture the
tested configuration and can require an exact configuration using the evidence
controls. Structured verification requires a separate review of captured evidence
with the exact expected and tested configurations and a known required scope.
Fixture, local, live-provider and hosted scopes remain distinct. Relevant
constraint or source changes invalidate effective support. Scratch completion and
work reports are stored separately from promise verification.

These new constraints persist across edits/mode changes. Old records and reviewed
snapshots keep their original meaning and hashes; their missing new metadata is
labelled unknown, never upgraded. Every result records its source/scope/limits;
a report of completed work cannot verify a promise by itself.

Unassessed risk stores null ratings with rating_status=not_assessed, rather than a
fabricated 1–5 score or zero/green exposure. Formal readiness and context packs
show that uncertainty. Existing scored risks retain their recorded assessments.

## Human controls and handover

The owner can correct intent/agreement in ordinary forms, edit/adopt/reject a
proposal, choose a cycle, record observations and review evidence without JS.
Advanced JSON remains available for a whole structured proposal. Mode and cycle
history, earlier proposal versions, failed/stale advice and work reports remain
traceable. No credential, private model reasoning or secret-bearing DOM dump is
part of this explanation.

SE Context Pack includes the operating model, current results, evidence metadata,
handbook applications and explicit coverage. Everyday next moves follow current
intent/cycle/evidence rather than the first missing formal document. Formal checks
remain separately labelled. Older baseline/pack omissions mean “not captured.”

Public generation of formal document bundles now stages collaborator proposals
before adoption too. Legacy provider compatibility remains internal; formal AI
reviews remain explicitly advisory, never owner approval or operative authority.
Existing owner, PIN, CSRF, Stop, signing, SSH, budget and update controls remain.

## Visual pathway and proof trail

The intent and current cycle now anchor a contrasting mission panel, with one
next owner action and a compact secondary toolbar. A connected route follows the
adopted pathway's saved cycle order and shows explicit dependencies. Other retained
cycles stay separately inspectable. Paused, review and incomplete states keep
their actual labels; forecast is not a claim that work has started.

Results show Promise → Planned check → Observation → Owner review → Verification.
Planned checks match the exact promise version. Recorded observations/reviews stay
separate from compatible evidence and effective owner verification; no percentage
substitutes for proof. History sorts retained records by their saved timestamps,
preserving source order for ties and noting that cross-type same-second ordering
is not established. Light/dark, mobile, print and reduced-motion styles retain
native owner forms and keyboard paths.

Existing NASA Managed workspaces show a clear Everyday entry. Its GET link opens
and preselects the existing mode-decision form; only the owner POST with a reason,
remaining exposure and revisit condition changes operating mode.

## Validation

`everyday_pathways.php`, `everyday_engineering.php`, `everyday_provider.php`, `everyday_evidence.php`,
`everyday_context_pack.php`, `everyday_http.py` and `everyday_ui.cjs` cover authority,
legacy quarantine, complete-context freshness, references/dependencies, obligation
retention, atomic rollback, unknown risk, scoped proof, cycle ownership, readable
handbook/result traces, mobile/keyboard/no-JS and exports. The four discovered
legacy-dedup/path-retention/dependency/current-cycle bugs have explicit regressions.
Provider/browser fixtures are synthetic. Do not describe them as live model or
hosted website validation.
