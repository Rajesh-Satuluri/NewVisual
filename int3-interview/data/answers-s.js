window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* t27: IBPL Coding Lab, batch 2 */

  't27-11': {
    s: 'Pegging is graph data, so I query edges, not measures. Each level gets a From or To prefix to say which end of the link it is on. The edge properties go in the column braces as Edge, then the relationship type, then the property. The where clause names RelationshipType Production_Pegging and the version. Each row is one link from an activity to an order.',
    a: `<p><b>The query</b></p>
<p>The Quick Ref's Production Pegging query, with the version pinned to the current working view:</p>
<pre><code>Select (From.[Time].[Fiscal Week] * From.[Activity].[Activity] *
        From.[Item].[Item] * From.[Location].[Location] * From.[Lot].[Lot ID] *
        To.[Customer].[Customer Name] * To.[Item].[Item] * To.[Location].[Location] *
        To.[Order].[Order Name] * To.[Time].[Fiscal Week]) on row,
({Edge.[Production_Pegging].[Material Production Pegged Quantity],
  Edge.[Production_Pegging].[MaterialConstraintQty],
  Edge.[Production_Pegging].[MaterialConstraintType]}) on column
where {RelationshipType.[Production_Pegging],
       Version.[Version Name].[CurrentWorkingView]};</code></pre>
<p>A shorter version for "which orders does each activity feed", with only the two ends I care about:</p>
<pre><code>Select (From.[Activity].[Activity] * To.[Order].[Order Name]) on row,
({Edge.[Production_Pegging].[Material Production Pegged Quantity]}) on column
where {RelationshipType.[Production_Pegging],
       Version.[Version Name].[CurrentWorkingView]};</code></pre>
<p>The source only shows the full list of From and To levels. Whether you can leave levels out of an edge query, and how the edge values then combine, is not documented <em class="uv">(not in the source docs, verify)</em>.</p>
<p><b>Line by line</b></p>
<ul>
<li><code>From.[Activity].[Activity]</code>: the source end of the link. In the Quick Ref graph, From is Item, Location, Activity, Fiscal Week and Lot.</li>
<li><code>To.[Order].[Order Name]</code>: the target end. To is Item, Location, Order, Fiscal Week and Customer. Item, Location and Fiscal Week sit on both ends, so the prefix is what tells them apart.</li>
<li><code>Edge.[Production_Pegging].[...]</code>: edge properties are written like measures, but with <code>Edge.</code> and the relationship type in front.</li>
<li><code>RelationshipType.[Production_Pegging]</code> in the where clause: picks the graph. The Quick Ref's example puts the whole <code>Version.[Version Name]</code> attribute there. I pin it to one version so the result is not mixed across versions.</li>
<li>Small source mismatch: the From/To table above the query lists <code>Customer.[CustomerID]</code> and <code>Time.[FiscalWeek]</code>, but the query itself uses <code>[Customer Name]</code> and <code>[Fiscal Week]</code>. I trust the query and check the names in the model before running it.</li>
</ul>
<p><b>What you get</b></p>
<p>Rows from the Quick Ref's result (some columns left out):</p>
<table>
<tr><th>From Week</th><th>Activity</th><th>From Item</th><th>To Order</th><th>To Week</th><th>Pegged Qty</th><th>Constraint Qty</th><th>Constraint Type</th></tr>
<tr><td>W01-2015</td><td>BOH Activity</td><td>RM_1</td><td>Order_1</td><td>W04-2015</td><td>400</td><td></td><td></td></tr>
<tr><td>W01-2015</td><td>BOH Activity</td><td>RM_1</td><td>Order_2</td><td>W31-2015</td><td>200</td><td></td><td></td></tr>
<tr><td>W02-2015</td><td>FG_1 - Shipment via Water from Plant_1 to DC_1</td><td>FG_1</td><td>Order_1</td><td>W04-2015</td><td></td><td>400</td><td>LeadtimePlanBeforeCurrent</td></tr>
<tr><td>W25-2015</td><td>Expected Receipt Activity(1)</td><td>RM_1</td><td>Order_2</td><td>W31-2015</td><td></td><td>200</td><td>MaterialShort</td></tr>
</table>
<p>Read it as a chain: raw material RM_1 on hand feeds Order_1 (400) and Order_2 (200). Some links carry no pegged quantity but a constraint instead, which tells you why the order is at risk.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Writing <code>Measure.[Material Production Pegged Quantity]</code>. It is an edge property, so it needs <code>Edge.[Production_Pegging].</code> in front.</li>
<li>Leaving out the From or To prefix on Item, Location or Fiscal Week. Those levels exist on both ends.</li>
<li>Forgetting <code>RelationshipType.[...]</code> in the where clause. The model can hold several graphs; the Quick Ref also has <code>Consumption_Pegging</code> with its own property, Material Consumption Pegged Quantity.</li>
<li>Expecting to write edges with a scope from the same doc. The "graph scope" heading in the Quick Ref has only this select under it, and "delete data for relationshiptype" has no text at all.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Only the links that have a constraint?"</b> Post-filter on the constraint type, the same way the Quick Ref post-filters a text measure with <code>!=</code>:</p>
<pre><code>(Select (From.[Activity].[Activity] * To.[Order].[Order Name]) on row,
 ({Edge.[Production_Pegging].[MaterialConstraintQty],
   Edge.[Production_Pegging].[MaterialConstraintType]}) on column
 where {RelationshipType.[Production_Pegging],
        Version.[Version Name].[CurrentWorkingView]}
).filter(~Isnull(Edge.[Production_Pegging].[MaterialConstraintType]));</code></pre>
<p>The docs show <code>~Isnull</code> on measures, not on edge properties <em class="uv">(not in the source docs, verify)</em>. In the sample above it would keep the shipment row (LeadtimePlanBeforeCurrent) and the expected-receipt row (MaterialShort).</p>`,
    tip: 'Say "edges are measures on a link, not on an intersection" and then name the three parts: From and To prefixes, Edge.[RelationshipType].[Property], and RelationshipType in the where clause. Reading one row out loud as a chain (RM_1 feeds Order_1 with 400) shows you have actually looked at pegging output.'
  },

  't27-12': {
    s: 'I select Version Name crossed with Consensus Forecast, with a where clause that keeps only rows holding a forecast. A select only returns intersections with data, so versions without a forecast drop out. I put that query in the DataSources tab, give the field binding source datasource with the same key, and set valueField and textField to the version column after checking the header with Execute as datasource.',
    a: `<p><b>The query</b></p>
<p>Data source query (DataSources tab, name <code>VCF</code>):</p>
<pre><code>select ([Version].[Version Name] * {Measure.[Consensus Forecast]})
where {~isnull(Measure.[Consensus Forecast])};</code></pre>
<p>The same with the Action Button Guide's own condition, if "has data" means a positive forecast:</p>
<pre><code>select ([Version].[Version Name] * {Measure.[Consensus Forecast]})
where {Measure.[Consensus Forecast] &gt; 0};</code></pre>
<p>Field binding (FieldBindings tab):</p>
<pre><code>fieldName      : SourceVersion
type           : picklistDropdown
selectionType  : single
source         : datasource
key            : VCF            (must equal the data source name)
valueField     : (the version column header, from Execute as datasource)
textField      : (same column, or a display column if the output has one)</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>[Version].[Version Name]</code>, the whole attribute: this is the version filter and the output column at once. The Quick Ref uses the whole attribute the same way, and a select at Version grain alone is fine: its "with calculated members" example returns one Unit Price value for the current working view.</li>
<li><code>{Measure.[Consensus Forecast]}</code>: the measure is there only to decide which versions have data. Each version's value is rolled up from all items.</li>
<li><code>~isnull(...)</code> in the where clause: keeps stored rows where the forecast is not null. The Quick Ref uses exactly this inside a where clause (in its delete data example). <code>&gt; 0</code> is stricter: a version holding only zero forecasts would drop out.</li>
<li><code>key</code> = data source name: this is what links the field to the query. The Guide's fact-select example calls its data source <code>FSQ</code> and uses it as the key.</li>
<li><code>valueField</code> and <code>textField</code>: with more than one output column you must name the column to use. In the Guide's fact select the column is the attribute itself (<code>Item</code> for both fields). Run the query in the Debugging workspace with <b>Execute as datasource</b> to see the exact header before you type it.</li>
</ul>
<p><b>What you get</b></p>
<p>Illustrative: if CurrentWorkingView and two scenarios hold a forecast and an archive version does not, the form shows three versions.</p>
<table>
<tr><th>Version Name</th><th>Consensus Forecast</th></tr>
<tr><td>CurrentWorkingView</td><td>(total)</td></tr>
<tr><td>Scenario A</td><td>(total)</td></tr>
<tr><td>Scenario B</td><td>(total)</td></tr>
</table>
<p>In the rule, the chosen version is used as <code>Version.[Version Name]{{#filter SourceVersion}}</code>. The Guide's log shows a single pick turning into <code>Version.[Version Name].Filter( #.Name == "Test12")</code>, so the rule gets the version name.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Typing a valueField that does not match the column header exactly. Always check with Execute as datasource.</li>
<li>Using the Members binding instead. Members can filter by an expression or named set, but it cannot filter on fact data. The Guide says fact-select cases can only be done with a data source.</li>
<li>Passing the name to a command that needs the key. <code>CreateScenario({{Source}}, 1, "{{Target}}")</code> takes the source version's key. The Guide gets it with a member query, <code>Select [Version].[Version Name].filter(#.Key!=0);</code>, and valueField <code>Key</code>, textField <code>DisplayName</code>. Whether a fact query like mine also returns a Key column is not shown <em class="uv">(not in the source docs, verify)</em>.</li>
<li>A big data source on every form open. The query runs on the live server each time the form loads, and it shows in the LS logs, so keep it light.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Scenarios only, not the current working view?"</b> Add the Guide's key filter to the version set (key 0 is the current working view in the Guide's model):</p>
<pre><code>select ([Version].[Version Name].filter(#.Key != 0) * {Measure.[Consensus Forecast]})
where {~isnull(Measure.[Consensus Forecast])};</code></pre>
<p>If a second field must then list the items with a forecast in the picked version, that field needs <code>cascadeFrom: SourceVersion</code>. Without it the form does not open (the Guide's FAQ shows "Error Code: 500" plus the data source name).</p>`,
    tip: 'Mention that you check the column header with Execute as datasource before filling valueField. It is the most common reason a datasource field comes up empty, and saying it shows you have configured these yourself.'
  },

  't27-13': {
    s: 'Formatting is not done with a function in the select. It is a format string on the measure. For sales I use comma dot zero zero, a semicolon, then the same in brackets, so 9,875.23 negative shows as (9,875.23). For a date measure I set the format to dd-MMM-yyyy, which shows 30-Aug-2018. And I remember MM is month while mm is minute.',
    a: `<p><b>The query</b></p>
<p>The format strings (set in the measure's Format field):</p>
<pre><code>Sales (number)      : ,.00;(,.00)
Order Date (date)   : dd-MMM-yyyy</code></pre>
<p>The query itself does not change; the format controls how the value is shown:</p>
<pre><code>select (Version.[Version Name].[CurrentWorkingView] * [Item].[SKU]
        * [Time].[Year-Month] * {Measure.[Sales]});</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>,</code>: a comma anywhere in the format turns on the thousands separator (12345 shows as 12,345).</li>
<li><code>.00</code>: exactly two decimals, padded with zeros. <code>.[00]</code> would mean "at most two", without padding.</li>
<li><code>;</code>: the part before is for positive numbers, the part after for negative numbers.</li>
<li><code>(,.00)</code>: the negative format. The brackets are printed around the number, accounting style.</li>
<li><code>dd-MMM-yyyy</code>: two-digit day, three-letter month, four-digit year. The dashes are printed as they are; the Quick Ref says any other character in a date format is shown unchanged.</li>
<li>Where it lives: in the Intermediate course, the measure form has a Format field. Date measures there use <code>yyyy-MM-dd</code>, and Unit Price ($) uses <code>$ 0.00;</code>. The Quick Ref describes the strings but not where to enter them. Whether a widget can override the measure format is not covered <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>What you get</b></p>
<p>Source numbers (Quick Ref, for 1234567.1256 and -9875.23, and for 30 Aug 2018 / 6 Oct 2018):</p>
<table>
<tr><th>Format</th><th>Positive</th><th>Negative</th></tr>
<tr><td>,.00;(,.00)</td><td>1,234,567.13</td><td>(9,875.23)</td></tr>
<tr><td>,.00;</td><td>1,234,567.13</td><td>-9875</td></tr>
<tr><td>;,.00</td><td>1234567</td><td>-9,875.00</td></tr>
<tr><td>#.00 a;( ,.00)</td><td>1.23 m</td><td>(9,875.23)</td></tr>
</table>
<table>
<tr><th>Format</th><th>30 Aug 2018 8:42:54</th><th>6 Oct 2018 23:01:08</th></tr>
<tr><td>dd-MMM-yyyy</td><td>30-Aug-2018</td><td>06-Oct-2018</td></tr>
<tr><td>dd-MMM-yy</td><td>30-Aug-18</td><td>06-Oct-18</td></tr>
<tr><td>dd-mm-yyyy (wrong)</td><td colspan="2">mm is minutes, so the middle shows 42 and 01</td></tr>
</table>
<p>The last row is worked out from the token table (m and mm are minutes), not shown as a row in the doc.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Leaving the negative part empty. <code>,.00;</code> shows negatives as -9875, with no separator and no decimals. The part after the semicolon really is a separate format.</li>
<li>Starting with the decimal point. "There should always be a character before decimal point", usually # or 0. <code>.00</code> shows 1234567.1256 as .13.</li>
<li>Lowercase mm for the month, or D for the day. The Quick Ref marks capital D as "non recognizable".</li>
<li>Trusting every row of the doc's table. Its <code>#.0000</code> row shows -9857.2300 for an input of -9875.23, a typo. Test the format on a few values in the tenant.</li>
<li>Reaching for ToString. In the docs it only turns a value into text (<code>ToString("2+3")</code> gives 2+3) and takes no format argument.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"The date arrives as the text 27-Aug-2018. Can IBPL read it?"</b> Yes. In the Quick Ref's ToDateTime table, <code>ToDateTime("27-Aug-2018")</code> equals 2018-08-27T00:00 (true), because the month is written in words. <code>27-08-2018</code> and <code>18-08-27</code> give ERROR: a leading two-digit number is read as the month. So display format and parsing are two separate problems.</p>`,
    tip: 'Say "format is display only, the stored value does not change" and give the ,.00;(,.00) example with its (9,875.23) result. Then add the MM versus mm trap. Two exact details beat a long list of symbols.'
  },

  't27-14': {
    s: 'First thing I check is the version. The Quick Ref says the version filter is mandatory and a measure query without it fetches 0 rows, with no error. If the version is there, I check it points at the right member, then I remove where conditions one at a time, because they are all ANDed and they apply to the stored rows before any roll-up.',
    a: `<p><b>The query</b></p>
<p>Broken:</p>
<pre><code>select ([Item].[SKU] * [Time].[Year-Month] * {Measure.[Sales], Measure.[Price]})
limit 5;</code></pre>
<p>Fixed (either form):</p>
<pre><code>select (Version.[Version Name].[CurrentWorkingView] * [Item].[SKU]
        * [Time].[Year-Month] * {Measure.[Sales], Measure.[Price]})
limit 5;

select ([Item].[SKU] * [Time].[Year-Month] * {Measure.[Sales], Measure.[Price]})
where {Version.[Version Name].Filter(#.Key == 0)}
limit 5;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li>The broken query is valid syntax, so nothing warns you. The Quick Ref: "Version filter is mandatory. If skipped 0 rows will be fetched."</li>
<li>Fix 1 puts the version in the grain. <code>&amp;CWV</code> does the same if the tenant defines that named set.</li>
<li>Fix 2 filters by key. Key 0 is the current working view <i>in the Quick Ref's model</i>. If you are not sure of the key, use the name; the doc says Name can be used when the key is not known.</li>
<li><code>[Version].[Version Name]</code> without a member also counts: it returns every version, as in the Quick Ref's first measure query.</li>
</ul>
<p><b>What you get</b></p>
<table>
<tr><th>Query</th><th>Rows</th></tr>
<tr><td>Broken (no version)</td><td>0, no error</td></tr>
<tr><td>Fixed</td><td>Up to 5 rows of Version, SKU, Year-Month, Sales, Price</td></tr>
</table>
<p>If the version is present and you still get 0, this is my order of checks:</p>
<ol>
<li><b>Wrong version.</b> The data was loaded or calculated in a scenario, and you are looking at CurrentWorkingView, or the reverse. Swap in <code>[Version].[Version Name]</code> to see all versions.</li>
<li><b>One impossible where condition.</b> All conditions in the where clause are joined with a logical AND, so one condition that matches nothing empties the whole result.</li>
<li><b>A total-level threshold in the where clause.</b> The where clause filters stored, granular rows. <code>where {Measure.[Sales] &gt; 100000}</code> on a brand query can return 0 rows even when brand totals are far above it, because no single SKU-month row reaches it. Use a post-filter.</li>
<li><b>Text instead of a number.</b> <code>Measure.[Sales] &gt; "500"</code> compares as text (the Quick Ref: <code>11 &lt; "2"</code> is true), which can wrongly drop every row. Compare numbers with numbers <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>No intersections.</b> A select returns only intersections that hold data. The Quick Ref's SKUByYear query "returns zero records to start with", until a cartesian scope creates the rows.</li>
</ol>
<p><b>Common mistakes</b></p>
<ul>
<li>Assuming "no version means all versions", as a missing WHERE does in SQL.</li>
<li>Hard-coding <code>#.Key == 0</code> on a tenant where you have not checked the key.</li>
<li>Debugging inside the pipeline first. Run the exact query in the Debugging workspace; if it is 0 there, the problem is the query, not the download.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"How do you prove the data is there before blaming the query?"</b> Strip the query down: keep the version and one measure, drop the where clause and any filters, and add <code>limit 5</code>. If rows come back, add the filters back one by one; the one that takes you to 0 is the bug. The Quick Ref recommends a limit on every select anyway, because the browser can hang if too many rows come back.</p>`,
    tip: 'Answer "version filter" in the first five words. Then show you have a method: strip the query, add filters back one at a time, and know that where conditions are ANDed and work on granular rows.'
  },

  't27-15': {
    s: 'Writing the SKU with dot notation is a member selection, and ancestorsAtLevel errors on that form. It works on an attribute selection, so fix one is SKU dot filter where Name equals X, then ancestorsAtLevel Brand. Fix two is relatedmembers Brand, which goes up or down. The Quick Ref shows the same pattern with Day 30 and Week.',
    a: `<p><b>The query</b></p>
<p>Broken:</p>
<pre><code>select [Item].[SKU].[Liril Fresh - 75].ancestorsAtLevel([Brand]);</code></pre>
<p>Fix 1, attribute selection with filter:</p>
<pre><code>select [Item].[SKU].filter(#.Name == "Liril Fresh - 75").ancestorsAtLevel([Brand]);</code></pre>
<p>Fix 2, relatedmembers:</p>
<pre><code>select [Item].[SKU].[Liril Fresh - 75].relatedmembers([Brand]);</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>[Item].[SKU].[Liril Fresh - 75]</code> is a <b>member selection</b>. <code>[Item].[SKU].filter(#.Name == ...)</code> is an <b>attribute selection</b>: it filters the rows of the level. The Quick Ref stresses that they "seem to be similar but they are not same".</li>
<li>Its own example: <code>Time.[Day].[30].ancestorsAtLevel([Week])</code> gives an error; <code>Time.[Day].filter(#. Name == "30").ancestorsAtLevel([Week])</code> returns 5. descendantsAtLevel behaves the same way. My broken query is that pattern with SKU and Brand.</li>
<li>Fix 1 also scales: <code>filter(#.Name in {[A], [B]})</code> takes several SKUs at once. The Quick Ref returns "2, 1, 5" for days 12, 1 and 30.</li>
<li>Fix 2: relatedmembers moves up or down the hierarchy. The Quick Ref uses it on the direct member form going down (<code>[Item].[Brand].[Fructis].relatedmembers([SKU])</code>) and on a filtered set going up. I have not seen the direct form going up in the docs <em class="uv">(not in the source docs, verify)</em>.</li>
<li>Option 3, <code>ancestor(hierarchy, 1)</code>, works the other way round: fine on the direct member form, error on the filter form. It needs the hierarchy name, and the Item hierarchy name is not in the docs <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>What you get</b></p>
<table>
<tr><th>Query</th><th>Result</th></tr>
<tr><td>Broken</td><td>error</td></tr>
<tr><td>Fix 1 or Fix 2</td><td>the SKU's brand (Liril, going by the Quick Ref's SKU names; illustrative)</td></tr>
<tr><td>Source example: Day 30 direct / filter</td><td>error / 5</td></tr>
<tr><td>Source example: ancestor on SubCategory Table direct / filter</td><td>Furniture, 134 units / error</td></tr>
</table>
<p><b>Common mistakes</b></p>
<ul>
<li>Swapping the rules for ancestor and ancestorsAtLevel. Remember them as a pair: the "AtLevel" functions want the filter form; ancestor and children want the direct member form plus a hierarchy name.</li>
<li>Trusting the doc's labels. Its closing line calls ancestor and children "attribute analytic" and the AtLevel functions "member analytic", but its section headings group them the other way. The examples are the reliable part.</li>
<li>Using it in a measure query and expecting the SKU's own sales. <code>&amp;CWV * [Item].[SKU].filter(...).ancestorsAtLevel([Brand]) * {Measure.[Sales]}</code> puts Brand in the grain, so I would expect the whole brand's sales, not this SKU's <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Which fix do you use in real code?"</b> relatedmembers, for two reasons. It works in both directions, so the code reads the same going up or down. And it works on sets: the Quick Ref uses <code>Customer.[CustomerName].filter(#.Name in {[Jacqueline Fernandes], [Rajnikanth]}).relatedmembers([City])</code> inside a measure query and gets Mumbai 59 and Chennai 29 units. I keep the filter-plus-ancestorsAtLevel form for when the interviewer asks for that function by name.</p>`,
    tip: 'Use the words "member selection" and "attribute selection". That shows you know why it fails, not just the workaround. Then quote the Day 30 example: error on the direct form, 5 on the filter form.'
  },

  't27-16': {
    s: 'The Quick Ref says between cannot be run together with the measures; the same range should be written with filter and comparison operators. So I replace between Week 2 and Week 4 with a filter on the Week key, or with Name in 2, 3, 4 for a short list. I also mention that the Intermediate tutorial does use between with a measure, so the sources disagree and I test it on the tenant.',
    a: `<p><b>The query</b></p>
<p>Broken (per the Quick Ref):</p>
<pre><code>select (Version.[Version Name] * between(Time.[Week].[2], Time.[Week].[4])
        * {Measure.[UnitSold]});</code></pre>
<p>Rewrite 1, short list of names:</p>
<pre><code>select (Version.[Version Name] * Time.[Week].filter(#.Name in {[2], [3], [4]})
        * {Measure.[UnitSold]});</code></pre>
<p>Rewrite 2, a key range (scales to long ranges):</p>
<pre><code>select (Version.[Version Name]
        * Time.[Week].filter(#.Key &gt;= Time.[Week].filter(#.Name == [2]).element(0).Key
                          &amp;&amp; #.Key &lt;= Time.[Week].filter(#.Name == [4]).element(0).Key)
        * {Measure.[UnitSold]});</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>between(a, b)</code> returns the members whose key or element position is from a to b, inclusive. On its own, <code>Select Between(Time.[Week].[2], Time.[Week].[4]);</code> returns 2, 3, 4.</li>
<li>The Quick Ref's note: the same can be done "using filter function and operators", because between does not allow you to run the query "along with corresponding measures".</li>
<li>Rewrite 1: <code>#.Name in {...}</code> is the plain member filter. Fine for a handful of weeks.</li>
<li>Rewrite 2: compares each week's key with the keys of the two end weeks. The pattern is from the Intermediate tutorial, which filters quarters with <code>#.Key &lt; [Time].[Quarter].filter(#.[Quarter$IsCurrent] == True).element(0).Key</code>. Time keys are dates in the Quick Ref model (Week 3 has key 2018-08-13), so a key range is a date range.</li>
<li><code>element(0)</code> turns the one-member set into a single member so <code>.Key</code> can be read; index starts at 0.</li>
</ul>
<p><b>What you get</b></p>
<p>Weeks 2, 3 and 4 with their UnitSold. Source values for two of them: week 4 has 119 units (the leadoffset and ancestor examples); week 2 is not printed in the doc.</p>
<table>
<tr><th>Version Name</th><th>Week</th><th>UnitSold</th></tr>
<tr><td>CurrentWorkingView</td><td>2</td><td>(value)</td></tr>
<tr><td>CurrentWorkingView</td><td>3</td><td>(value)</td></tr>
<tr><td>CurrentWorkingView</td><td>4</td><td>119</td></tr>
</table>
<p><b>Sources disagree</b></p>
<ul>
<li>Quick Ref (Between, p. 77): between cannot run with measures; use filter.</li>
<li>Intermediate IBPL tutorial (840 Mod 05, p. 4-5): crosses <code>between([Time].[Quarter].[01-01-2024], [Time].[Quarter].[10-01-2025])</code> with Product Category, Version and <code>Measure.[Order Quantity]</code>, and again with <code>.leadoffset(3)</code> as the end point.</li>
</ul>
<p>So "fails" may depend on the platform release. The filter rewrite works under both readings, so that is what goes into production code.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Writing the range as two where conditions on the member, <code>where {Time.[Week] &gt;= ...}</code>. Range filters belong in <code>.filter(#.Key ...)</code> on the level.</li>
<li>Comparing names instead of keys. Names are text, and text compares character by character (the Quick Ref's <code>11 &lt; "2"</code> is true), so week "10" would sort before week "2".</li>
<li>Forgetting that between is inclusive at both ends.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Next three quarters from now, without hard-coding?"</b> Use leadoffset on the current member. The tutorial's form is <code>between(X, X.leadoffset(3))</code>. In the filter style I would use named sets such as <code>&amp;FutureQuarters</code> from the course tenant, or a key filter against <code>&amp;CurrentQuarter.element(0).Key</code> <em class="uv">(not in the source docs, verify)</em>.</p>`,
    tip: 'Raise the source conflict yourself: "the Quick Ref says no, the tutorial does it anyway, so I use filter, which works either way". Interviewers like a candidate who picks the safe form and says why.'
  },

  't27-17': {
    s: 'They are not the same condition, because they run at different grains. The where clause filters the stored, granular rows first and then rolls up whatever is left. The post-filter rolls everything up to the query grain first and then filters the totals. Unless the query is at the stored grain, the row counts and even the values can differ, and either one can return more rows.',
    a: `<p><b>The query</b></p>
<p>Say Order Quantity is stored by Product, Account and Quarter (illustrative), and the query is by Product and Quarter. Query A, where clause:</p>
<pre><code>Select ([Product].[Product Name] * [Time].[Quarter] * [Version].[Version Name]
        * {Measure.[Order Quantity]})
where {Measure.[Order Quantity] &gt; 600};</code></pre>
<p>Query B, post-filter:</p>
<pre><code>Select ([Product].[Product Name] * [Time].[Quarter] * [Version].[Version Name]
        * {Measure.[Order Quantity]}).filter(Measure.[Order Quantity] &gt; 600);</code></pre>
<p><b>Line by line</b></p>
<ul>
<li>Query A: the Intermediate tutorial says the where clause "filters out transactional data at the Granular level of the Measures". Each account row is tested against 600, and only the rows that pass are summed.</li>
<li>Query B: a post-filter filters "at an aggregated level". The Quick Ref: "First whole table is created by select query and then it is filtered."</li>
<li>Same grain, same result: if the query lists every level the measure is stored at, nothing is rolled up, so A and B test the same rows. This follows from the two definitions; I have not seen it as a doc example.</li>
</ul>
<p><b>What you get</b></p>
<p>Illustrative numbers. One product, one quarter, three accounts:</p>
<table>
<tr><th>Account</th><th>Order Quantity</th></tr>
<tr><td>Acct 1</td><td>500</td></tr>
<tr><td>Acct 2</td><td>400</td></tr>
<tr><td>Acct 3</td><td>700</td></tr>
</table>
<table>
<tr><th>Query</th><th>What happens</th><th>Row shown</th></tr>
<tr><td>A, where &gt; 600</td><td>only Acct 3 passes, then the sum</td><td>yes, value <b>700</b></td></tr>
<tr><td>B, filter &gt; 600</td><td>sum 1,600 first, then the test</td><td>yes, value <b>1,600</b></td></tr>
<tr><td>A, where &lt; 600</td><td>Acct 1 and 2 pass</td><td>yes, value 900</td></tr>
<tr><td>B, filter &lt; 600</td><td>1,600 fails</td><td><b>no row</b></td></tr>
</table>
<p>So with "&gt;" the post-filter tends to return more rows, and with "&lt;" the where clause does. With where, the values shown are partial totals, which is worse than a wrong count because nobody notices.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Comparing only row counts. Query A also changes the numbers: 700 instead of 1,600.</li>
<li>Using where for a business rule stated on totals ("products that ordered more than 600 this quarter"). That is a post-filter.</li>
<li>Forgetting that where conditions are ANDed. Adding a member filter and a measure filter in one where clause narrows twice.</li>
<li>Thinking the post-filter can bring rows back. It only removes rows from the finished table; it never adds intersections that hold no data.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Can you use both in one statement?"</b> Yes. The Quick Ref's syntax is <code>(select ... where {inner condition}).filter(outer condition)</code>, and its first example combines a level filter (three states), a where clause (Furniture) and a post-filter (<code>Measure.[PaymentMode] != [COD]</code>). I use the where clause to cut data early (version, members) and the post-filter for conditions on the result.</p>`,
    tip: 'Draw the three-account example in the air: where gives 700, post-filter gives 1,600. Then add that with a "less than" condition the counts flip. That second point is what shows real understanding.'
  },

  't27-18': {
    s: 'avg skips nulls and avgWithNulls counts them. In the Quick Ref, one product has no Unit Price and a Unit Cost of 12,000. avg of the two gives 12,000, because only one value is counted. avgWithNulls gives 6,000, because the null counts as a value in the divisor. Rows where both values exist give the same answer from both.',
    a: `<p><b>The query</b></p>
<pre><code>Select(avg(8,4,9));

Select(Version.[Version Name] * Product.[ProductID] * {
  Measure.[UnitPrice], Measure.[UnitCost],
  avg(Measure.[UnitPrice], Measure.[UnitCost]) as transient.average});

Select(Version.[Version Name] * Product.[ProductID] * {
  Measure.[UnitPrice], Measure.[UnitCost],
  avgWithNulls(Measure.[UnitPrice], Measure.[UnitCost]) as transient.average});</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>avg(8,4,9)</code>: plain average of the arguments.</li>
<li><code>avg(Measure.[UnitPrice], Measure.[UnitCost])</code>: a row-wise average of two measures on each row, written as a transient. It does not average a column.</li>
<li><code>avgWithNulls(...)</code>: the Quick Ref describes it as "the averge including the null values in the data".</li>
</ul>
<p><b>What you get</b></p>
<table>
<tr><th>Expression / ProductID</th><th>UnitPrice</th><th>UnitCost</th><th>avg</th><th>avgWithNulls</th></tr>
<tr><td>avg(8,4,9)</td><td></td><td></td><td>7</td><td></td></tr>
<tr><td>FUR-BO-10001798</td><td>10,857.63</td><td>10,000.00</td><td>10,429</td><td>10,429</td></tr>
<tr><td>FUR-BO-10002545</td><td>10,671.23</td><td>8,000.00</td><td>9,336</td><td>9,336</td></tr>
<tr><td>FUR-BO-10004834</td><td>(null)</td><td>12,000</td><td><b>12,000</b></td><td><b>6,000</b></td></tr>
</table>
<p>The difference only shows on the row with the null. 6,000 is 12,000 divided by 2, so the null behaves like a zero in the sum but still counts in the divisor.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Thinking these work like SQL's AVG over a column. They take arguments. To average down a level, you rely on the measure's aggregation type (the Quick Ref's version-level Unit Price of 12,615 comes from Avg aggregation).</li>
<li>Mixing up the function with the aggregation types. The Quick Ref also lists Avg, AvgNonNull and AvgNonNullOrZero as aggregation types (in the spreading section). Those set how a stored measure rolls up; avg and avgWithNulls are functions you call in a query.</li>
<li>Picking avg by habit. If a null means "no sales", it should count as zero, and avgWithNulls (or a coalesce to 0) is right. If a null means "not reported", avg is right. That is a business decision.</li>
<li>Assuming what happens when every argument is null. The docs do not show that case <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Get the avgWithNulls result using avg."</b> Replace the null first: <code>avg(coalesce(Measure.[UnitPrice], 0), Measure.[UnitCost])</code>. On FUR-BO-10004834 that is the average of 0 and 12,000, which is 6,000. Doing it this way makes the choice visible in the code, which helps the next person who reads it.</p>`,
    tip: 'Give the two numbers, 12,000 and 6,000, from the same row. Then say the choice depends on what a null means in the business. That turns a syntax answer into a design answer.'
  },

  't27-19': {
    s: 'When IBPL compares a number with text, the number is turned into text first and compared as a string. So 11 less than "2" is true, because the text "11" sorts before "2". 1.0 equals "1" is true, because 1.0 becomes "1", but 1.0 equals "1.0" is false. For dates, ToDateTime compares with a yyyy-MM-ddThh:mm string.',
    a: `<p><b>The query</b></p>
<pre><code>select (1.0)=="1";
select (1.0)=="1.0";
select (1.0)!="1";
select (1.0)&lt;"1";
select (1.0)&lt;="1";
select (11)&lt;"2";
select (11)&lt;="2";
select (11)&gt;"2";
select (11)&gt;="2";
select ToDateTime("08/27/2018 08:30PM")=="2018-08-27T20:30";
select ToDateTime("08/27/2018 08:30PM")&gt;"2018-08-27T08:30";</code></pre>
<p><b>Line by line</b></p>
<ul>
<li>The rule, in the Quick Ref's words for 11: "the number is converted to the string '11' which is less than '2'".</li>
<li>For 1.0: it is held as 1, and turning a number into a string "removes the extraneous zero and decimal point". So it becomes "1", not "1.0".</li>
<li>Strings compare character by character: "1" comes before "2", so "11" &lt; "2" regardless of length.</li>
<li>Dates: ToDateTime turns text into a date; the comparison string must be in the form yyyy-MM-ddThh:mm. 08:30PM becomes 20:30.</li>
</ul>
<p><b>What you get</b></p>
<table>
<tr><th>Expression</th><th>Result</th><th>Why</th></tr>
<tr><td>(1.0)=="1"</td><td>true</td><td>1.0 becomes "1"</td></tr>
<tr><td>(1.0)=="1.0"</td><td>false</td><td>".0" is dropped</td></tr>
<tr><td>(1.0)!="1"</td><td>false</td><td>they are equal as text</td></tr>
<tr><td>(1.0)&lt;"1"</td><td>false</td><td>equal, not less</td></tr>
<tr><td>(1.0)&lt;="1"</td><td>true</td><td>equal</td></tr>
<tr><td>(11)&lt;"2"</td><td>true</td><td>"11" sorts before "2"</td></tr>
<tr><td>(11)&lt;="2"</td><td>true</td><td>same reason</td></tr>
<tr><td>(11)&gt;"2"</td><td>false</td><td>same reason</td></tr>
<tr><td>(11)&gt;="2"</td><td>false</td><td>same reason</td></tr>
<tr><td>ToDateTime("08/27/2018 08:30PM")=="2018-08-27T20:30"</td><td>true</td><td>PM becomes 20:30</td></tr>
<tr><td>ToDateTime("08/27/2018 08:30PM")&gt;"2018-08-27T08:30"</td><td>true</td><td>20:30 is after 08:30</td></tr>
<tr><td>ToDateTime("08/27/2018")=="2018-08-27T20:30"</td><td>false</td><td>no time given means 00:00</td></tr>
</table>
<p><b>Common mistakes</b></p>
<ul>
<li>A text measure holding numbers. The Quick Ref's TextPrice is a string measure; multiplying it without <code>float()</code> or <code>integer()</code> throws an error, and comparing it gives string order. Convert first: <code>float(Measure.[TextPrice]) &gt; 2</code> <em class="uv">(not in the source docs, verify)</em>.</li>
<li>Using <code>=</code> instead of <code>==</code>. Single = is assignment; where a true/false is expected, the query fails.</li>
<li>Date strings in day-first order. In the ToDateTime table, <code>27-08-2018</code> and <code>18-08-27</code> give ERROR, because a leading two-digit number is read as the month. <code>27-Aug-2018</code> works because the month is in words.</li>
<li>Week or period names compared as text, for example <code>#.Name &lt; "10"</code>. Compare keys instead.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Where has this bitten you in practice?"</b> Data loaded through files. If a numeric column lands in a string measure, every threshold filter on it quietly gives string order, with no error. So I check the measure's data type in the model before writing comparisons against it, and I use <code>&lt;&gt;</code> or <code>!=</code> knowing both mean "not equal" in IBPL.</p>`,
    tip: 'Say the rule in one sentence ("number versus text becomes a text comparison"), then give 11 &lt; "2" is true and 1.0 == "1.0" is false. The second one surprises people more than the first.'
  },

  't27-20': {
    s: 'round of minus 2.85 is minus 3 and round of minus 2.5 is minus 2. Ceiling of minus 2.05 is minus 2 and floor of minus 2.05 is minus 3, because ceiling goes up and floor goes down on the number line. For nulls: plus with a null gives null, the Quick Ref says so directly. Sum of the same two measures matches plus in its example, but that example has no null row, so I coalesce before either.',
    a: `<p><b>The query</b></p>
<pre><code>select round (2.85);     select round (-2.85);
select round (2.5);      select round (-2.5);     select round (3.5);
select ceiling (2.05);   select ceiling (-2.05);
select floor (2.05);     select floor (-2.05);    select floor ("2.85");
select integer (2.85);   select integer (-2.85);

select (Version.[Version Name] * Product.[ProductID] * {
  Measure.[UnitPrice], Measure.[UnitCost],
  Sum(Measure.[UnitCost], Measure.[UnitPrice]) as transient.SumResult,
  (Measure.[UnitCost] + Measure.[UnitPrice]) as transient.PlusResult});</code></pre>
<p><b>Line by line</b></p>
<ul>
<li>round: "rounds off the given number to the nearest integer" and does not take text.</li>
<li>ceiling: the smallest integer greater than or equal to the value, so it moves toward plus infinity.</li>
<li>floor: the largest integer less than or equal to the value, so it moves toward minus infinity.</li>
<li>integer: drops the decimals; the Quick Ref says it acts like floor for positive numbers and ceiling for negative ones, and it can also turn text into a number.</li>
<li>Sum(a, b): adds its arguments on each row. "It doesn't give the sum of the all data in the Measure."</li>
</ul>
<p><b>What you get</b></p>
<table>
<tr><th>Expression</th><th>Result</th></tr>
<tr><td>round(2.85) / round(-2.85)</td><td>3 / -3</td></tr>
<tr><td>round(2.5) / round(-2.5) / round(3.5)</td><td>2 / -2 / 4</td></tr>
<tr><td>ceiling(2.05) / ceiling(-2.05)</td><td>3 / -2</td></tr>
<tr><td>floor(2.05) / floor(-2.05)</td><td>2 / -3</td></tr>
<tr><td>floor("2.85")</td><td>ERROR (no text input; ceiling is the same)</td></tr>
<tr><td>integer(2.85) / integer(-2.85)</td><td>2 / -2</td></tr>
</table>
<p>Note that round(2.5) is 2 and round(-2.5) is -2: halves do not always go away from zero, so round is not the school-book rule. The doc gives no rule for halves beyond these examples.</p>
<table>
<tr><th>ProductID</th><th>UnitPrice</th><th>UnitCost</th><th>Sum()</th><th>+</th></tr>
<tr><td>FUR-BO-10001798</td><td>10,857.63</td><td>10,000.00</td><td>20,858</td><td>20,858</td></tr>
<tr><td>FUR-BO-10002545</td><td>10,671.23</td><td>8,000.00</td><td>18,671</td><td>18,671</td></tr>
<tr><td>a row with UnitPrice null</td><td>(null)</td><td>12,000</td><td>not shown in the doc</td><td>null</td></tr>
</table>
<p>The "+ gives null" cell comes from the Quick Ref's note on addition and subtraction. Its Sum example table simply does not include the product with no Unit Price, so the Sum cell for that row is unknown <em class="uv">(not in the source docs, verify)</em>.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Thinking ceiling(-2.05) is -3. "Up" means toward zero for negatives.</li>
<li>Using integer when you want floor on negative values: integer(-2.85) is -2, floor(-2.85) would be -3.</li>
<li>Feeding a text measure to round, floor or ceiling. Convert with float() first.</li>
<li>Assuming Sum() is a safe "null-proof plus" because it has a function name. Nothing in the docs says so. Wrap each term: <code>coalesce(Measure.[UnitCost], 0) + coalesce(Measure.[UnitPrice], 0)</code>, as the Quick Ref advises for +.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"You need to order whole cases and never under-order. Which function?"</b> ceiling, on a positive quantity: ceiling(2.05) = 3. For a quantity that can be negative, such as a net requirement, I would first decide whether I want the value to go up toward zero (ceiling) or further away (floor). The negative results above are exactly what the tester will check.</p>`,
    tip: 'Answer the negative cases first: ceiling(-2.05) = -2, floor(-2.05) = -3, round(-2.5) = -2. Then say what you do not know: the doc does not show Sum() with a null, so you coalesce. Admitting a gap and closing it with code reads as experience.'
  }
});
