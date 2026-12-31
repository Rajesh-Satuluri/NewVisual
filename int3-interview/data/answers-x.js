window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* batch 7: t29-21..30 */

  't29-21': {
    s: 'The Action Button Guide says a parentMeasure is queried on the attributes that are in the grid. If I hide one of its grains, the value that reaches the rule is the measure at the remaining level attributes, so it is the rolled-up number, not the leaf value. If my rule then writes that value back at leaf grain, every hidden member gets the total. So I either keep every grain on the pivot, or I stop passing the value and pass the row members instead, and read the measure inside the rule.',
    a: `<p><b>What is happening</b></p>
<p>The Guide's FAQ 15 gives three rules for parentMeasure:</p>
<ol>
<li>The measure has to be part of the grid. It can't be removed.</li>
<li>It still works if the column is hidden in the grid's Layout.</li>
<li>It is queried on the attributes in the grid. If one of its grains is hidden, the value sent to the button is the measure queried on the remaining level attributes.</li>
</ol>
<p>So "hidden column" and "hidden grain" are two different things. Hiding the <em>measure column</em> is safe. Hiding a <em>level attribute</em> the measure is grained at changes the number the rule receives.</p>
<p><b>Worked example (sample data)</b></p>
<p>Consensus Forecast is grained at Item × Location × FiscalMonth (the Guide's demo model). The pivot shows Item and FiscalMonth on rows; Location is not on the grid.</p>
<table>
<tr><th>Item</th><th>Location (not on grid)</th><th>FiscalMonth</th><th>Consensus Forecast</th></tr>
<tr><td>7000</td><td>Plant_7000</td><td>M01-2019</td><td>60</td></tr>
<tr><td>7000</td><td>Plant_8000</td><td>M01-2019</td><td>40</td></tr>
</table>
<p>The planner sees one row, 7000 / M01-2019 = 100, ticks it and clicks the button. The parentMeasure field receives <b>100</b>, the measure at Item × FiscalMonth. Whether that is a sum depends on the measure's aggregation <em class="uv">(not in the source docs, verify)</em>.</p>
<p><b>The configuration</b></p>
<p>The Guide lists parentMeasure (Widget-type buttons only) but has no screenshot of its options. A sketch, using the field names the Guide uses for other bindings:</p>
<pre><code>fieldName      FcstValue
title          Forecast
type           picklistDropdown
selectionType  single
source         parentMeasure
(measure name option: not shown in the Guide)</code></pre>
<p><em class="uv">(field list for parentMeasure is not in the source docs, verify)</em></p>
<p><b>The rule that goes wrong</b></p>
<pre><code>/*ApproveFromGrid start*/
scope: ( [SCSItem].[Item]{{#filter Itemlist}} * [SCSLocation].[Location] *
         [Time].[FiscalMonth]{{#filter Monthlist}} * &amp;CWV );
Measure.[Approved Consensus Forecast] = {{FcstValue}};
end scope;</code></pre>
<p><b>What gets generated</b></p>
<pre><code>/*ApproveFromGrid start*/
scope: ( [SCSItem].[Item].Filter( #.Name == "7000") * [SCSLocation].[Location] *
         [Time].[FiscalMonth].Filter( #.Name == "M01-2019") * &amp;CWV );
Measure.[Approved Consensus Forecast] = 100;
end scope;</code></pre>
<p>The scope is at Location level, so both Plant_7000 and Plant_8000 get 100. The approved total is now 200, double the forecast. Nothing errors.</p>
<p><b>Fix</b></p>
<ul>
<li><b>Best:</b> don't pass the value at all. Pass the row's members (parentAttribute or parentTuple) and read the measure in the rule, at its own grain:
<pre><code>Measure.[Approved Consensus Forecast] = Measure.[Consensus Forecast];</code></pre>
This is the Guide's own pattern in every copy example.</li>
<li>Or keep every grain of the measure on the pivot (hide the column if you must, never the grain), so one row = one leaf value.</li>
<li>If the business really wants "approve the total and spread it", that is a spread scope, not a constant assignment <em class="uv">(design choice, not in the Action Button Guide)</em>.</li>
</ul>
<p><b>Edge cases</b></p>
<ul>
<li>Several rows ticked: the field holds several values. <code>{{FcstValue}}</code> only supports single values; with several you get <code>System.Object[]</code> (FAQ 11). Set selectionType single.</li>
<li>Blank selectionType means multiple, so "single" must be set explicitly.</li>
<li>A Rule-type button with a parentMeasure field won't work (FAQ 1). It has to be a Widget button bound to that pivot.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p>"When would you use parentMeasure at all?" When the value itself is the input and the grid is at the measure's full grain, for example passing the number a planner sees as a reference value into the form. The Guide's Navigation example has the same idea (a measure that holds member names drives the target filter), but it reads that measure through a data source, not parentMeasure. For arithmetic, I read the measure inside the rule. See also: t26-16.</p>`,
    tip: 'Say "hidden column is fine, hidden grain changes the number". Then show the doubled total. It proves you have seen the bug, not just read the FAQ.'
  },

  't29-22': {
    s: 'An error before the form opens means the button failed while loading its fields, not while running rules. The Guide\'s FAQ says "Error Code: 500 DSTest" is almost always a data source that depends on another field but has no CascadeFrom. DSTest is the data source name, not the field name. I open the DataSources tab, find DSTest, see which moustache it uses, find the field whose key is DSTest and put the driving field\'s name in CascadeFrom. Then I reload the browser and test.',
    a: `<p><b>What is happening</b></p>
<p>When the form opens, every data source field binding runs its select query to fill its dropdown. If a query reads another field, for example <code>{{Scenario}}</code>, and nothing tells the button to wait, it runs before that field has a value and fails. The Guide (FAQ 10, Datasource Example 4): CascadeFrom is mandatory in that case; if it is blank, the form will not open and throws an error. The name in the message is the <b>data source</b> name.</p>
<p><b>How to diagnose</b></p>
<ol>
<li>Note the name after "500": here <code>DSTest</code>.</li>
<li>Designer → Edit Reports → Action buttons → open the button → <b>DataSources</b> tab. Find the data source named DSTest. Read its IBPLRules template. Look for any <code>{{...}}</code>.</li>
<li><b>FieldBindings</b> tab: find the field whose <b>key</b> is DSTest (key = data source name links them). Check <b>cascadeFrom</b>. Blank = the cause.</li>
<li>Check that the field type is picklist, picklistDropdown or combobox. CascadeFrom is supported only for those (FAQ 6).</li>
<li>Check what it cascades from. It can cascade from <b>one</b> field only, and not from a literal field (FAQ 5, 14).</li>
<li>If cascade is set and correct, test the query itself: Debugging workspace → Execute Query, paste the template with a real value in place of the moustache, click <b>Execute DataSource</b>. A syntax error here is a second possible cause <em class="uv">(the Guide only names the missing CascadeFrom for this message, verify)</em>.</li>
<li>The data source queries the button runs also show in the LS logs (Debugging workspace → Logs → filter Live Server), so you can see the exact text it sent.</li>
</ol>
<p><b>The broken configuration (sample)</b></p>
<pre><code>Field  Scenario   source members, DimensionName Version, LevelAttributeName Version Name
Field  Itemslist  type picklistDropdown, selectionType single, select NONE,
                  source datasource, key DSTest, valueField Item, textField Item,
                  cascadeFrom (blank)

DataSource DSTest:
select ([SCSItem].[Item] * [Version].[Version Name].[{{Scenario}}] *
        {Measure.[Consensus Forecast]}) Where {Measure.[Consensus Forecast]&gt;0};</code></pre>
<p>On open, Scenario is still empty, so the query is sent with nothing between the brackets, roughly <code>[Version].[Version Name].[]</code>, and fails <em class="uv">(exact text sent is not shown in the source docs, verify)</em>.</p>
<p><b>Fix</b></p>
<pre><code>Itemslist  cascadeFrom  Scenario</code></pre>
<p>Now Itemslist does not load until Scenario has a selection, and reloads whenever Scenario changes. If Scenario can be multi-select, the template must use <code>{{#filter Scenario}}</code> instead of <code>[{{Scenario}}]</code>:</p>
<pre><code>select ([SCSItem].[Item] * [Version].[Version Name]{{#filter Scenario}} *
        {Measure.[Consensus Forecast]}) Where {Measure.[Consensus Forecast]&gt;0};</code></pre>
<p>Save, then <b>reload the browser</b> on the view where the button is bound (FAQ 9), or you keep testing the old config.</p>
<p><b>Prevent it</b></p>
<ul>
<li>Rule of thumb: any data source template containing <code>{{</code> needs a CascadeFrom.</li>
<li>Name data sources clearly (DS_ItemsByScenario) so the 500 message points straight at the right one.</li>
<li>If a field must depend on several fields, use the Guide's virtual chain F1 &gt; F2 &gt; F3 &gt; F4, not several cascades.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p>"Why is it not in the LS logs as an IBPL error?" Here the query can reach the server (data source queries are logged), unlike a moustache error such as "Encountered an unknown tag", which stops before any IBPL exists. So: no log line at all points to the template; a logged data source query with an error points to the query or the cascade. See also: t26-07, t26-17.</p>`,
    tip: 'Say the one detail people miss: DSTest is the data source name, not the field name. Then go straight to the key field and cascadeFrom.'
  },

  't29-23': {
    s: 'I compare the generated IBPL in the LS logs for one row and for two. Three causes cover almost every case. One: a plain {{X}} moustache, which only takes a single value, so two rows give System.Object[]. Two: createmember, updatemember or deletemember, which take one member per command, so they need {{#each}}. Three, which does not error but is still wrong: parentAttribute on two dimensions runs the cross product, so I switch to parentTuple.',
    a: `<p><b>What is happening</b></p>
<p>With one row, every moustache gets one value, and one value is valid everywhere. With many rows, only some moustaches are built for lists. The Guide names these causes:</p>
<table>
<tr><th>Template</th><th>1 row</th><th>2 rows</th><th>Guide</th></tr>
<tr><td><code>{{X}}</code></td><td>value pasted in</td><td><code>System.Object[]</code> in the IBPL</td><td>FAQ 11</td></tr>
<tr><td><code>DELETEMEMBER(... {, "{{X}}"})</code></td><td>works</td><td>fails</td><td>FAQ 8, Moustache 3</td></tr>
<tr><td><code>{{#filter X}}</code> on two parentAttribute fields</td><td>exact row</td><td>runs, but on 4 combinations</td><td>ParentAttribute caveat</td></tr>
</table>
<p><b>How to diagnose</b></p>
<ol>
<li>Make sure the rules start with a unique comment, for example <code>/*UpdatePOStatus start*/</code>.</li>
<li>Run with one row. Debugging workspace → Logs → filter Live Server → Apply, play, search the Message for the comment. Copy the generated query.</li>
<li>Run with two rows. Copy again. Diff the two.</li>
<li>Look for: <code>System.Object[]</code>; a member command with a list inside <code>{, ...}</code>; or a scope with two <code>.Filter(#.Name in {...})</code> lists on different dimensions.</li>
<li>Check each field's <b>selectionType</b>. Blank means multiple.</li>
</ol>
<p><b>Fix 1: plain value with several rows</b></p>
<pre><code>Before:  UPDATEMEMBER([SCSItem].[Item]={,"{{Itemlist}}"}, ...);
Generated with 2 rows:  UPDATEMEMBER([SCSItem].[Item]={,"System.Object[]"}, ...);</code></pre>
<p>Either set the field to single select (and tell planners), or loop:</p>
<p><b>Fix 2: one command per member with {{#each}}</b></p>
<pre><code>{{#each Itemlist}}
DELETEMEMBER([SCSItem].[Item]={,"{{this}}"});
{{/each}}</code></pre>
<p>Generated for sample items A and B:</p>
<pre><code>DELETEMEMBER([SCSItem].[Item]={,"A"});
DELETEMEMBER([SCSItem].[Item]={,"B"});</code></pre>
<p>The Guide: there is no IBPL support to create, update or delete several members in one query.</p>
<p><b>Fix 3: exact rows with parentTuple</b></p>
<p>Two parentAttribute fields generate, for rows (I1, L1) and (I2, L2):</p>
<pre><code>SCSItem.Item.Filter(#.Name in {[I1],[I2]}) * SCSLocation.Location.Filter(#.Name in {[L1],[L2]})</code></pre>
<p>That is 4 combinations, and the Guide says there is no way to avoid it with parentAttribute. Use a parentTuple field (TuplesList keys Item and Location) and loop:</p>
<pre><code>{{#each Testtuple}}
scope: ( [Time].[FiscalMonth] * {{#entity Item}} * {{#entity Location}} * &amp;CWV );
Measure.[Difference Consensus] = Measure.[Approved Consensus Forecast] - Measure.[Consensus Forecast];
end scope;
{{/each}}</code></pre>
<p>One scope per ticked row: 2 scopes, not 4 cells written.</p>
<p><b>Prevent it</b></p>
<ul>
<li>Set selectionType on every field explicitly. Never leave it blank.</li>
<li>Choose the moustache by what the IBPL accepts: a filter list in a scope takes <code>{{#filter}}</code>; member commands take <code>{{#each}}</code>; one value takes <code>{{X}}</code> with single select.</li>
<li>Test every button with 1, 2 and "all" rows before release.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p>"Why does {{#filter}} work for one and many?" With one value the log shows <code>.Filter( #.Name == "x")</code>; with several, <code>.Filter(#.Name in {...})</code>. Both are valid IBPL. See also: t26-10, t26-16.</p>`,
    tip: 'Name the test you run: generated IBPL for 1 row versus 2 rows, side by side. That diff finds the cause in a minute.'
  },

  't29-24': {
    s: 'First, reload the browser on the view where the button is bound. The Guide\'s FAQ says a view that was loaded before the config change keeps the old config at run time. If that does not fix it, I check that the save really succeeded, that I edited the button that is actually bound there, and I put a new version tag in the opening comment so the LS logs prove which version ran.',
    a: `<p><b>What is happening</b></p>
<p>The Guide's FAQ 9: if the view where the button is bound was already loaded before you changed the rules or field bindings, the running page still has the old config. Reload the browser on that view so the run time gets the latest config. In practice, every user who had the page open needs to reload too <em class="uv">(inferred from FAQ 9, verify)</em>.</p>
<p><b>How to diagnose</b> (in this order)</p>
<ol>
<li><b>Reload</b> the view (full browser reload, not just a grid refresh). Retest.</li>
<li><b>Did the save succeed?</b> Saving the button shows a success message next to its name. Name validation can also reject spaces or special characters in a new button name.</li>
<li><b>Right button?</b> Designer → Edit Reports → Action buttons lists every button in the tenant. Search for similar names; a copy such as "ApprovePO" and "Approve_PO" is a classic trap.</li>
<li><b>What is bound?</b> Open the view in designer mode → three dots next to the Pivot / View / Page / Workspace name → <b>Set Action Buttons</b>. Check which button is in the list, at every level. A global button also shows in the global toolbar.</li>
<li><b>Prove which version ran.</b> Change the opening comment, for example <code>/*ApprovePO v3 start*/</code>, save, reload, run, then search the LS logs (Debugging workspace → Logs → Live Server → Message) for "v3". If you only find "v2", the old config is still running.</li>
<li><b>Field changes:</b> if you added a field and use it in a rule, check the moustache uses the new <b>fieldName</b>, not the title. A wrong name gives "Encountered an unknown tag", which is not in the LS logs.</li>
<li><b>Order of rules:</b> if the button has JavaScript rules too, they always run before the IBPL rules (FAQ 3). An old JavaScript rule can change the result before your new IBPL runs.</li>
</ol>
<p><b>Fix</b></p>
<pre><code>/*ApprovePO v3 2026-12-31 start*/
... rules ...
/*ApprovePO v3 end*/</code></pre>
<p>Save, reload, run, confirm "v3" in the logs. Then tell users to reload their open pages.</p>
<p><b>Prevent it</b></p>
<ul>
<li>Version tag in the start and end comments of every button. The Guide recommends unique comments for exactly this: reading the logic and finding the rules in the logs.</li>
<li>Release note to users: "reload the page after [time]".</li>
<li>If the tenant manages config through projects, solutions and config blocks, make sure the change was made on the branch the tenant runs <em class="uv">(how button config moves through config blocks is not in the Action Button Guide, verify)</em>.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p>"Do you need a live server restart?" Not for a button change; the FAQ fix is a browser reload. A restart is needed for offline model changes such as creating a sequence in Manage Sequences. See also: t26-17.</p>`,
    tip: 'Give the version-tag-in-the-comment habit. It turns "I think it is the old config" into proof from the logs.'
  },

  't29-25': {
    s: 'The form waits for every data source query to return. So I open the LS logs, open the form, and see which select ran and how many rows it brought back. Usually it is one of three things: a list over a huge attribute that should be membersearch, a fact select that is not limited to the current version or a small scope, or a dependent field that loads on open instead of cascading. I test the query in Execute Query, shrink it, then retest the form.',
    a: `<p><b>What is happening</b></p>
<p>Data source field bindings run their select queries on the live server to fill the form. A slow query, or one that returns a huge list, holds the form open. The Guide names the big one: listing 10k+ members in a members or filter field can make the button very slow.</p>
<p><b>How to diagnose</b></p>
<ol>
<li>Debugging workspace → Logs → filter Live Server → play. Open the button form. The data source queries the form runs appear in the LS logs (Guide, Datasource Example 4).</li>
<li>For each field, note its source (members, filter, datasource) and its <b>select</b> setting. ALL pre-selects every row; NONE pre-selects nothing.</li>
<li>Copy each data source query to Debugging workspace → Execute Query → <b>Execute DataSource</b>. Time it and count the rows. One query will stand out.</li>
<li>Check that query's grain. A query that returns Item × Location × Month × Version rows, when the field only shows Item, is the usual culprit.</li>
<li>Check fields that read another field but have no CascadeFrom: they load on open instead of after the driver is picked.</li>
<li>Count data sources. Two fields reading the same query should share one data source (the Guide: one output with columns c1, c2 can feed fields f1, f2).</li>
</ol>
<p><b>Fix</b> (sample "before", then the Guide's patterns)</p>
<pre><code>/* before: every version, every location, every month */
select ([SCSItem].[Item] * [SCSLocation].[Location] * [Time].[FiscalMonth] *
        [Version].[Version Name] * {Measure.[Consensus Forecast]})
where {Measure.[Consensus Forecast]&gt;0};</code></pre>
<pre><code>/* after: Guide's fact select, Item grain, current working view only */
select ([SCSItem].[Item] * [Version].[Version Name].[CurrentWorkingView] *
        {Measure.[Consensus Forecast]}) where {Measure.[Consensus Forecast]&gt;0};</code></pre>
<p>If the field is just "pick any item" over a big attribute, switch the binding to <b>membersearch</b>. The query runs only after the user types at least 3 characters, filtered by the search:</p>
<pre><code>select (Item.[Planning Item].filter(#.Name contains "{{searchval}}"));</code></pre>
<p><code>searchval</code> is a reserved keyword the button fills with the typed text. To keep selected rows as the default and still search, use parentattributewithmembersearch or datasourcewithmembersearch.</p>
<p>For a members field you want to keep, restrict it with a FilterExpression such as a named set (<code>&amp;FG</code> in the Guide) or a member filter, for example only current and future months:</p>
<pre><code>select [Time].[FiscalMonth].filter(#.Key &gt;= &amp;CurrentMonth.element(0).Key);</code></pre>
<p>For a dependent field, set <b>CascadeFrom</b> so it only loads after the driving field has a value.</p>
<p><b>Prevent it</b></p>
<ul>
<li>Before release, open the form with the LS logs running and read every query it fires.</li>
<li>Default to membersearch for any attribute with thousands of members.</li>
<li>Every fact select gets a version filter and a where clause.</li>
<li>Set select to NONE where pre-selecting everything is not needed <em class="uv">(the Guide does not measure the cost of select ALL, verify)</em>.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p>"Would making the button Async help?" No. Async is about the rules after Submit: the user can close the form and gets a notification. The form-opening queries still have to run first <em class="uv">(inferred from the Guide's Async description, verify)</em>. See also: t26-08.</p>`,
    tip: 'Say "search first, then query" for membersearch, and "limit the version and the grain" for fact selects. Those two cover most slow forms.'
  },

  't29-26': {
    s: 'Success only means the IBPL ran without an error. I first find the generated IBPL in the LS logs. Then I check that the filter values are real member names and not display names, that the scope matches what the pivot shows, that the target cells exist, because a regular scope does not create intersections, and that the right-hand side is not null. Last, I check the pivot is looking at the same version and has been refreshed.',
    a: `<p><b>What is happening</b></p>
<p>An IBPL scope that matches zero cells, or writes null over null, runs "successfully". The button cannot tell you it did nothing.</p>
<p><b>How to diagnose</b></p>
<ol>
<li><b>Did my rule run at all?</b> Debugging workspace → Logs → filter Live Server → search the Message for the button's opening comment. No hit: wrong button, rules not saved, or old config (reload the view, see FAQ 9).</li>
<li><b>Read the generated scope.</b> Every <code>.Filter( #.Name == "...")</code> must hold a real member <b>name</b>. A data source field whose valueField is DisplayName passes, for example, "Jan-2019" where IBPL needs "M01-2019". The Guide: IBPL can use only the actual name. Fix: valueField = Name or Key, textField = DisplayName.</li>
<li><b>Count the cells.</b> Turn the generated scope into a select in Execute Query:
<pre><code>select ([SCSItem].[Item].Filter( #.Name == "7000") *
        [SCSLocation].[Location].Filter( #.Name == "Plant_7000") *
        [Time].[FiscalMonth] * [Version].[Version Name].[CurrentWorkingView] *
        {Measure.[Consensus Forecast], Measure.[Approved Consensus Forecast]});</code></pre>
No rows or all nulls on the right-hand side = nothing to write.</li>
<li><b>Do the target intersections exist?</b> The Quick Ref: a regular scope doesn't create intersections, except with coalesce. If the left-hand measure has an extra grain (the Guide's Approved PO has POID), the regular scope finds no cells. The Guide uses <b>evaluatemember scope</b> for that case; the Quick Ref names cartesian or evaluatemember for creating intersections.</li>
<li><b>Which branch ran?</b> With <code>{{#if X}} ... {{#else}} ... {{/if}}</code>, an empty field takes the else branch. Read which assignment is in the log.</li>
<li><b>Is the pivot looking at the same data?</b> The rule writes <code>&amp;CWV</code>; the pivot may be filtered to a scenario. Check the Version filter, and that the rows you look at are in the scope.</li>
<li><b>Refresh.</b> A Sync button refreshes the grids when it finishes. An Async button only sends a notification when done; until then, and until the grid is refreshed, you see old numbers.</li>
<li><b>JavaScript first.</b> If the button has JavaScript rules, they run before the IBPL (FAQ 3). Check they don't change the inputs.</li>
<li>If the measure is protected by a measure based lock rule or a data security rule, the write may be blocked <em class="uv">(how a button reports a lock is not in the source docs, verify)</em>.</li>
</ol>
<p><b>Fix</b> (the extra-grain case, Guide's Approve PO)</p>
<pre><code>evaluatemember scope: ( POID.POID{{#filter UniqueID}} * [SCSItem].[Item]{{#filter Itemlist}} *
  [SCSLocation].[Location]{{#filter Locationlist}} * [Time].[FiscalMonth]{{#filter Monthlist}} * &amp;CWV );
Measure.[Approved PO] = if (POID.#.Name == "{{UniqueID}}" ) then Measure.[System Recommended PO] ;
end scope;</code></pre>
<p><b>Prevent it</b></p>
<ul>
<li>End the rules with a check the developer can read in the logs, or add a select data source the planner sees in the form, so "0 rows" is visible <em class="uv">(pattern, not in the source docs, verify)</em>.</li>
<li>Always map valueField to Name or Key.</li>
<li>Know the grain of the left-hand measure before writing the scope.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p>"How do you tell 'no cells' from 'null input'?" The select in step 3 shows both: no rows means the scope is empty; rows with a null right-hand side means the copy wrote null. See also: t26-06, t26-13.</p>`,
    tip: 'Say "success means no error, not rows changed". Then go: logs, member names, intersections, version, refresh. That order sounds like experience.'
  },

  't29-27': {
    s: 'In the Debugging workspace, Logs view, filtered to Live Server. I search the Message for the unique comment at the top of the button\'s rules, and I read the "Query Received" line, which is the IBPL after the moustaches were filled in. To test it, I copy that generated text, not the template, into Execute Query in a dev tenant. I first turn the scope into a select to see what it would touch, then run the real statement.',
    a: `<p><b>Answer</b></p>
<p><b>Where the IBPL is:</b> Debugging workspace → <b>Logs</b> view → filter window → select <b>Live Server</b> → Apply → play. If the tenant has many logs, use the <b>Message</b> filter and search for the comment string at the start of the rules. That is why the Guide recommends unique comments at the start, the end and logical points of every button.</p>
<p>What you see (Guide, Datasource Example 4):</p>
<pre><code>Query Received: {818.28}: /*Data Source cascade*/
scope: ( [SCSItem].[Item].Filter( #.Name == "LPSFMSLB189790") * SCSLocation.Location *
Time.FiscalMonth * Version.[Version Name].Filter( #.Name == "Test12") );
Measure.[Approved Consensus Forecast]= Measure.[Consensus Forecast];
end scope;</code></pre>
<p>What the logs show and don't show:</p>
<ul>
<li>The generated rules, and the data source queries the form ran.</li>
<li>IBPL syntax errors, in red, with the server's message (for example <code>no viable alternative at input</code>).</li>
<li><b>Not</b> moustache errors such as "Encountered an unknown tag": they happen before any IBPL exists. No log line = look at the template and fieldNames.</li>
</ul>
<p><b>Testing in Execute Query</b> (Debugging workspace)</p>
<ol>
<li>Copy the generated text from the log, not the template. Execute Query does not know the moustaches.</li>
<li>Turn the scope into a select over the same members, plus the measures on both sides, to see the rows it would touch:
<pre><code>select ([SCSItem].[Item].Filter( #.Name == "LPSFMSLB189790") *
        [Version].[Version Name].Filter( #.Name == "Test12") *
        {Measure.[Consensus Forecast], Measure.[Approved Consensus Forecast]});</code></pre></li>
<li>Run the real statement only on a dev or test tenant. A scope in Execute Query writes data exactly as the button would.</li>
<li>Re-run the select to confirm the change.</li>
<li>For data source queries use <b>Execute DataSource</b>, not Execute. It shows the column headers you need for valueField and textField (Key, Name, DisplayName, or a measure name). The Quick Ref also says plain Execute returns member properties as JSON.</li>
</ol>
<p><b>Common mistakes</b></p>
<ul>
<li>Pasting the template with <code>{{#filter X}}</code> into Execute Query and wondering why it fails.</li>
<li>Testing a <code>NextLabel</code> data source by hand: each run increments the sequence, so test runs use up IDs <em class="uv">(gaps as a consequence: inferred from the Guide, verify)</em>.</li>
<li>No comment in the rules, so the run is impossible to find in a busy log.</li>
<li>Running a delete or purge "just to test" in production.</li>
</ul>
<p>The Execute Query screen also shows Execute Compact, CSV Download, Export to Excel and Active Queries buttons; the sources don't describe what Execute Compact and Active Queries do <em class="uv">(not in the source docs, verify)</em>.</p>
<p><b>Interviewer follow-up</b></p>
<p>"What if the error is in a data source?" The form usually fails before opening (for example Error Code 500 with the data source name). Run that query with Execute DataSource, with a real value in place of any moustache. See also: t26-01, t26-17.</p>`,
    tip: 'Stress "copy the generated query, not the template". It shows you know where the moustache step ends and IBPL begins.'
  },

  't29-28': {
    s: 'The Action Button Guide is explicit: Purge members takes an exclusive lock and is not recommended in production. So I take the purge out of the planner\'s button. The button keeps deletemember, which is a soft delete: the member is marked inactive and its fact data removed. The hard purge becomes a controlled admin step in an agreed maintenance window, scoped to the one level attribute, after checking there are no orphans.',
    a: `<p><b>What is happening</b></p>
<p>The Guide's delete examples end with <code>Purge members</code>. It also says Purge members acquires an <b>exclusive lock</b>, so it is not recommended in production systems. A planner clicked it at 10am, the lock held everyone else up until it finished.</p>
<p><b>How to diagnose</b></p>
<ol>
<li>LS logs (Debugging workspace → Logs → Live Server): find the button's comment, confirm the purge line and its start and end time.</li>
<li>Check which form was used: <code>Purge members();</code> (the Guide's multi-select example, no argument) or <code>Purge members(SCSItem.[Item]);</code> (single-select example, one level attribute).</li>
<li>Check who can click it. The Action Button Guide FAQ says access can't be controlled with user roles (UI or data security roles), only with IBPL select validations. The 840 course says restricting users or roles is possible. Check on the tenant; don't rely on it.</li>
</ol>
<p><b>Fix: the planner's button (soft delete only)</b></p>
<pre><code>/*DeleteLanes v2 start: soft delete only, purge runs in maintenance window*/
{{#each BODLane}}
deletemember([SCSActivity1].[Activity1]={,"{{this}}"}) cascade;
{{/each}}
/*DeleteLanes v2 end*/</code></pre>
<p>Generated for two sample lanes:</p>
<pre><code>deletemember([SCSActivity1].[Activity1]={,"LANE_FROM_PLANT_TO_DC_AIR"}) cascade;
deletemember([SCSActivity1].[Activity1]={,"LANE_FROM_PLANT_TO_DC_VESSEL"}) cascade;</code></pre>
<p>(The Guide prints the multi-select version as <code>); Cascade;</code>, with Cascade as a separate statement. The Quick Ref and the single-select example put it inside the statement, <code>) cascade;</code>, which is what I use.)</p>
<p>What soft delete does: deletemember sets the member's InActive property to true and removes its fact data. With cascade, children are marked for deletion and removed at the next purge.</p>
<p><b>Fix: the purge, as an admin step</b></p>
<pre><code>/* maintenance window [date/time], run by [admin role] */
select [SCSActivity1].[Activity1];        /* review what is inactive first */
purge members([SCSActivity1].[Activity1]);</code></pre>
<p>Run it from Execute Query or a separate admin-only button, in the agreed window <em class="uv">(scheduling method not in the source docs, verify)</em>. Naming the level attribute instead of <code>Purge members()</code> keeps the purge to what you meant <em class="uv">(whether it shortens the lock is not in the source docs, verify)</em>.</p>
<p><b>Prevent it</b></p>
<ul>
<li>No purge in any planner-facing button.</li>
<li>Making the button Async does not remove the lock. Async only frees the planner's screen <em class="uv">(inferred, verify)</em>.</li>
<li>Purge is permanent and not reversible (Quick Ref). Test cascade on dev first. Orphan members can cause strange calculation behaviour.</li>
<li>Purge can't hard delete a member that still has fact data in any Version, so archived versions can keep members alive. Expect that.</li>
<li>Bind the delete button only on the admin view, not globally, and add a select validation if your process needs a gate.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p>"Does soft delete hurt the planners in the meantime?" The member is inactive and its fact data is gone, so it should drop out of planning; it just still exists in master data until the purge <em class="uv">(how inactive members show in reports is not in the source docs, verify)</em>. See also: t26-10.</p>`,
    tip: 'Lead with "exclusive lock, not for production" from the Guide, then show the split: soft delete in the button, purge in a window.'
  },

  't29-29': {
    s: 'The Guide lists 21 supported bindings. Picklist and localpicklist for fixed lists. Filter and namedsetfilter reuse the view filter. Members for any members from the database, membersearch for big attributes. Datasource for any select output. Literal for free input. Then the widget-only parent family: parentAttribute, parentAttributeProperty, parentMeasure, parentTuple, parentEdgeProperty for graph data, and the "with" combinations that add more choices to the default. Five are not supported, including cascadedmembers.',
    a: `<p><b>Answer</b> (Action Button Guide, "List of Field Bindings supported in Kibo2")</p>
<table>
<tr><th>Binding</th><th>One line</th></tr>
<tr><td>picklist</td><td>Values from a picklist already defined in the tenant; updates to it flow to every button.</td></tr>
<tr><td>localpicklist</td><td>A list defined inside this button only (e.g. Yes, No); not reusable.</td></tr>
<tr><td>filter</td><td>Members from the bound view's filter; keeps the user's current filter selection.</td></tr>
<tr><td>namedsetfilter</td><td>Same as filter, for named sets.</td></tr>
<tr><td>members</td><td>Any members of a level attribute from the live server; default all, can be limited by a filter expression or named set.</td></tr>
<tr><td>membersearch</td><td>User types (min. 3 characters), then the select runs with <code>{{searchval}}</code>; for 10k+ members.</td></tr>
<tr><td>datasource</td><td>Output of any IBPL select defined in the button; valueField / textField; can cascade from one field.</td></tr>
<tr><td>datasourcewithfilter</td><td>Default from the data source; user can add from the view filter.</td></tr>
<tr><td>datasourcewithmember</td><td>Default from the data source; change it using members.</td></tr>
<tr><td>datasourcewithmembersearch</td><td>Default from the data source; change it using member search.</td></tr>
<tr><td>literal</td><td>Free text, number, date-time or boolean typed by the user.</td></tr>
<tr><td>parentAttribute</td><td>Members from the selected pivot rows. Widget button only.</td></tr>
<tr><td>parentAttributeProperty</td><td>A property (Key or user-defined) of the selected members. Widget only.</td></tr>
<tr><td>parentMeasure</td><td>Measure values from the selected rows. Widget only.</td></tr>
<tr><td>parentAttributeWithMember</td><td>Default = selected rows, plus other members (like members).</td></tr>
<tr><td>parentAttributeWithFilter</td><td>Default = selected rows, plus members from the view filter.</td></tr>
<tr><td>parentAttributeWithDataSource</td><td>Default = selected rows, plus the data source output.</td></tr>
<tr><td>parentMeasureWithDataSource</td><td>Measure values from selected rows, plus the data source output.</td></tr>
<tr><td>parentattributewithmembersearch</td><td>Default = selected rows; search for more.</td></tr>
<tr><td>parentEdgeProperty</td><td>Default from selected rows of a pivot showing graph data (parentAttribute won't work there).</td></tr>
<tr><td>parentTuple</td><td>Several attributes from different dimensions as one exact row combination; used with <code>{{#each}}</code> and <code>{{#entity}}</code>.</td></tr>
</table>
<p><b>Not supported:</b> remotefilter, parent, cascadedmembers, parentattributewithcascadedmembers, datasourcewithcascadedmembers.</p>
<p>That is 21 supported and 5 not supported.</p>
<p><b>Example: how I pick in one breath</b> (the Guide's flow chart)</p>
<pre><code>Free input?                 -&gt; literal
Fixed values I define?      -&gt; localpicklist
Tenant picklist?            -&gt; picklist
Member data?                -&gt; members / membersearch / filter / datasource /
                               parentAttribute / parentAttributeProperty
Fact data?                  -&gt; datasource / parentMeasure / parentEdgeProperty</code></pre>
<p><b>Common mistakes</b></p>
<ul>
<li>Using any parent* binding in a Rule-type button. It won't work; it needs a Widget button.</li>
<li>Members on a 50,000-member attribute instead of membersearch.</li>
<li>Leaving selectionType blank (= multiple) and then using <code>{{X}}</code>.</li>
<li>Expecting valueField / textField on anything but a data source. The Guide says it is only available in data source.</li>
<li>Trying to cascade from a literal, or from more than one field.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p>"Which ones have you used most?" A credible answer: filter (best UX when the view already has the filter), datasource (cascades and fact-based lists), parentAttribute / parentTuple (row actions), literal (user values), membersearch (big item lists). See also: t26-03, t26-05.</p>`,
    tip: 'Group them instead of reciting: fixed lists, view filter, database, data source, free input, parent family, with-combinations. Five groups are easy to remember under pressure.'
  },

  't29-30': {
    s: 'At [client], planners released system recommended POs from a pivot. I built an Approve PO widget button: the selected row gives Item, Location and Month through parentAttribute; data sources give a new PO number from a sequence, the current user and the time; the rules create the PO member, stamp who and when as properties, and copy System Recommended PO into Approved PO for that new PO with an evaluatemember scope. The issues I hit were the extra grain, the redo-log advice on currentuser and now, and a cross product when several rows were ticked.',
    a: `<p><b>Situation</b></p>
<p>"At [client / project], in [year], the supply team reviewed system recommended POs in a pivot at Item × Location × FiscalMonth. Approval was done offline in [spreadsheet / email], so we had no record of who approved what, and no unique PO number to send to the [ERP system]. I was asked to make approval a one-click action inside o9 with a full audit trail."</p>
<p><b>Design</b></p>
<ul>
<li>"The approved quantity needed its own identity, so I added a <b>POID</b> dimension with properties <b>PO Created By</b> and <b>PO Creation Time</b>, and an <b>Approved PO</b> measure at Item × Location × FiscalMonth × POID."</li>
<li>"A <b>sequence</b> gives every approval a unique number."</li>
<li>"A <b>Widget</b> button, because it reads the planner's selected row. A Rule button can't use parent bindings."</li>
<li>"Who and when come from <b>data sources</b>, not from functions inside the rules. The Action Button Guide recommends that, because currentuser() and now() inside rules can cause issues when the redo logs are replayed."</li>
</ul>
<p><b>Configuration</b></p>
<p>"Sequence: Models (offline) → Manage Sequences → Add new record, name <code>SystemRequestID</code>, minimum [10000], increment 1, prefix <code>ID - </code>. It's an offline change, so I agreed a window to save and restart the live server, then tested <code>select NextLabel([SystemRequestID]);</code>."</p>
<pre><code>Button  ApprovePO  type Widget, Sync
Fields
  Itemlist      parentAttribute  SCSItem / Item, Property Name, selectionType single
  Locationlist  parentAttribute  SCSLocation / Location, single
  Monthlist     parentAttribute  Time / FiscalMonth, single
  UniqueID      datasource  key DSID           valueField result  textField result  select ALL, single
  User          datasource  key DSCurrentUser  valueField Name    textField Name    select ALL, single
  CurrentTime   datasource  key DSTime         valueField result  textField result  select ALL, single
DataSources
  DSID           select NextLabel([SystemRequestID]);
  DSCurrentUser  select currentuser();
  DSTime         Select tostring( now() ) ;</code></pre>
<p>Rules (RuleOptions → IBPLRules):</p>
<pre><code>/*ApprovePO v1 start: create PO member*/
createmember(POID.[POID]={,"{{UniqueID}}"} );
/*stamp who and when*/
UPDATEMEMBER([POID].[POID]={,"{{UniqueID}}"}, [POID].[PO Created By]={"{{User}}",});
UPDATEMEMBER([POID].[POID]={,"{{UniqueID}}"}, [POID].[PO Creation Time]={"{{CurrentTime}}",});
/*copy recommended to approved for this PO only*/
evaluatemember scope: ( POID.POID{{#filter UniqueID}} * [SCSItem].[Item]{{#filter Itemlist}} *
  [SCSLocation].[Location]{{#filter Locationlist}} * [Time].[FiscalMonth]{{#filter Monthlist}} * &amp;CWV );
Measure.[Approved PO] = if (POID.#.Name == "{{UniqueID}}" ) then Measure.[System Recommended PO] ;
end scope;
/*ApprovePO v1 end*/</code></pre>
<p>"Then I bound it to the PO pivot: designer mode → three dots on the pivot → Set Action Buttons → + → ApprovePO → Save."</p>
<p><b>Generated IBPL</b> (from the LS logs, sample row)</p>
<pre><code>createmember(POID.[POID]={,"ID - 10012"} );
UPDATEMEMBER([POID].[POID]={,"ID - 10012"}, [POID].[PO Created By]={"[user email]",});
UPDATEMEMBER([POID].[POID]={,"ID - 10012"}, [POID].[PO Creation Time]={"3/29/2020 10:36:51 AM",});
evaluatemember scope: ( POID.POID.Filter( #.Name == "ID - 10012") *
  [SCSItem].[Item].Filter( #.Name == "LPSFMSLB323670") *
  [SCSLocation].[Location].Filter( #.Name == "TR-ANDRA PRADESH") *
  [Time].[FiscalMonth].Filter( #.Name == "M01-2019") * &amp;CWV ) ;
Measure.[Approved PO] = if (POID.#.Name == "ID - 10012" ) then Measure.[System Recommended PO] ;
end scope;</code></pre>
<p><b>Issues I hit</b></p>
<ol>
<li><b>Nothing was written.</b> "My first version used a regular scope. It ran with success and changed nothing: Approved PO has the extra POID grain, and a regular scope doesn't create intersections. The Guide's answer is evaluatemember scope, with the POID name in the if condition."</li>
<li><b>Functions in rules.</b> "I first had currentuser() and now() directly in the UPDATEMEMBER lines. I moved them to data sources, as the Guide recommends, because of redo-log replay."</li>
<li><b>Several rows ticked.</b> "Planners ticked two rows. parentAttribute sends one list per attribute, so the scope covered every Item × Location combination, and one PO number covered both rows. I set all three row fields to single select, so it is one PO per click. If the business needs bulk approval, I would look at parentTuple with {{#each}}; but one NextLabel data source gives one number per form, so each row would need its own number. I would design and test that separately." <em class="uv">(bulk version is not covered by the Guide, verify)</em></li>
<li><b>Blank selectionType.</b> "On CurrentTime I left selectionType blank. Blank means multiple, and {{CurrentTime}} came out as System.Object[]. Setting it to single fixed it."</li>
<li><b>Old behaviour after a fix.</b> "Planners still had the page open with the old config. A browser reload fixed it. Since then every button has a version tag in its first comment, so I can prove in the LS logs which version ran."</li>
<li><b>Time zone.</b> "now() returns GMT. We documented that the creation time is GMT [or converted it in reporting]." <em class="uv">(the handling is a placeholder, verify)</em></li>
<li><b>Gaps in PO numbers.</b> "Every test of the DSID query used a number, so IDs are unique but not continuous. We agreed with [the ERP team] that unique is the requirement." <em class="uv">(inferred from how NextLabel increments, verify)</em></li>
</ol>
<p><b>Result</b></p>
<p>"Approval went from [offline process] to one click. Each approved PO has its own ID, approver and timestamp in o9, [N] POs a week went through it, and [the ERP integration] picks up Approved PO by POID. Audit questions are answered from the POID properties instead of email." <em class="uv">(numbers and outcome are placeholders)</em></p>
<p><b>Interviewer follow-up</b></p>
<p>"Why a sequence and not a measure counter?" Live server sequences hand out the next number on every NextLabel select, so two planners clicking at once don't build the number themselves from a stored value <em class="uv">(concurrency behaviour not stated in the source docs, verify)</em>. "Why evaluatemember?" The left-hand measure has a grain (POID) that the right-hand one doesn't, and the if condition uses that grain's name. See also: t26-13.</p>`,
    tip: 'Keep the story to situation, design, config, generated IBPL, issues, result, and replace every bracket with your own facts. The issues section is what makes it believable.'
  }
});
