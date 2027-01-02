# Interview answer standard

The interview answers in this tool (each module's `IQ` export, aggregated by
`data/interview-bank.js` and `data/dp-interview-bank.js`) follow the structure
of the owner's edited Kafka Study Hub answers. Depth comes from covering the
essence well, not from length: there is **no word target**, and nothing is
added just to fill space.

## Shape of an answer

1. **Direct answer first.** The first paragraph is one or two sentences in
   bold that answer the question outright.
2. **The essence as labelled points.** `<li><strong>Term:</strong> what it
   does and why</li>` — only the points an interviewer expects; no filler.
3. **Sections only where they add something**, as bold one-line paragraphs:
   *How it works*, *Example*, *Why does this matter?*, *Key differences*,
   *Advantages / Disadvantages*, *When to use it*, *What is the trade-off?*
   A definition question does not need a trade-off; a design question does.
4. **Trade-offs only where a real choice exists:** what you gain, what it
   costs, when the balance flips. Never invented.
5. **Tables for comparisons; formulas and worked numbers** where Kafka used
   code or config.
6. **Careful wording:** "typically", "depends on the configuration" instead
   of overstated absolutes.
7. **Close** with a `Key takeaway:` line where it helps. The `tip` field stays
   the one-line thing to say out loud.

## Grounding

- **Examples use the tool's own engines** (the worked Supply network, the
  forecast series, the ML panel). Every number quoted in an answer is checked
  against the engine in `sim/iq-samples.test.mjs`, `sim/iq-supply.test.mjs`
  and `sim/dp/iq-demand.test.mjs`, so an engine change that makes an answer
  stale fails the build.
- **o9 product details stay within the source documents.** Paraphrase; do not
  quote the documents verbatim. General practice that is not from the sources
  is labelled as such.

## Questions

New questions are added only when they fill a real gap: a concept the module
teaches that no question covers, of a kind an interviewer would plausibly ask,
not a rewording of an existing question, and answerable without guessing about
o9. Weak or duplicate questions are merged or replaced rather than kept for the
count. The gap review behind the current set, including the candidates that
were rejected, is in `IQ-GAPS.md`.

## Difficulty

Every question has its own rating in `data/iq-levels.js` (one letter per
question, e / m / h), shown as the level badge and level filter on the
Interview Q&A pages:

- **Easy:** define or recall one concept; no mechanism detail needed.
- **Medium:** explain how something works, compare two options, or work a
  standard example.
- **Hard:** a scenario or troubleshooting question, a trade-off or design
  judgement, or the interaction of several features and their edge cases
  (precedence, overrides, gotchas).

A test fails if a module's rating string does not have exactly one letter per
question, so adding or removing a question forces a re-rating.

## Must learn

`data/iq-must.js` tags the questions most likely to come up in an interview,
shown as a ★ Must learn badge (on the Interview Q&A pages and in each module's
Q&A tab) and as a filter on the Interview Q&A pages. It is a judgement, not
measured interview data. A question is tagged when it is a **core concept** a
module rests on, a **classic scenario** interviewers repeat, or the
**hand-off** between demand and supply planning, and it is not a niche
configuration detail. About three in ten questions are tagged, so the list
stays short enough to revise before an interview. A test checks that every
tagged position is a real question.

## Checking

`node scripts/iq-depth-report.mjs` checks every answer against this shape and
exits with an error if any answer or module fails; CI runs it as a blocking
step (`.github/workflows/o9-check.yml`). `--all` lists every answer's result.
It checks structure only, never length, and accepts a table as the structured
part: nothing is added just to pass the check.
