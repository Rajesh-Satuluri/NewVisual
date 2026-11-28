/* content/knowledge-graphs.js — "Knowledge Graphs", as DATA. A large, integrated
   graph that fuses many sources into one connected web of typed entities and
   relationships, governed by an ontology — the model behind Google's Knowledge
   Panel, enterprise 360 graphs, and the grounding layer for LLMs / GraphRAG. Its
   scene lives on the graph canvas (engine/graph2d.js). */

export const knowledgeGraphsLesson = {
  id: 'knowledge-graphs',
  title: 'Knowledge Graphs',
  group: 'Graph & Semantic Models',
  summary: 'A knowledge graph fuses data from many sources into one connected web of typed entities and relationships, governed by an ontology. It grows by accreting facts, answers questions as multi-hop traversals, and now grounds LLMs with explainable, retrievable context.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['vertices', 'edges', 'triples', 'depth'],
  legend: [],
  goals: [
    { text: 'A knowledge graph is one connected web of typed entities and relationships', step: 0 },
    { text: 'It fuses heterogeneous sources, linked by shared identity (entity resolution)', step: 1 },
    { text: 'An ontology / schema gives every node and edge a type', step: 2 },
    { text: 'A question is a multi-hop traversal over connected facts', step: 3 },
    { text: 'Its modern job: ground an LLM with a retrieved subgraph', step: 4 },
    { text: 'Model the world as entities + relationships, then query by walking', step: 5 },
  ],

  steps: [
    { // 0 SETUP — the web
      chapter: 'setup', short: 'One connected web',
      title: 'A web of typed entities and relationships',
      body: [
        `A <span class="term">knowledge graph</span> is a large, integrated graph that models a whole domain as one connected web: <b>entities</b> as typed nodes and the <b>relationships</b> between them as typed, directed edges. Here <code>Ada</code> is a <code>:Person</code> linked to a <code>:Place</code> she was <code>:BORN_IN</code>, an <code>:Org</code> she <code>:WORKS_AT</code>, a <code>:Work</code> she <code>:AUTHORED</code>, and another <code>:Person</code> she <code>:KNOWS</code>.`,
        `This is the model behind Google's Knowledge Panel, enterprise customer-360 graphs, and the grounding layer under modern LLMs. Nothing is a stray fact in a spreadsheet cell — every fact is an edge in a single connected structure, so a question can <b>follow the connections</b> instead of re-joining tables.`,
      ],
      callout: { kind: 'insight', text: 'A knowledge graph turns scattered facts into one connected web — every entity typed, every relationship a traversable edge.' },
      metrics: { vertices: 5, edges: 5, triples: 5, depth: 1 },
      scene: { view: 'web', note: 'A central entity, Ada, connected to many typed neighbours — Place, Org, Work, Person — one connected web of facts.' },
    },
    { // 1 PROBLEM / TECHNIQUE — accretion from sources
      chapter: 'technique', short: 'Fuse many sources',
      title: 'It accretes facts from heterogeneous sources',
      body: [
        `A knowledge graph is <b>built by fusion</b>. Facts arrive from many heterogeneous sources — a CRM, a wiki, a product catalog, public datasets — and are merged into the same graph. The glue is <span class="term">shared identity</span>: an entity resolution step decides that "A. Lovelace" in the CRM and "Ada Lovelace" in the wiki are the <em>same</em> node, so their edges attach to one entity.`,
        `The graph then <b>grows by accretion</b>: each new source contributes more triples (subject–predicate–object edges) that connect to what is already there. No destructive reshaping, no migration — new facts simply clip onto existing entities, and the web gets denser and more answerable over time.`,
      ],
      callout: { kind: 'tip', text: 'Entity resolution feeds the graph: match the same real-world thing across sources, then accrete every source\'s facts onto one node.' },
      changes: ['+ CRM, wiki, catalog → same graph', '~ shared identity merges duplicate entities'],
      metrics: { vertices: 6, edges: 7, triples: 7, depth: 1 },
      scene: { view: 'sources', note: 'Facts from a CRM, a wiki and a catalog accrete onto the same entities, linked by shared identity.' },
    },
    { // 2 TECHNIQUE — ontology / schema
      chapter: 'technique', short: 'An ontology types it',
      title: 'An ontology gives it types and rules',
      body: [
        `What keeps an accreting graph coherent is an <span class="term">ontology</span> (its schema): a vocabulary of <b>classes</b> (<code>:Person</code>, <code>:Place</code>, <code>:Org</code>, <code>:Work</code>) and the <b>properties</b> that may connect them (<code>:BORN_IN</code> goes Person → Place, <code>:AUTHORED</code> goes Person → Work). Every node is an instance of a class; every edge is an instance of a typed relationship.`,
        `Types unlock <b>inference</b>: if <code>:BORN_IN</code> has range <code>:Place</code> and <code>:Place</code> is-a <code>:Location</code>, the graph can answer "which people were born in a European location" without that fact being stated directly. The ontology is what makes a knowledge graph <em>knowledge</em>, not just a pile of edges.`,
      ],
      callout: { kind: 'insight', text: 'The ontology is the graph\'s schema: classes and typed relationships. It lets the graph infer facts nobody wrote down.' },
      metrics: { vertices: 5, edges: 5, triples: 5, depth: 2 },
      scene: { view: 'schema', note: 'An ontology of classes and typed relationships sits above the instance graph — Person, Place, Org, Work.' },
    },
    { // 3 TECHNIQUE — multi-hop query
      chapter: 'technique', short: 'Query = traversal',
      title: 'A question is a multi-hop traversal',
      body: [
        `Querying a knowledge graph means <b>walking it</b>. "Which works were authored by people born in Paris?" is a <span class="term">traversal</span>: start at <code>Paris</code>, walk <code>:BORN_IN</code> backward to each <code>:Person</code>, then follow their <code>:AUTHORED</code> edges to the <code>:Work</code> nodes. The answer is whatever the walk reaches — connected facts stitched across several hops.`,
        `This is the superpower: questions that would be four or five relational joins — spanning what used to be four separate source tables — become one hop-by-hop walk over typed edges. The graph answers <em>across</em> sources because, after fusion, there are no separate sources left: just one connected web.`,
      ],
      callout: { kind: 'tip', text: 'A multi-hop traversal answers connected-fact questions ("works by people born in Paris") that span many original sources.' },
      metrics: { vertices: 6, edges: 6, triples: 6, depth: 3 },
      scene: { view: 'query', note: 'Paris ← BORN_IN ← Person → AUTHORED → Work: a multi-hop traversal answering a connected-fact question.' },
    },
    { // 4 TRADEOFF / role — grounding LLMs
      chapter: 'tradeoff', short: 'Grounding LLMs',
      title: 'Grounding LLMs with a retrieved subgraph',
      body: [
        `The modern role of the knowledge graph is <b>grounding language models</b>. Instead of trusting an LLM's parametric memory, a <span class="term">GraphRAG</span> pipeline retrieves a small, relevant <em>subgraph</em> around the entities in a question and hands those concrete facts to the model as context. The model reasons over retrieved truth, not half-remembered training data.`,
        `The payoff is <b>fewer hallucinations and explainable answers</b>: every claim traces back to specific edges, so you can cite the path that produced it. The cost is that the graph must be built and kept current — fusion, entity resolution and ontology upkeep are real work. But for trustworthy question-answering, a curated graph beats an opaque model guessing.`,
      ],
      callout: { kind: 'warn', text: 'A knowledge graph grounds an LLM: retrieve a subgraph as context → fewer hallucinations, citable answers — but you must build and maintain it.' },
      metrics: { vertices: 4, edges: 4, triples: 4, depth: 2 },
      scene: { view: 'grounding', note: 'A question retrieves a subgraph; those facts ground the LLM, so the answer is explainable and traceable.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Entities + relationships',
      title: 'Model the world, then walk it',
      body: [
        `A knowledge graph is the payoff of everything in this module: <b>typed entities</b> as nodes, <b>typed relationships</b> as edges, fused from many sources on <b>shared identity</b>, governed by an <b>ontology</b>, and grown by accreting triples. It is one connected web where a fact is an edge and a question is a walk.`,
        `Its value is that the model matches the world — things and how they connect — so multi-hop questions that defeat a relational schema become traversals, and the whole structure can <b>ground an LLM</b> with retrievable, explainable context. Build the web once; let every new source and every new question clip onto it.`,
      ],
      callout: { kind: 'insight', text: 'Entities, typed relationships, one ontology, many sources fused on identity — a web you grow by accretion and query by walking.' },
      metrics: { vertices: 5, edges: 5, triples: 5, depth: 2 },
      scene: { view: 'recap', note: 'The knowledge graph: typed entities and relationships, fused from many sources, queried by traversal, grounding LLMs.' },
    },
  ],
};
