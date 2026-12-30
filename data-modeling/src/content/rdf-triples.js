/* content/rdf-triples.js — "RDF & Triples", as DATA. The semantic-web model where
   every fact is a subject–predicate–object triple, a triple store is a set of them,
   and a graph emerges because one triple's object is another's subject. Contrasts
   the property graph (no edge properties → reification) and ends on SPARQL. */

export const rdfTriplesLesson = {
  id: 'rdf-triples',
  title: 'RDF & Triples',
  group: 'Graph & Semantic Models',
  summary: 'RDF models everything as a triple — subject, predicate, object. A triple store is just a set of those statements, and a graph emerges because one triple’s object is another’s subject. No edge properties: to qualify a statement you reify it into more triples.',
  minutes: 7,
  level: 'intermediate',
  metrics: ['triples', 'vertices', 'edges', 'matches'],
  legend: [],
  goals: [
    { text: 'Every fact is a triple: subject – predicate – object', step: 0 },
    { text: 'Subjects are IRIs or blank nodes, predicates are IRIs; objects can also be literals', step: 1 },
    { text: 'A triple store is a set of triples that links into a graph', step: 2 },
    { text: 'Literal objects end a path; resource objects continue it', step: 3 },
    { text: 'No edge properties — reify a statement into more triples', step: 4 },
    { text: 'SPARQL answers by matching triple patterns against the store', step: 5 },
  ],

  check: {
    q: `You merge two RDF files. Both mention <code>:Ada</code> by the same IRI, and each one describes Ada’s home address as a blank node <code>_:b0</code> with the same street value. What does the merged graph contain?`,
    answer: 3,
    options: [
      { text: `One Ada and one shared address, because the IRI and the street values both match.`, why: `Shared IRIs merge automatically, but matching literal values do not. Blank nodes are scoped to one document, so the two addresses are not fused.` },
      { text: `Two Adas and two addresses, because nothing merges without <code>owl:sameAs</code>.`, why: `<code>owl:sameAs</code> is needed when two different IRIs name the same thing. Here both files use the same IRI, so the Ada statements fuse on their own.` },
      { text: `Nothing: the merge fails because both files use the blank node ID <code>_:b0</code>.`, why: `Blank node IDs are local to their document, so they cannot clash. The store simply treats the two <code>_:b0</code> nodes as different resources.` },
      { text: `One Ada with two separate addresses, since blank nodes do not merge across files.`, why: `Right. Statements about the shared IRI <code>:Ada</code> fuse into one node, but blank nodes are scoped to one document, so each file’s address stays its own resource.` },
    ],
  },

  steps: [
    { // 0 SETUP — the triple
      chapter: 'setup', short: 'Everything is a triple',
      title: 'Subject – predicate – object',
      body: [
        `<span class="term">RDF</span> — the Resource Description Framework — makes one radical simplification: every fact is a <b>triple</b> of <em>subject</em>, <em>predicate</em>, <em>object</em>. “Ada knows Lin” becomes <code>:Ada  :knows  :Lin</code>. The subject is what the statement is about, the predicate is the relationship, the object is the value.`,
        `Read left to right, a triple is a tiny directed edge: the subject is a node, the predicate labels the arrow, the object is where it points. There is nothing else — no tables, no columns, no records. Any statement you can make, you make as a triple of this exact shape.`,
      ],
      callout: { kind: 'insight', text: 'One shape fits every fact: subject – predicate – object. :Ada :knows :Lin is a node, a labelled arrow, and a target.' },
      aside: [
        { kind: 'practice', text: `The most readable serialization is <span class="term">Turtle</span>, where a triple is written exactly as shown and ended with a period: <code>:Ada :knows :Lin .</code> The same facts also serialize as N-Triples, JSON-LD or RDF/XML — one model, several syntaxes.` },
        { kind: 'gotcha', text: `The predicate isn't just a label string — it's an <b>IRI</b>, a full resource. That means you can make triples <em>about</em> the predicate itself (its label, its inverse, its domain), something an opaque edge-type name in a property graph can't easily do.` },
      ],
      metrics: { triples: 1, vertices: 2, edges: 1, matches: 0 },
      scene: { view: 'triple', note: 'A single triple: subject :Ada, predicate :knows, object :Lin — a labelled directed edge.' },
    },
    { // 1 TECHNIQUE — IRIs vs literals
      chapter: 'technique', short: 'Resources & literals',
      title: 'Resources are IRIs; objects can be literals',
      body: [
        `Predicates are always <span class="term">IRIs</span> — globally unique resource identifiers (think <code>http://ex.org/Ada</code>, abbreviated <code>:Ada</code>) — and subjects are IRIs too, or a <b>blank node</b> (an anonymous resource, <code>_:b0</code>). An IRI names a <b>resource</b>: a thing anyone, anywhere, can make further statements about. Because predicates are IRIs, the vocabulary itself is just more resources.`,
        `The object is the one position that can be either kind. It may be <b>another resource</b> (an IRI or blank node) — <code>:Ada :knows :Lin</code> points at a node — or a <span class="term">literal</span> value: <code>:Ada :age 35</code>, <code>:Ada :name "Ada"</code>. Literals are plain typed data (a number, a string, a date) and sit at the edge of the graph, naming nothing further.`,
      ],
      callout: { kind: 'tip', text: 'Predicates are always IRIs; subjects are IRIs or blank nodes. Objects can be any resource — or a literal: a typed value that terminates a path.' },
      aside: [
        { kind: 'practice', text: `Literals carry a datatype or language tag in Turtle: <code>:Ada :age "35"^^xsd:integer</code>, <code>:Ada :name "Ada"@en</code>. The <code>xsd:</code> types (string, integer, date, boolean…) come straight from XML Schema, so "35" is a number, not text.` },
        { kind: 'gotcha', text: `IRIs are globally unique but <b>opaque</b> — two IRIs for the same real thing (<code>:Ada</code> here, <code>dbr:Ada_Lovelace</code> elsewhere) stay separate until you assert <code>owl:sameAs</code>. Global identifiers don't auto-deduplicate; merging vocabularies is real work.` },
      ],
      metrics: { triples: 2, vertices: 2, edges: 2, matches: 0 },
      scene: { view: 'literals', note: ':Ada :knows :Lin (resource object) beside :Ada :age 35 (literal object) — the two object kinds.' },
    },
    { // 2 TECHNIQUE — a store is a set, a graph emerges
      chapter: 'technique', short: 'A set that links up',
      title: 'A triple store is a set of triples',
      body: [
        `A <span class="term">triple store</span> is nothing more than a <b>set of triples</b> — an unordered bag of statements. There is no schema to satisfy and no join to declare: you add facts one triple at a time, from any source, and the store simply holds them all together.`,
        `The graph is <b>emergent</b>, not designed. Because one triple’s <em>object</em> can be another triple’s <em>subject</em> — <code>:Ada :knows :Lin</code>, then <code>:Lin :enrolledIn :G101</code> — the statements chain head to tail into a connected web. Merge two independent triple sets that share any resource IRI and their graphs fuse automatically.`,
      ],
      callout: { kind: 'insight', text: 'A triple store is just a set of statements. A graph emerges for free because one triple’s object is the next triple’s subject.' },
      aside: [
        { kind: 'practice', text: `Real triple stores include <span class="term">Apache Jena</span> (TDB), GraphDB, Blazegraph and Amazon Neptune. Most add a fourth slot — a named-graph IRI, making a <b>quad</b> — so you can keep provenance and still merge on shared resource IRIs.` },
        { kind: 'gotcha', text: `The "merge on shared IRIs" magic has an exception: <em>blank nodes</em> (anonymous resources, written <code>_:b0</code>) are scoped to one document and do <b>not</b> merge across sources. Two files each describing an unnamed address won't fuse — only named IRIs link graphs automatically.` },
      ],
      metrics: { triples: 4, vertices: 4, edges: 4, matches: 0 },
      scene: { view: 'store', note: 'Four triples sharing subjects and objects chain into one connected graph.' },
    },
    { // 3 TECHNIQUE — graph of resources + literals
      chapter: 'technique', short: 'The emergent graph',
      title: 'The graph of resources and values',
      body: [
        `Lay the whole store out and the structure is a graph where <b>resources are the nodes you can keep walking from</b> and <b>literals are leaves</b>. From <code>:Ada</code> you can follow <code>:knows</code> to <code>:Lin</code> and on to a course — each resource object is a new subject to continue from.`,
        `A literal object, by contrast, <b>ends the path</b>: <code>:Ada :age 35</code> has nowhere to go next, because <code>35</code> is a value, not a resource. So the reach of a traversal is exactly the web of resource-to-resource triples; the literals hang off it as the descriptive attributes.`,
      ],
      callout: { kind: 'tip', text: 'Resource objects keep the walk going; literal objects are leaves. The traversable graph is the resource-to-resource triples.' },
      aside: [
        { kind: 'practice', text: `SPARQL can walk those resource chains in one go with <b>property paths</b>: <code>:Ada :knows+ ?reached</code> follows one-or-more <code>:knows</code> hops, and <code>:knows/:enrolledIn ?c</code> chains two predicates — the traversal lives right in the pattern.` },
        { kind: 'gotcha', text: `A literal genuinely dead-ends: standard RDF forbids a literal in the <b>subject</b> slot, so <code>35 :isAgeOf :Ada</code> is illegal. To say anything <em>about</em> a value you must wrap it in a resource — which is the same pressure that leads to reification next.` },
      ],
      metrics: { triples: 5, vertices: 4, edges: 5, matches: 0 },
      scene: { view: 'graph', note: 'Resources form the walkable web; literals (age 35) hang off as leaves that end a path.' },
    },
    { // 4 TRADEOFF — no edge properties, reification
      chapter: 'tradeoff', short: 'No edge properties',
      title: 'No edge properties — reify instead',
      body: [
        `Here RDF diverges from the property graph. A triple’s predicate is <b>bare</b>: you cannot hang a property on it the way a property graph puts <code>since: 2021</code> on a <code>:KNOWS</code> edge. To say <em>when</em> Ada came to know Lin, there is simply nowhere on the triple to put it.`,
        `The RDF answer is <span class="term">reification</span>: turn the statement itself into a resource and describe <em>it</em> with more triples. A new node <code>:s1</code> is given <code>:subject :Ada</code>, <code>:predicate :knows</code>, <code>:object :Lin</code>, and then <code>:since 2021</code>. One edge-with-a-property becomes four triples — expressive, but verbose, which is the cost of the uniform triple model.`,
      ],
      callout: { kind: 'warn', text: 'RDF triples have no edge properties. Qualifying a statement means reifying it into a node described by several more triples.' },
      aside: [
        { kind: 'practice', text: `The modern answer is <span class="term">RDF-star</span> (quoted triples), which lets you annotate a statement directly: <code>&lt;&lt; :Ada :knows :Lin &gt;&gt; :since 2021 .</code> One line instead of four, with SPARQL-star to query it — much closer to a property graph's edge property.` },
        { kind: 'gotcha', text: `Classic reification isn't just verbose — the reification node describes a statement but doesn't <b>assert</b> it, so a reasoner won't entail <code>:Ada :knows :Lin</code> from it. You can end up with a described fact that the engine never actually treats as true.` },
      ],
      metrics: { triples: 5, vertices: 5, edges: 4, matches: 0 },
      scene: { view: 'reify', note: 'The :knows statement is reified into a node :s1 carrying subject/predicate/object plus since — four triples for one qualified fact.' },
    },
    { // 5 RECAP / SPARQL
      chapter: 'recap', short: 'Match triple patterns',
      title: 'SPARQL matches triple patterns',
      body: [
        `Because the data is uniform triples, a query is just a <b>triple pattern with variables</b>. SPARQL asks <code>:Ada :knows ?f . ?f :enrolledIn ?c</code> — leave the subject, predicate or object as a <code>?var</code> and the engine returns every binding where the pattern <b>matches</b> real triples in the store. Chaining patterns walks the graph.`,
        `So the whole model closes neatly: every fact is a subject–predicate–object triple, a store is a set of them, a graph emerges where objects become subjects, literals are the leaves, reification handles qualified facts, and SPARQL answers by pattern-matching. One shape — and the semantic web is built from it.`,
      ],
      callout: { kind: 'insight', text: 'Uniform triples make queries uniform too: SPARQL matches a pattern of triples with variable slots and chains them to walk the graph.' },
      aside: [
        { kind: 'practice', text: `The full query wraps the pattern in a form and projection: <code>SELECT ?c WHERE { :Ada :knows ?f . ?f :enrolledIn ?c }</code>. <span class="term">SPARQL</span> is a W3C standard, and public endpoints like <b>Wikidata</b> and <b>DBpedia</b> answer exactly these against billions of triples.` },
        { kind: 'tryit', text: `The Wikidata Query Service runs SPARQL live. A pattern like <code>SELECT ?city WHERE { ?city wdt:P31 wd:Q515 }</code> (things that are instances-of "city") returns real bindings in the browser — the same subject–predicate–object matching, at web scale.` },
      ],
      metrics: { triples: 4, vertices: 4, edges: 4, matches: 2 },
      scene: { view: 'recap', note: 'SPARQL pattern :Ada :knows ?f . ?f :enrolledIn ?c matched against the triple store — the bindings light up.' },
    },
  ],
};
