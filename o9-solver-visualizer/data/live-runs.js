// live-runs.js — which concept modules get a "See it in the engine" replay,
// on which network, and which trace events count as that page's key moments.
// Every caption describes what the engine actually does on that network;
// sim/live-runs.test.mjs checks the numbers quoted here against a real solve.
//
//   network : key of sim/networks.js
//   types   : trace event types the "Next key moment" button jumps between
//   focus   : optional demand id the charts and key moments focus on
//   view    : 'gantt' | 'inventory' | 'capacity' | 'pegging' | 'log'
//   item    : material shown when view is 'inventory'
export const LIVE_RUNS = {
  'demand-sorting': {
    network: 'worked', types: ['sort', 'demand-start'], view: 'gantt',
    caption: 'The engine’s first decision is the sort. <strong>D1</strong> (priority 1) goes first. <strong>D4</strong> and <strong>D2</strong> share priority 2, so the earlier due date wins: D4 (d3) before D2 (d9). Then D3, D5, and the safety-stock demand last.',
  },
  'obo-heuristic': {
    network: 'worked', types: ['demand-start', 'consume'], focus: 'D1', view: 'gantt',
    caption: '<strong>D1</strong> is planned to completion before anything else: it takes the 30 bikes already at the DC, the 20 frames and 50 wheels on hand, and books line time. Every later demand has to plan around what D1 left behind.',
  },
  'three-phases': {
    network: 'worked', types: ['phase', 'capacity-limit'], focus: 'D2', view: 'gantt',
    caption: 'D2’s JIT path needs LINE-1 on d6, which D1 has mostly used: only <strong>10</strong> units fit. The <strong>Build-Ahead</strong> phase then plans the other 30 to arrive a day early (d8) and carries them. Play on to D3 to see <strong>Build-Late</strong> deliver its last 10 on d11.',
  },
  'sourcing-logic': {
    network: 'procurement', types: ['split', 'leadtime-fail', 'fallback'], view: 'gantt',
    caption: 'P2 nets 40 after on-hand and splits it 70/30: SUP-A 28, SUP-B 12. SUP-B’s 6-day lead time can’t make d4, but SUP-A’s 100-unit minimum lot already covers all 40, so nothing is short. For P1 the split works: <strong>SUP-A 112, SUP-B 48</strong> (raised to its 50 minimum).',
  },
  'lot-sizing': {
    network: 'procurement', types: ['size'], view: 'gantt',
    caption: 'Compare each <em>need</em> with the lot-sized <em>order</em>: SUP-A’s minimum lot turns a need of 28 into an order of <strong>100</strong>; the 72 extra is carried and used by P1. SUP-B raises 48 to its minimum of 50, leaving <strong>2</strong> as excess.',
  },
  'pegging': {
    network: 'worked', types: ['consume'], view: 'pegging',
    caption: 'Every “Use … — FIFO peg” step creates a peg. The ribbons show which supply met which demand: D1 is pegged to the 30 bikes on hand plus a 50-unit MOVE-A transfer. Supply is consumed earliest-available first (FIFO).',
  },
  'excess-cleanup': {
    network: 'worked', types: ['plan'], view: 'inventory', item: 'STEEL',
    caption: 'Steel is bought in multiples of 50 (BUY-S1) or a minimum of 40 (BUY-S2), so most purchases overshoot. Each “+N excess from lot size” step adds leftover stock: <strong>66</strong> steel remain at the end of the horizon — exactly the kind of excess a cleanup pass targets.',
  },
  'capacity': {
    network: 'manufacturing', types: ['capacity-limit'], view: 'capacity',
    caption: 'The line runs <strong>40 a day</strong>. M1 needs 50 on d7, so the order is cut to 40 and the remaining 10 is built ahead on d6. M2 then fits around it, building ahead on d6 and d5.',
  },
  'yield-time-varying': {
    network: 'manufacturing', types: ['size'], focus: 'M1', view: 'gantt',
    caption: 'MAKE-SUB has a yield of <strong>0.8</strong>: to deliver 40 good sub-assemblies it starts <strong>50</strong> (40 ÷ 0.8), and orders 100 raw material for them (2 each).',
  },
  'safety-stock': {
    network: 'distribution', types: ['demand-start'], focus: 'SS:STORE', view: 'inventory', item: 'STORE',
    caption: 'Safety stock is planned as its own demand, after the four customer orders: 10 units at the store on the last day. Its stock is held, not consumed, so the chart ends at <strong>10</strong>, on the SS line.',
  },
  'inventory': {
    network: 'worked', types: ['consume'], view: 'inventory', item: 'FG-B@DC',
    caption: 'FG-B@DC starts empty. The 30 built ahead for D2 arrive on d8 and sit in stock for a day before being consumed on d9; the last 10 arrive on d15 and stay as safety stock.',
  },
  'solver-outputs': {
    network: 'worked', types: ['plan', 'rca'], view: 'gantt',
    caption: 'Each bar is a planned order the engine writes: source, quantity, start day, end day, and the demand it serves. Pegging, projected inventory, delivery status and RCA are produced alongside these flows.',
  },
  'rca': {
    network: 'worked', types: ['capacity-limit', 'leadtime-fail', 'no-source', 'rca'], focus: 'D3', view: 'capacity',
    caption: 'D3 ends <strong>10 late</strong>. The key moments step through each failed attempt: LINE-1 has room for only 60 of 70 on d7, so the last 10 slip. The RCA row records <strong>CapacityShort at LINE-1</strong> with a suggested available date of <strong>d11</strong>.',
  },
  'debug': {
    network: 'worked', types: ['capacity-limit', 'leadtime-fail', 'no-source', 'component-short'], view: 'log',
    caption: 'Debugging a plan means reading the solver’s decisions in order. “Next key moment” jumps between failure events — each one is a constraint that stopped a quantity from being planned where it was wanted.',
  },
};
