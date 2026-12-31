window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* ================= t26: Action Buttons Deep Dive (source: Action Button Guide) ================= */
  't26-01': {
    s: 'Designer → Edit Reports → Action Buttons → + next to the search box. Pick Rule type, give a name without spaces, a tooltip and an icon. Add the IBPL in RuleOptions → IBPLRules, with a comment at the start, and save. Reload the browser, run it, then compare the measures and find the comment in the Live Server logs.',
    a: `<p><b>Steps (Action Button Guide):</b></p>
<ol>
<li><b>Designer → Edit Reports → Action buttons.</b> It lists all buttons in the tenant. Click <b>+</b> next to the Action Button search box.</li>
<li><b>Options tab:</b> Type <b>Rule</b>, a Name, a Tooltip and an icon. Save. Name validation warns if there are spaces or special characters.</li>
<li><b>RuleOptions tab → + next to IBPLRules.</b> Type the rule into the template box and save. A success message appears next to the button name.</li>
<li>Go back to the UI and <b>reload the browser</b>. A global button now shows in the global toolbar. Otherwise, bind it to a workspace, page, view or widget.</li>
<li>Click it. The form is blank, with only Submit and Close, because there are no field bindings. Submit runs the rule.</li>
</ol>
<p><b>Example rule:</b></p>
<pre><code>/*ApproveConsensusForecast Action Button Rules Execution Start*/
scope: ( SCSItem.Item * SCSLocation.Location * Time.FiscalMonth * Version.[Version Name].[CurrentWorkingView] );
Measure.[Approved Consensus Forecast]= Measure.[Consensus Forecast];
end scope;</code></pre>
<p>It copies Consensus Forecast into Approved Consensus Forecast for the whole current working view.</p>
<p><b>How to check it ran:</b></p>
<ul>
<li>Compare the two measures in a pivot. Before, they differ. After, they are equal.</li>
<li>Check the Live Server logs: <b>Debugging workspace → Logs view → filter window → select Live Server → Apply → play</b>. If there are many logs, search the <b>Message</b> filter for the comment text.</li>
</ul>
<p>That is why the Guide recommends unique comments at the start, the end and logical points of every button: others can follow the logic, and you can find the rules in the logs.</p>`,
    tip: 'Mention the comment trick. It shows you know how to support a button in production, not only build it.'
  },
  't26-02': {
    s: 'Sync keeps the form spinning until the rules finish, then closes it and refreshes the grids: for short buttons, typically under 10 to 20 seconds. Async lets the user close the form and keep working, with a notification at the end: for solvers, R plugins or huge procedures. Auto Execute skips the form and runs straight away on the view\'s current filters.',
    a: `<table>
<tr><th>Option</th><th>What happens</th><th>Use it for</th></tr>
<tr><td><b>Sync</b></td><td>After Submit the button keeps spinning. The form closes only when execution completes, and the grids refresh automatically. There is no completion notification.</td><td>Quick buttons, typically under 10 to 20 seconds.</td></tr>
<tr><td><b>Async</b> (Is Async)</td><td>Once submitted, the user can close the form and keep working. A popup notification arrives when the button is done.</td><td>Long runs: solver, R plugins, huge procedures and scope statements.</td></tr>
<tr><td><b>Auto Execute</b></td><td>No form appears. The system takes the filters applied on the view and runs the button directly, with no chance to change the selection and no Submit.</td><td>When the view filters already say exactly what to run for.</td></tr>
</table>
<p><b>Auto Execute</b> and <b>Is Async</b> are checkboxes on the <b>Options</b> tab (the Guide's screenshot shows them next to Global, Icon, Notify All and others). The Guide doesn't show a separate Sync checkbox; that Sync is simply Is Async left unticked is my reading. <em class="uv">(not in the source docs, verify)</em></p>
<p><b>Example:</b> the Guide's "copy Consensus Forecast to Approved Consensus Forecast" rule is a short scope statement, so Sync fits: the user sees the grid update when the form closes. A button that runs a solver should be Async.</p>`,
    tip: 'Link it to user experience: Sync means the user waits and sees the result; Async means they can work on and get told when it is done.'
  },
  't26-03': {
    s: 'First ask: can users type anything? Then Literal. If not, can the allowed values be read from the tenant? If not, a Local Picklist. If yes: member data gives Members, member search, Filter, Data source or parentAttribute; fact data gives Data source, ParentMeasure or parentEdgeProperty; a tenant picklist gives Picklist.',
    a: `<p>The Action Button Guide has a flow chart, "How to pick correct field binding?". It says it is not exhaustive, only a general guideline.</p>
<ol>
<li><b>Can users enter any free text</b> (string, number, date time)? Yes → <b>Literal</b>.</li>
<li>No, the values must be restricted. <b>Can they be extracted from the tenant itself?</b>
<ul>
<li>No, I want to define custom values in this button → <b>Local Picklist</b>.</li>
<li>Yes, and the source data is stored as <b>member data</b> → Members, member search, Filter, Data source, parentAttribute, parentAttributeProperty.</li>
<li>Yes, stored as <b>fact data</b> → Data source, ParentMeasure, parentEdgeProperty.</li>
<li>Yes, stored as a <b>picklist</b> in the tenant → Picklist.</li>
</ul></li>
</ol>
<p>Within one box you still choose by use case. For member data:</p>
<ul>
<li>The user already filtered the view → <b>Filter</b> (keeps their selection).</li>
<li>The user ticks rows in a pivot → <b>parentAttribute</b> (Widget button).</li>
<li>Any members of an attribute → <b>Members</b>. Too many members (10k+) → <b>membersearch</b>.</li>
<li>A list that needs logic, such as only current and future months → <b>Data source</b>.</li>
</ul>
<p><b>Example:</b> the Guide's create-scenario button has two fields. The source version must exist in the tenant, so it is a data source over <code>Version.[Version Name]</code>. The new scenario name is free text, so it is a literal.</p>`,
    tip: 'Say the first two questions out loud (free text? from the tenant?). It shows a method, not a memorised list.'
  },
  't26-04': {
    s: 'Every binding has fieldName, title, Description, type, fieldgroup and selectionType. fieldName is the internal name the rules use, so it must be unique and have no spaces. selectionType decides the moustache: blank means multiple, and {{X}} only works with single, while {{#filter X}} works with both.',
    a: `<table>
<tr><th>Option</th><th>Meaning (Action Button Guide)</th></tr>
<tr><td><b>fieldName</b></td><td>Internal name, not shown to users. Unique per button, no spaces. The rules refer to the field by this name.</td></tr>
<tr><td><b>title</b></td><td>The label shown in the form, like a display name.</td></tr>
<tr><td><b>Description</b></td><td>Tooltip shown when the user hovers over the field.</td></tr>
<tr><td><b>type</b></td><td>How the choice is offered, for example dropdown, picklistdropdown, string, datetime. Not every type fits every binding (a picklist dropdown makes no sense for a literal).</td></tr>
<tr><td><b>fieldgroup</b></td><td>Optional. Groups fields into a titled box, for example "Organization" for Sub Entity, Parent Branch and Area.</td></tr>
<tr><td><b>selectionType</b></td><td>single or Multiple (not for literal). <b>Blank = multiple.</b></td></tr>
</table>
<p><b>Why fieldName matters:</b> the moustache reads the fieldName, never the title. The Guide's error example: the field is <code>Itemlist</code> but the rule says <code>{{#filter Item list}}</code>. The button fails with <code>Encountered an unknown tag: {{#filter Item list}}</code>, and no IBPL is generated at all.</p>
<p><b>Why selectionType matters:</b> <code>{{ItemList}}</code> only works with single select. <code>{{#filter ItemList}}</code> works with single and multiple. A blank selectionType is multiple, so a field left blank and used as <code>{{X}}</code> puts <code>System.Object[]</code> into the IBPL.</p>
<p><b>Example (Members binding in the Guide):</b> fieldName <code>Itemlist</code>, title <code>Items Selected</code>, Description "Action Button Rule will be run for the selected SKUs only", type <code>picklistDropdown</code>, selectionType <code>multiple</code>.</p>`,
    tip: 'The fieldName-vs-title mistake and the blank-means-multiple default are the two classic bugs. Naming them shows hands-on experience.'
  },
  't26-05': {
    s: 'Filter when the view already has that filter: the form opens with the user\'s current selection, which is the best experience. Members when users must pick any members of an attribute, optionally narrowed by a filter expression or named set. DataSource when the list needs a query, such as current and future months only, fact conditions or a cascade.',
    a: `<table>
<tr><th>Binding</th><th>Where the list comes from</th><th>Best when</th></tr>
<tr><td><b>Members</b></td><td>All members of a level attribute from the live server (like <code>Select Dimension.[Level Attribute]</code>), optionally narrowed with a <b>FilterExpression</b> such as <code>&amp;FG</code> or <code>SCSItem.Item.filter(#.Name in {[3500] })</code></td><td>The user must choose freely, for example Item and Location.</td></tr>
<tr><td><b>Filter</b></td><td>The filter of the view the button is bound to</td><td>The view already has Item and Location filters. The form opens with the same selection, so users don't redo it.</td></tr>
<tr><td><b>DataSource</b></td><td>Any IBPL select query defined in the button</td><td>The list needs logic: current and future months, items with forecast, or a list that depends on another field.</td></tr>
</table>
<p><b>Members settings:</b> Select (Blank = first member selected, All = all, None = none), DimensionName, then LevelAttributeName (it cascades from the dimension), FilterExpression (optional).</p>
<p><b>The Guide's comparison:</b> Filter is "a better UX than members or data source field binding, provided these are available in view filters". Users can still change the selection, unless you make the field non-editable. For a simple restriction, Members can do what a data source does. But cascade and fact-select lists can only be done with a data source.</p>
<p><b>Same rule for all three:</b></p>
<pre><code>scope: ([SCSItem].[Item]{{#filter ItemList}} * [SCSLocation].[Location]{{#filter LocationList}} *
[Time].[FiscalMonth] * [Version].[Version Name].[CurrentWorkingView] );
Measure.[Approved Consensus Forecast]= Measure.[Consensus Forecast];
end scope;</code></pre>
<p>Only the binding behind <code>ItemList</code> and <code>LocationList</code> changes. The rule does not care where the list came from.</p>`,
    tip: 'Make the point that the rule stays the same and only the binding changes. Then justify the choice by user effort: Filter saves clicks, DataSource adds logic.'
  },
  't26-06': {
    s: 'valueField is the column of the data source result that is passed to the IBPL rule; textField is the column shown to the user. In the Guide\'s create-scenario button the user sees scenario DisplayName (textField) but the rule receives the scenario Key (valueField), because CreateScenario needs the key.',
    a: `<p>A data source select usually returns several columns (Key, Name, DisplayName and so on). The datasource field binding needs to know which column to use for what:</p>
<ul>
<li><b>valueField:</b> the column passed into the rules.</li>
<li><b>textField:</b> the column shown to the user in the dropdown.</li>
</ul>
<p>The Guide calls this "a unique config setting available only in data source". The other way would be two separate field bindings, one for the name and one for the key.</p>
<p><b>Example (create scenario):</b></p>
<pre><code>Data source CS:   Select [Version].[Version Name].filter(#.Key!=0);
Field Source:     source datasource, key CS, valueField Key, textField DisplayName
Rule:             CreateScenario({{Source}}, 1, "{{Target}}");</code></pre>
<p>The user sees scenario names, without the current working view (key 0). They pick "Test11" and the rule receives its key: the log shows <code>-13</code>.</p>
<p><b>Second example:</b> a month named M01-2019 with display name Jan-2019. Show Jan-2019 to the user (textField = DisplayName) and pass M01-2019 to the rule (valueField = Name), because IBPL can only use the actual name. In most cases the two are the same.</p>
<p><b>How to find the column names:</b> run the data source query in the <b>Execute Query</b> view (Debugging workspace) with the <b>Execute DataSource</b> button and read the headers.</p>`,
    tip: 'Use the scenario example: users want names, CreateScenario wants keys. It explains the setting in one sentence.'
  },
  't26-07': {
    s: 'Two fields. Scenario is a members binding on Version Name. Itemslist is a datasource binding with key DS and cascadeFrom = Scenario. Data source DS is a fact select that reads {{Scenario}} and returns items with Consensus Forecast > 0. The rule then filters on both. cascadeFrom is mandatory here, or the form won\'t open.',
    a: `<p>This is the Action Button Guide's cascade example.</p>
<p><b>1. Field Scenario</b>: members binding, DimensionName Version, LevelAttributeName Version Name. The user picks the version.</p>
<p><b>2. Data source DS</b> (DataSources tab, Name must equal the key):</p>
<pre><code>select ([SCSItem].[Item] * [Version].[Version Name].[{{Scenario}}] * {Measure.[Consensus Forecast]})
Where {Measure.[Consensus Forecast]&gt;0};</code></pre>
<p>If Scenario can be multi-select, use <code>{{#filter Scenario}}</code> instead of <code>{{Scenario}}</code>.</p>
<p><b>3. Field Itemslist</b>: type picklistDropdown, selectionType single, select NONE, source datasource, key <code>DS</code>, valueField <code>Item</code>, textField <code>Item</code>, <b>cascadeFrom <code>Scenario</code></b>.</p>
<p><b>4. Rule:</b></p>
<pre><code>scope: ( [SCSItem].[Item]{{#filter Itemslist}} * SCSLocation.Location * Time.FiscalMonth *
Version.[Version Name]{{#filter Scenario}} );
Measure.[Approved Consensus Forecast]= Measure.[Consensus Forecast];
end scope;</code></pre>
<p><b>What cascadeFrom does:</b> the button doesn't load Itemslist until Scenario has a selection, and reloads it whenever Scenario changes. The data source query runs on the live server, so it shows in the LS logs.</p>
<p><b>Why it is mandatory here:</b> if it is left blank, the form will not open and throws an error. The Guide's FAQ shows the message as <code>Error Code: 500 DSTest</code>, where DSTest is the <b>data source</b> name, not the field name.</p>
<p><b>Generated IBPL</b> (one item and version Test12 picked):</p>
<pre><code>scope: ( [SCSItem].[Item].Filter( #.Name == "LPSFMSLB189790") * SCSLocation.Location *
Time.FiscalMonth * Version.[Version Name].Filter( #.Name == "Test12") ); ...</code></pre>`,
    tip: 'Name the three pieces in order: driver field, data source that reads it, dependent field with cascadeFrom. Then mention the Error 500 symptom when cascadeFrom is missing.'
  },
  't26-08': {
    s: 'Switch the field from members (or filter) to membersearch. Members runs a select for all members before the user picks; membersearch waits until the user types at least 3 characters and then runs a select filtered with {{searchval}}, so only matching members come back.',
    a: `<p>The Action Button Guide says that listing all members of an attribute with many members (10k+) in a members or filter binding can make the button very slow.</p>
<p><b>The sequence is different:</b></p>
<table>
<tr><th>members</th><th>membersearch</th></tr>
<tr><td>1. Run a select that lists all members (or a filtered subset) in the form.<br>2. The user picks from the dropdown.</td><td>1. The user types a search (minimum 3 characters).<br>2. A select runs, filtered by that search.</td></tr>
</table>
<p>Only the members that are needed come back, so performance is much better.</p>
<p><b>Query template examples:</b></p>
<pre><code>select (&amp;AllActivePlanningItems.filter(#.Name contains "{{searchval}}"));
select (Item.[Planning Item].filter(#.Name contains "{{searchval}}"));</code></pre>
<p><code>searchval</code> is a system reserved keyword: the button replaces it with what the user typed.</p>
<p><b>Related bindings:</b> parentattributewithmembersearch (default = selected rows, search for more) and datasourcewithmembersearch (default from a data source, search to change it).</p>`,
    tip: 'Explain it as "search first, then query" versus "query everything, then pick". That is the whole performance argument.'
  },
  't26-09': {
    s: '{{#filter X}} adds the whole .filter(#.Name in {...}) for you. {{#ibplList X}} gives only the list with braces, so you write .filter(#.Name in ...) yourself; it is typical in parameterized procedures. {{#csv X}} gives the list with no brackets, for procedure array parameters. {{#if X}} ... {{#else}} ... {{/if}} picks a block depending on whether the field is null.',
    a: `<p>With Items "ABC" and "XYZ" selected in field <code>Itemlist</code> (Action Button Guide):</p>
<table>
<tr><th>Moustache</th><th>You write</th><th>Generated</th></tr>
<tr><td><code>{{#filter X}}</code></td><td><code>SCSItem.Item{{#filter Itemlist}}</code></td><td><code>SCSItem.Item.filter(#.Name in {"ABC" , "XYZ" })</code></td></tr>
<tr><td><code>{{#ibplList X}}</code></td><td><code>SCSItem.Item.filter(#.Name in {{#ibplList Itemlist}})</code></td><td><code>SCSItem.Item.filter(#.Name in {"ABC", "XYZ" } )</code></td></tr>
<tr><td><code>{{#csv X}}</code></td><td><code>exec procedure Copy_Forecast { "Item":[{{#csv Itemlist}}] } ;</code></td><td><code>exec procedure Copy_Forecast { "Item":["ABC" , "XYZ" ] } ;</code></td></tr>
</table>
<ul>
<li><b>#filter:</b> the default for scopes. "Knowing Moustache 1 is good enough to understand all the field binding examples."</li>
<li><b>#ibplList:</b> comma-separated with enclosing <code>{ }</code>. Typically used inside a parameterized procedure when values are an Array. It can also replace #filter in a button.</li>
<li><b>#csv:</b> comma-separated without brackets. Typically used to trigger parameterized procedures with Array parameters.</li>
</ul>
<p><b>{{#if}}</b> runs the first block if the field is not null, otherwise the second:</p>
<pre><code>scope: ( &amp;CWV * SCSItem.Item ) ;
{{#if UserEnteredValue}}
 Measure.[Forecast] = {{UserEnteredValue}} ;
 {{#else}} Measure.[Forecast] = Measure.[Forecast Default] ;
{{/if}}
end scope ;</code></pre>
<p>If the user typed a value, Forecast gets it. If they left it empty, Forecast gets Forecast Default. {{#if}} only tests null vs not null. A check on specific values (if the field is 1, else if 2) needs JavaScript.</p>`,
    tip: 'Show the table of generated output. Interviewers want to see that you know exactly what text reaches the live server.'
  },
  't26-10': {
    s: 'Use a parentAttribute field so the selected pivot rows fill the form. Single select: DELETEMEMBER with {{Item}}, then Purge members. Multi select: wrap deletemember in {{#each}} ... {{this}} ... {{/each}}, because IBPL can\'t delete several members in one command. Deletemember is a soft delete; Purge members hard deletes, but takes an exclusive lock.',
    a: `<p><b>Field:</b> the Guide uses a <b>parentAttribute</b> binding (Widget button), so the planner ticks the members in a pivot and clicks the button. Members or a data source would also work.</p>
<p><b>Single select</b> (field <code>Item</code>, selectionType single):</p>
<pre><code>DELETEMEMBER(SCSItem.[Item] = {, "{{Item}}"}) CASCADE;
Purge members(SCSItem.[Item]);</code></pre>
<p>Log: <code>DELETEMEMBER(SCSItem.[Item] = {, "LPSFMSLB189790"}) CASCADE;</code></p>
<p><b>Multi select</b> (field <code>BODLane</code> on level attribute Activity1):</p>
<pre><code>{{#each BODLane}}
deletemember([SCSActivity1].[Activity1]={,"{{this}}"}); Cascade;
{{/each}}
Purge members();</code></pre>
<p>Log with two lanes ticked: one <code>deletemember(... {,"LANE_FROM_PLANT_TO_DC_AIR"});</code> and one for <code>..._VESSEL</code>, then <code>Purge members();</code>.</p>
<p><b>Why different:</b> {{Item}} only works with one value. There is no IBPL support to create, update or delete members in bulk, so {{#each}} fires one command per selected member. Using {{X}} with several values is the FAQ case "works for one member, fails for many".</p>
<p><b>What the keywords do (Action Button Guide):</b></p>
<ul>
<li><b>CASCADE:</b> also deletes the member's children, if any.</li>
<li><b>Deletemember</b> is a <b>soft delete</b>: it sets the member's InActive property to True and removes its fact data. The member still exists in master data.</li>
<li><b>Purge members</b> hard deletes members that are already soft deleted.</li>
<li>Purge takes an <b>exclusive lock</b>, so it is not recommended in production systems: it can lock the database while it runs.</li>
<li>Purge can't hard delete a member that has fact data in any Version, because version fact data can't be changed.</li>
</ul>
<p>Check the result with a select on the level attribute.</p>`,
    tip: 'Mention the exclusive lock on Purge members. Knowing what not to run in production is what interviewers listen for.'
  },
  't26-11': {
    s: 'Two fields: Group, a members binding on LocationGroup, so the user picks an existing parent; and Location, a literal, so the user types the new name. The rule is Createmember with both: [SCSLocation].[LocationGroup] = {, "{{Group}}"} and [SCSLocation].[Location] = {, "{{Location}}"}.',
    a: `<p>From the Action Button Guide. Location has a parent called Location Group in its dimension and hierarchy. The button lets users create any new location under any existing group.</p>
<ul>
<li><b>Group:</b> members binding: type picklistDropdown, selectionType <b>single</b>, select ALL, DimensionName SCSLocation, LevelAttributeName LocationGroup. The user picks an existing group. Single matters because the rule uses plain <code>{{Group}}</code>.</li>
<li><b>Location:</b> literal binding: type string, selectionType single, Description "Give Location Name". The user types the new member name.</li>
</ul>
<p><b>Rule:</b></p>
<pre><code>/*Started Creating Member*/
Createmember([SCSLocation].[LocationGroup] = {, "{{Group}}"},[SCSLocation].[Location] = {, "{{Location}}"});</code></pre>
<p><b>Generated</b> (group Plant, new location Plant_5555):</p>
<pre><code>Createmember([SCSLocation].[LocationGroup] = {, "Plant"},[SCSLocation].[Location] = {, "Plant_5555"});</code></pre>
<p><b>Check:</b> run <code>select [SCSLocation].[Location];</code>. The new member appears in the list.</p>
<p><b>Why these bindings:</b> the parent must already exist in the tenant (member data → members), while the new name can't come from the tenant (free text → literal). The values go in with plain <code>{{X}}</code>, which is meant for createmember, updatemember and deletemember of one member at a time.</p>`,
    tip: 'Explain the binding choice with the flow chart: existing parent from the tenant, new name typed by the user.'
  },
  't26-12': {
    s: 'Two members bindings (ItemList, LocationList) and a literal (UserValue). The rule narrows the scope with {{#filter ItemList}} and {{#filter LocationList}}, and puts {{UserValue}} straight into the formula: Measure.[%Approved Forecast] = Measure.[Approved Consensus Forecast] * {{UserValue}}.',
    a: `<p>The Action Button Guide's example lets the user approve a percentage of the consensus forecast.</p>
<ul>
<li><b>ItemList</b> and <b>LocationList</b>: members bindings, so the user picks items and locations.</li>
<li><b>UserValue</b>: literal binding. The user types the number. For number types, displayFormat and editFormat can show it as a percentage, integer or decimal.</li>
</ul>
<p><b>Rule:</b></p>
<pre><code>scope: (SCSItem.Item{{#filter ItemList}}* SCSLocation.Location{{#filter LocationList}} *
Time.FiscalMonth * Version.[Version Name].[CurrentWorkingView] );
Measure.[%Approved Forecast] = Measure.[Approved Consensus Forecast] * {{UserValue}};
end scope;</code></pre>
<p><b>Generated</b> (one item, one location, 0.5 typed):</p>
<pre><code>scope: (SCSItem.Item.Filter( #.Name == "LPSFMSLB323670")* SCSLocation.Location.Filter( #.Name == "TR-ANDRA PRADESH") *
Time.FiscalMonth * Version.[Version Name].[CurrentWorkingView] );
Measure.[%Approved Forecast] = Measure.[Approved Consensus Forecast] * 0.5;
end scope;</code></pre>
<p><b>Why two different moustaches:</b> the lists go through <code>{{#filter}}</code>, which adds the <code>.filter</code>. The number goes through plain <code>{{UserValue}}</code>, which only places the value. A <code>.filter</code> on a number would be wrong.</p>
<p><b>Limits:</b> you can't put a validation such as "value &lt; 100" on a literal through config. That needs a JavaScript plugin that throws a custom error (Guide FAQ).</p>`,
    tip: 'Point at the generated line "* 0.5": it proves you understand that {{X}} is plain text replacement.'
  },
  't26-13': {
    s: 'Create a sequence in Models (offline) → Manage Sequences with a name, minimum value, increment, prefix and suffix, then save and restart the live server. select NextLabel([SequenceName]) returns the next ID. In the button, put that select, currentuser() and now() in data sources, read them into fields, then createmember, updatemember and copy the measure.',
    a: `<p><b>1. Define a sequence</b> (Action Button Guide): <b>Models (offline) → Manage Sequences → Add new record</b>.</p>
<ul>
<li>Name, for example <code>SystemRequestID</code>. Description.</li>
<li>Minimum value (any integer; the screenshot uses 10000), Increment (a whole number; 1), Prefix (<code>ID - </code>), Suffix. Click Update.</li>
<li>It is an offline change, so <b>save and restart the live server</b>.</li>
</ul>
<p><b>2. Test:</b> <code>select NextLabel([SystemRequestID]);</code> ("NextLabel" is a system reserved word). The screenshot shows <code>ID - 10001</code>. Each run returns the next value, increased by the Increment.</p>
<p><b>3. The button ("Approve PO" example):</b></p>
<ul>
<li>Item, Location, Month: <b>parentAttribute</b> fields, taken from the selected pivot row.</li>
<li>UniqueID: datasource field on data source <code>DSID</code> = <code>select NextLabel([SystemRequestID]);</code></li>
<li>User: datasource field on <code>DSCurrentUser</code> = <code>select currentuser();</code> (returns the email ID of the user running the button).</li>
<li>CurrentTime: datasource field on <code>DSTime</code> = <code>Select tostring( now() ) ;</code> (now() returns the time in GMT; tostring is optional).</li>
</ul>
<p><b>4. Rules:</b></p>
<pre><code>createmember(POID.[POID]={,"{{UniqueID}}"} );
UPDATEMEMBER([POID].[POID]={,"{{UniqueID}}"}, [POID].[PO Created By]={"{{User}}",});
UPDATEMEMBER([POID].[POID]={,"{{UniqueID}}"}, [POID].[PO Creation Time]={"{{CurrentTime}}",});
evaluatemember scope: ( POID.POID{{#filter UniqueID}} * [SCSItem].[Item]{{#filter Itemlist}} *
  [SCSLocation].[Location]{{#filter Locationlist}} * [Time].[FiscalMonth]{{#filter Monthlist}} * &amp;CWV );
 Measure.[Approved PO] = if (POID.#.Name == "{{UniqueID}}" ) then Measure.[System Recommended PO] ;
end scope;</code></pre>
<p>It creates PO member <code>ID - 10012</code>, stamps who and when as properties, and copies System Recommended PO into Approved PO only for that new PO. Evaluate member scope is used because the left-hand measure has an extra grain (PO ID) that the right-hand one doesn't, and the if condition uses that grain's Name.</p>
<p><b>Key point:</b> the Guide recommends getting currentuser() and now() through a data source into a field, not calling them directly in the IBPL rules. Calling them directly can cause issues when the rules are replayed from the redo logs.</p>`,
    tip: 'The redo-log reason for reading currentuser() and now() through a data source is a strong detail. Use it to show you think about replay and consistency.'
  },
  't26-14': {
    s: 'Two fields. Source is a datasource binding over Select [Version].[Version Name].filter(#.Key!=0), with valueField Key and textField DisplayName. Target is a literal for the new name. The rule is CreateScenario({{Source}}, 1, "{{Target}}"), so the user sees names but the rule gets the key.',
    a: `<p>The Action Button Guide's create-scenario example (Datasource Example 2):</p>
<p><b>Data source CS:</b></p>
<pre><code>Select [Version].[Version Name].filter(#.Key!=0);</code></pre>
<p>It lists every version except the current working view, which has key 0. (Without the filter, <code>Select Version.[Version Name] ;</code> lists them all.)</p>
<p><b>Fields:</b></p>
<ul>
<li><b>Source:</b> datasource binding, key <code>CS</code>, <b>valueField Key</b>, <b>textField DisplayName</b>.</li>
<li><b>Target:</b> literal binding: the new scenario name (the Guide's Literal example configures Target as type string, selectionType single).</li>
</ul>
<p><b>Rule:</b></p>
<pre><code>CreateScenario({{Source}}, 1, "{{Target}}");</code></pre>
<p><b>Result:</b> the user picks "Test11" and types "Target11". The log shows the key <code>-13</code> passed as the source, and scenario Target11 is created from Test11.</p>
<p><b>Simpler variant</b> (Literal example in the Guide): always copy from the current working view, so only the name is asked: <code>CreateScenario(0, 1, "{{Target}}");</code></p>`,
    tip: 'Use this to show valueField vs textField in action: the user never sees a key, but the rule only works with one.'
  },
  't26-15': {
    s: 'Use the Navigation tab. Tick Navigate To and choose the target workspace, page and view. Tick DataSource For Filter and write the IBPL that reads the value, using the button\'s fields. Then add a Field Bindings For Filter entry with source datasource, the measure as valueField, and the target dimension and level attribute to filter.',
    a: `<p><b>The Action Button Guide's example:</b> a measure "Where Consumed" holds Item names. When the planner selects a row, the button should open another view with that value set in its Item filter.</p>
<ol>
<li><b>FieldBindings:</b> two parentAttribute fields from the pivot: <code>Item</code> (SCSItem / Item, Property Name) and <code>Activity</code> (Activity / Activity). RuleOptions and DataSources stay empty.</li>
<li><b>Navigation tab:</b> tick <b>Navigate To</b> and fill Target Workspace Name, Page Name and View Name.</li>
<li>Tick <b>DataSource For Filter</b> (Name <code>DataSourceForFilter</code>) with this IBPL:
<pre><code>Select (&amp;CWV * [SCSItem].[Item]{{#filter Item}} * [Activity].[Activity]{{#filter Activity}} ) on row,
({Measure.[Where Consumed]}) on column;</code></pre></li>
<li><b>Field Bindings For Filter:</b> a new field, source <b>datasource</b>, key <code>DataSourceForFilter</code>, <b>valueField <code>Where Consumed</code></b> (the measure), DimensionName <code>SCSItem</code>, LevelAttributeName <code>Item</code> (the target filter). The screenshot shows type picklist, selectionType multiple, select ALL.</li>
</ol>
<p><b>In the UI:</b> the planner selects the rows and clicks the button's filter icon. The target view opens with the "Where Consumed" values applied in its Item filter.</p>
<p>The idea in one line: the button reads a value from the source view with a query, then uses it as the filter of the target view.</p>`,
    tip: 'Say the three parts: where to go (Navigate To), what to read (DataSource For Filter), where to put it (Field Bindings For Filter).'
  },
  't26-16': {
    s: 'The button must be a Widget button bound to that pivot, and every level attribute a parentAttribute field uses must be on the pivot at run time. A parentMeasure must be part of the grid; it may be hidden in the layout, but it is queried on the grid\'s attributes, so hiding one of its grains changes the value.',
    a: `<p><b>Rules from the Action Button Guide:</b></p>
<ul>
<li>parentAttribute, parentMeasure and parentAttributeProperty work <b>only with Widget-type buttons</b>. In a Rule button they won't work. A Widget button can't be bound to a View, Page or Workspace, because a page or view can have several pivots and the context would be ambiguous.</li>
<li>For parentAttribute, the level attribute <b>must be present on the pivot at run time</b>.</li>
<li>parentAttribute passes one member list per attribute, so 2 items and 2 locations run all 4 combinations, even if only 2 rows were ticked. Use <b>parentTuple</b> for exact rows.</li>
</ul>
<p><b>parentMeasure behaviour (Guide FAQ 15):</b></p>
<ol>
<li>The parentMeasure has to be part of the grid. It can't be removed.</li>
<li>It works fine if the column is <b>hidden</b> in the grid's Layout.</li>
<li>It is queried on the attributes in the grid. If you hide one of the measure's grains, the value passed to the button is the measure at the remaining level attributes.</li>
</ol>
<p><b>Example (parentAttribute):</b> field <code>ItemList</code>, source parentAttribute, DimensionName SCSItem, LevelAttributeName Item, Property Name. The planner ticks rows covering two items and two locations and clicks the button. The log shows:</p>
<pre><code>scope: ( SCSItem.Item.Filter(#.Name in {[LPSFMSLB165323],[LPSFMSLB189790]}) *
SCSLocation.Location.Filter(#.Name in {[TR-TAMIL NADU],[TR-KARNATAKA]}) * ...</code></pre>
<p>That is the cross product the Guide warns about.</p>
<p><b>Graph data:</b> for a pivot showing graph data, parentAttribute won't work. Use <b>parentEdgeProperty</b>.</p>`,
    tip: 'Hidden-but-present is the practical trick: you can keep a parentMeasure column out of sight without breaking the button.'
  },
  't26-17': {
    s: 'Two kinds. IBPL errors reach the live server and show in red in the LS logs with the generated query, such as a double semicolon or an extra dot before {{#filter}}. Moustache errors stop the button before any IBPL is built, such as "Encountered an unknown tag" when the name doesn\'t match the fieldName. Also: System.Object[], Error Code 500 for a missing cascadeFrom, and stale config until a browser reload.',
    a: `<table>
<tr><th>Symptom</th><th>Cause</th><th>Fix</th></tr>
<tr><td><code>no viable alternative at input ...</code> in the LS logs</td><td>IBPL syntax error, for example <code>Measure.[Consensus Forecast];;</code></td><td>Read the generated query in the logs and fix the rule.</td></tr>
<tr><td>Generated <code>[SCSItem].[Item]..Filter(...)</code>, red error in LS logs</td><td>Rule written as <code>[Item].{{#filter Itemlist}}</code>. #filter already adds the dot.</td><td>Remove the extra dot.</td></tr>
<tr><td><code>Encountered an unknown tag: {{#filter Item list}}</code>, nothing in LS logs</td><td>The moustache name doesn't match the fieldName (<code>Itemlist</code>). Moustaches read fieldName, not title.</td><td>Use the exact fieldName.</td></tr>
<tr><td><code>System.Object[]</code> in the generated IBPL</td><td>A multi-select field passed into <code>{{X}}</code>. Blank selectionType = multiple.</td><td>Set single select, or use {{#filter}} / {{#each}}.</td></tr>
<tr><td>Works for one member, fails for several (delete/update member)</td><td>Wrong moustache</td><td>Use <code>{{#each X}} ... {{this}} ... {{/each}}</code>.</td></tr>
<tr><td>Error before the form opens, like <code>Error Code: 500 DSTest</code></td><td>A data source depends on another field but CascadeFrom is empty. DSTest is the data source name.</td><td>Fill CascadeFrom with the driving field's name.</td></tr>
<tr><td>Changes to rules or fields have no effect</td><td>The view was loaded before the config change.</td><td>Reload the browser on that view.</td></tr>
</table>
<p><b>Method:</b> add a unique comment at the start of the rules, run the button, then go to <b>Debugging workspace → Logs view → filter Live Server</b> and search the Message for the comment. Because moustache IBPL is hard to check by eye, the generated query in the logs is the best evidence. If nothing is there, the problem is in the template or the form, not in IBPL.</p>`,
    tip: 'Split errors into "before IBPL is generated" and "after". It shows a clear debugging method, which matters more than any single fix.'
  },
  't26-18': {
    s: 'The Guide lists: no loops and no if/else on specific values without JavaScript, no validation on a literal through config, access can\'t be controlled with user roles (only IBPL select validations), and a data source can\'t cascade from a literal. Cascade works from one field only; for several, chain the fields F1 > F2 > F3 > F4 so a change in F1 forces the rest to refresh.',
    a: `<p><b>General limitations (Action Button Guide FAQ 14):</b></p>
<ul>
<li>Can't run loops without JavaScript.</li>
<li>Can't do if/else checks on specific values without JavaScript. ({{#if}} only tests null vs not null.)</li>
<li>Can't impose validation on a literal field through config, for example value &lt; 100 or number of digits. A JavaScript plugin can check it and throw a custom error.</li>
<li>Access can't be controlled using user roles (UI or data security roles). Only IBPL select query validations can be enforced. (The platform tutorial says user/role restriction is possible, so the sources disagree: check on your tenant.)</li>
<li>A data source field can't cascade from a literal field.</li>
</ul>
<p><b>Other rules:</b></p>
<ul>
<li>CascadeFrom is supported only for field types picklist, picklist dropdown and combobox (similar to picklistdropdown), not for literal.</li>
<li>If a button has both, JavaScript always runs before the IBPL rules.</li>
</ul>
<p><b>Cascading from several fields:</b> a data source can cascade from <b>one</b> field only. The Guide's workaround is a virtual chain. Say F4 (a data source) must refresh when F1, F2 or F3 changes. Make F2, F3 and F4 data sources and chain them: F2 cascades from F1, F3 from F2, F4 from F3. F1 can be members, filter or a data source. Now a change in F1 forces the user to reselect F2 and F3, so F4 is refreshed.</p>
<p><b>Example of the JavaScript boundary:</b> "if the field is 1 run IBPL1, else if 2 run IBPL2" can't be done with moustaches. The Guide says JavaScript has to be used.</p>`,
    tip: 'Being clear about limits, and naming the workaround (virtual cascade, JavaScript plugin), sounds like real project experience.'
  }
});
