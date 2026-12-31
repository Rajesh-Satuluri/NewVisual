window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* batch 6: t29-11..20 */

  't29-11': {
    s: 'A namedsetfilter field works like a filter field, but it carries the named set the planner picked in the view filter instead of a list of members. The Guide only defines it and gives no rule example, so before I write the rule I run the button with a comment that prints the field and read the generated IBPL in the Live Server logs. If I need it to be safe on day one, I use one of the documented builds: put the named set straight into the scope, for example ampersand FG times location times month times CWV, or use a members field with FilterExpression set to that named set and select ALL, then apply it with #filter. In every version the scope only updates rows that already exist.',
    a: `<p><b>Requirement</b></p>
<p>The planner's view has an Item filter that offers named sets. Sample: <code>&amp;FG</code>, which is the Guide's own example of a named set ("all Finished Goods"). The button copies Consensus Forecast into Approved Consensus Forecast for every item in the chosen set, in the current working view, for all locations and months.</p>
<p>What the sources give: the Action Button Guide's binding list (p12) says namedsetfilter lets you pick named sets from the filter of the view the button is bound to. It lists the same named sets as that filter and keeps the planner's view selection when the form opens. The listed alternative is localpicklist. There is no config screenshot, rule or generated IBPL for it. A named set is a member-set variable that is global and dynamic: it re-evaluates when master data changes (840 Mod11 p3). So I give three builds: the binding the question asks for, and two documented fallbacks.</p>
<p><b>The configuration</b></p>
<p>Build A, namedsetfilter. These settings copy the filter binding's screenshot (Guide p39). The Guide shows no fields that are specific to namedsetfilter <em class="uv">(not in the source docs, verify)</em>:</p>
<pre><code>fieldName      ItemSet
title          Item group
type           picklistDropdown
selectionType  single          (one named set; plain {{ItemSet}} needs single)
source         namedsetfilter
DimensionName  SCSItem
LevelAttributeName  Item</code></pre>
<p>Build B, members with a named-set filter (documented, Guide p20-21):</p>
<pre><code>fieldName      Itemlist
title          Items in group
type           picklistDropdown
selectionType  multiple
select         ALL             (every member of the set ticked by default)
source         members
DimensionName  SCSItem
LevelAttributeName  Item
FilterExpression    &amp;FG</code></pre>
<p>Build C: no field at all. The named set goes straight into the rule.</p>
<p><b>The rule (IBPL template)</b></p>
<p>Build A, step 1, a probe. Moustaches are text templating, so I expect a moustache inside a comment to be replaced too. The comment then shows me in the LS logs what the field produces <em class="uv">(not in the source docs, verify)</em>:</p>
<pre><code>/*NSF_PROBE ItemSet=[{{ItemSet}}]*/</code></pre>
<p>Step 2. If the log shows the bare set name, for example <code>FG</code>, I prefix the ampersand myself <em class="uv">(not in the source docs, verify)</em>:</p>
<pre><code>/*ApproveBySet start*/
scope: ( &amp;{{ItemSet}} * [SCSLocation].[Location] * [Time].[FiscalMonth] * &amp;CWV );
Measure.[Approved Consensus Forecast] = Measure.[Consensus Forecast];
end scope;
/*ApproveBySet end*/</code></pre>
<p>Build B, the Guide's members pattern:</p>
<pre><code>scope: ( [SCSItem].[Item]{{#filter Itemlist}} * [SCSLocation].[Location] * [Time].[FiscalMonth] * &amp;CWV );
Measure.[Approved Consensus Forecast] = Measure.[Consensus Forecast];
end scope;</code></pre>
<p>Build C, named set fixed in the rule. The course writes scopes on named sets this way (<code>&amp;CWV * &amp;AllAccounts * &amp;AllProducts * &amp;PlanningQuarters</code>, 840 Mod13). It also appends <code>{{#filter}}</code> to a named set (<code>&amp;PlanningQuarters{{#filter QName}}</code>, 840 Mod13 p22), so the planner can still narrow the set:</p>
<pre><code>scope: ( &amp;FG{{#filter Itemlist}} * [SCSLocation].[Location] * [Time].[FiscalMonth] * &amp;CWV );
Measure.[Approved Consensus Forecast] = Measure.[Consensus Forecast];
end scope;</code></pre>
<p><b>What gets generated</b></p>
<p>Sample data: the set FG holds items 3500 and 7000.</p>
<table>
<tr><th>Build</th><th>Generated scope line</th></tr>
<tr><td>A (if the field gives <code>FG</code>)</td><td><code>scope: ( &amp;FG * [SCSLocation].[Location] * [Time].[FiscalMonth] * &amp;CWV );</code> <em class="uv">(not in the source docs, verify)</em></td></tr>
<tr><td>B, as the Guide illustrates it</td><td><code>scope: ( [SCSItem].[Item].filter(#.Name in {"3500" , "7000" }) * ...</code></td></tr>
<tr><td>B, as the LS logs print it</td><td><code>scope: ( [SCSItem].[Item].Filter(#.Name in {[3500],[7000]}) * ...</code></td></tr>
<tr><td>C, planner keeps both ticked</td><td><code>scope: ( &amp;FG.Filter(#.Name in {[3500],[7000]}) * ...</code></td></tr>
</table>
<p><b>Edge cases</b></p>
<ul>
<li><b>No new rows.</b> A regular scope "doesn't create intersections except when using coalesce" (Quick Ref p6). An item in the set with no Consensus Forecast row gets nothing.</li>
<li><b>Membership is decided at run time.</b> Named sets are dynamic, so the same click a week later can hit different items. Build B is different: its list is taken when the form opens, and the planner sees exactly what will run.</li>
<li><b>Big sets.</b> With Build B and select ALL on thousands of items, the whole list goes into <code>.Filter(#.Name in {...})</code>. Builds A and C pass only the set name. That should be lighter, but the sources say nothing about performance here <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Level.</b> The set must hold members of the level in the scope (Item here). A set of brands in the Item position will not do what you want <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Several sets picked.</b> <code>&amp;{{ItemSet}}</code> needs single select. A multi-select field in plain <code>{{X}}</code> produces System.Object[] (Guide FAQ 11).</li>
<li><b>Wrong set name.</b> The scope fails on the live server and shows as a red error in the LS logs, like any other IBPL error (Guide p68-69).</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<ul>
<li><i>Why not a plain filter binding?</i> A filter binding carries the members the planner ticked. A namedsetfilter carries the set itself, which is what you want when the business defines the group ("finished goods", "A-class") and it changes over time.</li>
<li><i>How do you prove what ran?</i> Put unique comments at the start and end of the rule. Then open Debugging workspace → Logs view → Live Server and search the Message for the comment (Guide p6-11).</li>
<li>See also: t26-05 (Members vs Filter vs DataSource).</li>
</ul>`,
    tip: 'Say plainly that the Guide only defines namedsetfilter, then show how you would prove its output in the LS logs and name a documented fallback. That reads as hands-on experience, not guessing.'
  },

  't29-12': {
    s: 'Four fields. Brand is a members field on Item Brand with single select, so the planner picks an existing parent from a dropdown. The new SKU name is a literal, and the extra attributes are literals or a local picklist. Rule block one is createmember with an empty key, the new SKU name and the brand. Rule block two is updatemember on that same SKU, where each property value goes in the first position of the curly brackets. I always set selectionType to single, because plain moustaches break with multi select, and I check that the users have write access to the dimension.',
    a: `<p><b>Requirement</b></p>
<p>On an Item master data report, a planner creates a new SKU, picks its Brand from the brands that already exist, and sets a few attributes in the same form. The model is the Quick Ref's Item dimension: <code>[Item].[Brand]</code> is the parent of <code>[Item].[SKU]</code>. The two properties, PackSize and LaunchStatus, are a <b>sample model</b>. The sources do not define them.</p>
<p><b>The configuration</b></p>
<p>Options tab: Type Rule, not Global, Sync (two quick member commands), bound to the Item master data report with Set Action Buttons. The course builds its "Add New Product" button the same way on a Master Data widget (840 Mod13 p9-11).</p>
<pre><code>Field 1  (members: existing brands)
  fieldName       Brand
  title           Brand
  type            picklistDropdown
  selectionType   single
  select          NONE           (force a conscious choice)
  Clear search    checked
  source          members
  DimensionName   Item
  LevelAttributeName  Brand

Field 2  (literal: the new member name)
  fieldName       NewSKU
  title           New SKU name
  type            string
  selectionType   single
  source          literal

Field 3  (literal: a property, sample)
  fieldName       PackSize
  title           Pack size
  type            string
  selectionType   single
  source          literal

Field 4  (localpicklist: a property with fixed values, sample)
  fieldName       Status
  title           Launch status
  selectionType   single
  source          localpicklist   values: Active, Planned</code></pre>
<p>The members and literal settings match the course and the Guide (840 Mod13 p9-10, Guide p20-21 and p43). The Guide only defines localpicklist ("Ex: Yes, No") and shows no form for it, so the Field 4 settings are my assumption <em class="uv">(not in the source docs, verify)</em>.</p>
<p><b>The rule (IBPL template)</b></p>
<p>I use two rule blocks, the same split as the Guide's Approve PO button (create the member first, then update its properties, Guide p99):</p>
<pre><code>Rule block 1:
/*CreateSKU start*/
createmember([Item].[SKU] = {, "{{NewSKU}}"}, [Item].[Brand] = {, "{{Brand}}"});

Rule block 2:
/*CreateSKU properties*/
updatemember([Item].[SKU] = {, "{{NewSKU}}"},
             [Item].[PackSize] = {"{{PackSize}}",},
             [Item].[LaunchStatus] = {"{{Status}}",});
/*CreateSKU end*/</code></pre>
<p>Two position rules from the Quick Ref (p16):</p>
<ul>
<li>createmember: <code>{key, name}</code>. The first slot is empty, so the key is generated from the level attribute's configuration.</li>
<li>updatemember on a property: the value goes in the <b>first</b> slot, <code>{"value",}</code>. You can update one property or several in the same command.</li>
</ul>
<p><b>What gets generated</b></p>
<p>The planner picks Brand Liril and types "Liril Strong - 100" (the Quick Ref's own example member), pack size "100 g" and status Active (sample data):</p>
<pre><code>/*CreateSKU start*/
createmember([Item].[SKU] = {, "Liril Strong - 100"}, [Item].[Brand] = {, "Liril"});
/*CreateSKU properties*/
updatemember([Item].[SKU] = {, "Liril Strong - 100"},
             [Item].[PackSize] = {"100 g",},
             [Item].[LaunchStatus] = {"Active",});
/*CreateSKU end*/</code></pre>
<p>Check (Quick Ref p16): <code>select ([Item].[Brand] * [Item].[SKU].[Liril Strong - 100]) limit 5;</code> returns 0 rows before and 1 row after. For the properties, use <code>include memberproperties</code> and run it with <b>Execute DataSource</b>, because plain Execute returns the properties as JSON (Quick Ref p10-11, p16).</p>
<p><b>Edge cases</b></p>
<ul>
<li><b>Parent must exist.</b> "Liril should exist as a member of Brand level attribute for this to work" (Quick Ref p16). The members dropdown guarantees that. If the hierarchy has more levels, the Quick Ref says to create members "along with their ancestors". The course's Add New Product passes all three levels: All Products, Product Category and Product Name.</li>
<li><b>Single select everywhere.</b> Plain <code>{{X}}</code> is for one member at a time (Guide p76). A blank selectionType means multiple, and that produces System.Object[] (FAQ 11).</li>
<li><b>Duplicate name.</b> The sources do not say what createmember does when the SKU already exists <em class="uv">(not in the source docs, verify)</em>. Config cannot check this: if/else on specific values and validations need JavaScript (FAQ 12-14).</li>
<li><b>Empty name.</b> Literal fields have no required-field validation in config (FAQ 13-14). I wrap block 1 in <code>{{#if NewSKU}} ... {{#else}} ... {{/if}}</code> so an empty name does not create a member. The else branch needs a harmless statement, and an empty else is not shown in the Guide <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Quotes in the typed text.</b> A double quote in the name would break the string in the generated IBPL <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Rule order.</b> Block 2 needs the member from block 1. The Guide's PO example relies on the blocks running in order, but it never states that the order is guaranteed <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Permissions.</b> A user without admin rights needs write access to the dimension or level attribute. The Quick Ref shows it for exactly this case, members added "through action button": <code>grant write access write_attribute_access to roles [Role2] for levelattribute Product.[SubCategory];</code> followed by <code>resetaccesscontrol;</code> (p99-101, p92).</li>
<li><b>No fact rows yet.</b> The new SKU has no intersections. Forecast rows come from a cartesian or evaluatemember scope, or from a load (Quick Ref p6, p19-21).</li>
<li><b>Who owns master data.</b> If an Int3 pipeline loads Item master from the ERP, the next load may conflict with SKUs created in the UI. Agree which system owns the item <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<ul>
<li><i>The SKU code must be generated, not typed.</i> Use a Manage Sequences entry and a data source <code>select NextLabel([SystemRequestID]);</code> feeding a datasource field, as in the Guide's PO example (p91-100).</li>
<li><i>Show only active brands.</i> Soft-deleted members carry <code>Brand$InActive</code> = true (Quick Ref p10, p17). Replace the members field with a datasource field whose query excludes them <em class="uv">(not in the source docs, verify)</em>.</li>
<li>See also: t26-11 (createmember with members + literal), t26-13 (unique IDs).</li>
</ul>`,
    tip: 'Mention the two key positions: createmember takes an empty key slot and then the name, while updatemember on a property takes the value first. Getting that right without notes shows you have actually written these commands.'
  },

  't29-13': {
    s: 'The command is updatemember with the child member by name and the new parent level by name: Location Happy Land, LocationGroup Rhode Island. In a button, the child comes from a parentAttribute field and the new parent from a members field, both single select. Before running it I check that the new parent exists and is not soft deleted, that the child is active, which system owns the hierarchy, because an Int3 master load can put the old parent back, and what changes downstream: aggregates, dynamic named sets and data security rules based on relatedmembers. For several members I loop with #each, one updatemember per member.',
    a: `<p><b>Requirement</b></p>
<p>The Quick Ref's example: Happy Land sits under Connecticut, and because of sourcing rules it must move under Rhode Island (p17). The planner ticks the location in a pivot, picks the new group and clicks the button.</p>
<p><b>The configuration</b></p>
<p>Widget type, because the child comes from the pivot (Guide FAQ 1):</p>
<pre><code>Field 1 (parentAttribute: the member to move)
  fieldName       Location
  selectionType   single
  source          parentAttribute
  DimensionName   SCSLocation
  LevelAttributeName  Location     (must be on the pivot)
  Property        Name

Field 2 (members: the new parent)
  fieldName       NewGroup
  type            picklistDropdown
  selectionType   single
  select          NONE
  source          members
  DimensionName   SCSLocation
  LevelAttributeName  LocationGroup</code></pre>
<p><b>The rule (IBPL template)</b></p>
<pre><code>/*MoveLocation start*/
updatemember([SCSLocation].[Location]={, "{{Location}}"},
             [SCSLocation].[LocationGroup]={, "{{NewGroup}}"});
/*MoveLocation end*/</code></pre>
<p>For several locations at once, IBPL changes one member per command, so loop (Guide p76, FAQ 8):</p>
<pre><code>{{#each Location}}
updatemember([SCSLocation].[Location]={, "{{this}}"}, [SCSLocation].[LocationGroup]={, "{{NewGroup}}"});
{{/each}}</code></pre>
<p><b>What gets generated</b></p>
<pre><code>/*MoveLocation start*/
updatemember([SCSLocation].[Location]={, "Happy Land"},
             [SCSLocation].[LocationGroup]={, "Rhode Island"});
/*MoveLocation end*/</code></pre>
<p>Check: <code>select ([SCSLocation].[Location] * [SCSLocation].[LocationGroup]);</code> now returns Happy Land / Rhode Island (Quick Ref p17).</p>
<p><b>What to check first</b></p>
<ol>
<li><b>The new parent exists and is active.</b> Run <code>select [SCSLocation].[LocationGroup].[Rhode Island];</code> and look at <code>LocationGroup$InActive</code>. "true" means the group was soft deleted (Quick Ref p10, p17). Don't move a member under a group that is waiting to be purged. Whether the members dropdown also lists inactive members is not stated <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>The child exists and is active,</b> checked the same way on <code>[SCSLocation].[Location]</code>.</li>
<li><b>Syntax position.</b> For a parent, the name goes in the second slot: <code>{, "Rhode Island"}</code>. For a property, the value goes in the first slot: <code>{"74871",}</code> (Quick Ref p16-17). Mixing them up is the most common slip.</li>
<li><b>Who owns the hierarchy.</b> If an Int3 pipeline loads Location master data from a source system, the next load may put the old parent back. Make the change in the source, or agree that the UI owns this attribute <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Downstream effects.</b>
<ul>
<li>Totals at LocationGroup level change for both the old and the new group. I would expect facts stored at Location level to move with the member, and values stored only at group level not to move <em class="uv">(not in the source docs, verify)</em>.</li>
<li>Named sets are dynamic and re-evaluate when member attributes change (840 Mod11 p3). Any set defined through the group changes membership.</li>
<li>Data security rules written with <code>relatedmembers(...)</code> of the group now grant or deny access to Happy Land differently (Quick Ref p97-99).</li>
</ul></li>
<li><b>Parallel hierarchies.</b> If Location also rolls up through another path, check that path. The Quick Ref's parallel-hierarchy example shows how a rule can pick up an unexpected second parent (p98-99).</li>
<li><b>Permissions.</b> Users need write access to the level attribute, for example <code>grant write access ... for levelattribute ...</code> then <code>resetaccesscontrol;</code> (Quick Ref p92, p100-101).</li>
<li><b>Timing.</b> Master data is not grained by Version the way measures are, so the move shows in every version at once, scenarios included <em class="uv">(not in the source docs, verify)</em>. Run it outside planning cut-offs.</li>
</ol>
<p><b>Edge cases</b></p>
<ul>
<li>Multi-select field in plain <code>{{Location}}</code>: System.Object[] (FAQ 11). Set single, or use <code>{{#each}}</code>.</li>
<li>Works for one member but fails for many: the wrong moustache, use <code>{{#each}}</code> (FAQ 8).</li>
<li>If config changes seem to have no effect, reload the browser on the bound view (FAQ 9).</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<ul>
<li><i>How is this different from deleting and recreating the member?</i> Deletemember soft deletes the member and removes its fact data (Guide p84). Recreating it would lose history. Updatemember keeps the member and only changes its parent.</li>
<li>See also: t26-11 (createmember) and t26-10 (deletemember, purge).</li>
</ul>`,
    tip: 'Answer the "what must you check" part first: parent active, who owns the hierarchy, and downstream effects. Then show the one-line updatemember. Interviewers listen for the impact analysis more than the syntax.'
  },

  't29-14': {
    s: 'With two parentAttribute fields, Item and Location, the button builds a filter on each and multiplies them, so two ticked rows become four combinations. The Guide says there is no way to avoid that with parentAttribute. The fix is a parentTuple field: a TuplesList with one key per attribute, Item, Location and also FiscalMonth if the rows differ by month. The rule is #each over the tuple, with #entity for each key inside the scope. The button then runs one scope per ticked row, so only the exact pairs are approved. Each row is a separate scope, so for hundreds of rows I make the button Async.',
    a: `<p><b>Requirement</b></p>
<p>Planner's complaint: "I ticked Item1-Loc1 and Item2-Loc2 and clicked Approve, but Item1-Loc2 and Item2-Loc1 were approved too." The button must copy Consensus Forecast into Approved Consensus Forecast for exactly the ticked Item–Location (–Month) rows.</p>
<p><b>Why the current button does this</b></p>
<p>Two parentAttribute fields each become a member filter, and the scope multiplies them. The Guide's own generated query (p33):</p>
<pre><code>scope: ( SCSItem.Item.Filter(#.Name in {[LPSFMSLB165323],[LPSFMSLB189790]}) *
SCSLocation.Location.Filter(#.Name in {[TR-TAMIL NADU],[TR-KARNATAKA]}) *
Time.FiscalMonth * Version.[Version Name].[CurrentWorkingView] );</code></pre>
<p>2 items × 2 locations = 4 combinations. The Guide says that with parentAttribute "there is no way to avoid this" (p37). parentTuple was created for this case (p63).</p>
<p><b>The configuration</b></p>
<p>The settings below follow the Guide's screenshots (p64-65). I added a Month key, because the Guide's example puts month in a separate <code>{{#filter Month}}</code>. If the ticked rows are in different months, that separate filter would bring the cross-product back on the time axis. The Guide says you can add "as many TupleList members as they want" (p64).</p>
<pre><code>fieldName      Pairs
title          Combination
type           picklistDropdown
select         ALL
Clear search   checked
source         parentTuple
TuplesList:
  Key Item      LevelAttribute: DimensionName SCSItem,     AttributeName Item,        textField Name, tuplesource LevelAttribute
  Key Location  LevelAttribute: DimensionName SCSLocation, AttributeName Location,    textField Name, tuplesource LevelAttribute
  Key Month     LevelAttribute: DimensionName Time,        AttributeName FiscalMonth, textField Name, tuplesource LevelAttribute</code></pre>
<p>Options: Type <b>Widget</b> (it reads pivot context), bound to the pivot. Every key must be unique, and every attribute must be on the pivot rows.</p>
<p><b>The rule (IBPL template)</b></p>
<pre><code>/*ApprovePairs start*/
{{#each Pairs}}
scope: ( {{#entity Item}} * {{#entity Location}} * {{#entity Month}} * &amp;CWV );
Measure.[Approved Consensus Forecast] = Measure.[Consensus Forecast];
end scope;
{{/each}}
/*ApprovePairs end*/</code></pre>
<p><code>{{#each Pairs}}</code> loops over the ticked rows. <code>{{#entity Key}}</code> becomes that row's member for the key (Guide p65-66, Moustache 7 p78).</p>
<p><b>What gets generated</b></p>
<p>Two ticked rows (the Guide's members, month M01-2019). The Guide's log prints Item and Location in this member form (p66). FiscalMonth as an entity is my extension, written in the same form <em class="uv">(not in the source docs, verify)</em>.</p>
<pre><code>/*ApprovePairs start*/
scope: ( [SCSItem].[Item].[LPSFMSLB323670] * [SCSLocation].[Location].[TR-ANDRA PRADESH] *
         [Time].[FiscalMonth].[M01-2019] * &amp;CWV );
Measure.[Approved Consensus Forecast] = Measure.[Consensus Forecast];
end scope;
scope: ( [SCSItem].[Item].[LPSFMSLB755976] * [SCSLocation].[Location].[TR-PUNJAB] *
         [Time].[FiscalMonth].[M01-2019] * &amp;CWV );
Measure.[Approved Consensus Forecast] = Measure.[Consensus Forecast];
end scope;
/*ApprovePairs end*/</code></pre>
<p>Two scopes, two rows approved, not four. The form's Combination field lists each ticked row as comma-separated members (p66).</p>
<p><b>Edge cases</b></p>
<ul>
<li><b>Cost per row.</b> The button "will pick the 1st combination, run the rule and incremental plan associated to it", then the next (p66). 300 ticked rows means 300 scopes. Make it <b>Async</b>, which the Guide recommends for long runs (p5).</li>
<li><b>Attribute not on the pivot.</b> The key has nothing to read. Like parentAttribute, the level attribute must be in the grid when the button runs (p33-37). What exactly happens then is not described <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Hidden attribute.</b> For parentMeasure, the FAQ says hidden columns still work (FAQ 15). I would test the same for tuple keys <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Comments.</b> Put the start and end comments outside <code>{{#each}}</code>. A comment inside the loop is repeated once per row in the logs.</li>
<li><b>Rule button.</b> Parent-type bindings in a Rule button don't work, and a Widget button can't be bound to a view, page or workspace (FAQ 1).</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<ul>
<li><i>Can it run as one scope instead of a loop?</i> Not with the documented moustaches. The tuple loop is the Guide's answer to the cross-product.</li>
<li><i>How do you prove it?</i> Open the LS logs, search for <code>ApprovePairs start</code> and count the scopes. There should be one per ticked row.</li>
<li>See also: t26-16 (pivot requirements for Widget buttons), t24-10 (#each with #entity).</li>
</ul>`,
    tip: 'Draw the 2 by 2 grid out loud: two ticked rows, four approved cells. Then say "parentTuple, #each, #entity, one scope per row". Adding month as a third key is the detail that shows you have been burned by this before.'
  },

  't29-15': {
    s: 'Navigation is set up in the Navigation tab. Tick Navigate To and choose the target workspace, page and view. Tick DataSource For Filter and write an IBPL select that uses the button fields with #filter. Then add a Field Bindings For Filter entry with source datasource, valueField set to the column to pass, and the target dimension and level attribute. Several values get through because each step handles a list. The parentAttribute fields hold every ticked row, #filter turns them into an in-list, the query returns one row per match, and the filter field with selectionType multiple and select ALL applies every value of the column to the target filter.',
    a: `<p><b>Requirement</b></p>
<p>The planner ticks several rows in a source pivot. The button opens a target view whose Item filter is already set to the values from all those rows. The Guide's example passes the measure "Where Consumed", which holds Item names, into the target view's <code>SCSItem.[Item]</code> filter (p101-106). Its screenshot shows "2 rows selected" before the click (p105).</p>
<p><b>The configuration</b></p>
<p>FieldBindings tab: two parentAttribute fields from the pivot. RuleOptions and DataSources stay empty (p102-103):</p>
<pre><code>Item      source parentAttribute, DimensionName SCSItem,  LevelAttributeName Item,     Property Name
Activity  source parentAttribute, DimensionName Activity, LevelAttributeName Activity</code></pre>
<p>Navigation tab (p104 screenshot):</p>
<pre><code>[x] Navigate To
    TargetWorkspaceName   (target workspace)
    TargetPageName        (target page)
    TargetViewName        (target view)
[x] DataSource For Filter
    Name       DataSourceForFilter
    template   Select (&amp;CWV * [SCSItem].[Item]{{#filter Item}} * [Activity].[Activity]{{#filter Activity}} ) on row,
               ({Measure.[Where Consumed]}) on column;

Field Bindings For Filter  (source datasource)
    fieldName           WhereConsumedItem
    type                picklist
    selectionType       multiple
    select              ALL
    source              datasource
    key                 DataSourceForFilter
    valueField          Where Consumed     (the column to pass)
    DimensionName       SCSItem            (target filter)
    LevelAttributeName  Item</code></pre>
<p><b>How several values are passed</b></p>
<ol>
<li><b>Ticked rows to fields.</b> Each parentAttribute field holds the members of all ticked rows. The Guide doesn't show their selectionType. Blank means multiple (p17-18), and multiple is what you need here.</li>
<li><b>Fields to query.</b> <code>{{#filter}}</code> turns each list into <code>.Filter(#.Name in {...})</code>. The data source returns one row per matching Item × Activity with its Where Consumed value.</li>
<li><b>Query to target filter.</b> The filter field reads the valueField column. With <b>selectionType multiple</b> and <b>select ALL</b>, every value in that column becomes selected in the target view's Item filter.</li>
</ol>
<p><b>What gets generated</b></p>
<p>Two ticked rows (sample data): Item M-100 / Activity 10 and Item M-200 / Activity 20:</p>
<pre><code>Select (&amp;CWV * [SCSItem].[Item].Filter(#.Name in {[M-100],[M-200]})
        * [Activity].[Activity].Filter(#.Name in {[10],[20]}) ) on row,
({Measure.[Where Consumed]}) on column;</code></pre>
<p>If that returns Where Consumed = P-1, P-2 and P-3, the target view opens with Item = P-1, P-2, P-3.</p>
<p><b>Variant: filter the target by the ticked items themselves</b></p>
<pre><code>DataSource For Filter template:  select ([SCSItem].[Item]{{#filter Item}});
Field Bindings For Filter:       valueField Item, DimensionName SCSItem, LevelAttributeName Item</code></pre>
<p>The column header for a round-bracket member select is my assumption. Run the query with <b>Execute DataSource</b> in the Execute Query view to read the real header before you set valueField (Guide FAQ 7) <em class="uv">(not in the source docs, verify)</em>.</p>
<p><b>Edge cases</b></p>
<ul>
<li><b>Cross-product.</b> Two parentAttribute fields multiply, as in any parentAttribute scope (p37). Ticking (M-100, 10) and (M-200, 20) also queries (M-100, 20) and (M-200, 10). If those have values, extra items reach the target filter. Use one field where you can, or check the result.</li>
<li><b>select left blank.</b> For member fields, blank selects only the first member (p20). On the filter field, that would pass just one value. Set ALL.</li>
<li><b>Values must match member names.</b> The values in the column must be exact member names of the target level attribute. Nulls or mismatched names give an empty or partial filter <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>The target view must have that attribute in its filter</b>, or there is nothing to set <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Old behaviour after a change:</b> reload the browser on the source view (FAQ 9).</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<ul>
<li><i>When would you skip the button?</i> For a plain drill from one row, a navigation link in the Actions column is enough. To keep one filter in step across views, use Sharing and Linking filters (834 Mod03, 840 Mod14). The button is for passing a value that has to be computed, like a measure holding member names.</li>
<li>See also: t26-15 (single-value navigation).</li>
</ul>`,
    tip: 'Explain it as three hops: ticked rows go to parentAttribute fields, #filter puts them in the query, and select ALL with multiple puts every result into the target filter. Then add the cross-product warning, which most candidates miss.'
  },

  't29-16': {
    s: 'The course defines Download as a system-defined button with minimum configurable options, used to start data or report downloads when it is pinned to specific widgets. Integration is the type used to integrate data into the tenant. Neither is worked through in the guides, so I keep my claims small. I use Download when planners need a fixed extract from one report. For data coming in, the usual route today is an Int3 pipeline, on demand or scheduled. An Integration button only makes sense as a user-facing trigger for a small, controlled inbound step.',
    a: `<p><b>Answer</b></p>
<p>The course lists five action button types (840 Mod13 p3):</p>
<table>
<tr><th>Type</th><th>Course definition (paraphrased)</th><th>When I use it</th></tr>
<tr><td>Plan</td><td>System-defined, used as designed, mainly to configure connected Excel</td><td>Excel add-in setups</td></tr>
<tr><td><b>Download</b></td><td>System-defined, minimum configurable options. Starts data or report downloads when pinned to specific widgets</td><td>A fixed extract from one report that planners pull often</td></tr>
<tr><td>Widget</td><td>Runs rules or actions based on selections in a specific widget</td><td>Anything that reads ticked rows (parentAttribute, parentTuple, parentMeasure)</td></tr>
<tr><td>Rule</td><td>Most configuration options. Runs rules or procedures</td><td>Most buttons: scopes, member commands, procedures</td></tr>
<tr><td><b>Integration</b></td><td>Used to integrate data into the tenant</td><td>A user-triggered inbound step, used sparingly</td></tr>
</table>
<p>The editor tabs listed in the course include a <b>NiFi</b> tab next to Navigation (840 Mod13 p4). The course does not describe it. That Integration buttons are configured through it is my guess <em class="uv">(not in the source docs, verify)</em>.</p>
<p><b>Download: example and alternatives</b></p>
<ul>
<li>Pin it to the report whose data is downloaded, with Set Action Buttons on the widget (Guide p72-74). "Minimum configurable options" means there are no rules or field bindings to write, unlike a Rule button. Which file formats it produces is not stated <em class="uv">(not in the source docs, verify)</em>.</li>
<li>Ad hoc extracts by support: run the select in the Debugging workspace and use <b>CSV Download</b> or <b>Export to Excel</b>. The Quick Ref also names a <code>DownloadDataFile</code> command for building files from a select (p35).</li>
<li>Recurring or large extracts belong in an Int3 pipeline: an IBPL Query data node that reads from the GraphCube, on a schedule (Int3 reference).</li>
</ul>
<p><b>Integration: example and alternatives</b></p>
<ul>
<li>Inbound data is normally loaded by Int3 pipelines (LSU to GraphCube, dimensions before facts), with On Demand, Scheduled or Event triggers (Int3 reference T8).</li>
<li>The EKG Configurator shows buttons that start integration work from a report. On its Settings report, <b>Generate Int 3.0 Pipelines</b> and <b>Generate Time Master Pipeline</b> are action buttons. The second "retrieve[s] the JSON ... using the Azure function" into a variable. The docs don't say which button type they are.</li>
<li>The reverse also happens: the solution orchestration pipelines call action buttons, for example <b>CommonTimeRollover</b> (Solution Modules notes).</li>
</ul>
<p><b>Common mistakes</b></p>
<ul>
<li><b>Reading "download" into Auto Execute.</b> The Guide's Auto Execute text says it "allows users to download data on the pivot based on the current view filter" (p5). The rest of the paragraph makes clear the real meaning: no popup, the button runs on the view filter selection. It is an option, not the Download type.</li>
<li><b>Building a Rule button with a select to "export" data.</b> Use Download, or the pivot's own download, instead.</li>
<li><b>Using a button for heavy, recurring loads.</b> Those need Int3 scheduling, retries and alerts. A planner clicking a button gives none of that <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Assuming Download or Plan buttons can be configured like Rule buttons.</b> The course calls them system-defined.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<ul>
<li><i>A planner wants to "refresh the ERP orders now". What do you build?</i> Run the existing Int3 pipeline on demand, so the load stays monitored and keeps its logs. Only then consider a button as the trigger <em class="uv">(not in the source docs, verify)</em>.</li>
<li>See also: t24-07 (action button types).</li>
</ul>`,
    tip: 'Give the one-line course definitions, then say the docs go no further, then describe what you actually use: Download for fixed report extracts, Int3 pipelines for inbound data. Being honest about thin documentation goes down well.'
  },

  't29-17': {
    s: 'With items A100 and B200 in a multi-select field called Itemlist: #filter appends dot Filter, Name in, A100 and B200. If only one value is picked, the logs show Filter Name equals A100 instead. #each repeats its block once per item, with {{this}} replaced by each name. #ibplList gives just the braced list, so I write the dot filter, Name in, myself. #csv gives the quoted names with no brackets, for procedure array parameters. #if checks only whether the field is null: with a value it runs the first block, and when empty it runs the else block.',
    a: `<p><b>Answer: the sample selection</b></p>
<p>One button, sample data:</p>
<pre><code>Itemlist          members, selectionType multiple   planner picks A100, B200
Locationlist      members, selectionType single     planner picks Plant_7000
UserEnteredValue  literal (number)                  planner types 5 (case 1) or leaves it empty (case 2)</code></pre>
<p><b>The five moustaches side by side</b></p>
<table>
<tr><th>Moustache</th><th>Template</th><th>Generated</th></tr>
<tr><td><code>{{#filter}}</code><br>multi</td>
<td><pre><code>scope: ( SCSItem.Item{{#filter Itemlist}} *
  SCSLocation.Location{{#filter Locationlist}} *
  Time.FiscalMonth * &amp;CWV );</code></pre></td>
<td>Guide's illustration:
<pre><code>scope: ( SCSItem.Item.filter(#.Name in {"A100" , "B200" }) * ...</code></pre>
As the LS logs print it:
<pre><code>scope: ( SCSItem.Item.Filter(#.Name in {[A100],[B200]}) *
  SCSLocation.Location.Filter( #.Name == "Plant_7000") *
  Time.FiscalMonth * &amp;CWV );</code></pre></td></tr>
<tr><td><code>{{#each}}</code></td>
<td><pre><code>{{#each Itemlist}} DELETEMEMBER([SCSItem].[Item]={,"{{this}}"}); {{/each}}</code></pre></td>
<td><pre><code>DELETEMEMBER([SCSItem].[Item]={,"A100"});
DELETEMEMBER([SCSItem].[Item]={,"B200"});</code></pre></td></tr>
<tr><td><code>{{#ibplList}}</code></td>
<td><pre><code>scope: ( SCSItem.Item.filter(#.Name in {{#ibplList Itemlist}}) *
  SCSLocation.Location * Time.FiscalMonth * &amp;CWV );</code></pre></td>
<td><pre><code>scope: ( SCSItem.Item.filter(#.Name in {"A100", "B200" } ) *
  SCSLocation.Location * Time.FiscalMonth * &amp;CWV );</code></pre></td></tr>
<tr><td><code>{{#csv}}</code></td>
<td><pre><code>exec procedure Copy_Forecast { "Item":[{{#csv Itemlist}}] } ;</code></pre></td>
<td><pre><code>exec procedure Copy_Forecast { "Item":["A100" , "B200" ] } ;</code></pre></td></tr>
<tr><td><code>{{#if}}</code></td>
<td><pre><code>scope: ( &amp;CWV * SCSItem.Item ) ;
{{#if UserEnteredValue}}
 Measure.[Forecast] = {{UserEnteredValue}} ;
{{#else}} Measure.[Forecast] = Measure.[Forecast Default] ;
{{/if}}
end scope ;</code></pre></td>
<td>Case 1 (typed 5):
<pre><code>scope: ( &amp;CWV * SCSItem.Item ) ;
 Measure.[Forecast] = 5 ;
end scope ;</code></pre>
Case 2 (left empty):
<pre><code>scope: ( &amp;CWV * SCSItem.Item ) ;
 Measure.[Forecast] = Measure.[Forecast Default] ;
end scope ;</code></pre></td></tr>
</table>
<p>The templates and output shapes come from the Guide (moustaches 1 and 3-6, p74-78). The log forms come from its generated queries: a multi-value in-list with <code>[ ]</code> members (p33, p69), and <code>.Filter( #.Name == "...")</code> for one value (p61, p90, p100). The member names, and the whitespace in the <code>{{#if}}</code> output, are illustrative.</p>
<p><b>How to predict any of them quickly</b></p>
<ul>
<li><code>{{#filter X}}</code> supplies the leading dot and the whole <code>.Filter(...)</code>. You write nothing around it. It works for single and multiple.</li>
<li><code>{{#ibplList X}}</code> supplies <code>{ ... }</code> only. You write <code>.filter(#.Name in </code> and the closing bracket.</li>
<li><code>{{#csv X}}</code> supplies only the quoted, comma-separated names. You write the <code>[ ]</code> of the JSON array.</li>
<li><code>{{#each X}}</code> repeats its block, and <code>{{this}}</code> is one name per pass. With a parentTuple field you use <code>{{#entity Key}}</code> inside instead, which gives <code>[SCSItem].[Item].[A100]</code>-style members (p66).</li>
<li><code>{{#if X}}</code> tests null vs not null and nothing else (FAQ 12).</li>
</ul>
<p><b>Common mistakes</b></p>
<ul>
<li>A dot before <code>{{#filter}}</code>. <code>[Item].{{#filter X}}</code> gives <code>[Item]..Filter(</code> (p69).</li>
<li>Expecting the Guide's illustrated quotes in the logs. The printed examples use curly quotes and <code>.filter</code>. Real logs show straight quotes and <code>.Filter</code>, with <code>[ ]</code> members in multi-value lists. Compare against the logs, not the illustration.</li>
<li>Using <code>{{Locationlist}}</code> plain on a multi-select field gives System.Object[] (FAQ 11).</li>
<li>Empty selections: what <code>{{#filter}}</code>, <code>{{#ibplList}}</code> and <code>{{#csv}}</code> produce when nothing is picked is not documented. Test it before you rely on it <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<ul>
<li><i>Which would you use to call a procedure that takes an array?</i> <code>{{#csv}}</code> inside <code>[ ]</code>. The Guide also says <code>{{#ibplList}}</code> is "typically used inside a parameterized procedure" when the values are an array (p77).</li>
<li><i>How do you check your prediction?</i> Run the button, copy the generated query from the LS logs into the Execute Query view and run it there.</li>
<li>See also: t26-09 (when to use each), t24-10.</li>
</ul>`,
    tip: 'For each moustache, say what it adds and what you must write yourself: #filter adds the dot and the filter, #ibplList adds braces, #csv adds nothing, #each repeats, #if branches on null. Then mention that logs print one value as Name equals.'
  },

  't29-18': {
    s: 'System.Object[] means a field that allows several values went into a plain {{X}} moustache, which only handles one value. A blank selectionType counts as multiple, so this often happens by accident. In the Live Server logs you see the literal text System.Object[] where the member name should be. The fix depends on what you meant: set the field to single select if one value was intended, use #filter for a list in a scope, #each for member commands, or #csv for a procedure array. Then reload the browser so the form picks up the new config.',
    a: `<p><b>What is happening</b></p>
<p>Plain <code>{{FieldBindingName}}</code> "only supports single select of the field binding/literal". A multi-select field passed into it gives "a weird System.Object[]" in the generated IBPL, and the button fails. "If the selection type is left blank then it defaults to multi-select" (Guide FAQ 11). The text itself looks like .NET's default rendering of an array: the template engine received a list where it expected one value <em class="uv">(not in the source docs, verify)</em>.</p>
<p>A typical case (sample): a delete button built from the Guide's single-select pattern, with selectionType left blank:</p>
<pre><code>Template:   DELETEMEMBER(SCSItem.[Item] = {, "{{Item}}"}) CASCADE;
Generated:  DELETEMEMBER(SCSItem.[Item] = {, "System.Object[]"}) CASCADE;</code></pre>
<p>The generated line shows the shape. The FAQ does not print a full example <em class="uv">(not in the source docs, verify)</em>. Data source templates are affected the same way. The Guide's cascade query <code>[Version].[Version Name].[{{Scenario}}]</code> needs <code>{{#filter Scenario}}</code> "if the selections in the Scenario field can be multiple" (p59).</p>
<p><b>How to diagnose</b></p>
<ol>
<li>Debugging workspace → Logs view → filter Live Server → search the Message for the rule's start comment (Guide p6-11).</li>
<li>Find <code>System.Object[]</code> in the generated query and note which moustache produced it.</li>
<li>Open the button → FieldBindings tab → that field. Check <b>selectionType</b>. Blank or multiple is the cause.</li>
<li>Decide the intent with the business. Should the planner pick one value or several?</li>
<li>Also check the DataSources tab and the Navigation tab's DataSource For Filter. Their templates are moustache-driven too. A broken data source query can fail before the form opens. Error 500 with a data source name is the missing-cascadeFrom case (FAQ 10).</li>
<li>If you get System.Object[] even though the planner picked only one value, the field type is still the cause. The FAQ ties the error to a multi-select field, not to how many values were picked <em class="uv">(not in the source docs, verify)</em>.</li>
</ol>
<p><b>Fix</b></p>
<table>
<tr><th>Intent</th><th>Fix</th></tr>
<tr><td>One value (createmember, updatemember, a typed constant)</td><td>Set selectionType <b>single</b> and keep <code>{{X}}</code></td></tr>
<tr><td>A list of members in a scope</td><td><code>SCSItem.Item{{#filter Item}}</code></td></tr>
<tr><td>One member command per selected member</td><td><code>{{#each Item}} DELETEMEMBER(SCSItem.[Item] = {, "{{this}}"}) CASCADE; {{/each}}</code></td></tr>
<tr><td>A procedure array parameter</td><td><code>{ "Item":[{{#csv Item}}] }</code> or <code>{{#ibplList Item}}</code></td></tr>
<tr><td>A data source that depends on the field</td><td><code>[Version].[Version Name]{{#filter Scenario}}</code></td></tr>
</table>
<p>After saving, reload the browser on the bound view. Otherwise the form keeps running the old config (FAQ 9).</p>
<p><b>Prevent it</b></p>
<ul>
<li>Never leave selectionType blank. Set single or multiple on purpose, and name multi fields as lists (Itemlist).</li>
<li>Match the moustache to the selection type when you review: plain <code>{{X}}</code> only with single (Guide p17-18).</li>
<li>Test every button with two values selected as well as one. Then read the generated query in the logs.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<ul>
<li><i>Why does the same button work for one member and fail for several?</i> That is FAQ 8: the moustache cannot handle several members. Use <code>{{#each}}</code>.</li>
<li>See also: t26-17 (error table), t26-04 (selectionType).</li>
</ul>`,
    tip: 'Start your answer with "blank selectionType means multiple". It is the root cause in most real cases, and it shows you know the default that catches people.'
  },

  't29-19': {
    s: 'The #filter moustache writes the dot for you. It produces dot Filter, Name in, and the list. If you also type a dot before it, the generated IBPL has two dots, Item dot dot Filter, and the Live Server rejects it as a syntax error that shows in red in the LS logs. The fix is to remove your dot and write Item{{#filter Itemlist}} directly against the attribute. A dot after the moustache is fine and needed when you chain, as in Product Category {{#filter}} dot relatedmembers. The opposite applies to #ibplList: there you must write the dot filter yourself.',
    a: `<p><b>What is happening</b></p>
<p>The Guide's example (p69):</p>
<pre><code>Template:
scope: ([SCSItem].[Item].{{#filter Itemlist}} * [SCSLocation].[Location]{{#filter LocationList}} *
[Time].[FiscalMonth] * [Version].[Version Name].[CurrentWorkingView] );
Measure.[Approved Consensus Forecast]= Measure.[Consensus Forecast];
end scope;

Query generated in logs:
scope: ([SCSItem].[Item]..Filter(#.Name in {[LPSFMSLB165323]}) *
[SCSLocation].[Location].Filter(#.Name in {[TR-TAMIL NADU]}) * [Time].[FiscalMonth] *
[Version].[Version Name].[CurrentWorkingView] );</code></pre>
<p><code>{{#filter}}</code> "itself adds a '.' next to SCSItem.Item", so the dot you typed makes two (p69). Location has no typed dot, so its line is fine. That one line is the whole difference.</p>
<p><b>How to diagnose</b></p>
<ol>
<li>Run the button and open Debugging workspace → Logs view → Live Server. The Guide says errors like this show "as Errors (red color coded)" (p69).</li>
<li>Copy the generated query and search for <code>..</code>.</li>
<li>Tell the error types apart. This is an <b>IBPL</b> error: the query was generated and the live server rejected it. A moustache template error (for example "Encountered an unknown tag", when the name doesn't match the fieldName) never reaches the LS logs, because no IBPL is generated (p70-71).</li>
<li>Optional: paste the corrected query into the Execute Query view and run it there before you change the button.</li>
</ol>
<p><b>Fix</b></p>
<pre><code>scope: ([SCSItem].[Item]{{#filter Itemlist}} * [SCSLocation].[Location]{{#filter LocationList}} *
[Time].[FiscalMonth] * [Version].[Version Name].[CurrentWorkingView] );</code></pre>
<p>Where dots do belong:</p>
<ul>
<li><b>After the moustache, when you chain.</b> From the course's data source: <code>select [Product].[Product Category]{{#filter CategoryList}}.relatedmembers([Product Name]);</code> (840 Mod13 p22).</li>
<li><b>On a named set.</b> <code>&amp;PlanningQuarters{{#filter QName}}</code>, again with no dot before the moustache (840 Mod13 p22).</li>
<li><b>With #ibplList you write the filter yourself:</b> <code>SCSItem.Item.filter(#.Name in {{#ibplList Itemlist}})</code> (Guide p77). Writing <code>SCSItem.Item{{#ibplList Itemlist}}</code> would leave a bare <code>{...}</code> after the attribute and fail <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p>Save, then reload the browser on the bound view before retesting (FAQ 9).</p>
<p><b>Prevent it</b></p>
<ul>
<li>One rule for the team: <code>{{#filter}}</code> goes directly against the closing bracket of the attribute, <code>]{{#filter X}}</code>.</li>
<li>Put start and end comments in every rule so the generated query is easy to find in the logs (Guide p6-11).</li>
<li>Read the generated query once for every new button. The Guide's own advice: since moustache IBPL is hard to check, read what was sent to the live server (p69).</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<ul>
<li><i>Another button's logs show <code>;;</code>. What is that error?</i> "no viable alternative at input ...", a double semicolon in the rule (p68). Same diagnosis: read the generated IBPL.</li>
<li>See also: t26-17 (error table).</li>
</ul>`,
    tip: 'Quote the generated line with the two dots and say "#filter brings its own dot". Then mention that a dot after the moustache is fine for chaining. That contrast shows you understand the rule rather than just remembering it.'
  },

  't29-20': {
    s: 'The else branch. #if checks only whether the field has a value, null or not null. If the planner types a value, the first block runs with that value. If the field is left empty, the else block runs, for example Forecast equals Forecast Default. Both branches must be complete, valid IBPL, and the closing tag is slash if in double braces. For checks on specific values, like if the value is 1 do this, if 2 do that, you need JavaScript. Whether zero or a blank string counts as empty is not documented, so I test those cases and read the generated IBPL in the logs.',
    a: `<p><b>Answer</b></p>
<p>The <b>else</b> branch. "ibpltemplate_1 will be triggered if the value in FieldBindingName is not null. If FieldBindingName is null then ibpltemplate_2 will be run" (Guide p77-78). A literal field the planner leaves empty has no value, so the button runs the <code>{{#else}}</code> block.</p>
<p><b>Example: template and both generated versions</b></p>
<p>Field: <code>UserEnteredValue</code>, literal, type number, selectionType single. The template is the Guide's:</p>
<pre><code>/*SetForecast start*/
scope: ( &amp;CWV * SCSItem.Item ) ;
{{#if UserEnteredValue}}
 Measure.[Forecast] = {{UserEnteredValue}} ;
 {{#else}} Measure.[Forecast] = Measure.[Forecast Default] ;
{{/if}}
end scope ;
/*SetForecast end*/</code></pre>
<table>
<tr><th>Planner input</th><th>Generated IBPL (whitespace illustrative)</th></tr>
<tr><td>types 5</td><td><pre><code>/*SetForecast start*/
scope: ( &amp;CWV * SCSItem.Item ) ;
 Measure.[Forecast] = 5 ;
end scope ;
/*SetForecast end*/</code></pre></td></tr>
<tr><td>leaves it empty</td><td><pre><code>/*SetForecast start*/
scope: ( &amp;CWV * SCSItem.Item ) ;
 Measure.[Forecast] = Measure.[Forecast Default] ;
end scope ;
/*SetForecast end*/</code></pre></td></tr>
</table>
<p>Why the guard matters: without <code>{{#if}}</code>, an empty field would leave <code>Measure.[Forecast] = ;</code>, which the live server rejects <em class="uv">(not in the source docs, verify)</em>.</p>
<p>A second use, as a pattern: keep the scope and switch only the right-hand side. For example, apply a typed percentage, or copy the value as-is when nothing is typed:</p>
<pre><code>scope: ( SCSItem.Item{{#filter ItemList}} * SCSLocation.Location{{#filter LocationList}} *
  Time.FiscalMonth * Version.[Version Name].[CurrentWorkingView] );
{{#if UserValue}}
 Measure.[%Approved Forecast] = Measure.[Approved Consensus Forecast] * {{UserValue}};
{{#else}}
 Measure.[%Approved Forecast] = Measure.[Approved Consensus Forecast];
{{/if}}
end scope;</code></pre>
<p>This is built from the Guide's percentage button (p87-90) plus moustache 6. The combination itself is my own.</p>
<p><b>Common mistakes</b></p>
<ul>
<li><b>Expecting value tests.</b> <code>{{#if}}</code> is null vs not null only. "if {{FieldBinding}} == 1 then IBPL1 else if ... = 2" needs JavaScript (FAQ 12, FAQ 14).</li>
<li><b>Zero and blank text.</b> The Guide only says "null". Whether a typed 0, or a string field holding a blank, counts as empty is not documented. Some template engines treat 0 as false, which would send a typed 0 to the else branch <em class="uv">(not in the source docs, verify)</em>. Test both and read the generated query in the LS logs.</li>
<li><b>Unbalanced branches.</b> Each branch must be complete IBPL with its own <code>;</code>. Keep <code>scope:</code> and <code>end scope</code> outside the <code>{{#if}}</code>, so both paths share them.</li>
<li><b>The closing tag.</b> It is <code>{{/if}}</code>. The Guide's text layer prints <code>{{/if}</code> on p78, but the image shows two braces.</li>
<li><b>Multi-select fields.</b> What <code>{{#if}}</code> does with an empty multi-select list (nothing ticked) is not documented <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<ul>
<li><i>How do you prove which branch ran?</i> Put a comment inside each branch, for example <code>/*branch typed*/</code> and <code>/*branch default*/</code>. Run the button, then search the LS logs for those comments (Guide p6-11).</li>
<li><i>The business wants "value must be under 100".</i> That is not possible in config. It needs a JavaScript plugin that throws a custom error. JavaScript always runs before the IBPL rules (FAQ 3, FAQ 13).</li>
<li>See also: t26-09 (#if with the other moustaches).</li>
</ul>`,
    tip: 'Say "else, because #if is only null versus not null", then add the zero caveat and the comment-per-branch trick. It shows you check edge cases in the logs and don\'t rely on assumptions.'
  },
});
