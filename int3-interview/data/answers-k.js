window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* ================= t25: IBPL Advanced: Modifying Data & Scopes ================= */
  't25-01': {
    s: 'Members: createmember, updatemember, copymember and deletemember (plus purge members). Fact data, meaning measure and edge values: scope statements, copymeasure and update (one intersection, usually fired from the UI); exec plugin is also listed. Versions: createversion, updateversion, deleteversion, createscenario and updatescenario.',
    a: `<p>The IBPL Quick Ref splits "modifying data" into three kinds of data:</p>
<table>
<tr><th>Data</th><th>Commands</th></tr>
<tr><td><b>Member data</b> (members, names, properties)</td><td><code>createmember</code>, <code>updatemember</code>, <code>copymember</code>, <code>deletemember</code>; then <code>purge members</code> to remove deleted members for good.</td></tr>
<tr><td><b>Fact data</b> (measure values and edge values)</td><td>Scope statements (regular, cartesian, evaluatemember, recurrence, block, spread), <code>copymeasure</code>, and <code>update</code> for a single intersection, "usually fired from UI". The Quick Ref also lists "exec plugin". Whole measure-group rows go with <code>delete data for model</code>.</td></tr>
<tr><td><b>Version data</b></td><td><code>createversion</code> (a normal or a scoped version), <code>updateversion</code>, <code>deleteversion</code>, <code>createscenario</code>, <code>updatescenario</code> (whole scenario or a scoped part).</td></tr>
</table>
<p>"Scenarios are copies of versions which can be modified by users. Versions except for CurrentWorkingView are archives of fact data and not modified by users."</p>
<p><b>Example</b> (one statement of each kind, from the Quick Ref):</p>
<pre><code>createmember([Item].[SKU] = { , "Liril Strong - 100"}, [Item].[Brand] = { , "Liril"});

Update Measure.[UnitPrice]@(Product.[ProductID].[FUR-BO-10004834],
  Version.[Version Name].[CurrentWorkingView])=12092;

scope: ([Version].[Version Name].[CurrentWorkingView] * [Time].[Year] * [Item].[SKU].[Liril Fresh - 75]);
    Measure.[SKUByYear] = null;
end scope;</code></pre>
<p>The first adds a SKU under the Liril brand, the second sets one price cell, the third erases a measure for one SKU.</p>
<p><b>What the source does not give:</b> the Quick Ref has headings for <code>copymeasure</code> and <code>update</code> with no text under them, and only names <code>copymember</code> and the version commands. Their exact syntax is not in the source docs.</p>
<p><b>SQL comparison:</b> member commands are like INSERT/UPDATE/DELETE on a dimension table, scope statements are like UPDATE (or INSERT for cartesian) on a fact table.</p>`,
    tip: 'Organise the answer by the three kinds of data (members, facts, versions). It shows you see the model the way the platform does, not as a list of commands.'
  },
  't25-02': {
    s: 'createmember takes the level attribute and a pair {key, name}. I leave the key empty when it is auto-generated and also name the parent so the member lands in the hierarchy: createmember([Item].[SKU] = { , "Liril Strong - 100"}, [Item].[Brand] = { , "Liril"}). For Time, where keys are supplied, I pass the key with todatetime.',
    a: `<p><b>Rule:</b> "One should create members along with their ancestors in case there is a hierarchy in the respective dimension." The parent must already exist.</p>
<p><b>Example 1: a SKU under an existing brand</b> (IBPL Quick Ref):</p>
<pre><code>select ([Item].[Brand] * [Item].[SKU].[Liril Strong - 100]) limit 5;

createmember([Item].[SKU] = { , "Liril Strong - 100"}
            , [Item].[Brand] = { , "Liril"} );

select ([Item].[Brand] * [Item].[SKU].[Liril Strong - 100]) limit 5;</code></pre>
<ul>
<li>The first select returns zero rows: the SKU does not exist yet.</li>
<li>In <code>{ , "Liril Strong - 100"}</code> the first element is the <b>key</b>. It is empty because the key is "auto-generated based on the level attribute configuration". The second element is the name.</li>
<li>The second argument puts it under the brand Liril. If SKU had no parent level, you would leave it out.</li>
<li>The second select now returns one row: Liril, Liril Strong - 100.</li>
</ul>
<p><b>Example 2: a Time year, where you supply the key:</b></p>
<pre><code>createmember([Time].[Year] = {todatetime("2019-01-01 00:00:00.000"), "2019"});</code></pre>
<p>The key is a datetime, so the string is converted with <code>todatetime</code>. This works only "as long as year is the top most level in Time dimension, else one must specify the ancestor or parent".</p>
<p><b>Int3 link:</b> in an Int3 batch, members normally arrive through a dimension load, not one by one. createmember is for small fixes and tests in the Debugging workspace.</p>`,
    tip: 'Point out the empty first slot: it is the key, left empty for auto keys. Then contrast it with Time, where keys are dates you supply. That shows you understand key generation.'
  },
  't25-03': {
    s: 'updatemember names the member as {, name} and then the attribute to change. For a property, the new value goes in the first slot: [SCSLocation].[PinCode]={"74871",}. For a new parent, I name the parent level with the new parent in the name slot: [SCSLocation].[LocationGroup]={, "Rhode Island"}.',
    a: `<p><b>Change properties</b> (IBPL Quick Ref): Location Happy Land has two properties, PinCode and ContactNumber.</p>
<pre><code>updatemember([SCSLocation].[Location]={,"Happy Land"},
            [SCSLocation].[PinCode]={"74871",},
            [SCSLocation].[ContactNumber]={"+1 800-433-7300 ",});</code></pre>
<ul>
<li>The first argument identifies the member: empty key, name "Happy Land".</li>
<li>"For properties the value is specified as first argument inside the curly brackets where normally one places key of a member."</li>
<li>You can update one property only by leaving out the other arguments.</li>
</ul>
<p>Check it with <code>include memberproperties</code> and <b>Execute DataSource</b>:</p>
<pre><code>select ([SCSLocation].[Location] * [SCSLocation].[LocationGroup]) on row, () on column
include memberproperties {[SCSLocation].[Location], [PinCode]} {[SCSLocation].[Location], [ContactNumber]}
limit 5;</code></pre>
<p><b>Move to another parent:</b> Happy Land belongs to Connecticut and must move to Rhode Island ("due to say logistics sourcing rules"):</p>
<pre><code>updatemember([SCSLocation].[Location]={, "Happy Land"},
            [SCSLocation].[LocationGroup]={, "Rhode Island"});</code></pre>
<p>After it, the select shows Happy Land under Rhode Island.</p>
<p><b>Watch the slot:</b> property value in the first slot, parent name in the second slot. Mixing them up is the easy mistake.</p>
<p><b>SQL comparison:</b> like <code>UPDATE DimLocation SET PinCode = ... WHERE Location = 'Happy Land'</code>, and for the parent, updating the parent column, except the hierarchy roll-ups follow automatically.</p>`,
    tip: 'Mention that a parent change also changes every roll-up above that member. In a real tenant you would check the aggregates after it.'
  },
  't25-04': {
    s: 'deletemember soft-deletes one member at a time: it is marked inactive, and it must have no children. With cascade, the parent is marked inactive and its children are marked for deletion. purge members then removes all of them permanently, and that cannot be reversed.',
    a: `<p><b>Step 1: deletemember</b> (IBPL Quick Ref). It "deletes members one at a time", and "one must not have any child member associated with the member being deleted".</p>
<pre><code>select [SCSLocation].[LocationGroup].[Rhode Island];
deletemember ([SCSLocation].[LocationGroup] = {,[Rhode Island]}) ;</code></pre>
<p>Before: <code>LocationGroup$InActive</code> = null. After: <code>true</code>. The member is <b>soft deleted</b>: still in the system, flagged inactive.</p>
<p><b>Step 2: cascade</b>, when the member has children:</p>
<pre><code>deletemember ([SCSLocation].[LocationGroup] = {,[Rhode Island]}) cascade;</code></pre>
<p>The parent Rhode Island is marked inactive. Its child Happy Land "will be marked for deletion but not marked as inactive". It is removed at purge.</p>
<p><b>Step 3: purge</b>:</p>
<pre><code>purge members([SCSLocation].[LocationGroup]);</code></pre>
<p>It "removes all members marked as inactive by the delete command and also the children marked for deletion by the cascade clause". "It's not a reversible change and should be used with caution."</p>
<p><b>Why be careful:</b></p>
<ul>
<li>Purge is permanent.</li>
<li>"Leaving hanging members or orphan members that is without any parents is not a good practice and may lead to strange computational behaviours." So deleting a parent without its children is a bad idea.</li>
<li>"Do experiment on dev environments w.r.t. cascade."</li>
</ul>
<p><b>Int3 link:</b> the same soft-delete idea appears in dimension files as the <code>$InActive</code> column.</p>
<p><b>SQL comparison:</b> deletemember is like setting an IsDeleted flag; purge is the real <code>DELETE</code>.</p>`,
    tip: 'Use the words soft delete, cascade and purge, in that order. Then say you would only purge on a dev tenant first. Caution with irreversible steps is what interviewers listen for.'
  },
  't25-05': {
    s: 'I use the update command with the @ operator to point at the one intersection: Update Measure.[UnitPrice]@(Product.[ProductID].[FUR-BO-10004834], Version.[Version Name].[CurrentWorkingView]) = 12092; No scope is needed for a single cell.',
    a: `<p><b>Answer</b> (IBPL Quick Ref):</p>
<pre><code>Update Measure.[UnitPrice]@(Product.[ProductID].[FUR-BO-10004834],
  Version.[Version Name].[CurrentWorkingView])=12092;</code></pre>
<ul>
<li><code>@( ... )</code> names the coordinates of the cell: the product and the version.</li>
<li>Result: "Measure Unit Price will be updated to 12092 where the product ID is FUR-BO-10004834".</li>
<li>The Quick Ref describes <code>update</code> as the command "to measure a single intersection (usually fired from UI)".</li>
</ul>
<p>The coordinates can also be filters, as in another Quick Ref example: <code>update Measure.[UnitPrice]@(Product.[ProductID].filter(#.Name in {[FUR-BO-10002545]}), Version.[Version Name].filter(#.Key == 0)) = 10672</code>.</p>
<p><b>Check it:</b></p>
<pre><code>Select (Version.[Version Name] * Product.[ProductID].[FUR-BO-10004834] * {Measure.[UnitPrice]});</code></pre>
<p>The Quick Ref also has <code>FILTER_BY_UPDATES</code>, which shows cells changed in the UI or in the transaction that are not yet saved: <code>SELECT (Product.[ProductID] * Version.[Version Name].[CurrentWorkingView] * {Measure.[UnitPrice]}) on row, () on column FILTER_BY_UPDATES;</code></p>
<p><b>When to use a scope instead:</b> for many cells or a formula. update is for one known cell.</p>
<p><b>SQL comparison:</b> <code>UPDATE FactPrice SET UnitPrice = 12092 WHERE ProductID = 'FUR-BO-10004834' AND Version = 'CurrentWorkingView'</code>.</p>`,
    tip: 'Say that the Quick Ref calls update the single-cell command usually fired from the UI. Linking the command to the grid shows you understand what happens behind it.'
  },
  't25-06': {
    s: 'An evaluatemember scope creates intersections at a finer grain from measures held at a coarser grain. With launch and withdrawal dates by Version and SKU, it runs over Version x SKU x Year-Month and sets an active flag to 1 where the month key falls between the two dates, else null, so only active months get new rows.',
    a: `<p><b>Purpose</b> (IBPL Quick Ref): "Usually evaluatemember is used to create intersections in an finer granularity on the basis of another measure at a coarser granularity." A regular scope would not create the new rows.</p>
<p><b>Inputs:</b> SKULaunchDate and SKUWithdrawalDate by Version × SKU:</p>
<table>
<tr><th>SKU</th><th>Launch</th><th>Withdrawal</th></tr>
<tr><td>Liril Fresh - 75</td><td>2/10/2017</td><td>4/10/2017</td></tr>
<tr><td>Liril Strong - 100</td><td>3/20/2018</td><td>6/20/2018</td></tr>
</table>
<p>SKUActiveFlag (Version × SKU × Year-Month) has no intersections yet.</p>
<pre><code>evaluatemember scope: ([Version].[Version Name].[CurrentWorkingView] *
        [Item].[SKU] * [Time].[Year-Month]);
    Measure.[SKUActiveFlag] = if (Time.#.Key &gt;= Measure.[SKULaunchDate]
                                  &amp;&amp; Time.#.Key &lt; Measure.[SKUWithdrawalDate])
                              then 1
                              else null;
end scope;</code></pre>
<p><b>How it works:</b> "each Year-Month member\'s key is set to the 1st day of that month". <code>Time.#.Key</code> is that date. The month counts as active when its first day is on or after the launch and before the withdrawal.</p>
<p><b>Result:</b> Liril Fresh - 75 gets 2017-M3 and 2017-M4 (1 Feb is before 10 Feb, so February is out). Liril Strong - 100 gets 2018-M4, 2018-M5 and 2018-M6. Only these five rows are created.</p>
<p><b>Why not cartesian:</b> cartesian would create every SKU × month and assign one constant. evaluatemember decides per intersection with a formula, and the result shows rows only where it returned 1.</p>
<p><b>Follow-on:</b> the Quick Ref then uses SKUActiveFlag as the basis and assortment measure of a spread scope, so an adjustment is spread only into active months.</p>`,
    tip: 'Walk through one SKU month by month, including why February is excluded. Doing the date comparison out loud proves you understand Time keys.'
  },
  't25-07': {
    s: 'Because a regular scope calculates every week from the values that existed before the statement ran, not from the values it has just written. Week 3 reads week 2 inventory as empty. A recurrence scope updates the measure after each step, so each week builds on the newly calculated previous week.',
    a: `<p><b>The calculation</b> (IBPL Quick Ref): I(t) = I(t-1) + S(t) - D(t): inventory equals last week\'s inventory plus this week\'s stock minus demand.</p>
<pre><code>recurrence scope: ([Version].[Version Name] * [Item].[SKU] * [Time].[Week]);
Measure.[Inventory] = if (Time.#.Key == &amp;PastWeeks.element(0).Key) then Measure.[Inventory]
  else coalesce(Measure.[Inventory]@(Time.#.LeadOffset(-1)),0)
     + coalesce(Measure.[Stock],0) - coalesce(Measure.[Demand],0);
end scope;</code></pre>
<ul>
<li>The first past week keeps its starting inventory (10).</li>
<li><code>@(Time.#.LeadOffset(-1))</code> reads the previous week.</li>
<li><code>coalesce(...,0)</code> treats missing values as 0.</li>
</ul>
<p><b>Result in the Quick Ref</b> (the same formula with <code>scope:</code> and with <code>recurrence scope:</code>):</p>
<table>
<tr><th>Week</th><th>Stock</th><th>Demand</th><th>Expected</th><th>Regular</th><th>Recurrence</th></tr>
<tr><td>1</td><td>14</td><td>12</td><td>10</td><td>10</td><td>10</td></tr>
<tr><td>2</td><td>8</td><td>10</td><td>8</td><td>8</td><td>8</td></tr>
<tr><td>3</td><td>5</td><td>12</td><td>1</td><td>-7</td><td>1</td></tr>
<tr><td>4</td><td>8</td><td>9</td><td>0</td><td>-1</td><td>0</td></tr>
</table>
<p><b>Why:</b> "The Regular scope does the calculation on existing values not the updated values. Whereas In recurrence scope case the Measure gets updated after each calculation step." Week 2 happens to be right because week 1 already had a value. In the regular scope, week 3 reads week 2 as empty (0): 0 + 5 - 12 = -7.</p>
<p>(Note: the input table earlier on that page shows demand 15 and 12 for weeks 3 and 4; the result table and the expected values use 12 and 9.)</p>
<p><b>SQL comparison:</b> a regular scope is like one set-based UPDATE that reads the old table. A recurrence scope is like a loop or recursive CTE where each row sees the previous row\'s new value.</p>`,
    tip: 'Draw the 4-week table and show where -7 comes from. Explaining the wrong number is more convincing than reciting the definition.'
  },
  't25-08': {
    s: 'The IBPL Quick Ref calls a block scope a regular scope whose computation method is changed for performance: with several formulas in the same measure group over the same intersections, it processes each row for all formulas at once instead of one formula at a time. The 834 tutorial describes Block as executing rules in sequence.',
    a: `<p><b>Definition</b> (IBPL Quick Ref): "A block scope is a regular scope whose LS computation method has been changed for achieving better performance." It refers to the GraphCube guide for restrictions.</p>
<p><b>Example:</b> forecast error, with Forecast, Actuals, Error and AbsoluteError all in the same measure group:</p>
<pre><code>block scope: ([Version].[Version Name].[CurrentWorkingView] * [Time].[Year] * [Item].[SKU]);
    Measure.[Error] = Measure.[Forecast] - Measure.[Actuals];
    Measure.[AbsoluteError] = abs( Measure.[Forecast] - Measure.[Actuals] );
end scope;</code></pre>
<p><b>The difference, as the Quick Ref pictures it:</b></p>
<ul>
<li>Regular scope: all Error cells first (steps 1 to 4), then all AbsoluteError cells (steps 5 to 8).</li>
<li>Block scope: row by row, "reading-writing row for all the columns in that row. This is faster than the regular scope approach."</li>
</ul>
<p>The Quick Ref adds: "The above is only an analogy for ease of understanding. The actual GraphCube code may implement it differently."</p>
<p><b>Two descriptions in the sources:</b> the 834 tutorial table says Block is "Used to execute rules in sequence". The Quick Ref focuses on performance. Mention both.</p>
<p><b>When to use it:</b> several formulas over the same scope in one measure group, within the restrictions of the GraphCube guide (that guide is not among these sources).</p>
<p><b>Side note on the example:</b> summed Error can look small because positive and negative errors cancel; AbsoluteError "will reflect it better" at an aggregate level.</p>`,
    tip: 'Use the row-by-row versus column-by-column picture. It is a simple way to explain a performance feature without claiming to know the engine internals.'
  },
  't25-09': {
    s: 'delete data for model [SalesHistory] where {Version.[Version Name].[CurrentWorkingView]}; removes every row of that measure group for the version. I add member filters, such as [Item].[Brand].[Fructis].relatedmembers([SKU]), or measure conditions, such as ~isnull(Measure.[SalesPrice]) and Measure.[UnitsSold] &gt; 10, inside the same where.',
    a: `<p><b>What it does</b> (IBPL Quick Ref): deletes "all interserctions (rows) and hence all measures within a measuregroup based on version or other member filters". The measure group is named like <code>[SalesHistory]</code>.</p>
<p>Start: SalesHistory has 3 rows in ScenarioAllPlays and 3 in CurrentWorkingView (Liril Shine - 40, Fructis Shine - 500, Fructis Strong - 500).</p>
<p><b>1. Everything for one version:</b></p>
<pre><code>delete data for model [SalesHistory]
where {Version.[Version Name].[CurrentWorkingView]};</code></pre>
<p>All CurrentWorkingView rows go; the 3 ScenarioAllPlays rows stay.</p>
<p><b>2. One brand\'s SKUs in one version</b> (run on the starting data):</p>
<pre><code>delete data for model [SalesHistory]
where {Version.[Version Name].[CurrentWorkingView],
       [Item].[Brand].[Fructis].relatedmembers([SKU])};</code></pre>
<p>The two Fructis rows go; "Liril Shine - 40 rows will be retained". A filter clause on <code>[Item].[SKU]</code> works too.</p>
<p><b>3. Rows matching a measure condition:</b></p>
<pre><code>delete data for model [SalesHistory]
where {Version.[Version Name].[ScenarioAllPlays],
       ~isnull(Measure.[SalesPrice]),
       Measure.[UnitsSold] &gt; 10};</code></pre>
<p>Only one row matches (Fructis Shine - 500: price 250, 100 units). Fructis Strong - 500 has no price, and Liril has 1 unit.</p>
<p><b>Versus null assignment:</b> a scope with <code>Measure.[X] = null;</code> clears one measure. delete data for model removes the rows, "and hence all measures" of the measure group.</p>
<p><b>Safety:</b> run a select with the same where first and check the rows it returns.</p>
<p><b>SQL comparison:</b> <code>DELETE FROM SalesHistory WHERE Version = 'CurrentWorkingView' AND ...</code>. The where conditions are combined with AND.</p>`,
    tip: 'Contrast it with a null assignment: one clears a measure, the other removes rows for all measures of the group. Then say you always preview with a select first.'
  },
  't25-10': {
    s: 'For a query result, I run the select in the Debugging workspace and click CSV Download or Export to Excel. For a full dump, ExportAll(); writes the Live Server data as dsv files, with variants for only dimensions, models or graphs. I then download the export folder from Data Management, File Management.',
    a: `<p><b>Why files:</b> the Quick Ref says querying is for few rows; "If the number of rows is large one should transfer data using files for download." The browser "may hang if too many rows are pulled".</p>
<p><b>1. One query result</b> ("Download data file"): run the select in the Debugging workspace, for example</p>
<pre><code>Select(Version.[Version Name]*Product.[ProductID]*Customer.[CustomerName]*
  Customer.[City]*{Measure.[UnitPrice], Measure.[UnitSold]});</code></pre>
<p>then click <b>CSV Download</b> or <b>Export to Excel</b>. The Quick Ref names this the DownloadDataFile command, "used to create Excel or text files from an IBPL select query".</p>
<p><b>2. Bulk export</b>: "This command dumps the entire Live Server data in form of dsv files."</p>
<ul>
<li><code>ExportAll();</code> all data in GraphCube.</li>
<li><code>ExportAll() include Dimensions All;</code> only master data (all dimension tables).</li>
<li><code>ExportAll() include Models All;</code> all fact data.</li>
<li><code>ExportAll() include Graphs All;</code> all graph data.</li>
<li><code>ExportAll() include Dimensions All except Product,Customer;</code></li>
<li><code>ExportAll() include dimension Customer include Models [Sales Plan], [Demand Plan];</code></li>
</ul>
<p>Step 2: Data Management workspace → File Management view → download the latest exported folder.</p>
<p><b>Int3 link:</b> in a pipeline you do not click buttons. A GraphCube data node of type IBPL Query runs the select and a Download DSV step writes the result to the data lake (see the IBPL Queries topic).</p>`,
    tip: 'Separate the ad-hoc way (Debugging, CSV Download) from the automated way (Int3 IBPL Query node). Interviewers want to hear that you know both and when each fits.'
  },
  't25-11': {
    s: 'I add include memberproperties with one {level, property} pair per property, without commas between the pairs, and run it with Execute DataSource. To sort by a property I write orderby [Geo].[City].[PinCode] desc; for built-in ones I use .Name or .Key.',
    a: `<p><b>Show properties</b> (IBPL Quick Ref): properties are display information, "not used in aggregation", so a normal select does not return them.</p>
<pre><code>select ([SCSLocation].[Location] * [SCSLocation].[LocationGroup]) on row,
() on column
include memberproperties
    {[SCSLocation].[Location], [PinCode]}
    {[SCSLocation].[Location], [ContactNumber]}
    {[SCSLocation].[LocationGroup], [InChargeName]}
limit 5 ;</code></pre>
<ul>
<li>One <code>{level, property}</code> pair per property, with no comma between the pairs.</li>
<li>Click <b>Execute DataSource</b>, "not execute": plain Execute returns the properties as JSON, "which may be difficult to read".</li>
<li>Result row: Happy Land, PinCode 74871, ContactNumber +1 800-433-7300, LocationGroup Connecticut, InChargeName Mr. Groot.</li>
</ul>
<p><b>Sort by a property:</b></p>
<pre><code>select ([Geo].[Region] * [Geo].[City]) on row, () on column
include memberproperties {[Geo].[City], [PinCode]}
orderby [Geo].[City].[PinCode] desc
limit 10 ;</code></pre>
<p>Bangalore (560001) comes first and Delhi (110001) last. PinCode is a string property here.</p>
<p><b>Built-in properties:</b> "one needs to specify whether it\'s name or key or any other property and not just level attribute", for example <code>orderby [Item].[SKU].Name asc</code> or <code>[Time].[Year-Month].Key asc</code>.</p>
<p><b>Quick way to see all properties of one member:</b> leave out the round brackets, <code>select [Item].[Brand].[Fructis];</code>, which shows Key, Name, DisplayName and the $InActive flag.</p>`,
    tip: 'Mention Execute DataSource versus Execute. It is a small practical detail that shows you have actually run these queries.'
  },
  't25-12': {
    s: 'Relational: ==, != (or &lt;&gt;), &lt;, &lt;=, &gt;, &gt;=, on numbers, strings and dates. Logical: &amp;&amp; (and), || (or), in {...}, and ~ (not). select(11) &lt; "2" is true because the number is turned into the string "11", and as text "11" sorts before "2".',
    a: `<p><b>Relational operators</b> (IBPL Quick Ref): <code>==</code>, <code>!=</code> (<code>&lt;&gt;</code> also works), <code>&lt;</code>, <code>&lt;=</code>, <code>&gt;</code>, <code>&gt;=</code>. "The inputs can be of type date, number or string."</p>
<ul>
<li><code>=</code> is assignment, not comparison. Where a boolean is expected, "the query fails".</li>
</ul>
<p><b>Mixed types: the number becomes a string.</b></p>
<table>
<tr><th>Statement</th><th>Result</th><th>Why</th></tr>
<tr><td><code>select (1.0)=="1";</code></td><td>true</td><td>1.0 becomes "1"</td></tr>
<tr><td><code>select (1.0)=="1.0";</code></td><td>false</td><td>the conversion drops ".0"</td></tr>
<tr><td><code>select(11)&lt;"2";</code></td><td>true</td><td>text "11" sorts before "2"</td></tr>
<tr><td><code>select ToDateTime("08/27/2018 08:30PM")=="2018-08-27T20:30";</code></td><td>true</td><td>compare dates with a yyyy-MM-ddThh:mm string</td></tr>
</table>
<p><b>Logical operators:</b> <code>&amp;&amp;</code>, <code>||</code>, <code>in { }</code> and <code>~</code> (not). Example that combines them in a post-filter:</p>
<pre><code>(Select(Version.[Version Name]*Customer.[CustomerID]*{
  Measure.[UnitSold], Measure.[PaymentMode], Measure.[OrderMode], Measure.[DeliveryMode]})).
filter(~(Measure.[PaymentMode] in {[COD], [Credit Card]})
  &amp;&amp; Measure.[DeliveryMode] in {[2 Day delivery],[Standard Delivery]});</code></pre>
<p>It keeps customers who paid by neither COD nor credit card and chose 2-day or standard delivery (in the result, all Debit Card).</p>
<p><b>Also useful:</b> <code>~Isnull(...)</code> means "is not null", and a condition alone, such as <code>(Measure.[UnitPrice] &lt; 8000) as Transient.Result</code>, returns true or false per row.</p>
<p><b>SQL comparison:</b> the same trap as comparing numbers stored as text: "11" &lt; "2". Convert first (float(), integer(), todatetime()).</p>`,
    tip: 'Give the 11 &lt; "2" example. It is memorable, and it leads naturally to "always convert types before comparing", which is a good habit for any data engineer.'
  },
  't25-13': {
    s: 'round(2.5) gives 2 but round(3.5) gives 4. ceiling(-2.05) is -2 and floor(-2.05) is -3, and floor rejects text. integer cuts towards zero and can read a string. avg skips nulls while avgWithNulls counts them. Sum(a, b) just adds its arguments; it is not a column total.',
    a: `<p><b>Rounding</b> (IBPL Quick Ref examples):</p>
<table>
<tr><th>Function</th><th>Examples</th></tr>
<tr><td><code>round</code></td><td>2.85 → 3, -2.85 → -3, <b>2.5 → 2</b>, -2.5 → -2, <b>3.5 → 4</b>. No text input.</td></tr>
<tr><td><code>ceiling</code></td><td>2.05 → 3, -2.05 → -2</td></tr>
<tr><td><code>floor</code></td><td>2.05 → 2, -2.05 → -3, <code>floor("2.85")</code> → ERROR</td></tr>
<tr><td><code>integer</code></td><td>2.85 → 2, -2.85 → -2. "It can convert string to number also."</td></tr>
<tr><td><code>float</code></td><td>turns a number stored as text into a number: <code>2*float(Measure.[TextPrice])</code></td></tr>
</table>
<p>The round results for 2.5 and 3.5 fit "round half to even" (banker\'s rounding). <em class="uv">(not in the source docs, verify)</em> The Quick Ref itself only says it rounds "to the nearest integer".</p>
<p><b>Averages and nulls:</b> one product has no UnitPrice and a UnitCost of 12,000.</p>
<pre><code>avg(Measure.[UnitPrice], Measure.[UnitCost]) as transient.average
avgWithNulls(Measure.[UnitPrice], Measure.[UnitCost]) as transient.average</code></pre>
<p>avg gives 12,000 (the null is skipped). avgWithNulls gives 6,000 (the null counts).</p>
<p><b>Sum vs +:</b> <code>Sum(Measure.[UnitCost], Measure.[UnitPrice])</code> gives the same result as <code>Measure.[UnitCost] + Measure.[UnitPrice]</code> in the Quick Ref example. "It doesn\'t give the sum of the all data in the Measure instead it adds the 2 measures." With <code>+</code>, a null measure makes the result null, so coalesce each side.</p>
<p><b>Others:</b> <code>min</code>, <code>max</code>, <code>abs</code>, <code>safedivide(a,b,default)</code>, <code>coalesce(a,b,...)</code>.</p>`,
    tip: 'Lead with round(2.5) = 2. It is a classic surprise, and saying you would test rounding before using it in a financial calculation shows care.'
  },
  't25-14': {
    s: 'Because Time.[Day].[30] is a member selection, while .filter(#.Name == "30") is an attribute selection, and ancestorsAtLevel and descendantsAtLevel work only on the filter form in the Quick Ref examples. ancestor() is the opposite: it works on the direct member form and errors on the filter form. It takes a hierarchy name and a number of levels.',
    a: `<p><b>Two ways to pick a member</b> (IBPL Quick Ref, explanation section):</p>
<ol>
<li><code>[Dimension].[Attribute].[Member]</code>: member selection.</li>
<li><code>[Dimension].[Attribute].filter(#.Name == [Member])</code>: attribute selection, "just filtering the row" of the level attribute.</li>
</ol>
<p>"Although these seem to be similar but they are not same." <code>select [Time].[Week].[3];</code> and <code>select [Time].[Week].filter(#.Name == [3]);</code> return different column sets.</p>
<p><b>ancestorsAtLevel / descendantsAtLevel</b> work on the filter form:</p>
<ul>
<li><code>Select Time.[Day].[30].ancestorsAtLevel([Week]);</code> error</li>
<li><code>Select Time.[Day].filter(#.Name == "30").ancestorsAtLevel([Week]);</code> returns 5</li>
<li><code>Select Time.[Week].filter(#.Name == [5]).descendantsAtLevel([Day]);</code> returns 27, 28, 29, 30, 31</li>
<li><code>Select Time.[Week].[5].descendantsAtLevel([Day]);</code> error</li>
</ul>
<p><b>ancestor / children</b> take a hierarchy and work on the direct member form:</p>
<pre><code>Select(Version.[Version Name]*Product.[SubCategory].[Table].
  ancestor(Product.[Product],1)*{Measure.[UnitSold]});</code></pre>
<p>It returns the category Furniture with 134 units. The same with <code>.filter(#.Name ==[Table])</code> gives an error. <code>Customer.[State].[Uttar Pradesh].children(Customer.[Customer Hierarchy])</code> lists its cities.</p>
<p><b>An alternative:</b> <code>relatedmembers([Level])</code> goes up or down and works on a filtered set, for example <code>Customer.[CustomerName].filter(#.Name in {[Jacqueline Fernandes], [Rajnikanth]}).relatedmembers([City])</code> → Mumbai, Chennai.</p>
<p><b>Note on the source:</b> the Quick Ref closes by calling ancestor and children "attribute analytic" functions and AncestorAtLevel and DescendantAtLevel "member analytic", while its own headings group them the other way round. The examples (which form works, which errors) are the reliable part.</p>`,
    tip: 'Do not try to recite the labels; the source itself mixes them. Explain the two selection forms and say you would test which one a function accepts.'
  },
  't25-15': {
    s: 'I use a cartesian scope with the two SKUs filtered by name and all Year members, setting SKUByYear = 1. A select on the same scope shows 8 rows for 4 years. Then a regular scope on one SKU sets SKUByYear = null, and the select drops to 4 rows.',
    a: `<p><b>Step 1: check that nothing exists</b> (IBPL Quick Ref):</p>
<pre><code>select ([Version].[Version Name].[CurrentWorkingView] * [Time].[Year] *
    [Item].[SKU].filter(#.Name in {"Liril Fresh - 75", "Fructis Shine - 100"}) *
    {Measure.[SKUByYear]})
    limit 10;</code></pre>
<p>Zero rows: the intersections do not exist yet.</p>
<p><b>Step 2: create them with a cartesian scope</b> (a regular scope would not create rows):</p>
<pre><code>cartesian scope: ([Version].[Version Name].[CurrentWorkingView] * [Time].[Year] *
    [Item].[SKU].filter(#.Name in {"Liril Fresh - 75", "Fructis Shine - 100"}));
    Measure.[SKUByYear] = 1;
end scope;</code></pre>
<p>The select now returns <b>8 rows</b>: 2 SKUs × 4 years (2016 to 2019). Only SKU is filtered, so every Year member is used. That is the cartesian risk in small form.</p>
<p><b>Step 3: remove the values for one SKU</b> with a regular scope and a null assignment:</p>
<pre><code>scope: ([Version].[Version Name].[CurrentWorkingView] * [Time].[Year] *
        [Item].[SKU].[Liril Fresh - 75]);
    Measure.[SKUByYear] = null;
end scope;</code></pre>
<p>The select returns <b>4 rows</b>, all Fructis Shine - 100.</p>
<p><b>Points to say:</b></p>
<ul>
<li>Filter every dimension you can in a cartesian scope; "Fact file upload might be a preferable method to create large number of specific intersections."</li>
<li>Null assignment is how the Quick Ref erases data ("Erase data for certain measures while doing development or in case of errors").</li>
<li>Run the same select before and after each step.</li>
</ul>`,
    tip: 'Narrate the row counts: 0, then 8, then 4. Checking counts after every step is the habit the interviewer wants to see.'
  },
  't25-16': {
    s: 'Number formats use symbols: comma for thousands, a dot with zeros for decimals, $ for the locale currency, a trailing a for k/m, % for a percentage and ; to give negatives their own format. So ,.00;(,.00) shows 1,234,567.13 and negatives as (9,875.23); #.00 a shows 1.23 m. Date formats use tokens like yyyy, MM, dd, HH, mm, tt.',
    a: `<p><b>Number format symbols</b> (IBPL Quick Ref):</p>
<table>
<tr><th>Symbol</th><th>Meaning</th></tr>
<tr><td><code>;</code></td><td>separates the positive format from the negative format</td></tr>
<tr><td><code>,</code></td><td>thousands separator: 12345 → 12,345</td></tr>
<tr><td><code>$</code></td><td>currency marker, follows the tenant language ($ in en-US, ₹ in en-IN)</td></tr>
<tr><td><code>.000</code></td><td>fixed decimals, pads with zeros (2.1 → 2.100)</td></tr>
<tr><td><code>.[000]</code></td><td>maximum decimals, no padding (2.1 → 2.1)</td></tr>
<tr><td>trailing <code>a</code></td><td>short form: 1.1m, 78k</td></tr>
<tr><td>trailing <code>o</code></td><td>ordinal: 1st, 34th</td></tr>
<tr><td>trailing <code>%</code></td><td>percentage (multiplies by 100)</td></tr>
</table>
<p>"There should always be a character before decimal point. Generally #, 0 are used."</p>
<p><b>Worked examples</b> for 1234567.1256 and -9875.23:</p>
<ul>
<li><code>,.00</code> → 1,234,567.13 and -9,875.23</li>
<li><code>,.00;(,.00)</code> → 1,234,567.13 and (9,875.23), accounting style</li>
<li><code>#.00 a</code> → 1.23 m and -9.86 k</li>
<li><code>$ ,.00</code> → $ 1,234,567.13 and -$ 9,875.23</li>
</ul>
<p><b>Date-time format tokens:</b> d/dd (day), ddd/dddd (Thu, Thursday), M/MM/MMM/MMMM (8, 08, Aug, August), yy/yyyy, h/hh (12-hour), H/HH (24-hour), m/mm (minute), tt (AM/PM), f.. (fractions of a second), z/zz/zzz (time zone). "Anything else mentioned in datetime display format will be displayed as it is."</p>
<p>Example for Thu 30 August 2018 8:42:54: <code>dd-MMM-yyyy HH:mm</code> → 30-Aug-2018 08:42; <code>yyyy-MM-dd</code> → 2018-08-30; <code>h:mm:ss tt</code> → 8:42:54 AM. The Quick Ref gives the default display format as <code>yyyy-MM-ddThh:mm:ss.ffffffzzz</code>.</p>
<p><b>Trap:</b> MM is month and mm is minute.</p>`,
    tip: 'Mention the MM versus mm trap and the accounting format with brackets. Small, concrete details stick with interviewers.'
  },
  't25-17': {
    s: 'grant read access Access_to_NewPrice_Brand_notColgate to roles [Role2] for measure [NewPrice] using scope(Item.[Brand].filter(#.Name != "Colgate")); Before that, the data role must exist and be assigned to the user. After adding or editing any data security rule, run resetaccesscontrol;',
    a: `<p><b>The rule</b> (IBPL Quick Ref):</p>
<pre><code>grant read access Access_to_NewPrice_Brand_notColgate to roles [Role2]
for measure [NewPrice] using scope(Item.[Brand].filter(#.Name != "Colgate"));

resetaccesscontrol;</code></pre>
<p><b>Syntax pattern:</b> <code>grant | deny</code> + <code>read | write</code> + <code>access &lt;rule name&gt; to roles &lt;role&gt; for</code> + <code>dimension | attribute | model | plan | measure &lt;entity&gt;</code>, optionally <code>using scope (...)</code>. "In scope only one dimension can be used."</p>
<p><b>Why it is needed:</b> the defaults are Dimension and Attribute: read only, write denied; Plan, Measure and Model: no access. So without a grant, the user sees no NewPrice data.</p>
<p><b>The full setup:</b></p>
<ol>
<li>Create a data role: User Management → Manage User → Authorization Groups → <b>DATA</b> tab → add a record.</li>
<li>Assign the role to the user (Users tab, authorization group) and save.</li>
<li>Write the rule in the Designer workspace → Rules tab → Data Security rules.</li>
<li>Run <code>resetaccesscontrol;</code> "to reset and imply the changes made for the user workspace".</li>
</ol>
<p>A UI role (Authorization Groups → UI tab, added to the workspace) only lets the user see the workspace; "To view them, data role and data security rules has to be defined."</p>
<p><b>Related examples:</b> <code>deny read access dimension_denied to roles [Role2] for dimension [Product];</code> and <code>grant write access measure_write to roles [Role2] for measure [NewPrice];</code></p>`,
    tip: 'Finish with resetaccesscontrol. Forgetting it is an easy reason for a correct rule to seem not to work.'
  },
  't25-18': {
    s: 'Graph data is stored on edges of a relationship type. I select From. and To. level attributes on rows, the edge properties as Edge.[RelationshipType].[Property] on columns, and put RelationshipType.[Name] and the version in the where clause.',
    a: `<p><b>Background</b> (IBPL Quick Ref): fact data includes "both measure values and edge values". Graph data is mentioned separately "mainly to differentiate edges (of graphs) from measures".</p>
<p><b>Example: Production Pegging</b>, an edge from (Item, Location, Activity, FiscalWeek, Lot) to (Item, Location, Order, FiscalWeek, Customer):</p>
<pre><code>Select (From.[Time].[Fiscal Week] * From.[Activity].[Activity] *
  From.[Item].[Item] * From.[Location].[Location] * From.[Lot].[Lot ID] *
  To.[Customer].[Customer Name] * To.[Item].[Item] * To.[Location].[Location] *
  To.[Order].[Order Name] * To.[Time].[Fiscal Week]) on row,
({Edge.[Production_Pegging].[Material Production Pegged Quantity],
  Edge.[Production_Pegging].[MaterialConstraintQty],
  Edge.[Production_Pegging].[MaterialConstraintType]}) on column
where {RelationshipType.[Production_Pegging], Version.[Version Name]};</code></pre>
<ul>
<li><code>From.</code> and <code>To.</code> say which end of the edge a level belongs to. Item, Location and Fiscal Week appear on both ends.</li>
<li>Edge properties are written <code>Edge.[RelationshipType].[Property]</code>, the way measures use <code>Measure.[...]</code>.</li>
<li>The where clause names the relationship type and the version.</li>
</ul>
<p>Each result row is one pegging link, for example an activity at Plant_1 in week W01-2015 pegged to Order_1 for customer Cust_1 with 400 units. Some rows carry a constraint type such as MaterialShort.</p>
<p>The Quick Ref shows the same pattern for <code>Consumption_Pegging</code> with the edge property Material Consumption Pegged Quantity.</p>
<p><b>Not in the source:</b> the "graph scope" heading has no scope code, and "delete data for relationshiptype" has no text. Only the select is documented.</p>
<p><b>Int3 link:</b> GraphCube data nodes can be of type Graph for inbound loads (see the IBPL Queries topic), so the From/To idea is worth knowing.</p>`,
    tip: 'Explain From and To as the two ends of a link. Then say edges are like measures on a link instead of on an intersection.'
  }
});
