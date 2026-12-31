window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* ================= t21: Model Constructs & Tenant Setup ================= */
  't21-01': {
    s: 'A Project is a folder-like container, backed by repositories that store the configuration as JSON. A Solution sits inside a Project and groups the Config Blocks that together cover the functional scope. A Config Block holds the actual entities: dimensions, measure groups, rules and reports.',
    a: `<p>In Config 2.0 the model is organised in three layers:</p>
<ul>
<li><b>Project:</b> the top-level, folder-like structure. It holds Solutions and Config Blocks. Behind it are repositories that store all the configuration as <b>JSON</b>. You don't create a Project yourself: the o9 DevOps team or your o9 point of contact creates it. You pick it in the <b>Projects</b> pane of the Designer workspace.</li>
<li><b>Solution:</b> a collection of Config Blocks that together meet the full functional scope (in the training, "Neo Nostalgia Bikes"). You create it with the + button and then choose <b>Continue on Tenant Branch</b>.</li>
<li><b>Config Block:</b> the unit that holds configuration entities, such as dimensions, measure groups, rules and even reports. A block is either created from scratch or loaded from a published package or from the Project.</li>
</ul>
<p>The order is: select Project, create or open Solution, add blocks, Continue on Tenant Branch for each block, <b>Load</b>, then restart the tenant.</p>
<p><b>SSIS comparison:</b> roughly, a Project is like a source-controlled repo, a Solution is like a Visual Studio solution, and a Config Block is like a project inside it that you can reuse in other solutions.</p>`,
    tip: 'Say "the config is stored as JSON in the Project\'s repositories". It shows you know Config 2.0 is source-controlled, which matters when Int3 work is promoted between environments.'
  },
  't21-02': {
    s: 'A Common block holds shared master data, mainly the dimensions that every process uses. A Regular block holds one business process, such as demand planning or inventory planning, with its own plans, measure groups and rules built on the common dimensions.',
    a: `<p>When you add a Config Block you pick its <b>Config Block Type</b>:</p>
<ul>
<li><b>Common:</b> for master data that several processes share. In the training model, the common block holds all the dimensions (Product, Customer, Material, Region, Supplier, Location, Time) with their level attributes, properties and hierarchies.</li>
<li><b>Regular:</b> for a functional area. The training model has two: one for demand and fulfilment planning and one for supply and inventory planning. Each holds its own <b>Plans</b> and <b>measure groups</b> (and later rules), using the dimensions from the common block.</li>
</ul>
<p>Why split them: the dimensions are defined once and reused by both regular blocks. You can add or replace a process block without touching master data, and several solutions can share one common block. <em class="uv">(not in the source docs, verify)</em></p>
<p><b>SQL Server comparison:</b> the Common block is like a shared dimension schema (conformed dimensions in a data warehouse). Regular blocks are like subject-area fact schemas that join to those dimensions.</p>`,
    tip: 'Use the phrase "conformed dimensions" if the interviewer has a data warehouse background. It maps the idea cleanly.'
  },
  't21-03': {
    s: 'A dimension holds master data: the things you plan against, such as products, customers, locations and time. It is the closest thing to a dimension table in SQL Server, with its level attributes acting like columns.',
    a: `<p>A <b>dimension</b> is a container for master data members. The training describes it as being "like a table". Each dimension has:</p>
<ul>
<li><b>Level attributes</b>, which are like columns that group members (Product Category) or form the unique key (Product Name).</li>
<li><b>Attribute properties</b>, extra descriptive columns (Product ID, colour).</li>
<li><b>Hierarchies</b>, which order the levels from parent to child.</li>
</ul>
<p>There are two types: <b>Regular</b> and <b>Time</b>. For the Time dimension you tick <b>Primary Time dimension</b>.</p>
<p><b>Comparison with SQL Server:</b></p>
<ul>
<li>Dimension ≈ dimension table (DimProduct).</li>
<li>Member ≈ a row, identified by the leaf level.</li>
<li>Level attribute ≈ a column used for grouping, or the key column.</li>
<li>Hierarchy ≈ an SSAS user hierarchy, or the roll-up path you would code with GROUP BY.</li>
</ul>
<p>One difference: in a SQL table you join on a surrogate key. In o9 a fact row refers to a member by its level attribute value (for example the product name), and the platform handles roll-ups along the hierarchy for you.</p>`,
    tip: 'Mention that facts reference members by the leaf level value. That is exactly why an Int3 LSU file needs clean, matching member names.'
  },
  't21-04': {
    s: 'A level attribute groups members for aggregation or is the unique key, so data can roll up by it. An attribute property only adds information for filtering or display, such as an ID, colour or image, and is never used to aggregate.',
    a: `<ul>
<li><b>Level attribute:</b> groups member data for aggregation, or serves as the unique key. Examples: All Products, Product Category, Product Name. Measures can be stored at a level attribute and rolled up along it. Level attributes are what you put in a hierarchy and in a measure group's granularity.</li>
<li><b>Attribute property:</b> extra information about a level attribute, used for filtering or reporting but <b>not</b> for grouping or aggregation. Examples: a Product ID code, colours, engine size, a part image (data type Image). Properties have flags such as <b>Visible</b> and <b>Editable</b>.</li>
</ul>
<p><b>When to use which:</b> ask "will anyone want totals by this?". If yes, make it a level attribute and place it in a hierarchy. If it only describes the member or is used to search, make it a property.</p>
<p><b>SQL comparison:</b> both look like columns in the dimension table. A level attribute is a column you would GROUP BY. A property is a column you only SELECT or put in a WHERE. In SSAS terms, it is like an attribute hierarchy versus a member property.</p>
<p>In load files both appear as columns: <code>Product.[Product Category]</code> is a level, and <code>Product.[Product ID]</code> is a property of the leaf.</p>
<p><b>Example (IBPL Quick Ref):</b> properties do not show in a normal select. You ask for them with <code>include memberproperties</code>:</p>
<pre><code>select ([SCSLocation].[Location] * [SCSLocation].[LocationGroup]) on row, () on column
include memberproperties
    {[SCSLocation].[Location], [PinCode]}
    {[SCSLocation].[Location], [ContactNumber]}
    {[SCSLocation].[LocationGroup], [InChargeName]}
limit 5;</code></pre>
<p>Location and LocationGroup are levels (Location rolls up to LocationGroup). PinCode, ContactNumber and InChargeName are properties: the Quick Ref says they are "used mainly to display additional information for a member but not used in aggregation". Run it with <b>Execute DataSource</b>; plain Execute returns the properties as JSON.</p>`,
    tip: 'Give the test question "would anyone want totals by this?". Interviewers like a simple decision rule.'
  },
  't21-05': {
    s: 'Leaf marks the lowest level of the dimension. Order By sorts members by name or by key. Key Column Data Type and Key Generation say what the key is and who supplies it. Time is different because its keys are real dates you supply, so it sorts by key and uses a Datetime key.',
    a: `<p>Settings on each level attribute:</p>
<ul>
<li><b>Leaf:</b> true for the lowest, most detailed level (Product Name, Account, Week). In the training each dimension has exactly one leaf level, and members are identified at that level.</li>
<li><b>Order By:</b> <b>Name</b> sorts members alphabetically by name. <b>Key</b> sorts them by their key value.</li>
<li><b>Key Column Data Type:</b> the type of the key, for example Integer or Datetime.</li>
<li><b>Key Generation:</b> <b>Auto</b> means the platform generates the key. <b>User Supplied</b> means the key comes from your data file.</li>
<li><b>Seed Tags:</b> also ticked for each level in the training.</li>
</ul>
<p><b>Regular dimensions</b> in the training use Order By Name, Integer key, Auto key.</p>
<p><b>Time levels</b> (Week, Month, Quarter, Year, Season) use Order By <b>Key</b>, key type <b>Datetime</b>, Key Generation <b>User Supplied</b>. The reason: time must sort in calendar order, not alphabetically ("Apr" would come before "Jan"). So each period gets a real date as its key, which the file supplies in key columns such as <code>Time.[WeekKey]</code>. That is also what lets IBPL functions like <code>between</code>, <code>leadoffset</code> and <code>#.Key &lt; ...</code> work on time.</p>`,
    tip: 'Link Time keys to IBPL: between() and leadoffset() depend on the key order. Showing that link proves you understand why the setting exists.'
  },
  't21-06': {
    s: 'A hierarchy is an ordered set of level attributes from parent to child, such as All Products, then Category, then Product Name. Yes, one dimension can have several: Time can roll up Week to Month to Quarter to Year, and also Week to Season to Year.',
    a: `<p>A <b>hierarchy</b> places level attributes in order so that every member of a level has a parent in the level above. For example, each product belongs to one category, and each category belongs to All Products. Data rolls up along these paths.</p>
<p>You build it in Designer: Dimension tab, open the dimension, + in the Hierarchies pane, give it a name, tick <b>Is Enabled</b>, then drag the attributes in the right order (top to bottom).</p>
<p><b>More than one hierarchy:</b> yes. In the training:</p>
<ul>
<li>Material has two: All Materials → Category → Part Name, and All Materials → Classification → Part Name.</li>
<li>Time has two: Year → Quarter → Month → Week, and Year → Season → Week.</li>
</ul>
<p>A dimension with only one level attribute (Location in the training) needs no hierarchy.</p>
<p><b>SQL comparison:</b> similar to an SSAS user hierarchy, or to two different GROUP BY roll-up paths over the same dimension table.</p>
<p><b>Int3 link:</b> a dimension file must give a consistent parent for every child. If one product appears under two categories, the hierarchy breaks. EKG-style loads even have a hierarchy check (soft or hard) for this.</p>`,
    tip: 'Give the Time example with two roll-up paths. It is the easiest one to explain on the spot.'
  },
  't21-07': {
    s: 'A Plan groups all the measure groups of one business process, such as an inventory plan. A measure group is a set of measures stored at the same granularity, like a fact table. A measure is a single metric, such as order quantity, stored at those intersections.',
    a: `<ul>
<li><b>Plan:</b> all the measure groups that belong to one business process. You create plans in a Regular block, on the <b>MG</b> tab, with the + next to All Measure Group Plans. Examples: an Inventory Plan and a Fulfilment Plan.</li>
<li><b>Measure group:</b> a collection of measures that share the same <b>granularity</b>. The training calls it "like a table". For example, a delivery measure group at Version × Account × Product Name × Quarter, and an inventory measure group at Version × Week × Supplier × Part Name × Location.</li>
<li><b>Measure:</b> a metric (fact) at an intersection of dimensions. It is transactional and changes over time. Settings include Data Type (Number, Datetime, String), Format, Editable and <b>Aggregation</b>.</li>
</ul>
<p><b>SQL comparison:</b></p>
<ul>
<li>Plan ≈ a schema or subject area.</li>
<li>Measure group ≈ a fact table. Its granularity is the composite key.</li>
<li>Measure ≈ a numeric (or date or text) column in that fact table.</li>
</ul>
<p>To check the data, use Reports workspace → System → <b>Measure Group Reports</b> → Plan → measure group.</p>`,
    tip: 'Say "a measure group is a fact table, and its granularity is the composite key". It is the fastest way to show you understand it.'
  },
  't21-08': {
    s: 'Granularity is the set of level attributes, one per dimension, at which a measure group stores its data. Version Name is always included so that every number belongs to a version, such as the current working view or a scenario.',
    a: `<p>When you create a measure group, you drag level attributes from the Dim tab into the <b>Granularity</b> pane. That list defines the intersections at which data is stored. Examples:</p>
<ul>
<li>Delivery measures: Version Name × Account × Product Name × Quarter.</li>
<li>Inventory measures: Version Name × Week × Supplier × Part Name × Location.</li>
</ul>
<p><b>Version Name</b> is the default grain of every measure group. You don't add it; it is already there. Versions are how o9 keeps the live plan (<code>CurrentWorkingView</code>, often referenced through the named set <code>&amp;CWV</code>) separate from scenarios. The IBPL Quick Ref puts it this way: "Scenarios are copies of versions which can be modified by users. Versions except for CurrentWorkingView are archives of fact data and not modified by users." It also calls version data "special since all measures are grained by this".</p>
<p><b>Consequences for loading:</b></p>
<ul>
<li>Every fact file needs a <code>Version.[Version Name]</code> column, plus one column for each other grain.</li>
<li>Every IBPL query on measures should include <code>[Version].[Version Name]</code> or a version set such as <code>&amp;CWV</code>. The IBPL Quick Ref is strict: "Version filter is mandatory. If skipped 0 rows will be fetched." It can go in the row (<code>Version.[Version Name].[CurrentWorkingView]</code>) or in the where clause (<code>where {Version.[Version Name].Filter(#.Key == 0)}</code>, key 0 being CurrentWorkingView in its example).</li>
<li>Widgets also require Version Name in their filters.</li>
</ul>
<p><b>SQL comparison:</b> granularity is the primary key of the fact table. Version is like a scenario key column that is always part of that key.</p>`,
    tip: 'A common trap is a fact file without the version column. Mention it, and say you always load CurrentWorkingView unless the design says otherwise.'
  },
  't21-09': {
    s: 'Aggregation says how a measure rolls up the hierarchy. Sum adds values, Avg averages them, Null is used where a total makes no sense, FirstChildNonNull takes the first child with a value, and DistinctSum is used on a text measure in the training. For example: quantity uses Sum, price uses Avg, dates use Null and opening stock uses FirstChildNonNull.',
    a: `<p>Each measure has an <b>Aggregation</b> setting. It controls the value you see when you look at a level above the stored grain.</p>
<ul>
<li><b>Sum:</b> adds the children. Example: order quantity at Product Name rolls up to the category total. Also used for consumption, supply and shipping cost.</li>
<li><b>Avg:</b> averages the children. Example: unit price. Adding prices would be meaningless, so a category shows the average price.</li>
<li><b>Null:</b> no roll-up value; the cell stays blank at higher levels. <em class="uv">(not in the source docs, verify)</em> Examples: order date, expected and actual delivery dates, reorder point. A "total date" makes no sense, and adding reorder points across weeks would mislead.</li>
<li><b>FirstChildNonNull:</b> takes the value of the first child that is not null. Example: beginning on hand (BOH). The opening stock of a quarter is the opening stock of its first week with data, not the sum of every week\'s opening stock.</li>
<li><b>DistinctSum:</b> used in the training for a String measure (a delivery status text). My understanding is that it combines the distinct values instead of counting duplicates. <em class="uv">(not in the source docs, verify)</em></li>
</ul>
<p><b>SQL comparison:</b> it is like choosing SUM, AVG, a "first value by date" or no aggregate in a GROUP BY, except it is set once on the measure and applied everywhere.</p>`,
    tip: 'Use BOH for FirstChildNonNull. Explaining why inventory can\'t be summed over time shows real planning sense, not just memorised terms.'
  },
  't21-10': {
    s: 'In the Data Management workspace, under Imports/Exports, I select the files and upload them: all dimension files first, then the fact files. Facts point to dimension members, so the members must exist before measure data can land on them.',
    a: `<p><b>Steps</b> (Config 2.0 tenant):</p>
<ol>
<li>Before uploading, check that every column header matches the level attribute names exactly. The match is <b>case and space sensitive</b>.</li>
<li>Open the <b>Data Management</b> workspace → <b>Imports/Exports</b> → Select Files → pick a file such as <code>Dimension.Customer.csv</code> → <b>Upload</b>.</li>
<li>Click the notification icon (top right) to see the result, for example how many records were loaded.</li>
<li>Repeat for every <code>Dimension.*.csv</code> file, including Time.</li>
<li>Only then upload the <code>Fact.*.csv</code> files.</li>
<li>Verify in Reports → System → Dimension Reports and Measure Group Reports.</li>
</ol>
<p>The training says plainly that measure files must be uploaded only <b>after all</b> dimension files.</p>
<p><b>Why that order:</b> a fact row is stored at an intersection of members (version, product, customer, quarter). If a member does not exist yet, the row has nowhere to go.</p>
<p><b>SSIS comparison:</b> it is the same rule as loading dimension tables before fact tables, so the foreign key lookups succeed.</p>
<p><b>Int3 link:</b> the same rule drives Int3 batch design. Master (dimension) pipelines run first and trigger the dependent fact pipelines.</p>`,
    tip: 'Link it straight to SSIS: dimensions before facts, as with foreign keys. Then say Int3 batches chain master pipelines before fact pipelines for the same reason.'
  },
  't21-11': {
    s: 'A delimited CSV where every column header names the dimension and level attribute exactly, such as Product.[Product Name], plus optional columns for display name, inactive flag and properties. Fact files have a version column, one column per grain, and one column per measure named exactly like the measure.',
    a: `<p><b>Dimension file</b> (for example <code>Dimension.Product.csv</code>): one row per leaf member, with all its parents on the same row.</p>
<ul>
<li>Level: <code>Product.[Product Name]</code>, <code>Product.[Product Category]</code>, <code>Product.[All Products]</code></li>
<li>Display name: <code>Product.[Product Name$DisplayName]</code></li>
<li>Inactive flag: <code>Product.[Product Name$InActive]</code> (TRUE/FALSE). The IBPL Quick Ref shows the same flag when you select one member, for example <code>select [Item].[Brand].[Fructis];</code> returns a <code>Brand$InActive</code> column; "If the member is inactive, that means it has been soft deleted".</li>
<li>Property: <code>Product.[Product ID]</code></li>
<li>Time adds <code>Time.[Week$InPast]</code>, <code>Time.[Week$IsCurrent]</code> and the key column <code>Time.[WeekKey]</code> (a date), because Time keys are user supplied.</li>
</ul>
<p><b>Fact file</b> (for example <code>Fact.DeliveryMeasures.csv</code>):</p>
<pre><code>Version.[Version Name],Time.[Quarter],Customer.[Account],Product.[Product Name],Order Date,Order Quantity,Unit Price ($),...
CurrentWorkingView,04-01-2023,Percival Motors,Classic 360,04-30-2023,127,2000,...</code></pre>
<ul>
<li>A version column, one column for each grain of the measure group, and measure columns named exactly like the measures (including symbols such as <code>($)</code>). The column order varies: in <code>Fact.FactMaterial.csv</code> the version column comes after Location, Part Name, Week and Supplier.</li>
<li>Time members are referenced by their key value (a date in the training files).</li>
<li>A file can also be at a higher grain than the measure group, if the measure has spreading set up. The spread exercise loads a Week × Country demand file into a Week × Product Category × Country measure group, and the value is distributed down.</li>
</ul>
<p>Headers are case and space sensitive. One misspelled header is enough for that column to fail.</p>`,
    tip: 'Say this is the same format an Int3 LSU file must have before the Upload DSV step sends it to GraphCube. The interviewer wants that link.'
  },
  't21-12': {
    s: 'First the upload notification in Data Management, which reports how many records loaded. Then the Reports workspace, System tab: Dimension Reports for master data and Measure Group Reports for measures. I can also run an IBPL select or count in the Debugging workspace.',
    a: `<ol>
<li><b>Upload notification:</b> after each upload in Data Management → Imports/Exports, the bell icon (top right) shows whether it worked and how many records loaded. Compare that with the row count of the file.</li>
<li><b>Dimension Reports:</b> Reports workspace (under System Workspaces) → <b>System</b> tab → expand <b>Dimension Reports</b> → double-click a dimension to see its members as a table.</li>
<li><b>Measure Group Reports:</b> same System tab → expand <b>Measure Group Reports</b> → expand the Plan → double-click the measure group to see the loaded data.</li>
<li><b>IBPL check</b> (Debugging workspace, Execute Query):
<pre><code>Select ([Product].[Product Name].count);
Select ([Version].[Version Name] * [Product].[Product Name] * [Time].[Quarter] * {Measure.[Order Quantity]});</code></pre></li>
</ol>
<p><b>SSIS comparison:</b> like checking the row counts in the SSIS log, then running SELECT COUNT(*) against the target tables.</p>`,
    tip: 'Say you reconcile counts, not just eyeball the report. Compare the file row count with the notification count and the report.'
  },
  't21-13': {
    s: 'In the Deployment workspace, Tenant System Settings, filter the name for "enableconfig". EnableConfig2 True means Config 2.0, False means Config 1.0. Int3 needs Config 2.0, so it is one of the first things I check on a tenant.',
    a: `<p><b>How to check:</b></p>
<ol>
<li>Deployment workspace → <b>Tenant System Settings</b> tab.</li>
<li>Filter the Name column with operator <b>Contains</b> and value <code>enableconfig</code>.</li>
<li>Read the app setting <b>EnableConfig2</b>: <b>True</b> = Config 2.0, <b>False</b> = Config 1.0.</li>
</ol>
<p><b>The difference:</b></p>
<ul>
<li><b>Config 2.0</b> organises the model as Project → Solution → Config Blocks, stored as JSON in the Project\'s repositories. You build or load blocks in Designer, for example from a published package.</li>
<li><b>Config 1.0</b> is the older approach. The essentials course switches the setting to False and restores the whole model from a config backup zip instead.</li>
</ul>
<p><b>Why it matters for Int3:</b></p>
<ul>
<li>EnableConfig2 = True is an Int3 prerequisite, along with a recent platform version.</li>
<li>The Int3 training tenant setup is a Config 2.0 flow: select the project, create a solution, add blocks from a published package or the project, load, restart with save.</li>
<li>If the setting is wrong, the setup steps and the model you load into will not match what the pipelines expect.</li>
</ul>
<p>Don\'t flip this setting on a shared or live tenant without agreement from the team.</p>`,
    tip: 'Name the exact setting, EnableConfig2, and where it lives. Specific names make you sound hands-on.'
  },
  't21-14': {
    s: 'After loading a solution and its blocks, the training says a restart is very important, so the running server picks up the new model. In the Deployment workspace, Live Servers, I edit the tenant, choose Stop with Save, wait for Stopped, then choose Start and wait for Running.',
    a: `<p><b>Steps</b> (from the model constructs tutorial):</p>
<ol>
<li>Load the Solution and Blocks in Designer.</li>
<li>Go to the <b>Deployment</b> workspace (Live Servers).</li>
<li>Click Edit → choose <b>Stop with Save</b> → Update.</li>
<li>Wait until the tenant status is <b>Stopped</b>.</li>
<li>Edit again → <b>Start</b> → Update.</li>
<li>Wait until the status is <b>Running</b>.</li>
</ol>
<p>The Int3 training uses <b>Restart with Save</b> in the same place. If the tenant stays in Stopped, Edit → Start.</p>
<p><b>Why:</b> the training only says the restart is "very important" at this point. My understanding is that the in-memory GraphCube server must reload so the new dimensions and measure groups are live, and that "with Save" keeps the current data before the stop. <em class="uv">(not in the source docs, verify)</em></p>
<p>When restoring a Config 1.0 backup, the course instead does Stop with Save, then <b>Delete Data and Start</b>, to start from an empty data state.</p>
<p><b>Int3 link:</b> pipelines can do this too. The <b>ManageGraphCubeServer</b> operator can stop, start or restart the server, which is useful after large model (DDL) changes. You see it on the Live Servers tab as a restart by the ETL user.</p>`,
    tip: 'Mention the ManageGraphCubeServer operator. It shows you know the same restart can be automated inside an Int3 pipeline.'
  },
  't21-15': {
    s: 'o9 staff request a new tenant through a DevOps ticket on the o9 support help centre; partners and customers go through their o9 contact. To restore from a config backup, I use Tenants, Manage Tenants, Restore, upload the zip, log in again, restart the tenant, then load dimension files and then fact files.',
    a: `<p><b>New tenant</b> (the process in the course readme):</p>
<ul>
<li>o9 employees: support help centre → <b>Submit a Request</b> → <b>DevOps Ticket Form</b> → request type <b>New Tenant Request</b>. Describe the purpose and the tenant name.</li>
<li>For a Config 2.0 course or project, ask for <b>Config 2.0 enabled</b> and for a <b>Project</b> to be created.</li>
<li>Partners and customers don\'t raise this ticket themselves. They go through their o9 point of contact.</li>
</ul>
<p><b>Restore from a config backup</b> (Config 1.0 course):</p>
<ol>
<li>Make sure EnableConfig2 matches the backup (False for that course).</li>
<li><b>Tenants</b> workspace → <b>Manage Tenants</b> → <b>Restore</b> → upload the zip backup → Submit. Wait for the success notification.</li>
<li>You are logged out. Log in again.</li>
<li>Deployment → <b>Live Servers</b> → Edit → <b>Stop with Save</b> → wait for Stopped.</li>
<li>Edit → <b>Delete Data and Start</b> → wait for Running.</li>
<li>Data Management: upload all <code>Dimension*</code> files, then all <code>Fact*</code> files.</li>
</ol>
<p>The backup brings the model configuration. The data is loaded separately afterwards.</p>
<p><b>Int3 link:</b> Int3 has a FullTenantBackup transformer. The DP and Retail DP solution batches start with a Full Tenant Backup step that runs daily by default, so there is always a restore point.</p>`,
    tip: 'Make the point that the backup restores configuration and that data is reloaded after. It shows you understand config and data as separate layers.'
  },
  't21-16': {
    s: 'I would check that the file matches the model: column headers spelled exactly like the level attributes and measures, all members already loaded in the dimensions, a version column and one column for each grain of the measure group, and values in the right data types and date formats.',
    a: `<p>Start with the logs: the <b>Upload DSV</b> task log for that pipeline run. Then compare the file with the model in Designer.</p>
<ol>
<li><b>Header names:</b> each column must match <code>Dim.[Level Attribute]</code> or the measure name exactly. The match is case and space sensitive, including symbols such as <code>($)</code>. A single typo in a header is enough to break that column.</li>
<li><b>Members exist:</b> every product, customer and time key in the fact must already be in its dimension. If the dimension pipeline failed or has not run, fact rows have no intersection to land on. That is why dimensions load before facts.</li>
<li><b>Version:</b> the <code>Version.[Version Name]</code> column is there and the value (for example CurrentWorkingView) exists.</li>
<li><b>Granularity:</b> the file has one column per grain of the target measure group, at the right level. A file at a higher level needs a spread setup on the measure.</li>
<li><b>Time keys:</b> Time uses Datetime, user-supplied keys. Dates in the file must match the key format the dimension uses. Date-format mismatches are a common cause. <em class="uv">(not in the source docs, verify)</em></li>
<li><b>Data types:</b> text in a Number measure, or a bad date in a Datetime measure.</li>
<li><b>Hierarchy:</b> for dimension loads, one parent per child, and the leaf column filled on every row.</li>
<li><b>Model changes:</b> if a measure or attribute was just added, was the block loaded and the tenant restarted?</li>
</ol>
<p>For time-outs rather than rejects, the Int3 parameter <code>Api_Request_Timeout_Seconds</code> can be raised (for example to 600).</p>
<p>Finally, verify with Measure Group Reports or an IBPL count against the LSU row count.</p>`,
    tip: 'Answer in order: logs, header names, members, version, grain, types. A structured checklist impresses more than a list of guesses.'
  },

  /* ================= t22: IBPL Queries ================= */
  't22-01': {
    s: 'Select ([Product].[Product Name]); lists the members of one level. For several levels I cross them with the star operator, for example Select ([Product].[All Products] * [Product].[Product Category] * [Product].[Product Name]); There is also an axis form with "on row" and "on column", seen in an EKG Time check query and in solution paramset queries.',
    a: `<p><b>IBPL</b> is o9\'s own query and execution language. You run it in the <b>Debugging</b> workspace, in Execute Query.</p>
<p><b>One level attribute:</b></p>
<pre><code>Select ([Product].[Product Name]);
Select ([Region].[Country]);</code></pre>
<p><b>Several levels</b> of one dimension, joined with <code>*</code>:</p>
<pre><code>Select ([Product].[All Products] * [Product].[Product Category] * [Product].[Product Name]);</code></pre>
<p>This returns each valid combination along the hierarchy, so each product appears with its category.</p>
<p><b>Properties of a level:</b> leave out the brackets around the whole set:</p>
<pre><code>Select [Material].[Part Name];</code></pre>
<p>To see properties for several levels together, the course runs the query with <b>Execute DataSource Sync</b>.</p>
<p><b>Example (IBPL Quick Ref): brackets change the output.</b></p>
<ul>
<li><code>select [Item].[Brand].[Fructis];</code> one member with Key, Name, DisplayName and Brand$InActive.</li>
<li><code>select [Item].[Brand] limit 100;</code> all brands with Key, Name, DisplayName, Image, IsEditable.</li>
<li><code>select ([Item].[Brand]) limit 100;</code> round brackets: just the brand names.</li>
<li><code>select ([Item].[Brand] * [Item].[SKU]) limit 5;</code> each SKU with its brand.</li>
</ul>
<p>The Quick Ref adds <code>limit n</code> to member queries ("increase limit if you want to ensure all records"); <code>top</code> and <code>bottom</code> can be used instead of limit.</p>
<p><b>Axis form:</b> the EKG Configurator tutorial checks the loaded Time data in Debugging → Execute Query with a long query that places all Time levels on rows, leaves the columns empty and asks for properties with <code>include memberproperties</code>. Shortened, the pattern is:</p>
<pre><code>select ([Time].[All Time] * [Time].[Day] * ... * [Time].[Week of Quarter]) on row, () on column
include memberproperties {[Time].[All Time],[Key]} {[Time].[Day],[Key]} ... {[Time].[Week],[Week$DisplayName]} ...;</code></pre>
<p>Both forms appear in the sources. The platform tutorials and the Int3 tutorial\'s download queries use the plain select. The axis form shows up in the EKG Time check and in solution-module paramset queries.</p>
<p><b>SQL comparison:</b> <code>Select ([Product].[Product Name]);</code> is like <code>SELECT DISTINCT ProductName FROM DimProduct</code>. Adding levels with <code>*</code> is like selecting more columns from the same dimension table.</p>`,
    tip: 'Always end statements with a semicolon and write [Dimension].[Level]. Mentioning that you have seen the "on row / on column" form in download queries shows exposure beyond the tutorials.'
  },
  't22-02': {
    s: 'I cross the level attributes that define the grain, always including Version, and add the measures in curly braces: Select ([Version].[Version Name] * [Product].[Product Name] * [Time].[Quarter] * {Measure.[Order Quantity]}); The star builds the combinations of members, and the measures give the values at each combination. In the axis form, the levels go "on row" and the measures "on column".',
    a: `<pre><code>Select ([Version].[Version Name] * [Customer].[Account] * [Product].[Product Name]
      * [Time].[Quarter] * {Measure.[Order Quantity], Measure.[Unit Price ($)]});</code></pre>
<ul>
<li><b><code>*</code></b> is the cross product operator. It combines members of the levels you list into intersections (tuples).</li>
<li>Measures go in a set in curly braces <code>{ }</code>, each written as <code>Measure.[Name]</code>.</li>
<li>Include <code>[Version].[Version Name]</code> (or <code>&amp;CWV</code> for only the current working view), because Version is a grain of every measure group.</li>
<li>If you leave a grain out (say Account), the measures are aggregated over it using each measure\'s aggregation type (Sum, Avg and so on).</li>
<li>You can query at a higher level than stored, such as <code>[Product].[Product Category]</code>, and the values roll up.</li>
</ul>
<p><b>Axis form</b> (seen in the DP solution paramset queries):</p>
<pre><code>Select (&amp;CWV) on row, ({Measure.[Daily Forecast Start Date]}) on column;
Select (&amp;CWVandDARespreadScenarios * [Initiative].[Initiative]) on row,
  ({Measure.[DA End Date], Measure.[DA Time Level], Measure.[Planner Status]}) on column where {...};</code></pre>
<p>Members go on rows and measures on columns. Both forms appear in the sources.</p>
<p><b>The IBPL Quick Ref confirms both forms give the same data:</b> <code>Select (&lt;rows&gt;) on row, ({&lt;columns&gt;}) on column;</code> and <code>Select (&lt;rows&gt;*{&lt;columns&gt;});</code>. "Usually UI queries are sent with row/column keywords." Its full example:</p>
<pre><code>Select ([Product].[ProductID] * [Time].[Week] * {Measure.[UnitSold], Measure.[UnitPrice]})
where {Version.[Version Name].Filter(#.Key == 0)}
orderby Measure.[UnitPrice] desc
limit 6;</code></pre>
<p>Granularity and measures are mandatory; where, orderby and limit are optional. But the Version filter is mandatory: "If skipped 0 rows will be fetched." Here it sits in the where clause (key 0 is CurrentWorkingView in that example). Every IBPL statement ends with <code>;</code>.</p>
<p><b>SQL comparison:</b></p>
<pre><code>SELECT Version, Account, ProductName, Quarter, SUM(OrderQty), AVG(UnitPrice)
FROM FactDelivery GROUP BY Version, Account, ProductName, Quarter</code></pre>
<p>The level attributes act as the GROUP BY list. The joins to the dimensions are implicit.</p>`,
    tip: 'Explain that leaving out a dimension aggregates over it. That is the "implicit GROUP BY" idea SQL people get immediately.'
  },
  't22-03': {
    s: 'relatedmembers takes a member and returns the related members at another level of the same hierarchy. Going down: the countries in one region. Going up: the region that one country belongs to.',
    a: `<p><b>relatedmembers(level)</b> follows the hierarchy from a member to another level of the same dimension.</p>
<p><b>Down</b> (parent to children):</p>
<pre><code>Select ([Product].[Product Category].[Scooter].relatedmembers([Product Name]));</code></pre>
<p>The course also lists the countries of EMEA with a shorter form that names the child level directly, without relatedmembers: <code>Select ([Region].[Region].[EMEA].[Country]);</code></p>
<p><b>Up</b> (child to parent):</p>
<pre><code>Select ([Region].[Country].[Japan].relatedmembers([Region]));</code></pre>
<p><b>Combined with count:</b> how many parts are in one category?</p>
<pre><code>Select ([Material].[Category].[Electronics].relatedmembers([Part Name]).count);</code></pre>
<p>It is also used in named sets, for example the current year built from the current quarter: <code>&amp;CurrentQuarter.relatedmembers([Year])</code>.</p>
<p><b>SQL comparison:</b> going down is like <code>SELECT ProductName FROM DimProduct WHERE Category = 'Scooter'</code>. Going up is like looking up the parent column for one row. In o9 you don\'t need to know which column holds the parent: the hierarchy does it.</p>`,
    tip: 'Mention that the same function works in both directions. Then give the named set example to show you have seen it outside a simple select.'
  },
  't22-04': {
    s: 'The where clause filters at the granular level the measures are stored at, before aggregation. A .filter() after the select is a post-filter: it filters the result at the aggregated level of the query. It is like WHERE versus HAVING in SQL.',
    a: `<p><b>Where clause</b>: a set of conditions in curly braces after the select. Several conditions are combined with a logical AND. It filters the stored, granular data first.</p>
<pre><code>Select ([Version].[Version Name] * [Product].[Product Name] * [Time].[Quarter] * {Measure.[Order Quantity]})
where {[Product].[Product Category].[Adventure], Measure.[Order Quantity] &gt; 110};</code></pre>
<p><b>Post-filter</b>: <code>.filter()</code> applied to the whole select. It filters after the values have been aggregated to the query\'s grain.</p>
<pre><code>Select ([Product].[Product Name] * [Time].[Quarter] * [Version].[Version Name] * {Measure.[Order Quantity]})
.filter(Measure.[Order Quantity] &gt; 600);</code></pre>
<p><b>Why the result differs:</b> say order quantity is stored by Account, and the query is by Product and Quarter.</p>
<ul>
<li>With <code>where {Measure.[Order Quantity] &gt; 600}</code>, only account-level rows above 600 are kept, then summed.</li>
<li>With <code>.filter(Measure.[Order Quantity] &gt; 600)</code>, all rows are summed first, and only product-quarter totals above 600 are kept.</li>
</ul>
<p><b>SQL comparison:</b> where ≈ <code>WHERE</code>, and the post-filter ≈ <code>HAVING</code>.</p>
<p>Note that <code>.filter()</code> on a level, such as <code>[Product].[Product Name].filter(...)</code>, is different: it restricts members of that level, not the result.</p>
<p><b>Both together (IBPL Quick Ref):</b> the syntax is <code>(select &lt;select query&gt; where {&lt;inner condition&gt;}).filter(&lt;outer condition&gt;)</code>. "First whole table is created by select query and then it is filtered." Its example uses a level filter, a where clause and a post-filter in one statement:</p>
<pre><code>(Select (Version.[Version Name].[CurrentWorkingView] * Product.[ProductID] * Customer.[CustomerID]
   * Customer.[State].filter(#.Name in {[Maharashtra], [Delhi], [Haryana]})) on row,
   ({Measure.[PaymentMode], Measure.[UnitSold]}) on column
 where {Product.[Category].[Furniture]}
).filter(Measure.[PaymentMode] != [COD]);</code></pre>
<p>The level filter picks three states, the where clause keeps Furniture, and the post-filter then drops COD rows from the finished table.</p>`,
    tip: 'Say "where is like WHERE, post-filter is like HAVING" and then give the account-level example. The example shows you really understand it.'
  },
  't22-05': {
    s: 'I add .filter() to the level and use # for the current member: #.Name in {[A],[B]}, or contains, startswith and endswith for patterns. For properties, I compare the property, for example #.[Week$IsCurrent] == True or #.[Month$InPast] == True.',
    a: `<p>In <code>.filter()</code>, <code>#</code> stands for each member being tested.</p>
<p><b>By name:</b></p>
<pre><code>Select ([Material].[Part Name].filter(#.Name in {[Crankshaft],[ECU]}));
Select ([Supplier].[Supplier].filter(#.Name contains [auto]));
Select ([Supplier].[Supplier].filter(#.Name startswith [v]));
Select ([Supplier].[Supplier].filter(#.Name endswith [ts]));</code></pre>
<p><b>By property</b> (Time has $IsCurrent and $InPast, loaded from the dimension file):</p>
<pre><code>Select ([Time].[Week].filter(#.[Week$IsCurrent] == True));
Select ([Time].[Month].filter(#.[Month$InPast] == True));</code></pre>
<p><b>By key</b>, for example all quarters before the current one:</p>
<pre><code>Select ([Product].[Product Category]
  * [Time].[Quarter].filter(#.Key &lt; [Time].[Quarter].filter(#.[Quarter$IsCurrent] == True).element(0).Key)
  * [Version].[Version Name] * {Measure.[Order Quantity]});</code></pre>
<p>You can also use <code>#.DisplayName</code>.</p>
<p><b>Combining patterns (IBPL Quick Ref):</b> startswith, endswith and contains "can be used together using or(||) or and(&amp;&amp;)". The Quick Ref writes the argument in round brackets:</p>
<pre><code>Select (Version.[Version Name] * Customer.[City] * Customer.[CustomerName]
  .filter(#.Name startswith([S]) || #.Name startswith([J])) * {Measure.[UnitSold]});
Select (Version.[Version Name] * Customer.[City]
  .filter(#.Name contains "ja" || #.Name contains "mu") * {Measure.[UnitSold]});</code></pre>
<p>The first returns customers whose names start with S or J; the second returns cities such as Jaipur and Mumbai. (The platform tutorial writes <code>startswith [v]</code> without round brackets; both spellings appear in the sources.)</p>
<p><b>Picking one member:</b> <code>Customer.[City].find("Kanpur")</code> gives the same result as <code>Customer.[City].[Kanpur]</code>.</p>
<p><b>SQL comparison:</b> <code>#.Name in {...}</code> ≈ <code>WHERE Name IN (...)</code>, and <code>contains</code> ≈ <code>LIKE '%auto%'</code>.</p>`,
    tip: 'Mention that IsCurrent and InPast come from the Time dimension file. If the Time load is stale, every "current week" query and named set is wrong, which is an Int3 concern.'
  },
  't22-06': {
    s: 'element(n) picks the nth member of a set, counting from 0. between(a, b) returns all members from a to b by key, both ends included. leadoffset(n) moves n members forward or back along the same level, so leadoffset(-1) is the previous period.',
    a: `<p><b>element(n):</b> the member at index n of a set. The index starts at <b>0</b>, so this returns the third account:</p>
<pre><code>Select (Customer.[Account].element(2));</code></pre>
<p>A common use is turning a filtered set into one member: <code>[Time].[Quarter].filter(#.[Quarter$IsCurrent] == True).element(0)</code>.</p>
<p><b>between(a, b):</b> all members with keys from a to b, <b>inclusive</b> at both ends. Quarter members are named by their start date:</p>
<pre><code>Select ([Product].[Product Category]
  * between([Time].[Quarter].[01-01-2024], [Time].[Quarter].[10-01-2025])
  * [Version].[Version Name] * {Measure.[Order Quantity]});</code></pre>
<p><b>leadoffset(n):</b> moves from a member to another member n steps away on the <b>same level</b>. Negative values move back.</p>
<pre><code>Select ([Product].[Product Category].[Adventure]
  * between([Time].[Quarter].[01-01-2025], [Time].[Quarter].[01-01-2025].leadoffset(3))
  * [Version].[Version Name] * {Measure.[Order Quantity]});</code></pre>
<p>This gives the first quarter of 2025 and the following three quarters.</p>
<p>All three depend on member order, which for Time comes from the Datetime keys.</p>
<p><b>More from the IBPL Quick Ref:</b></p>
<ul>
<li><code>Customer.[CustomerName].element(9)</code> returns the 10th customer. <code>.First()</code> and <code>.last()</code> give the first and last member directly.</li>
<li><code>Select Between(Time.[Week].[2], Time.[Week].[4]);</code> returns weeks 2, 3, 4.</li>
<li><code>Time.[Week].[2].leadoffset(2)</code> returns week 4; <code>Time.[Day].[22].leadoffset(-12)</code> returns day 10.</li>
</ul>
<p><b>Source conflict on between():</b> the Quick Ref says between "doesn\'t allow the user to execute bewteen function query along with corresponding measures", and suggests a filter with operators instead. The 840 platform tutorial, however, crosses between() with <code>{Measure.[Order Quantity]}</code> in a select (the query above). If between plus measures fails on your tenant, filter on the key instead, for example <code>[Time].[Week].filter(#.Key &gt;= ... &amp;&amp; #.Key &lt;= ...)</code>.</p>`,
    tip: 'Stress "index from 0" and "inclusive". Off-by-one mistakes are the usual trap with these functions.'
  },
  't22-07': {
    s: 'A transient measure is a calculated column that exists only in the query result; it is not stored in the model. I write the expression and end it with "as transient.Name", for example an if-then-else that labels each order as delivered on time or late.',
    a: `<p>A <b>transient</b> measure is computed on the fly inside the select and named with <code>as transient.[Name]</code>. Nothing is saved to the model.</p>
<p><b>Arithmetic:</b></p>
<pre><code>Select ([Version].[Version Name] * [Location].[Location] * [Time].[Week]
  * [Supplier].[Supplier] * [Material].[Part Name]
  * {Measure.[Consumption], Measure.[Economic Order Quantity],
     Measure.[Economic Order Quantity] - Measure.[Consumption] as transient.Buffer});</code></pre>
<p><b>If-then-else:</b></p>
<pre><code>Select ([Version].[Version Name].[CurrentWorkingView] * [Customer].[Account]
  * [Product].[Product Name] * [Time].[Quarter]
  * {if (Measure.[Actual Delivery Date] &lt;= Measure.[Expected Delivery Date])
     then "Delivered On Time" else "Not Delivered On Time"
     as transient.[Delivery Status]});</code></pre>
<p><b>Boolean result:</b> a condition alone returns true or false:</p>
<pre><code>(Measure.[Unit Price ($)] &gt; 5000 &amp;&amp; Measure.[Unit Price ($)] &lt; 15000) as transient.Range</code></pre>
<p><b>Chaining transients (IBPL Quick Ref):</b> a later transient can use an earlier one by name:</p>
<pre><code>Select (Version.[Version Name] * Product.[ProductID] * {
  (Measure.[UnitPrice] * Measure.[UnitSold]) as transient.totalRevenue,
  (if ((transient.totalRevenue &gt; 5000)) then (0.15 * Measure.[UnitPrice]) else 0) as transient.Discount,
  Measure.[UnitPrice],
  (Measure.[UnitPrice] - transient.Discount) as transient.NewUnitPrice});</code></pre>
<p>Revenue is computed first, a 15% discount applies only when revenue is over 5000, and the new price subtracts it. In the Quick Ref result, a product with price 10,857.63 and revenue 32,573 gets a discount of 1,629 and a new price of 9,229.</p>
<p><b>SQL comparison:</b> it is a computed column with an alias, like <code>CASE WHEN ... THEN ... ELSE ... END AS DeliveryStatus</code>. In SSIS terms, a Derived Column that is never written to the destination.</p>`,
    tip: 'Contrast transient with stored: if the value must persist, it belongs in a rule or active rule, not in a query. That distinction shows design sense.'
  },
  't22-08': {
    s: 'For nulls I use coalesce(measure, 0) to swap in a default, or ~IsNull(measure) to keep only rows that have a value. For division I use safedivide(a, b, default), which returns the default instead of failing when b is zero.',
    a: `<p><b>coalesce(value, default):</b> replaces a null with a value of your choice, only in the query result.</p>
<pre><code>Select ([Version].[Version Name] * [Location].[Location] * [Time].[Week]
  * [Supplier].[Supplier] * [Material].[Part Name]
  * {coalesce(Measure.[BOH], 0) as transient.NewBOH});</code></pre>
<p><b>~IsNull(...):</b> <code>~</code> means NOT. Use it in the where clause to keep only intersections where a measure has a value, for example delivered orders only:</p>
<pre><code>Select ([Version].[Version Name] * [Product].[Product Name] * [Time].[Quarter]
  * {Measure.[Order Quantity]})
where {~IsNull(Measure.[Actual Delivery Date])};</code></pre>
<p><b>safedivide(a, b, default):</b> <code>Select (8/0);</code> is a problem (the IBPL Quick Ref: "if the divisor is equal to zero, this will cause an error"), while <code>Select (safedivide(8,0,1));</code> returns 1. The Quick Ref shows the same: <code>safedivide(8,0,3)</code> returns 3, and <code>safedivide(8,5,3)</code> returns 1.6 because the third value is used only when the divisor is 0. On measures:</p>
<pre><code>safedivide(Measure.[Consumption], Measure.[BOH], 999) as transient.Division</code></pre>
<p><b>Why it matters in arithmetic (IBPL Quick Ref):</b> "while adding or subtracting measures, if a measure has a null value, then the result of the operation will be null", so wrap each measure in coalesce. coalesce also takes more than two arguments and returns the first non-null one:</p>
<pre><code>coalesce(Measure.[UnitPrice], 1.4*Measure.[UnitCost], 0) as transient.Result</code></pre>
<p>A product with no price but a cost of 12,000 shows 16,800 (1.4 × cost). For averages, <code>avg(a, b)</code> skips nulls while <code>avgWithNulls(a, b)</code> counts them: with a null price and a cost of 12,000, avg gives 12,000 and avgWithNulls gives 6,000.</p>
<p>One more rule from the Quick Ref: a regular scope "doesn\'t create intersections except when using coalesce", so coalesce in a scope (not in a select) can add rows.</p>
<p>You can nest them. The course\'s ShippingCostPercent example wraps coalesce inside safedivide. Its printed code reads <code>safedivide(coalesce(coalesce(Measure.[Shipping Cost],0),Measure.[Total Bill],0),999)</code>, so check the bracket placement when you type it.</p>
<p><b>SQL comparison:</b> coalesce is the same as T-SQL <code>COALESCE</code> or <code>ISNULL</code>. <code>~IsNull</code> ≈ <code>IS NOT NULL</code>. safedivide ≈ <code>CASE WHEN b = 0 THEN default ELSE a / b END</code>, or <code>a / NULLIF(b, 0)</code>.</p>`,
    tip: 'Pick a default that stands out, like 999, during testing so bad rows are easy to spot. Interviewers like that practical habit.'
  },
  't22-09': {
    s: 'IBPL has now(), todatetime(), dateadd() and datediff(). For days late, I take datediff between the expected and actual delivery dates in days, as a transient measure, and keep only delivered orders with ~IsNull on the actual date.',
    a: `<p><b>Date functions:</b></p>
<ul>
<li><code>now()</code>: current date and time of the live server.</li>
<li><code>todatetime("Aug 30 2024")</code>: turns a text date into a datetime. It accepts several formats, such as "7 January 2025" or "1/28/25 3:45pm".</li>
<li><code>dateadd(date, n, [unit])</code>: shifts a date, for example <code>dateadd(todatetime("10/20/2024"), 2, [week])</code> or <code>-2, [month]</code>.</li>
<li><code>datediff(d1, d2, [unit])</code>: the difference between two dates in [day], [week], [month] or [year]. The IBPL Quick Ref also lists [hour], [minute] and [second] for datediff; for dateadd it lists [year], [month], [week], [day].</li>
</ul>
<p><b>Worked examples (IBPL Quick Ref):</b></p>
<ul>
<li><code>select dateadd(todatetime("08/27/2018"), 2, [week]);</code> returns 2018-09-10T00:00:00.</li>
<li><code>select datediff(todatetime("12/31/1999T23:59:59.999999+00:00"), todatetime("08/31/2018"), [month]);</code> returns 224 (18 × 12 + 8). The later date is second and the result is positive, so <code>datediff(earlier, later)</code> is positive.</li>
<li><code>select todatetime("Aug 30 2018");</code> returns 2018-08-30T00:00:00. Rules: a numeric month must come before the day, and with no time given the time is 00:00. <code>ToDateTime("27-08-2018")</code> gives an error, while <code>"27-Aug-2018"</code> works because the month is in words.</li>
</ul>
<p><b>Days late per order:</b></p>
<pre><code>Select ([Version].[Version Name] * [Customer].[Account] * [Product].[Product Name] * [Time].[Quarter]
  * {Measure.[Expected Delivery Date], Measure.[Actual Delivery Date],
     datediff(todatetime(Measure.[Expected Delivery Date]),
              todatetime(Measure.[Actual Delivery Date]), [day]) as transient.[Days Late]})
where {~IsNull(Measure.[Actual Delivery Date])};</code></pre>
<p>The course writes it with the expected date first and the actual date second. Going by the Quick Ref example above (earlier date first gives a positive number), a late delivery gives a positive value. Still, test the sign once with two known dates on your tenant. If you only want late orders, wrap it in an if-then-else or add a post-filter.</p>
<p><b>SQL comparison:</b> the same as T-SQL <code>DATEDIFF(day, Expected, Actual)</code> and <code>DATEADD(week, 2, d)</code>. Note that IBPL puts the unit last.</p>`,
    tip: 'Point out the argument order difference from T-SQL (unit last in IBPL). It shows you have actually written both.'
  },
  't22-10': {
    s: 'The @ operator reads a measure at a different member of the same dimension, without changing the row. Measure.[X] @ (Time.#.LeadOffset(-1)) gives the value of the previous period next to the current one.',
    a: `<p><b>@</b> (the "at" operator) evaluates a measure at a shifted coordinate. The row stays at its own intersection, but the value comes from another member, such as the previous quarter.</p>
<p><b>This quarter next to last quarter:</b></p>
<pre><code>Select ([Version].[Version Name] * [Product].[Product Name]
  * [Time].[Quarter].filter(#.[Quarter$IsCurrent] == True)
  * {Measure.[Order Quantity],
     Measure.[Order Quantity] @ (Time.#.LeadOffset(-1)) as transient.[Last Quarter Order Quantity]});</code></pre>
<p>How to read it:</p>
<ul>
<li><code>Time.#</code> is the current Time member of each row.</li>
<li><code>.LeadOffset(-1)</code> moves one member back on the same level, so one quarter back.</li>
<li><code>@ (...)</code> fetches the measure at that member.</li>
</ul>
<p>The course example does the same with shipping cost for a fixed quarter (<code>[Time].[Quarter].[01-01-2025]</code>). You can add a growth column with <code>safedivide</code>:</p>
<pre><code>safedivide(Measure.[Order Quantity] - Measure.[Order Quantity] @ (Time.#.LeadOffset(-1)),
           Measure.[Order Quantity] @ (Time.#.LeadOffset(-1)), 0) as transient.Growth</code></pre>
<p><b>Looking forward (IBPL Quick Ref):</b> a positive offset reads a later period:</p>
<pre><code>Select (Version.[Version Name] * Customer.[CustomerID] * Order.[OrderID] * Product.[ProductID]
  * Time.[Week].[1] * {Measure.[UnitSold]@(Time.#.leadoffset(2)) as transient.Result});</code></pre>
<p>The rows are for week 1, but the value is unit sold of week 3. The same pattern drives the Quick Ref\'s recurrence scope: <code>Measure.[Inventory]@(Time.#.LeadOffset(-1))</code> reads the previous week\'s inventory. The Quick Ref also uses @ to address one cell in an update: <code>Update Measure.[UnitPrice]@(Product.[ProductID].[FUR-BO-10004834], Version.[Version Name].[CurrentWorkingView])=12092;</code></p>
<p><b>SQL comparison:</b> like <code>LAG(OrderQty) OVER (PARTITION BY Product ORDER BY Quarter)</code>, but without writing the window yourself. The hierarchy and the Time keys give the order.</p>`,
    tip: 'Compare @ with LAG() in SQL. It is the clearest bridge for an interviewer who knows SQL.'
  },
  't22-11': {
    s: 'Add an orderby clause at the end of the select, followed by a measure, a key or a name, and asc or desc. For example: orderby Measure.[Consumption] desc.',
    a: `<p><b>orderby</b> goes at the end of the statement, after the where clause if there is one.</p>
<p><b>By measure value:</b></p>
<pre><code>Select ([Version].[Version Name] * [Location].[Location] * [Time].[Week]
  * [Supplier].[Supplier] * [Material].[Part Name] * {Measure.[Consumption]})
orderby Measure.[Consumption] asc;</code></pre>
<p><b>By key:</b></p>
<pre><code>... orderby [Product].[Product Name].Key asc;</code></pre>
<p><b>By name:</b></p>
<pre><code>... orderby [Material].[Part Name].Name desc;</code></pre>
<p>With a where clause:</p>
<pre><code>Select (... * {Measure.[Total Bill]})
where {Measure.[Total Bill] &gt; 500000}
orderby [Customer].[Account].Name asc;</code></pre>
<p><b>Several sort keys, and nulls (IBPL Quick Ref):</b> you can sort by member properties and measures together, separated by commas. For a member you must say which property (<code>.Name</code>, <code>.Key</code> or another property), not just the level:</p>
<pre><code>select ([Version].[Version Name] * [Time].[Year-Month] * [Item].[SKU]
  * {Measure.[SalesPrice], Measure.[UnitsSold]})
orderby [Version].[Version Name].Name desc, Measure.[SalesPrice] desc
limit 100;</code></pre>
<p>Rows are grouped by version (ScenarioAllPlays before CurrentWorkingView), then by price, highest first. "Null is counted as zero for sorting", so rows with no value come first in an ascending sort. Without orderby, data comes "ordered by sort order of level attributes present in the granularity". Add <code>limit n</code> (or <code>top</code>/<code>bottom</code>) to cap rows.</p>
<p><b>SQL comparison:</b> the same as <code>ORDER BY</code>. Sorting by <code>.Key</code> matters for Time, because the key gives calendar order while the name may not.</p>`,
    tip: 'Mention .Key versus .Name for Time sorting. It shows you remember why Time has Datetime keys.'
  },
  't22-12': {
    s: 'count returns the number of members in a set, such as how many countries exist. distinctcount returns the number of distinct intersections in a cross product with a measure, so it tells you how many combinations actually hold data.',
    a: `<p><b>count</b> works on a member set:</p>
<pre><code>Select ([Region].[Country].count);
Select ([Material].[Category].[Electronics].relatedmembers([Part Name]).count);</code></pre>
<p>Use it to check master data: how many products, how many parts in a category. This is useful after a dimension load.</p>
<p><b>One level only (IBPL Quick Ref):</b> count works on a single level attribute. <code>select (Customer.[City].[Mumbai]*Customer.[CustomerName].count);</code> gives an error because two level attributes are in the query, while <code>select Customer.[City].[Mumbai].relatedmembers([CustomerName]).count;</code> works and returns 11 (the customers in Mumbai). It also works on a filtered set: <code>select Customer.[City].filter(#.Name in {[Mumbai],[Kanpur]}).relatedmembers([CustomerName]).count;</code> returns 13.</p>
<p><b>distinctcount</b> works on a cross product that includes a measure, and is written as a transient:</p>
<pre><code>select (&amp;CWV * {distinctcount([Material].[Category] * [Time].[Week]
  * [Supplier].[Supplier] * Measure.[Reorder Point]) as transient.totalcount});</code></pre>
<p>Use it to count how many intersections hold data for a measure in a version. This is useful after a fact load, to compare with the number of rows in the file.</p>
<p><b>SQL comparison:</b> count ≈ <code>SELECT COUNT(*) FROM DimCountry</code>. distinctcount ≈ counting the distinct (Category, Week, Supplier) combinations where Reorder Point is not null. The course only says it finds "the number of intersections". <em class="uv">(not in the source docs, verify)</em></p>`,
    tip: 'Say you use count to reconcile dimension loads and distinctcount to reconcile fact loads. Linking functions to load checks is what an Int3 interviewer wants.'
  },
  't22-13': {
    s: 'I select Version, Product and the time level with the measure, put the two categories, the two years and the quantity condition in the where clause, and add orderby on the measure descending.',
    a: `<pre><code>Select ([Version].[Version Name] * [Product].[Product Name] * [Time].[Quarter]
  * {Measure.[Order Quantity]})
where {[Product].[Product Category].filter(#.Name in {[Adventure],[Touring]}),
       [Time].[Year].filter(#.Name in {[2024],[2025]}),
       Measure.[Order Quantity] &gt; 110}
orderby Measure.[Order Quantity] desc;</code></pre>
<p><b>How it works:</b></p>
<ul>
<li>The select defines the output grain: version, product, quarter.</li>
<li>The where conditions are combined with AND. Category and Year are filtered at higher levels, and the platform uses the hierarchy to keep only products and quarters below them.</li>
<li><code>orderby ... desc</code> puts the highest quantity first.</li>
</ul>
<p><b>Granular or aggregated?</b> In the where clause, "&gt; 110" is checked at the stored grain. If order quantity is stored by Account, each account row must exceed 110 before it is summed. If the requirement is "the product-quarter total is over 110", use a post-filter instead:</p>
<pre><code>(Select ([Version].[Version Name] * [Product].[Product Name] * [Time].[Quarter]
  * {Measure.[Order Quantity]})
 where {[Product].[Product Category].filter(#.Name in {[Adventure],[Touring]}),
        [Time].[Year].filter(#.Name in {[2024],[2025]})}
).filter(Measure.[Order Quantity] &gt; 110);</code></pre>
<p>The IBPL Quick Ref gives the syntax for a where clause plus a post-filter: <code>(select &lt;select query&gt; where {&lt;inner condition&gt;}).filter(&lt;outer condition&gt;)</code>. The select and its where clause go inside round brackets, and <code>.filter()</code> follows the closing bracket. The 840 course attaches <code>.filter()</code> directly to the select\'s closing bracket when there is no where clause. Neither source shows orderby together with a post-filter, so for the "highest first" part keep the where version above, or test where orderby goes on your tenant. <em class="uv">(not in the source docs, verify)</em></p>
<p>Use <code>&amp;CWV</code> instead of <code>[Version].[Version Name]</code> if only the current working view is wanted.</p>`,
    tip: 'Ask the clarifying question: "over 110 per account row, or per product total?". It is the where versus post-filter point, and asking it impresses.'
  },
  't22-14': {
    s: 'Because the data types must match. todatetime turns a text date into a real datetime so I can compare it or use dateadd and datediff. ToString turns a value into text, which avoids type mismatches when a value is passed or compared as a string.',
    a: `<p><b>todatetime:</b> a date written in a query is just text. To compare it with a Datetime measure, or to do date arithmetic, convert it first:</p>
<pre><code>Select ([Product].[Product Name] * [Customer].[Account] * [Time].[Quarter].[10-01-2024]
  * [Version].[Version Name]
  * {Measure.[Order Quantity], Measure.[Expected Delivery Date],
     (Measure.[Order Quantity] &lt; 100 || Measure.[Expected Delivery Date] &lt; ToDateTime("1/15/2025"))
     as transient.Result});</code></pre>
<p>The course also wraps date measures in <code>todatetime(...)</code> inside <code>datediff</code>, which keeps the types consistent.</p>
<p><b>ToString:</b> converts any value to text. The course runs <code>Select ToString("2+3");</code>, which gives the text "2+3", not 5 (the IBPL Quick Ref shows this result). On a measure:</p>
<pre><code>ToString(Measure.[Order Quantity]) as transient.BareValue</code></pre>
<p>The course\'s point: a string and a number can look the same on screen but behave differently. ToString is used to pass values as strings and avoid compatibility issues.</p>
<p><b>Examples of the trap (IBPL Quick Ref):</b> when a number meets a string, the number is turned into a string first.</p>
<ul>
<li><code>select (1.0)=="1";</code> is true, but <code>select (1.0)=="1.0";</code> is false: the conversion drops the ".0".</li>
<li><code>select(11)&lt;"2";</code> is true, because the text "11" sorts before "2".</li>
<li><code>select ToDateTime("08/27/2018 08:30PM")=="2018-08-27T20:30";</code> is true: convert the text to a date first, and compare with a yyyy-MM-ddThh:mm string.</li>
<li>The other way round, <code>float()</code> or <code>integer()</code> turn a text measure into a number. <code>2*float(Measure.[TextPrice])</code> works, while multiplying the string directly "would throw an error".</li>
</ul>
<p><b>SQL comparison:</b> the same as <code>CAST</code>/<code>CONVERT</code> in T-SQL. In SSIS terms, a Data Conversion transform.</p>
<p><b>Int3 link:</b> a value that ends up in an IBPL string through a parameter (for example a list turned into a CSV string with <code>o9_tocsvstring</code>) has to arrive in the type and format the query expects.</p>`,
    tip: 'Mention implicit type mismatches you have hit in SSIS. Interviewers like hearing that you check data types before blaming the platform.'
  },
  't22-15': {
    s: 'In three main places: GraphCube data nodes of type IBPL Query, which download data out of the model; ExecuteQuery steps, which run save, procedures, plugins or checks inside a pipeline; and the select and count queries I use to verify loads in the Debugging workspace.',
    a: `<ul>
<li><b>Downloads:</b> a GraphCube data node can be inbound (Dimension, Measure Group, Graph) or outbound with type <b>IBPL Query</b>. The query decides what comes out of GraphCube to the data lake, through the Download DSV operator. With an <b>iterator</b>, a runtime parameter holds a list of queries and paths, such as one <code>select (...)</code> per dimension, and the node uses <code>{{list.dimension}}</code>.</li>
<li><b>Query forms you will see:</b> the Int3 tutorial\'s download queries use the plain form, such as <code>select ([Personnel].[Email]);</code>. The axis form appears in solution-module paramset queries, for example <code>Select (&amp;CWV) on row, ({Measure.[Daily Forecast Start Date]}) on column;</code>, and in the EKG Time check query with <code>include memberproperties</code> to return keys and display names.</li>
<li><b>ExecuteQuery steps:</b> the ExecuteQuery operator runs IBPL inside a pipeline: <code>save();</code>, syncs, plugins and procedures after a load. It has an asynchronous option and an optional <b>response variable</b>. Example: <code>select ([Personnel].[Email].count);</code> stores the count, and a Python step writes it to a runtime parameter.</li>
<li><b>Verification:</b> after an ExecuteAPI step that creates a scenario, check with <code>Select ([Version].[Version Name]);</code>. After a load, use counts and measure selects for reconciliation.</li>
<li><b>Net change:</b> a download of what is already in GraphCube can be compared with the new LSU data to send only changes. <em class="uv">(not in the source docs, verify)</em></li>
<li><b>Named sets and filters</b> such as <code>&amp;CWV</code> appear in these queries. Action buttons can pass user picks into an IBPL filter.</li>
<li><b>Manual extracts (IBPL Quick Ref):</b> for a one-off check, run the select in the Debugging workspace and click <b>CSV Download</b> or <b>Export to Excel</b>. For a full dump, <code>ExportAll();</code> writes all GraphCube data as dsv files (variants such as <code>ExportAll() include Dimensions All;</code> or <code>include Models All;</code>), which you then download from Data Management → File Management. The Quick Ref also says that for large row counts you should "transfer data using files" rather than query on screen.</li>
</ul>
<p>Why the model knowledge matters: a download query must use the exact dimension, level attribute and measure names, include Version, and pick the right grain, or the file will not match what the next step expects.</p>`,
    tip: 'Name the node type ("GraphCube data node, type IBPL Query") and the ExecuteQuery operator. Concrete names show real Int3 experience.'
  },
  't22-16': {
    s: 'First I run the exact query in the Debugging workspace and compare counts. Then I remove conditions one at a time: the version, named sets, where conditions and post-filters. I also check the grain, because querying above the stored level collapses rows, and check that the data was really loaded.',
    a: `<ol>
<li><b>Run the resolved query by hand.</b> Copy the query after parameter substitution (for example the iterator\'s <code>{{list.dimension}}</code>) from the task log <em class="uv">(not in the source docs, verify)</em> and run it in Debugging → Execute Query. Check whether the result is short there too. If not, the issue is in the pipeline (wrong query, wrong path, file format), and the <b>Download DSV</b> task log is the place to look.</li>
<li><b>Count.</b> Use <code>.count</code> on member sets and <code>distinctcount</code> on intersections to measure the gap.</li>
<li><b>Version.</b> <code>&amp;CWV</code> returns only the current working view. <code>[Version].[Version Name]</code> returns all versions. If the version is missing altogether, the IBPL Quick Ref says 0 rows are fetched.</li>
<li><b>limit / top.</b> A <code>limit n</code> left in the query caps the rows. The Quick Ref shows <code>select ([Item].[Brand] * [Item].[SKU]) limit 5;</code> leaving out the Liril SKUs "due to limit".</li>
<li><b>Named sets.</b> They are dynamic. Sets like current week or future quarters change when the Time IsCurrent and InPast flags change.</li>
<li><b>Where versus post-filter.</b> A where condition works at the granular level, which can remove more rows than you expect. Take conditions out one at a time.</li>
<li><b>Grain.</b> Leaving out a dimension, or querying at a higher level, aggregates rows into fewer. Measures with <b>Null</b> aggregation show nothing above their stored level. <em class="uv">(not in the source docs, verify)</em></li>
<li><b>Empty intersections.</b> A measure query returns only intersections that hold data. The IBPL Quick Ref shows this: a select on SKUByYear "returns zero records to start with", 8 after a cartesian scope creates the intersections, and 4 after a scope sets half of them to null. Use <code>coalesce</code> or a member-only select to compare.</li>
<li><b>Source data.</b> Check the Measure Group Report and compare with the LSU row count. The rows may never have loaded, for example because of a header or member mismatch. <em class="uv">(not in the source docs, verify)</em></li>
</ol>`,
    tip: 'Show the method: reproduce, count, then remove one condition at a time. A calm, step-by-step approach matters more than knowing every cause.'
  }
});
