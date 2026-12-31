window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* batch 4: t28-09..18 */

  't28-09': {
    s: 'I first test the formula as a regular scope, then put it in an active rule file: a Scope line with the current working view and the grain of the measures, and a Formula line Revenue = if price is not zero then price times units, else null. The rule fires by itself whenever a right-hand-side measure, units or price, changes. Revenue is then stored, so it aggregates correctly. The cost is that every change to units or price recalculates the rule over its scope, and chained rules add more, so I keep the scope tight.',
    a: `<p><b>The code</b></p>
<p>Step 1, test it as a scope statement in the Debugging workspace. The Quick Ref describes scopes as "tested before converting them to active rules". This is its own Revenue example, at Version × Year × SKU:</p>
<pre><code>scope: (&amp;CWV * [Time].[Year] * [Item].[SKU]);
    Measure.[Revenue] = if (Measure.[SKUPrice] != 0)
                        then Measure.[SKUPrice] * Measure.[UnitsSold]
                        else null;
end scope;</code></pre>
<p>Step 2, the active rule (Designer → Rule tab → Active Rules → + to add a rule file → + in the Active Rules pane). The course writes active rules as a Scope line plus Formula lines:</p>
<pre><code>Scope   &amp;CWV * [Time].[Year] * [Item].[SKU]
Formula Measure.[Revenue] = if (Measure.[SKUPrice] != 0)
        then Measure.[SKUPrice] * Measure.[UnitsSold] else null;</code></pre>
<p>The course's own version of the same idea, on the Delivery Measures group:</p>
<pre><code>Scope   &amp;CWV * &amp;AllAccounts * &amp;AllProducts * &amp;PlanningQuarters
Formula Measure.[Total Bill] = if (~IsNull(Measure.[Actual Delivery Date]))
        then Measure.[Unit Price ($)] * Measure.[Order Quantity] else null;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>Scope</code>: where the rule applies. <code>&amp;CWV</code> keeps it to the current working view. The Quick Ref: versions other than CurrentWorkingView "are archives of fact data and not modified by users", so a rule has no reason to touch them.</li>
<li>The rest of the Scope line is the grain of the measures. Revenue sits in the same measure group as SKUPrice and UnitsSold, so the rows already exist. A regular scope "doesn't create intersections except when using coalesce", and I would expect an active rule to behave the same way <em class="uv">(not in the source docs, verify)</em>.</li>
<li><code>if (Measure.[SKUPrice] != 0)</code>: the Quick Ref's guard. Where the price is 0, Revenue stays null instead of showing 0.</li>
<li><code>else null</code>: no value, no stored Revenue. The course uses the same shape with <code>~IsNull(...)</code> so the bill only appears once the order is delivered.</li>
</ul>
<p><b>What triggers it</b></p>
<p>The course definition: any change in the values of the right-hand-side measures "will dynamically trigger the rule execution". Here that is SKUPrice or UnitsSold. Editing Revenue itself is not a trigger, because Revenue is on the left.</p>
<ul>
<li>A planner edits UnitsSold in a grid and saves: Revenue for that row recalculates.</li>
<li>A scope statement changes SKUPrice: same thing, because it is a change of a right-hand-side value.</li>
<li>A fact file load or an Int3 GraphCube upload changes UnitsSold: I expect the rule to fire too, but the sources do not say so for loads <em class="uv">(not in the source docs, verify)</em>. I check it with a select after the first load.</li>
<li>Chains: in the course, Bill Payable = Total Bill − Discount and Discount uses Total Bill. A change in Order Quantity therefore recalculates Total Bill, and then the rules that read Total Bill. The order in which chained rules run is not described <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>What you get</b></p>
<p>The Quick Ref's result for the scope, then an illustrative planner edit with the active rule in place:</p>
<table>
<tr><th>Year</th><th>SKU</th><th>SKUPrice</th><th>UnitsSold</th><th>Revenue</th></tr>
<tr><td>2016</td><td>Liril Shine - 75</td><td>100</td><td>20</td><td>2,000</td></tr>
<tr><td>2016</td><td>Liril Strong - 100</td><td>150</td><td>10</td><td>1,500</td></tr>
<tr><td>2017</td><td>Liril Shine - 75</td><td>0</td><td>...</td><td>kept null (price is 0)</td></tr>
<tr><td>2017</td><td>Liril Strong - 100</td><td>160</td><td>11</td><td>1,760</td></tr>
<tr><td>2016, after edit</td><td>Liril Strong - 100</td><td>150</td><td>10 → 12</td><td>1,500 → 1,800 (illustrative)</td></tr>
</table>
<p><b>What it costs in performance</b></p>
<p>The sources say nothing about the cost of active rules, so this part is my reasoning <em class="uv">(not in the source docs, verify)</em>:</p>
<ul>
<li>Every save that changes a right-hand-side value runs the rule. A small edit is cheap. A bulk load or a broad scope on UnitsSold makes the rule run over every changed row, on top of the load itself.</li>
<li>Chains multiply the work: one change in Order Quantity runs Total Bill, then Bill Payable and Discount.</li>
<li>The scope decides how much can be touched. <code>&amp;CWV</code> and a named set for time (for example <code>&amp;PlanningQuarters</code>, or a future-only set) keep it small. A bare <code>[Version].[Version Name]</code> would include every version.</li>
<li>The alternatives cost less while editing: a calculated measure in a widget is computed only for that report and is not stored; an action button runs a rule only on demand; a scope step in the batch runs once after the load.</li>
</ul>
<p><b>Common mistakes</b></p>
<ul>
<li>Saving the rule before testing it as a scope. A bad active rule keeps rewriting data on every edit.</li>
<li>A null price. <code>!= 0</code> handles zero; how a comparison with null behaves is not documented. The course's <code>~IsNull(...)</code> style is safer, or both: <code>if (~IsNull(Measure.[SKUPrice]) &amp;&amp; Measure.[SKUPrice] != 0)</code>.</li>
<li>Making Revenue editable. A planner's typed value is overwritten the next time units or price change <em class="uv">(my inference from the trigger rule, verify)</em>.</li>
<li>Not checking that it fired. The course's note: after defining the rules, write select queries to verify the new measures are populated.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Why store Revenue at all? Use a calculated measure."</b> A stored Revenue with Sum aggregation adds up the row-level products, so brand and year totals are right. Price in the course model aggregates as Avg (Unit Price), and average price × total units is not the same number as the sum of price × units per row. Whether a widget calculated measure is computed per row or on the aggregated values is not described in the sources <em class="uv">(not in the source docs, verify)</em>, so for a measure that must roll up correctly I store it with an active rule.</p>`,
    tip: 'Say the trigger in one sentence: a change in any right-hand-side measure. Then volunteer the cost side yourself (chains, bulk loads, scope size) and say clearly that the docs do not quantify it. That honesty reads as experience.'
  },

  't28-10': {
    s: 'First I count the rows for that version and brand, plus two control slices: another brand in the same version and the same brand in another version, and I download the slice as a CSV. Then delete data for model with the version and the brand\'s SKUs in the where clause. I check the target count is zero and the controls have not moved. Then I load a fact file that holds only that version and brand, and check the count, the measure totals against the file, and the controls once more.',
    a: `<p><b>The code</b></p>
<p>The Quick Ref's SalesHistory group, stored by Version × Year-Month × SKU with SalesPrice and UnitsSold.</p>
<pre><code>-- 1. before: target, two controls, and a copy of the target
select (&amp;CWV * [Item].[Brand].[Fructis].relatedmembers([SKU]) * [Time].[Year-Month]
        * {Measure.[SalesPrice], Measure.[UnitsSold]});                 -- target: download as CSV
select (&amp;CWV * [Item].[Brand].[Liril].relatedmembers([SKU]) * [Time].[Year-Month]
        * {Measure.[SalesPrice], Measure.[UnitsSold]});                 -- control 1: other brand
select (Version.[Version Name].[ScenarioAllPlays] * [Item].[Brand].[Fructis].relatedmembers([SKU])
        * [Time].[Year-Month] * {Measure.[SalesPrice], Measure.[UnitsSold]}); -- control 2: other version

-- 2. delete the rows
delete data for model [SalesHistory]
where {Version.[Version Name].[CurrentWorkingView],
       [Item].[Brand].[Fructis].relatedmembers([SKU])};

-- 3. run the three selects again

-- 4. reload: fact file, CurrentWorkingView and Fructis rows only
Version.[Version Name],Time.[Year-Month],Item.[SKU],SalesPrice,UnitsSold
CurrentWorkingView,2016-M5,Fructis Shine - 500,250,100
CurrentWorkingView,2016-M6,Fructis Strong - 500,,100

-- 5. run the three selects again</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><b>Step 1.</b> The version is in every select: without it a select fetches 0 rows, and a "0 before" would prove nothing. The CSV Download button in the Debugging workspace saves the target slice, which is my fallback if the new file turns out wrong.</li>
<li><b>Step 2.</b> <code>delete data for model</code> removes "all intersections (rows) and hence all measures" of the group for the filters given. Both filters apply: the Quick Ref's result keeps the Liril row in CurrentWorkingView and every ScenarioAllPlays row.</li>
<li><b>Step 3.</b> Target 0 rows, both controls unchanged. The SKU members still exist: delete data removes fact rows; members go only with <code>deletemember</code> and <code>purge members</code>.</li>
<li><b>Step 4.</b> The header follows the course's fact files: a version column, one column per grain, then the measure names, spelled exactly as in the model. Members must exist before the load (dimensions first, then facts). An empty cell, like SalesPrice for Fructis Strong, loads as no value <em class="uv">(not in the source docs, verify)</em>. In Int3 the same file goes through the pipeline into the GraphCube node instead of a manual upload in Data Management.</li>
<li><b>Step 5.</b> Count equals the file's data rows, totals per measure equal the file's totals, and both controls are still unchanged. Reports → System → Measure Group Reports gives a second view.</li>
</ul>
<p><b>What you get</b></p>
<p>Using the Quick Ref's starting data (3 rows in each version):</p>
<table>
<tr><th>Check</th><th>Before</th><th>After delete</th><th>After reload</th></tr>
<tr><td>Target: CWV × Fructis</td><td>2 rows</td><td>0</td><td>2 (= file rows)</td></tr>
<tr><td>Control 1: CWV × Liril (Liril Shine - 40)</td><td>1 row</td><td>1</td><td>1</td></tr>
<tr><td>Control 2: ScenarioAllPlays × Fructis</td><td>2 rows</td><td>2</td><td>2</td></tr>
<tr><td>Fructis SKU members</td><td>exist</td><td>exist</td><td>exist</td></tr>
</table>
<p><b>Common mistakes</b></p>
<ul>
<li>Leaving the version out of the where clause. The delete then hits the brand in every version, archives included.</li>
<li>Deleting with no copy of the data. There is no undo. The CSV, or a tenant backup (Int3 has a FullTenantBackup transformer), is the way back.</li>
<li>A reload file with other brands in it. The load overwrites those rows too, and rows not in the file keep their old values. That is the reason to delete first: the reload must not leave stale Fructis rows behind.</li>
<li>Forgetting other measure groups. Delete data works on one group. If Fructis data also lives in a price or forecast group, list them all before starting.</li>
<li>Using delete data when only one measure must go. Then a null-out scope is the right tool; delete data takes every measure in the row.</li>
<li>Forgetting what runs after. Active rules that read UnitsSold, or batch procedures, may need to run so derived measures match the reloaded data.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Make it a pipeline step."</b> The reference Demand Planning batch already has this shape: a "Null out Measures data in LS" step before "Load Fact Data from LSU layer to LS". I would put the delete in an ExecuteQuery step (the tutorial's ExecuteQuery runs IBPL, its example is <code>save();</code>; I would test delete data there first <em class="uv">(delete data in ExecuteQuery not shown in the source docs, verify)</em>) and make the load depend on it, so the load never runs on top of a failed delete, and the delete never runs when the file is not there yet.</p>`,
    tip: 'Name the two controls: same version, other brand; same brand, other version. They prove the delete hit exactly the slice you meant, which is what "what to check at each step" is really asking.'
  },

  't28-11': {
    s: 'The call is exec procedure, the procedure name, and a JSON-like object: the parameter name in double quotes, a colon, and the values in square brackets, each value in double quotes, separated by commas. For example exec procedure Copy_Forecast { "Item":["ABC", "XYZ"] }; From an action button, the {{#csv Itemlist}} template fills the brackets with the user\'s selection. The {{#ibplList}} template is different: it adds curly braces, for an IBPL in filter.',
    a: `<p><b>The code</b></p>
<p>Typed in the Debugging workspace, or in any place that runs IBPL:</p>
<pre><code>exec procedure Copy_Forecast { "Item":["ABC", "XYZ"] } ;</code></pre>
<p>From an action button (Rule type, RuleOptions tab → IBPLRules), where <code>Itemlist</code> is a multi-select field binding:</p>
<pre><code>/*Copy_Forecast AB start*/
exec procedure Copy_Forecast { "Item":[{{#csv Itemlist}}] } ;
/*Copy_Forecast AB end*/</code></pre>
<p>What the Live Server receives when the user picks ABC and XYZ (Action Button Guide):</p>
<pre><code>exec procedure Copy_Forecast { "Item":["ABC" , "XYZ" ] } ;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>exec procedure Copy_Forecast</code>: run the procedure by name. Procedures are kept in the Designer, Rule tab, under Procedures.</li>
<li><code>{ ... }</code>: the parameter object.</li>
<li><code>"Item"</code>: the parameter name, in double quotes.</li>
<li><code>[ ... ]</code>: an Array value. The Guide uses the #csv template "while triggering parameterized procedures where the passed values are of type Array".</li>
<li><code>"ABC", "XYZ"</code>: the members, each quoted, comma-separated.</li>
<li><code>{{#csv Itemlist}}</code>: "creates a comma-separated value sequence (without any enclosing brackets)", with each value quoted. That is why you type the square brackets yourself.</li>
<li>The <code>/* */</code> comments are the Guide's advice: they let you find the generated statement in the Live Server logs.</li>
</ul>
<p><b>What you get</b></p>
<table>
<tr><th>User selection</th><th>Template</th><th>Generated text</th><th>Use</th></tr>
<tr><td>ABC, XYZ</td><td><code>[{{#csv Itemlist}}]</code></td><td><code>["ABC" , "XYZ" ]</code></td><td>Array parameter of a procedure call</td></tr>
<tr><td>ABC, XYZ</td><td><code>{{#ibplList Itemlist}}</code></td><td><code>{"ABC", "XYZ" }</code></td><td>after <code>.filter(#.Name in ...)</code> in IBPL</td></tr>
<tr><td>ABC, XYZ</td><td><code>{{#filter Itemlist}}</code></td><td><code>.filter(#.Name in {"ABC" , "XYZ" })</code></td><td>appended to a level attribute in a scope</td></tr>
<tr><td>ABC only</td><td><code>{{Itemlist}}</code></td><td><code>ABC</code></td><td>single select only</td></tr>
</table>
<p>The Guide also says #ibplList is "typically used inside a parameterized procedure when the passed values are of type Array". How a procedure is defined and how its body reads the array are not shown in the sources, so I do not guess that syntax.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Curly braces instead of square brackets in the call, or square brackets in an IBPL <code>in</code> filter. The two templates exist because the two places need different brackets.</li>
<li><code>{{Itemlist}}</code> with a multi-select binding. The Guide's FAQ: the generated IBPL then contains "System.Object[]". A blank selectionType means multiple.</li>
<li>Copying the Guide's sample output. It prints typographic quotes (“ABC”). Type straight double quotes.</li>
<li>Writing <code>{{#filter Itemlist}}</code> inside the brackets. It produces a <code>.filter(...)</code> clause, not a list.</li>
<li>A stray <code>;;</code> at the end. The Guide's example error is "no viable alternative at input".</li>
<li>Several parameters, or a plain number or string parameter: I would expect more keys in the same object, for example <code>{ "Item":[...], "Location":[...] }</code>, but the sources show only the single-array call <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"How do you call it from the batch, and how do you know what was passed?"</b> In Int3, the ExecuteQuery transformer runs IBPL, and the tutorial lists LS procedures among the things it runs. For a long procedure the Guide recommends an async action button, so the user is not left waiting. To see what was passed, I open Debugging → Logs → Live Server and filter on the comment text: the log shows the generated statement with the real values.</p>`,
    tip: 'Contrast the brackets: square for the procedure array (#csv plus your own brackets), curly for an IBPL member list (#ibplList). One clear sentence on that difference shows you have actually wired a button to a procedure.'
  },

  't28-12': {
    s: 'Syntactically only the keyword changes: scope becomes block scope, and the formulas stay. The Quick Ref says the Live Server then computes row by row, all formulas of one row at once, instead of formula by formula, which is faster; its example keeps all measures in one measure group, and restrictions are in a GraphCube guide we do not have. The Essentials course says Block is used to execute rules in sequence. I give both, keep the formulas independent of each other, and compare results with a select.',
    a: `<p><b>The code</b></p>
<p>The regular scope (the Quick Ref's forecast-error example, all four measures in one measure group):</p>
<pre><code>scope: ([Version].[Version Name].[CurrentWorkingView] * [Time].[Year] * [Item].[SKU]);
    Measure.[Error]         = Measure.[Forecast] - Measure.[Actuals];
    Measure.[AbsoluteError] = abs( Measure.[Forecast] - Measure.[Actuals] );
end scope;</code></pre>
<p>The block scope:</p>
<pre><code>block scope: ([Version].[Version Name].[CurrentWorkingView] * [Time].[Year] * [Item].[SKU]);
    Measure.[Error]         = Measure.[Forecast] - Measure.[Actuals];
    Measure.[AbsoluteError] = abs( Measure.[Forecast] - Measure.[Actuals] );
end scope;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>block scope:</code>: the only text change. The member set and <code>end scope;</code> stay the same.</li>
<li>The Quick Ref: a block scope "is a regular scope whose LS computation method has been changed for achieving better performance", with restrictions described in the GraphCube guide.</li>
<li>Regular scope, in its picture: all Error cells first (steps 1 to 4), then all AbsoluteError cells (5 to 8), column by column.</li>
<li>Block scope: row by row, "reading-writing row for all the columns in that row. This is faster". The doc adds that this is "only an analogy".</li>
<li>Line 3 repeats <code>Forecast - Actuals</code> instead of reading <code>Measure.[Error]</code>. That keeps the two formulas independent. See the disagreement below for why that matters.</li>
</ul>
<p><b>What you get</b></p>
<p>The same numbers either way; only the way of computing them changes. Illustrative numbers:</p>
<table>
<tr><th>Year</th><th>SKU</th><th>Forecast</th><th>Actuals</th><th>Error</th><th>AbsoluteError</th></tr>
<tr><td>2017</td><td>Liril Fresh - 75</td><td>100</td><td>90</td><td>10</td><td>10</td></tr>
<tr><td>2018</td><td>Liril Strong - 100</td><td>80</td><td>95</td><td>-15</td><td>15</td></tr>
<tr><td colspan="4">Total</td><td>-5</td><td>25</td></tr>
</table>
<p>The totals show the Quick Ref's point about the example: summed Error looks small because signs cancel; AbsoluteError reflects the size of the misses.</p>
<p>A check I can run before and after, with transients (nothing is written):</p>
<pre><code>select (&amp;CWV * [Time].[Year] * [Item].[SKU]
        * {Measure.[Error], Measure.[AbsoluteError],
           (Measure.[Forecast] - Measure.[Actuals]) as transient.ExpError,
           abs(Measure.[Forecast] - Measure.[Actuals]) as transient.ExpAbs});</code></pre>
<p><b>What the docs disagree on</b></p>
<table>
<tr><th></th><th>Essentials course (834, Regular Scope tutorial)</th><th>IBPL Quick Reference</th></tr>
<tr><td>What Block is</td><td>"Used to execute rules in sequence"</td><td>A regular scope with a faster, row-wise computation method</td></tr>
<tr><td>Other scope types listed</td><td>Regular, Cartesian, Recurrence, Block, Procedure, Spread</td><td>cartesian, regular, evaluatemember, recurrence, block, spread, graph (no procedure scope)</td></tr>
</table>
<p>I state both and do not pick one. The practical gap: if the second formula read <code>Measure.[Error]</code>, would it see the value the first formula just wrote? "In sequence" suggests yes. Neither source says it for regular or for block scope <em class="uv">(not in the source docs, verify)</em>. The Quick Ref's example avoids the question by repeating the expression, and so do I.</p>
<p>A smaller source issue: the Quick Ref's block scope is written at <code>[Time].[Year]</code>, but the tables under it show Year-Month rows.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Converting a scope whose measures sit in different measure groups. The Quick Ref's example says "All the measures belong to the same measuregroup", and the restrictions are in a guide that is not in our sources. I keep to that shape <em class="uv">(whether other shapes are allowed is not in the source docs, verify)</em>.</li>
<li>Expecting a gain with one formula. The row-versus-column picture only differs when several formulas share the same rows.</li>
<li>Using block scope where a bucket needs the previous bucket's result. That is a recurrence scope.</li>
<li>Describing engine internals as fact. The doc itself calls its explanation an analogy.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"So when would you switch?"</b> When a regular scope with several formulas over the same rows of one measure group is slow, I test the block version on the same data, compare the results with the transient select above, and keep it only if the numbers match and it is faster. Executing a scope commits to the live server, so I run that comparison in a test version or tenant first.</p>`,
    tip: 'Lead with "only the keyword changes", then name the disagreement with the source for each side. Pointing out that the example repeats Forecast - Actuals instead of reading Error shows you read the code, not just the definition.'
  },

  't28-13': {
    s: 'The scope wrote into SKUActiveFlag, whose measure group had no rows yet. A regular scope only visits intersections that exist; the Quick Ref says it does not create intersections except with coalesce. So it ran without error and touched nothing. The fix is an evaluatemember scope with the same formula, which creates the month rows where the SKU is active. Before that, I rule out the usual causes: wrong version, a filter that matches no member, or a condition that is never true.',
    a: `<p><b>The buggy code</b></p>
<pre><code>-- goal: flag the months in which each SKU is on sale
scope: (&amp;CWV * [Item].[SKU] * [Time].[Year-Month]);
    Measure.[SKUActiveFlag] = if (Time.#.Key &gt;= Measure.[SKULaunchDate]
                                  &amp;&amp; Time.#.Key &lt; Measure.[SKUWithdrawalDate])
                              then 1 else null;
end scope;

select (&amp;CWV * [Item].[SKU] * [Time].[Year-Month] * {Measure.[SKUActiveFlag]});  -- 0 rows</code></pre>
<p><b>The bug</b></p>
<ul>
<li>Launch and withdrawal dates are stored by Version × SKU. SKUActiveFlag is stored by Version × SKU × Year-Month, and the Quick Ref says "The SKUActiveFlag and it's measuregroup have no data (i.e. no intersections) to begin with."</li>
<li>A regular scope "doesn't create intersections except when using coalesce". With no rows in the target group, there is nothing to write into.</li>
<li>Nothing in the statement is invalid, so there is no error. I read it as: the scope ran over zero target rows <em class="uv">(my reading of why no error appears, verify)</em>.</li>
</ul>
<p><b>The fix</b></p>
<pre><code>evaluatemember scope: (&amp;CWV * [Item].[SKU] * [Time].[Year-Month]);
    Measure.[SKUActiveFlag] = if (Time.#.Key &gt;= Measure.[SKULaunchDate]
                                  &amp;&amp; Time.#.Key &lt; Measure.[SKUWithdrawalDate])
                              then 1 else null;
end scope;</code></pre>
<p>The Quick Ref: evaluatemember is "used to create intersections in an finer granularity on the basis of another measure at a coarser granularity". Each Year-Month key is the first day of the month, which is what <code>Time.#.Key</code> compares with the dates.</p>
<p><b>What you get</b></p>
<table>
<tr><th>SKU</th><th>Launch</th><th>Withdrawal</th><th>Regular scope</th><th>evaluatemember (doc result)</th></tr>
<tr><td>Liril Fresh - 75</td><td>2/10/2017</td><td>4/10/2017</td><td>nothing</td><td>2017-M3, 2017-M4</td></tr>
<tr><td>Liril Strong - 100</td><td>3/20/2018</td><td>6/20/2018</td><td>nothing</td><td>2018-M4, M5, M6</td></tr>
<tr><td colspan="3">Rows returned by the select</td><td>0</td><td>5</td></tr>
</table>
<p><b>How I diagnose a "0 rows changed" scope, in order</b></p>
<ol>
<li><b>Version.</b> Run the scope's member set as a select with the target measure. A select without the version returns 0 rows, and a scope on a version with no data changes nothing.</li>
<li><b>Filters.</b> Run each filtered set alone: <code>select ([Item].[Brand].[Fructis].relatedmembers([SKU]));</code>. If it returns no members, the scope had nothing to cover. How a misspelled member name behaves, error or empty set, is not documented <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Target rows.</b> Select the target measure, or another measure of the same group, over the scope. No rows: this bug. Use evaluatemember, cartesian for a small fixed set, or a fact load.</li>
<li><b>Condition.</b> Run the right-hand side as a transient. A condition can be never true. Example from the Quick Ref: a number compared with a string is compared as a string, so <code>select(11)&lt;"2";</code> is true. A null input makes the arithmetic null, and writing null over null shows no change.</li>
<li><b>Where you look.</b> The grid may show another version or a cached view. Check with a select in the Debugging workspace, not the UI.</li>
</ol>
<p><b>Common mistakes</b></p>
<ul>
<li>Adding <code>coalesce</code> just to "make it write". Given the coalesce exception, that can create rows with 0 in every SKU × month, which is worse than no rows.</li>
<li>Switching to cartesian. It would put the same constant in every SKU × month, active or not.</li>
<li>Testing only on a SKU that already has rows (from an earlier load) and concluding the regular scope works.</li>
</ul>
<p><b>Source conflict to know</b></p>
<p>The Essentials Regular Scope tutorial has examples that write with a regular scope into new measures, and in one case into a measure group the learner has just created (Quarterly Consumption and Quarterly EOQ at Version × Location × Quarter × Material Category × Supplier). By the Quick Ref's rule, that group would have no rows to write into. The tutorial does not show the result. I state the conflict and test on the tenant rather than assume either way.</p>
<p><b>Interviewer follow-up</b></p>
<p><b>"The dates change next month. Do you just re-run the evaluatemember scope?"</b> Whether its <code>else null</code> removes a flag that already exists is not documented <em class="uv">(not in the source docs, verify)</em>. So I null out the flag for the affected SKUs with a regular scope first (those rows exist now), then run the evaluatemember scope again, and compare the row counts.</p>`,
    tip: 'Give the diagnosis order before the answer: version, filters, target rows, condition. Interviewers want to hear how you would find it on an unfamiliar tenant, not only this one cause.'
  },

  't28-14': {
    s: 'Every member set in the cartesian scope was a bare level: all versions, all SKUs, all months. Cartesian creates every combination you list and writes the constant into each, so 6 versions times 3,000 SKUs times 120 months is over 2 million rows. The fix is &CWV, the one SKU, and the 12 months, with a count before running. To clean up, I null out only the rows holding the constant, and reload any real values that were overwritten.',
    a: `<p><b>The buggy code</b></p>
<pre><code>-- goal: start the new SKU Liril Strong - 100 at 0 units for 2026
cartesian scope: ([Version].[Version Name] * [Item].[SKU] * [Time].[Year-Month]);
    Measure.[Units Forecast] = 0;
end scope;</code></pre>
<p><b>The bug</b></p>
<ul>
<li>Cartesian creates "a small set of intersections at all possible combinations of members specified and assign a constant value to it". The Quick Ref warns: "if member filters are not specified, a lot of intersections would be created".</li>
<li>No set is filtered. Illustrative numbers: 6 versions × 3,000 SKUs × 120 months = 2,160,000 combinations, each now holding 0.</li>
<li><code>[Version].[Version Name]</code> is every version, so the archive versions changed too.</li>
<li>Writing 0 instead of leaving cells empty makes those rows real: they now appear in selects and downloads, and in counts of rows with data.</li>
<li>Rows that already had a forecast were probably overwritten with 0 <em class="uv">(my inference from "assign a constant value", verify)</em>.</li>
</ul>
<p><b>The fix</b></p>
<pre><code>-- count first: 1 version × 1 SKU × 12 months = 12
select [Time].[Year].[2026].relatedmembers([Year-Month]).count;          -- expect 12
select (&amp;CWV * [Item].[SKU].[Liril Strong - 100]
        * [Time].[Year].[2026].relatedmembers([Year-Month])
        * {Measure.[Units Forecast]});                                    -- expect 0 rows

cartesian scope: (&amp;CWV * [Item].[SKU].[Liril Strong - 100]
        * [Time].[Year].[2026].relatedmembers([Year-Month]));
    Measure.[Units Forecast] = 0;
end scope;                                                                -- expect 12 rows</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>&amp;CWV</code>: one version, the course named set.</li>
<li><code>[Item].[SKU].[Liril Strong - 100]</code>: one member. The Quick Ref's own cartesian example filters the SKUs with <code>.filter(#.Name in {...})</code> and leaves only Year open, which gives 2 × 4 = 8 rows.</li>
<li><code>relatedmembers([Year-Month])</code> from one year: exactly 12 months.</li>
<li><code>.count</code> works on a member set with one level attribute; multiplying the counts is the safety check.</li>
</ul>
<p><b>Cleaning up the 2 million rows</b></p>
<pre><code>scope: ([Version].[Version Name] * [Item].[SKU] * [Time].[Year-Month]);
    Measure.[Units Forecast] = if (Measure.[Units Forecast] == 0)
                               then null
                               else Measure.[Units Forecast];
end scope;</code></pre>
<ul>
<li>Null assignment is the Quick Ref's way to erase data. The <code>else Measure.[Units Forecast]</code> keeps every other value, the same keep-the-value pattern as the Quick Ref's recurrence example (<code>then Measure.[Inventory]</code>).</li>
<li>This also removes real zeros, and it cannot bring back values that the cartesian overwrote. Those come back from the source: reload the affected slice from a fact file (see the delete-and-reload pattern).</li>
<li>If Units Forecast is the only measure in its group, <code>delete data for model</code> with version and member filters is the other option. It removes whole rows, so only use it when no other measure lives in them.</li>
</ul>
<p><b>What you get</b></p>
<table>
<tr><th>Check</th><th>Buggy run</th><th>Fixed run</th></tr>
<tr><td>Rows created (illustrative)</td><td>2,160,000</td><td>12</td></tr>
<tr><td>Versions touched</td><td>all, archives included</td><td>CurrentWorkingView</td></tr>
<tr><td>Existing forecasts</td><td>probably overwritten</td><td>untouched (pre-check showed 0 rows)</td></tr>
</table>
<p><b>Common mistakes</b></p>
<ul>
<li>Using cartesian for a large set at all. The Quick Ref: "Fact file upload might be a preferable method to create large number of specific intersections."</li>
<li>Using cartesian when the rows depend on a measure, for example only active months. That is evaluatemember.</li>
<li>A wide cleanup scope with a plain <code>= null</code>. It erases the real forecasts too.</li>
<li>The same explosion through an action button: with parentAttribute bindings, picking 2 items and 2 locations runs the rule for all 4 combinations, and the Guide says "there is no way to avoid this". The parentTuple binding passes only the ticked combinations.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"How do you stop this from happening again?"</b> Three habits: say the multiplication (versions × members × buckets) before every cartesian, run the count selects first, and use named sets like <code>&amp;CWV</code> instead of bare levels. For anything beyond a handful of members, I load a fact file, which creates exactly the rows in the file.</p>`,
    tip: 'Do the multiplication out loud, then raise the hidden damage yourself: archive versions were touched and real values were probably overwritten. Cleaning up without erasing real data is the part that separates a careful answer from a quick one.'
  },

  't28-15': {
    s: 'The formula had else null. A scope assignment writes into every intersection in the scope, so every row that was not approved got null, which is how you erase data. The fix is else Measure.[Order Quantity], so unapproved rows keep their value, and I also require a revised quantity to exist. The scope committed, so the lost quantities must be reloaded, and Total Bill, an active rule on Order Quantity, has probably gone null too.',
    a: `<p><b>The buggy code</b></p>
<pre><code>scope: (Version.[Version Name].[CurrentWorkingView] * [Customer].[Account]
        * [Product].[Product Name] * [Time].[Quarter]);
    Measure.[Order Quantity] = if (Measure.[Order Qty Approval] == true)
                               then Measure.[Revised Order Quantity]
                               else null;
end scope;</code></pre>
<p><b>The bug</b></p>
<ul>
<li>The scope covers every account, product and quarter. The assignment runs for each of those rows, approved or not.</li>
<li><code>else null</code> writes null into every row where the box is not ticked. The Quick Ref: erasing data is "achieved through null assignment". That is exactly what happened.</li>
<li>The course tutorial writes this rule with no else at all, and leaves "figure out the reason for the difference" as an exercise. What an omitted else does is not stated, so I do not rely on it either way.</li>
<li>The course's note: executing a scope commits to the live server; it is persistent and "can't be rolled back".</li>
</ul>
<p><b>The fix</b></p>
<pre><code>scope: (&amp;CWV * [Customer].[Account] * [Product].[Product Name] * [Time].[Quarter]);
    Measure.[Order Quantity] = if (Measure.[Order Qty Approval] == true
                                   &amp;&amp; ~IsNull(Measure.[Revised Order Quantity]))
                               then Measure.[Revised Order Quantity]
                               else Measure.[Order Quantity];
end scope;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>else Measure.[Order Quantity]</code>: assign the row its own value, so nothing changes. The Quick Ref's recurrence example uses the same pattern to keep the first bucket (<code>then Measure.[Inventory]</code>).</li>
<li><code>~IsNull(Measure.[Revised Order Quantity])</code>: an approved row with no revised quantity would otherwise also become null. Approval without a number should change nothing.</li>
<li>An unticked box may be stored as null rather than false. How <code>null == true</code> evaluates is not documented <em class="uv">(not in the source docs, verify)</em>; with the explicit else, such a row keeps its value whichever way it evaluates, as long as it is not read as true.</li>
<li><code>&amp;CWV</code>: the course named set for the same version.</li>
</ul>
<p><b>What you get</b></p>
<p>Illustrative rows:</p>
<table>
<tr><th>Row</th><th>Order Qty</th><th>Approval</th><th>Revised</th><th>Buggy result</th><th>Fixed result</th></tr>
<tr><td>A</td><td>10</td><td>ticked</td><td>12</td><td>12</td><td>12</td></tr>
<tr><td>B</td><td>8</td><td>ticked</td><td>(empty)</td><td>(empty)</td><td>8</td></tr>
<tr><td>C</td><td>15</td><td>not ticked</td><td>20</td><td>(empty)</td><td>15</td></tr>
<tr><td>D</td><td>5</td><td>(empty)</td><td>(empty)</td><td>(empty)</td><td>5</td></tr>
</table>
<p><b>The knock-on damage</b></p>
<ul>
<li>In the course model, Total Bill is an active rule: Unit Price ($) × Order Quantity. An active rule fires when a right-hand-side measure changes, and null in a multiplication gives null. So Total Bill for rows B, C and D is gone, and so are Bill Payable and Discount, which read Total Bill.</li>
<li>Recovery: reload Order Quantity for the affected rows from the source (the course loads it from the DeliveryMeasures fact file), then check that the active rules have recalculated Total Bill.</li>
</ul>
<p><b>Common mistakes</b></p>
<ul>
<li>Thinking a scope only touches rows where the condition is true. It assigns to every row in its member set; the if only chooses the value.</li>
<li>Testing with every box ticked. The bug only shows on unticked rows, which is the course's exercise.</li>
<li>Running the fix before restoring the data. The fix keeps the current value, which is now null.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Can't you just filter the scope to approved rows?"</b> The scope's member set filters on members (for example <code>.filter(#.Name ...)</code> or member properties); the sources do not show a measure condition inside a scope's member set <em class="uv">(not in the source docs, verify)</em>, so the condition goes in the formula. For a user-driven approval, the course's action button pattern does it another way: a parentTuple binding runs one scope per ticked row, so unticked rows are never in scope.</p>`,
    tip: 'Say the principle: a scope assigns to every row in its member set, the if only picks the value. Then mention the active-rule chain (Total Bill goes null too). That shows you think about what the bug broke downstream.'
  },

  't28-16': {
    s: 'The spread used SKUActiveFlag as basis measure only. For a SKU with no active months, the basis adds up to zero, and the rule then splits the value equally over all possible leaves and creates new intersections, so every month got a value. A null basis does not help if it is also empty. The fix is an Assortment Basis Measure, the same SKUActiveFlag: values then go only to leaves where it is not null and greater than zero.',
    a: `<p><b>The buggy code</b></p>
<p>Spreading config on SKUAdjFactor (stored by Version × SKU × Year-Month):</p>
<table>
<tr><th>Basis Measure Type</th><th>Basis Measure</th><th>Spreading Type</th></tr>
<tr><td>Basis Measure</td><td>SKUActiveFlag</td><td>DistributeToLeaves</td></tr>
</table>
<pre><code>spread scope : (&amp;CWV * [Item].[SKU].[Liril Fresh - 75]);
    Measure.[SKUAdjFactor] = 20;
end scope;          -- fine: 10 and 10 in its two active months

spread scope : (&amp;CWV * [Item].[SKU].[Fructis Shine - 100]);
    Measure.[SKUAdjFactor] = 60;
end scope;          -- bug: Fructis Shine - 100 has no active months</code></pre>
<p><b>The bug</b></p>
<ul>
<li>Basis Measure: the value is split "proportional to the Basis Measure Value at the leaves". Liril Fresh has flags in 2017-M3 and M4, so it works.</li>
<li>For Fructis Shine - 100, SKUActiveFlag is empty everywhere. The Quick Ref: "If the sum of Basis Measure at leaves is zero or null then the higher level value is distributed equally among all possible leaves. New intersections are created."</li>
<li>All possible leaves means every Year-Month in the Time dimension. Illustrative: with 48 months (2016 to 2019), each month gets 60 / 48 = 1.25, including months the SKU was never sold.</li>
<li>Adding a Null Basis Measure does not solve it: if the basis and the null basis are both zero or null, the split is again equal.</li>
</ul>
<p><b>The fix</b></p>
<p>The Quick Ref's own config for this exact case, a second row:</p>
<table>
<tr><th>Basis Measure Type</th><th>Basis Measure</th><th>Spreading Type</th></tr>
<tr><td>Basis Measure</td><td>SKUActiveFlag</td><td>DistributeToLeaves</td></tr>
<tr><td>Assortment Basis Measure</td><td>SKUActiveFlag</td><td>DistributeToLeaves</td></tr>
</table>
<p>The same spread statements, unchanged. Then clean up the rows the bad run created (both measures share the grain, which the Quick Ref requires of basis measures):</p>
<pre><code>scope: (&amp;CWV * [Item].[SKU].[Fructis Shine - 100] * [Time].[Year-Month]);
    Measure.[SKUAdjFactor] = if (IsNull(Measure.[SKUActiveFlag]))
                             then null
                             else Measure.[SKUAdjFactor];
end scope;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li>Assortment Basis Measure: "assignment happens only on leaves where Assortment Basis Measure is not null &amp; greater than zero"; at a zero or null leaf the value "will not be spreaded".</li>
<li>It is set up after the basis or null basis, or both. Here it can be the same measure as the basis.</li>
<li>The cleanup scope keeps values in active months and nulls the rest (null assignment erases data).</li>
</ul>
<p><b>What you get</b></p>
<table>
<tr><th>SKU</th><th>Active months</th><th>Basis only</th><th>Basis + assortment</th></tr>
<tr><td>Liril Fresh - 75 (20)</td><td>2017-M3, M4</td><td>10, 10 (doc)</td><td>10, 10 (doc)</td></tr>
<tr><td>Liril Strong - 100 (100)</td><td>2018-M4, M5, M6</td><td>33 each (doc)</td><td>33 each (doc)</td></tr>
<tr><td>Fructis Shine - 100 (60)</td><td>none</td><td>1.25 in every month, 48 new rows (illustrative)</td><td>no leaf qualifies, nothing written</td></tr>
</table>
<p>What happens to the 60 when no leaf qualifies (dropped silently or refused) is not described <em class="uv">(not in the source docs, verify)</em>. I check with a select right after.</p>
<p>The Quick Ref's assortment example also shows the share being redistributed: Palmolive's 80 over Cinthol (basis 1, assortment 0) and Breeze (basis 3, assortment 1) gives Breeze all 80, and Colgate's 45 all goes to Attraction.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Testing only on SKUs that have flags. The basis-only config looks right until a SKU with no flags is spread.</li>
<li>Treating the null basis as a guard. It is a fallback proportion, not a filter.</li>
<li>Forgetting planner edits. The spreading config is what the grid uses when someone types a value at a higher level, so the same bug appears from the UI.</li>
<li>Copy To Leaves has the same option: "If assortment basis measure is setup then only those leaves are assigned where the value for assortment basis measure is non zero/Non Null."</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"The course assignment says: spread InventoryPC down to products, but only where DemandActive = 1. Same thing?"</b> Yes: DemandActive (Product Name × Country × Week) as the Assortment Basis Measure of InventoryProduct. The rule tests "not null and greater than zero", so it works for a 1/empty flag. If the flag were ever stored as 0 and 1, it still works; if it could hold 2, the leaves with 2 would also get values, so I keep such flags strictly 1 or empty.</p>`,
    tip: 'Explain why the basis alone looks fine in testing (SKUs with flags work) and only breaks on a SKU with no flags. Then quote the assortment rule: not null and greater than zero. That is the whole answer in two sentences.'
  },

  't28-17': {
    s: 'Plans have no access by default, so I grant read on the plan and grant write on the same plan using a scope with one state member; the scope may use only one dimension. To hide one SKU, a deny read for members with a filter on the SKU name. The role is a data role assigned to the user, the rules go in Designer under Data Security rules, and after any change I run resetaccesscontrol.',
    a: `<p><b>The code</b></p>
<p>The Quick Ref's model and names (plan Demand, Location by State, Item by SKU). <code>[Role2]</code> is a data role, created under User Management → Authorization Groups → DATA tab and assigned to the user:</p>
<pre><code>grant read access Read_Demand to roles [Role2] for plan Demand;

grant write access Write_Karnataka to roles [Role2] for plan Demand
    using scope ([Location].[State].[Karnataka]);

deny read access Deny_Attraction to roles [Role2] for members
    Item.[SKU].filter(#.Name == "Attraction");

resetaccesscontrol;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li>Pattern: <code>grant | deny</code>, <code>read | write</code>, <code>access</code>, a rule name, <code>to roles</code>, the role, <code>for</code> the entity type and name. Written in Designer → Rules tab → Data Security rules.</li>
<li><b>Line 1.</b> The defaults: Dimension and Attribute are read only, write denied; Plan, Measure and Model have no access. Without this line the user sees no Demand data at all. Whether a write grant also gives read is not stated <em class="uv">(not in the source docs, verify)</em>, so I grant read explicitly.</li>
<li><b>Lines 2-3.</b> The Quick Ref's Rule_4 pattern: write on the plan, limited by <code>using scope</code>. "In scope only one dimension can be used." Here, Karnataka is the one region.</li>
<li><b>Lines 4-5.</b> Deny read for members: the Quick Ref's example for SKU Attraction. In its before/after screenshot, the Item report goes from 5 rows to 4.</li>
<li><b>Line 6.</b> "After adding or editing any data security rule always execute" <code>resetaccesscontrol;</code>.</li>
</ul>
<p><b>What you get</b></p>
<table>
<tr><th>For a user with Role2</th><th>Result</th></tr>
<tr><td>Demand data, any state</td><td>visible (read on the plan)</td></tr>
<tr><td>Demand data, Karnataka</td><td>editable</td></tr>
<tr><td>Demand data, other states</td><td>read only <em class="uv">(how the grid shows a refused edit is not in the source docs, verify)</em></td></tr>
<tr><td>SKU Attraction</td><td>hidden: the Quick Ref's Item report shows 4 rows instead of 5</td></tr>
</table>
<p><b>The same in the course model</b> <em class="uv">(names from the course; this combination is not in the source docs, verify)</em>: the Demand Planning group (Version × Week × Product Category × Country) is created in the Demand and Fulfilment Planning block, whose plan in the model tutorial is the Fulfilment Plan (the spread tutorial does not name the plan), so write for one region would be <code>grant write access Write_EMEA to roles [EMEAPlanner] for plan [Fulfilment Plan] using scope ([Region].[Region].[EMEA].relatedmembers([Country]));</code>. The Quick Ref's scope examples use one member or a filter on one level, never relatedmembers, so I would test this one.</p>
<p><b>Common mistakes</b></p>
<ul>
<li>Forgetting <code>resetaccesscontrol;</code>. The rule is right and nothing changes.</li>
<li>Only a UI role. The Quick Ref: with workspace access alone, the user sees the workspace but not its data; "data role and data security rules has to be defined".</li>
<li>Two dimensions in one scope, for example state and brand. Only one is allowed.</li>
<li>Write on a measure group the user cannot read. Grant read on the same plan or model.</li>
<li>Following the syntax diagram too literally. It lists dimension, attribute, model, plan and measure, but the Quick Ref's own examples also use <code>for members</code> and <code>for levelattribute</code>.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"Now write access for Karnataka and only the Colgate brand."</b> One scope can hold only one dimension, so it cannot be one rule. Whether two write rules on different dimensions combine as AND or OR is not described <em class="uv">(not in the source docs, verify)</em>. I would test it with a user who has only that role before promising it, and say so in the interview.</p>`,
    tip: 'Start from the defaults: plans have no access, dimensions are readable. Every rule you then write follows from that, and finishing with resetaccesscontrol shows you have actually done it.'
  },

  't28-18': {
    s: 'The sales dimension has two parallel hierarchies over the same dealers: Territory to Dealer, and Dealer Parent to Dealer. Granting read on Territory T1 still showed both dealer parents, P1 and P2, because dimensions are readable by default and a grant on one hierarchy takes nothing away from the other. The Quick Ref\'s fix is a deny: deny read for all dealer parents except the ones related to T1\'s dealers, built with except and two relatedmembers hops.',
    a: `<p><b>The setup</b></p>
<p>The Quick Ref's example, dimension SalesDomain:</p>
<table>
<tr><th>Hierarchy 1</th><th>Dealers</th><th>Hierarchy 2</th><th>Dealers</th></tr>
<tr><td>Territory T1</td><td>D1, D2, D3, D4</td><td>Dealer Parent P1</td><td>D1, D2, D3, D4</td></tr>
<tr><td>Territory T2</td><td>D5, D6</td><td>Dealer Parent P2</td><td>D5, D6</td></tr>
</table>
<p>Goal: the user sees only the dealer parents related to the dealers of territory T1, which is P1.</p>
<p><b>The buggy code</b></p>
<pre><code>grant read access Parallel_Hierarchy_Access to roles [Role2] for
members SalesDomain.[Territory].filter(#.Name in {"T1"});</code></pre>
<p>Expected P1 with D1 to D4. Actual, per the Quick Ref: "showing both the parent dealer P1 P2 and not only P1."</p>
<p><b>The bug</b></p>
<ul>
<li>The defaults: Dimension and Attribute are "Read Only". Every member of SalesDomain is already readable.</li>
<li>A grant adds access; it does not remove the read access the default already gives. Granting T1 says nothing about Dealer Parent, which sits in the other hierarchy, so P2 stays visible. The doc shows the result; this reason is my reading of the defaults <em class="uv">(not stated in this form in the source docs, verify)</em>.</li>
<li>So to narrow what a user sees on a dimension, you deny, not grant.</li>
</ul>
<p><b>The fix</b></p>
<pre><code>deny read access Parallel_Hierarchy_Access to roles [Role2] for
members SalesDomain.[Dealer Parent Attribute].except(
    [SalesDomain].[Territory].Filter(#.Name in {"T1"})
        .relatedmembers([Dealer])
        .relatedmembers([Dealer Parent Attribute]));

resetaccesscontrol;</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>[SalesDomain].[Territory].Filter(#.Name in {"T1"})</code>: T1.</li>
<li><code>.relatedmembers([Dealer])</code>: down to D1, D2, D3, D4.</li>
<li><code>.relatedmembers([Dealer Parent Attribute])</code>: up the other hierarchy to P1.</li>
<li><code>SalesDomain.[Dealer Parent Attribute].except( ... )</code>: all dealer parents minus P1, which leaves P2.</li>
<li><code>deny read ... for members</code>: P2 is hidden. Result in the Quick Ref: P1 with D1, D2, D3, D4.</li>
<li><code>resetaccesscontrol;</code>: required after any rule change.</li>
</ul>
<p><b>What you get</b></p>
<table>
<tr><th>Rule</th><th>Dealer parents visible</th></tr>
<tr><td>grant read on Territory T1</td><td>P1, P2 (wrong)</td></tr>
<tr><td>deny read on Dealer Parent except T1's parents</td><td>P1 (correct)</td></tr>
</table>
<p><b>Source issues I correct, and say so</b></p>
<ul>
<li>The doc's correct rule reads <code>deny read Parallel_Hierarchy_Access ...</code>, without the word <code>access</code>, and has no closing semicolon. Its own syntax diagram has <code>access</code> after read or write, so I write <code>deny read access</code> and end with <code>;</code>. Whether the shorter form also parses is not stated <em class="uv">(not in the source docs, verify)</em>.</li>
<li><code>.except(...)</code> appears only in this example. The Quick Ref's list of member-set functions has unionWith and intersectWith, but no except entry.</li>
</ul>
<p><b>Common mistakes</b></p>
<ul>
<li>Trying more grants: a grant on P1 has the same problem, because P2 is readable by default.</li>
<li>Hard-coding the result: <code>deny ... for members SalesDomain.[Dealer Parent Attribute].filter(#.Name == "P2")</code> works today, but a new dealer parent added under T2 is visible to the user. The except form is written from the T1 side.</li>
<li>Denying only one hierarchy. If Dealers D5 and D6 must also be hidden in a Territory view, that needs its own rule; the doc only shows the Dealer Parent result <em class="uv">(not in the source docs, verify)</em>.</li>
<li>Forgetting <code>resetaccesscontrol;</code>.</li>
</ul>
<p><b>Interviewer follow-up</b></p>
<p><b>"A new dealer D7 is added under T1 and a new parent P3. Does the rule follow?"</b> The rule is written as a member-set expression, so in principle it covers P3 once D7 links T1 and P3. When the access rules are re-evaluated is not documented <em class="uv">(not in the source docs, verify)</em>, so after the master data load I would run <code>resetaccesscontrol;</code> and check with a user who has the role.</p>`,
    tip: 'Name the principle before the syntax: dimensions are readable by default, so you narrow access with a deny, and except keeps the rule tied to T1 rather than to a hard-coded list. Then mention the missing "access" keyword in the doc; it shows you check examples against the syntax.'
  }
});
