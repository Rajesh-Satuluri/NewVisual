window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* batch 3: t27-21..22, t28-01..08 */

  't27-21': {
    s: 'This query lists the Adventure products by past quarter, with order quantity, shipping cost, last quarter\'s cost next to it, cost per unit and an up/down flag, biggest cost first, 20 rows. It works, but I would change five things: use the PastQuarters named set, decide whether the 100 filter belongs in the where clause or in a post-filter, guard the trend flag against an empty last quarter, pick a better safedivide default, and say clearly that accounts are rolled up.',
    a: `<p><b>The code</b></p>
<p>Built on the course model: the Delivery Measures data is stored by Version × Quarter × Account × Product Name.</p>
<pre><code>select (Version.[Version Name].[CurrentWorkingView]
        * [Product].[Product Category].[Adventure].relatedmembers([Product Name])
        * &amp;PlanningQuarters.filter(#.[Quarter$InPast] == True)
        * {Measure.[Order Quantity], Measure.[Shipping Cost],
           Measure.[Shipping Cost]@(Time.#.LeadOffset(-1)) as transient.LastQCost,
           safedivide(Measure.[Shipping Cost], Measure.[Order Quantity], 0) as transient.CostPerUnit,
           (if (Measure.[Shipping Cost] &gt; transient.LastQCost) then "Up" else "Down") as transient.Trend})
where {Measure.[Order Quantity] &gt; 100}
orderby Measure.[Shipping Cost] desc
limit 20;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><b>Line 1</b>: the version. Without it the query fetches 0 rows.</li>
<li><b>Line 2</b>: <code>relatedmembers([Product Name])</code> walks down from the Adventure category to its products, the same pattern the course uses for Scooter.</li>
<li><b>Line 3</b>: <code>&amp;PlanningQuarters</code> is the course named set for <code>[Time].[Quarter]</code>. The filter keeps the quarters flagged InPast. The course already defines the same set as <code>&amp;PastQuarters</code>.</li>
<li><b>Line 4</b>: two stored measures. Account is not in the row set, so both are rolled up over all accounts by their aggregation type.</li>
<li><b>Line 5</b>: <code>@(Time.#.LeadOffset(-1))</code> reads Shipping Cost one quarter back on the same row. The course uses exactly this for "Last Cycle Shipping Cost". The row stays where it is; only the value comes from the previous quarter.</li>
<li><b>Line 6</b>: <code>safedivide(a, b, c)</code> returns c when b is 0, so there is no division error.</li>
<li><b>Line 7</b>: a text transient built with if-then-else. It reuses the line 5 transient, which the Quick Ref allows (it builds <code>abs(transient.NegProfit)</code> from an earlier transient).</li>
<li><b>Line 8</b>: the where clause. The conditions are combined with AND, and they act on stored rows, before the roll-up.</li>
<li><b>Lines 9-10</b>: biggest shipping cost first, then only 20 rows. Nulls count as zero in a sort.</li>
</ul>
<p><b>What you get</b></p>
<p>Up to 20 rows: one per Adventure product and past quarter that has data (illustrative shape):</p>
<table>
<tr><th>Version</th><th>Product Name</th><th>Quarter</th><th>Order Quantity</th><th>Shipping Cost</th><th>LastQCost</th><th>CostPerUnit</th><th>Trend</th></tr>
<tr><td>CurrentWorkingView</td><td>Andean</td><td>Q3 (past)</td><td>sum of big orders</td><td>sum</td><td>Q2 value</td><td>cost / qty</td><td>Up</td></tr>
<tr><td>CurrentWorkingView</td><td>Zpulse</td><td>oldest quarter</td><td>...</td><td>...</td><td>(empty)</td><td>...</td><td>Down (unreliable)</td></tr>
</table>
<p><b>What I would change, and why</b></p>
<ol>
<li><b>Use the named set.</b> Replace line 3 with <code>&amp;PastQuarters</code>. Same members, one definition to maintain, and it moves by itself when the Time InPast flags change, because named sets are dynamic.</li>
<li><b>Decide what "over 100" means.</b> In the where clause it drops every account-level row with 100 or less before the roll-up. So the totals, and the cost per unit, only cover large orders. If the requirement is "product-quarters whose total quantity is over 100", it must be a post-filter: <code>(select ...).filter(Measure.[Order Quantity] &gt; 100)</code>. Both are valid; they answer different questions.</li>
<li><b>Guard the flag.</b> For the oldest quarter, or a new product, LastQCost is empty. The docs do not say how a comparison with null behaves, so the flag can say "Down" for no reason. The course's Delivery Status rule shows nested if-then-else, so: <code>if (Isnull(transient.LastQCost)) then "New" else if (Measure.[Shipping Cost] &gt; transient.LastQCost) then "Up" else "Down or flat"</code>. I have not seen Isnull applied to a transient in the docs <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Pick the safedivide default on purpose.</b> 0 looks like "free shipping". The course uses 999 as the fallback so a zero divisor stands out in a grid. Either way, say which one you chose.</li>
<li><b>Say the grain.</b> Add <code>[Customer].[Account]</code> if the question is per account. As written, it is per product.</li>
</ol>
<p><b>Common mistakes</b></p>
<ul>
<li>Reading <code>where</code> and <code>.filter()</code> as the same thing. They are not, because of the roll-up.</li>
<li>Putting <code>[Time].[Quarter].leadoffset(-1)</code> in the row set to get last quarter. That moves the rows, it does not add a column.</li>
<li>Leaving <code>limit 20</code> in a query that later becomes a download. The file is cut to 20 rows without any warning.</li>
<li>Sorting by a transient. The docs only show orderby on measures and member properties, so I sort by a stored measure <em class="uv">(sorting on a transient is not in the source docs, verify)</em>.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Does the @ value obey your where clause?"</b> The course shows @ reading a quarter that is not in the row set: it pins the row to Q1 2025 and still gets the previous quarter's cost. Whether the where condition also applies to the cell that @ reads is not documented <em class="uv">(not in the source docs, verify)</em>. So when the numbers matter, I check one product by hand: run the plain select for both quarters and compare.</p>`,
    tip: 'Read the query top to bottom and give one line per clause, then switch to "what I would change". The where-before-roll-up point and the null-safe flag are the two things that show you have debugged a query like this, not just written one.'
  },

  't27-22': {
    s: 'I make the query ask for less. One version, not all of them; only the time window the next step needs, through a named set; only the measures it uses; and conditions in the where clause, not a post-filter, so the table is never built in full. I remove calculations the data lake can do. If it is still big, I split it with an iterator into several smaller queries, and I check that no old query is still running on the server.',
    a: `<p><b>What I change</b></p>
<ol>
<li><b>Pin the version.</b> <code>[Version].[Version Name]</code> returns every version. <code>&amp;CWV</code> returns one. If the tenant keeps scenarios and archive versions, this alone can cut the rows several times over.</li>
<li><b>Cut the time window with a named set.</b> Replace <code>[Time].[Week]</code> with <code>&amp;FutureWeeks</code>, <code>&amp;PastWeeks</code> or <code>&amp;PlanningWeeks</code>, whichever the consumer needs. The course defines these sets, and they move by themselves as the IsCurrent and InPast flags change.</li>
<li><b>List only the measures the next step reads.</b> A large measure group may have dozens of measures. Each one in the <code>{}</code> list is one more column, and a row comes back if any listed measure holds data, so extra sparse measures can also add rows <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Filter in the where clause, not after.</b> The Quick Ref explains that with a post-filter "first whole table is created by select query and then it is filtered", while the where clause selects only the needed values before the table is built. For a big extract the where clause is the cheaper place, as long as the condition means the same thing at the stored grain.</li>
<li><b>Ask for the grain the consumer needs, no lower.</b> If the target table is at Item × Week, do not also select Location. But never go above the stored level to "make it smaller" when the consumer expects leaf rows.</li>
<li><b>Move calculations out.</b> Transients, @ lookups and if-then-else are fine in a test grid. In a bulk extract I download stored measures and compute in the PySpark step after it <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Split the query with an iterator.</b> The tutorial's pattern: a runtime parameter holds a list of entries, each with a query and a path. The pipeline alias (<code>list</code>) iterates over it, the IBPL Query node uses <code>{{list.dimension}}</code>, and the data lake node writes to <code>LS_Download/{{list.path}}/</code>. I split by something that does not overlap, such as one entry per brand or per year.</li>
<li><b>Check for stuck queries.</b> The tutorial has a CheckforActiveQueries pipeline: an ExecuteAPI call to the ActiveQueries endpoint, a Conditional step that checks the count, and CancelAllActiveQueries only when queries are still running. A download that "got slow" is sometimes queued behind an old one.</li>
<li><b>Write Parquet.</b> The tutorial's GraphCube download writes Parquet into the data lake. The next Spark step reads it directly.</li>
</ol>
<p><b>Before and after</b></p>
<pre><code>-- before: every version, all weeks, all measures
select ([Version].[Version Name] * [Item].[SKU] * [Location].[Location]
        * [Time].[Week] * {Measure.[Demand], Measure.[Stock], ... 30 more});

-- after: one version, future weeks, two measures, one brand per iteration
select (&amp;CWV * [Item].[Brand].[Fructis].relatedmembers([SKU])
        * [Location].[Location] * &amp;FutureWeeks
        * {Measure.[Demand], Measure.[Stock]});</code></pre>
<p><b>What you get</b></p>
<p>Illustrative arithmetic: rows are roughly versions × SKU-location pairs × weeks that hold data. Going from 4 versions to 1 and from 3 years of weeks to the 52 future weeks cuts the rows to about 1/12 before anything else changes. Splitting by brand then turns one long-running call into several shorter ones, and a failed brand can be re-run alone.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Adding <code>limit</code> to "speed it up". The file is simply cut short, and the pipeline still reports success.</li>
<li>Iterator entries that overlap (duplicate rows) or leave gaps. A brand created next month is in no list, and its data silently stops arriving. Generate the list from the tenant if you can.</li>
<li>Moving a where condition to a post-filter, or the other way round, without checking that it means the same thing. One acts on stored rows, the other on the rolled-up result.</li>
<li>Raising timeouts first. The tutorial says to raise <code>Api_Request_Timeout_Seconds</code> to 600 when a GraphCube <i>upload</i> times out. That buys time; it does not make the query cheaper, and the doc does not say the same setting governs downloads <em class="uv">(not in the source docs, verify)</em>.</li>
<li>Testing the full query in the Debugging workspace. The Quick Ref warns the browser "may hang if too many rows are pulled". Test with a limit, then remove it in the node.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"They want the whole measure group, every version, once. Still a select?"</b> For a one-off full dump the Quick Ref has <code>ExportAll()</code> with include clauses, for example <code>ExportAll() include dimension Customer include Models [Sales Plan], [Demand Plan];</code>. It writes the Live Server data as dsv files, which you then download from Data Management → File Management. For a recurring feed I keep the IBPL Query node, because it filters and lands the data where the pipeline expects it.</p>
<p><b>"How do you build the iterator list without hard-coding brands?"</b> The tutorial shows an ExecuteQuery step whose result goes into a Response Variable (<code>TotalUser</code>) and is used by a Python transformer. The <code>o9_tocsvstring</code> helper turns a list into a string for an IBPL filter. Building the iterator list from such a result is my extension <em class="uv">(not in the source docs, verify)</em>.</p>`,
    tip: 'Order matters in the answer: first make the query smaller (version, time, measures, where clause), then split it, and only then talk about timeouts. Saying "a limit is not a fix, it truncates the file" earns a nod every time.'
  },

  't28-01': {
    s: 'I define a FutureMonths named set like the course\'s FutureWeeks: not current, not in the past. Then a regular scope over the current working view, products, countries and &FutureMonths sets Forecast = Statistical Forecast * (1 + coalesce(Override %, 0)), but only where the statistical forecast exists. I store the override as a fraction, so 10% is 0.10. I select before and after, and if planners change the override often, I make it an active rule.',
    a: `<p><b>The code</b></p>
<p>Step 1, the named set (Designer → Rule tab → Named Sets → Global Named Sets). The course defines FutureWeeks and FutureQuarters; FutureMonths is the same pattern on Month, whose InPast and IsCurrent flags the lab Time file loads:</p>
<pre><code>Name:       FutureMonths
Definition: &amp;PlanningMonths.Filter(#.[Month$IsCurrent] == False &amp;&amp; #.[Month$InPast] == False)</code></pre>
<p>Step 2, the scope (an assumed Forecast measure group at Version × Product Name × Country × Month):</p>
<pre><code>scope: (&amp;CWV * &amp;AllProducts * [Region].[Country] * &amp;FutureMonths);
    Measure.[Forecast] = if (~Isnull(Measure.[Statistical Forecast]))
                         then Measure.[Statistical Forecast]
                              * (1 + coalesce(Measure.[Override %], 0))
                         else null;
end scope;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>&amp;PlanningMonths</code> is the course set for <code>[Time].[Month]</code>. The filter copies FutureWeeks exactly: <code>IsCurrent == False &amp;&amp; InPast == False</code>. That excludes the current month. If the business means "this month onwards", drop the IsCurrent condition.</li>
<li><code>&amp;CWV</code> and <code>&amp;AllProducts</code> are course named sets. Only the current working view is touched.</li>
<li><code>coalesce(Measure.[Override %], 0)</code>: no override means no change. Without it, a null override makes the whole product null, because null in addition or multiplication gives null.</li>
<li><code>if (~Isnull(...)) ... else null</code>: the same guard style as the Quick Ref's Revenue example. Where there is no statistical forecast, Forecast stays empty.</li>
<li><code>Override %</code> is stored as a fraction. A number format ending in % multiplies by 100 for display, so 0.10 shows as 10%. If someone types 10 into a raw number measure, the forecast becomes 11 times the statistical forecast.</li>
</ul>
<p><b>What you get</b></p>
<p>Illustrative, one product and country, with the current month M3:</p>
<table>
<tr><th>Month</th><th>Stat Fcst</th><th>Override %</th><th>Forecast before</th><th>Forecast after</th></tr>
<tr><td>M2 (past)</td><td>100</td><td>0.10</td><td>95</td><td>95 (outside the set)</td></tr>
<tr><td>M3 (current)</td><td>120</td><td>0.10</td><td>(empty)</td><td>(empty, IsCurrent excluded)</td></tr>
<tr><td>M4</td><td>130</td><td>0.10</td><td>(empty)</td><td>143</td></tr>
<tr><td>M5</td><td>140</td><td>(empty)</td><td>(empty)</td><td>140</td></tr>
<tr><td>M6</td><td>(empty)</td><td>0.20</td><td>(empty)</td><td>(empty)</td></tr>
</table>
<p><b>Common mistakes</b></p>
<ul>
<li>Expecting the scope to create rows. The Quick Ref: a regular scope "doesn't create intersections except when using coalesce". If Forecast lives in a different measure group from Statistical Forecast, and that group has no rows for the future months, nothing is written. If both are in the same group, the rows exist and Forecast is filled. I read "intersection" as a measure group row here, which is how the Quick Ref uses it for delete data <em class="uv">(my reading, verify)</em>.</li>
<li>Wrapping the statistical forecast in coalesce too: <code>coalesce(Measure.[Statistical Forecast], 0) * ...</code>. Given that coalesce exception, that can write zeros into combinations that should stay empty. Coalesce only the optional input.</li>
<li>Typing the time filter into every rule instead of a named set. When the month rolls over, a hard-coded list goes stale; the named set is dynamic.</li>
<li>Assuming you can undo it. A scope commits to the live server. Select first, run, select again.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Planners change the override every day. Do you re-run this?"</b> No. Make it an active rule, which recalculates when a right-hand-side measure changes. The course writes active rules as a Scope line plus Formula lines:</p>
<pre><code>Scope   &amp;CWV * &amp;AllProducts * [Region].[Country] * &amp;FutureMonths
Formula Measure.[Forecast] = if (~Isnull(Measure.[Statistical Forecast]))
        then Measure.[Statistical Forecast] * (1 + coalesce(Measure.[Override %], 0)) else null;</code></pre>
<p>The Quick Ref describes testing the scope statement first and only then turning it into an active rule. That is the order I follow.</p>`,
    tip: 'Mention three details without being asked: the named set excludes the current month, coalesce goes only on the override, and the percentage is stored as a fraction. Each one is a real production bug.'
  },

  't28-02': {
    s: 'Before: a distinctcount of the measure\'s intersections for that brand and year, plus a control count for another brand. Then a regular scope at the measure\'s grain, with the brand\'s SKUs through relatedmembers and the year\'s months, setting the measure to null. After: the same counts, which should be zero for the target and unchanged for the control. If the whole row should go, every measure in it, I use delete data for model instead.',
    a: `<p><b>The code</b></p>
<p>Sales is stored by Version × SKU × Year-Month, as in the Quick Ref's model.</p>
<pre><code>-- 1. count before (target and a control brand)
select (&amp;CWV * {distinctcount([Item].[Brand].[Fructis].relatedmembers([SKU])
        * [Time].[Year].[2025].relatedmembers([Year-Month]) * Measure.[Sales])
        as transient.TargetRows});
select (&amp;CWV * {distinctcount([Item].[Brand].[Liril].relatedmembers([SKU])
        * [Time].[Year].[2025].relatedmembers([Year-Month]) * Measure.[Sales])
        as transient.ControlRows});

-- 2. null out
scope: (&amp;CWV * [Item].[Brand].[Fructis].relatedmembers([SKU])
        * [Time].[Year].[2025].relatedmembers([Year-Month]));
    Measure.[Sales] = null;
end scope;

-- 3. run both counts again, plus a brand-level look
select (&amp;CWV * [Item].[Brand] * [Time].[Year].[2025] * {Measure.[Sales]});</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>distinctcount(... * Measure.[Sales])</code>: the course uses this to count intersections that hold data. Putting filtered member sets inside it, instead of whole levels, is my extension <em class="uv">(not in the source docs, verify)</em>. A fallback that is fully documented: run the plain select and count the rows in the CSV download.</li>
<li><code>[Item].[Brand].[Fructis].relatedmembers([SKU])</code>: the brand's SKUs, the same pattern the Quick Ref uses in its select and delete examples.</li>
<li><code>[Time].[Year].[2025].relatedmembers([Year-Month])</code>: the 12 months of the year. I scope at the stored grain. The Quick Ref's own null-out example scopes at Year only because SKUByYear is stored by year.</li>
<li><code>Measure.[Sales] = null;</code>: null assignment is how the Quick Ref erases data ("Erase data for certain measures ... achieved through null assignment").</li>
<li>The brand-level select is a quick visual check: a select returns only intersections with data, so the Fructis 2025 row disappears.</li>
</ul>
<p><b>What you get</b></p>
<table>
<tr><th>Check</th><th>Before</th><th>After</th></tr>
<tr><td>TargetRows (Fructis, 2025)</td><td>e.g. 30</td><td>0</td></tr>
<tr><td>ControlRows (Liril, 2025)</td><td>e.g. 24</td><td>24, unchanged</td></tr>
<tr><td>Brand × 2025 select</td><td>Fructis and Liril rows</td><td>Liril row only</td></tr>
</table>
<p>The counts are illustrative. The pattern is the Quick Ref's: SKUByYear went from 8 rows to 4 after nulling one of two SKUs.</p>
<p><b>Null out or delete?</b></p>
<table>
<tr><th></th><th>Scope with null</th><th>delete data for model</th></tr>
<tr><td>Removes</td><td>one measure's values</td><td>all intersections (rows), so every measure in the group</td></tr>
<tr><td>Example</td><td>above</td><td><code>delete data for model [SalesHistory] where {Version.[Version Name].[CurrentWorkingView], [Item].[Brand].[Fructis].relatedmembers([SKU])};</code></td></tr>
<tr><td>Use when</td><td>other measures in the row must stay (price, flags)</td><td>the whole slice is reloaded</td></tr>
</table>
<p><b>Common mistakes</b></p>
<ul>
<li>Leaving out the version. A select without it fetches 0 rows, so a "before" count of 0 can mean a broken check, not an empty slice.</li>
<li>Counting the measure group's rows instead of the measure's values. After a null-out, the rows survive if other measures in them hold data. Only queries on Sales lose them.</li>
<li>Scoping at Year when the data is by month. Write the scope at the stored grain. What a regular scope does at a higher level is not described in the sources.</li>
<li>No control count. A scope with a typo in a filter can hit far more than you meant, and a scope can't be rolled back.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Why null out before a reload at all? The load overwrites."</b> A load writes the intersections that are in the file. Rows that are not in the new file keep their old values. That is why reference batches clear first: the Demand Planning batch has a "Null out Measures data in LS" step that clears the Actuals, Sellout, Cost, Price and Opportunity groups before "Load Fact Data from LSU layer to LS", so stale data is not kept. RGM uses a Delete Data procedure for the same reason. In a pipeline I would run the scope as an IBPL step before the upload. The tutorial's ExecuteQuery example only runs <code>save();</code>, so I would test the scope in that step first <em class="uv">(scope in ExecuteQuery not shown in the source docs, verify)</em>.</p>`,
    tip: 'Always pair the target count with a control count on a slice you did not touch. It proves the scope hit only what you meant, which is the real point of "check before and after".'
  },

  't28-03': {
    s: 'Cartesian creates every combination you list, so I make each list tiny and explicit: one version, the one new SKU, and exactly 12 months. First I create the SKU, count the months and confirm the measure is empty for it. Then I run the cartesian scope with the starting value, check that 12 rows appear, and I keep a null-out scope ready in case I got it wrong.',
    a: `<p><b>The code</b></p>
<pre><code>-- 0. the SKU must exist (parent brand must already exist)
createmember([Item].[SKU] = { , "Liril Strong - 100"}, [Item].[Brand] = { , "Liril"});

-- 1. pre-checks
select [Time].[Year].[2026].relatedmembers([Year-Month]).count;        -- expect 12
select (&amp;CWV * [Item].[SKU].[Liril Strong - 100]
        * [Time].[Year].[2026].relatedmembers([Year-Month])
        * {Measure.[Units Forecast]});                                   -- expect 0 rows

-- 2. create the intersections with a starting value
cartesian scope: (&amp;CWV * [Item].[SKU].[Liril Strong - 100]
        * [Time].[Year].[2026].relatedmembers([Year-Month]));
    Measure.[Units Forecast] = 50;
end scope;

-- 3. post-check: rerun the select in step 1, expect 12 rows of 50</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>createmember</code>: the Quick Ref example. The empty first slot means an auto-generated key, and the parent must exist. Its check, <code>select ([Item].[Brand] * [Item].[SKU].[Liril Strong - 100]) limit 5;</code>, goes from 0 rows to 1.</li>
<li><code>.count</code> on the month set: a member set with one level attribute, which is what count accepts. One version × one SKU × 12 months = 12 intersections. That multiplication is the whole safety check.</li>
<li>The empty-measure select is the Quick Ref's pattern: it "returns zero records to start with". If it returns rows, stop: a cartesian assigns the constant to every combination, and I would expect existing values to be overwritten <em class="uv">(my inference from "assign a constant value", verify)</em>.</li>
<li><code>&amp;CWV</code>, not <code>[Version].[Version Name]</code>. The bare level means every version, which multiplies the rows by the number of versions and writes into archives.</li>
<li>A constant: the Quick Ref describes cartesian as creating "a small set of intersections at all possible combinations of members specified and assign a constant value".</li>
</ul>
<p><b>What you get</b></p>
<table>
<tr><th>Check</th><th>Before</th><th>After</th></tr>
<tr><td>Members of 2026 at Year-Month</td><td>12</td><td>12</td></tr>
<tr><td>Units Forecast rows for the SKU</td><td>0</td><td>12 (2026-M1 to 2026-M12, each 50)</td></tr>
<tr><td>Year total, if the measure sums</td><td>(empty)</td><td>600</td></tr>
</table>
<p>Illustrative values. The Quick Ref's own run of the same pattern: 2 SKUs × 4 years, 0 rows before and 8 after.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>An unfiltered level anywhere in the scope. <code>[Item].[SKU]</code> instead of the one member creates the starting value for every SKU. The Quick Ref: "if member filters are not specified, a lot of intersections would be created".</li>
<li>Leaving out a dimension of the measure group's grain (for example Location). List every grain dimension, each filtered. The sources do not say what happens if one is missing, so do not find out on production.</li>
<li>Using cartesian for many SKUs. The Quick Ref: "Fact file upload might be a preferable method to create large number of specific intersections."</li>
<li>No undo plan. A scope commits at once. Keep this ready: <code>scope: (&amp;CWV * [Item].[SKU].[Liril Strong - 100] * [Time].[Year].[2026].relatedmembers([Year-Month])); Measure.[Units Forecast] = null; end scope;</code></li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"The 12 months start at the launch month, April 2026, not January."</b> Month keys are the first day of the month (the Quick Ref says so for Year-Month), so filter on the key: <code>[Time].[Year-Month].filter(#.Key &gt;= todatetime("04/01/2026") &amp;&amp; #.Key &lt; todatetime("04/01/2027"))</code>. Comparing a Time key with a todatetime value is my combination of documented pieces <em class="uv">(not in the source docs, verify)</em>, so I run the count first and expect 12. I avoid between() here: the Quick Ref and the course disagree on whether it can be used together with measures. And if the months should follow a launch-date measure per SKU, that is an evaluatemember scope, not cartesian.</p>`,
    tip: 'Say the multiplication out loud: versions × SKUs × months = rows you are about to create. Doing that count before every cartesian scope is the habit interviewers are listening for.'
  },

  't28-04': {
    s: 'Inventory this week is last week\'s inventory plus stock minus demand, so each bucket needs the value just calculated for the bucket before it. A recurrence scope gives that: it updates the measure after each step. The first bucket keeps its opening value through an if on the first week\'s key. A regular scope reads the values from before the statement, so only the week after the opening week is right, and every later week starts from zero.',
    a: `<p><b>The code</b></p>
<p>The Quick Ref's statement, pinned to the current working view:</p>
<pre><code>recurrence scope: (&amp;CWV * [Item].[SKU] * [Time].[Week]);
    Measure.[Inventory] = if (Time.#.Key == &amp;PastWeeks.element(0).Key)
        then Measure.[Inventory]
        else coalesce(Measure.[Inventory]@(Time.#.LeadOffset(-1)), 0)
             + coalesce(Measure.[Stock], 0) - coalesce(Measure.[Demand], 0);
end scope;</code></pre>
<p>Variant with a separate opening-stock measure in the first bucket (my variant, built from the same syntax):</p>
<pre><code>    Measure.[Inventory] = if (Time.#.Key == &amp;PastWeeks.element(0).Key)
        then coalesce(Measure.[Opening Stock], 0)
             + coalesce(Measure.[Stock], 0) - coalesce(Measure.[Demand], 0)
        else coalesce(Measure.[Inventory]@(Time.#.LeadOffset(-1)), 0)
             + coalesce(Measure.[Stock], 0) - coalesce(Measure.[Demand], 0);</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>recurrence scope</code>: for time series where a bucket "depends on the result of the computation of the previous time bucket". The formula is I(t) = I(t-1) + S(t) - D(t).</li>
<li><code>&amp;PastWeeks.element(0).Key</code>: the key of the first past week. element is 0-based. In that bucket the Quick Ref keeps the loaded Inventory, which is the opening stock.</li>
<li><code>@(Time.#.LeadOffset(-1))</code>: last week's Inventory on this week's row.</li>
<li><code>coalesce(..., 0)</code> on every input: one missing stock or demand value would otherwise make the week null, and the chain would break from there.</li>
<li>Variant: the opening value comes from its own measure, and week 1 also applies that week's stock and demand. Choose one convention and write it down. The Quick Ref's convention is "week 1 inventory is given".</li>
</ul>
<p><b>What you get</b></p>
<p>The Quick Ref's second example (SKU Cinthol). The recurrence column is the doc's result. The regular column is my calculation, using the doc's explanation that a regular scope reads the values from before the statement:</p>
<table>
<tr><th>Week</th><th>Stock</th><th>Demand</th><th>Recurrence (doc)</th><th>Regular (calculated)</th></tr>
<tr><td>1</td><td>13</td><td>2</td><td>6 (opening, kept)</td><td>6</td></tr>
<tr><td>2</td><td>10</td><td>1</td><td>15 = 6 + 10 - 1</td><td>15 (week 1 already had a value)</td></tr>
<tr><td>3</td><td>10</td><td>19</td><td>6 = 15 + 10 - 19</td><td>-9 = 0 + 10 - 19</td></tr>
<tr><td>4</td><td>4</td><td>3</td><td>7</td><td>1 = 0 + 4 - 3</td></tr>
<tr><td>5</td><td>2</td><td>5</td><td>4</td><td>-3 = 0 + 2 - 5</td></tr>
</table>
<p>The doc's first example (SKU S9+) shows the same failure: regular gives -7 and -1 where 1 and 0 are expected. "The Regular scope does the calculation on existing values not the updated values. Whereas in recurrence scope case the Measure gets updated after each calculation step."</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Copying the doc's <code>[Version].[Version Name]</code>. It runs the recurrence for every version. Pin <code>&amp;CWV</code>.</li>
<li>Anchoring at the wrong bucket. <code>&amp;PastWeeks.element(0)</code> is the oldest past week, so the whole history is recalculated. For a forward plan from today's on-hand, anchor at <code>&amp;CurrentWeek.element(0).Key</code> and limit the scope to the current and future weeks, for example <code>&amp;CurrentWeek.unionWith(&amp;FutureWeeks)</code> <em class="uv">(this combination is not in the source docs, verify)</em>.</li>
<li>Forgetting that week 2 "looks right" in a regular scope. Testing only the first two buckets hides the bug.</li>
<li>Leaving the coalesce out of the @ term. The first bucket after a gap then turns null, and so does every week after it.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Inventory must never go negative; unmet demand is lost."</b> Wrap the else branch in <code>max(..., 0)</code>. The Quick Ref's max takes several values and returns the largest, row by row (<code>max(Measure.[UnitPrice], Measure.[UnitCost])</code>). Because the recurrence feeds each result into the next bucket, the floor carries forward. Using max inside a recurrence scope is my extension <em class="uv">(not in the source docs, verify)</em>.</p>`,
    tip: 'Use the "week 2 looks right" point: it explains why this bug gets through testing, and it shows you understand that a regular scope reads values from before the statement, not just the rule "use recurrence".'
  },

  't28-05': {
    s: 'Launch and withdrawal dates are stored by Version and SKU; the flag is needed by month. An evaluatemember scope over Version × SKU × Year-Month compares each month\'s key, which is the first day of the month, with the two dates, and sets 1 or null. Only the 1s become new rows. I also decide on purpose whether a SKU launched mid-month counts as active that month, and I clear the old flags before a re-run.',
    a: `<p><b>The code</b></p>
<p>The Quick Ref statement:</p>
<pre><code>evaluatemember scope: (&amp;CWV * [Item].[SKU] * [Time].[Year-Month]);
    Measure.[SKUActiveFlag] = if (Time.#.Key &gt;= Measure.[SKULaunchDate]
                                  &amp;&amp; Time.#.Key &lt; Measure.[SKUWithdrawalDate])
                              then 1 else null;
end scope;</code></pre>
<p>Variant that counts partial months (the launch month and the withdrawal month are both active):</p>
<pre><code>    Measure.[SKUActiveFlag] = if (dateadd(Time.#.Key, 1, [month]) &gt; Measure.[SKULaunchDate]
                                  &amp;&amp; Time.#.Key &lt; Measure.[SKUWithdrawalDate])
                              then 1 else null;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>evaluatemember scope</code>: "used to create intersections in an finer granularity on the basis of another measure at a coarser granularity". SKUActiveFlag has no rows to begin with, so a regular scope would do nothing.</li>
<li><code>Time.#.Key</code>: the key of the month being evaluated. The Quick Ref: "each Year-Month member's key is set to the 1st day of that month".</li>
<li>Quick Ref rule: a month is active if its first day is on or after the launch date and before the withdrawal date.</li>
<li>Variant: <code>dateadd(Time.#.Key, 1, [month])</code> is the first day of the next month. If that is after the launch date, the SKU was on sale for part of this month. dateadd with <code>[month]</code> is documented; applying it to a Time key inside this scope is my combination <em class="uv">(not in the source docs, verify)</em>.</li>
<li><code>else null</code>: no value, so no row. That is why only active months appear.</li>
</ul>
<p><b>What you get</b></p>
<table>
<tr><th>SKU</th><th>Launch</th><th>Withdrawal</th><th>Doc rule (doc result)</th><th>Partial-month variant (my calculation)</th></tr>
<tr><td>Liril Fresh - 75</td><td>2/10/2017</td><td>4/10/2017</td><td>2017-M3, M4</td><td>2017-M2, M3, M4</td></tr>
<tr><td>Liril Strong - 100</td><td>3/20/2018</td><td>6/20/2018</td><td>2018-M4, M5, M6</td><td>2018-M3, M4, M5, M6</td></tr>
<tr><td colspan="3">Rows created</td><td>5</td><td>7</td></tr>
</table>
<p>Check with <code>select (&amp;CWV * [Item].[SKU] * [Time].[Year-Month] * {Measure.[SKUActiveFlag]});</code>, which should return exactly those rows.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Not deciding the partial-month rule. February is excluded in the doc rule because 1 February is before 10 February. Planners usually expect the launch month to count. Agree it with them; it changes counts and every spread that uses the flag.</li>
<li>Re-running after a date change without clearing first. Whether evaluatemember's else-null removes a flag that already exists is not documented <em class="uv">(not in the source docs, verify)</em>. To be safe, null out the flag for the affected SKUs with a regular scope, then run the evaluatemember again.</li>
<li>SKUs with no withdrawal date. The docs do not say how a comparison with null behaves, so such SKUs may get no rows at all. Handle it explicitly, for example <code>(Isnull(Measure.[SKUWithdrawalDate]) || Time.#.Key &lt; Measure.[SKUWithdrawalDate])</code>. That expression is mine <em class="uv">(not in the source docs, verify)</em>. With no end date, the SKU is flagged up to the last month in the Time dimension.</li>
<li>Using cartesian instead. It would write the same constant into every SKU × month.</li>
<li>Level names. The Quick Ref model has <code>[Time].[Year-Month]</code>; the course model has <code>[Time].[Month]</code>. Use the tenant's level.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"How many SKUs are active per brand each month?"</b> If the flag's aggregation is Sum, select it at Brand level: <code>select (&amp;CWV * [Item].[Brand] * [Time].[Year-Month] * {Measure.[SKUActiveFlag]});</code>. Each SKU adds 1 to its brand in each active month, the same counting idea as the Quick Ref's SKUByYear measure. The Quick Ref's other use for the flag: as basis and assortment measure of a spread, so an adjustment lands only in active months.</p>`,
    tip: 'Raise the partial-month question yourself. It is a business decision hidden inside a date comparison, and it changes every number built on the flag.'
  },

  't28-06': {
    s: 'With a basis that has values, the 1,200 is split in the basis proportions across the products and months under that category and quarter. If the basis is empty for all of them, the null basis gives the proportions. If both are empty, it is split equally over all possible leaves and new rows are created. The trap: the null basis is only used when the basis adds up to zero. If one product has basis and another has none, the first gets everything.',
    a: `<p><b>The code</b></p>
<p>Units is stored at Version × Product Name × Month, spreading type Distribute To Leaves. The category is cut down to two products for the example (illustrative):</p>
<table>
<tr><th>Basis Measure Type</th><th>Basis Measure</th><th>Spreading Type</th></tr>
<tr><td>Basis Measure</td><td>Units LY</td><td>Distribute To Leaves</td></tr>
<tr><td>Null Basis Measure</td><td>Demand Quantity</td><td>Distribute To Leaves</td></tr>
</table>
<p>The planner's grid edit, written as a statement:</p>
<pre><code>spread scope: (&amp;CWV * [Product].[Product Category].[Adventure] * [Time].[Quarter].[01-01-2025]);
    Measure.[Units] = 1200;
end scope;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li>The scope sits above the stored grain, at category × quarter. The spreading config on Units decides how the value reaches the six leaves (2 products × 3 months).</li>
<li>Basis Measure: "Higher level value is distributed to leaves, proportional to the Basis Measure Value at the leaves."</li>
<li>Null Basis Measure: "If sum of Basis Measure at all the leaves is zero/null then Null Basis Measure is used".</li>
<li>Neither: "the higher level value is distributed equally among all possible leaves. New intersections are created."</li>
<li>All basis measures must have the same granularity as Units.</li>
</ul>
<p><b>What you get</b></p>
<p>Illustrative numbers; each case follows the Quick Ref's rule.</p>
<table>
<tr><th>Leaf</th><th>A: basis (Units LY)</th><th>A result</th><th>B: basis empty, null basis</th><th>B result</th><th>C: both empty</th><th>D: basis on Andean only</th></tr>
<tr><td>Andean Jan</td><td>30</td><td>180</td><td>10</td><td>120</td><td>200</td><td>30 → 360</td></tr>
<tr><td>Andean Feb</td><td>30</td><td>180</td><td>10</td><td>120</td><td>200</td><td>30 → 360</td></tr>
<tr><td>Andean Mar</td><td>40</td><td>240</td><td>20</td><td>240</td><td>200</td><td>40 → 480</td></tr>
<tr><td>Zpulse Jan</td><td>20</td><td>120</td><td>20</td><td>240</td><td>200</td><td>(empty) → nothing</td></tr>
<tr><td>Zpulse Feb</td><td>40</td><td>240</td><td>20</td><td>240</td><td>200</td><td>(empty) → nothing</td></tr>
<tr><td>Zpulse Mar</td><td>40</td><td>240</td><td>20</td><td>240</td><td>200</td><td>(empty) → nothing</td></tr>
<tr><td><b>Total</b></td><td>200</td><td>1,200</td><td>100</td><td>1,200</td><td>1,200, 6 new rows</td><td>1,200, all on Andean</td></tr>
</table>
<ul>
<li>A: 1,200 / 200 = 6 per basis unit.</li>
<li>B: the basis adds up to zero over these leaves, so the null basis (100 in total) gives 12 per unit.</li>
<li>C: an equal split. In the Quick Ref, Palmolive's 80 over two SKUs with no Sold values gives 40 and 40.</li>
<li>D: the basis sum is 100, not zero, so the null basis is never looked at, and Zpulse gets nothing. This matches the Quick Ref's example: Cinthol had no basis and Breeze had 3, so all 80 went to Breeze, although Cinthol had a null basis value of 1.</li>
</ul>
<p>Uneven splits may display rounded: the Quick Ref shows 23 for each half of 45.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Reading "null basis" as a per-leaf fallback. It applies to the whole set of leaves under the edited cell, and only when the basis sum is zero or null (case D).</li>
<li>Forgetting that case C creates rows for every possible leaf, including products the category still holds but no longer sells. An Assortment Basis Measure stops that: values go "only on leaves where Assortment Basis Measure is not null &amp; greater than zero".</li>
<li>"Neither" meaning no spreading rule at all. Then the planner cannot type 1,200 at that level: "If no spreading rule is defined for a measure, then the measure cannot be updated/edited at a higher level of aggregation."</li>
<li>Spreading into a calculated measure. "Spreading can't be done on calculative measures."</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"The planner then changes 1,200 to 1,500. What happens if the basis is Units itself?"</b> With a self basis, the existing split becomes the proportion, so every leaf is scaled by 1.25 and the planner's shape is kept. The course runs this with Order Forecast: the first spread of 2,200 follows the null basis (Demand Quantity), and the second spread of 2,500 follows the existing Order Forecast.</p>`,
    tip: 'Case D, where the basis exists on only some leaves, is the one to volunteer. It is how real forecasts end up with a product at zero, and it shows you know the null basis is checked on the sum, not leaf by leaf.'
  },

  't28-07': {
    s: 'RESPREAD re-splits values that were already spread, using the Respread Basis Measure set up in the measure\'s spreading config. I use it when the basis data has changed since the original spread, or when I want to try a different basis, and I do not want to re-enter the top-level numbers. The syntax is RESPREAD Measure.[target] USING Scope:(...); and I check the result with a select that shows the basis and the target side by side.',
    a: `<p><b>The code</b></p>
<p>Spreading config on DiscountAtProduct (Quick Ref):</p>
<table>
<tr><th>Basis Measure Type</th><th>Basis Measure</th><th>Spreading Type</th></tr>
<tr><td>BasisMeasure</td><td>SubTotal</td><td>DistributeToLeaves</td></tr>
<tr><td>RespreadBasisMeasure</td><td>SubTotal</td><td>DistributeToLeaves</td></tr>
</table>
<pre><code>RESPREAD Measure.[DiscountAtProduct]
    USING Scope:([Customer].[City] * [Product].[ProductId]
                 * [Version].[Version Name].[CurrentWorkingView]);

select (Version.[Version Name] * Customer.[City] * Product.[ProductID]
        * {Measure.[SubTotal], Measure.[Discount], Measure.[DiscountAtProduct]});</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>RESPREAD Measure.[...]</code>: the target, the measure whose leaf values are recalculated.</li>
<li><code>USING Scope:( ... )</code>: where to respread. There is no <code>end scope</code>; it is one statement ending in a semicolon.</li>
<li>Respread Basis Measure: "Respreading kicks in with the Respreading Command." It is a separate row in the spreading config. The Quick Ref: "User must define the respread measure while defining the basis measure in UI". It can differ from the normal basis; in this example both are SubTotal.</li>
<li>"All other spreading behaviour remains same": Null Basis and Assortment Basis work as in a normal spread.</li>
<li>Text in the PDF: the scope reads <code>[Customer].[Customer.[City]</code>. The page image shows the same typo. I write <code>[Customer].[City]</code>. Note also <code>ProductId</code> in the scope and <code>ProductID</code> in the check select: use the tenant's exact spelling.</li>
</ul>
<p><b>What you get</b></p>
<p>The Quick Ref result (some rows):</p>
<table>
<tr><th>City</th><th>ProductID</th><th>SubTotal</th><th>Discount (city)</th><th>DiscountAtProduct</th></tr>
<tr><td>Bareilly</td><td>OFF-AP-10002892</td><td>180</td><td>21,708</td><td>18</td></tr>
<tr><td>Bareilly</td><td>TEC-PH-10002275</td><td>144,293</td><td>21,708</td><td>14,429</td></tr>
<tr><td>Bareilly</td><td>FUR-TA-10001539</td><td>41,939</td><td>21,708</td><td>4,194</td></tr>
<tr><td>Pune</td><td>TEC-PH-10001254</td><td>32,270</td><td>3,232</td><td>3,227</td></tr>
<tr><td>Pune</td><td>OFF-PA-10001950</td><td>47</td><td>3,232</td><td>5</td></tr>
</table>
<p>My check of the doc's numbers: Bareilly's seven SubTotals add up to 217,081, and 21,708 is 10% of that, so each product gets about 10% of its SubTotal. Pune's two add up to 32,317, against a discount of 3,232. Each city's discount is preserved and re-split by SubTotal. The doc does not say in words which level's total is held; I read it from this result.</p>
<p><b>When I need it</b></p>
<ul>
<li>The basis changed after the spread (new SubTotals were loaded), and the leaves still show the old split. The Quick Ref's reason: spreading was already done, but the new data has changed, so the user wants to respread it.</li>
<li>Trying a different basis without retyping the totals. The course assignment respreads SupplyProduct using DemandProduct as the basis and compares the results with the earlier spread.</li>
<li>Not for the first spread: a planner edit or a spread scope does that, using the normal basis.</li>
</ul>
<p><b>Common mistakes</b></p>
<ul>
<li>Running RESPREAD without a Respread Basis Measure in the config. The doc says it must be defined; what happens without one is not described.</li>
<li>Expecting the totals to change. Respread moves value between leaves; the parent totals stay (Bareilly is still 21,708).</li>
<li>Respreading with an empty basis and getting an equal split. The normal rules still apply: a zero basis sum falls back to the null basis, then to equal shares.</li>
<li>Forgetting that it commits. Run the check select before and after on one city.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Why not run the spread scope again with the same total?"</b> With a self basis, a second spread keeps the existing shape (the course's Order Forecast case), so changed SubTotals would not show. And with a spread scope you must know and retype every parent value. RESPREAD keeps the current totals and only changes the split, using its own basis.</p>`,
    tip: 'Quote the config row by name, RespreadBasisMeasure, and say that respread keeps the parent totals and changes only the split. Checking the doc\'s numbers (about 10% of SubTotal) shows you verify results rather than trust them.'
  },

  't28-08': {
    s: 'For Units, which sums, Distribute To Leaves is right: setting the state to 8 over cities holding 4 and 6 gives 3.2 and 4.8, which add back to 8. Copy To Leaves gives 8 and 8, which reads back as 16. For a Min price it is the other way round: Copy gives every city the new price and the Min reads back correctly, while Distribute shrinks the prices in proportion and the Min reads back far too low. The Quick Ref says Copy fits Min, Max and Avg measures.',
    a: `<p><b>The code</b></p>
<p>Two cities under the state Gujarat, as in the Quick Ref. The planner sets a new state-level value, the same as this statement:</p>
<pre><code>spread scope: (&amp;CWV * [Customer].[State].[Gujarat]);
    Measure.[NewUnitSold] = 8;
end scope;

select (Version.[Version Name] * Customer.[State].[Gujarat] * Customer.[City]
        * {Measure.[UnitSold], Measure.[NewUnitSold]});</code></pre>
<p><b>Line by line</b></p>
<ul>
<li>Copy To Leaves: "the new value set at the higher level of aggregation is copied to all of the children".</li>
<li>Distribute To Leaves: children are set "proportional to corresponding child values of a specified measure"; with the measure itself as basis, that is a self basis.</li>
<li>The rule: Copy To Leaves "makes sense when aggregation type is set to Min, Max, Avg, AvgNonNull and AvgNonNullOrZero". The Quick Ref's reason: with Sum, a parent of 100 copied to two children reads back as 200.</li>
</ul>
<p><b>What you get</b></p>
<p>Units (aggregation Sum). The cities hold 4 and 6; the state is set to 8:</p>
<table>
<tr><th></th><th>Valsad</th><th>Ahmedabad</th><th>State reads back</th></tr>
<tr><td>Copy To Leaves</td><td>8</td><td>8</td><td>16, wrong</td></tr>
<tr><td>Distribute To Leaves (self basis)</td><td>3.2</td><td>4.8</td><td>8</td></tr>
</table>
<p>The Quick Ref's own runs: Copy with 8 gives 8 and 8; Distribute with 15 gives 6 and 9.</p>
<p>Min price (aggregation Min). Illustrative city prices 40 and 60, so the state shows 40. The planner sets 50:</p>
<table>
<tr><th></th><th>Valsad</th><th>Ahmedabad</th><th>State reads back (Min)</th></tr>
<tr><td>Copy To Leaves</td><td>50</td><td>50</td><td>50</td></tr>
<tr><td>Distribute To Leaves (self basis)</td><td>20</td><td>30</td><td>20, wrong</td></tr>
</table>
<p>The Distribute row is my calculation: 50 split 40:60. The doc describes only the proportional rule, with no adjustment for the aggregation type.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Assuming the platform will refuse a bad combination. The Quick Ref's own basis examples spread a brand-level Price to SKUs with Distribute To Leaves (Palmolive 80 → 20 and 60 by Sold). The engine applies the rule you configure; the aggregation type decides whether the result reads back sensibly.</li>
<li>Thinking the basis value matters for Copy To Leaves. It is only a flag: "Value of this measure plays no role in final assignment." Leaves whose basis is zero or null are not copied to. For a Min price, a city left out keeps its old value, so the state can still show that old Min instead of the new price <em class="uv">(my inference from the flag rule, verify)</em>.</li>
<li>Copy also overwrites every child. If only one city should change, edit that city, not the state.</li>
<li>Assortment Basis Measure applies to both types: only leaves with a non-zero, non-null value are assigned.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"And a measure with Avg aggregation?"</b> Copy as well. The Quick Ref's explanation: with Avg, copying 100 to the children reads back as 100, the value the planner entered. The same holds for AvgNonNull, AvgNonNullOrZero and Max. So I look at the aggregation type first: Sum or similar means Distribute, and Min, Max or an average means Copy.</p>`,
    tip: 'Make it a rule you can say in one line: the spreading type must match the aggregation type, so the parent reads back what the planner typed. Then prove it with the 8 → 16 example.'
  }
});
