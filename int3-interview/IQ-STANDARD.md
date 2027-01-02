# Int3 interview answers: the answer standard

Adapted from the Supply/Demand redraft playbook. Applied first to Module 4 (EKG framework).

## Each answer
1. **30-second answer** (`s`): one or two sentences that answer the question outright.
2. **Labelled points**: `Term: what it does and why`, only what an interviewer expects.
3. **Sections only where they add something**: How it works · Example · When to use which · What can go wrong? · What is the trade-off?
   A definition question gets no trade-off section; a choice between options does.
4. **Tables** for comparisons and for layer-by-layer traces.
5. **Examples from real material**: the catprismbatch backup (pipeline, table and param names), the DimPart / LSU_DIM_PARTS_MAIN logs, or the Configurator tutorial's own example. Made-up numbers are labelled.
6. **Careful wording**: "typically", "depends on configuration", not absolutes.
7. **Close** with `Key takeaway:` plus the 💡 tip (the sentence to say out loud).
8. The "In my project" box stays; it is edited only if a fact it relies on changes.

No word target: an answer is as long as its content needs.

## Accuracy
- Every claim traces to the EKG notes / OCR, the Int3 reference, the backup or the logs.
- Source docs are paraphrased, never copied.
- Tags: `(not in the source docs, verify)`, `(inferred from the project code, verify)`, `(general practice, not from the source docs)`, `(numbers made up to show the mechanics)`.
- If a question's premise is not in the sources, reword or replace the question.

## Checks
- `node tools/check-m4.js`: 30-second answer of 2 sentences or fewer; 2+ labelled points or a table; Key takeaway; an Example in every topic. Structure only, never length.
- Browser check of topic pages on desktop and phone, no console errors.
