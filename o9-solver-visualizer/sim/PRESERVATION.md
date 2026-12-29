# SCS Mini-Engine — Honesty Ledger (PRESERVATION.md)

Kafka-convention preservation doc. The engine is a **teaching simulation of the
documented o9 Supply Chain Solver model** — not o9's actual solver binary. This
ledger states exactly what is real, simplified, illustrative, or out of scope, so
the tool never fakes depth. It is updated every iteration (never trimmed).

## Real-vs-simulated ledger

| Capability | This build | Note |
|---|---|---|
| Demand sort, OBO loop, JIT → Build-Ahead → Build-Late, FIFO consumption, net requirement, lot size (min/mult/max), yield, lead-time offset over a working calendar, sourcing split + priority fallback, BOM explosion with rollback, resource capacity, multi-level FIFO pegging, RCA (MaterialShort / CapacityShort / LeadTimePlanBeforeCurrent) | **Implemented** in `ScsSolver.solve()` | Verified with `node --test` against hand-worked plans (`sim/solver.test.mjs`). Every decision is logged to `plan.trace`. |
| Safety stock | **Implemented (simplified)** | One SS demand per node at horizon end, planned after customer demand, or by `ssPriority` when `ssInterleave` is on. No per-bucket SS profile, no HSS / SS bands. |
| Capacity | **Implemented (simplified)** | One capacity number per resource per day, consumed in the activity's start bucket. No capacity bands, no multi-bucket spreading. |
| Objective Rank List | **Fixed default** | Behaves as the default `Band, Lot, ActivityMarker, Late`: lot sizes and capacity are never broken; lateness is the first thing given up (within the Build-Late Limit). Not configurable. |
| Excess | **Reported** | Supply left after all demands is listed in `plan.excess`; no excess-cleanup pass reshapes it. |
| No-carry, storage constraints, shelf life, co-products, supply codes, alternate resources | **Not executed** | Taught in their modules with their own illustrative canvases. |
| Multipass phase reordering, telescopic buckets, memoization | **Simulated / illustrative** | Shown as concepts, not executed. |
| o9's actual solver binary, GraphCube server, raw tenant data | **Out of scope** | All network data in `sim/networks.js` is illustrative; no tenant data is embedded. |

## Determinism contract

Same `network` + `config` + `seed` ⇒ **byte-identical** `snapshot()`
(`assert.deepEqual(build(), build())`). The RNG is seeded `mulberry32`; `reset()`
rebuilds it so replays reproduce exactly.

## Plan output (simplified teaching grain)

The real solver writes `Out_Fact_*` measures at full dimensional grain. The
mini-engine keeps the same *ideas* at a teaching grain:

- **flow** — planned orders: `{ source, type: make|move|buy, item, qty, out, startDay, endDay, resource, demand, phase }`.
- **pegging** — FIFO supply → demand links at every BOM level:
  `{ demand, depth, item, supplyId, supplyType, supplyDay, needDay, qty }`.
- **inventory** — projected on-hand per item per working day: `{ boh, receipts, consumed, eoh, ss }`.
  (The real model's 10 inventory-status buckets are taught in the Inventory module, not simulated.)
- **delivery** — per demand: on-time / late / short and qty-weighted late days.
- **rca** — `{ problemType, at, day, suggestedDate, causes[] }` for every late or short demand.
- **capacity**, **excess**, **trace**, **meta.kpi**.

## Build status

- **Scaffold:** pure helpers (`netRequirement`, `roundToLot`, `sortDemands`,
  `offsetByLeadTime`, `mulberry32`) implemented + tested.
- **Phase 1 (this build):** `ScsSolver.solve()` implemented with an event
  trace; four illustrative networks (`worked`, `distribution`,
  `manufacturing`, `procurement`) with reference checks; 13 pipeline tests.
