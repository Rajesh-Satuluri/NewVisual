# Playbook: redrafting interview answers to a reference standard

How the o9 Supply and Demand interview answers (311 of them) were redrafted,
using the owner's edited Kafka Study Hub answers as the reference, written so
the same approach can be applied to another tool. The tool-specific rules for
this tool are in `IQ-STANDARD.md`; this file is the portable version.

---

## 1. The idea in one paragraph

Don't define "depth" as length. Take the answers you already consider good
(here, 158 Kafka answers the owner had edited), work out **what they do**
structurally, write that down as a short standard, prove it on two sample
modules, then rewrite everything to it group by group. Every answer is checked
against its source material so it stays correct, a script checks the structure
so it can't drift, and new questions are added only where a real gap exists.

---

## 2. Phases

| Phase | What happens | Gate |
|---|---|---|
| **0 · Measure** | Compare the reference answers with the target answers: median length, questions per module, and which building blocks each uses (bold lead, labelled bullets, examples, trade-offs, tables, takeaway). Use the *edited* reference, not the original: here the edits made Kafka ~3× deeper, which changed the whole conclusion. | — |
| **1 · Standard + samples** | Write the standard (section 3). Rewrite 2 sample modules, one per side, all their questions. | **Owner approves the samples** |
| **A · Rewrite side 1** | Rewrite every answer, one curriculum group per step, deploy per step. | Checks pass per step |
| **B · Rewrite side 2** | Same. Cross-module questions last, since they reuse module examples. | Checks pass per step |
| **C · Gap review** | Only *after* the rewrites (deeper answers often cover what a new question would have added). Produce a list of proposed questions with reasons; most modules should get "none". | **Owner approves the list** |
| **D · Add approved questions** | Write only the approved ones, same standard. | Checks pass |
| **E · Difficulty + lock-in** | Rate each question individually; make the structure check blocking in CI; full final check. | Checks pass |
| **Extra · Must learn** | Tag the ~30% most likely to be asked; badge + filter. | — |

---

## 3. The answer standard (what the reference answers do)

1. **Direct answer first.** One or two bold sentences that answer the question
   outright. An interviewer who stops reading here still got the answer.
2. **The essence as labelled points.** `Term: what it does and why`. Only the
   points an interviewer expects. No filler bullets.
3. **Sections only where they add something**, as bold one-line headings:
   *How it works · Example · Why does this matter? · Key differences ·
   Advantages / Disadvantages · When to use it · What is the trade-off?*
   A definition question does not get a trade-off section; a design question does.
4. **Trade-offs only where a real choice exists:** what you gain, what it
   costs, when the balance flips. Never invented to complete the template.
5. **Tables for comparisons.** Formulas and worked numbers where the reference
   used code/config.
6. **Careful wording:** "typically", "depends on configuration" instead of
   hard absolutes ("6× faster").
7. **Close** with a `Key takeaway:` line where it helps, plus a one-line tip
   (the sentence to say out loud).

**No word target.** An answer is as long as its content needs. If a section
would be padding, leave it out.

### Skeleton (HTML, as stored in the banks)

```html
<p><strong>Direct one-or-two sentence answer.</strong></p>
<ul>
  <li><strong>Term A:</strong> what it does and why it matters.</li>
  <li><strong>Term B:</strong> what it does and why it matters.</li>
</ul>
<p><strong>How it works:</strong></p>
<ol><li>Step…</li><li>Step…</li></ol>
<p><strong>Example:</strong> a worked case with real numbers from the tool.</p>
<table>…comparison, only if comparing…</table>
<p><strong>What is the trade-off?</strong> only if a real choice exists.</p>
<p><strong>Key takeaway:</strong> one line.</p>
```
`tip`: one line to say out loud.

---

## 4. Accuracy rules (the part that matters most)

- **Every claim traces to a source:** the module's own teaching content, the
  source documents (wiki / PDFs / guides), or the tool's engine. If it can't
  be traced, cut it or label it *general practice, not from the source*.
