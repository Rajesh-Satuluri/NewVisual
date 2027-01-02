# Interview question gap review (Phase C)

Every module's interview questions were compared with what the module page
teaches and with the sources (the o9 SCS wiki for Supply; the four DP course
modules and the DP Product Guide for Demand). A new question is proposed only
if it passes all of these tests:

1. It covers a concept the module or the sources teach that **no existing
   answer covers** (checked by searching every answer, not just the questions).
2. An interviewer would plausibly ask it.
3. The sources document it well enough to answer **without inventing detail**.
4. It is a different kind of question from the ones already there (for
   example a trade-off or troubleshooting question where only definitions
   exist).

Modules not listed under "Proposed" have **no gap**: their existing answers
already cover what the module teaches.

## Proposed (6)

| Module | Proposed question | Why it is needed | Source |
|---|---|---|---|
| Supply · Capacity | When the primary resource is full in the needed bucket, does the solver build ahead on it or load the alternate in the same bucket? What does Minimize Inventory Build Ahead change? | A core capacity trade-off (inventory vs using a secondary resource or vendor). No answer mentions the default behaviour or the global and node-level MIBA controls. | Wiki: Capacity (limitations; MIBA at node level), High-Level Overview |
| Supply · Safety Stock | How is a safety-stock target expressed: quantity, weeks of supply, or both? How is a WoS target turned into units? | The existing three questions cover policy, timing and sharing, but not how the target itself is defined (Inventory Plan Type, constant vs time-varying targets, QUANTITY_WOS taking the larger of the two, sequential WoS). | Wiki: Safety Stock Planning |
| Supply · Lot Size | How can lot sizing be relaxed without switching it off: Soft Lot Size vs Lot Size Fence? | Both are documented levers against excess stock from lot sizing; no answer mentions either. It is also a real trade-off question. | Wiki: Lot Based Planning (Soft Lot Size, Lot Size Fence) |
| Supply · Special Cases | How does SCS model product substitution and hard vs soft transition, and how are component alternates defined? | A large wiki topic (Product and Component: Transition & Substitution) with no question or answer anywhere in the tool. | Wiki: Product and Component: Transition & Substitution |
| Supply · Debug a Plan | A high-priority demand comes out short. How do you troubleshoot it? | Supply has no troubleshooting question; the wiki's Debug page gives a documented approach (check material and capacity, material reallocation flags, traces). | Wiki: Debug; tool outputs (Delivery Plan, RCA, pegging) |
| Demand · ML for Forecasting | What is the difference between supervised and unsupervised learning, and where does each fit in demand planning? | Listed as a module topic and taught on the page; no answer covers it. A standard ML-basics interview question. | Course Mod 3 (supervised and unsupervised workflows) |

## Considered and rejected

| Candidate | Why it was rejected |
|---|---|
| Demand · product transition and discontinuation | The Product Guide names these capabilities only as contents headings; an answer would have to invent o9 behaviour. |
| Demand · market opportunity assessment and top-line growth | Covered only briefly in Mod 1 at a marketing level; low value in a demand planning interview. |
| Demand · perishables / newsvendor | Not in the sources (it is labelled general practice on the page). |
| Demand · Croston's method | General practice, not from the sources; intermittent demand is already covered by the segmentation, accuracy and objective-function questions. |
| Demand · regression p-values and confidence intervals | Already covered by the "Walk me through this regression table" answer. |
| Supply · Consumption Edge Offset | Documented, but a parameter detail; the lead-time and effectivity questions cover the concept an interviewer would ask about. |
| Supply · BOM Component Effectiveness | Close to activity effectivity (already covered) and to component transition (covered by the new substitution question). |
| Supply · RCA scope parameters (RCA Ask by Date, Exclude Demands from RCA) | Parameter-level detail; the three RCA answers already cover what RCA is, its problem types and flavours. |
| Supply · "output changed after porting" | Documented on the Debug page, but narrower than the short-demand troubleshooting question; left out to avoid two overlapping troubleshooting questions. |
