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
    { text: 'Subjects and predicates are IRIs; objects are IRIs or literals', step: 1 },
    { text: 'A triple store is a set of triples that links into a graph', step: 2 },
    { text: 'Literal objects end a path; resource objects continue it', step: 3 },
    { text: 'No edge properties — reify a statement into more triples', step: 4 },
    { text: 'SPARQL answers by matching triple patterns against the store', step: 5 },
  ],

  steps: [
    { // 0 SETUP — the triple
      chapter: 'setup', short: 'Everything is a triple',
      title: 'Subject – predicate – object',
      body: [
        `<span class="term">RDF</span> — the Resource Description Framework — makes one radical simplification: every fact is a <b>triple</b> of <em>subject</em>, <em>predicate</em>, <em>object</em>. “Ada knows Lin” becomes <code>:Ada  :knows  :Lin</code>. The subject is what the statement is about, the predicate is the relationship, the object is the value.`,
        `Read left to right, a triple is a tiny directed edge: the subject is a node, the predicate labels the arrow, the object is where it points. There is nothing else — no tables, no columns, no records. Any statement you can make, you make as a triple of this exact shape.`,
      ],
      callout: { kind: 'insight', text: 'One shape fits every fact: subject – predicate – object. :Ada :knows :Lin is a node, a labelled arrow, and a target.' },
      metrics: { triples: 1, vertices: 2, edges: 1, matches: 0 },
      scene: { view: 'triple', note: 'A single triple: subject :Ada, predicate :knows, object :Lin — a labelled directed edge.' },
    },
    { // 1 TECHNIQUE — IRIs vs literals
      chapter: 'technique', short: 'Resources & literals',
      title: 'Resources are IRIs; objects can be literals',
      body: [
        `Subjects and predicates are always <span class="term">IRIs</span> — globally unique resource identifiers (think <code>http://ex.org/Ada</code>, abbreviated <code>:Ada</code>). An IRI names a <b>resource</b>: a thing anyone, anywhere, can make further statements about. Predicates are IRIs too, so the vocabulary itself is just more resources.`,
        `The object is the one position that can be either kind. It may be <b>another resource</b> — <code>:Ada :knows :Lin</code> points at a node — or a <span class="term">literal</span> value: <code>:Ada :age 35</code>, <code>:Ada :name "Ada"</code>. Literals are plain typed data (a number, a string, a date) and sit at the edge of the graph, naming nothing further.`,
      ],
      callout: { kind: 'tip', text: 'Subjects and predicates are always IRIs (resources). Objects are IRIs too — or literals: typed values that terminate a path.' },
      metrics: { triples: 2, vertices: 2, edges: 2, matches: 0 },
      scene: { view: 'literals', note: ':Ada :knows :Lin (resource object) beside :Ada :age 35 (literal object) — the two object kinds.' },
    },
    { // 2 TECHNIQUE — a store is a set, a graph emerges
      chapter: 'technique', short: 'A set that links up',
      title: 'A triple store is a set of triples',
      body: [
        `A <span class="term">triple store</span> is nothing more than a <b>set of triples</b> — an unordered bag of statements. There is no schema to satisfy and no join to declare: you add facts one triple at a time, from any source, and the store simply holds them all together.`,
        `The graph is <b>emergent</b>, not designed. Because one triple’s <em>object</em> can be another triple’s <em>subject</em> — <code>:Ada :knows :Lin</code>, then <code>:Lin :enrolledIn :G101</code> — the statements chain head to tail into a connected web. Merge two independent triple sets that share any resource and their graphs fuse automatically.`,
      ],
      callout: { kind: 'insight', text: 'A triple store is just a set of statements. A graph emerges for free because one triple’s object is the next triple’s subject.' },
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
      metrics: { triples: 4, vertices: 4, edges: 4, matches: 2 },
      scene: { view: 'recap', note: 'SPARQL pattern :Ada :knows ?f . ?f :enrolledIn ?c matched against the triple store — the bindings light up.' },
    },
  ],
};
