// glossary.js — the term bank (exported as TERMS for the Review Center) plus a
// searchable glossary page. TERMS shape: { t:term, c:category, m:moduleId, d:definition }.
export const TERMS = [
  { t:'Supply Chain Solver (SCS)', c:'Core', m:'what-is-solver', d:'o9’s heuristic planning engine (a GraphCube server plugin) that turns demand into time-phased supply decisions by planning one demand at a time in priority order.' },
  { t:'Order-by-Order (OBO)', c:'Core', m:'obo-heuristic', d:'The solver plans each demand to completion, in sorted priority order, before moving to the next — so earlier demands consume scarce supply first.' },
  { t:'Objective Rank List (ORL)', c:'Core', m:'objective-rank-list', d:'The ordered list of soft constraints the solver relaxes last-to-first. Because planning is sequential, the ORL effectively IS the objective.' },
  { t:'Demand Fulfillment Priority', c:'Inputs', m:'demand-sorting', d:'The primary demand sort key; lower value = planned earlier. Followed by Fair-Share Priority, Due Date, Quantity, then key.' },
  { t:'JIT (Just-In-Time)', c:'Timing', m:'three-phases', d:'The preferred timing phase: plan supply to arrive exactly when the demand is due.' },
  { t:'Build-Ahead Limit (BAL)', c:'Timing', m:'three-phases', d:'How far ahead of the due date the solver may build and carry supply when JIT is infeasible.' },
  { t:'Build-Late Limit (BLL)', c:'Timing', m:'three-phases', d:'How late supply may arrive before the demand is declared short; the solver minimises lateness within this window.' },
  { t:'Net Requirement', c:'Decisions', m:'planning-language', d:'max(0, demand − on-hand + safety stock): the quantity the solver must still create or source.' },
  { t:'Lead-Time Offset', c:'Decisions', m:'three-phases', d:'Stepping backward over working days from the due date by the (multi-part) lead time to find the start/order date.' },
  { t:'Sourcing Split', c:'Decisions', m:'sourcing-logic', d:'Proportional allocation across alternate sources by split percentage, priority and effectivity.' },
  { t:'Pegging', c:'Outputs', m:'pegging', d:'The traceable link from a demand back to the specific supply that fills it, in a from→to grain.' },
  { t:'BOH / EOH', c:'Outputs', m:'inventory', d:'Beginning / Ending On-Hand across the inventory buckets, period over period.' },
  { t:'Root Cause (Problem Type)', c:'Outputs', m:'rca', d:'The reason a demand is short or late — e.g. MaterialShort, CapacityShort, LeadTimePlanBeforeCurrent, StorageConstraint — plus a suggested available date.' },
  { t:'Lot Size (Min / Mult / Max)', c:'Constraints', m:'lot-sizing', d:'Order quantity rules: raise to minimum, round up to the order multiple, cap at the maximum.' },
  // ── Foundations ──
  { t:'Global Plugin', c:'Core', m:'what-is-solver', d:'Server-side code inside the o9 GraphCube that does specialised computation hard or impossible in the rules framework. SCS ships as one (o9.GraphCube.Plugins.SupplyChainSolver).' },
  { t:'Heuristic vs. Optimal', c:'Core', m:'obo-heuristic', d:'SCS honours hard constraints and relaxes soft ones per the ORL instead of solving one global cost function — fast, predictable and explainable, but a good rule-consistent plan rather than a provably optimal one.' },
  { t:'Constrained vs. Unconstrained Plan', c:'Core', m:'why-planning', d:'An unconstrained plan treats material and capacity as unlimited (lead time, effectivity and holidays still apply); a constrained plan fits each demand into finite supply and capacity, shifting to build-ahead/late or shorting it.' },
  { t:'Backward Traversal', c:'Core', m:'sc-basics', d:'The solver starts at the demand and asks upstream nodes for the quantity needed, recursing toward the supplier until it finds supply; supply is then confirmed forward.' },
  { t:'SCOR Make / Deliver / Source', c:'Network', m:'network-types', d:'The three network types: Manufacturing (MAKE, via BOM + Routing), Distribution (DELIVER, via Bill of Distribution + Transport Mode) and Procurement (SOURCE, buy from a supplier).' },
  { t:'Bill of Materials (BOM)', c:'Network', m:'planning-language', d:'The recipe: which components, and how many, go into one unit of a parent item.' },
  { t:'Routing', c:'Network', m:'planning-language', d:'The process: the ordered operations, and the resources they use, needed to build an item.' },
  { t:'Fair-Share Priority', c:'Inputs', m:'demand-sorting', d:'The second demand sort key, used only when Demand Priority is NULL or tied. Driven by the Demand Priority Measure config property — not the primary priority.' },
  { t:'Demand Layer Measure', c:'Inputs', m:'demand-sorting', d:'The config property that drives the primary Demand Priority sort key (lower number = planned first).' },
  // ── Network & Data Model ──
  { t:'Material Node', c:'Network', m:'nodes-graphs', d:'An item at a location (Item × Location) — what exists or is needed there.' },
  { t:'Activity Node', c:'Network', m:'nodes-graphs', d:'The Activity that transforms or moves material between material nodes; the edge the solver walks between material nodes.' },
  { t:'Material Production Graph', c:'Network', m:'nodes-graphs', d:'Whether an activity produces a product at a location, with Production Qty Per and Production Priority. Lower priority = preferred; NULL = 32,767; a negative value blocks the path.' },
  { t:'Material Consumption Graph', c:'Network', m:'nodes-graphs', d:'Whether an activity consumes a product at a location, with Consumption Qty Per. Each graph edge has a Boolean Association (1 active, 0 inactive).' },
  { t:'Capacity Consumption Graph', c:'Network', m:'nodes-graphs', d:'Whether an activity node is constrained by capacity from the resource it is attached to.' },
  { t:'Composite Activity', c:'Network', m:'network-types', d:'An activity modelled as several component dimensions (e.g. BOM + Routing, or BOD + Transport Mode) so one edge carries all their properties. Optional.' },
  { t:'Plan Start / Current / End', c:'Timing', m:'planning-horizon', d:'The buckets that bound the horizon. Demands outside Start–End are ignored; demands between Start and Current are shifted to Current with RCA lead time plan before current.' },
  // ── Solver Inputs ──
  { t:'Demand Node', c:'Inputs', m:'demand-inputs', d:'The composite grain of a demand: Order × Time × (optional) Customer × material node (Item × Location) × Version. Supply planning triggers only on demand.' },
  { t:'RevisedPriority', c:'Inputs', m:'demand-inputs', d:'Overrides the static Material Production Graph priority for one demand: n < 0 blocks the activity, NULL falls back to the graph priority, n ≥ 0 replaces it.' },
  { t:'Expected Receipt (ER)', c:'Inputs', m:'inventory', d:'Inventory accruals expected to arrive on their date. Read in every bucket including Plan Current, and netted against demand before new supply is requested.' },
  { t:'WIP (Work-In-Process)', c:'Inputs', m:'wip', d:'Committed in-flight production. By default planned before demand, with the highest priority, as a hard constraint.' },
  { t:'Respect Freeze Window For WIPs', c:'Inputs', m:'wip', d:'Config flag that stops the solver producing any flows in frozen time periods to satisfy WIP.' },
  { t:'TARGET_LEVEL vs. MIN_MAX', c:'Inputs', m:'safety-stock', d:'Safety-stock policies: TARGET_LEVEL brings EOH up to the target every bucket (order-up-to); MIN_MAX replenishes S − EOH only when EOH falls below the reorder point s.' },
  { t:'Safety Stock Priority', c:'Inputs', m:'safety-stock', d:'Orders which nodes get their safety stock served: lower number = higher priority, Null = least; with none set, nodes are served downstream to upstream.' },
  { t:'Capacity Expiry', c:'Constraints', m:'capacity', d:'Unlike material, capacity cannot carry over: unused capacity expires at the end of its bucket.' },
  { t:'Overtime Bands', c:'Constraints', m:'capacity', d:'Every model can carry Regular Capacity plus a 1st and 2nd Overtime Band; by default regular capacity is consumed in all buckets before overtime is opened.' },
  { t:'Order Multiple', c:'Constraints', m:'lot-sizing', d:'The activity always produces in multiples of this number.' },
  { t:'Max Stock', c:'Constraints', m:'lot-sizing', d:'The maximum EOH allowed at a material node (Qty or WOS, the greater if both). An upper bound — the solver does not build up to it.' },
  { t:'Activity Lead Time', c:'Inputs', m:'activity-params', d:'The mandatory number of buckets an activity takes to complete.' },
  { t:'Activity Effectivity', c:'Inputs', m:'activity-params', d:'An activity is inactive before its Solver Activity Start Date and after its End Date; flows are planned only when both are active.' },
  { t:'Activity Freeze Offset', c:'Constraints', m:'activity-params', d:'Number of buckets from the current bucket within which the solver creates no fresh starts, so near-term plans stay fixed for execution.' },
  { t:'ORL Relaxation Order', c:'Core', m:'objective-rank-list', d:'The ORL (default Band, Lot, ActivityMarker, Late) is relaxed right to left: Late first, Band last. Unspecified entries are filled in the default order.' },
  // ── How It Solves ──
  { t:'Activity Priority', c:'Decisions', m:'sourcing-logic', d:'First key for sorting alternate production edges; lower number wins. Can be static, time-varying (takes precedence) or set via DemandAttributeAssociationProperties.' },
  { t:'Proportion Enabled', c:'Decisions', m:'sourcing-logic', d:'Second alternate-edge sort key: an edge with proportion turned on gets higher priority when Activity Priority ties.' },
  { t:'FIFO Pegging', c:'Outputs', m:'pegging', d:'The solver keeps FIFO across the horizon; within a bucket, ties break by assigning the lowest pegging-ID producer to the lowest pegging-ID consumer.' },
  { t:'Pegging Graphs', c:'Outputs', m:'pegging', d:'The four core pegging outputs (e.g. Material Consumption Pegging), configured on the Manufacturing tab, all with the Demand Node / Order as the To side.' },
  { t:'Excess Clean-Up', c:'Decisions', m:'excess-cleanup', d:'A planning step that resolves EOH held above the Safety-Stock target (the parameter defaults to SS).' },
  { t:'RELEASE (Excess)', c:'Decisions', m:'excess-cleanup', d:'Clean-up mode that undoes the production or input flow that created the surplus, so EOH drops back to the safety-stock target.' },
  { t:'Push No Carry Excess', c:'Decisions', m:'excess-cleanup', d:'Global flag; PUSHINVENTORY traverses upstream-to-downstream pushing end-of-horizon excess out of no-carry nodes.' },
  // ── Outputs & Diagnostics ──
  { t:'Demand Fulfilment Report', c:'Outputs', m:'solver-outputs', d:'Per Order/Demand, the Demand Fulfilment Quantity satisfied after a successful run.' },
  { t:'Delivery Plan Measures', c:'Outputs', m:'solver-outputs', d:'Total MetOnTime, Total Short and Total Late Quantity (among others): how much of each demand was on time, short or late.' },
  { t:'Flow Plans', c:'Outputs', m:'solver-outputs', d:'Aggregate flows across nodes: Material Consumption, Material Production, Capacity Consumption and Storage plans.' },
  { t:'Material / Capacity / Storage Constraint', c:'Outputs', m:'rca', d:'The three broad RCA groups. Material covers MaterialShort, LeadTimePlanBeforeCurrent, FrozenPeriod, Effectiveness, NoBuild, Holiday and others.' },
  { t:'RCA Variants', c:'Outputs', m:'rca', d:'Pegging-Based Constraint Report, Additive, OBO, Cascading, WIP and SS RCA — they differ in how supply is released and how constraints are reported.' },
  { t:'Sanity Check', c:'Ops', m:'debug', d:'Post-run validity script (Demand Supportability, Negative on Hand, Capacity Overload, Σ Pegging = Plan, BOH/ER stats). Negative on-hand, capacity overload and pegging ≠ plan must not appear.' },
  { t:'Total Plan Time', c:'Ops', m:'debug', d:'Runtime log metric from WIP planning to the end of OBO RCA, alongside WIP, Demand, RePlan, Inventory and Write times.' },
  // ── Invocation ──
  { t:'exec plugin', c:'Ops', m:'invocation', d:'Command-line invocation: exec plugin instance SupplyChainSolver for Measures {…} using scope (…) arguments {…}. Can also be run from a workspace Action Button.' },
  { t:'Material / Capacity Constrained Flags', c:'Ops', m:'invocation', d:'The two boolean arguments that set planning mode; False/False is unconstrained (MRP-style visibility).' },
  { t:'INCREMENTAL_PLAN', c:'Ops', m:'invocation', d:'Plan Type for net-change planning: keeps the previous plan and only unplans/replans the marked orders and supplies.' },
  // ── Models Supported ──
  { t:'Lot-Based Planning', c:'Models', m:'lot-based', d:'Supply tracked as discrete lots with their own number, quantity and attributes, instead of an anonymous per-bucket pool.' },
  { t:'FIFO vs. FEFO', c:'Models', m:'lot-based', d:'Lot-selection rules: FIFO consumes the earliest-received lot; FEFO consumes the lot expiring soonest, minimising write-offs.' },
  { t:'Genealogy', c:'Models', m:'lot-based', d:'The lot-to-lot pegging tree through every BOM level, giving backward and forward traceability.' },
  { t:'Supply Code', c:'Models', m:'supply-code', d:'An attribute on supply and demand that splits one material into logical pools; by default a demand pegs only to supply with the same code.' },
  { t:'Mix & Match', c:'Models', m:'supply-code', d:'A ranked list of acceptable supply codes per demand code, tried in priority order — relaxing strict matching.' },
  { t:'Shelf Life', c:'Models', m:'shelf-life', d:'Buckets a lot stays usable; expiry = production bucket + shelf life. Expired leftovers are written off, and shelf life caps how early the solver may pre-build.' },
  { t:'Min Remaining Shelf Life (MRSL)', c:'Models', m:'shelf-life', d:'A lot used for a demand must still have at least N buckets of life left at consumption — not merely be unexpired.' },
  { t:'Hard Peg', c:'Models', m:'class-based-planning', d:'A rigid committed link from a specific supply to a specific demand; the supply is unavailable to any other demand.' },
  { t:'Class-Based Planning', c:'Models', m:'class-based-planning', d:'Pools mutually substitutable supply by class so material can be reallocated to the highest-priority demand in the class.' },
  { t:'No-Carry Node', c:'Models', m:'no-carry', d:'A material node whose EOH must be zero in every bucket, so the solver cannot build ahead there.' },
  { t:'Yield', c:'Models', m:'yield-time-varying', d:'Fraction of started input that becomes good output; started input = required ÷ yield. A yield of 0 or NULL is treated as 1, and lot size takes precedence over yield.' },
  { t:'Time-Varying Yield', c:'Models', m:'yield-time-varying', d:'Yield that changes by bucket (e.g. a ramp-up); the solver uses the yield effective in the production bucket.' },
  { t:'Co-Product', c:'Models', m:'co-products', d:'A joint activity output produced in fixed ratio with others; planning for one output forces production of the rest.' },
  { t:'By-Product', c:'Models', m:'co-products', d:'A low-value joint output that comes along with the primary product rather than being planned for.' },
  { t:'Multi-Step Routing', c:'Models', m:'multi-step-routing', d:'An ordered chain of operations, each with its own resource, lead time and lot size, planned backward from the due date; one slow op caps the whole routing.' },
  { t:'Campaign', c:'Models', m:'special-models', d:'A continuous run of like products grouped so an expensive changeover is paid once over a large quantity.' },
  { t:'Quarantine Hold', c:'Models', m:'special-models', d:'Received material not yet available to peg (e.g. awaiting QC). A hard block waits for release; a soft quarantine is relaxable.' },
  // ── Optimization & Ops ──
  { t:'Solver Passes', c:'Ops', m:'optimization', d:'The plan is built in ordered passes, each improving it — e.g. a greedy priority peg, then a WIP sweep, then material reallocation.' },
  { t:'WIP Sweep', c:'Ops', m:'optimization', d:'A pass that sweeps existing supply (WIP, unconsumed on-hand, in-transit) into open demand before any new supply is built.' },
  { t:'Material Reallocation', c:'Ops', m:'optimization', d:'Swapping pegs among equal-fill alternatives to lower the objective — fill rate is unchanged, cost improves.' },
  { t:'Telescopic Buckets', c:'Ops', m:'performance', d:'Bucket widths that grow across the horizon — days near term, weeks mid term, months far term — since compute scales with bucket count.' },
  { t:'Solver Instance', c:'Ops', m:'config-ui', d:'A named configuration binding the Inputs it reads, the Parameters that control the run, and the Outputs it writes. One engine, many instances.' },
  { t:'Remote SCS', c:'Ops', m:'deployment', d:'The same engine decoupled from the platform and invoked across a call boundary on a dedicated solver service, to scale heavy solves.' },
  { t:'Retail SCS', c:'Ops', m:'deployment', d:'The engine tuned for wide, shallow networks: huge item × store cardinality, shallow BOMs, cadence-based replenishment.' },
];

