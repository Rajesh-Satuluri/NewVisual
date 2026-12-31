window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* t27: IBPL Coding Lab, batch 1 */

  't27-01': {
    s: 'I select at Brand level and let o9 roll Sales up from the SKUs. I pin the version to CurrentWorkingView, put the 2025 Year member in the select, and sort with orderby Measure.[Sales] desc. Leaving SKU and month out is what makes it a total: each measure rolls up by its own aggregation type.',
    a: `<p><b>The query</b></p>
<pre><code>select (Version.[Version Name].[CurrentWorkingView] * [Item].[Brand]
        * [Time].[Year].[2025] * {Measure.[Sales]})
orderby Measure.[Sales] desc;</code></pre>
<p>The same result with the filters moved to the where clause, so only Brand and Sales show as columns:</p>
<pre><code>select ([Item].[Brand] * {Measure.[Sales]})
where {Version.[Version Name].[CurrentWorkingView], [Time].[Year].[2025]}
orderby Measure.[Sales] desc;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>Version.[Version Name].[CurrentWorkingView]</code>: the version. A measure query must have a version filter, in the select or in the where clause, or it fetches 0 rows. <code>&amp;CWV</code> is the usual named set for the same member, if your tenant defines it.</li>
<li><code>[Item].[Brand]</code>: the output grain. Sales is stored lower (by SKU and month in the Quick Ref model), so asking for Brand rolls the values up. Each SKU's sales land in its brand.</li>
<li><code>[Time].[Year].[2025]</code>: one member, written with dot notation. The course writes year filters as <code>[Time].[Year].filter(#.Name in {[2024],[2025]})</code> when there is more than one year.</li>
<li><code>{Measure.[Sales]}</code>: measures go in curly braces with the <code>Measure.</code> prefix.</li>
<li><code>orderby Measure.[Sales] desc</code>: ascending is the default, so <code>desc</code> puts the biggest brand first.</li>
<li>Second form: the course does the same thing when it filters on Product Name and Version in the where clause without showing them as columns.</li>
</ul>
<p><b>What you get</b></p>
<p>One row per brand that has 2025 sales, biggest first (illustrative shape):</p>
<table>
<tr><th>Version Name</th><th>Brand</th><th>Year</th><th>Sales</th></tr>
<tr><td>CurrentWorkingView</td><td>Fructis</td><td>2025</td><td>(total of all Fructis SKUs)</td></tr>
<tr><td>CurrentWorkingView</td><td>Liril</td><td>2025</td><td>(smaller total)</td></tr>
</table>
<p>A brand with no 2025 sales does not show up at all. A select returns only intersections that hold data.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Leaving out the version: you get 0 rows, not an error.</li>
<li>Selecting <code>[Item].[SKU]</code> as well and then expecting brand totals. Every level you add to the select becomes part of the grain.</li>
<li>Assuming every measure sums. The roll-up follows the measure's aggregation type. The Quick Ref shows a "with calculated members" example where Unit Price averages and Unit Sold sums at the version level. Check the type before you call a number a total.</li>
<li>Writing <code>Measure.[Sales] &gt; 1000</code> in the where clause to mean "brands above 1000". The where clause filters the stored, granular rows <i>before</i> the roll-up. To filter on the brand total, use a post-filter: <code>(select ...).filter(Measure.[Sales] &gt; 1000)</code>.</li>
<li>In an ascending sort, "null is counted as zero", so empty rows come first.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Only the top 3 brands?"</b> Keep the descending sort and add a row limit, as the Quick Ref's own syntax example does (<code>orderby ... desc limit 6</code>):</p>
<pre><code>select (Version.[Version Name].[CurrentWorkingView] * [Item].[Brand]
        * [Time].[Year].[2025] * {Measure.[Sales]})
orderby Measure.[Sales] desc
limit 3;</code></pre>
<p>The Quick Ref also says <code>top</code> and <code>bottom</code> can be used instead of <code>limit</code> to show the top or bottom n rows.</p>`,
    tip: 'Say out loud that the grain is whatever you list in the select. Brand-only means brand totals. Then mention the where-versus-post-filter point for "brands above X": that one detail shows you have written these queries for real.'
  },

  't27-02': {
    s: 'A select only returns intersections that hold data, so a SKU that sold nothing this year just does not appear. You cannot pick it up with a where clause. I split it in two. A post-filter on Isnull catches SKUs that have a row this year but an empty Sales value. For SKUs with no row at all, I compare the full SKU list with the list of SKUs that sold.',
    a: `<p><b>The query</b></p>
<p>1. SKUs that did sell this year:</p>
<pre><code>select (Version.[Version Name].[CurrentWorkingView] * [Item].[SKU]
        * [Time].[Year].filter(#.[Year$IsCurrent] == True)
        * {Measure.[Sales]});</code></pre>
<p>2. The full SKU list, and how many there are:</p>
<pre><code>select ([Item].[SKU]);
select [Item].[SKU].count;</code></pre>
<p>3. SKUs that have a row this year (for example a price) but no Sales value:</p>
<pre><code>(select (Version.[Version Name].[CurrentWorkingView] * [Item].[SKU]
         * [Time].[Year].filter(#.[Year$IsCurrent] == True)
         * {Measure.[Sales], Measure.[Price]})
).filter(Isnull(Measure.[Sales]));</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>#.[Year$IsCurrent] == True</code>: the current year, by the same pattern the course uses for <code>#.[Week$IsCurrent]</code> and <code>#.[Quarter$IsCurrent]</code>. The lab Time file loads an IsCurrent flag for Year too. The course tenant also has the named set <code>&amp;CurrentYear</code>, defined as <code>&amp;CurrentQuarter.relatedmembers([Year])</code>.</li>
<li>Query 1 lists only SKUs with data. The Quick Ref shows this behaviour: a select on a measure with no intersections "returns zero records to start with", and 8 rows only after a cartesian scope creates them.</li>
<li>Query 2 has no measure, so it lists every SKU member, including ones that never sold. <code>.count</code> works because there is only one level attribute.</li>
<li>Query 3: Sales and Price sit in the same measure group in the Quick Ref model. A row exists when either one has a value. The Quick Ref's own output shows a row like that, with Price filled and Sales blank. The post-filter <code>.filter(Isnull(Measure.[Sales]))</code> keeps those rows. The docs show Isnull as a transient and <code>~IsNull</code> in a where clause, but not plain Isnull inside a post-filter <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>What you get</b></p>
<p>Query 3 returns the kind of row the Quick Ref itself shows (its example is at month level):</p>
<table>
<tr><th>Version Name</th><th>SKU</th><th>Year-Month</th><th>Sales</th><th>Price</th></tr>
<tr><td>CurrentWorkingView</td><td>Fructis Shine - 500</td><td>2016-M12</td><td></td><td>250</td></tr>
</table>
<p>Queries 1 and 2 give two SKU lists. The SKUs in list 2 but not in list 1 are the ones with no sales this year.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Writing <code>where {Isnull(Measure.[Sales])}</code> and expecting the missing SKUs. Missing intersections are not rows, so there is nothing to test.</li>
<li>Assuming <code>coalesce(Measure.[Sales], 0)</code> in a select adds the missing rows. The Quick Ref's line "regular scope statement doesn't create intersections except when using coalesce" is about scope statements, not selects.</li>
<li>Leaving a <code>limit</code> on the SKU list. The Quick Ref points out that Liril SKUs were left out of a result "due to limit", so a capped list makes SKUs look missing.</li>
<li>Forgetting soft-deleted SKUs. <code>deletemember</code> only marks a member inactive (its <code>$InActive</code> property) until a purge. Check that before you report a SKU as "not selling" <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"How do you produce the final list in practice?"</b> For a one-off, I run queries 1 and 2 in the Debugging workspace, use <b>CSV Download</b> or <b>Export to Excel</b>, and match the two lists there. The Quick Ref names "verification through external tools like excel (vlookup)" as a use case. If the business needs it every week, I download both lists through GraphCube IBPL Query nodes and do the anti-join in a Spark SQL step <em class="uv">(not in the source docs, verify)</em>.</p>`,
    tip: 'Lead with "a select only returns intersections that have data". It explains why the obvious where-clause answer fails, and interviewers often ask this question just to hear that.'
  },

  't27-03': {
    s: 'I compute the absolute error with abs() as a transient, then divide by Actuals with safedivide so a zero actual returns a default instead of an error. Accuracy is 1 minus that ratio, times 100. I also say where I compute it: at SKU-month grain, because at brand level the plus and minus errors cancel out.',
    a: `<p><b>The query</b></p>
<pre><code>select (Version.[Version Name].[CurrentWorkingView] * [Item].[SKU] * [Time].[Year-Month]
        * {Measure.[Forecast], Measure.[Actuals],
           abs(Measure.[Forecast] - Measure.[Actuals]) as transient.AbsError,
           (1 - safedivide(transient.AbsError, Measure.[Actuals], 1)) * 100
              as transient.AccuracyPct});</code></pre>
<p>If a zero actual should show blank instead of 0%, use the if-then-else form the Quick Ref uses for "only when the divisor is not zero":</p>
<pre><code>(if (Measure.[Actuals] != 0)
   then (1 - transient.AbsError / Measure.[Actuals]) * 100
   else null) as transient.AccuracyPct</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>Measure.[Forecast]</code>, <code>Measure.[Actuals]</code>: the Quick Ref's own measures for this example. They are in one measure group, and its output shows them by Version, Year-Month and SKU.</li>
<li><code>abs(...) as transient.AbsError</code>: a transient column that exists only in the result. The next transient reuses it by name, the same chaining the Quick Ref shows with totalRevenue and Discount.</li>
<li><code>safedivide(a, b, 1)</code>: returns the third argument when b is 0 (<code>safedivide(8,0,3)</code> gives 3). Plain <code>/</code> with a zero divisor "will cause an error". With a default of 1, a zero actual gives 1 − 1 = 0% accuracy.</li>
<li><code>* 100</code>: or leave the ratio as it is and give the column a number format that ends in <code>%</code>, which multiplies by 100 for display.</li>
<li>Null actuals: the Quick Ref says division with a null measure returns null, so months with no actuals come out blank.</li>
</ul>
<p><b>What you get</b></p>
<p>One row per SKU and month with Forecast, Actuals, AbsError and AccuracyPct (illustrative): forecast 90 and actual 100 gives AbsError 10 and accuracy 90. Forecast 300 and actual 100 gives −100, because the error is bigger than the actual.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Plain division with no zero check: a query error on the first SKU with zero actuals.</li>
<li>Forgetting nulls in subtraction: "if a measure has a null value, then the result of the operation will be null". Wrap a measure in <code>coalesce(..., 0)</code> only if a missing forecast really means zero.</li>
<li>Negative accuracy. If the business wants a floor of 0%, wrap it in <code>max(..., 0)</code>. The Quick Ref lists <code>max</code> as a function that takes several values.</li>
<li>Computing it at brand or year level in the select. The transient then uses rolled-up Forecast and Actuals, so over- and under-forecasts cancel out <em class="uv">(not in the source docs, verify)</em>. The Quick Ref makes the same point about summing Error versus AbsoluteError.</li>
<li>The Quick Ref itself says the formulas are "just for illustration": confirm the accuracy definition with the planners first.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"They want accuracy by brand. How?"</b> Store the absolute error at the low grain first, then aggregate it. The Quick Ref's block scope computes both errors in one pass, because the measures share one measure group:</p>
<pre><code>block scope: ([Version].[Version Name].[CurrentWorkingView] * [Time].[Year] * [Item].[SKU]);
    Measure.[Error] = Measure.[Forecast] - Measure.[Actuals];
    Measure.[AbsoluteError] = abs(Measure.[Forecast] - Measure.[Actuals]);
end scope;</code></pre>
<p>Then select at brand level with <code>(1 - safedivide(Measure.[AbsoluteError], Measure.[Actuals], 1)) * 100</code>. The doc's example scopes by Year × SKU. I would scope at the stored month grain, so the abs is taken per month before anything is summed <em class="uv">(not in the source docs, verify)</em>.</p>`,
    tip: 'Mention the cancelling-out problem at aggregate level without being asked. It is the difference between someone who writes the formula and someone who has explained a wrong accuracy number to a planner.'
  },

  't27-04': {
    s: 'I keep the row on the current month and use the at operator to pull the same measure 12 months back: Measure.[Sales]@(Time.#.leadoffset(-12)). Then growth is safedivide of this year minus last year, over last year. leadoffset on its own would move the row itself. @ keeps the row and fetches the other value.',
    a: `<p><b>The query</b></p>
<pre><code>select (Version.[Version Name].[CurrentWorkingView] * [Item].[Brand]
        * [Time].[Year].[2025].relatedmembers([Year-Month])
        * {Measure.[Sales],
           Measure.[Sales]@(Time.#.leadoffset(-12)) as transient.SalesLY,
           safedivide(Measure.[Sales] - transient.SalesLY, transient.SalesLY, 0) * 100
              as transient.YoYPct});</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>[Time].[Year].[2025].relatedmembers([Year-Month])</code>: the 12 months of 2025 as rows. relatedmembers goes down (or up) the hierarchy.</li>
<li><code>Time.#</code>: the Time member of the current row.</li>
<li><code>.leadoffset(-12)</code>: moves along the same level, so 12 Year-Month members back is the same month last year. The Quick Ref shows <code>Time.[Day].[22].leadoffset(-12)</code> returning day 10.</li>
<li><code>@( ... )</code>: "refers to the value of a measure for a different member of one of the dimensions". The Quick Ref example <code>Measure.[UnitSold]@(Time.#.leadoffset(2))</code> shows the week-3 value on the week-1 row.</li>
<li><code>transient.SalesLY</code> is reused in the next transient. I give transients names without spaces, so they are easy to reference.</li>
<li><code>safedivide(..., 0)</code>: no error when last year is zero.</li>
</ul>
<p><b>What you get</b></p>
<table>
<tr><th>Version Name</th><th>Brand</th><th>Year-Month</th><th>Sales</th><th>SalesLY</th><th>YoYPct</th></tr>
<tr><td>CurrentWorkingView</td><td>Fructis</td><td>2025-M1</td><td>this year</td><td>Jan of last year</td><td>growth %</td></tr>
<tr><td>CurrentWorkingView</td><td>Fructis</td><td>2025-M2</td><td>...</td><td>...</td><td>...</td></tr>
</table>
<p>The table is illustrative. Month names follow the Quick Ref's <code>2016-M5</code> pattern.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Putting <code>[Time].[Year-Month].leadoffset(-12)</code> in the row set. That moves the rows to last year (day 22 becomes day 10). It does not put both years side by side.</li>
<li>leadoffset(-12) at Week level for "last year": it counts members, not calendar years, so it only means last year at month grain. At year grain, use <code>leadoffset(-1)</code> on <code>[Time].[Year]</code>.</li>
<li>A default of 0 in safedivide hides "no history". If last year is null, the Quick Ref says division with a null gives null. I have not seen safedivide's behaviour with a null divisor documented <em class="uv">(not in the source docs, verify)</em>. For a new brand, I would rather show blank than 0%.</li>
<li>Comparing a partial current month with a full month last year. That is a business point, but interviewers like hearing it.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Why not filter 2025 in the where clause instead?"</b> The course example pins the row to one member, <code>[Time].[Quarter].[01-01-2025]</code>, and still reads the previous quarter with <code>Measure.[Shipping Cost]@(Time.#.LeadOffset(-1))</code>. So restricting the <i>rows</i> is safe. A where clause filters the stored data first, and the docs never show whether that also hides last year's cells from @. So I restrict the rows and leave last year out of the where clause <em class="uv">(not in the source docs, verify)</em>.</p>`,
    tip: 'Explain the difference between leadoffset as a member set (moves the row) and leadoffset inside @ (keeps the row, fetches the value). It is the core idea, and the SQL comparison is LAG(Sales, 12).'
  },

  't27-05': {
    s: 'I use datediff with the unit last: datediff(todatetime(order date), todatetime(delivery date), [day]) as a transient. Then an if-then-else compares actual with expected delivery and returns "late" or "on time". I keep only delivered orders with ~IsNull on the actual date. The course model has no ship-date measure, so I use Actual Delivery Date; a real Ship Date measure would slot straight in.',
    a: `<p><b>The query</b></p>
<pre><code>select (Version.[Version Name].[CurrentWorkingView] * [Customer].[Account]
        * [Product].[Product Name] * [Time].[Quarter]
        * {Measure.[Order Date], Measure.[Expected Delivery Date], Measure.[Actual Delivery Date],
           datediff(todatetime(Measure.[Order Date]),
                    todatetime(Measure.[Actual Delivery Date]), [day]) as transient.DaysToDeliver,
           datediff(todatetime(Measure.[Expected Delivery Date]),
                    todatetime(Measure.[Actual Delivery Date]), [day]) as transient.DaysLate,
           (if (Measure.[Actual Delivery Date] &gt; Measure.[Expected Delivery Date])
               then "late" else "on time") as transient.LateFlag})
where {~IsNull(Measure.[Actual Delivery Date])};</code></pre>
<p><b>Line by line</b></p>
<ul>
<li>The grain (Version × Account × Product Name × Quarter) is the grain of the course's delivery fact file, which holds Order Date, Expected and Actual Delivery Date.</li>
<li><code>datediff(d1, d2, [day])</code>: the unit comes last, unlike T-SQL. The Quick Ref's example gives a positive 224 months when the earlier date is first, so earlier date first gives a positive number of days.</li>
<li><code>todatetime(...)</code> around the measures follows the course's own days-late query. The Quick Ref also passes a date measure to datediff directly, so the wrap is a safe habit rather than a must.</li>
<li><code>if (...) then "late" else "on time"</code>: the course's Delivery Status pattern, turned round to flag late orders.</li>
<li><code>where {~IsNull(...)}</code>: <code>~</code> is NOT, so this keeps only orders that have been delivered.</li>
</ul>
<p><b>What you get</b></p>
<p>Worked out by hand from rows in the course's lab file:</p>
<table>
<tr><th>Account</th><th>Product</th><th>Order</th><th>Expected</th><th>Actual</th><th>DaysToDeliver</th><th>DaysLate</th><th>LateFlag</th></tr>
<tr><td>Percival Motors</td><td>Classic 360</td><td>04-30-2023</td><td>07-16-2023</td><td>08-15-2023</td><td>107</td><td>30</td><td>late</td></tr>
<tr><td>Percival Motors</td><td>CJ</td><td>06-23-2023</td><td>09-05-2023</td><td>09-08-2023</td><td>77</td><td>3</td><td>late</td></tr>
<tr><td>Percival Motors</td><td>R3R</td><td>04-16-2023</td><td>06-16-2023</td><td>06-16-2023</td><td>61</td><td>0</td><td>on time</td></tr>
</table>
<p>About 220 of the file's roughly 1,680 rows have no actual delivery date. The where clause drops them.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Writing the unit first, as in T-SQL, or swapping the dates, which flips the sign. Test once with two dates you know.</li>
<li>Leaving out the ~IsNull filter. Undelivered orders then go through the if-then-else, and the docs do not say how a null comparison is treated, so the flag cannot be trusted.</li>
<li>Typing a date in a format IBPL rejects. <code>ToDateTime("27-08-2018")</code> is an error. A numeric month must come first, or write the month in words.</li>
<li>Querying above the stored grain (for example Year instead of Quarter). The date measures then roll up by their aggregation type, and day counts no longer belong to one order.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Late means more than 7 days to ship. Change it."</b> Base the flag on the earlier transient. The Quick Ref shows a transient reusing an earlier one inside an if:</p>
<pre><code>(if (transient.DaysToDeliver &gt; 7) then "late" else "on time") as transient.LateFlag</code></pre>
<p>To list only late orders, wrap the select in a post-filter: <code>(select ...).filter(Measure.[Actual Delivery Date] &gt; Measure.[Expected Delivery Date])</code>.</p>`,
    tip: 'Say that you test the datediff sign with two known dates before you trust it. That habit, plus the ~IsNull filter for undelivered orders, sounds like real experience.'
  },

  't27-06': {
    s: 'count only works on a member set with a single level attribute. So for one brand I write [Item].[Brand].[Fructis].relatedmembers([SKU]).count. For every brand at once in one grid, I either list Brand × SKU and count the rows, or use a counting measure. The Quick Ref\'s SKUByYear measure is set to 1 per SKU and year, so selecting it by Brand gives SKUs per brand, as long as it sums.',
    a: `<p><b>The query</b></p>
<p>One brand, or a set of brands added together:</p>
<pre><code>select [Item].[Brand].[Fructis].relatedmembers([SKU]).count;
select [Item].[Brand].filter(#.Name in {[Fructis], [Liril]}).relatedmembers([SKU]).count;</code></pre>
<p>All brands in one grid, using a counting measure:</p>
<pre><code>select (Version.[Version Name].[CurrentWorkingView] * [Item].[Brand] * [Time].[Year]
        * {Measure.[SKUByYear]});</code></pre>
<p>All brands, from master data only:</p>
<pre><code>select ([Item].[Brand] * [Item].[SKU]);</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>.relatedmembers([SKU])</code>: goes down from the brand to its SKUs. <code>.count</code> then counts that member set.</li>
<li>The filter version adds the brands together. It gives one number, not one per brand. The Quick Ref's city example works the same way: 11 customers for Mumbai, 13 for Mumbai and Kanpur.</li>
<li><code>Measure.[SKUByYear]</code>: in the Quick Ref, a cartesian scope sets it to 1 for each SKU and year, and the doc says it was made "for counting SKU's active in a year" and "can be aggregated along various dimensions". At Brand level it adds up to the number of SKUs per brand per year, if its aggregation is Sum.</li>
<li>The Brand × SKU list gives one row per SKU with its brand. Count the rows per brand after a CSV download.</li>
</ul>
<p><b>What you get</b></p>
<p>The count queries return a single number. The Quick Ref's results for the same pattern are 11, 13 and 17 customers for one, two and three cities. The SKUByYear query returns one row per brand and year, with the SKU count in the measure column (illustrative).</p>
<p><b>Common mistakes</b></p>
<ul>
<li><code>select ([Item].[Brand] * [Item].[SKU].count);</code> is an error. The Quick Ref shows the city version failing "because there are two level attributes in the query".</li>
<li>Leaving a <code>limit</code> on the Brand × SKU list. You undercount, and nothing warns you.</li>
<li>Using a counting measure without checking it is complete. SKUByYear only counts SKUs where the scope created an intersection. In the Quick Ref only two SKUs were given one.</li>
<li>Deleted SKUs stay in the system as inactive members until a purge. Decide whether they should be counted <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Only count SKUs that actually sold in 2025, per brand."</b> That is a count of intersections that hold data, which is what <code>distinctcount</code> is for. The course uses it with <code>&amp;CWV</code> only; grouping it by brand in the rows is my extension <em class="uv">(not in the source docs, verify)</em>:</p>
<pre><code>select (Version.[Version Name].[CurrentWorkingView] * [Item].[Brand]
        * {distinctcount([Item].[SKU] * [Time].[Year].[2025] * Measure.[Sales])
           as transient.SKUsSold});</code></pre>`,
    tip: 'Give the two-level-attribute error as the trap before the interviewer does. Then offer the counting-measure idea, which shows you think in terms of the model, not just syntax.'
  },

  't27-07': {
    s: 'I filter the SKU level with # and combine two predicates with OR: filter(#.Name startswith([Liril]) || #.Name contains "Fresh"). The docs show two spellings because two different o9 documents were written differently. The Quick Ref puts the argument in round brackets, and the Essentials course writes startswith [v] without them. I use the Quick Ref form and run it once to confirm.',
    a: `<p><b>The query</b></p>
<pre><code>select (Version.[Version Name].[CurrentWorkingView]
        * [Item].[SKU].filter(#.Name startswith([Liril]) || #.Name contains "Fresh")
        * {Measure.[Sales]});</code></pre>
<p>Just the SKU names, no measure:</p>
<pre><code>select ([Item].[SKU].filter(#.Name startswith([Liril]) || #.Name contains "Fresh"));</code></pre>
<p>The same filter in the course's spelling:</p>
<pre><code>select ([Item].[SKU].filter(#.Name startswith [Liril] || #.Name contains [Fresh]));</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>.filter(...)</code> on a level attribute restricts its members. <code>#</code> stands for each member being tested.</li>
<li><code>startswith</code>, <code>endswith</code> and <code>contains</code> are filter predicates. The Quick Ref says they "can be used together using or(||) or and(&amp;&amp;)".</li>
<li><code>||</code> means either condition. A SKU that matches both, such as Liril Fresh - 75, still appears once, because the result is a member set.</li>
</ul>
<p><b>Why two syntaxes?</b> The IBPL Quick Reference writes <code>startswith([A])</code> and <code>contains "ja"</code>. The 834 Essentials course writes <code>startswith [v]</code>, <code>endswith [ts]</code> and <code>contains [auto]</code>, and in one practice answer <code>contains "or"</code>. They are separate documents with separate examples. The site's "docs disagree" page records the same thing.</p>
<p><b>What you get</b></p>
<p>With the SKU names that appear in the Quick Ref (illustrative): Liril Shine - 40, Liril Shine - 75, Liril Fresh - 75 and Liril Strong - 100 match "starts with Liril". Liril Fresh - 75 also matches "contains Fresh". Fructis Shine and Fructis Strong SKUs are left out.</p>
<p>The Quick Ref's own results suggest matching ignores case: <code>endswith([A])</code> returned names ending in a lower-case "a", and <code>contains "ja"</code> returned Jaipur. I would still confirm that on the tenant before relying on it.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Using <code>&amp;&amp;</code> when the requirement says "or". That returns only SKUs that match both.</li>
<li>Leaving out <code>#.Name</code>, or filtering on Name when users know the display name. <code>#.DisplayName</code> also works.</li>
<li>Filtering by a name pattern when the business really means "the Liril brand". <code>[Item].[Brand].[Liril].relatedmembers([SKU])</code> does not break when someone renames a SKU.</li>
<li>Mixing the two spellings in a query copied from a document and not running it once in the Debugging workspace.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Write it as two sets joined together."</b> unionWith "joins two lists of members together into one unique list":</p>
<pre><code>select ([Item].[SKU].filter(#.Name startswith([Liril]))
        .unionWith([Item].[SKU].filter(#.Name contains "Fresh")));</code></pre>
<p>For "both conditions", <code>intersectWith</code> keeps only the members found in both lists.</p>`,
    tip: 'Don\'t wait for the "why two syntaxes" part. Name both documents, say which one you follow, and say you check it in the Debugging workspace. That is how someone who uses these daily would answer.'
  },

  't27-08': {
    s: 'First I check how launch date is modelled. In the Quick Ref it is a measure by Version and SKU, so it is a plain select with orderby Measure.[SKULaunchDate] asc. If it is a member property instead, I add include memberproperties {[Item].[SKU], [LaunchDate]}, sort with orderby [Item].[SKU].[LaunchDate], and run it with Execute DataSource so the property shows as a column.',
    a: `<p><b>The query</b></p>
<p>Launch date as a measure (how the Quick Ref models it):</p>
<pre><code>select (Version.[Version Name].[CurrentWorkingView] * [Item].[SKU]
        * {Measure.[SKULaunchDate], Measure.[SKUWithdrawalDate]})
orderby Measure.[SKULaunchDate] asc
limit 100;</code></pre>
<p>Launch date as a member property (<code>[LaunchDate]</code> is an example name, not from the docs):</p>
<pre><code>select ([Item].[Brand] * [Item].[SKU]) on row,
       () on column
include memberproperties
    {[Item].[SKU], [LaunchDate]}
orderby [Item].[SKU].[LaunchDate] asc
limit 100;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li>Measure version: SKULaunchDate and SKUWithdrawalDate are stored by Version and SKU, so the select needs only those two levels.</li>
<li>Property version: <code>() on column</code> is empty because there are no measures. <code>include memberproperties</code> takes one <code>{level, property}</code> pair per property, with no comma between pairs.</li>
<li><code>orderby [Item].[SKU].[LaunchDate]</code>: to sort by a member you must say which property, such as <code>.Name</code>, <code>.Key</code> or a user property. The Quick Ref's example is <code>orderby [Geo].[City].[PinCode] desc</code>.</li>
<li>Run the property query with <b>Execute DataSource</b>. Plain Execute returns the properties as JSON.</li>
</ul>
<p><b>What you get</b></p>
<p>Measure version, using the Quick Ref's own data (dates in mm/dd/yyyy):</p>
<table>
<tr><th>Version Name</th><th>SKU</th><th>SKULaunchDate</th><th>SKUWithdrawalDate</th></tr>
<tr><td>CurrentWorkingView</td><td>Liril Fresh - 75</td><td>2/10/2017</td><td>4/10/2017</td></tr>
<tr><td>CurrentWorkingView</td><td>Liril Strong - 100</td><td>3/20/2018</td><td>6/20/2018</td></tr>
</table>
<p>Property version: columns such as Brand, SKU, SKUKey and LaunchDate, like the Quick Ref's Geo example (Region, City, CityKey, PinCode).</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Writing <code>orderby [Item].[SKU]</code> with no property.</li>
<li>Pressing Execute and getting a JSON blob. Use Execute DataSource.</li>
<li>Storing the date property as text. The Quick Ref's PinCode property is a string, and IBPL compares strings as text (<code>select(11) &lt; "2"</code> is true), so mm/dd/yyyy text would sort by month first, not by date <em class="uv">(not in the source docs, verify)</em>.</li>
<li>Choosing property versus measure without thinking. Properties are "used mainly to display additional information for a member but not used in aggregation". A measure has the Version grain, so a scenario can carry a different launch date.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"How would you correct one SKU's launch-date property?"</b> With updatemember. For a property, the new value goes in the <i>first</i> slot, where the key normally goes, as in the Quick Ref's PinCode example:</p>
<pre><code>updatemember([Item].[SKU] = {, "Liril Fresh - 75"},
             [Item].[LaunchDate] = {"2017-02-10",});</code></pre>
<p>For a measure, it is a one-cell <code>update Measure.[SKULaunchDate]@(...) = ...;</code> or a scope. The property name and the date text format above are illustrative <em class="uv">(not in the source docs, verify)</em>.</p>`,
    tip: 'Asking "is it a measure or a property?" before writing anything is the senior move. It changes the whole query and how you would maintain the value.'
  },

  't27-09': {
    s: 'In a GraphCube pipeline I add a GraphCube data node of type IBPL Query and give it a select at Version × Item × Location × Week with the measures, then push it to a data lake node. The query can be a plain select with the measures crossed in, or the on row / on column form. Both return the same data, and in either one the version must be there or the file comes back empty.',
    a: `<p><b>The query</b></p>
<p>Form 1, plain select:</p>
<pre><code>select (Version.[Version Name].[CurrentWorkingView] * [Item].[SKU]
        * [Location].[Location] * [Time].[Week]
        * {Measure.[Demand], Measure.[Stock]});</code></pre>
<p>Form 2, row/column axes:</p>
<pre><code>select (Version.[Version Name].[CurrentWorkingView] * [Item].[SKU]
        * [Location].[Location] * [Time].[Week]) on row,
       ({Measure.[Demand], Measure.[Stock]}) on column;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li>Level and measure names follow the docs' models: <code>[Item].[SKU]</code> from the Quick Ref, <code>[Location].[Location]</code> and <code>[Time].[Week]</code> from the course, and Demand and Stock from the Quick Ref's weekly example. On a real tenant you use its exact names, because the file has to match what the next step expects.</li>
<li>Version: the Quick Ref says the version filter is mandatory, "if skipped 0 rows will be fetched". It can be in the row set, as here, or in a where clause.</li>
<li>Form 1 versus Form 2: the Quick Ref calls them equivalent and says "usually UI queries are sent with row/column keywords". The Int3 tutorial's download queries are plain selects. In one real workspace I studied, about two-thirds of the IBPL Query nodes used the row/column form.</li>
<li>Where it lives: GraphCube pipeline → GraphCube data node with type <b>IBPL Query</b> → <b>Push</b> connector → data lake node (the tutorial's download writes Parquet under an <code>LS_Download/...</code> folder). With a push, the GraphCube pipeline is the orchestrator. At run time the step is the <b>O9DownloadDsvOperator</b>.</li>
<li>Time window: add a named set such as <code>&amp;FutureWeeks</code> or <code>&amp;PlanningWeeks</code> instead of <code>[Time].[Week]</code> to avoid pulling all history (the course defines these, if your tenant has them).</li>
</ul>
<p><b>What you get</b></p>
<p>A file with one row per SKU-Location-Week that holds data in at least one of the measures. Empty intersections are not returned. Columns are version, SKU, location, week, Demand and Stock. Check the real header names with File Preview in the File Browser (10 MB preview limit) before writing the next transformer <em class="uv">(not in the source docs, verify)</em>.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>No version: an empty file and a "successful" pipeline.</li>
<li>Leaving the <code>limit</code> from testing in the node. Rows are cut off and nothing warns you.</li>
<li>Testing a full-size query in the Debugging workspace. The Quick Ref warns "the browser or other client may hang if too many rows are pulled", and says bulk data should move through files. Test with a limit, then remove it in the node.</li>
<li>Leaving a level out by accident (for example Location). The measures then roll up across it, and the file has fewer, bigger rows.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"You need ten of these downloads. Ten nodes?"</b> No. Use an iterator. The tutorial keeps a runtime parameter holding a list of entries, each with a query and a path, for example <code>{"dimension":"select ([Personnel].[Email]);","path":"PersonnelMaster"}</code>. The pipeline gets an alias (<code>list</code>) with Iterators set to the list. The GraphCube IBPL Query node uses <code>{{list.dimension}}</code>, and the data lake node writes to <code>LS_Download/{{list.path}}/</code>. One pipeline then runs once per entry.</p>`,
    tip: 'Name the pieces: GraphCube data node of type IBPL Query, push connector, orchestrator, O9DownloadDsvOperator. Then say "version filter, or 0 rows". Concrete names plus that trap sound like hands-on work.'
  },

  't27-10': {
    s: 'FILTER_BY_UPDATES goes at the end of an on row / on column select. It returns only the cells changed in the current transaction that are not yet saved to the Live Server; if nothing changed, it returns nothing. I use it to check exactly what an update statement, or an edit in the web or Excel UI, touched before it is saved.',
    a: `<p><b>The query</b></p>
<pre><code>update Measure.[UnitPrice]@(Product.[ProductID].filter(#.Name in {[FUR-BO-10002545]}),
                            Version.[Version Name].filter(#.Key == 0)) = 10672;

select (Product.[ProductID] * Version.[Version Name].[CurrentWorkingView]
        * {Measure.[UnitPrice]}) on row, () on column FILTER_BY_UPDATES;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>update Measure.[UnitPrice]@(...) = 10672;</code>: changes one cell. <code>@</code> points at the intersection, here one product and the version whose key is 0 (CurrentWorkingView in the Quick Ref's tenant).</li>
<li>The select names the grain and measure to check. The Quick Ref puts the measure set in the row expression and leaves <code>() on column</code> empty. I copy that shape exactly.</li>
<li><code>FILTER_BY_UPDATES</code> goes after the axes, before the semicolon. It narrows the result to the cells updated "at the time of transaction".</li>
<li>Per the Quick Ref, it covers changes "made in excel UI or in Web UI" that "aren't saved on the Live server".</li>
</ul>
<p><b>What you get</b></p>
<p>Only the changed rows. The Quick Ref's printed result:</p>
<table>
<tr><th>ProductID</th><th>Version Name</th><th>UnitPrice</th></tr>
<tr><td>FUR-BO-10004834</td><td>CurrentWorkingView</td><td>12,092</td></tr>
</table>
<p>Note a mismatch in the source: the update targets FUR-BO-10002545 = 10672, but the printed result shows FUR-BO-10004834 at 12,092, which is the cell changed in the Quick Ref's earlier <code>update</code> example. The same page also has a "SelectSELECT" typo and an update with no semicolon. Read the example for its pattern, not its values.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Expecting it to show changes that are already saved. It only shows pending changes, and returns nothing if there are none. It is not an audit history.</li>
<li>Copying the doc's update line without the closing <code>;</code>. Every IBPL statement ends with a semicolon.</li>
<li>Using the plain <code>select (... * {...})</code> form. The docs only show FILTER_BY_UPDATES with the row/column form <em class="uv">(not in the source docs, verify)</em>.</li>
<li>Selecting at a different grain from the change. Check at the grain you edited.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"When would you use it in real work?"</b> When I test a rule or a scope by hand in the Debugging workspace before it becomes an active rule or an action-button rule. I run the statement, check with FILTER_BY_UPDATES that only the intended cells changed, and only then save. In an Int3 pipeline the save is an ExecuteQuery step running <code>save();</code>. After a save, the same check should come back empty <em class="uv">(not in the source docs, verify)</em>.</p>`,
    tip: 'Point out the mismatch in the doc\'s own example. Saying "the sample result doesn\'t match the update, so I go by the pattern" shows you actually read and ran these examples.'
  }
});
