// ─────────────────────────────────────────────────────────────────────────────
// Canonical networks  (sim/networks.js)
//
// The teaching networks the SCS Mini-Engine runs on. All quantities, items and
// lead times are ILLUSTRATIVE — small, hand-tuned numbers chosen so each
// network shows a specific solver behaviour. No tenant data is used.
//
//   • worked        — the shared worked example used across the curriculum:
//                     2 finished goods, a subassembly, a 2-level BOM, two
//                     suppliers with a split, shared capacity, and a DC.
//                     Tuned so the plan shows on-time, build-ahead, late and
//                     short demands with three different RCA problem types.
//   • distribution  — Supplier → DC-National → DC-Regional → Store
//   • manufacturing — a 2-level BOM with a capacity-constrained line
//   • procurement   — one material, two suppliers, split %, different lead
//                     times and MOQs
//
// Shape (see the contract at the top of ScsSolver in scs-engine.js):
//   nodes = materials, lanes = sources (make / move / buy), resources,
//   demands, calendar (working days), config { bal, bll, ssInterleave }.
// ─────────────────────────────────────────────────────────────────────────────

const days = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export const WORKED = {
  id: 'worked',
  title: 'Worked Example · Two Bikes, One Plant',
  item: 'FG-A',
  calendar: days(1, 15),
  nodes: [
    { id: 'FG-A@DC', label: 'Bike A · DC', boh: 30 },
    { id: 'FG-B@DC', label: 'Bike B · DC', boh: 0, ss: 10 },
    { id: 'FG-A@PL', label: 'Bike A · Plant', boh: 0 },
    { id: 'FG-B@PL', label: 'Bike B · Plant', boh: 0 },
    { id: 'FRAME', label: 'Frame (sub-assembly)', boh: 20 },
    { id: 'STEEL', label: 'Steel tube (bought)', boh: 0 },
    { id: 'WHEEL', label: 'Wheel set (allocated)', boh: 100, receipts: [{ day: 7, qty: 40, id: 'PO-77' }] },
  ],
  lanes: [
    { id: 'MOVE-A', type: 'move', output: 'FG-A@DC', inputs: [{ item: 'FG-A@PL', qtyPer: 1 }], leadTime: 2, lot: { mult: 10 } },
    { id: 'MOVE-B', type: 'move', output: 'FG-B@DC', inputs: [{ item: 'FG-B@PL', qtyPer: 1 }], leadTime: 2, lot: { mult: 10 } },
    { id: 'ASSY-A', type: 'make', output: 'FG-A@PL', inputs: [{ item: 'FRAME', qtyPer: 1 }, { item: 'WHEEL', qtyPer: 1 }], leadTime: 1, resource: 'LINE-1', capPer: 1, lot: { min: 20, mult: 10 } },
    { id: 'ASSY-B', type: 'make', output: 'FG-B@PL', inputs: [{ item: 'FRAME', qtyPer: 1 }], leadTime: 1, resource: 'LINE-1', capPer: 1, lot: { mult: 10 } },
    { id: 'WELD-F', type: 'make', output: 'FRAME', inputs: [{ item: 'STEEL', qtyPer: 2 }], leadTime: 2, resource: 'WELD', capPer: 1, yield: 0.9 },
    { id: 'BUY-S1', type: 'buy', output: 'STEEL', inputs: [], leadTime: 2, split: 0.6, priority: 1, lot: { mult: 50 } },
    { id: 'BUY-S2', type: 'buy', output: 'STEEL', inputs: [], leadTime: 4, split: 0.4, priority: 2, lot: { min: 40 } },
  ],
  resources: [
    { id: 'LINE-1', label: 'Assembly line', capacity: 60 },
    { id: 'WELD', label: 'Weld cell', capacity: 80 },
  ],
  demands: [
    { id: 'D1', item: 'FG-A@DC', qty: 80, dueDay: 9, priority: 1, label: 'Key account order' },
    { id: 'D2', item: 'FG-B@DC', qty: 40, dueDay: 9, priority: 2, label: 'Dealer order' },
    { id: 'D3', item: 'FG-A@DC', qty: 70, dueDay: 10, priority: 3, label: 'Web forecast' },
    { id: 'D4', item: 'FG-B@DC', qty: 30, dueDay: 3, priority: 2, label: 'Rush order' },
    { id: 'D5', item: 'FG-A@DC', qty: 60, dueDay: 12, priority: 4, label: 'Promo forecast' },
  ],
  config: { bal: 2, bll: 3 },
};

