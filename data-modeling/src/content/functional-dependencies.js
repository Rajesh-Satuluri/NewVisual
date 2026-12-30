/* content/functional-dependencies.js — "Functional Dependencies", as DATA.
   Same shape as the other Data Modeling lessons: each step is
   { chapter, short, title, body[], callout, changes?, metrics, scene }.
   `scene` is a view-snapshot consumed by db/functional-dependencies-scene.js.

   This is the THEORY lesson that normalization rests on: an FD X → Y says X
   determines Y, a key is just an attribute set that determines everything, and
   every normal form turns out to be one rule about which FDs are allowed. */

export const functionalDependenciesLesson = {
  id: 'functional-dependencies',
  title: 'Functional Dependencies',
  group: 'ER & Relational Design',
  summary: 'A functional dependency X → Y means X determines Y: fix the value of X and the value of Y is settled. FDs are the theory normalization rests on: a key is an attribute set that determines every other attribute, attribute closure finds every candidate key, and a minimal cover strips an FD set to its essentials.',
  minutes: 12,
  level: 'advanced',
  metrics: ['attributes', 'columns', 'constraints', 'relations'],
  legend: [],
  goals: [
    { text: 'A functional dependency X → Y means X determines Y', step: 0 },
    { text: 'A key is an attribute set that determines every attribute', step: 1 },
    { text: 'Partial and transitive dependencies are the villains of 2NF and 3NF', step: 2 },
    { text: 'Attribute closure finds the candidate keys', step: 3 },
    { text: 'Find every candidate key, then name the highest normal form', step: 4 },
    { text: 'A minimal cover: split, strip extraneous attributes, drop implied FDs', step: 5 },
    { text: 'Every normal form is a rule about which FDs are allowed', step: 6 },
    { text: 'FDs are the grammar the whole ladder is written in', step: 7 },
  ],

  check: {
    q: `R(A, B, C, D, E) with F = { AB → C, C → D, D → B, D → E }. A candidate finds the key AB, stops, and says C → D breaks 3NF because D is non-prime. What is the flaw?`,
    answer: 0,
    options: [
      { text: `AC and AD are keys too, so D is prime and C → D breaks only BCNF; D → E is the real 2NF failure.`, why: `Right. “Prime” is defined by all candidate keys. With AD a key, D is prime, and D → E makes the non-prime E depend on part of a key.` },
      { text: `C → D is fine because C is a superkey: the closure of {C} reaches every attribute.`, why: `{C}+ is {C, D, B, E}; it never reaches A, which is on no right-hand side. So C is not a superkey.` },
      { text: `There is no flaw: D is non-prime, so C → D is a transitive dependency that breaks 3NF.`, why: `This is the trap the lesson warns about. Miss the keys AC and AD and D wrongly looks non-prime.` },
      { text: `AB is not a key at all, because A also appears on the right side of an FD.`, why: `A appears on no right side, which is why it must be in every key. {A, B}+ reaches all five attributes, so AB is a key.` },
    ],
  },

  steps: [
    { // 0 — X → Y
      chapter: 'setup', short: 'X → Y',
      title: 'X determines Y',
      body: [
        `Normalization is usually taught as a checklist of "normal forms", but underneath it is one precise idea. A <span class="term">functional dependency</span>, written <code>X → Y</code>, says that <b>X determines Y</b>: any two rows that agree on <code>X</code> must also agree on <code>Y</code>. Fix the value on the left and the value on the right is settled — there is no freedom left.`,
        `In a <code>Customer</code> table, <code>customer_id → {name, email}</code>: once you know the id, the name and email are decided. The arrow is not about this one table of rows — it is a <em>rule about the data for all time</em>, a statement of how the real world works. Every later rung of the ladder is just a constraint on which arrows are allowed to exist.`,
      ],
      callout: { kind: 'insight', text: 'X → Y: rows that share X must share Y. It is a rule about every possible row, not an accident of the rows you happen to have today.' },
      aside: [
        { kind: 'practice', text: `FDs come from the domain, but tools can <em>mine</em> candidates from data — profilers in Informatica and Ataccama, or the open-source <code>Metanome</code>, scan a table and surface columns that determine others. A useful start for reverse-engineering a legacy schema's hidden rules.` },
        { kind: 'gotcha', text: `An FD holding in today's rows isn't proof of a rule — <code>zip → city</code> looks true until a zip spans two cities, and <code>name → customer_id</code> holds until two customers share a name. Mining finds candidates; only domain knowledge confirms them.` },
      ],
      metrics: { attributes: 3, columns: 3, constraints: 1, relations: 1 },
      beats: [
        { say: 'Pick a value of customer_id. That column is X, the determinant on the left of the arrow.', show: ['Customer.customer_id', 'X → Y (X determines Y)'], para: 0, fx: [{ pulse: 'Customer.customer_id' }, { tag: ['Customer.customer_id', 'X'], tone: 'info' }] },
        { say: 'Follow the arrow: that one value settles both name and email.', show: ['Customer', '→', '{ name, email }'], para: 0, fx: [{ fly: ['Customer.customer_id', '{ name, email }'], kind: 'read', label: 'id' }, { tag: ['{ name, email }', 'Y'], tone: 'info', at: 900 }] },
        { say: 'Any two rows that share a customer_id must share name and email too. Nothing is left open.', show: ['Customer.name', 'Customer.email', '{ name, email }'], para: 0, fx: [{ sweep: ['Customer.name', 'Customer.email'] }, { tag: ['{ name, email }', 'settled'], tone: 'good', at: 700 }] },
        { say: 'The arrow is a rule about every row that could ever exist, not only the rows stored today.', show: ['X → Y (X determines Y)', 'Fix customer_id'], para: 1, fx: [{ pulse: 'X → Y (X determines Y)' }] },
      ],
      scene: { view: 'fd', note: 'customer_id → {name, email} — the determinant on the left settles the attributes on the right.' },
    },
    { // 1 — KEYS ARE FDS
      chapter: 'technique', short: 'Keys are FDs',
      title: 'A key determines every attribute',
      body: [
        `A <span class="term">key</span> is nothing more exotic than a functional dependency with a special right-hand side. An attribute set <code>K</code> is a <b>superkey</b> when <code>K →</code> <em>every</em> other attribute of the table — knowing <code>K</code> settles the entire row. A <span class="term">candidate key</span> is a superkey with nothing to spare: drop any attribute and it stops determining the rest.`,
        `So <code>customer_id → {name, email, signup_date}</code> is exactly the statement "<code>customer_id</code> is a key". This is the hinge of the whole topic: once you see keys as FDs, the normal forms stop being arbitrary and become statements about how the <em>other</em> FDs line up against the key.`,
      ],
      callout: { kind: 'tip', text: 'Superkey: determines the whole row. Candidate key: a minimal superkey. The primary key is just the candidate key you chose to name.' },
      aside: [
        { kind: 'practice', text: `Keys-as-FDs is why the optimizer cares: a declared PRIMARY KEY or UNIQUE tells the planner <code>K → everything</code>, so it can drop a redundant <code>GROUP BY</code>, prove a join is one-to-one, and skip duplicate removal. Functional dependencies are query-planner facts, not just design theory.` },
        { kind: 'gotcha', text: `A table can have several candidate keys and the theory privileges none — <code>customer_id</code> and <code>email</code> both determine the row. "Primary" is a human choice among equals; the FD rules treat every candidate key identically.` },
      ],
      changes: ['~ customer_id → all attributes', '+ superkey · candidate key'],
      metrics: { attributes: 4, columns: 4, constraints: 1, relations: 1 },
      beats: [
        { say: 'Start from customer_id on its own.', show: ['Customer.customer_id'], para: 0, fx: [{ pulse: 'Customer.customer_id' }, { tag: ['Customer.customer_id', 'K'], tone: 'info' }] },
        { say: 'Knowing it settles name, then email, then signup_date: every other attribute.', show: ['Customer', 'name', 'email', 'signup_date'], para: 0, fx: [{ fly: ['Customer.customer_id', 'name'], kind: 'read' }, { fly: ['Customer.customer_id', 'email'], kind: 'read', at: 450 }, { fly: ['Customer.customer_id', 'signup_date'], kind: 'read', at: 900 }] },
        { say: 'It determines the whole row, so customer_id is a superkey.', show: ['Customer', 'customer_id → whole row'], para: 0, fx: [{ pulse: 'customer_id → whole row', tone: 'good' }, { tint: ['Customer', 'green'] }] },
        { say: 'It is one column with nothing to drop, so it is also minimal: a candidate key.', show: ['Customer.customer_id', 'candidate key is one'], para: 0, fx: [{ tag: ['Customer.customer_id', 'candidate key'], tone: 'good' }] },
        { say: 'So "customer_id is a key" says exactly this: customer_id → every attribute.', show: ['customer_id → whole row', 'Customer'], para: 1, fx: [{ sweep: ['Customer.name', 'Customer.email', 'Customer.signup_date'] }] },
      ],
      scene: { view: 'key-fd', note: 'customer_id fans out to every attribute — that is what "key" means.' },
    },
    { // 2 — PARTIAL & TRANSITIVE
      chapter: 'technique', short: 'Partial & transitive',
      title: 'Partial and transitive dependencies',
      body: [
        `Two shapes of FD cause all the trouble, and both appear the moment a table has more structure than a single-column key. A <span class="term">partial dependency</span> is when a non-key attribute depends on only <em>part</em> of a composite key: in <code>enrollments(student_id, course_id)</code>, <code>course_title</code> depends on <code>course_id</code> alone, not on the pair.`,
        `A <span class="term">transitive dependency</span> is when a non-key attribute depends on the key only <em>through another non-key attribute</em>: the key gives you <code>instructor</code>, and <code>instructor</code> gives you <code>instructor_email</code>, so <code>key → instructor → instructor_email</code>. Each shape means a fact is stored against the wrong thing, which is why the same fact ends up copied across many rows. These two villains are precisely what <b>2NF</b> and <b>3NF</b> exist to kill.`,
      ],
      callout: { kind: 'warn', text: 'Partial: depends on part of a composite key. Transitive: depends via a non-key attribute. Almost every redundancy you remove on the way to 3NF is one of these two; BCNF, 4NF and 5NF handle the rarer rest.' },
      aside: [
        { kind: 'practice', text: `These two shapes produce the three <em>anomalies</em> normalization is named for: a transitive <code>instructor → email</code> means you can't add an instructor with no course (insert), updating their email touches every course row (update), and deleting the last course loses the email entirely (delete).` },
        { kind: 'gotcha', text: `Not every repeated value is a dependency to remove — a <code>country</code> column repeating "USA" across rows is fine if country depends on the key. Redundancy only signals a problem when it comes from a partial or transitive FD, not from a legitimately common value.` },
      ],
      changes: ['! course_title ← course_id only (partial)', '! instructor_email ← instructor (transitive)'],
      metrics: { attributes: 6, columns: 6, constraints: 3, relations: 1 },
      beats: [
        { say: 'The key here is the pair (student_id, course_id). Together they pick out one enrollment.', show: ['enrollments.student_id', 'enrollments.course_id', 'composite key'], para: 0, fx: [{ sweep: ['enrollments.student_id', 'enrollments.course_id'] }, { pulse: 'composite key', at: 700 }] },
        { say: 'course_title needs only course_id, half of the key. That is a partial dependency.', show: ['enrollments.course_id', 'enrollments.course_title', 'partial', 'course_id → title'], para: 0, fx: [{ fly: ['enrollments.course_id', 'enrollments.course_title'], kind: 'bad', side: 'right' }, { pulse: 'partial', tone: 'bad', at: 800 }] },
        { say: 'instructor is not part of the key, yet it decides instructor_email.', show: ['enrollments.instructor', 'enrollments.instructor_email', 'transitive', 'instructor → email'], para: 1, fx: [{ fly: ['enrollments.instructor', 'enrollments.instructor_email'], kind: 'bad', side: 'right' }, { pulse: 'transitive', tone: 'bad', at: 800 }] },
        { say: 'So the key reaches the email only by way of instructor: key → instructor → email.', show: ['enrollments.course_id', 'enrollments.instructor', 'enrollments.instructor_email'], para: 1, fx: [{ sweep: ['enrollments.course_id', 'enrollments.instructor', 'enrollments.instructor_email'] }] },
        { say: 'Both shapes store a fact against the wrong thing, so it gets copied across many rows. 2NF and 3NF remove them.', show: ['partial', 'transitive', 'course_id → title', 'instructor → email'], para: 1, fx: [{ pulse: ['partial', 'transitive'], tone: 'bad' }] },
      ],
      scene: { view: 'partial-transitive', note: 'course_title depends on part of the key; instructor_email depends via a non-key — the two villains.' },
    },
    { // 3 — CLOSURE
      chapter: 'technique', short: 'Closure',
      title: 'Closure and candidate keys',
      body: [
        `How do you actually <em>find</em> the keys of a table, given a set of FDs? You compute an <span class="term">attribute closure</span>. Start with the attributes you hold, then repeatedly apply any FD whose left side you already have, adding its right side — until nothing new appears. The result, written <code>{X}<sup>+</sup></code>, is everything <code>X</code> can determine.`,
        `If <code>{X}<sup>+</sup></code> is the whole set of attributes, then <code>X</code> is a superkey; if no proper subset of <code>X</code> has that property, <code>X</code> is a <span class="term">candidate key</span>. Given <code>A → B</code>, <code>B → C</code>, <code>C → D</code>, the closure <code>{A}<sup>+</sup> = {A, B, C, D}</code> reaches every attribute, so <code>A</code> alone is a candidate key. The same tool answers a second question: an FD <code>X → Y</code> follows from the ones you have exactly when <code>Y ⊆ {X}<sup>+</sup></code>. Closure is the one mechanical procedure the whole theory runs on.`,
      ],
      callout: { kind: 'tip', text: 'Closure algorithm: seed with X, keep applying FDs whose left side you already own. If you reach every attribute, X is a key.' },
      aside: [
        { kind: 'practice', text: `Closure is linear in the FDs and is the engine behind every normalization tool — it's how a schema analyzer finds all candidate keys, checks a decomposition is lossless, and verifies a design actually reaches 3NF. The hand procedure here is the same algorithm those tools run.` },
        { kind: 'gotcha', text: `A table can have exponentially many superkeys but you want the <em>candidate</em> (minimal) ones — closure finds superkeys, but you must test minimality by removing each attribute. Skip that and you mistake a bloated superkey for the real key and over-constrain the design.` },
      ],
      changes: ['+ compute {A}⁺ = {A, B, C, D}', '~ A is a candidate key'],
      metrics: { attributes: 6, columns: 6, constraints: 3, relations: 1 },
      beats: [
        { say: 'Seed the closure with what you hold: just A.', show: ['{A}', 'Attribute closure of {A}'], para: 0, fx: [{ pulse: '{A}' }] },
        { say: 'We hold A, so A → B fires. Add B.', show: ['A → B', '{A}', '{A, B}'], para: 0, fx: [{ pulse: 'A → B' }, { fly: ['{A}', '{A, B}'], kind: 'write', label: '+B', at: 400 }] },
        { say: 'Now we hold B, so B → C fires. Add C.', show: ['B → C', '{A, B}', '{A, B, C}'], para: 0, fx: [{ pulse: 'B → C' }, { fly: ['{A, B}', '{A, B, C}'], kind: 'write', label: '+C', at: 400 }] },
        { say: 'C → D fires too. Add D. Nothing else applies, so the closure stops.', show: ['C → D', '{A, B, C}', '{A, B, C, D}'], para: 0, fx: [{ pulse: 'C → D' }, { fly: ['{A, B, C}', '{A, B, C, D}'], kind: 'write', label: '+D', at: 400 }] },
        { say: '{A}⁺ covers every attribute, and A alone cannot shrink. A is a candidate key.', show: ['{A, B, C, D}', 'A is a candidate key'], para: 1, fx: [{ pulse: 'A is a candidate key', tone: 'good' }, { tint: ['A is a candidate key', 'green'] }] },
      ],
      scene: { view: 'closure', note: 'Apply A→B, B→C, C→D in turn: {A}⁺ grows to cover everything, so A is a candidate key.' },
    },
    { // 4 — FIND EVERY KEY (worked exercise)
      chapter: 'technique', short: 'Find all keys',
      title: 'Worked exercise: every candidate key',
      body: [
        `The interview classic: <code>R(A, B, C, D, E)</code> with <code>F = { AB → C, C → D, D → B, D → E }</code>. Find every candidate key. Sort the attributes first. <code>A</code> appears on <b>no right side</b>, so nothing can derive it: it must be in <em>every</em> key. <code>E</code> appears <b>only on right sides</b>, so no key ever needs it. <code>B</code>, <code>C</code> and <code>D</code> sit on both sides: maybe.`,
        `Now test <code>A</code> plus one maybe at a time. <code>{A}<sup>+</sup> = {A}</code>: not a key. <code>{A, B}<sup>+</sup></code>: <code>AB → C</code>, <code>C → D</code>, <code>D → E</code> gives all five. <code>{A, C}<sup>+</sup></code>: <code>C → D</code>, <code>D → B</code>, <code>D → E</code> gives all five. <code>{A, D}<sup>+</sup></code>: <code>D → B</code>, <code>D → E</code>, then <code>AB → C</code> gives all five. <code>{A, E}<sup>+</sup> = {A, E}</code>. Each winner is minimal, and any bigger set contains one of them, so the candidate keys are exactly <b>AB, AC and AD</b>.`,
        `Then the highest normal form. The <span class="term">prime</span> attributes (in some candidate key) are A, B, C, D; only <code>E</code> is non-prime. <code>D → E</code> makes the non-prime <code>E</code> depend on <code>D</code>, a proper part of the key <code>AD</code>: a <b>partial dependency</b>. The relation fails 2NF, so it is only in <b>1NF</b>. Check bottom-up and stop at the first failure: 2NF (no partials), then 3NF (every <code>X → Y</code> has <code>X</code> a superkey or <code>Y</code> prime), then BCNF (<code>X</code> a superkey, no exceptions).`,
      ],
      callout: { kind: 'tip', text: 'On no right side → in every key. Only on right sides → in no key. Test the rest by closure, smallest sets first, and keep only the minimal winners.' },
      aside: [
        { kind: 'practice', text: `Write the answer as the interviewer wants it: the keys, the prime set, then the first FD that breaks each form. Here: keys AB, AC, AD; prime {A, B, C, D}; <code>D → E</code> is partial (fails 2NF). <code>C → D</code> alone would only fail BCNF, because <code>D</code> is prime.` },
        { kind: 'gotcha', text: `Don't stop at the first key you find. "Prime" is defined by <em>all</em> candidate keys: miss <code>AD</code> and <code>D</code> looks non-prime, so <code>C → D</code> wrongly looks like a 3NF violation. Enumerate every key before you judge a single FD.` },
      ],
      changes: ['+ A in every key · E in none', '+ keys AB, AC, AD by closure', '! D → E partial: 1NF only'],
      metrics: { attributes: 5, columns: 5, constraints: 4, relations: 1 },
      beats: [
        { say: 'R(A, B, C, D, E) with four FDs. The task: find every candidate key.', show: ['R(A, B, C, D, E)'], para: 0,
          fx: [{ sweep: ['AB → C', 'C → D', 'D → B', 'D → E'] }] },
        { say: 'A is on no right side, so it is in every key. E is only on right sides, so no key needs it.', show: ['A: on no right side', 'E: only on right sides'], para: 0,
          fx: [{ pulse: 'A: on no right side', tone: 'good' }, { tag: ['A: on no right side', 'in every key'], tone: 'good' }, { tag: ['E: only on right sides', 'in no key'], tone: 'info', at: 700 }] },
        { say: 'A on its own derives nothing: {A}⁺ is just {A}.', show: ['{A}⁺ = {A}'], para: 1,
          fx: [{ pulse: '{A}⁺ = {A}', tone: 'bad' }, { tag: ['{A}⁺ = {A}', 'not a key'], tone: 'bad' }] },
        { say: 'Add B, C or D and the closure reaches all five attributes every time.', show: ['{A,B}⁺ = ABCDE', '{A,C}⁺ = ABCDE', '{A,D}⁺ = ABCDE', 'apply'], para: 1,
          fx: [{ fly: ['R(A, B, C, D, E)', '{A,B}⁺ = ABCDE'], kind: 'read', label: 'apply F' }, { sweep: ['{A,B}⁺ = ABCDE', '{A,C}⁺ = ABCDE', '{A,D}⁺ = ABCDE'], at: 700 }] },
        { say: 'Each is minimal, so the candidate keys are AB, AC and AD. A, B, C and D are prime; E is not.', show: ['keys: AB · AC · AD'], para: 1,
          fx: [{ pulse: 'keys: AB · AC · AD', tone: 'good' }, { tint: ['keys: AB · AC · AD', 'green'] }] },
        { say: 'D → E hangs non-prime E on D, part of key AD. A partial dependency: the relation is only in 1NF.', show: ['D → E', 'D → E: partial, so 1NF only'], para: 2,
          fx: [{ fly: ['D → E', 'D → E: partial, so 1NF only'], kind: 'bad', label: 'partial' }, { pulse: 'D → E: partial, so 1NF only', tone: 'bad', at: 900 }] },
      ],
      scene: { view: 'keys-exercise', note: 'R(A,B,C,D,E), F = {AB→C, C→D, D→B, D→E}: keys AB, AC, AD; D→E is partial, so only 1NF.' },
    },
    { // 5 — MINIMAL COVER
      chapter: 'technique', short: 'Minimal cover',
      title: 'Minimal (canonical) cover',
      body: [
        `Two FD sets can say exactly the same thing in different words. A <span class="term">minimal cover</span> (also called a canonical cover) is the leanest equivalent set: every right side is a single attribute, no left side carries an attribute it doesn't need, and no FD is implied by the others. It is the input to 3NF synthesis and a staple interview exercise.`,
        `Take <code>F = { A → BC, B → C, AB → D }</code>. <b>1 · Split right sides:</b> <code>A → B</code>, <code>A → C</code>, <code>B → C</code>, <code>AB → D</code>. <b>2 · Remove extraneous left-side attributes:</b> in <code>AB → D</code>, is <code>B</code> needed? <code>{A}<sup>+</sup></code> under F is <code>{A, B, C, D}</code>, which already contains <code>D</code>, so <code>B</code> is extraneous and the FD becomes <code>A → D</code>.`,
        `<b>3 · Remove redundant FDs:</b> drop each FD in turn and see whether the rest still imply it. Without <code>A → C</code>, <code>{A}<sup>+</sup></code> still reaches <code>C</code> through <code>A → B</code> and <code>B → C</code>, so <code>A → C</code> goes; nothing else can. The minimal cover is <code>{ A → B, B → C, A → D }</code>, often regrouped as <code>A → BD, B → C</code>. Do step 2 before step 3: shrinking a left side can make another FD redundant.`,
      ],
      callout: { kind: 'tip', text: 'Split right sides · strip extraneous left attributes · drop FDs the rest imply. In that order. What remains says the same thing with nothing spare.' },
      aside: [
        { kind: 'practice', text: `Every test here is one closure. <code>B</code> is extraneous in <code>AB → D</code> when <code>D ∈ {A}<sup>+</sup></code>; an FD <code>X → Y</code> is redundant in a set G when <code>Y ⊆ {X}<sup>+</sup></code> computed under G without it. Nothing beyond closure is needed.` },
        { kind: 'gotcha', text: `A minimal cover isn't unique. With <code>{ A → B, B → A, A → C, B → C }</code> you can drop <code>A → C</code> or <code>B → C</code>, not both, giving two different minimal covers. Two candidates that disagree can both be right; check equivalence, not text.` },
      ],
      changes: ['~ split A → BC', '~ AB → D becomes A → D', '- A → C (implied)'],
      metrics: { attributes: 4, columns: 4, constraints: 3, relations: 1 },
      beats: [
        { say: 'Start from F and split every right side: A → BC becomes A → B and A → C.', show: ['F = { A → BC', 'after splitting', '1 · split right sides'], para: 1,
          fx: [{ fly: ['F = { A → BC', 'A → B'], kind: 'write', label: 'split' }, { sweep: ['A → B', 'A → C', 'B → C', 'AB → D'], at: 600 }, { pulse: '1 · split right sides', at: 1200 }] },
        { say: 'Is B needed in AB → D? {A}⁺ already contains D, so B is extraneous.', show: ['AB → D', '{A}⁺ = {A, B, C, D}', '2 · extraneous left attributes'], para: 1,
          fx: [{ pulse: '{A}⁺ = {A, B, C, D}' }, { fly: ['{A}⁺ = {A, B, C, D}', 'AB → D'], kind: 'read', label: 'D ∈ A⁺', at: 400 }, { tag: ['AB → D', 'B extraneous'], tone: 'warn', at: 1200 }] },
        { say: 'So AB → D shrinks to A → D.', show: ['AB → D', '2 · extraneous left attributes'], para: 1,
          fx: [{ relabel: ['AB → D', 'A → D'] }, { pulse: '2 · extraneous left attributes', tone: 'good' }] },
        { say: 'Drop A → C and test: A → B then B → C still reach C. A → C is implied, so it goes.', show: ['A → C', 'A → B', 'B → C', '3 · redundant FDs'], para: 2,
          fx: [{ sweep: ['A → B', 'B → C'] }, { cross: 'A → C', at: 800 }, { ghost: 'A → C', at: 1300 }, { pulse: '3 · redundant FDs', at: 1300 }] },
        { say: 'Nothing else can go. The minimal cover is A → B, B → C, A → D.', show: ['minimal cover: A → B · B → C · A → D'], para: 2,
          fx: [{ pulse: 'minimal cover: A → B · B → C · A → D', tone: 'good' }, { tint: ['minimal cover: A → B · B → C · A → D', 'green'] }] },
      ],
      scene: { view: 'min-cover', note: 'F = {A→BC, B→C, AB→D} → split → A→D (B extraneous) → drop A→C (implied): {A→B, B→C, A→D}.' },
    },
    { // 6 — WHY THEY MATTER
      chapter: 'tradeoff', short: 'Why they matter',
      title: 'Every normal form is an FD rule',
      body: [
        `Here is the payoff that makes the next lessons easy. Each normal form in the ladder is a single, crisp statement about functional dependencies — nothing more. <b>2NF</b>: no non-key attribute depends on part of a key (no partial dependencies). <b>3NF</b>: no non-key attribute depends on the key through another non-key attribute (no transitive dependencies).`,
        `<b>BCNF</b> is the clean limit: for <em>every</em> functional dependency <code>X → Y</code> that holds, <code>X</code> must be a superkey — every determinant is a key. Read that way, normalizing a table is just chasing down FDs whose left side is not a key and splitting them out until only key-determined FDs remain. The forms are not a ritual; they are successive tightenings of one rule.`,
      ],
      callout: { kind: 'insight', text: 'BCNF in one line: the left side of every FD must be a key. 2NF and 3NF are weaker, more forgiving versions of that same demand.' },
      aside: [
        { kind: 'practice', text: `"The key, the whole key, and nothing but the key" (Kent's mnemonic, sworn "so help me Codd") is literally 2NF + 3NF stated as FD rules. BCNF, from Boyce and Codd in 1974, is the strict form — but most real schemas target 3NF, not BCNF.` },
        { kind: 'gotcha', text: `BCNF isn't always reachable for free: some tables can't be split into BCNF while keeping every FD enforceable in one table, so dependency-preserving 3NF (which always can) is the practical stopping point. "Always go to BCNF" is a myth.` },
      ],
      metrics: { attributes: 6, columns: 6, constraints: 3, relations: 1 },
      beats: [
        { say: '2NF forbids one shape: a non-key attribute that depends on only part of a key.', show: ['2NF', 'no partial'], para: 0, fx: [{ pulse: '2NF' }, { fly: ['2NF', 'no partial'], kind: 'read', at: 300 }] },
        { say: '3NF adds one more ban: no non-key depending on the key through another non-key.', show: ['3NF', 'no transitive'], para: 0, fx: [{ pulse: '3NF' }, { fly: ['3NF', 'no transitive'], kind: 'read', at: 300 }] },
        { say: 'BCNF is the clean limit: the left side of every FD must be a key.', show: ['BCNF', 'determinant = key'], para: 1, fx: [{ pulse: 'BCNF' }, { fly: ['BCNF', 'determinant = key'], kind: 'read', at: 300 }, { tint: ['determinant = key', 'green'], at: 900 }] },
        { say: 'Read top to bottom, it is one rule about FDs, tightened at each rung.', show: [], para: 1, fx: [{ sweep: ['no partial', 'no transitive', 'determinant = key'] }] },
      ],
      scene: { view: 'why', note: '2NF = no partial · 3NF = no transitive · BCNF = every determinant is a key.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'FDs are the grammar of normalization',
      body: [
        `Four ideas carry the rest of the ladder. An FD <code>X → Y</code> is a rule that <code>X</code> determines <code>Y</code>. A <b>key</b> is an attribute set that determines the whole row. <b>Partial</b> and <b>transitive</b> dependencies are the two ways a fact ends up stored against the wrong thing. And <b>closure</b> is the procedure that tells you what determines what: it finds every candidate key, tells you whether an FD is implied, and reduces an FD set to its <b>minimal cover</b>.`,
        `Keep this grammar in hand and 1NF, 2NF, 3NF and BCNF stop being a list to memorize and become a single question asked with rising strictness: <em>does every attribute depend on the key, the whole key, and nothing but the key?</em> Each lesson that follows answers one clause of it.`,
      ],
      callout: { kind: 'insight', text: 'Determines · key · partial · transitive · closure — learn the grammar once and every normal form reads as one short sentence in it.' },
      aside: [
        { kind: 'practice', text: `This grammar rests on <em>Armstrong's axioms</em> (reflexivity, augmentation, transitivity) — the sound-and-complete rules for deriving every FD a schema implies, from Armstrong's 1974 paper. It's the formal backbone textbooks like Elmasri &amp; Navathe build the whole normalization chapter on.` },
        { kind: 'tryit', text: `You can't declare an FD in SQL, but you can <em>test</em> one: <code>SELECT x, COUNT(DISTINCT y) FROM t GROUP BY x HAVING COUNT(DISTINCT y) &gt; 1</code> returns rows only where <code>x → y</code> is violated. Zero rows back means it holds in your current data.` },
      ],
      metrics: { attributes: 6, columns: 6, constraints: 3, relations: 1 },
      beats: [
        { say: 'Determines: customer_id fixes the rest of its row. That is X → Y.', show: ['Customer', '→', 'X → Y'], para: 0, fx: [{ fly: ['Customer.customer_id', 'X → Y'], kind: 'read', label: 'X' }, { pulse: 'determines', at: 800 }] },
        { say: 'Keys are FDs: an attribute set that determines the whole row.', show: ['Customer', 'keys are FDs'], para: 0, fx: [{ sweep: ['Customer.customer_id', 'Customer.name', 'Customer.email'] }, { pulse: 'keys are FDs', at: 700 }] },
        { say: 'Closure is the procedure that finds those keys.', show: ['closure finds keys'], para: 0, fx: [{ pulse: 'closure finds keys' }] },
        { say: 'And every normal form is one rule about which FDs may exist.', show: ['every NF is an FD rule'], para: 1, fx: [{ pulse: 'every NF is an FD rule', tone: 'good' }] },
        { say: 'The key, the whole key, and nothing but the key: the same grammar, asked more strictly each time.', show: [], para: 1, fx: [{ sweep: ['determines', 'keys are FDs', 'closure finds keys', 'every NF is an FD rule'] }] },
      ],
      scene: { view: 'recap', note: 'The four pieces — determines, keys, the two villains, closure — that the whole ladder is written from.' },
    },
  ],
};
