window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* ================= t23: Scopes, Rules & Named Sets ================= */
  't23-01': {
    s: 'A rule is a formula that applies a business calculation or condition to measures. A scope is the boundary of that rule: the set of grains (intersections) where it applies. A rule always lives inside a scope.',
    a: `<p><b>Rule:</b> a formula or calculation that imposes a business condition, for example <code>Measure.[Total Bill] = Measure.[Unit Price ($)] * Measure.[Order Quantity]</code>.</p>
<p><b>Scope:</b> the boundary of the rule. It lists the dimensions and members (the grains) where the rule runs. A rule is always bound by a scope, and that scope is the same for every version.</p>
<pre><code>Scope: (&amp;CWV * [Product].[Product Name] * [Customer].[Account] * [Time].[Quarter]);
    Measure.[Total Bill] = Measure.[Unit Price ($)] * Measure.[Order Quantity];
end scope;</code></pre>
<ul>
<li>The part in brackets after <code>Scope:</code> is a cross product (<code>*</code>) of level attributes and member sets. It works like the WHERE clause plus the grain.</li>
<li>Inside, one or more <code>Measure.[X] = ...;</code> assignments run for every intersection in the scope.</li>
<li><code>end scope;</code> closes the block.</li>
</ul>
<p>You run scope statements in the Debugging workspace (Execute Query), store them as rules in the Designer Rule tab, or put them inside action buttons and procedures.</p>
<p><b>SQL analogy:</b> the scope is the <code>WHERE</code> and the grain of an <code>UPDATE</code>. The rule is the <code>SET</code> clause.</p>`,
    tip: 'Give the UPDATE ... SET ... WHERE analogy straight away. Then say the important difference: running a scope writes to the live server at once.'
  },
  't23-02': {
    s: 'The main scope types are Regular for normal calculations, Cartesian to create new intersections, Recurrence for loop calculations, Block to run rules in sequence, Procedure to define scopes for procedures, and Spread to disaggregate from a higher level to a lower level.',
    a: `<table>
<tr><th>Type</th><th>Used for</th></tr>
<tr><td><b>Regular</b></td><td>General calculations on intersections that already exist. The most common type.</td></tr>
<tr><td><b>Cartesian</b></td><td>Inserting new intersections for every combination of the listed members and assigning a value (usually a constant).</td></tr>
<tr><td><b>Recurrence</b></td><td>Loop calculations, where one period depends on the result of the previous one. The IBPL Quick Ref example is inventory: I(t) = I(t-1) + Stock(t) - Demand(t), so this week\'s ending inventory feeds next week.</td></tr>
<tr><td><b>Block</b></td><td>The 834 tutorial: "Used to execute rules in sequence". The IBPL Quick Ref describes it differently: "a regular scope whose LS computation method has been changed for achieving better performance", processing each row for all its formulas at once.</td></tr>
<tr><td><b>Procedure</b></td><td>Defining the scopes used when a procedure runs.</td></tr>
<tr><td><b>Spread</b></td><td>Disaggregation: a value entered at a higher level is pushed down to the leaf level by Copy To Leaves or Distribute To Leaves.</td></tr>
<tr><td><b>Evaluatemember</b> (IBPL Quick Ref)</td><td>Creating intersections at a finer grain based on a measure at a coarser grain, for example monthly active flags from a launch and a withdrawal date.</td></tr>
<tr><td><b>Graph</b> (IBPL Quick Ref)</td><td>Listed as a scope type for graph (edge) data; the Quick Ref only shows edge selects, no graph scope code.</td></tr>
</table>
<p>The tutorials show three keywords: <code>Scope:</code>, <code>Cartesian Scope:</code> and <code>Spread Scope:</code>, each block closed with <code>end scope;</code>. The IBPL Quick Ref adds <code>evaluatemember scope:</code>, <code>recurrence scope:</code> and <code>block scope:</code>. Procedure scope syntax is not shown in any source.</p>
<p><b>Example (IBPL Quick Ref): why recurrence exists.</b></p>
<pre><code>recurrence scope: ([Version].[Version Name] * [Item].[SKU] * [Time].[Week]);
Measure.[Inventory] = if (Time.#.Key == &amp;PastWeeks.element(0).Key) then Measure.[Inventory]
  else coalesce(Measure.[Inventory]@(Time.#.LeadOffset(-1)),0) + coalesce(Measure.[Stock],0) - coalesce(Measure.[Demand],0);
end scope;</code></pre>
<p>The same formula in a regular <code>scope:</code> gives wrong weeks 3 and 4 (-7 and -1 instead of 1 and 0), because "the Regular scope does the calculation on existing values not the updated values", while in a recurrence scope "the Measure gets updated after each calculation step".</p>
<p><b>SQL analogy:</b> Regular ≈ <code>UPDATE</code>, Cartesian ≈ <code>INSERT ... SELECT</code> from a cross join, Recurrence ≈ a running-total loop or recursive CTE, Block ≈ a stored procedure with ordered steps, Spread ≈ an allocation query.</p>`,
    tip: 'You do not need to explain every type in depth. Know Regular, Cartesian and Spread well, and name the other three with one line each.'
  },
  't23-03': {
    s: 'A regular scope lists the grains in brackets and then assigns measures, for example cutting a shipping cost by 10% for one product category. It only updates intersections that already have data. It does not create missing intersections, so those are skipped.',
    a: `<p>Example from the course: reduce Shipping Cost by 10% for every Scooter product, in the current working view.</p>
<pre><code>Scope: ([Version].[Version Name].[CurrentWorkingView]
      * [Product].[Product Category].[Scooter].relatedmembers([Product Name])
      * [Customer].[Account]
      * [Time].[Quarter]);
    Measure.[Shipping Cost] = Measure.[Shipping Cost] - (Measure.[Shipping Cost] * 0.1);
end scope;</code></pre>
<ul>
<li><code>relatedmembers([Product Name])</code> walks down the hierarchy from the category to its products.</li>
<li>You can filter in the scope, for example <code>[Time].[Quarter].filter(#.[Quarter$IsCurrent] == True)</code> or <code>[Customer].[Channel].filter(#.Name != "Company Owned Outlet").relatedmembers([Account])</code>.</li>
<li>Several measures can be assigned in one scope, one line each.</li>
</ul>
<p><b>Missing intersections:</b> the course says that to insert or create new intersections you use a <b>Cartesian scope</b>. So a Regular scope is for intersections that already exist: if there is no row for a product, account and quarter, it does not insert one. The IBPL Quick Ref states it directly, with one exception: "Regular scope statement doesn\'t create intersections except when using coalesce." New intersections come from cartesian or evaluatemember scopes.</p>
<p><b>Null-out example (IBPL Quick Ref):</b> assigning null removes data. If SKUByYear has 8 rows (4 years × 2 SKUs), this leaves 4:</p>
<pre><code>scope: ([Version].[Version Name].[CurrentWorkingView] * [Time].[Year] * [Item].[SKU].[Liril Fresh - 75]);
    Measure.[SKUByYear] = null;
end scope;</code></pre>
<p>A computation with a guard, from the same doc: <code>Measure.[Revenue] = if (Measure.[SKUPrice] != 0) then Measure.[SKUPrice] * Measure.[UnitsSold] else null;</code> Revenue stays null where the price is 0.</p>
<p><b>Good habit:</b> run a <code>Select</code> with the same scope and measures first, to see the current values. Then run the scope, then run the select again.</p>`,
    tip: 'Say "Regular is UPDATE, not INSERT". Interviewers often ask this as a trick question, because people expect the rule to fill empty cells.'
  },
  't23-04': {
    s: 'Regular scope only updates intersections that already exist. Cartesian scope creates new intersections for every combination of the members you list and assigns a value. The risk is that it is a cross join: if you don\'t restrict the members, it can create a huge number of rows.',
    a: `<table>
<tr><th></th><th>Regular</th><th>Cartesian</th></tr>
<tr><td>What it does</td><td>Updates existing intersections</td><td>Inserts new intersections for all member combinations</td></tr>
<tr><td>Typical value</td><td>A formula on other measures</td><td>A constant (for example a new demand number)</td></tr>
<tr><td>SQL analogy</td><td><code>UPDATE ... WHERE</code></td><td><code>INSERT ... SELECT</code> from a <code>CROSS JOIN</code></td></tr>
</table>
<p>Example from the course: record demand of 356 for the Adventure category in Brazil, a new country, for the first week of May 2025, where no data existed yet. The Demand Planning measure group is at Product Category × Week × Country.</p>
<pre><code>Cartesian Scope: ([Version].[Version Name].[CurrentWorkingView]
      * [Product].[Product Category].[Adventure]
      * [Region].[Country].[Brazil] * [Time].[Week].[05-04-2025]);
    Measure.[Demand Quantity] = 356;
end scope;</code></pre>
<p>Other course examples pick the week with <code>[Time].[Week].filter(#.DisplayName contains "2025-FW21")</code>.</p>
<p><b>The risk:</b> the scope is a cross product. If you write <code>[Product].[Product Name] * [Customer].[Account] * [Time].[Week]</code> without filters, it creates a row for every product, every account and every week. Most of those combinations are not real business, and the model becomes large and slow. Because a scope commits to the live server, you can't simply roll it back.</p>
<p><b>Safe use:</b> only for small, explicit member sets. Filter every dimension to the exact members. Run a <code>Select</code> with a count first to see how many intersections you will create.</p>
<p><b>Example (IBPL Quick Ref): count the combinations.</b> Two SKUs are filtered, but all four years (2016 to 2019) are taken:</p>
<pre><code>cartesian scope: ([Version].[Version Name].[CurrentWorkingView] * [Time].[Year]
    * [Item].[SKU].filter(#.Name in {"Liril Fresh - 75", "Fructis Shine - 100"}));
    Measure.[SKUByYear] = 1;
end scope;</code></pre>
<p>A select on SKUByYear returned 0 rows before and 8 rows after (4 × 2). The Quick Ref warning: "if member filters are not specified, a lot of intersections would be created. Fact file upload might be a preferable method to create large number of specific intersections." If the new rows depend on a condition (for example only the months a SKU is active), the Quick Ref uses an <b>evaluatemember scope</b> instead, which creates only the intersections where the formula returns a value.</p>`,
    tip: 'Tell a short story: an unfiltered Cartesian on a large dimension is like a cross join with no ON clause. Then say how you guard it: explicit members and a count check first.'
  },
  't23-05': {
    s: 'Spreading is disaggregation: a value entered or loaded at a higher level, such as year or category, is pushed down to the leaf level. Copy To Leaves gives every child the same value. Distribute To Leaves splits the value across the children so they add up to the parent.',
    a: `<p><b>Spreading</b> always moves a value from a higher-level intersection down to the granular (leaf) intersections of the measure group. It is set up on the measure: in the Designer, open the measure group, click the measure, then the <b>Spreading</b> icon, and choose the basis and the spreading type.</p>
<ul>
<li><b>Copy To Leaves:</b> each leaf gets the same value as the parent. The exercise copies a category-level Demand Quantity so that every product of the category inherits the same value. The IBPL Quick Ref gives the rule: Copy To Leaves "makes sense when aggregation type is set to Min, Max, Avg, AvgNonNull and AvgNonNullOrZero". With Sum, a parent of 100 copied to two children would add back up to 200. So it suits measures like a price that use Avg.</li>
<li><b>Distribute To Leaves:</b> the parent value is divided between the leaves, so the leaves sum back to the parent. By the same logic it suits Sum measures such as demand or forecast. The split follows a <b>basis measure</b> (proportions). The exercises also ask for an equal split across the items of a group.</li>
</ul>
<p>Example: a planner types 1,200 units for a category for a year.</p>
<ul>
<li>Copy To Leaves: every product, every week shows 1,200 (the total is now far too big).</li>
<li>Distribute To Leaves: the 1,200 is split across products and weeks, and the total stays 1,200.</li>
</ul>
<p>Spreading runs when you run a <code>Spread Scope</code>, and when you load a fact file at a higher level than the measure grain (the course loads a Week × Country demand file into a Week × Product Category × Country measure group). It also runs when a user edits a value at an aggregate level: the IBPL Quick Ref says "If no spreading rule is defined for a measure, then the measure cannot be updated/edited at a higher level of aggregation."</p>
<p><b>Worked numbers (IBPL Quick Ref):</b> two cities in Gujarat hold UnitSold 4 (Valsad) and 6 (Ahmedabad).</p>
<ul>
<li>Copy To Leaves, state set to 8: Valsad 8, Ahmedabad 8.</li>
<li>Distribute To Leaves with self basis, state set to 15: Valsad 6, Ahmedabad 9 (same 4:6 ratio).</li>
<li>Distribute To Leaves with basis UnitSoldRatio (1 and 2), state set to 18: Valsad 6, Ahmedabad 12.</li>
</ul>
<p><b>Other rules from the Quick Ref:</b> the spreading rule is set in the Configuration UI and stored in the tenant table "MeasureSpreads"; every basis measure must have the same granularity as the target measure; and "Spreading can\'t be done on calculative measures".</p>
<p><b>SQL analogy:</b> Distribute To Leaves is an allocation query, <code>parent_value * child_weight / SUM(child_weight)</code>. Copy To Leaves is a join that repeats the parent value on every child row.</p>`,
    tip: 'Give the "quantities distribute, rates copy" rule of thumb. Using Copy To Leaves on a quantity is a classic mistake that multiplies totals.'
  },
  't23-06': {
    s: 'The basis measure gives the proportions used to distribute a value. The null basis measure is the fallback when the basis is empty or zero. If the basis is the measure itself, the first spread uses the null basis, and a second spread keeps the split that already exists.',
    a: `<p>When a measure uses <b>Distribute To Leaves</b>, the platform needs proportions. You set them on the measure's Spreading settings:</p>
<ul>
<li><b>Basis Measure:</b> the measure whose values at the leaf level give the split. If product A has 30 and product B has 70 in the basis, a parent value of 1,000 becomes 300 and 700.</li>
<li><b>Null Basis Measure:</b> the fallback basis, used when the basis measure is null or zero for the children. The IBPL Quick Ref: "If sum of Basis Measure at all the leaves is zero/null then Null Basis Measure is used for spreading."</li>
<li><b>No usable basis at all:</b> the value is not lost. The Quick Ref says that if the basis sums to zero or null (and so does the null basis, if one is set), "the higher level value is distributed equally among all possible leaves. New intersections are created." Example: Palmolive price 80 over two SKUs with no Sold values gives 40 and 40.</li>
<li><b>Assortment Basis Measure</b> (Quick Ref): a flag. Values are assigned "only on leaves where Assortment Basis Measure is not null &amp; greater than zero". Example: Palmolive 80 with basis 1 and 3 but assortment 0 for Cinthol: all 80 goes to Breeze.</li>
<li><b>Respread Basis Measure</b> (Quick Ref): used by the <code>RESPREAD</code> command, for example <code>RESPREAD Measure.[DiscountAtProduct] USING Scope:([Customer].[City] * [Product].[ProductId] * [Version].[Version Name].[CurrentWorkingView]);</code> re-splits a city-level discount to products by SubTotal.</li>
</ul>
<p><b>Copy To Leaves and basis:</b> for Copy To Leaves, the basis measure is only a flag that marks where copying happens; "Value of this measure plays no role in final assignment".</p>
<p><b>A common setup:</b> Order Forecast has basis = <i>Order Forecast</i> (itself) and null basis = <i>Demand Quantity</i>.</p>
<ol>
<li><b>First spread</b> (for example 2,200 for a year): Order Forecast is still empty, so the basis is null. The platform uses the null basis, Demand Quantity. The leaves follow the demand pattern.</li>
<li><b>Second spread</b> (for example 2,500 for the same year): Order Forecast now has values, so it is its own basis. The new total is split in the same proportions as the existing forecast, not by demand. Any manual changes the planner made to the shape are kept.</li>
</ol>
<p><b>Other options from the exercises:</b></p>
<ul>
<li>An equal split of the category value across the products of the group.</li>
<li>A conditional split, where only leaves with an "active" flag measure = 1 get a share.</li>
<li>A separate proportion measure (Requirement). Then set all Requirement values to nulls or zeros, define another proportion (AvgRequirement) and spread again.</li>
<li>Respread with a different basis measure (DemandProduct), then compare the results.</li>
</ul>`,
    tip: 'The "second spread keeps the current shape" point is what interviewers look for. It shows you understand why the forecast does not jump back to the demand pattern.'
  },
  't23-07': {
    s: 'A spread scope sets a value at a higher level and lets the measure\'s spreading settings push it down. For example, Spread Scope on the CWV version and year 2024, setting Order Forecast to 2200, distributes 2,200 across all weeks, categories and countries of 2024.',
    a: `<pre><code>Spread Scope: (&amp;CWV * [Time].[Year].[2024]);
    Measure.[Order Forecast] = 2200;
end scope;</code></pre>
<p><b>What it does:</b></p>
<ul>
<li>The scope is at the <b>Year</b> level, which is higher than the measure group grain (for example Version × Week × Product Category × Country).</li>
<li>The value 2,200 is set for 2024 as a whole. The platform then spreads it down to every leaf intersection under 2024, using the spreading type defined on the measure.</li>
<li>With <b>Distribute To Leaves</b> and a basis measure, the leaves get shares that add up to 2,200. With <b>Copy To Leaves</b>, every leaf would get 2,200.</li>
<li>If the basis is empty, the null basis measure gives the split. If you run it again with 2,500, the existing Order Forecast values become the proportions.</li>
</ul>
<p><b>Check it:</b></p>
<pre><code>Select ([Region].[Country] * &amp;PlanningWeeks * [Product].[Product Category] * &amp;CWV
        * {Measure.[Demand Quantity], Measure.[Order Forecast]});</code></pre>
<p>Compare the forecast shape with Demand Quantity after the first run, and with the previous forecast after the second run.</p>
<p><b>Second example (IBPL Quick Ref): spreading only into active months.</b> SKUAdjFactor is spread with Basis Measure = SKUActiveFlag and Assortment Basis Measure = SKUActiveFlag, both Distribute To Leaves:</p>
<pre><code>spread scope : ([Version].[Version Name].[CurrentWorkingView] * [Item].[SKU].[Liril Fresh - 75]);
    Measure.[SKUAdjFactor] = 20;
end scope;</code></pre>
<p>Liril Fresh - 75 is active in two months (2017-M3 and 2017-M4), so each gets 10. The same statement with 100 for Liril Strong - 100 (active in three months) gives 33 in each. The scope names only Version and SKU; the Time grain is filled by the spreading rule.</p>
<p><b>Difference from a regular scope:</b> a regular scope at the Year level would assign at that level only. <em class="uv">(not in the source docs, verify)</em> Spread scope is the explicit instruction to disaggregate.</p>`,
    tip: 'Mention that the spreading behaviour comes from the measure settings, not from the statement. The statement only says where and how much.'
  },
  't23-08': {
    s: 'A named set is a reusable alias for a set of members, like a variable of type member set. Named sets are global to the tenant, dynamic, and live as long as the GraphCube server runs. You reference them with an ampersand, for example the CWV named set for the current working view.',
    a: `<p><b>Named set:</b> a variable whose type is a member set. It gives a short name to a group of members, so queries and rules don't repeat long expressions.</p>
<p><b>Key properties:</b></p>
<ul>
<li><b>Global:</b> defined once and used across the tenant. The course uses them in queries, scopes, active rules and action button rules.</li>
<li><b>Persistent while the server runs:</b> it exists as long as the GraphCube server is running.</li>
<li><b>Dynamic:</b> the members are re-evaluated. If members are added or deleted, or attributes change (for example a new current week), the result of the set changes without editing it.</li>
<li><b>Used with <code>&amp;</code>:</b> <code>&amp;CWV</code>, <code>&amp;PlanningQuarters</code>, <code>&amp;CurrentWeek</code>.</li>
<li><b>No spaces</b> in the name (CurrentWeek, not Current Week).</li>
</ul>
<p><b>Where you create them:</b> Designer workspace → a config block (usually the common block) → Rule tab → Named Sets → add a file (for example "Global Named Sets") → add entries with Name, Definition and Comment.</p>
<pre><code>Scope: (&amp;CWV * &amp;AllProducts * &amp;AllAccounts * &amp;CurrentQuarter);
    Measure.[Order Quantity] = Measure.[Order Quantity] + 5;
end scope;</code></pre>
<p><b>SQL analogy:</b> close to a view or a shared CTE that returns a list of keys, and that every query can reuse.</p>`,
    tip: 'The word "dynamic" is the key point. Explain that the CurrentWeek set moves forward on its own when the time attributes roll over, so rules never need editing each week.'
  },
  't23-09': {
    s: 'Standard named sets cover versions and time: CWV for the current working view, PlanningWeeks for all weeks, CurrentWeek as PlanningWeeks filtered on Week IsCurrent, FutureWeeks and PastWeeks, the same for quarters, CurrentYear from the current quarter, plus AllProducts and AllAccounts.',
    a: `<table>
<tr><th>Name</th><th>Definition</th></tr>
<tr><td>CWV</td><td><code>[Version].[Version Name].[CurrentWorkingView]</code></td></tr>
<tr><td>CWVAndScenarios</td><td><code>[Version].[Version Name].filter(#.Key &lt;= 0)</code></td></tr>
<tr><td>PlanningWeeks</td><td><code>[Time].[Week]</code></td></tr>
<tr><td>CurrentWeek</td><td><code>&amp;PlanningWeeks.Filter(#.[Week$IsCurrent])</code></td></tr>
<tr><td>FutureWeeks</td><td><code>&amp;PlanningWeeks.Filter(#.[Week$IsCurrent] == False &amp;&amp; #.[Week$InPast] == False)</code></td></tr>
<tr><td>PastWeeks</td><td><code>&amp;PlanningWeeks.Filter(#.[Week$InPast] == True)</code></td></tr>
<tr><td>PlanningQuarters / CurrentQuarter / FutureQuarters / PastQuarters</td><td>The same pattern on <code>[Time].[Quarter]</code></td></tr>
<tr><td>CurrentYear</td><td><code>&amp;CurrentQuarter.relatedmembers([Year])</code></td></tr>
<tr><td>PlanningMonths</td><td><code>[Time].[Month]</code></td></tr>
<tr><td>AllProducts / AllAccounts</td><td><code>[Product].[Product Name]</code> / <code>[Customer].[Account]</code></td></tr>
</table>
<p><b>Points to notice:</b></p>
<ul>
<li>Named sets can build on other named sets (CurrentWeek uses PlanningWeeks).</li>
<li>Time sets rely on the <code>$IsCurrent</code> and <code>$InPast</code> attributes. These come from the Time dimension file (the <code>$IsCurrent</code> and <code>$InPast</code> columns). If your Int3 time load sets those flags wrongly, every rule that uses CurrentWeek or FutureWeeks is wrong too.</li>
<li>You can also index a set: <code>&amp;CurrentQuarter.element(0).Key</code> gives the key of the first member, used to limit a scope to quarters up to now. The IBPL Quick Ref\'s recurrence example uses <code>Time.#.Key == &amp;PastWeeks.element(0).Key</code> to find the first past week, where the starting inventory is kept as-is.</li>
</ul>`,
    tip: 'Link it to Int3: the Time dimension load controls IsCurrent and InPast, so a bad time file quietly breaks every named set. That shows you think beyond the query.'
  },
  't23-10': {
    s: 'Active rules are rules that run automatically whenever any measure on their right-hand side changes. For example, Total Bill equals Unit Price times Order Quantity: if a planner changes the quantity, Total Bill recalculates by itself.',
    a: `<p><b>Active rule:</b> a rule stored in the model so that any change to a right-hand-side measure triggers it again. Nobody has to run it.</p>
<p><b>Where:</b> Designer → Rule tab → Active Rules → add a rule file → add entries, each with a Scope and one or more Formulas.</p>
<p><b>Example chain</b> (scope <code>&amp;CWV * &amp;AllAccounts * &amp;AllProducts * &amp;PlanningQuarters</code>):</p>
<pre><code>Measure.[Total Bill] = if (~IsNull(Measure.[Actual Delivery Date]))
    then Measure.[Unit Price ($)] * Measure.[Order Quantity] else null;
Measure.[Discount] = if (Measure.[Expected Delivery Date] &lt; Measure.[Actual Delivery Date])
    then datediff(Measure.[Expected Delivery Date], Measure.[Actual Delivery Date], [Day]) * 0.01 * Measure.[Total Bill]
    else 0;
Measure.[Bill Payable] = Measure.[Total Bill] - Measure.[Discount];</code></pre>
<ul>
<li>If Order Quantity changes, Total Bill changes, then Discount and Bill Payable follow.</li>
<li>A scope can be limited, for example a Delivery Status rule only on quarters up to the current one: <code>&amp;PlanningQuarters.filter(#.Key &lt;= &amp;CurrentQuarter.element(0).Key)</code>.</li>
</ul>
<p>After defining the rules, check with a <code>Select</code> that the new measures are filled.</p>
<p><b>Test first:</b> the IBPL Quick Ref lists "Testing data manipulation rule before converting it into an active rule" as a use of IBPL: "Actual scope statements are tested before converting them to active rules." So run the scope once in the Debugging workspace, check it with a select, then save it as an active rule.</p>
<p><b>SQL analogy:</b> like a computed column or an AFTER UPDATE trigger that keeps derived columns in step.</p>`,
    tip: 'Compare it to a trigger or computed column, then add the cost: every change to an input measure recalculates the chain, which matters during big loads.'
  },
  't23-11': {
    s: 'Use an active rule for calculations that must always stay in step with their inputs. Use an action button when a planner decides when to run something, often on selected rows. Use a procedure for larger multi-step logic, and an Int3 ExecuteQuery step to run IBPL or procedures automatically after a batch load.',
    a: `<table>
<tr><th>Tool</th><th>Triggered by</th><th>Use it for</th></tr>
<tr><td><b>Active rule</b></td><td>Any change to a right-hand-side measure</td><td>Simple derived measures that must always be correct: Total Bill, Bill Payable, a status text.</td></tr>
<tr><td><b>Action button</b></td><td>A user click, on demand</td><td>Planner decisions: approve and copy revised values, apply a discount, create a new product, recalculate for selected rows. Can take user inputs (FieldBindings).</td></tr>
<tr><td><b>Procedure</b></td><td>Called from a button, another rule or a batch <em class="uv">(not in the source docs, verify)</em></td><td>Larger logic with several ordered steps (Procedure and Block scopes), reused from several places.</td></tr>
<tr><td><b>Int3 ExecuteQuery</b></td><td>The pipeline, after a load step</td><td>Post-load work in the batch: run IBPL, <code>save();</code>, sync external, run a plugin or a procedure, with no user involved. It has an asynchronous option and an optional response variable for the next step.</td></tr>
</table>
<p><b>How I decide:</b></p>
<ul>
<li>Must it always be true, and is it cheap? → active rule.</li>
<li>Does a human choose when, or which rows? → action button.</li>
<li>Is it heavy, multi-step, or needed after every data load? → a procedure, called from an ExecuteQuery step in the batch.</li>
</ul>
<p><b>SSIS analogy:</b> active rule ≈ trigger, action button ≈ a front-end button calling a stored procedure with parameters, procedure ≈ stored procedure, ExecuteQuery ≈ an Execute SQL Task at the end of the package.</p>`,
    tip: 'Finish with the batch point: heavy recalculation belongs in the batch after the load, not in active rules that fire row by row. That is the Int3 view the interviewer wants.'
  },
  't23-12': {
    s: 'No. Running a scope statement commits the change to the live server at once, and it can\'t be rolled back. I work safely by running a select with the same scope first, keeping the scope tight, testing on a copy, and making sure there is a backup.',
    a: `<p>Executing a scope runs the rule and commits the result to the live server. The change is persistent. There is no <code>BEGIN TRAN</code> / <code>ROLLBACK</code> like in SQL Server.</p>
<p><b>How to work safely:</b></p>
<ol>
<li><b>Preview with a Select:</b> run <code>Select</code> with the same scope and measures to see the current values and how many intersections you will touch. Save the output if you might need to restore values.</li>
<li><b>Tight scope:</b> filter versions (<code>&amp;CWV</code>), time (<code>&amp;CurrentQuarter</code>) and members. Never run an unfiltered Cartesian.</li>
<li><b>Keep the old value:</b> copy the measure to a backup measure first, for example <code>Measure.[Order Quantity Backup] = Measure.[Order Quantity];</code>, so you can copy it back.</li>
<li><b>Test on a non-live copy:</b> a development tenant, or a scenario version instead of the current working view. <em class="uv">(not in the source docs, verify)</em> The IBPL Quick Ref does say "Do experiment on dev environments" for cascade deletes, and calls purge "not a reversible change".</li>
<li><b>Backup:</b> for big changes, take a Full Tenant Backup first. Int3 has a FullTenantBackup transformer, and in the DP and Retail DP batches the first step is a Full Tenant Backup (daily by default).</li>
<li><b>Check after:</b> run the same Select again and compare.</li>
</ol>
<p>The same applies to action buttons and active rules. Once they run, the data has changed.</p>
<p><b>Undoing by hand (IBPL Quick Ref):</b> what you can do is write the data back or clear it. Wrong rows can be cleared with a null assignment in a scope (<code>Measure.[SKUByYear] = null;</code>) or, for whole measure-group rows, with <code>delete data for model [SalesHistory] where {Version.[Version Name].[CurrentWorkingView], ...};</code>. Both change data straight away, so preview them with a select too.</p>`,
    tip: 'Say "there is no ROLLBACK" in the first sentence. Then the backup-measure trick and the Full Tenant Backup show practical experience.'
  },
  't23-13': {
    s: 'The planner enters a revised value and ticks an approval checkbox measure. A scope then copies the revised value into the real measure only where the flag is true. Rows that are not approved keep their old value, because the if has no else branch to overwrite them.',
    a: `<p>The pattern separates "propose" from "apply":</p>
<ol>
<li>The planner enters values in an editable measure, <b>Revised Order Quantity</b>, using local edit, and saves.</li>
<li>They tick a boolean measure, <b>Order Qty Approval</b>, for the rows they want to apply.</li>
<li>A scope, often behind an action button, applies only the approved rows:</li>
</ol>
<pre><code>Scope: (&amp;CWV * [Customer].[Account] * [Product].[Product Name] * [Time].[Quarter]);
    Measure.[Order Quantity] = if (Measure.[Order Qty Approval] == true)
        then Measure.[Revised Order Quantity];
end scope;</code></pre>
<p><b>Rows not approved:</b> the training exercise asks you to leave some boxes unticked, compare and work out the reason. The likely reason: the condition is false and there is no <code>else</code>, so Order Quantity stays as it was. <em class="uv">(not in the source docs, verify)</em></p>
<p><b>Safer variant:</b> write the else branch explicitly, so the intent is clear to the next developer and does not depend on how the engine treats a missing else <em class="uv">(not in the source docs, verify)</em>:</p>
<pre><code>Measure.[Order Quantity] = if (Measure.[Order Qty Approval] == true)
    then Measure.[Revised Order Quantity] else Measure.[Order Quantity];</code></pre>
<p>A similar pattern with <code>Measure.[Unit Price ($)] = coalesce(Measure.[Revised Unit Price], Measure.[Unit Price ($)]);</code> (the Update Unit Price action button) copies the revised value only where one was entered.</p>
<p><b>SQL analogy:</b> <code>UPDATE ... SET qty = revised_qty WHERE approved = 1</code>.</p>`,
    tip: 'Mention that you would also clear the approval flag afterwards (or in the same button), so a second click does not reapply old approvals.'
  },
  't23-14': {
    s: 'Active rules fire whenever their input measures change, so a large load can trigger a huge number of recalculations, which makes things slow. If plan calculations were switched off during the load and not switched back on, or the load order was wrong, derived measures can be stale or wrong.',
    a: `<p><b>Why active rules matter after a big load:</b> an active rule re-runs when any right-hand-side measure changes. An Int3 load can change millions of cells in Order Quantity or Unit Price. Each change can trigger Total Bill, then Discount, then Bill Payable.</p>
<p><b>Possible causes:</b></p>
<ul>
<li><b>Slowness:</b> the rule chain recalculates for every loaded intersection, and the load and the rules compete for the server.</li>
<li><b>Plan engine left off:</b> solution batches run a <b>Disable Plan</b> step before bulk loads so rules don't fire after every change, and an <b>Enable Plan</b> step afterwards, which processes the pending changes. If the batch failed between the two, or Enable Plan was skipped, derived measures are stale.</li>
<li><b>Load order:</b> if facts arrive in several files, the rule may fire on partial inputs, for example before the delivery dates are loaded. <em class="uv">(not in the source docs, verify)</em></li>
<li><b>Scope gaps:</b> the active rule's scope may not cover the new data, for example a scope limited to quarters up to the current one, or members missing from a named set.</li>
<li><b>Missing intersections:</b> the rule only updates intersections that exist, so outputs stay empty where inputs were loaded at another grain. <em class="uv">(not in the source docs, verify)</em></li>
</ul>
<p><b>How to check and fix:</b></p>
<ol>
<li>Check the batch log: did Disable Plan and Enable Plan both run?</li>
<li>Compare inputs and outputs with a Select on a few loaded rows.</li>
<li>Check the active rule scopes and the named sets they use.</li>
<li>For heavy logic, move it from active rules into a procedure that an ExecuteQuery step runs once after the load.</li>
</ol>`,
    tip: 'Naming the Disable Plan and Enable Plan steps of solution batches is the strongest point here. It shows you know how real batches protect performance.'
  },
  't23-15': {
    s: 'I have three options: load the file at the higher level and let the measure\'s spreading settings disaggregate it, load into a separate measure group at the category grain and run a spread or regular scope afterwards, or disaggregate in the Int3 transform before the LSU load using a proportion table. The choice depends on who owns the split logic.',
    a: `<p><b>Option 1: load at the higher level and let the platform spread.</b> Define spreading on the target measure (for example Distribute To Leaves with a basis and a null basis measure). Then load the fact file with category instead of product. The platform disaggregates the value to the leaves. The training does exactly this with a higher-level demand file. The IBPL Quick Ref describes the same route: "Spreading can\'t be done on calculative measures user need to upload the fact file comprising of the measure in which spreading needs to be done and it must contain the grains at higher level."</p>
<ul><li>Pros: the split logic lives in the model, and planners see the same behaviour as when they type at category level.</li>
<li>Cons: the result depends on what is in the basis measure at load time. The second load keeps the existing shape.</li></ul>
<p><b>Option 2: separate measure group at the source grain.</b> Create a measure group at Version × Category × Week, load there as-is, then run a step that pushes the value down. In Int3 this could be an <b>ExecuteQuery</b> step after the load running a spread scope, or a regular scope that copies or allocates by a proportion measure. <em class="uv">(not in the source docs, verify)</em></p>
<ul><li>Pros: the raw source value is kept for reconciliation, and the split runs at a known time in the batch.</li></ul>
<p><b>Option 3: disaggregate in Int3 before loading.</b> In PySpark or SQL, join the category rows to a proportion table (history, or an equal split) and write product-level rows to the LSU node. The same idea as aggregating day to week in a transform, but downwards.</p>
<ul><li>Pros: full control and testable. Cons: the split logic lives outside the model, so it must match what planners expect.</li></ul>
<p><b>Points to agree first:</b> copy or distribute (rates copy, quantities distribute), the basis to use, what happens when the basis is zero, and how to reconcile the leaves back to the source total.</p>`,
    tip: 'Ask the clarifying question "is it a rate or a quantity?" before answering. Then give the options with the trade-offs. Interviewers value the reconciliation point.'
  },

  /* ================= t24: UI: Widgets, Action Buttons & Dashboards ================= */
  't24-01': {
    s: 'A user with the System Architect role builds widgets in the Report Designer, in the Designer workspace. The widget types include Pivot, Chart, Bubble Chart, Geo Map, Master Data widget, KPI, Waterfall, Pie and Action Buttons.',
    a: `<p><b>Who:</b> users with the <b>System Architect</b> role configure widgets (also called atomic widgets or reports).</p>
<p><b>Where:</b> Designer workspace → open a config block → <b>Report Designer</b> section → click the widget icon.</p>
<p><b>Widget types:</b></p>
<ul>
<li><b>Pivot:</b> grid with rows, columns and measures. The main planning grid, and it can be editable.</li>
<li><b>Chart:</b> the measure Type defaults to Line and can be changed to Member Stacked (values split by the members of an attribute, such as Product Category). It has Primary and Secondary Axis panes and X-Axis Levels (for example Week and Quarter, one marked Is Default).</li>
<li><b>Bubble Chart:</b> exactly three measures, one for the X axis, one for the Y axis and one for the bubble size.</li>
<li><b>Geo Map</b>, <b>Pie</b>, <b>Waterfall</b> (for example a bill breakdown), <b>KPI</b> tiles.</li>
<li><b>Master Data widget:</b> shows dimension members, used for example to maintain products.</li>
<li><b>Action Buttons:</b> also built in the Report Designer, then bound to reports.</li>
</ul>
<p>Saved widgets appear in the <b>Widget Library</b>, where you can open, copy and reuse them. Later they are dragged into views on dashboards.</p>
<p><b>The exact list depends on the tenant.</b> The Action Button Guide opens the Report Designer through <b>Designer → Edit Reports</b>. Its screenshot shows these tiles: Action Buttons, Bubble Chart, Calendar, Geo Map, Indented Grid, KPI, Network, Pipeline, Pivot, Task and Where Used.</p>
<p><b>SSRS analogy:</b> the Report Designer is like building report items (tablix, chart) in a report project. Dashboards then arrange them.</p>`,
    tip: 'As an integration developer, say you would use these mainly to check loaded data and to build simple error and reconciliation reports, not as a full UI designer.'
  },
  't24-02': {
    s: 'In the Report Designer I create a pivot, drag level attributes into the Filter and Row panes, move the Measure pill to columns, add measures from the MG tab, preview and save. Version Name is mandatory in the filters because every measure group has Version as its grain, so the report must know which version to show.',
    a: `<p><b>Steps:</b></p>
<ol>
<li>Designer workspace → open the config block → Report Designer → <b>Pivot</b>. Give it a name.</li>
<li>From the <b>Dim</b> pane, drag level attributes into the <b>Filter</b> pane (for example Channel, Product Category, Product Name, Quarter and <b>Version Name</b>).</li>
<li>Drag attributes into the <b>Row</b> pane (for example Channel, Account, Product Name, Quarter). To hide one, use its Gear icon and untick <b>Visible</b>.</li>
<li>Move the <b>Measure</b> pill from Rows to <b>Columns</b>.</li>
<li>From the <b>MG</b> tab, expand the plan and measure group, and drag measures into the <b>Measures</b> pane.</li>
<li>Optional: create a <b>measure group header</b> (for example "Pricing") and drag related measures under it.</li>
<li><b>Preview</b>, then <b>Save</b>. The pivot appears in the Widget Library.</li>
</ol>
<p><b>Why Version Name is mandatory:</b> the course states the rule ("the Version Name attribute is mandatory in the widget filters") and that Version Name is the default grain of every measure group. The likely reason: the same intersection has one value in the current working view and other values in each scenario, so the report must know which version to read. <em class="uv">(not in the source docs, verify)</em></p>
<p>The same rule applies to charts, bubble charts and other widgets.</p>`,
    tip: 'Link Version to Int3: every lab fact file carries a Version.[Version Name] column, for the same reason.'
  },
  't24-03': {
    s: 'A member filter is a fixed restriction: the user only sees those members and can\'t change it. A default value expression is just the starting selection: the user can pick other members. A measure filter, set in Data Properties, hides rows based on a measure condition, such as shipping cost under 12,000.',
    a: `<table>
<tr><th></th><th>Member filter</th><th>Default value expression</th><th>Measure filter</th></tr>
<tr><td>Filters on</td><td>Members of a level attribute</td><td>Members of a level attribute</td><td>Measure values</td></tr>
<tr><td>Can the user change it?</td><td>No, it is fixed</td><td>Yes, it is only the default</td><td>No, part of the report definition</td></tr>
<tr><td>Where</td><td>Gear on the attribute in the Filter pane → Member Filter</td><td>Gear on the attribute in the Filter pane → Default Value Expression</td><td><b>Data Properties</b> of the widget → Measure Filter</td></tr>
<tr><td>Example</td><td><code>[Customer].[Channel].[Company-Owned Outlet]</code></td><td><code>[Product].[Product Category].[Cruiser]</code></td><td><code>Measure.[Shipping Cost] &lt; 12000</code></td></tr>
</table>
<ul>
<li><b>Member filter:</b> use it when a report must only ever show one slice, for example a report just for one channel. The filter dropdown then offers only that member.</li>
<li><b>Default value expression:</b> use it to open the report on a useful slice while still letting the planner switch.</li>
<li><b>Measure filter:</b> use it for exception reports, for example only rows above a threshold.</li>
</ul>
<p>End users also have their own <b>value filters</b> (manage value filters) at run time. Those are set in the view, not in the widget design.</p>
<p><b>SQL analogy:</b> member filter ≈ a hard-coded WHERE on a dimension key, default value ≈ a report parameter with a default, measure filter ≈ HAVING.</p>`,
    tip: 'The SQL mapping (fixed WHERE, parameter default, HAVING) makes this answer easy to remember and easy for the interviewer to follow.'
  },
  't24-04': {
    s: 'Conditional formatting is defined on the measure itself at plan level, so it is global. It only shows in a report if the widget property "Show Conditional Format of Measures" is ticked. So check that tick first when it doesn\'t appear.',
    a: `<p><b>Where it is defined:</b> on the <b>measure</b>, not on the report.</p>
<ol>
<li>Designer → config block → MG tab → plan → measure group → select the measure (for example Unit Price ($)).</li>
<li>Gear icon → Edit Measure → <b>+</b> next to <b>Conditional Formula</b>.</li>
<li>Enter a condition, for example <code>Measure.[Unit Price ($)] &lt; 6000</code>, and pick a foreground and background colour (or an indicator icon). Add more conditions with + (for example <code>&gt; 6000</code> in another colour).</li>
<li>Save the measure.</li>
</ol>
<p>Because it sits on the measure at plan level, it applies <b>globally</b>, to every report that uses that measure.</p>
<p><b>Why it might not show:</b></p>
<ul>
<li>The widget does not have <b>Show Conditional Format of Measures</b> ticked in its <b>Widget Properties</b>. The course says this option must be selected for the formatting to be visible, so check it first.</li>
<li>The report shows a calculated measure that only looks like the original, so the measure\'s formatting does not apply. <em class="uv">(not in the source docs, verify)</em></li>
<li>The condition never matches the data, for example the wrong threshold, or nulls.</li>
<li>The report was not previewed and saved after the change, or the user's view was not refreshed.</li>
</ul>
<p>For a "red if negative, green if positive" bar on a calculated difference, you typically create the difference as a real measure so it can carry its own formatting. <em class="uv">(not in the source docs, verify)</em> (The assignment only says the delta is not in the model and must be created by the learner.)</p>`,
    tip: 'Say both halves together: defined on the measure (global), switched on per widget. That covers the most common support question in one sentence.'
  },
  't24-05': {
    s: 'A calculated measure is a formula defined inside one report and only exists there. It is not stored, and other reports or rules can\'t use it. A model measure is defined in a measure group, stores data and can be used by rules, loads and every report.',
    a: `<table>
<tr><th></th><th>Calculated measure (report)</th><th>Model measure</th></tr>
<tr><td>Defined in</td><td>The widget's Measures pane (second + icon, "Add Calculated Measure"), or the user's Layout → Calculated Measure</td><td>A measure group in the Designer</td></tr>
<tr><td>Scope</td><td>Only that report</td><td>The whole tenant</td></tr>
<tr><td>Stored data?</td><td>No, computed for display</td><td>Yes, persisted at its grain</td></tr>
<tr><td>Used by rules, loads, downloads</td><td>No</td><td>Yes</td></tr>
<tr><td>Example</td><td>Final Bill = <code>Measure.[Total Bill] - Measure.[Discount]</code></td><td>Bill Payable, filled by an active rule</td></tr>
</table>
<p><b>Uses of calculated measures:</b></p>
<ul>
<li>Quick report-only maths, such as a gap: <code>Measure.[Supply] - Measure.[Consumption]</code>.</li>
<li>"Renaming" a measure in one report: add a calculated measure whose formula is just <code>Measure.[Bill Payable]</code>, with the display name "Customer Invoice", and remove the original.</li>
</ul>
<p>If the value is needed in a rule, an export, an Int3 download or several reports, it should be a model measure.</p>
<p><b>SQL analogy:</b> a calculated measure is like a computed column in one report's SELECT. A model measure is a real table column.</p>`,
    tip: 'Mention the Int3 angle: a GraphCube download is an IBPL query on the model, and a calculated measure lives only inside one report. So anything the business needs downstream should be a model measure.'
  },
  't24-06': {
    s: 'An action button is a widget that lets a user run a rule or procedure on demand, often with inputs and selected rows. An active rule runs automatically whenever its input measures change. So the difference is user-triggered versus automatic.',
    a: `<p><b>Action button:</b> a widget built in the Report Designer that gives end users control to run an action when they decide. It can collect inputs through <b>FieldBindings</b> and pass them into IBPL rules.</p>
<ul>
<li>It can be <b>global</b> (shown in the global toolbar) or bound to a specific workspace, page, view or widget (report).</li>
<li>Access: the platform tutorial says restricting access to specific users or roles is possible. The Action Button Guide's FAQ says the opposite: access can't be controlled with user roles (UI or data security roles), and only IBPL select query validations can be enforced. The two sources disagree, so check how it works on your tenant.</li>
<li>It can show confirmation or process messages on Submit, Cancel and Reset.</li>
</ul>
<p><b>Simplest example (Action Button Guide):</b> a Rule button with no field bindings. Its form shows only Submit and Close. On Submit it runs:</p>
<pre><code>/*ApproveConsensusForecast Action Button Rules Execution Start*/
scope: ( SCSItem.Item * SCSLocation.Location * Time.FiscalMonth * Version.[Version Name].[CurrentWorkingView] );
Measure.[Approved Consensus Forecast]= Measure.[Consensus Forecast];
end scope;</code></pre>
<p>It copies Consensus Forecast into Approved Consensus Forecast. The comment is there so you can search for the rule in the Live Server logs (Debugging workspace → Logs view → filter on Live Server → Message).</p>
<table>
<tr><th></th><th>Action button</th><th>Active rule</th></tr>
<tr><td>Trigger</td><td>User click (on demand)</td><td>Automatic, when a right-hand-side measure changes</td></tr>
<tr><td>Inputs</td><td>User selections, typed values, ticked rows</td><td>None, only measure values</td></tr>
<tr><td>Scope</td><td>Can be narrowed to what the user picked</td><td>Fixed in the rule</td></tr>
<tr><td>Typical use</td><td>Approve and apply, create members, recalculate for selected rows</td><td>Keep derived measures always up to date</td></tr>
<tr><td>Analogy</td><td>A button calling a stored procedure with parameters</td><td>A trigger or computed column</td></tr>
</table>
<p>Some tasks need the dependency managed by hand, for example recalculating ending stock and then the next opening stock. A button can run those rules in a set order. Training exercises sometimes disable the existing automatic calculation so the button controls it instead.</p>`,
    tip: 'Use the stored-procedure-with-parameters analogy. It fits an SSIS/SQL background and makes the on-demand point clear.'
  },
  't24-07': {
    s: 'There are five types: Plan, a system button mainly for connected Excel; Download, for data or report downloads; Widget, which acts on the selections in a widget; Rule, the most flexible, which runs rules or procedures; and Integration, which brings data into the tenant.',
    a: `<table>
<tr><th>Type</th><th>What it is for</th></tr>
<tr><td><b>Plan</b></td><td>System-defined, used as designed. Mainly used to configure connected Excel.</td></tr>
<tr><td><b>Download</b></td><td>System-defined with few options. Pinned to widgets to download their data or report.</td></tr>
<tr><td><b>Widget</b></td><td>Runs rules or actions based on what the user selected in a specific widget, for example ticked rows (parentAttribute or parentTuple FieldBindings).</td></tr>
<tr><td><b>Rule</b></td><td>The most configuration options. Runs IBPL rules or procedures when submitted. Used with member, literal, filter and data source inputs.</td></tr>
<tr><td><b>Integration</b></td><td>Brings data into the tenant.</td></tr>
</table>
<p><b>Examples:</b></p>
<ul>
<li>Rule: "Update Unit Price" copies a revised price into the unit price, or "Add New Product" creates a member from typed inputs.</li>
<li>Widget: "Order Quantity to Supply" copies the economic order quantity to Supply for the rows the planner ticked.</li>
</ul>
<p><b>Rule vs Widget, in the Action Button Guide's words:</b></p>
<ul>
<li>Use a <b>Widget</b> button if any field binding takes context from the widget (pivot): parentAttribute, parentMeasure, parentAttributeProperty and similar. Those bindings work only with the Widget type. Configured in a Rule button, they won't work.</li>
<li>A Rule button can be bound to a widget. A Widget button <b>cannot</b> be bound to a View, Page or Workspace, and can't be made global. The reason: a page or view can hold several pivots, so the selected-row context would be ambiguous.</li>
</ul>
<p>Example: the Guide's parentAttribute button sets <b>Options → Type = Widget</b>. The user ticks rows in the pivot, and the form opens with those Items and Locations already filled in.</p>
<p>For an integration developer, the <b>Integration</b> type is the link to data loading. The Int3 tutorial also shows a pipeline triggered from an action button: the button\'s dropdown or picklist is mapped to a pipeline parameter, converted with <code>o9_tocsvstring</code>. The tutorial does not say which button type it uses.</p>`,
    tip: 'Know the Rule and Widget types in detail, because almost every example uses them. Mention Integration as the bridge to your Int3 work.'
  },
  't24-08': {
    s: 'The tabs are Options for name, type, global flag and icon; Config for the messages on Submit, Cancel and Reset; RuleOptions for the IBPL and JavaScript rules; FieldBindings for user inputs; DataSources for the IBPL queries that fill list fields; Navigation to jump to another view and pass filter values; plus NiFi.',
    a: `<ul>
<li><b>Options:</b> basic settings: Type (Plan, Download, Widget, Rule, Integration), Name, DisplayName, Description, ToolTip, Global (yes or no), Icon. The Action Button Guide's screenshot also shows Position, Notify All, <b>Auto Execute</b>, <b>Is Async</b>, Has Members Updates, Compact Display, Two Column Display and Global for ExcelAddIn. Is Async is for long runs (solver, R plugins, huge procedures): the user can close the form and gets a notification when it ends. Sync suits buttons of under about 10 to 20 seconds: the form spins, then closes and the grids refresh. Auto Execute skips the form and runs on the view's current filters.</li>
<li><b>Config:</b> process messages shown when the user clicks Submit, Cancel or Reset in the button's form.</li>
<li><b>RuleOptions:</b> the logic. You add <b>IBPLRules</b> (scope statements, createmember and so on) and JavaScript rules. Mustache placeholders here receive the FieldBinding values. If both are configured, <b>JavaScript always runs before the IBPL rules</b> (Action Button Guide FAQ).</li>
<li><b>FieldBindings:</b> the input fields of the form. They capture user choices (members, filters, typed values, ticked rows) so the rule runs only for that data.</li>
<li><b>DataSources:</b> named IBPL select queries whose output fills a dataSource FieldBinding. The FieldBinding's <b>Key</b> must equal the data source <b>Name</b>: that is the link. The query can read another field's choice (cascade, for example the products of the chosen category), but it doesn't have to. Example from the Guide: data source <code>FM</code> = <code>select [Time].[FiscalMonth].filter(#.Key &gt;= &amp;CurrentMonth.element(0).Key);</code>, so the form offers only current and future months.</li>
<li><b>Navigation:</b> takes the user to another view and passes values into its filter. The Action Button Guide shows it: tick <b>Navigate To</b> and pick the Target Workspace, Page and View. Tick <b>DataSource For Filter</b> and write an IBPL query. Then add a <b>Field Bindings For Filter</b> entry (source datasource) whose valueField is the column to pass and whose DimensionName and LevelAttributeName are the target filter.</li>
<li><b>NiFi:</b> settings for NiFi-based integration flows, used with integration-style buttons. <em class="uv">(not in the source docs, verify)</em> The course lists the tab but does not explain it, and the Action Button Guide only shows it in a screenshot.</li>
</ul>
<p><b>Order I fill them in:</b> Options → FieldBindings → DataSources (if a field needs a query-based list) → RuleOptions → Config messages → save → bind to a report.</p>
<p>A button with no FieldBindings still works: the form shows only Submit and Close, and the rule runs on its fixed scope.</p>`,
    tip: 'The training explains five tabs and the Action Button Guide adds Navigation. Saying "NiFi I would check on the tenant" sounds better than guessing.'
  },
  't24-09': {
    s: 'Member lets the user pick members from GraphCube. Filter brings in the report\'s filters. Literal is a free text or value input. DataSource gives a list from an IBPL select query, which can cascade from another field. ParentAttribute takes the members of the rows the user ticked, and ParentTuple takes those ticked rows as exact combinations.',
    a: `<table>
<tr><th>Type</th><th>What it captures</th><th>Use case</th></tr>
<tr><td><b>Member</b></td><td>Members chosen from a dropdown, read from the GraphCube server (DimensionName plus LevelAttributeName)</td><td>Pick the product category and parent for a new product.</td></tr>
<tr><td><b>Filter</b></td><td>The report's current filters, shown in the button. They can be changed or frozen.</td><td>Apply a new discount to whatever the planner has filtered in the view.</td></tr>
<tr><td><b>Literal</b></td><td>A value the user types: free text, a number, a date-time or a boolean (Action Button Guide). The course example uses type string.</td><td>The name of a new product. The assignments also ask for a typed discount value and a date picker for a delivery date.</td></tr>
<tr><td><b>DataSource</b></td><td>The output of any IBPL select query defined in the button. It can cascade from another field (<code>cascadeFrom</code>), but that is optional. valueField is the column passed to the rule, textField the column shown to the user.</td><td>Pick a Year, then see only its Quarters. Pick a Category, then see only its products. Show only items with Consensus Forecast &gt; 0 (a fact select).</td></tr>
<tr><td><b>ParentAttribute</b></td><td>The members of one level attribute from the rows the user ticked in the widget</td><td>Copy the economic order quantity to Supply for the ticked parts, weeks and suppliers.</td></tr>
<tr><td><b>ParentTuple</b></td><td>The ticked rows as unique combinations across dimensions (a TuplesList with keys such as PartKey, WeekKey, SupplierKey)</td><td>The same copy, but only for the exact ticked rows.</td></tr>
</table>
<p>Example data source for cascading products:</p>
<pre><code>select [Product].[Product Category]{{#filter CategoryList}}.relatedmembers([Product Name]);</code></pre>
<p><b>ParentAttribute vs ParentTuple:</b> with parentAttribute, each attribute becomes its own member list. The scope is their cross product, so ticking (Part A, Week 1) and (Part B, Week 2) also covers (A, Week 2) and (B, Week 1). ParentTuple keeps each row as one combination and runs the rule per row, so only the ticked intersections change.</p>
<p><b>More bindings from the Action Button Guide</b> (it lists 21 as supported):</p>
<ul>
<li><b>picklist</b>: values from a picklist defined in the tenant model. <b>localpicklist</b>: a list defined inside this one button, for example Yes / No.</li>
<li><b>membersearch</b>: for attributes with very many members (10k+). The user types at least 3 characters, then a select runs with the reserved keyword <code>{{searchval}}</code>, for example <code>select (Item.[Planning Item].filter(#.Name contains "{{searchval}}"));</code>.</li>
<li><b>parentMeasure</b> and <b>parentAttributeProperty</b>: a measure value, or a member property such as Key, from the ticked rows (Widget type only).</li>
<li>Combinations such as <b>parentAttributeWithMember</b>, <b>parentAttributeWithFilter</b> and <b>datasourcewithfilter</b>: a default selection from one source, with more choices from another.</li>
</ul>
<p><b>How to pick one (the Guide's flow chart):</b> can users type anything? Then <b>Literal</b>. If values must be restricted but can't be read from the tenant, use a <b>Local Picklist</b>. If they come from the tenant: member data → Members, member search, Filter, Data source, parentAttribute, parentAttributeProperty. Fact data → Data source, ParentMeasure, parentEdgeProperty. A tenant picklist → Picklist.</p>`,
    tip: 'The parentAttribute cross-product trap is the detail that separates a strong answer. Explain it with two ticked rows becoming four intersections.'
  },
  't24-10': {
    s: 'Mustache templates are placeholders in the button\'s IBPL that get replaced by FieldBinding values. {{#filter X}} adds a .filter on Name in the selected members. {{X}} inserts the raw value, for constants or names, and needs a single-select field. {{#each}} repeats a block: with {{this}} once per selected member (for example one deletemember each), or with {{#entity Key}} once per selected row for parentTuple.',
    a: `<p>A mustache placeholder in the RuleOptions IBPL is replaced by the user's input when the button runs.</p>
<p><b>1. <code>{{#filter X}}</code></b>: appends <code>.filter(#.Name in {...})</code> to the level attribute, with the selected members quoted and comma-separated. Use it to narrow a scope to what the user picked.</p>
<pre><code>Scope: (&amp;CWV * &amp;PlanningQuarters{{#filter QName}} * &amp;AllAccounts{{#filter CustomerName}}
       * &amp;AllProducts{{#filter ProductName}});
    Measure.[Bill Payable] = Measure.[Total Bill] - Measure.[Discount];
end scope;</code></pre>
<p>Example from the Action Button Guide: with Items "ABC" and "XYZ" selected, <code>SCSItem.Item{{#filter Itemlist}}</code> becomes <code>SCSItem.Item.filter(#.Name in {"ABC" , "XYZ" })</code>. With one value the log shows <code>.Filter( #.Name == "LPSFMSLB189790")</code>. Don't type a dot before it: <code>[Item].{{#filter Itemlist}}</code> produces <code>[Item]..Filter(</code> and a Live Server syntax error.</p>
<p><b>2. <code>{{X}}</code></b>: inserts the raw value, with nothing added. Use it for constants and typed values, where a <code>.filter</code> would be wrong. It only works with a <b>single</b>-select field. A blank selectionType means multiple, and a multi-select field here produces <code>System.Object[]</code> in the generated IBPL (Guide FAQ).</p>
<pre><code>Measure.[Approved Consensus Forecast] = {{UserEnteredValue}}

createmember (Product.[All Products] = {,"{{AllProducts}}"},
              Product.[Product Category] = {,"{{ProductCategory}}"},
              Product.[Product Name] = {,"{{NewProduct}}"});</code></pre>
<p><b>3. <code>{{#each X}} ... {{/each}}</code></b> has two forms.</p>
<p>(a) With <code>{{this}}</code> on a multi-select field: one command per selected member. IBPL can't create, update or delete several members in one query, so this is how you delete many (Action Button Guide):</p>
<pre><code>{{#each Itemlist}} DELETEMEMBER([SCSItem].[Item]={,"{{this}}"}); {{/each}}</code></pre>
<p>With Items A and B selected, it generates:</p>
<pre><code>DELETEMEMBER([SCSItem].[Item]={,"A"});
DELETEMEMBER([SCSItem].[Item]={,"B"});</code></pre>
<p>(b) With <code>{{#entity Key}}</code>: loops over a parentTuple binding. The block is repeated once per ticked row, and each <code>{{#entity Key}}</code> becomes that row's member for the key.</p>
<pre><code>{{#each Intersections}}
Scope: (&amp;CWV * {{#entity PartKey}} * {{#entity WeekKey}} * {{#entity SupplierKey}} * [Location].[Location]);
    Measure.[Supply] = Measure.[Economic Order Quantity];
end scope;
{{/each}}</code></pre>
<p><b>Three more in the Action Button Guide:</b> <code>{{#ibplList X}}</code> gives <code>{"ABC", "XYZ"}</code> with braces, so you write <code>.filter(#.Name in {{#ibplList Itemlist}})</code> yourself. <code>{{#csv X}}</code> gives the list without brackets, for procedure array parameters: <code>exec procedure Copy_Forecast { "Item":[{{#csv Itemlist}}] } ;</code>. <code>{{#if X}} ... {{#else}} ... {{/if}}</code> picks a block by null or not null.</p>
<p><b>Rule of thumb:</b> member lists → <code>{{#filter}}</code>, single values → <code>{{X}}</code>, one command per member or exact row combinations → <code>{{#each}}</code>.</p>
<p><b>SSIS analogy:</b> like expressions that inject package variables into an Execute SQL statement, or a Foreach Loop for <code>{{#each}}</code>.</p>`,
    tip: 'The Foreach Loop comparison for {{#each}} fits your SSIS background. Also say why {{#filter}} is wrong for a constant: it would add a .filter to a number.'
  },
  't24-11': {
    s: 'Open the dashboard view, switch on Design Layout, open the report\'s three-dot menu, choose Set Action Buttons, add the button under Action Button Bindings, save, and switch Design Layout off. The button then appears above the report.',
    a: `<ol>
<li>Make sure the button is saved in the Report Designer and the report is placed in a view (workspace → page → view).</li>
<li>Switch on <b>Design Layout</b> mode.</li>
<li>Click the three-dot (overflow) menu of the report.</li>
<li>Choose <b>Set Action Buttons</b>.</li>
<li>Click <b>+</b> next to <b>Action Button Bindings</b> and select the button.</li>
<li>Tick and <b>Save</b>.</li>
<li>Switch off Design Layout. The button now appears just above the report.</li>
</ol>
<p><b>Not only reports (Action Button Guide):</b> the same three-dot menu → <b>Set Action Buttons</b> → <b>+</b> → type the button name → Save works next to a Pivot, View, Page or Workspace name (the Guide calls the edit mode "designer mode"). So one button can serve a whole page or workspace. A Widget-type button can only be bound to a widget, not to a View, Page or Workspace.</p>
<p><b>Points to check if users can't see or use it:</b></p>
<ul>
<li>It is bound to the right report. A Widget-type button needs that report, because it reads the ticked rows there. For parentAttribute, the level attribute must be on the pivot at run time.</li>
<li>Access: the platform tutorial says user or role access can be restricted, but the Action Button Guide FAQ says access can't be controlled with user roles. Check on the tenant.</li>
<li>Global buttons don't need a report binding (they show in the global toolbar), but report-bound ones do.</li>
<li><b>Reload the browser.</b> A new button only shows after a reload. If you changed the rules or field bindings of a button that is already bound, the open view still has the old config until you reload it (Guide FAQ 9).</li>
</ul>
<p><b>Testing:</b> tick or edit some rows, click the button, check the form fields are filled as expected, submit, then check the values with the report or a Select. The Guide also checks the Live Server logs (Debugging workspace → Logs view → filter Live Server), where the IBPL the button generated is printed.</p>`,
    tip: 'Quote the exact menu path: Design Layout, report menu, Set Action Buttons. Then add the two practical points: it also works at view, page and workspace level, and you must reload the browser after a config change.'
  },
  't24-12': {
    s: 'In Design Layout, I add a user workspace with a title, icon, default page and default view. I edit the view to choose a block layout, open the Reports List and drag reports into the blocks. I add pages and views as needed and set navigation links from a report to a target view.',
    a: `<p><b>Hierarchy:</b> Workspace → Pages → Views → Blocks (each block holds a report).</p>
<ol>
<li><b>Design Layout</b> on → <b>User Workspaces</b> → <b>Add Workspace</b>: title, icon, default page title, default view title → Save.</li>
<li><b>Blocks:</b> on the view, three dots → <b>Edit</b> → Select Blocks. Use <b>Advance Select</b> for a custom grid (for example two blocks on top and one below), or a preset such as <b>Two Vertical stacked</b> → Save.</li>
<li><b>Reports:</b> click <b>Open Reports List</b> and drag each report into a block.</li>
<li><b>More views:</b> <b>Add View</b> under the page (for example a Summary view).</li>
<li><b>More pages:</b> <b>Page Menu</b> → <b>Add Page</b>, with its own default view.</li>
<li>KPI tiles can be added to a page with <b>Add KPI</b>.</li>
<li><b>Edit a report from the UI:</b> report three dots → Edit → for example add a calculated measure to rename a measure → Save and Close.</li>
<li><b>Navigation links:</b> report three dots → <b>Set navigation links</b> → Views → select the target view → OK → Save. Users then see links in the report's <b>Actions</b> column and can jump to the detail view.</li>
<li>Switch off Design Layout to save and leave edit mode.</li>
</ol>
<p>Action buttons are bound to reports in the same Design Layout mode.</p>
<p><b>Navigation from an action button</b> (Action Button Guide): besides report navigation links, a button's <b>Navigation</b> tab can open a target view and pass values into its filter. In the Guide's example, the planner ticks rows, and the button queries the "Where Consumed" measure for those rows (<code>Select (&amp;CWV * [SCSItem].[Item]{{#filter Item}} * [Activity].[Activity]{{#filter Activity}} ) on row, ({Measure.[Where Consumed]}) on column;</code>). It then opens the target workspace, page and view with that value set in the Item filter.</p>`,
    tip: 'Draw the Workspace → Page → View → Block hierarchy. Interviewers for integration roles mostly want to see that you can find your way around and build a quick check dashboard.'
  },
  't24-13': {
    s: 'Planners can use view filters and save them as favourites, create tasks on members, add their own calculated measures through Layout, use value filters on measures, edit locally and then submit, run action buttons with a scenario choice, follow navigation links, and use shared and linked filters across reports.',
    a: `<ul>
<li><b>View filters and favourites:</b> filter a view (for example one category and one quarter) and save it as a favourite to come back to.</li>
<li><b>Tasks:</b> click a member and create a task for a colleague, for example "check where supply is empty or far from consumption".</li>
<li><b>Layout → Calculated Measure:</b> the planner adds a personal formula such as Gap = <code>Measure.[Supply] - Measure.[Consumption]</code>.</li>
<li><b>Manage value filters:</b> show only rows that meet measure conditions, for example Order Quantity &gt; 140 and Delivery Status = "Delivered On Time". Several conditions combine.</li>
<li><b>Local edit:</b> change values in an editable measure locally, review, then <b>Submit</b>.</li>
<li><b>Action buttons:</b> apply approved changes, choosing which scenario or version to apply them to.</li>
<li><b>Navigation links:</b> jump from a row in the Actions column to a detail view, for example a cost breakdown.</li>
<li><b>Sharing and Linking filters:</b> one filter drives several reports in a view, across views, pages or even workspaces. This explains why two pivots change together.</li>
</ul>
<p>As an integration developer, these features matter for support: a planner who says "the data is missing" may have a favourite, a value filter or a linked filter hiding it.</p>`,
    tip: 'End with the support angle: check filters, favourites and linked filters before blaming the load. It shows you have handled real tickets.'
  },
  't24-14': {
    s: 'I would build a Widget-type action button bound to the report, with a ParentTuple FieldBinding so the ticked rows come in as exact combinations. The rule uses {{#each}} and {{#entity}} to run the calculation once per selected row, limited to the current working view.',
    a: `<p><b>Design:</b></p>
<ol>
<li><b>Type:</b> <b>Widget</b> button, because it acts on selections in a specific widget.</li>
<li><b>FieldBinding:</b> one <b>parentTuple</b> binding (for example "Intersections") with a TuplesList entry per row dimension: PartKey (Material / Part Name), WeekKey (Time / Week), SupplierKey (Supplier / Supplier).</li>
<li><b>RuleOptions:</b> loop over the ticked rows:</li>
</ol>
<pre><code>{{#each Intersections}}
Scope: (&amp;CWV * {{#entity PartKey}} * {{#entity WeekKey}} * {{#entity SupplierKey}} * [Location].[Location]);
    Measure.[Supply] = Measure.[Economic Order Quantity];
end scope;
{{/each}}</code></pre>
<ol start="4">
<li><b>Config:</b> clear messages on Submit and Cancel, for example "Supply updated for the selected rows".</li>
<li><b>Bind:</b> Design Layout → report three dots → Set Action Buttons. (The platform tutorial says access can be restricted to users or roles; the Action Button Guide FAQ says role-based access control is not possible. Check on the tenant.)</li>
<li><b>Sync or Async:</b> Sync for a quick rerun (the Guide says typically under 10 to 20 seconds; the grid refreshes when it ends). Is Async for a long one, so the planner can keep working and gets a notification.</li>
</ol>
<p><b>Why parentTuple and not parentAttribute:</b> parentAttribute gives one member list per attribute, and the scope crosses them. It could update combinations the planner did not tick. ParentTuple keeps each row exact. The Action Button Guide says this about parentAttribute: ticking Item1-Loc1 and Item2-Loc2 runs all four combinations, "and there is no way to avoid this". parentTuple was added to fix it.</p>
<p><b>The Guide's own example:</b> parentTuple field <code>Testtuple</code> with TuplesList keys <code>Item</code> (SCSItem / Item) and <code>Location</code> (SCSLocation / Location):</p>
<pre><code>{{#each Testtuple}}
scope:([Time].[FiscalMonth]{{#filter Month}} * {{#entity Item}} * {{#entity Location}} * &amp;CWV);
Measure.[Difference Consensus] = Measure.[Approved Consensus Forecast] - Measure.[Consensus Forecast];
end scope;
{{/each}}</code></pre>
<p>With two rows ticked, the log shows two scopes, for example <code>[SCSItem].[Item].[LPSFMSLB323670] * [SCSLocation].[Location].[TR-ANDRA PRADESH]</code> and then <code>[LPSFMSLB755976] * [TR-PUNJAB]</code>. Each runs with its own incremental plan, like a for loop.</p>
<p><b>Other points:</b></p>
<ul>
<li>Keep <code>&amp;CWV</code> (or a version chosen by the user) in the scope so scenarios are not touched by mistake.</li>
<li>If the calculation is long, put it in a procedure and call that from the button, so the same logic can be reused.</li>
<li>Remember the change is committed straight away. Test on a few rows in a non-live tenant first.</li>
<li>If dependent measures should follow, check whether active rules will fire, or add those rules to the button in the right order.</li>
<li><b>Int3 link:</b> the same rule without the mustache parts can run for all rows in the nightly batch through an ExecuteQuery step. The button is for planner-driven reruns in between. <em class="uv">(not in the source docs, verify)</em></li>
</ul>`,
    tip: 'Start with "Widget type plus parentTuple", then explain the parentAttribute cross-product risk. Ending with the batch rerun via ExecuteQuery links it to the role.'
  }
});