const CATS = ['Core', 'Network', 'Inputs', 'Timing', 'Decisions', 'Constraints', 'Outputs', 'Models', 'Ops'];

export function mount(container) {
  container.innerHTML = `
    <div class="module-page">
      <div class="module-hero">
        <div class="module-tag">Reference</div>
        <h1 class="module-title">Glossary</h1>
        <p class="module-subtitle">The vocabulary of the Supply Chain Solver. Filter, then use the Review Center to drill the terms as flashcards.</p>
      </div>
      <div class="scroll-content">
        <input class="nav-filter" id="gl-filter" type="text" placeholder="Filter terms…" aria-label="Filter terms" style="max-width:420px;margin-bottom:16px" />
        <div id="gl-list">
          ${CATS.map(cat => {
            const items = TERMS.filter(t => t.c === cat);
            if (!items.length) return '';
            return `
              <div class="section-header"><div class="section-title">${cat}</div></div>
              <div class="info-grid gl-group">
                ${items.map(t => `
                  <div class="info-card gl-item" data-term="${t.t.toLowerCase()}">
                    <div class="info-card-title">${t.t}</div>
                    <div class="info-card-body">${t.d}</div>
                  </div>`).join('')}
              </div>`;
          }).join('')}
        </div>
      </div>
    </div>`;

  const filter = container.querySelector('#gl-filter');
  filter?.addEventListener('input', () => {
    const q = filter.value.trim().toLowerCase();
    container.querySelectorAll('.gl-group').forEach(group => {
      let any = false;
      group.querySelectorAll('.gl-item').forEach(item => {
        const match = !q || item.dataset.term.includes(q) || item.textContent.toLowerCase().includes(q);
        item.hidden = !match;
        if (match) any = true;
      });
      const header = group.previousElementSibling;
      if (header && header.classList.contains('section-header')) header.hidden = !any;
    });
  });
  return null;
}
