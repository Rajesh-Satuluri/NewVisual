window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* batch 5: t29-01..10 */

  't29-01': {
    s: 'One test decides it: does any field take its value from the rows the planner ticks in a pivot? If yes, it has to be a Widget button. If no, I use a Rule button, because it can be global or bound anywhere. So: copy consensus to approved for the whole current working view is a Rule button, global or on the page. Approve the rows I tick is a Widget button with parentTuple, bound to that pivot. Create a new location from a form on a page with two pivots is a Rule button bound to the page, because a Widget button cannot be bound to a page.',
    a: `<p><b>Answer</b></p>
<p>The Action Button Guide's FAQ 1 gives the rule. Use a <b>Widget</b> button when any field binding picks up context from the widget (pivot): parentAttribute, parentMeasure, parentAttributeProperty and the other parent-type bindings. Otherwise use a <b>Rule</b> button. Two consequences:</p>
<ul>
<li>A Rule button can be bound to a widget, but parent-type bindings configured in a Rule button "won't work".</li>
<li>A Widget button cannot be bound to a View, Page or Workspace, and cannot be made global. The reason given on p. 34: a page or view can hold several pivots, so "it becomes ambiguous" which one to read the selection from.</li>
</ul>
<p><b>Three requirements, three decisions</b></p>
<table>
<tr><th>Requirement</th><th>Type</th><th>Why</th><th>Binding / where it lives</th></tr>
<tr><td>1. "Approve the whole consensus forecast": copy Consensus Forecast to Approved Consensus Forecast for the current working view, from any page.</td><td>Rule</td><td>No input at all, no pivot context. A Rule button is the only type that can be global.</td><td>No field bindings. Options → Global ticked, so it shows in the global toolbar after a browser reload.</td></tr>
<tr><td>2. "Approve only the rows I tick" in the approval pivot (Item × Location rows).</td><td>Widget</td><td>The input is the ticked rows. That is parentAttribute or parentTuple, which work only in a Widget button.</td><td>parentTuple binding (exact rows, no cross product). Bound to that pivot with Set Action Buttons.</td></tr>
<tr><td>3. "Create a new location under an existing group" from a page that has two pivots.</td><td>Rule</td><td>Inputs come from the form (members for the group, literal for the name), not from a pivot. The button must sit at page level, and only a Rule button can.</td><td>members + literal bindings. Bound to the page.</td></tr>
</table>
<p>Configuration differences you would see on the Options tab (field list from the p. 5 screenshot):</p>
<pre><code>Requirement 1           Requirement 2              Requirement 3
Type      Rule          Type      Widget           Type      Rule
Name      ApproveAllCF  Name      ApproveTicked    Name      AddLocation
Global    [x]           Global    [ ] (not allowed) Global    [ ]
Is Async  [ ]           Is Async  [ ]              Is Async  [ ]</code></pre>
<p>The names are sample data. Rule for requirement 1 is the Guide's own first example:</p>
<pre><code>/*ApproveConsensusForecast Action Button Rules Execution Start*/
scope: ( SCSItem.Item * SCSLocation.Location * Time.FiscalMonth *
         Version.[Version Name].[CurrentWorkingView] );
Measure.[Approved Consensus Forecast]= Measure.[Consensus Forecast];
end scope;</code></pre>
<p>Rule for requirement 2 (the Guide's parentTuple pattern, p. 63-67):</p>
<pre><code>{{#each Testtuple}}
scope:([Time].[FiscalMonth] * {{#entity Item}} * {{#entity Location}} * &amp;CWV);
Measure.[Approved Consensus Forecast] = Measure.[Consensus Forecast];
end scope;
{{/each}}</code></pre>
<p>Rule for requirement 3 (Guide p. 80-83):</p>
<pre><code>/*Started Creating Member*/
Createmember([SCSLocation].[LocationGroup] = {, "{{Group}}"},[SCSLocation].[Location] = {, "{{Location}}"});</code></pre>
<p><b>Grey zone: a button that reads the view filter.</b> A filter binding reads the filter of the view, not a pivot row, so I expect a Rule button bound to a view to work with it; the Guide does not classify it either way <em class="uv">(not in the source docs, verify)</em>.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Building a Rule button with a parentAttribute field. The Guide simply says it "won't work". Change the type to Widget and bind it to the pivot.</li>
<li>Making everything a Widget button "to be safe". You then cannot put it in the global toolbar or at page level, and you have to bind it to each pivot separately.</li>
<li>Using parentAttribute for requirement 2. Ticking Item1-Loc1 and Item2-Loc2 then updates all four combinations; the Guide says "there is no way to avoid this" with parentAttribute.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"The same approval must run from two different pivots."</b> Bind the same Widget button to both pivots. For parentAttribute, the level attributes used by the fields must be on each pivot at run time. If one pivot does not show Location, that field gets nothing from it.</p>
<p>See also: t24-07, t26-16.</p>`,
    tip: 'Lead with the one-line test (does any field read ticked pivot rows?), then the consequence most people forget: a Widget button cannot be global or bound to a page, view or workspace.'
  },

  't29-02': {
    s: 'Global means the Global box is ticked on the Options tab and the button shows in the global toolbar for every screen after a browser reload. Report, view, page and workspace are bindings made in design mode with the three-dot menu and Set Action Buttons. The level decides where the button appears, which context it can read, and which type it can be. A Widget button can only be bound to a report, because it reads the ticked rows of that one pivot. A Rule button can go anywhere. A global button needs no binding but appears everywhere, so I keep that for safe, generic actions.',
    a: `<p><b>Answer</b></p>
<table>
<tr><th>Level</th><th>How you set it</th><th>Where users see it</th><th>Which types</th></tr>
<tr><td>Global</td><td>Options tab → <b>Global</b> checkbox. No binding.</td><td>The global toolbar, after a browser reload (Guide p. 6-11).</td><td>Rule (a Widget button "can't be made global", p. 34).</td></tr>
<tr><td>Report (widget / pivot)</td><td>Design Layout mode → report's three dots → <b>Set Action Buttons</b> → + next to Action Button Bindings → pick the button → tick → Save (840 Mod 13).</td><td>"Just on top of the report" (840 Mod 13 p. 8).</td><td>Rule or Widget.</td></tr>
<tr><td>View</td><td>Designer mode → three dots next to the View name → Set Action Buttons → + → type the name → Save (Guide p. 72-74).</td><td>On that view. The exact position is not described <em class="uv">(not in the source docs, verify)</em>.</td><td>Rule only.</td></tr>
<tr><td>Page</td><td>Same menu, next to the Page name.</td><td>Every view of the page, I would expect <em class="uv">(not in the source docs, verify)</em>.</td><td>Rule only.</td></tr>
<tr><td>Workspace</td><td>Same menu, next to the Workspace name.</td><td>Throughout the workspace, I would expect <em class="uv">(not in the source docs, verify)</em>.</td><td>Rule only.</td></tr>
</table>
<p>The course says a button "can be set globally or can be confined to specific reports". The Guide adds view, page and workspace, with "same steps" for all four levels. The Options tab also has a <b>Global for ExcelAddIn</b> checkbox, which the sources do not explain.</p>
<p><b>Why the choice matters</b></p>
<ol>
<li><b>Context.</b> Parent-type bindings (parentAttribute, parentMeasure, parentTuple) need one specific pivot. That is why they are Widget-only and the Widget type is report-level only. A filter binding reads the view filter, so a Rule button at view level can use it.</li>
<li><b>Exposure.</b> A global button is in every user's toolbar. Since access can't reliably be limited by role (see below), the level is the main thing you control. A purge or a solver run does not belong in the global toolbar.</li>
<li><b>Maintenance.</b> One binding at page or workspace level replaces many report bindings. But a Widget button has to be bound to each pivot it serves.</li>
<li><b>Config refresh.</b> Wherever it is bound, a changed config only reaches users after they reload the view where the button is bound (FAQ 9).</li>
</ol>
<p><b>Example: the same Rule button at two levels</b></p>
<pre><code>Button: UpdatingUnitPrice   (Type Rule, Global unchecked)  -- 840 Mod 13
Rule:   Scope: (&amp;CWV * &amp;AllAccounts * &amp;AllProducts * &amp;PlanningQuarters);
        Measure.[Unit Price ($)] = coalesce(Measure.[Revised Unit Price], Measure.[Unit Price ($)]);
        end scope;

Bound to report "Price Revision"  -&gt; appears above that report only
Bound to the page instead         -&gt; available on the whole page (no pivot context needed)</code></pre>
<p><b>Access by role: the sources disagree.</b> The course (840 Mod 13 p. 3): "Restricting specific user/role access is also possible." The Guide (FAQ 14, p. 109): access "can't be controlled using user roles (UI or data security roles). Only IBPL select query validations can be enforced." I state both and check on the tenant.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Ticking Global on a button with parentAttribute fields. Widget buttons can't be global.</li>
<li>Binding at page level and expecting the button to know which pivot's rows were ticked.</li>
<li>Forgetting the reload: "I bound it but nobody sees it".</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"A user says the button is missing."</b> Check: is it global or bound, and at which level; did they reload the browser; is it bound in the view they are actually in; for a Widget button, is it bound to that very pivot. Then the access question above.</p>
<p>See also: t24-11, t26-01.</p>`,
    tip: 'Tie each level to a reason (context, exposure, maintenance), not just a menu path. Saying that a Widget button only binds to a report shows you know why, not just where.'
  },

  't29-03': {
    s: 'When both are configured, JavaScript always runs first, then the IBPL rules. IBPL rules change the data: scopes, createmember, procedures. JavaScript covers what moustaches cannot: loops, if-else on specific values, and validation of typed input with a custom error. So I need both when I must check or branch first and then change data, for example reject a percentage over 100 before the scope runs, or run a different rule for option 1 and option 2. The Guide states the order and the use cases, but it does not show the JavaScript itself, so I would not quote an API from memory.',
    a: `<p><b>Answer</b></p>
<p>In the RuleOptions tab there are two lists: <b>IBPLRules</b> and <b>JavascriptRules</b>, each with its own + (Guide p. 87 screenshot, with a "Refresh impacted cells" checkbox below). FAQ 3: "Javascript always runs first before IBPL rules".</p>
<table>
<tr><th></th><th>JavaScript rules</th><th>IBPL rules</th></tr>
<tr><td>Runs</td><td>First</td><td>After JavaScript</td></tr>
<tr><td>What the sources say it can do</td><td>Loops; if-else on specific values ("if {{FieldBinding}} == 1 then run IBPL1 else if ... 2 then run IBPL2"); validation such as value &lt; 100 or number of digits, throwing "a custom error message" (FAQ 12-14)</td><td>Everything that changes the model: scopes, createmember / updatemember / deletemember, CreateScenario, exec procedure. Moustaches give #filter, #each over a list, and #if for null vs not null only.</td></tr>
<tr><td>Where you see it</td><td>Not described in the sources</td><td>Live Server logs, with the comment you put in the rule</td></tr>
</table>
<p><b>When you need both</b></p>
<ol>
<li><b>Validate, then change.</b> A literal % field must be between 0 and 100. There is no config option for this; a JavaScript plugin checks it and throws an error, and only if it passes do the IBPL rules run.</li>
<li><b>Branch on a value.</b> A picklist "Mode" = Copy / Clear / Scale. {{#if Mode}} only knows empty vs not empty. Picking a different IBPL per value needs JavaScript.</li>
<li><b>Loop that is not a list of members.</b> {{#each}} loops over a selection. Anything else (for example "repeat for the next N months") is a loop, which needs JavaScript.</li>
</ol>
<p><b>Example: what IBPL alone can do</b> (Guide Moustache 6):</p>
<pre><code>scope: ( &amp;CWV * SCSItem.Item ) ;
{{#if UserEnteredValue}}
 Measure.[Forecast] = {{UserEnteredValue}} ;
 {{#else}} Measure.[Forecast] = Measure.[Forecast Default] ;
{{/if}}
end scope ;</code></pre>
<p><b>Example: what needs JavaScript</b>. The logic, as pseudo-code only, because the sources contain no JavaScript rule body or API <em class="uv">(not in the source docs, verify)</em>:</p>
<pre><code>// PSEUDO-CODE, not a real o9 API
if (UserValue &lt; 0 || UserValue &gt; 100)  -&gt; throw "Percentage must be between 0 and 100"
// otherwise do nothing: the IBPL rules run after the JavaScript
</code></pre>
<p>followed by the normal IBPL rule (Guide p. 87-90):</p>
<pre><code>scope: (SCSItem.Item{{#filter ItemList}}* SCSLocation.Location{{#filter LocationList}} *
        Time.FiscalMonth * Version.[Version Name].[CurrentWorkingView] );
Measure.[%Approved Forecast] = Measure.[Approved Consensus Forecast] * {{UserValue}};
end scope;</code></pre>
<p>A thrown error stopping the IBPL from running is the reading the FAQ implies ("throw a custom error message"); I would test it on the tenant <em class="uv">(not in the source docs, verify)</em>.</p>
<p><b>Alternatives before reaching for JavaScript</b></p>
<ul>
<li>Restrict the input instead of validating it: a localpicklist or a datasource field instead of a literal.</li>
<li>Null vs not null: {{#if}}.</li>
<li>Several members: {{#each}}.</li>
<li>A check against data: the Guide says "only IBPL select query validations can be enforced", so a data source query can limit what the user can pick.</li>
</ul>
<p><b>Common mistakes</b></p>
<ul>
<li>Expecting {{#if X}} to compare values. It only tests null.</li>
<li>Putting currentuser() or now() straight into IBPL. The Guide recommends reading them through a data source into a field (redo-log replay issue), whether or not JavaScript is involved.</li>
<li>Debugging only the IBPL. If the form fails before any query appears in the LS logs, check the JavaScript and the moustaches.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Can JavaScript change the data itself?"</b> The sources only describe it for checks, branching and loops. I treat IBPL as the only data-changing layer and keep JavaScript small, so the logs (which show IBPL) still tell the story.</p>
<p>See also: t26-18.</p>`,
    tip: 'State the order first (JavaScript, then IBPL), give the three JavaScript-only needs from the FAQ, and say plainly the docs show no JavaScript API. Interviewers trust that more than invented code.'
  },

  't29-04': {
    s: 'With Async, Submit closes the form straight away and the rules run in the background, so the grid in front of them did not change at that moment. The result comes as a popup notification when the run ends. If they looked before that, or missed the popup, or the run failed, it looks like nothing happened. I check the Live Server logs for the button\'s comment to see if it ran and when it ended. Then I make the outcome visible: a clear Submit message in the Config tab, unique comments in the rules, tell users to wait for the notification and refresh, and make it Sync if it finishes in under about 20 seconds.',
    a: `<p><b>What is happening</b></p>
<p>The Guide (p. 5) describes the two modes:</p>
<ul>
<li><b>Async</b>: "Once submitted you can immediately close the button and you will get notification when the AB execution is completed." Users "receive a popup notification when it's done."</li>
<li><b>Sync</b>: the button "keeps spinning", the popup closes only when execution completes, and "the grids automatically refresh therefore there is no popup notification".</li>
</ul>
<p>So with Async the user saw the form close and the same numbers on screen. Likely causes, in order:</p>
<ol>
<li>The run was still going (solver, big procedure) when they looked.</li>
<li>It finished, but the grid was not refreshed, so they still see the old values. The Guide only mentions grid refresh for Sync; I would not promise it for Async <em class="uv">(not in the source docs, verify)</em>.</li>
<li>It failed, and they missed or did not get the notification.</li>
<li>It ran on a different selection than they think (filter field, Auto Execute using the view filters, parentAttribute cross product).</li>
<li>Their open view had old config (FAQ 9).</li>
</ol>
<p><b>How to diagnose</b></p>
<ol>
<li>Ask for the time they clicked and which view they were in.</li>
<li>Debugging workspace → Logs view → filter → Live Server → Apply → play. Search the Message filter for the button's start comment, for example <code>/*CopyForecastAB start*/</code>.</li>
<li>Read the log entry: it shows the generated IBPL with the real values, like the Guide's <code>Query Received: {267.454}: /*Started deleting BODlane*/</code> line (p. 87). Red entries are errors.</li>
<li>No entry at all: the rules never ran. Check moustache errors (for example "Encountered an unknown tag"), JavaScript, and a stale config.</li>
<li>Entry present, no error: check the end comment, then run a select over the same scope in Execute Query to see whether the data changed.</li>
</ol>
<p><b>Fix</b> (make the outcome visible)</p>
<ul>
<li><b>Config tab</b>: set the Submit message (the course: "process messages that are displayed based on the triggers of Submit, Cancel, and Reset"), for example: "Submitted. This runs in the background; you will get a notification when it finishes. Refresh the view afterwards."</li>
<li><b>Comments</b> at the start, at logical points and at the end of the rules, so support can see how far it got:</li>
</ul>
<pre><code>/*CopyForecastAB start*/
exec procedure Copy_Forecast { "Item":[{{#csv Itemlist}}] } ;
/*CopyForecastAB end*/</code></pre>
<ul>
<li><b>Sync if it is short.</b> The Guide's guideline: under 10 to 20 seconds, Sync, so the grid refreshes when the form closes.</li>
<li><b>A last-run marker</b> the user can see: the rule's last step writes the run time into a measure shown on the view, taken from a <code>Select tostring( now() ) ;</code> data source as the Guide recommends. This is my design, not a Guide pattern <em class="uv">(not in the source docs, verify)</em>.</li>
<li>The Options tab has a <b>Notify All</b> checkbox. Its meaning is not described in the sources; test it before relying on it <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Prevent it</b></p>
<ul>
<li>Async only for long runs (solver, R plugins, huge procedures and scopes): that is the Guide's rule.</li>
<li>Write the Submit message and train users: "Async = wait for the popup".</li>
<li>Keep the comment naming consistent so the logs can be searched in seconds.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"They clicked again because nothing happened."</b> Now it ran twice. Whether that is harmless depends on the rule: see t29-05.</p>
<p>See also: t26-02.</p>`,
    tip: 'Quote what an Async user actually sees (form closes, same grid) before diagnosing. Then name the evidence source, the Live Server log searched by the rule comment.'
  },

  't29-05': {
    s: 'I design the rule so a second run changes nothing. Copying one measure into another, like approved equals consensus, is safe to repeat. Adding to a value, creating members, generating a new ID or deleting and purging are not. For those I add a guard: only write where the target is still empty, or check a status measure first. For IDs, a NextLabel data source gives a new ID every time the form opens, so a second click makes a second PO. I also keep short buttons Sync, because the form keeps spinning until it is done, which stops most accidental second clicks.',
    a: `<p><b>Answer</b></p>
<p>Two layers: make the rule <b>idempotent</b> (running it twice gives the same result as once), and reduce the chance of a second click. The Guide has no "prevent double click" option; this answer is design practice built from its patterns.</p>
<p><b>1. Classify the rule</b></p>
<table>
<tr><th>Rule shape</th><th>Second run</th><th>Example</th></tr>
<tr><td>Assign from another measure</td><td>Same result</td><td><code>Measure.[Approved Consensus Forecast]= Measure.[Consensus Forecast];</code></td></tr>
<tr><td>Assign a typed constant</td><td>Same result</td><td><code>Measure.[Approved Consensus Forecast]= {{UserEnteredValue}} ;</code></td></tr>
<tr><td>Self-referencing (incremental)</td><td>Doubles the change</td><td><code>Measure.[X] = Measure.[X] + {{UserValue}};</code> (sample)</td></tr>
<tr><td>createmember with a typed name</td><td>Fails or duplicates <em class="uv">(not in the source docs, verify)</em></td><td>Guide create-location button</td></tr>
<tr><td>createmember with NextLabel ID</td><td>A second, different member</td><td>Guide Approve PO button</td></tr>
<tr><td>deletemember + Purge members</td><td>Second purge takes the exclusive lock again</td><td>Guide delete buttons</td></tr>
</table>
<p><b>2. Guard the non-idempotent ones</b></p>
<p>Write only where the result is still empty. The approval stamp from t29-09, guarded (measure names are sample data; using a string measure in <code>IsNull</code> is my assumption <em class="uv">(not in the source docs, verify)</em>):</p>
<pre><code>/*ApproveRows start*/
{{#each Rows}}
scope: ( {{#entity Item}} * {{#entity Location}} * [Time].[FiscalMonth] * &amp;CWV );
Measure.[Approved Consensus Forecast] =
    if (IsNull(Measure.[Approved By])) then Measure.[Consensus Forecast]
    else Measure.[Approved Consensus Forecast];
end scope;
{{/each}}
/*ApproveRows end*/</code></pre>
<p>Generated for two ticked rows (Guide's sample members):</p>
<pre><code>/*ApproveRows start*/
scope: ( [SCSItem].[Item].[LPSFMSLB323670] * [SCSLocation].[Location].[TR-ANDRA PRADESH] * [Time].[FiscalMonth] * &amp;CWV );
Measure.[Approved Consensus Forecast] = if (IsNull(Measure.[Approved By])) then ... ;
end scope;
scope: ( [SCSItem].[Item].[LPSFMSLB755976] * [SCSLocation].[Location].[TR-PUNJAB] * [Time].[FiscalMonth] * &amp;CWV );
...
/*ApproveRows end*/</code></pre>
<p>The guard uses only <code>if / then / else</code> and <code>IsNull</code>, both in the Quick Ref.</p>
<p><b>3. Specific traps</b></p>
<ul>
<li><b>NextLabel.</b> The Approve PO button reads <code>select NextLabel([SystemRequestID]);</code> through a data source. Each run of that select returns the next value (Guide p. 91-100). Two clicks, two PO IDs, and Approved PO set twice. Guard: check there is no PO yet for that Item × Location × Month before creating one, or show users the ID in the form so a second click is obvious. When exactly the data source runs (form open vs submit) is not stated; I expect form open <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Self-referencing formulas.</b> Rewrite as "target = base × factor" from a measure that the button does not change, so re-running gives the same value.</li>
<li><b>Purge.</b> Purge members "acquires exclusive lock". Never let a planner trigger it twice in business hours; keep purge out of planner buttons.</li>
</ul>
<p><b>4. Reduce second clicks</b></p>
<ul>
<li><b>Sync</b> for short runs: "the popup closes only when button execution is completed", so the user is not left with an idle screen. That this prevents a second Submit from the same form is my reading <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Async</b> for long runs, with a clear Submit message (Config tab) so nobody clicks again "because nothing happened" (t29-04).</li>
<li>Two planners at once: the guard above also protects against that.</li>
</ul>
<p><b>Common mistakes</b></p>
<ul>
<li>Testing a button once and calling it done. Always test the second click.</li>
<li>Putting the guard in JavaScript only. A guard in the IBPL also protects replays and parallel users.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"And if the planner really wants to re-approve after a change?"</b> Give a separate "reset approval" button that nulls the stamp for the selected rows, so re-approval is a deliberate act.</p>
<p>See also: t26-13.</p>`,
    tip: 'Classify rules into repeat-safe and repeat-unsafe before naming guards. Mentioning that NextLabel hands out a new ID on every run shows you have actually supported a PO button.'
  },

  't29-06': {
    s: 'The two sources disagree. The platform course says you can restrict a button to specific users or roles. The Action Button Guide FAQ says you cannot control access with UI or data security roles, only with IBPL select query validations. So I don\'t promise role-based access. What I control for sure is placement: don\'t make it global, bind it in a workspace whose UI role only the right people have. Then I protect the data: data security write grants decide who may write those measures or members, and a data source validation can stop the form from offering anything to the wrong user. And I test with a non-privileged user.',
    a: `<p><b>Answer</b></p>
<p><b>What the docs say</b></p>
<ul>
<li>Platform course, Creating Action Buttons (840 Mod 13, p. 3): "An Action Button can be set globally or can be confined to specific reports. Restricting specific user/role access is also possible for the Action Buttons."</li>
<li>Action Button Guide, FAQ 14 (p. 109): "Action button access can't be controlled using user roles (UI or data security roles). Only IBPL select query validations can be enforced."</li>
</ul>
<p>Neither shows a screen or field for a per-button role. I treat it as "not available unless proven on this tenant".</p>
<p><b>Workaround, in layers</b></p>
<ol>
<li><b>Placement.</b> Leave <b>Global</b> unticked and bind the button only inside a workspace the right group can open. UI access is given per workspace: User Management → Authorization Groups → UI tab → role; then Layout → workspace → three dots → Edit → Roles (Quick Ref p. 88-89). Anyone without the role never sees the workspace, so never sees the button. Note: someone who has the workspace sees every button bound in it.</li>
<li><b>Data security.</b> Defaults: dimension and attribute read only, write denied; plan, measure and model no access (Quick Ref p. 92). The Quick Ref's own grant-write example is for users who add members "through action button which exists on the user workspace" (p. 99-100):
<pre><code>grant write access write_dimension_access to roles [Role2] for dimension CNID;
grant write access measure_write to roles [Role2] for measure [NewPrice];
resetaccesscontrol;</code></pre>
That a button's IBPL is then blocked for a user without the grant is how I read that example; test it with a user without the role <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>IBPL select validation</b> (the Guide's own answer). Make the inputs come from a data source query that only returns rows for allowed users. A sample design: a measure "Approver Flag" by approver and Location, and a data source that lists only the locations where the current user is an approver. The current user comes from <code>select currentuser();</code> in a separate data source, read into a field and passed with cascadeFrom. Model and names are sample data, and whether this is what the Guide means by "IBPL select query validations" is my interpretation <em class="uv">(not in the source docs, verify)</em>:
<pre><code>Data source DSUser:   select currentuser();
Field User:           datasource, key DSUser, valueField / textField = the returned column
Data source DSLoc:    select ([Location].[Location] * &amp;CWV * {Measure.[Approver Flag]})
                      where {[Approver].[Approver].[{{User}}], Measure.[Approver Flag] == 1};
Field LocationList:   datasource, key DSLoc, cascadeFrom User</code></pre>
A user who is not an approver gets an empty list, so the scope has nothing to run on.</li>
<li><b>JavaScript validation.</b> FAQ 13: a JavaScript plugin can check inputs and throw a custom error. A user check there is possible in principle, but the sources show no such code <em class="uv">(not in the source docs, verify)</em>.</li>
</ol>
<p><b>Common mistakes</b></p>
<ul>
<li>Saying "we restricted it by role" in a design review based only on the course sentence.</li>
<li>Making a destructive button global "for convenience".</li>
<li>Testing only as an admin. Always test with a planner-level user.</li>
<li>Forgetting <code>resetaccesscontrol;</code> after changing security rules.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Which layer would an auditor accept?"</b> Data security, because it protects the data whatever path the user takes (grid edit, button, upload). Workspace roles hide the button; they don't protect the data.</p>
<p>See also: t24-06, t26-18, and the "Where the docs disagree" note on action button access by role.</p>`,
    tip: 'Quote both sources in one breath, then move to what you can guarantee: placement, data security write grants and a data-driven form. Admitting the conflict and testing as a normal user is the senior answer.'
  },

  't29-07': {
    s: 'Widget button on the planning pivot. Itemlist is a parentAttribute field on Item, multiple. FromVersion and ToVersion are single-select version fields. The rule is one line: exec procedure Copy_Forecast with the items as an array built with the csv moustache in square brackets, and the two versions passed the same way. The log then shows the real call, for example Item ABC and XYZ. I make it Async if the procedure is big, put start and end comments around it, and check two things first: the target version is not the source, and the target rows exist, because a regular scope does not create intersections.',
    a: `<p><b>Requirement</b></p>
<p>Planners tick items in a pivot, pick a source version and a target version, and the forecast of those items is copied from source to target. The copy logic sits in a parameterized procedure, so it can also be called from a batch.</p>
<p><b>The configuration</b></p>
<pre><code>Options:  Type Widget | Name CopyForecastAB | Tooltip Copy forecast between versions
          Global unticked (Widget buttons can't be global) | Is Async: tick if the procedure is long

FieldBindings
1. Itemlist     source parentAttribute | DimensionName SCSItem | LevelAttributeName Item
                Property Name | type picklistDropdown | selectionType multiple
2. FromVersion  source members | DimensionName Version | LevelAttributeName Version Name
                type picklistDropdown | selectionType single
3. ToVersion    source datasource | key DSTarget | valueField Name | textField DisplayName
                type picklistDropdown | selectionType single

DataSources
DSTarget:  Select [Version].[Version Name].filter(#.Key!=0);</code></pre>
<p>Bindings and the data source are the Guide's own building blocks (parentAttribute p. 33-37; members on Version Name p. 56-62; <code>filter(#.Key!=0)</code> p. 46-50). Here DSTarget lists every version except CurrentWorkingView (key 0), so the button only ever writes into scenarios. Flip it if your process copies into the current working view. Item must be on the pivot at run time.</p>
<p><b>The rule (IBPL template)</b></p>
<pre><code>/*CopyForecastAB start*/
exec procedure Copy_Forecast { "Item":[{{#csv Itemlist}}], "FromVersion":[{{#csv FromVersion}}], "ToVersion":[{{#csv ToVersion}}] } ;
/*CopyForecastAB end*/</code></pre>
<ul>
<li><code>{{#csv X}}</code> gives the quoted values comma-separated, without brackets, so I type the square brackets (Guide p. 77).</li>
<li>The versions also go through #csv into one-element arrays. The sources only show array parameters, so I stay with that form. The call with three keys is my extension of the Guide's one-key example <em class="uv">(not in the source docs, verify)</em>.</li>
<li>Not <code>{{FromVersion}}</code> without quotes: it would place a bare name into the JSON.</li>
</ul>
<p><b>What gets generated</b> (ABC, XYZ ticked; Test12 to Target11, sample selection):</p>
<pre><code>/*CopyForecastAB start*/
exec procedure Copy_Forecast { "Item":["ABC" , "XYZ" ], "FromVersion":["Test12" ], "ToVersion":["Target11" ] } ;
/*CopyForecastAB end*/</code></pre>
<p>The exact spacing around the quotes follows the Guide's example; it does not matter to the parser.</p>
<p><b>The procedure</b> (kept in Designer → Rule tab → Procedures, 840 Mod 11 p. 3). How a procedure declares and reads its parameters is in no source. The logic it must perform is this scope, shown with the parameters written in by hand, as pseudo-code <em class="uv">(not in the source docs, verify)</em>:</p>
<pre><code>-- logic inside Copy_Forecast, with Item = ABC, XYZ, FromVersion = Test12, ToVersion = Target11
scope: ( SCSItem.Item.filter(#.Name in {"ABC", "XYZ"}) * SCSLocation.Location *
         Time.FiscalMonth * Version.[Version Name].[Target11] );
Measure.[Consensus Forecast] = Measure.[Consensus Forecast]@(Version.[Version Name].[Test12]);
end scope;</code></pre>
<p>The <code>@</code> operator reads a measure at another member (Quick Ref p. 54 shows it with Time); using it across versions is my assumption <em class="uv">(not in the source docs, verify)</em>. Test it in Execute Query on one item first.</p>
<p><b>Without a procedure</b> (same result, simpler to support for a one-off button):</p>
<pre><code>scope: ( [SCSItem].[Item]{{#filter Itemlist}} * SCSLocation.Location * Time.FiscalMonth *
         Version.[Version Name]{{#filter ToVersion}} );
Measure.[Consensus Forecast] = Measure.[Consensus Forecast]@(Version.[Version Name].[{{FromVersion}}]);
end scope;</code></pre>
<p><b>Edge cases</b></p>
<ul>
<li><b>Target rows missing.</b> "Regular scope statement doesn't create intersections except when using coalesce" (Quick Ref p. 6). If the target version has no rows for those items, nothing is written. Use <code>coalesce(...)</code> on the right-hand side, or create them first with an evaluatemember scope.</li>
<li><b>Null in the source</b> overwrites the target with null. If that is not wanted, guard with <code>if (~IsNull(...))</code>.</li>
<li><b>Same version picked twice.</b> Harmless but useless; a JavaScript check can block it (FAQ 13).</li>
<li><b>Whole version instead of ticked items.</b> Use CreateScenario from a version instead (t26-14).</li>
<li><b>Many items.</b> A long array in one call is fine; that is what #csv is for. Make the button Async if the procedure runs long (Guide p. 5).</li>
<li><b>Cross product.</b> parentAttribute on Item only: each ticked item gets all locations. Add a Location field only if the planner means specific Item × Location rows, and then use parentTuple.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"How do you prove what was passed?"</b> Debugging → Logs → Live Server, search for <code>CopyForecastAB start</code>. The entry shows the call with the real item and version names. Then select the measure for one item in both versions and compare.</p>
<p>See also: t26-09, t28-11.</p>`,
    tip: 'Say why #csv needs your own square brackets, and raise the "regular scope does not create intersections" edge case yourself. That is the bug every first version of this button hits.'
  },

  't29-08': {
    s: 'Widget button bound to the pivot. Itemlist and Locationlist are parentAttribute fields, so the ticked rows fill them. UserValue is a literal of type number, single select. In the scope I use the filter moustache for the two lists, because it adds the whole filter clause, and the plain moustache for the number, because it only drops the value in. The generated IBPL shows the item and location filters plus, say, times 0.5. I guard an empty number with an if moustache, and I warn that two items and two locations run all four combinations, so for exact rows I switch to parentTuple.',
    a: `<p><b>Requirement</b></p>
<p>The planner ticks Item × Location rows in an approval pivot, types a factor (for example 0.5 for 50 %), and Approved Consensus Forecast becomes that share of Consensus Forecast for the ticked rows.</p>
<p><b>The configuration</b></p>
<pre><code>Options:  Type Widget | Name ApproveShareAB | Is Async unticked (short scope)

FieldBindings
1. Itemlist      source parentAttribute | DimensionName SCSItem | LevelAttributeName Item
                 Property Name | type picklistDropdown | selectionType multiple
2. Locationlist  source parentAttribute | DimensionName SCSLocation | LevelAttributeName Location
                 Property Name | type picklistDropdown | selectionType multiple
3. UserValue     source literal | type number (decimal) | selectionType single
                 title Share to approve | displayFormat / editFormat: percentage or decimal</code></pre>
<p>parentAttribute config from the Guide (p. 33-37); the literal with displayFormat and editFormat for number types (p. 43-45). Item and Location must be on the pivot at run time.</p>
<p><b>The rule (IBPL template)</b></p>
<pre><code>/*ApproveShareAB start*/
scope: ( [SCSItem].[Item]{{#filter Itemlist}} * [SCSLocation].[Location]{{#filter Locationlist}} *
         [Time].[FiscalMonth] * [Version].[Version Name].[CurrentWorkingView] );
{{#if UserValue}}
Measure.[Approved Consensus Forecast] = Measure.[Consensus Forecast] * {{UserValue}};
{{#else}}
Measure.[Approved Consensus Forecast] = Measure.[Consensus Forecast];
{{/if}}
end scope;
/*ApproveShareAB end*/</code></pre>
<ul>
<li><code>{{#filter X}}</code> for member lists: it appends <code>.filter(#.Name in {...})</code>, including the dot. Do not type <code>[Item].{{#filter ...}}</code> (double dot, Guide p. 68-71).</li>
<li><code>{{UserValue}}</code> for the number: plain replacement, single select only (Moustache 2).</li>
<li><code>{{#if}}</code>: if the planner leaves the number empty, the full forecast is approved instead of generating <code>* ;</code>, which is a syntax error. Whether "full approval" is the right default is a business decision; the other choice is to leave the measure untouched.</li>
</ul>
<p><b>What gets generated</b> (two rows ticked, 0.5 typed; members from the Guide's logs):</p>
<pre><code>/*ApproveShareAB start*/
scope: ( [SCSItem].[Item].filter(#.Name in {"LPSFMSLB165323" , "LPSFMSLB189790" }) *
         [SCSLocation].[Location].filter(#.Name in {"TR-TAMIL NADU" , "TR-KARNATAKA" }) *
         [Time].[FiscalMonth] * [Version].[Version Name].[CurrentWorkingView] );
Measure.[Approved Consensus Forecast] = Measure.[Consensus Forecast] * 0.5;
end scope;
/*ApproveShareAB end*/</code></pre>
<p>The Guide's own parentAttribute log prints the members in square brackets, <code>Filter(#.Name in {[LPSFMSLB165323],[LPSFMSLB189790]})</code>, and its Moustache 1 page prints quoted names; with a single member, logs show <code>.Filter( #.Name == "x")</code>. Expect any of these forms in the log; all are valid.</p>
<p><b>Edge cases</b></p>
<ul>
<li><b>Cross product.</b> The planner ticked LPSFMSLB165323 / TR-TAMIL NADU and LPSFMSLB189790 / TR-KARNATAKA. The scope above updates all four combinations. The Guide: "there is no way to avoid this" with parentAttribute. For exact rows use parentTuple:
<pre><code>{{#each Rows}}
scope: ( {{#entity Item}} * {{#entity Location}} * [Time].[FiscalMonth] * &amp;CWV );
Measure.[Approved Consensus Forecast] = Measure.[Consensus Forecast] * {{UserValue}};
end scope;
{{/each}}</code></pre>
Whether a top-level field such as <code>{{UserValue}}</code> resolves inside <code>{{#each}}</code> is not shown in the sources (inside the loop, <code>{{this}}</code> and <code>{{#entity}}</code> refer to the current row). Test it before shipping <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Range check</b> (0 to 1, or under 100 %): no config option; a JavaScript plugin (FAQ 13).</li>
<li><b>Month on rows.</b> If FiscalMonth is a row attribute and the planner means specific months, add a third parentAttribute field on Time / FiscalMonth (as in the Guide's Approve PO button), and it then joins the cross product too.</li>
<li><b>Literal stays single.</b> selectionType does not apply to a literal; the moustache gets one value.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Could the factor come from the grid instead of the form?"</b> Yes: a parentMeasure field reads a measure value from the ticked rows. It must be part of the grid (it may be hidden in the layout), and it is queried at the grid's attributes, so hiding one of its grains changes the value (FAQ 15).</p>
<p>See also: t26-12, t26-16.</p>`,
    tip: 'Explain the two moustaches in one sentence each (#filter for lists, plain for the number), then volunteer the cross-product trap and the parentTuple fix before the interviewer asks.'
  },

  't29-09': {
    s: 'Widget button with a parentTuple field so I approve exactly the ticked rows. Two data sources: select currentuser for the user and select tostring of now for the time, each read into a field. The Guide recommends that over calling them inside the rule, because rules with currentuser or now cause trouble when replayed from the redo logs. The rule loops over the rows and sets Approved equal to Consensus, plus two stamp measures, Approved By and Approved At. I note that now is in GMT and that the time is when the data source ran, and I guard so a second click does not overwrite the first stamp.',
    a: `<p><b>Requirement</b></p>
<p>Planner ticks Item × Location rows, clicks Approve. For those rows: Approved Consensus Forecast = Consensus Forecast, and the row records who approved it and when.</p>
<p><b>The configuration</b></p>
<pre><code>Options:  Type Widget | Name ApproveWithStamp | Is Async unticked

FieldBindings
1. Rows         source parentTuple | type picklistDropdown | select ALL
                TuplesList:  Key Item     DimensionName SCSItem      AttributeName Item
                                          textField Name  tuplesource LevelAttribute
                             Key Location DimensionName SCSLocation  AttributeName Location
                                          textField Name  tuplesource LevelAttribute
2. User         source datasource | key DSCurrentUser | selectionType single
3. CurrentTime  source datasource | key DSTime        | selectionType single
   (User and CurrentTime: make them non-editable, untick isEditable, so the planner can't change them)

DataSources
DSCurrentUser:  select currentuser();
DSTime:         Select tostring( now() ) ;</code></pre>
<p>parentTuple from the Guide (p. 63-67); the two data sources from its Approve PO example (p. 91-100): currentuser() "returns the email ID of the user who is executing the button"; now() "returns the current time in GMT"; tostring is optional. Find the column name for valueField and textField with Execute Query → Execute DataSource (FAQ 7).</p>
<p>Stamp measures: <b>Approved By</b> (text) and <b>Approved At</b> (text, since tostring returns a string), at Item × Location × FiscalMonth × Version, in the same measure group as the forecast. These measures are sample model, not from the Guide.</p>
<p><b>The rule (IBPL template)</b></p>
<pre><code>/*ApproveWithStamp start*/
{{#each Rows}}
scope: ( {{#entity Item}} * {{#entity Location}} * [Time].[FiscalMonth] * &amp;CWV );
Measure.[Approved Consensus Forecast] = Measure.[Consensus Forecast];
Measure.[Approved By] = if (~IsNull(Measure.[Consensus Forecast])) then "{{User}}";
Measure.[Approved At] = if (~IsNull(Measure.[Consensus Forecast])) then "{{CurrentTime}}";
end scope;
{{/each}}
/*ApproveWithStamp end*/</code></pre>
<p>Two points are mine, not shown in the Guide: assigning a quoted string to a text measure in a scope, and reading top-level fields <code>{{User}}</code> / <code>{{CurrentTime}}</code> inside <code>{{#each}}</code> <em class="uv">(not in the source docs, verify)</em>. The <code>if ... then</code> without else follows the Guide's evaluatemember example. It stamps only months that have a forecast, so empty months get no stamp.</p>
<p><b>What gets generated</b> (two rows ticked; members from the Guide's tuple log; user and time are sample data):</p>
<pre><code>/*ApproveWithStamp start*/
scope: ( [SCSItem].[Item].[LPSFMSLB323670] * [SCSLocation].[Location].[TR-ANDRA PRADESH] * [Time].[FiscalMonth] * &amp;CWV );
Measure.[Approved Consensus Forecast] = Measure.[Consensus Forecast];
Measure.[Approved By] = if (~IsNull(Measure.[Consensus Forecast])) then "planner1@example.com";
Measure.[Approved At] = if (~IsNull(Measure.[Consensus Forecast])) then "2026-03-02T09:15:00";
end scope;
scope: ( [SCSItem].[Item].[LPSFMSLB755976] * [SCSLocation].[Location].[TR-PUNJAB] * [Time].[FiscalMonth] * &amp;CWV );
...
end scope;
/*ApproveWithStamp end*/</code></pre>
<p><b>Fallback that is fully in the Guide.</b> If text measures or outer fields inside the loop don't work on your tenant, use the Approve PO pattern: create a member for the approval (a NextLabel ID), store user and time as member properties with UPDATEMEMBER, and link the rows with an evaluatemember scope:</p>
<pre><code>createmember(POID.[POID]={,"{{UniqueID}}"} );
UPDATEMEMBER([POID].[POID]={,"{{UniqueID}}"}, [POID].[PO Created By]={"{{User}}",});
UPDATEMEMBER([POID].[POID]={,"{{UniqueID}}"}, [POID].[PO Creation Time]={"{{CurrentTime}}",});</code></pre>
<p>For properties the value goes in the first position of <code>{ , }</code> (Quick Ref p. 16).</p>
<p><b>Edge cases</b></p>
<ul>
<li><b>Redo logs.</b> Never write <code>currentuser()</code> or <code>now()</code> directly in the rule; the Guide warns about replay from redo logs. The field carries a fixed value, so a replay writes the same stamp.</li>
<li><b>GMT.</b> now() is GMT. Say so in the column header, or users in other time zones will report "wrong" times.</li>
<li><b>Which moment.</b> The time is when the data source ran, which I expect is when the form opened, not when Submit was clicked <em class="uv">(not in the source docs, verify)</em>. A form left open for an hour stamps the earlier time.</li>
<li><b>Second click.</b> It overwrites the stamp with the second user and time. To keep the first approval, guard with <code>if (IsNull(Measure.[Approved By]))</code> (t29-05).</li>
<li><b>Exact rows.</b> parentTuple avoids the cross product of parentAttribute.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"How do you show the audit trail?"</b> Put Approved By and Approved At as columns in the approval pivot next to the approved quantity. For a full history (every approval, not just the last), the PO-style member per approval keeps each record.</p>
<p>See also: t26-13.</p>`,
    tip: 'Quote the Guide\'s reason for the data source route (redo log replay) and add GMT and form-open timing yourself. Those details sound like real support experience.'
  },

  't29-10': {
    s: 'Three fields in a chain. Region is a members field. Country is a datasource field whose query takes the selected regions and returns their related countries, with cascadeFrom set to Region. Location is another datasource field whose query takes the selected countries and returns their related locations, with cascadeFrom set to Country. Each field cascades from exactly one field, which is all the Guide allows. If cascadeFrom is missing the form fails with an Error Code 500 before it opens. The rule only needs the Location filter.',
    a: `<p><b>Requirement</b></p>
<p>In the form, the planner picks Region, then sees only that region's countries, then only those countries' locations. The rule runs for the chosen locations.</p>
<p>Sample model: a Location dimension with level attributes Region → Country → Location. The pattern is from the course's Bill Payable button (840 Mod 13 p. 19-23: Year → Quarter, Category → Product) and the Guide's cascade example (p. 56-62).</p>
<p><b>The configuration</b></p>
<pre><code>FieldBindings
1. RegionList    source members | DimensionName Location | LevelAttributeName Region
                 type picklistDropdown | selectionType multiple | select NONE
2. CountryList   source datasource | key CountryDS | valueField Name | textField DisplayName
                 cascadeFrom RegionList | type picklistDropdown | selectionType multiple | select NONE
3. LocationList  source datasource | key LocationDS | valueField Name | textField DisplayName
                 cascadeFrom CountryList | type picklistDropdown | selectionType multiple | select NONE

DataSources (Name must equal the key)
CountryDS:   select [Location].[Region]{{#filter RegionList}}.relatedmembers([Country]);
LocationDS:  select [Location].[Country]{{#filter CountryList}}.relatedmembers([Location]);</code></pre>
<p>The data source shape copies the course: <code>select [Product].[Product Category]{{#filter CategoryList}}.relatedmembers([Product Name]);</code>. valueField Name / textField DisplayName copies its QName and ProductName fields.</p>
<p><b>The rule (IBPL template)</b></p>
<pre><code>/*RegionCascadeAB start*/
scope: ( &amp;CWV * [Location].[Location]{{#filter LocationList}} * [Item].[Item] * [Time].[FiscalMonth] );
Measure.[Approved Consensus Forecast] = Measure.[Consensus Forecast];
end scope;
/*RegionCascadeAB end*/</code></pre>
<p>Only LocationList is needed: the chain already limits it to the chosen regions and countries. (Measure and the Item / Time names are sample model.)</p>
<p><b>What gets generated</b> (sample selection: Region EMEA → Countries DE, FR → Locations DE01, FR02)</p>
<pre><code>-- when RegionList changes, CountryDS runs:
select [Location].[Region].filter(#.Name in {"EMEA" }).relatedmembers([Country]);
-- when CountryList changes, LocationDS runs:
select [Location].[Country].filter(#.Name in {"DE" , "FR" }).relatedmembers([Location]);
-- on Submit:
scope: ( &amp;CWV * [Location].[Location].filter(#.Name in {"DE01" , "FR02" }) * [Item].[Item] * [Time].[FiscalMonth] );
...</code></pre>
<p>The data source queries "run on live server", so they also appear in the LS logs (Guide p. 60).</p>
<p><b>Edge cases</b></p>
<ul>
<li><b>One parent per field.</b> "Cascading in data source is supported from one field binding only" (FAQ 5). A plain chain like this is fine. If Location had to react to Region and Country independently, you would use the Guide's virtual chain F1 &gt; F2 &gt; F3 &gt; F4.</li>
<li><b>Missing cascadeFrom.</b> The form does not open: "Error Code: 500 CountryDS" style, where the name is the data source, not the field (FAQ 10).</li>
<li><b>Field types.</b> cascadeFrom works only for picklist, picklist dropdown and combobox, and a data source can't cascade from a literal (FAQ 6, 14).</li>
<li><b>Changing Region.</b> The user has to reselect Country and Location: this is exactly the behaviour FAQ 5 relies on.</li>
<li><b>Single vs multiple.</b> With #filter both work. If you write <code>[{{RegionList}}]</code> in a data source (as the Guide's single-select cascade does), the field must be single, or you get System.Object[] (FAQ 11).</li>
<li><b>Nothing picked at the end.</b> What #filter generates for an empty field is not described; guard the rule with <code>{{#if LocationList}} ... {{/if}}</code> <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Big lists.</b> If Location has 10k+ members, the last level is better as membersearch (min 3 characters); a membersearch cannot cascade, so the region filter would move into its query <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Using the view filter.</b> If Region is already in the view filter, a filter binding for RegionList opens with the user's current choice; that it can drive a cascade like members does is my expectation <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"How do you test the data sources before wiring the form?"</b> Paste each query into Execute Query with a hand-filled filter, for example <code>select [Location].[Region].filter(#.Name in {"EMEA"}).relatedmembers([Country]);</code>, and click Execute DataSource. The headers tell you what to put in valueField and textField (FAQ 7).</p>
<p>See also: t26-07, t26-18.</p>`,
    tip: 'Say "each level cascades from exactly one field" and name the 500 error for a missing cascadeFrom. Then show you test each data source in Execute Query before building the form.'
  },
});