export const DISTRIBUTION = {
  id: 'distribution',
  title: 'Distribution Lane · Supplier → Store',
  item: 'ITEM-1',
  calendar: days(1, 14),
  nodes: [
    { id: 'NAT', label: 'DC-National', boh: 120 },
    { id: 'REG', label: 'DC-Regional', boh: 40 },
    { id: 'STORE', label: 'Store', boh: 15, ss: 10 },
  ],
  lanes: [
    { id: 'BUY-NAT', type: 'buy', output: 'NAT', inputs: [], leadTime: 4, lot: { mult: 100 } },
    { id: 'NAT-REG', type: 'move', output: 'REG', inputs: [{ item: 'NAT', qtyPer: 1 }], leadTime: 2, lot: { mult: 20 } },
    { id: 'REG-STORE', type: 'move', output: 'STORE', inputs: [{ item: 'REG', qtyPer: 1 }], leadTime: 1 },
  ],
  resources: [],
  demands: [
    { id: 'W1', item: 'STORE', qty: 25, dueDay: 3, priority: 1 },
    { id: 'W2', item: 'STORE', qty: 60, dueDay: 6, priority: 1 },
    { id: 'W3', item: 'STORE', qty: 90, dueDay: 10, priority: 1 },
    { id: 'W4', item: 'STORE', qty: 150, dueDay: 13, priority: 1 },
  ],
  config: { bal: 0, bll: 2 },
};

export const MANUFACTURING = {
  id: 'manufacturing',
  title: '2-Level BOM · Capacity-Constrained Line',
  item: 'FG',
  calendar: days(1, 12),
  nodes: [
    { id: 'FG', label: 'Finished good', boh: 10 },
    { id: 'SUB', label: 'Sub-assembly', boh: 0 },
    { id: 'RM', label: 'Raw material', boh: 0 },
  ],
  lanes: [
    { id: 'MAKE-FG', type: 'make', output: 'FG', inputs: [{ item: 'SUB', qtyPer: 1 }], leadTime: 1, resource: 'LINE', capPer: 1, lot: { mult: 10 } },
    { id: 'MAKE-SUB', type: 'make', output: 'SUB', inputs: [{ item: 'RM', qtyPer: 2 }], leadTime: 2, yield: 0.8 },
    { id: 'BUY-RM', type: 'buy', output: 'RM', inputs: [], leadTime: 2, lot: { mult: 25 } },
  ],
  resources: [{ id: 'LINE', label: 'Assembly line', capacity: 40 }],
  demands: [
    { id: 'M1', item: 'FG', qty: 60, dueDay: 8, priority: 1 },
    { id: 'M2', item: 'FG', qty: 50, dueDay: 8, priority: 2 },
  ],
  config: { bal: 2, bll: 1 },
};

export const PROCUREMENT = {
  id: 'procurement',
  title: 'Procurement · Alternate Source',
  item: 'RM',
  calendar: days(1, 12),
  nodes: [{ id: 'RM', label: 'Purchased part', boh: 20 }],
  lanes: [
    { id: 'SUP-A', type: 'buy', output: 'RM', inputs: [], leadTime: 3, split: 0.7, priority: 1, lot: { min: 100 } },
    { id: 'SUP-B', type: 'buy', output: 'RM', inputs: [], leadTime: 6, split: 0.3, priority: 2, lot: { min: 50 } },
  ],
  resources: [],
  demands: [
    { id: 'P1', item: 'RM', qty: 220, dueDay: 8, priority: 1 },
    { id: 'P2', item: 'RM', qty: 60, dueDay: 4, priority: 1 },
  ],
  config: { bal: 0, bll: 3 },
};

// Registry consumed by preset pickers.
export const NETWORKS = { worked: WORKED, distribution: DISTRIBUTION, manufacturing: MANUFACTURING, procurement: PROCUREMENT };

export default NETWORKS;
