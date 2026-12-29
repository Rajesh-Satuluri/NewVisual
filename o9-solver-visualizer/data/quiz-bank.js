// quiz-bank.js — per-module "Test Yourself" questions.
// Shape: { <moduleId>: [ { q, options:[…], answer:<idx>, explanation } ] }
// Auto-appended under a module by script.js → enhanceModule(). Passing at the
// 2/3 ratio marks the module mastered. Grows as modules are built.
export const QUIZ_BANK = {
  'inventory': [
    {
      q: 'Before requesting new production upstream, what does the solver do first in a bucket?',
      options: [
        'Always build fresh supply to be safe',
        'Consume existing on-hand / inventory / expected-receipt supplies',
        'Short the demand',
        'Round up to the max stock',
      ],
      answer: 1,
      explanation: 'The solver looks for existing surplus/inventory/expected-receipt supplies in the JIT and earlier buckets before asking upstream for new supply.',
    },
    {
      q: 'Beginning-On-Hand (BOH) is applicable in which bucket?',
      options: ['Every bucket in the horizon', 'Only the Plan Current bucket', 'Only Plan Start', 'The due-date bucket'],
      answer: 1,
      explanation: 'BOH is only applicable at the current time bucket; BOH defined earlier than current is ignored. Expected Receipts are treated as cumulatively available at Plan Current.',
    },
    {
      q: 'In the inventory buckets, what does EOH represent?',
      options: ['Earliest order horizon', 'End-On-Hand — inventory carried out of the bucket', 'Expected order hold', 'Excess on hold'],
      answer: 1,
      explanation: 'The inventory profile runs BOH → … → EOH: End-On-Hand is what remains (and carries forward) after receipts and consumption in the bucket.',
    },
  ],
  'demand-inputs': [
    {
      q: 'Which attributes of a demand drive the order-by-order sort?',
      options: [
        'Only the quantity',
        'Priority, Fair-Share Priority, Due Date, Quantity, then the Demand Node Component keys',
        'Only the due date',
        'The item and location only',
      ],
      answer: 1,
      explanation: 'The sort keys are Priority → Fair-Share → Due Date (asc) → Quantity (asc) → key on the remaining Demand Node Components.',
    },
    {
      q: 'What are the "Demand Node Components"?',
      options: [
        'The BOM components of the demanded item',
        'The configured dimensions/attributes that identify a demand node (used for the final key sort and attribute-based planning)',
        'The capacity resources',
        'The safety-stock bands',
      ],
      answer: 1,
      explanation: 'Demand Node Components are the configured attributes of the demand node; the final sort key walks them in configured order, and they drive attribute-based demand planning.',
    },
    {
      q: 'On the quantity sort key, which demand is planned first on a tie?',
      options: ['The larger quantity', 'The smaller quantity', 'Whichever arrived first', 'Random'],
      answer: 1,
      explanation: 'Quantity is ascending — the lower quantity is planned first.',
    },
  ],
  'activity-params': [
    {
      q: 'What does an activity’s lead time determine during backward traversal?',
      options: [
        'The lot size',
        'How many buckets earlier the supply must start to arrive on the due date',
        'The demand priority',
        'The safety-stock target',
      ],
      answer: 1,
      explanation: 'Lead time offsets the start bucket backward from the due date — the solver subtracts it to find the latest feasible start.',
    },
    {
      q: 'An activity has effectivity Start W2 / End W5. The backward-planned start bucket lands on W6. What happens?',
      options: [
        'The activity is used anyway',
        'Nothing is planned on this activity — the start is outside its effective window',
        'The lead time is ignored',
        'The demand is split',
      ],
      answer: 1,
      explanation: 'Effectivity (Solver Activity Start/End Date) bounds when an activity may be used; a start outside the window makes the edge inactive, so nothing is planned on it.',
    },
    {
      q: 'When both a time-varying lead time and an expedited lead time apply, which takes precedence?',
      options: ['Expedited lead time', 'The time-varying lead time', 'Whichever is shorter', 'Neither — they add'],
      answer: 1,
      explanation: 'The time-varying lead time takes precedence over an expedited (reduced) lead time.',
    },
  ],
  'capacity': [
    {
      q: 'What do the capacity bands REGULAR / BAND1 / BAND2 represent?',
      options: [
        'Three separate resources',
        'Base capacity plus additional flex capacity tiers',
        'Three demand priorities',
        'Lot-size multiples',
      ],
      answer: 1,
      explanation: 'REGULAR is base capacity; BAND1/BAND2 are flex tiers used on top of base (e.g. during constrained phases) at the cost of using more expensive capacity.',
    },
    {
      q: 'With Capacity Constraint = False (unconstrained), what happens?',
      options: [
        'No supply is planned',
        'Capacity is treated as unlimited, so supply can be planned JIT regardless of load',
        'Only safety stock is planned',
        'All demand is shorted',
      ],
      answer: 1,
      explanation: 'Unconstrained planning ignores capacity limits — useful to see demand feasibility without the capacity bottleneck.',
    },
    {
      q: 'The Capacity Consumption Graph association tells the solver that an activity:',
      options: [
        'Produces a product',
        'Is constrained by the capacity of the resource it is attached to',
        'Consumes a material',
        'Has a lot size',
      ],
      answer: 1,
      explanation: 'The Capacity Consumption Graph marks that an activity node is constrained by the capacity available from its resource.',
    },
  ],
  'safety-stock': [
    {
      q: 'When is safety stock typically planned relative to regular demand?',
      options: [
        'Before regular demand',
        'After regular demand (as an additional demand on the target)',
        'It is never planned, only reported',
        'Simultaneously with WIP',
      ],
      answer: 1,
      explanation: 'Safety stock is planned as an additional "demand" to top inventory up to its target, typically after regular demand (unless SS-interleaves-with-demand is set).',
    },
    {
      q: 'Under the TARGET_LEVEL inventory plan policy, the solver replenishes to:',
      options: ['Zero', 'The safety-stock target level in each bucket', 'The max stock only', 'The lot multiple'],
      answer: 1,
      explanation: 'TARGET_LEVEL tops projected on-hand up to the configured safety-stock target level.',
    },
    {
      q: 'What does Adaptive SS BAL do?',
      options: [
        'Increases safety stock everywhere',
        'Reduces the Build-Ahead Limit for safety-stock demands to optimise performance',
        'Disables safety stock',
        'Sets the lot size',
      ],
      answer: 1,
      explanation: 'Adaptive SS BAL reduces the Build-Ahead Limit for safety-stock planning (performance optimisation) when the target isn’t met in a bucket.',
    },
  ],
  'wip': [
    {
      q: 'By default, when is WIP planned relative to demand?',
      options: ['After demand', 'Before demand', 'Only on holidays', 'Never'],
      answer: 1,
      explanation: 'WIP is planned before demand by default; the "WIP Interleaves With Demand" flag lets demand be planned ahead of WIP.',
    },
    {
      q: 'What does the freeze window (Respect Freeze Window For WIPs) protect?',
      options: [
        'The safety-stock target',
        'Near-term committed WIP from being replanned',
        'The max stock',
        'The objective rank list',
      ],
      answer: 1,
      explanation: 'The freeze window protects near-term in-progress production from being disturbed by replanning.',
    },
    {
      q: 'Setting "WIP Interleaves With Demand" to TRUE means:',
      options: [
        'WIP is ignored',
        'Demand can be planned ahead of WIP (they interleave)',
        'WIP always wins',
        'Safety stock is planned first',
      ],
      answer: 1,
      explanation: 'When true, WIP and demand can interleave — demand may be planned ahead of WIP rather than strictly after it.',
    },
  ],
  'lot-sizing': [
    {
      q: 'In what order does lot sizing shape a net requirement?',
      options: [
        'Cap at max → raise to min → round to multiple',
        'Raise to minimum order qty → ceil to the order multiple → cap at max',
        'Round to multiple → cap at max → raise to min',
        'It applies none of these',
      ],
      answer: 1,
      explanation: 'roundToLot: raise to the minimum, ceil to the order multiple, then cap at the max (0/undefined max = uncapped).',
    },
    {
      q: 'What does the Max Stock constraint limit?',
      options: [
        'The minimum order quantity',
        'How much inventory may be held at a node',
        'The demand priority',
        'The lead time',
      ],
      answer: 1,
      explanation: 'Max Stock caps the inventory a node may carry, limiting build-ahead that would exceed it.',
    },
    {
      q: 'The Storage constraint restricts:',
      options: [
        'The number of demands',
        'The physical storage capacity available to hold inventory',
        'The activity priority',
        'The safety-stock bands',
      ],
      answer: 1,
      explanation: 'The Storage constraint bounds how much can be stored (storage capacity), another ceiling on carried inventory.',
    },
  ],
  'objective-rank-list': [
    {
      q: 'What are the four levels of the Objective Rank List?',
      options: [
        'Priority, Fair-Share, Due Date, Quantity',
        'Band, Lot, Activity Marker, Late',
        'JIT, Build-Ahead, Build-Late, Short',
        'BOH, ER, EOH, WIP',
      ],
      answer: 1,
      explanation: 'The four soft constraints are Band (capacity/storage), Lot, Activity Marker, and Late. Default order: Band, Lot, ActivityMarker, Late.',
    },
    {
      q: 'In which direction does the solver relax the Objective Rank List?',
      options: ['Left to right', 'Right to left', 'Randomly', 'All at once'],
      answer: 1,
      explanation: 'Right to left: the rightmost entry is sacrificed first, the leftmost protected longest. Default relaxes Late → ActivityMarker → Lot → Band.',
    },
    {
      q: 'If a user provides only "Late, ActivityMarker", what does the solver use?',
      options: [
        'Just those two',
        'Late, ActivityMarker, Band, Lot (missing ones appended on the right in default order)',
        'The default, ignoring the input',
        'Band, Lot, Late, ActivityMarker',
      ],
      answer: 1,
      explanation: 'The solver appends the missing entries on the right in default order, giving Late, ActivityMarker, Band, Lot.',
    },
  ],
  'network-types': [
    {
      q: 'Which building blocks define a Manufacturing (MAKE) network in SCS?',
      options: [
        'Bill of Distribution + Transport Mode',
        'Bill of Material + Routing',
        'Supplier + Lead Time',
        'Objective Rank List + Priority',
      ],
      answer: 1,
      explanation: 'Manufacturing (SCOR MAKE) is built from BOM (produced part + components) and Routing (process lane + resources). BOD + Transport Mode is Distribution.',
    },
    {
      q: 'A material node has several alternate production edges. Which attribute does the solver compare FIRST?',
      options: [
        'Activity node end date',
        'Whether proportion is enabled',
        'Activity Priority (lower = higher)',
        'The activity key',
      ],
      answer: 2,
      explanation: 'Producer sort: Activity Priority → proportion-enabled → activity key → later end date. Priority dominates.',
    },
    {
      q: 'What is a "composite activity node"?',
      options: [
        'A material node shared by two locations',
        'An activity assembled from component dimensions (e.g. BOM + Routing)',
        'A demand split across two items',
        'The output pegging record',
      ],
      answer: 1,
      explanation: 'A composite activity node is one activity built from component dimensions — BOM + Routing for Manufacturing, BOD + Transport Mode for Distribution. It is optional.',
    },
  ],
  'nodes-graphs': [
    {
      q: 'What three elements make up every SCS graph relationship?',
      options: [
        'Item, Location, Time',
        'FROM node, TO node, and the edge',
        'Demand, Supply, Capacity',
        'Priority, Quantity, Due date',
      ],
      answer: 1,
      explanation: 'Graphs link nodes via a FROM node, a TO node, and the edge between them — this is how the whole network is built.',
    },
    {
      q: 'In the Material Production Graph, what does a Production Priority of n < 0 mean?',
      options: [
        'Highest possible priority',
        'The path is blocked — the solver will not use that edge',
        'Treated as 32,767',
        'Produce in reverse order',
      ],
      answer: 1,
      explanation: 'Lower = higher (0 is top); NULL = 32,767; a negative value blocks the path entirely.',
    },
    {
      q: 'What does the Association measure (value 1 or 0) on a graph edge control?',
      options: [
        'The lot size',
        'Whether the edge is active (1) or inactive (0) in the network',
        'The demand priority',
        'The number of units produced',
      ],
      answer: 1,
      explanation: 'Association is a Boolean switch: 1 = edge active in the network, 0 = inactive. Qty Per carries the per-unit quantity separately.',
    },
  ],
  'planning-horizon': [
    {
      q: 'A demand’s due date falls before Plan Start. What does the solver do?',
      options: [
        'Shifts it to Plan Start',
        'Plans it anyway',
        'Strictly ignores it',
        'Shifts it to Plan Current',
      ],
      answer: 2,
      explanation: 'Demands with due dates outside the horizon (before Start or after End) are strictly ignored.',
    },
    {
      q: 'A demand is due between Plan Start and Plan Current. What happens, and does the Build-Late Limit matter for the shift?',
      options: [
        'It is ignored unless BLL > 0',
        'It is shifted to Plan Current regardless of the BLL, then planned there or later',
        'It is planned exactly on its original due date',
        'It is split evenly across the horizon',
      ],
      answer: 1,
      explanation: 'Such demands are shifted to the Current bucket irrespective of the BLL; BLL only governs whether they can be planned later than Current.',
    },
    {
      q: 'Beginning-On-Hand (BOH) defined in a bucket earlier than Plan Current is:',
      options: [
        'Carried forward to Current automatically',
        'Ignored — BOH only counts at the Current bucket',
        'Doubled',
        'Used only for safety stock',
      ],
      answer: 1,
      explanation: 'BOH before the current bucket is ignored; on-hand is only applicable at Plan Current. A common cause of phantom shortages.',
    },
  ],
  'sc-basics': [
    {
      q: 'In which direction does the o9 solver traverse the network to plan a demand?',
      options: [
        'Forward — from supplier (upstream) to customer (downstream)',
        'Backward — from customer (downstream) to supplier (upstream)',
        'Top-down — from finished good to raw material in one pass',
        'It plans all nodes simultaneously',
      ],
      answer: 1,
      explanation: 'Planning is demand-driven backward propagation: it starts at the order and asks each upstream node for what it needs, until it reaches real supply — then confirms the flow forward.',
    },
    {
      q: 'Which SCOR operation does a Distribution network model, and what is its building block?',
      options: [
        'MAKE — Bill of Material',
        'SOURCE — Supplier',
        'DELIVER — Bill of Distribution + Transport Mode',
        'PLAN — Objective Rank List',
      ],
      answer: 2,
      explanation: 'Distribution = the DELIVER operation: moving an item between locations, modelled with Bill of Distribution (BOD) and Transport Mode. Manufacturing = MAKE (BOM + Routing); Procurement = SOURCE (Supplier).',
    },
    {
      q: 'Why does the solver traverse backward from the due date rather than forward from the factory?',
      options: [
        'Because upstream nodes are always faster',
        'Because the due date is the fixed point — walking lead times back finds the latest feasible start that still arrives on time',
        'Because forward planning is not supported by GraphCube',
        'To minimise the number of suppliers used',
      ],
      answer: 1,
      explanation: 'The due date is fixed; the only way to know when to start is to subtract each hop’s lead time back from when the customer needs it — the Just-In-Time ideal.',
    },
  ],
  'demand-sorting': [
    {
      q: 'What is the correct order of the demand sort keys?',
      options: [
        'Due Date → Priority → Quantity → Fair-Share → Key',
        'Priority → Fair-Share → Due Date → Quantity → Key',
        'Priority → Due Date → Quantity → Fair-Share → Key',
        'Quantity → Priority → Due Date → Fair-Share → Key',
      ],
      answer: 1,
      explanation: 'Demand Priority → Fair-Share Priority → Due Date (ascending) → Quantity (ascending) → Key sort on remaining Demand Node Components.',
    },
    {
      q: 'Two demands tie on priority, fair-share and due date. Which is planned first?',
      options: [
        'The one with the LARGER quantity',
        'The one with the SMALLER quantity',
        'Whichever was entered first',
        'They are planned together',
      ],
      answer: 1,
      explanation: 'Quantity is the 4th key and is ASCENDING — "lower quantity is planned first". A common trap: it is not largest-first.',
    },
    {
      q: 'Which SCS config property configures the FAIR-SHARE priority key?',
      options: [
        'Demand Layer Measure',
        'Demand Priority Measure',
        'Demand Qty Measure Name',
        'Demand Node Components',
      ],
      answer: 1,
      explanation: 'Naming quirk: Demand Priority Measure configures the fair-share key. The primary Demand Priority is configured by Demand Layer Measure.',
    },
  ],
  'what-is-solver': [
    {
      q: 'What kind of engine is the o9 Supply Chain Solver?',
      options: [
        'A cost-minimising linear/mixed-integer optimiser',
        'A priority-ranked, order-by-order heuristic plugin in the GraphCube server',
        'A machine-learning demand forecaster',
        'A spreadsheet macro that nets supply and demand',
      ],
      answer: 1,
      explanation: 'SCS is a heuristic plugin (o9.GraphCube.Plugins) that plans one demand at a time in priority order — not a single global LP/MIP optimisation.',
    },
    {
      q: 'Where does the solver run and what plan does it operate on?',
      options: [
        'In the client browser, on any plan',
        'As a GraphCube server plugin, on the Supply Plan',
        'Inside the ETL/SSIS layer, on staging tables',
        'In the rule engine, on the Demand Plan',
      ],
      answer: 1,
      explanation: 'The solver is a GraphCube server plugin and runs on the Supply Plan; the rule engine prepares inputs before and consumes outputs after.',
    },
    {
      q: 'In the planning stack, what runs immediately before and after the solver?',
      options: ['Nothing — the solver is standalone', 'The rule engine (before and after)', 'The forecast engine', 'The ETL pipeline only'],
      answer: 1,
      explanation: 'The stack is Rule Engine → Solver → Rule Engine: rules stage inputs, the solver plans, rules post-process outputs.',
    },
  ],
  'obo-heuristic': [
    {
      q: 'How is the o9 Supply Chain Solver best described?',
      options: [
        'A cost-minimising LP / MIP optimiser',
        'A priority-ranked, order-by-order heuristic',
        'A machine-learning demand forecaster',
        'A rules-only engine with no planning',
      ],
      answer: 1,
      explanation: 'It plans one demand at a time in priority order, honouring hard constraints and relaxing soft ones per the Objective Rank List.',
    },
    {
      q: 'Which key does the demand sort apply FIRST?',
      options: ['Due Date', 'Quantity', 'Priority', "The order's key"],
      answer: 2,
      explanation: 'Order is Priority → Fair-Share Priority → Due Date → Quantity → key. Priority dominates.',
    },
    {
      q: 'Two demands need the same scarce stock on the same day. Who is met on time?',
      options: ['The larger-quantity demand', 'Whichever was entered first', 'The higher-priority demand (planned first)', 'They split it evenly'],
      answer: 2,
      explanation: 'Planning is strictly sequential: the higher-priority demand is planned first and consumes the scarce supply; the next sees only what remains.',
    },
  ],
  'three-phases': [
    {
      q: 'The three timing phases, in the order the solver tries them, are:',
      options: [
        'Build-Late → JIT → Build-Ahead',
        'JIT → Build-Ahead → Build-Late',
        'Build-Ahead → JIT → Build-Late',
        'JIT → Build-Late → Build-Ahead',
      ],
      answer: 1,
      explanation: 'The solver prefers Just-In-Time, then builds ahead (up to the Build-Ahead Limit), and only then plans late (up to the Build-Late Limit) before declaring a shortage.',
    },
    {
      q: 'What does the Build-Ahead Limit control?',
      options: [
        'How late supply may arrive',
        'How early the solver may build and carry supply',
        'The maximum order quantity',
        'The safety-stock target',
      ],
      answer: 1,
      explanation: 'Build-Ahead Limit caps how far ahead of the due date the solver may build (and therefore carry) supply when JIT is infeasible.',
    },
    {
      q: 'If a demand cannot be met even within the Build-Late Limit, the solver:',
      options: ['Ignores the demand', 'Reports a shortage (and an RCA reason)', 'Automatically raises priority', 'Splits it to another item'],
      answer: 1,
      explanation: 'Beyond the Build-Late Limit the demand is short; the solver records the shortfall and a Root-Cause Problem Type.',
    },
  ],
  'sourcing-logic': [
    {
      q: 'At a material node with several alternate production edges, which attribute does the solver compare FIRST to pick a producer?',
      options: [
        'The edge with the later end date',
        'Activity Priority — lower number = higher priority',
        'Whichever edge has proportion enabled',
        'The edge with the lower member key',
      ],
      answer: 1,
      explanation: 'The alternate activities are sorted by Activity Priority first (lower number = higher priority), then proportion-enabled edges, then the activity/member key, and finally a later end date — each key used only to break a tie in the previous one.',
    },
    {
      q: 'Two alternate edges have the SAME Activity Priority. What breaks the tie next?',
      options: [
        'A random pick',
        'The edge with proportion enabled gets higher priority',
        'The more expensive edge',
        'The edge is skipped entirely',
      ],
      answer: 1,
      explanation: 'When Activity Priority ties, an edge with proportion enabled is given higher priority; if that still ties, the lower activity (member) key wins, then the activity with the later end date.',
    },
    {
      q: 'With TIME-VARYING alternate production priority, which bucket’s priority does the solver use to select the alternate?',
      options: [
        'Always the Plan Current bucket',
        'The priority in the produced time bucket (when the material is required)',
        'The average across the horizon',
        'The priority at Plan Start',
      ],
      answer: 1,
      explanation: 'SCS considers the alternate activity priority in the produced time bucket to select an alternate (time-varying priority takes precedence over static). Alternate-priority change has no impact on Demand Build-Ahead, No-Carry, SS MOVE_IN, or Excess Cleanup MOVE_OUT.',
    },
  ],
  'pegging': [
    {
      q: 'What is the difference between a Flow Plan and Pegging?',
      options: [
        'They are the same thing',
        'Flow Plan is the aggregate flow of goods across nodes; Pegging links how many units are tied to each individual order',
        'Flow Plan is per-order; Pegging is aggregate',
        'Pegging only applies to capacity, Flow Plan only to material',
      ],
      answer: 1,
      explanation: 'A Flow Plan gives the aggregate flow of goods across material nodes; Pegging (a FIFO post-process after the run) links the quantities produced/consumed at material and capacity nodes to the fulfilment of a particular order.',
    },
    {
      q: 'Pegging can link a demand to which kinds of supply?',
      options: [
        'Material only',
        'Capacity only',
        'Both material and capacity nodes (across time buckets)',
        'Neither — it only records totals',
      ],
      answer: 2,
      explanation: 'Pegging links the demand to the supply, be it material or capacity — the documented tables include Material Consumption/Production, Capacity Consumption, and Storage pegging.',
    },
    {
      q: 'What does Preferential Pegging use to tie a specific supply to a specific demand?',
      options: [
        'The due date only',
        'A Pegging ID (lower number = higher priority), as an intra-bucket tie-breaker — FIFO is always respected',
        'The lowest quantity',
        'Random assignment',
      ],
      answer: 1,
      explanation: 'Preferential Pegging uses a Pegging ID (lower = higher priority) as an intra-bucket tie-breaker while FIFO is always respected; the page also documents hard / class-based pegging to on-hand and pegging with proportional sourcing.',
    },
  ],
  'excess-cleanup': [
    {
      q: 'The Excess Clean Up Strategy measure supports which set of options?',
      options: [
        'HIGH, LOW, MEDIUM',
        'RELEASE, MOVE_OUT, and None',
        'JIT, BUILD_AHEAD, BUILD_LATE',
        'ADD, DELETE, HOLD',
      ],
      answer: 1,
      explanation: 'Three options are supported: RELEASE, MOVE_OUT and None (the default strategy is RELEASE).',
    },
    {
      q: 'Roughly, what does the solver treat as "excess" to be cleaned up?',
      options: [
        'Any supply at all',
        'Ending-On-Hand carried above the safety-stock target',
        'Only supply that arrives late',
        'Capacity left unused in a bucket',
      ],
      answer: 1,
      explanation: 'Excess is the Ending-On-Hand a node carries above the safety-stock target (the Excess Clean Up parameter defaults to SS and the workflow resolves EOH violations); the clean-up step releases or moves it out.',
    },
    {
      q: 'Under the MOVE_OUT strategy, what happens to the excess inventory?',
      options: [
        'The triggering order is cancelled/released',
        'It is pushed out of the node (downstream) to a consuming node',
        'It is left in place and flagged',
        'It is scrapped with no record',
      ],
      answer: 1,
      explanation: 'MOVE_OUT pushes the excess out of the node (as with Push Excess at no-carry nodes); RELEASE instead releases the producing flow plan so it is never built; None leaves the excess in place.',
    },
  ],
  'solver-outputs': [
    {
      q: 'What does the Delivery Plan record when a constrained run cannot fully satisfy a demand?',
      options: [
        'Nothing — it only shows what was met',
        'The Total Short Quantity and Total Late Quantity (and weighted lateness) for that demand',
        'Only the due date',
        'It deletes the demand',
      ],
      answer: 1,
      explanation: 'In a constrained plan some demands may be short or built late. The Delivery Plan writes the Total MetOnTime, Total Short Quantity, Total Late Quantity and a Weighted Late Quantity (Sum of late qty × buckets-from-current) per demand, plus the Commit Date.',
    },
    {
      q: 'How does a Flow Plan differ from Pegging?',
      options: [
        'A Flow Plan is per-order; pegging is aggregate',
        'A Flow Plan shows the aggregate flow of goods across material nodes; pegging links units to individual orders',
        'They are identical',
        'A Flow Plan only covers capacity',
      ],
      answer: 1,
      explanation: 'A Flow Plan gives the aggregate flow of goods (Material Consumption/Production, Capacity Consumption, Storage) across nodes and buckets; pegging (a separate output) links quantities to the fulfilment of a particular order.',
    },
    {
      q: 'What does the Where-Used report answer?',
      options: [
        'When a demand is due',
        'Where a given component/material is used across the supply network (with cumulative lead time, yield and level)',
        'How much capacity is left',
        'Which demands are late',
      ],
      answer: 1,
      explanation: 'The Where-Used report traverses upstream (To→From) to show where a component/material is used, with cumulative lead time, cumulative yield and the level (number of activities) — useful for impact analysis.',
    },
  ],
  'rca': [
    {
      q: 'What does an RCA (Root Cause Analysis) record provide for a short or late demand?',
      options: [
        'A new due date chosen at random',
        'A root-cause Problem Type (e.g. MaterialShort / CapacityShort) with the constraint item/resource, constraint bucket and RCA quantity',
        'Only the demand priority',
        'A discount',
      ],
      answer: 1,
      explanation: 'For every short or late demand RCA reports the Problem Type — the binding root cause (Material: MaterialShort…; Capacity: CapacityShort / RegularCapacityShort; Storage) — plus the constraint item/resource, the constraint bucket and the RCA (short) quantity. The demand’s committed/available date comes from the Commit Date measure.',
    },
    {
      q: 'Which RCA kind runs with no planning — just an RCA pass (e.g. Plan Type = EXPORT_ONLY)?',
      options: [
        'Combined Material & Capacity RCA',
        'Stand-Alone RCA',
        'Actionable RCA',
        'Enhanced RCA',
      ],
      answer: 1,
      explanation: 'Stand-Alone RCA is an independent workflow that only generates RCA with no actual planning (used for LPS and incremental plans). Combined Material & Capacity RCA instead merges the material and capacity RCAs into a single graph.',
    },
    {
      q: 'Why was the "JIT Constraint Bucket for All RCA" enhancement added?',
      options: [
        'To report RCA in a random bucket',
        'Because profile-based reporting sometimes put the RCA bucket POST the JIT bucket, causing confusion — so RCA now reports the JIT constraint bucket for all RCA types',
        'To delete late demands',
        'To raise demand priority',
      ],
      answer: 1,
      explanation: 'Profile-based RCA sometimes reported a bucket after the JIT bucket; the enhancement reports the JIT constraint bucket consistently across all RCA types (Additive, OBO, Cascade, WIP, SS).',
    },
  ],
  'debug': [
    {
      q: 'What are the three core correctness checks when quickly validating an SCS plan?',
      options: [
        'Lowest cost, fastest run, fewest nodes',
        'No Negative On-Hand, no Capacity Overload, and Σ Pegging = Plan (no mismatch)',
        'All demands on time, no inventory, no WIP',
        'Only that the run finished',
      ],
      answer: 1,
      explanation: 'The wiki: "There should not be Negative on Hand, or Capacity Overload, or Sigma Pegging = Plan mismatch." A valid plan passes all three.',
    },
    {
      q: 'Roughly where does Demand Planning (the OBO plan) sit in the solver execution order?',
      options: [
        'Before data is loaded',
        'After WIP planning, and before Safety Stock Planning and Replanning',
        'It is the very last step',
        'There is no fixed order',
      ],
      answer: 1,
      explanation: 'The order runs: config validation → truncate outputs → data load → WIP planning & WIP RCA → (excess cleanup) → Demand Planning (OBO) → (excess cleanup) → Safety Stock Planning → Replanning of late/short → Push Planning → Min Res utilization → OBO RCA → Peggings → Exports → additive/SS/zero-qty RCA & exports.',
    },
    {
      q: 'What does "Σ Pegging = Plan" verify?',
      options: [
        'That pegging IDs are unique',
        'That the total pegged quantity reconciles to the planned quantity across all nodes (no mismatch)',
        'That every demand is pegged to on-hand',
        'That capacity is fully used',
      ],
      answer: 1,
      explanation: 'Pegging is a post-process that reconciles supply to demand; the sum of pegged quantities must equal the plan across all nodes, or there is a mismatch to investigate.',
    },
  ],
  'invocation': [
    {
      q: 'What are the two ways the SCS solver can be invoked?',
      options: [
        'Only automatically on a schedule',
        'Via a command-line exec-plugin statement, or via a configured Action Button in the Workspace',
        'Only by editing the database directly',
        'Only through a REST API',
      ],
      answer: 1,
      explanation: 'The solver can be invoked two ways: a command-line `exec plugin instance SupplyChainSolver ... arguments {([Material Constrained], ...), ([Capacity Constrained], ...), ([Plan Type], ...)}`, or a configured Action Button in the Workspace (success is confirmed via the bell icon).',
    },
    {
      q: 'What is an INCREMENTAL_PLAN (net-change) run used for?',
      options: [
        'Rebuilding the entire plan from scratch every time',
        'Handling exceptions (e.g. a rush order) on top of the existing plan while minimizing impact on existing commitments',
        'Deleting all plan outputs',
        'Exporting data with no planning',
      ],
      answer: 1,
      explanation: 'The basic rule of incremental (net-change) planning is to handle exceptions while minimizing the impact on existing commitments — e.g. expediting a last-minute rush order on top of the existing plan. Plan Type is set to INCREMENTAL_PLAN; FULL_PLAN instead rebuilds the whole plan.',
    },
    {
      q: 'Which exec arguments make a run a "fully constrained" plan?',
      options: [
        'Plan Type = Delete_Plan',
        '[Material Constrained] = "true" AND [Capacity Constrained] = "true"',
        'Only [Capacity Constrained] = "true"',
        'Persist Mode = Persist',
      ],
      answer: 1,
      explanation: 'A fully constrained plan sets both [Material Constrained]="true" and [Capacity Constrained]="true". Setting neither gives an unconstrained plan; setting one gives a material- or capacity-constrained plan.',
    },
  ],
  'why-planning': [
    {
      q: 'Why can’t a supply chain simply produce each order the instant it is placed?',
      options: [
        'Because customers prefer to wait',
        'Because making, moving, or buying takes time (lead time) AND a resource can only make so much per period (finite capacity)',
        'Because the solver is slow',
        'Because demand is always unknown',
      ],
      answer: 1,
      explanation: 'Two physical facts force a plan: lead time (nothing is instant, so supply must start before the due date) and finite capacity (a bucket can only hold so much, and capacity expires at bucket end). Together they force work to shift earlier or later in time.',
    },
    {
      q: 'When two demands compete for the same scarce supply, what decides which one is filled first?',
      options: [
        'Whichever is larger',
        'Priority — the solver plans demands one at a time in priority order, so the higher-priority demand consumes the scarce supply first',
        'Whichever was entered first',
        'They are always split 50/50',
      ],
      answer: 1,
      explanation: 'The solver is order-by-order: it plans the higher-priority demand first, which consumes the Just-In-Time supply, so a lower-priority demand may be forced to build ahead, build late, or go short. The outcome is order-dependent.',
    },
    {
      q: 'In an unconstrained plan, where is a demand’s supply placed?',
      options: [
        'Spread evenly across all buckets',
        'All Just-In-Time on the demand’s own due date — the resource is treated as infinite',
        'Always built late',
        'Only after safety stock is met',
      ],
      answer: 1,
      explanation: 'Unconstrained treats capacity as infinite, so every demand is built Just-In-Time on its due date, limited only by lead time. It shows the pure demand signal — the baseline a constrained plan is measured against.',
    },
  ],
  'planning-language': [
    {
      q: 'What is the formula for a net requirement?',
      options: [
        'demand + on-hand − safety stock',
        'max(0, demand − on-hand + safety stock)',
        'demand × safety stock',
        'on-hand − demand',
      ],
      answer: 1,
      explanation: 'Net requirement = max(0, demand − on-hand + safety stock): the quantity the solver must still create after using existing stock. The max(0, …) means if on-hand already covers demand, nothing new is created.',
    },
    {
      q: 'Why does the solver plan backward from the due date rather than forward from today?',
      options: [
        'To save memory',
        'So that supply arrives Just-In-Time — it subtracts the lead-time offset at each hop up the chain to find start dates',
        'Because forward planning is not supported',
        'To ignore lead time',
      ],
      answer: 1,
      explanation: 'Planning backward applies the lead-time offset (stepping back over working days) at each hop — customer → DC → plant → supplier — so the supply arrives exactly when it is due.',
    },
    {
      q: 'What is "pegging"?',
      options: [
        'A way to fix prices',
        'The traceable link from a demand back to the exact supply that filled it',
        'A type of safety stock',
        'The order in which demands are sorted',
      ],
      answer: 1,
      explanation: 'Pegging is the audit trail of the plan: it records which supply (and the material and capacity behind it) was used to meet which demand — BOM says what it’s made of, routing says how, pegging says which supply met which demand.',
    },
  ],
  'lot-based': [
    {
      q: 'Lots L-241 (recv W1, exp W9), L-255 (recv W2, exp W6) and L-262 (recv W3, exp W11) are on hand. Under FEFO, which lot does the solver consume first?',
      options: ['L-241 — it was received first', 'L-262 — it has the most life left', 'L-255 — it expires soonest', 'Whichever lot is largest'],
      answer: 2,
      explanation: 'FEFO (First-Expiry-First-Out) ranks lots by expiry, so L-255 (exp W6) goes first. FIFO would take L-241, the earliest receipt. FEFO ≠ FIFO: a newer lot can expire sooner.',
    },
    {
      q: 'In lot-based planning, what does a demand peg to?',
      options: ['Specific, identity-bearing lots — lot-to-lot pegging', 'An anonymous, averaged quantity pool at the node', 'Only the newest production run', 'Only safety stock'],
      answer: 0,
      explanation: 'Supply is tracked as discrete lots, each with its own number, receipt date, expiry and attributes. The solver consumes whole-or-part of named lots and never averages them into a pool.',
    },
    {
      q: 'A recall must scope "every shipment that touched raw lot R-205." Which genealogy direction answers that?',
      options: ['Backward traceability', 'Forward traceability', 'FIFO selection', 'Attribute matching'],
      answer: 1,
      explanation: 'Forward traceability follows pegs up from a raw or component lot to every finished lot and customer order it reached. Backward traceability goes down from a finished lot to its root supplier lots (quality root cause).',
    },
  ],
  'supply-code': [
    {
      q: 'Demand D-X needs 60 and carries supply code CONTRACT. The node holds CONTRACT = 40 and FREE = 50. With strict matching (no Mix & Match), what happens?',
      options: ['D-X takes 40 CONTRACT + 20 FREE and is filled', 'D-X takes 60 FREE', 'D-X waits for the next CONTRACT receipt and is never short', 'D-X pegs 40 from CONTRACT and is 20 short, even though FREE is sitting there'],
      answer: 3,
      explanation: 'By default a demand can peg only to supply with its exact code. A code mismatch is a short; the solver will not quietly borrow across codes.',
    },
    {
      q: 'Same case, but Mix & Match is configured for D-X as CONTRACT → FREE. What does the solver do?',
      options: ['Takes all 40 CONTRACT first, then 20 from FREE, leaving FREE = 30', 'Splits evenly, 30 from each pool', 'Takes 60 from FREE because it is larger', 'Still shorts 20, because Mix & Match only applies to lots'],
      answer: 0,
      explanation: 'Mix & Match walks a ranked list of acceptable codes best-first: it exhausts the preferred code, and only the shortfall spills to the next code down.',
    },
    {
      q: 'How does supply-code eligibility interact with normal priority / FIFO / FEFO selection?',
      options: ['It replaces them entirely', 'It is a filter applied first; normal ranking then runs on the code-eligible supply', 'It is applied only after pegging, as a validation', 'It only affects safety-stock calculations'],
      answer: 1,
      explanation: 'Step 1 keeps only supply whose code the demand may use. Step 2 applies the usual priority, FIFO/FEFO and lot-selection rules within that pool. Step 3 pegs, or shorts with a code-related reason.',
    },
  ],
  'shelf-life': [
    {
      q: 'A lot is made in W2 with shelf life 5. An order is due in W6 and the customer requires MRSL = 2. Can the lot fill it?',
      options: ['Yes — the lot is not expired at W6', 'Yes — MRSL applies only to lots in the far horizon', 'No — remaining life is 7 − 6 = 1, below the MRSL of 2', 'No — the lot expired in W5'],
      answer: 2,
      explanation: 'Expiry = made + shelf = W7. Remaining life at the due bucket is 7 − 6 = 1. That is > 0 (unexpired) but < MRSL 2, so the lot is ineligible. MRSL shrinks the usable window inward from the expiry end.',
    },
    {
      q: 'Capacity is tight, so the solver wants to build ahead for a far-future order. How does shelf life constrain that?',
      options: ['A pre-built lot must survive to the due date with at least MRSL life left, which caps how early the solver can build', 'It has no effect; build-ahead is limited only by capacity', 'It forces the solver to always build late', 'It converts the build-ahead into safety stock'],
      answer: 0,
      explanation: 'Building early is pointless if the lot would expire, or fall below MRSL, before the order is due. Shelf life therefore puts a ceiling on build-ahead.',
    },
    {
      q: 'What is class-based shelf life?',
      options: ['A shelf life that applies only to class-A items', 'A single expiry date shared by every lot in the network', 'A rule that disables FEFO for grouped items', 'One shelf-life rule defined on a material class that member items inherit, with item-level overrides still possible'],
      answer: 3,
      explanation: 'Instead of setting a value per SKU, the rule is defined once on the class, and new members inherit it. An individual item can carry its own value that overrides the class default.',
    },
  ],
  'class-based-planning': [
    {
      q: 'D1 (priority 1, needs 60) and D2 (priority 2, needs 60) share supplies S_a = 50 and S_b = 50. An old hard peg locks S_a → D2 and S_b → D1. What happens when you switch to class-based planning?',
      options: ['Both demands become fully filled', 'D1 is filled to 60 and D2 gets 40 (short 20) — the shortage moves to the lower-priority demand', 'Nothing changes; class-based planning only affects reporting', 'D2 is filled and D1 is short 20'],
      answer: 1,
      explanation: 'Pooling the supplies lets the solver re-allocate by priority. The total shortage stays 20 (reallocation creates no supply), but it moves off the priority-1 demand onto the priority-2 one.',
    },
    {
      q: 'Which statement about material reallocation is true?',
      options: ['It increases total supply', 'It removes the need for demand priorities', 'It changes who absorbs a shortage, not the total shortage', 'It applies only to WIP'],
      answer: 2,
      explanation: 'Both plans leave 20 units short in total. Reallocation concentrates the shortage on the lower-priority demand, which in a priority-driven plan is the better answer.',
    },
    {
      q: 'When would you deliberately keep a hard peg instead of going class-based?',
      options: ['For fungible make-to-stock material', 'Whenever a higher-priority demand goes short', 'Never — class-based planning is always better', 'When the commitment itself is the deliverable: make-to-order for one customer, a firm promised allocation, dedicated WIP, or regulated material that must stay auditable'],
      answer: 3,
      explanation: 'Hard pegs buy certainty and traceability to one order at the cost of flexibility. The hinge is decided material by material.',
    },
  ],
  'no-carry': [
    {
      q: 'What exact invariant does the No Inventory Hold (no-carry) flag impose on a node?',
      options: ['Ending on-hand (EOH) must be zero in every bucket', 'Beginning on-hand must equal safety stock', 'The node cannot receive supply', 'Capacity at the node is set to zero'],
      answer: 0,
      explanation: 'Inflow must equal outflow every bucket. Whatever arrives or is produced must be consumed or pushed onward in that same bucket; nothing carries forward.',
    },
    {
      q: 'W5 demand is 60 but the node can make only 40 per bucket. Normally the solver builds 20 in W3 and carries it. With no-carry on, what does it do instead?',
      options: ['Still carries 20 at the node, as an exception', 'Makes 40 in W5 and builds the remaining 20 late in W6 (or carries it at a downstream node that can hold stock)', 'Raises capacity to 60', 'Cancels the demand'],
      answer: 1,
      explanation: 'The bucket-to-bucket bridge that build-ahead rides on is gone at this node. The only moves left are build-late, or relocating the carry downstream.',
    },
    {
      q: 'Which real-world node is a typical candidate for no-carry?',
      options: ['A finished-goods DC that holds safety stock', 'A raw-material warehouse', 'A cross-dock / flow-through DC, or a molten intermediate that cannot be parked', 'A vendor-managed inventory site'],
      answer: 2,
      explanation: 'No-carry models pass-through points: cross-docks, mixing or blending points, hot or molten intermediates, and continuous-flow stages with no buffer tank.',
    },
  ],
  'yield-time-varying': [
    {
      q: 'To deliver 100 good units at 80% yield, how many units must the activity start (before rounding)?',
      options: ['80', '100', '120', '125'],
      answer: 3,
      explanation: 'Started input = required good ÷ yield = 100 ÷ 0.8 = 125, then rounded up / lot-sized. The 25 lost units are scrap.',
    },
    {
      q: 'A planner leaves the yield blank (NULL), expecting zero output. What does the solver actually do?',
      options: ['Treats it as 100% yield — no gross-up at all', 'Treats it as 0%, so the activity produces nothing', 'Raises a configuration error and skips the activity', 'Uses the average yield of the network'],
      answer: 0,
      explanation: 'A 0 or NULL yield is treated as 1 (100%). A blank yield silently means "no loss," a classic configuration gotcha. Always set the yield explicitly.',
    },
    {
      q: 'Yield ramps 70% in W1 to 95% in W5. Why might the solver shift a build from W1 to W5 when capacity and shelf life allow?',
      options: ['W5 has more demand', 'The same good output needs much less started input in the higher-yield bucket (about 143 vs 106 for 100 good)', 'Yield only applies in the first bucket', 'Lot sizes are larger in later buckets'],
      answer: 1,
      explanation: 'The solver uses the yield effective in the production bucket. Time-varying yield makes the timing a material cost, which can drive a build-ahead or build-later decision for material reasons rather than capacity.',
    },
  ],
  'co-products': [
    {
      q: 'Each run makes 60 A + 30 B + 10 C. Demands are A = 120, B = 30, C = 10. If the solver runs to satisfy A, what happens?',
      options: ['2 runs: A = 120 met, but B = 60 (30 excess) and C = 20 (10 excess)', '1 run: everything is met exactly', '2 runs: A met, while B and C are short', '4 runs, to balance all three outputs'],
      answer: 0,
      explanation: 'ceil(120 / 60) = 2 runs. The fixed ratio decides every other output, so B and C are overproduced and must be held, pushed downstream or scrapped.',
    },
    {
      q: 'Same ratios, but the run count is driven by B (1 run). What is the result?',
      options: ['All demands met', 'A is overproduced', 'A = 60, short 60; B and C are met', 'C is short 10'],
      answer: 2,
      explanation: 'One run gives 60 A + 30 B + 10 C. B and C are met but A is short 60. When demands do not match the ratio, some output always loses.',
    },
    {
      q: 'What distinguishes a by-product from a co-product?',
      options: ['A by-product comes from a different activity', 'A by-product has no ratio', 'They are identical terms', 'A by-product is a low-value joint output, sometimes with no demand or a disposal cost; a co-product is a genuinely demanded joint output of real value'],
      answer: 3,
      explanation: 'All three (primary, co-product, by-product) come out of the same joint run. Overproducing a by-product is doubly bad, because you may have to pay to remove it.',
    },
  ],
  'multi-step-routing': [
    {
      q: 'How does the solver time-phase a multi-step routing against a due date?',
      options: ['It schedules forward from today, operation by operation', 'It offsets the chain backward from the due date, so total manufacturing lead time is the sum of the per-operation lead times', 'It schedules every operation in the due bucket', 'It uses only the longest operation’s lead time'],
      answer: 1,
      explanation: 'The last operation must finish by the due date; each earlier op must finish when the next starts. Walking back gives the raw start bucket.',
    },
    {
      q: 'One operation in a routing has much less capacity than the others. What effect does adding capacity at a non-bottleneck operation have?',
      options: ['Nothing, until the bottleneck is relieved — the tightest operation gates the whole routing’s rate', 'It proportionally increases throughput', 'It removes the need for build-ahead', 'It shortens the total lead time'],
      answer: 0,
      explanation: 'Constraints live at the operations. Demand above the bottleneck’s capacity spills to build-ahead or build-late, regardless of slack elsewhere.',
    },
    {
      q: 'WIP is sitting at a mid-routing operation. With WIP support, what does the solver plan for a demand pegged to it?',
      options: ['A full fresh start at the first operation', 'Nothing, because WIP is ignored until it completes', 'Only the remaining downstream operations, consuming the WIP ahead of fresh starts', 'A re-run of the completed operations for quality'],
      answer: 2,
      explanation: 'WIP enters at its current step and flows forward only. It is the supply closest to done, so it is used first, and only the genuine shortfall triggers a fresh start.',
    },
  ],
  'special-models': [
    {
      q: 'An order is due in W7 with a 3-working-day lead time, and W5 is a shipping holiday. Where does the lead-time offset land the start?',
      options: ['W4 — holidays are ignored', 'W5', 'W6', 'W3 — the offset counts working days only, so skipping the holiday pushes the start earlier'],
      answer: 3,
      explanation: 'Stepping back 3 working days from W7 skips the non-working W5, landing in W3 rather than W4. Shipping holidays also block transport in those buckets.',
    },
    {
      q: 'A receipt of 50 is in quarantine awaiting QC. What does modelling it as a soft quarantine (rather than a hard block) allow?',
      options: ['The stock is ignored entirely', 'The solver can reach for the held stock late or conditionally under pressure, instead of leaving a demand short while usable stock sits on site', 'The stock is released immediately with no delay', 'The stock is scrapped'],
      answer: 1,
      explanation: 'Soft ≠ ignored: a soft quarantine still delays availability but is relaxable. A hard block can never be touched until a release event lands.',
    },
    {
      q: 'An operation can run on LINE_A (primary, capacity 60) or LINE_B (alternate). With alternate-resource consolidation, how is a 90-unit need placed?',
      options: ['Fill LINE_A to 60 first, then spill the remaining 30 onto LINE_B', 'Split 45 / 45 for balance', 'Put all 90 on LINE_B', 'Short 30 units, because alternates are disabled'],
      answer: 0,
      explanation: 'Consolidation prefers to pack one resource before opening the next, which means fewer resources touched and fewer changeovers. It trades flexibility for less fragmentation.',
    },
  ],
  'optimization': [
    {
      q: 'After the priority greedy pass, D3 is short 20, and 20 units of idle WIP exist. What does the next pass do before building any new supply?',
      options: ['Re-pegs D1 to cover D3', 'Raises D3’s priority', 'Sweeps the existing WIP (and on-hand / in-transit) into the open demand, closing D3 to 30/30', 'Creates a new production order for 20'],
      answer: 2,
      explanation: 'Sweep before build: supply that already exists is cheaper and already in the pipeline, so new supply is the last resort.',
    },
    {
      q: 'Every demand is filled. What does the material reallocation pass still change?',
      options: ['The fill rate', 'The demand priority order', 'The demand quantities', 'Which source delivers a peg — swapping to cheaper equal-fill alternatives so the objective score drops while fill is unchanged'],
      answer: 3,
      explanation: 'Full fill ≠ cheapest fill. Reallocation re-pegs, e.g. moving D2 from an expensive source to a cheaper one, without lowering fill.',
    },
    {
      q: 'Why can a later pass never break a peg already given to a higher-priority demand?',
      options: ['Demand priority is a guard-rail: every improving move is checked against priority, so a lower-priority order cannot displace a higher one even if the cost would drop', 'Pegs are immutable once written to the database', 'Later passes run on a different network', 'The objective score forbids any changes'],
      answer: 0,
      explanation: 'Each pass is monotonically non-worsening: fill never drops, higher-priority pegs never break, and the objective never rises. That is what makes running multipass to convergence safe.',
    },
  ],
  'performance': [
    {
      q: 'A 90-day horizon in flat daily buckets is 90 buckets. Telescopic buckets use 14 daily + 10 weekly + 3 monthly. Roughly how much smaller is the model?',
      options: ['About 1.5× (60 buckets)', 'About 3.3× (27 buckets), with the near term untouched', 'About 10× (9 buckets)', 'No change — the bucket count is the same'],
      answer: 1,
      explanation: 'Compute roughly tracks bucket count. The far horizon collapses into a few wide buckets, while the committed near term keeps day-level precision.',
    },
    {
      q: 'Two product families share one machine. What does that do to segmentation and parallelism?',
      options: ['Nothing — they still solve on separate lanes', 'It doubles the parallelism', 'The shared resource makes the demands compete, so that slice must be resolved serially in a consistent priority order', 'It removes the need for priorities'],
      answer: 2,
      explanation: 'Only truly independent sub-networks (no shared supply, capacity or peg) solve in parallel. A shared component or machine stitches them back into one problem.',
    },
    {
      q: 'What is the trade-off of memoization in the solver?',
      options: ['It trades memory for recomputation, and pays off only when identical subproblems genuinely repeat with stable inputs', 'It lowers plan quality', 'It forces monthly buckets', 'It disables pegging'],
      answer: 0,
      explanation: 'Identical subproblems (a BOM explosion, a lead-time offset, a peg) are computed once, cached and reused. It is the classic space-for-time trade.',
    },
  ],
  'config-ui': [
    {
      q: 'What defines a solver instance?',
      options: ['A forked copy of the solver algorithm', 'A separate engine binary per business unit', 'A named configuration that binds Inputs, Parameters / flags and Outputs to the one engine', 'A database snapshot'],
      answer: 2,
      explanation: 'There is one engine but many instances. Configuring a solver is wiring, not editing the algorithm, which is why two instances over the same network can produce very different plans.',
    },
    {
      q: 'You turn on the RCA output flag. What changes in the run?',
      options: ['Only the colour of the output report', 'The engine does root-cause bookkeeping and emits an entire extra RCA output table that is otherwise never produced', 'Demand priorities are recalculated', 'The horizon doubles'],
      answer: 1,
      explanation: 'Flags re-route data flow. RCA adds an output; shelf-life or lot-based pulls in an extra input (expiry / lot attributes) and changes how pegging is computed.',
    },
    {
      q: 'A nightly short-horizon replenishment run and a weekly long-horizon strategic run are needed. How is that modelled?',
      options: ['Two forks of the solver code', 'One instance whose horizon is toggled manually', 'Impossible — the SCS supports one horizon', 'Two instances of the same engine with different wiring (inputs, parameters, outputs)'],
      answer: 3,
      explanation: 'Instances, not forks: different behaviour comes from creating another instance with different configuration.',
    },
  ],
  'deployment': [
    {
      q: 'In a Remote SCS deployment, what changes compared with an in-process solve?',
      options: ['Only where the engine executes — across a call boundary on dedicated compute; the inputs, parameters and plan are the same', 'The algorithm becomes an LP optimizer', 'Pegging is disabled', 'The plan is approximate'],
      answer: 0,
      explanation: 'Decoupling lets heavy solves scale on their own compute without blocking the platform, and lets many solves run in parallel. The plan that comes back is identical.',
    },
    {
      q: 'Why is Retail SCS shaped differently from a manufacturing deployment?',
      options: ['Retail uses deeper BOMs', 'Retail networks are wide and shallow — huge item×store cardinality with tiny BOMs — so it leans on segmentation and telescopic buckets', 'Retail does not use demand priorities', 'Retail runs without a horizon'],
      answer: 1,
      explanation: 'The decision is how much to replenish where, and how often, not deep multi-level production. It is the same engine, tuned for breadth.',
    },
    {
      q: 'In the ML ↔ solver flow, what turns open-loop ML into a learning system?',
      options: ['Running the solver more often', 'Replacing the solver with ML', 'Feeding actuals from execution (real shipments, lead times, yields) back to retrain the models', 'Using monthly buckets'],
      answer: 2,
      explanation: 'ML forecasts demand and tunes parameters going in, and the solver stays deterministic and auditable. Actuals returning from execution close the loop.',
    },
  ],
};