- **Examples come from the tool itself** (its worked network, data series,
  engine output), not invented scenarios. Then write a **test that recomputes
  every quoted number**, so a later engine change that makes an answer stale
  fails the build.
- **Paraphrase, never copy** the source documents verbatim.
- **Features the source only names** are described at that level, with no
  invented screens or parameters.
- **If the question's premise isn't in the source, replace the question**
  rather than answering it with guesses. (Here 37 Supply questions were
  reworded or replaced for this reason.)
- **Re-check old answers, don't just restyle them.** The rewrite found real
  errors: features described backwards, invented examples, vague survey
  claims instead of the actual figure, rules contradicted by the tool's own data.
- **Spot-check distinctive claims** in each group against the source after
  writing (here 47 sampled claims in the first groups), and remove your own
  inferences presented as fact.

---

## 5. Adding questions (gap review)

A new question must pass **all** of these:

1. It covers something **no existing answer** covers (search the answers, not
   just the question titles).
2. An interviewer would **plausibly ask** it.
3. It is **not a rewording** of an existing question.
4. It is **answerable from the sources** without guessing.

Write the result down (proposed questions with reasons, plus the rejected
candidates and why), and get approval before writing any. Here: 85 modules
reviewed → 6 questions added, 79 modules "none".

---

## 6. Difficulty rubric (per question, not per module)

- **Easy:** define or recall one concept.
- **Medium:** explain how something works, compare two options, or work a
  standard example.
- **Hard:** a scenario or troubleshooting question, a trade-off / design
  judgement, or interactions and edge cases (precedence, overrides, gotchas).

Store ratings in one file (one letter per question per module) and test that
each module has exactly one rating per question, so adding a question forces a
re-rating.

## 7. Must learn tag

Tag a question when it is a **core concept** a module rests on, a **classic
scenario** interviewers repeat, or a **hand-off** between areas, and it is not
a niche configuration detail. Keep it to ~3 in 10. Say openly that it is a
judgement, not measured interview data. Store positions in one file; test
that every tag points at a real question.

---

## 8. Checks that keep it from drifting

| Check | What it enforces |
|---|---|
| Structure script (blocking in CI) | Bold lead first; ≥2 labelled points **or** a table; no long verbatim quotes; each module has at least one *Example*. Structure only, never length. |
| Number tests | Every number in an answer matches the engine. |
| Rating / tag tests | One rating per question; every tag is a real question. |
| Browser checks | Q&A page filters, badges, open/close, module tabs, dark/light, phone. |
| Live check after deploy | Deployed files match the repo; the same browser checks on the live site. |

Test the structure check by breaking an answer on purpose and confirming it fails.

---

## 9. Per-answer checklist

- [ ] First paragraph answers the question in bold.
- [ ] Labelled points carry the essence; nothing is there just to fill space.
- [ ] Sections used only where they add something.
- [ ] Trade-off present only if a real choice exists.
- [ ] At least one worked example in the module, with the tool's own numbers.
- [ ] Every claim traceable to the source or engine; general practice labelled.
- [ ] Paraphrased, not quoted.
- [ ] Hedged where the behaviour depends on configuration.
- [ ] Key takeaway + one-line tip.
- [ ] Numbers covered by a test.

---

## 10. Lessons from this run

- **Measure against the reference as the learner sees it.** The first
  comparison used the original Kafka answers and wrongly concluded the gap was
  small; the owner's browser edits showed the real target.
- **Samples first.** Two approved modules settled tone and sections before
  ~300 answers were written.
- **One group per step, deployed per step,** keeps each change reviewable.
- **Keep user edits safe.** Rewrites change the stored answers; answers the
  user edited in the browser keep the user's version until they reset them.
- **The teaching pages can carry the same errors** the answers had. Fixing
  answers doesn't fix pages; list those separately.
