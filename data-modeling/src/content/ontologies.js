/* content/ontologies.js — "Ontologies & Taxonomies", as DATA. The semantics layer
   ABOVE the data: a taxonomy is an is-a hierarchy of classes; an ontology adds the
   typed relationships, properties and rules BETWEEN classes — and lets a reasoner
   INFER new facts. Its scene lives on the graph canvas (engine/graph2d.js). */

export const ontologiesLesson = {
  id: 'ontologies',
  title: 'Ontologies & Taxonomies',
  group: 'Graph & Semantic Models',
  summary: 'A taxonomy is a hierarchy of categories linked by is-a; an ontology is richer — a formal model of classes, their properties, and the typed relationships and rules between them. The payoff is inference: new facts a reasoner derives from the ones you stated.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['classes', 'vertices', 'edges', 'depth'],
  legend: [],
  goals: [
    { text: 'A taxonomy is an is-a tree of classes — Vehicle → Car → Sports Car', step: 0 },
    { text: 'Classes are the types; instances are the individuals that belong to them', step: 1 },
    { text: 'Properties declared on a class are inherited by every subclass below it', step: 2 },
    { text: 'An ontology adds typed relationships with a domain and a range', step: 3 },
    { text: 'A reasoner infers new edges — membership climbs the transitive is-a hierarchy', step: 4 },
    { text: 'State classes, properties and rules once; let inference do the rest', step: 5 },
  ],

  check: {
    q: `Your OWL ontology says <code>:drives</code> has domain <code>:Driver</code>. A data load asserts <code>:truck42 :drives :car7</code>, where <code>:truck42</code> is only known to be a <code>:Vehicle</code>. What does the reasoner do?`,
    answer: 0,
    options: [
      { text: `It infers that <code>:truck42</code> is a <code>:Driver</code> and keeps the triple.`, why: `Right. In OWL, <code>rdfs:domain</code> is an inference rule, not a validation check. To reject data like this you need SHACL shapes.` },
      { text: `It rejects the triple, because the subject is not a <code>:Driver</code>.`, why: `That is SQL-style constraint thinking. OWL domains never reject data; they add the class membership the axiom implies.` },
      { text: `It treats the triple as false, since nothing says <code>:truck42</code> is a <code>:Driver</code>.`, why: `OWL is open-world: a missing fact is not false. The reasoner adds the missing membership instead of discarding the statement.` },
      { text: `It reports an inconsistency, because a <code>:Vehicle</code> cannot also be a <code>:Driver</code>.`, why: `That only happens if the ontology declares the two classes disjoint with <code>owl:disjointWith</code>. Nothing here does, so one resource can be in both classes.` },
    ],
  },

  steps: [
    { // 0 SETUP — taxonomy
      chapter: 'setup', short: 'The is-a tree',
      title: 'A taxonomy: a hierarchy of categories',
      body: [
        `A <span class="term">taxonomy</span> organises a domain into a tree of categories linked by one relationship: <code>is-a</code> (subclass-of). <code>Sports Car</code> <b>is-a</b> <code>Car</code>, and <code>Car</code> <b>is-a</b> <code>Vehicle</code>. Each level narrows the one above it — the classic Linnaean / Dewey / product-catalogue shape — and the edges all mean the same thing: "a kind of".`,
        `Drawn as a graph, the classes are <b>nodes</b> and the <code>:is_a</code> edges point from the more specific class up to the more general one. This single-relationship tree is the skeleton. An ontology, next, keeps this backbone and hangs a much richer model on it.`,
      ],
      callout: { kind: 'insight', text: 'A taxonomy is a tree of classes connected by one edge type: is-a. It says what is a kind of what — nothing more.' },
      aside: [
        { kind: 'practice', text: `The W3C standard for exactly this shape is <span class="term">SKOS</span> (Simple Knowledge Organization System): <code>skos:broader</code> and <code>skos:narrower</code> link concepts into the is-a-style hierarchy that powers thesauri, library catalogues and tag trees.` },
        { kind: 'gotcha', text: `SKOS <code>skos:broader</code> is deliberately <em>not</em> <code>rdfs:subClassOf</code>. SKOS models <b>informal</b> concept hierarchies for humans; it carries no formal subsumption, so a reasoner won't inherit class members through it. Reach for RDFS/OWL when you want the tree to actually <em>mean</em> something to a machine.` },
      ],
      metrics: { classes: 3, vertices: 3, edges: 2, depth: 2 },
      scene: { view: 'taxonomy', note: 'Vehicle → Car → Sports Car — a subclass hierarchy where every edge is the same relationship: is-a.' },
    },
    { // 1 — classes vs instances
      chapter: 'technique', short: 'Classes vs instances',
      title: 'Classes are types; instances are individuals',
      body: [
        `The hierarchy is made of <b>classes</b> — the <em>types</em> <code>Vehicle</code>, <code>Car</code>, <code>Sports Car</code>. An <span class="term">instance</span> is an actual individual that belongs to a class: <code>myCar</code>, a real object in the world, is an instance of <code>Car</code>. These are two <b>distinct</b> relationships: <b>subclass-of</b> links class→class (<code>rdfs:subClassOf</code>, the diagram's <code>:is_a</code>), while <b>membership</b> or instance-of links instance→class (<code>rdf:type</code>, the diagram's <code>:type</code>).`,
        `Keeping the two levels distinct is the whole point: you model the <b>classes and their rules once</b>, then pour in as many instances as you like. The taxonomy is the schema of meaning; the instances are the data that conforms to it.`,
      ],
      callout: { kind: 'tip', text: 'Class = a type in the hierarchy. Instance = an individual member of a class. Subclass-of (class→class) and instance-of (instance→class) are two different edges.' },
      aside: [
        { kind: 'practice', text: `In <span class="term">OWL</span>/RDFS these are two different predicates: membership is <code>:myCar rdf:type :Car</code>, subclass is <code>:Car rdfs:subClassOf :Vehicle</code>. Only <code>rdfs:subClassOf</code> is transitive; <code>rdf:type</code> is not — but a member of a class is entailed to be a member of every superclass.` },
        { kind: 'gotcha', text: `OWL&nbsp;2 allows <em>punning</em>: the same IRI can be used as a class <b>and</b> an individual (<code>:Car</code> as a type, and as a member of <code>:VehicleCategory</code>). It's legal and useful, but blur the two levels carelessly and your model says things you didn't mean.` },
      ],
      metrics: { classes: 3, vertices: 5, edges: 4, depth: 2 },
      scene: { view: 'classes-instances', note: 'Classes form the tree; instances (myCar, bolt) hang off the class they belong to via instance-of (:type).' },
    },
    { // 2 — inheritance
      chapter: 'technique', short: 'Inheritance',
      title: 'Properties flow down the hierarchy',
      body: [
        `Declare a property on a class and every subclass <b>inherits</b> it. <code>Vehicle</code> has <code>wheels</code> and <code>maxSpeed</code>; because <code>Car</code> is-a <code>Vehicle</code>, every car has them too, and so does every <code>Sports Car</code> and the instance <code>myCar</code>. Subclasses may <em>add</em> properties (<code>topSpeed</code> on Sports Car) but never lose the inherited ones.`,
        `Inheritance is what makes the hierarchy economical: a fact stated high up holds for everything below it, so you say it <b>once</b>. This is the same mechanism a reasoner exploits — properties, like the is-a relation itself, propagate down the tree automatically.`,
      ],
      callout: { kind: 'insight', text: 'A property declared on a class belongs to every subclass and instance beneath it. State it once at the top; it holds all the way down.' },
      aside: [
        { kind: 'practice', text: `RDFS has no "declare a property on a class" — the nearest is <code>rdfs:domain :Vehicle</code>, which says anything using the property is a <code>:Vehicle</code>. Because every <code>Car</code> and <code>Sports Car</code> instance is also entailed to be a <code>:Vehicle</code> via <code>rdfs:subClassOf</code>, the property applies to them without being restated.` },
        { kind: 'gotcha', text: `This is <b>not</b> OOP inheritance — RDFS reasoning is monotonic, so a subclass can only <em>add</em>, never override or remove, an inherited property. There's no "<code>Penguin</code> overrides <code>canFly</code>"; model exceptions by restructuring the classes, not by overriding.` },
      ],
      metrics: { classes: 3, vertices: 5, edges: 4, depth: 2 },
      scene: { view: 'inherit', note: 'wheels and maxSpeed declared on Vehicle are inherited by Car, Sports Car and the instance myCar.' },
    },
    { // 3 — relationships: domain/range
      chapter: 'technique', short: 'Relationships',
      title: 'An ontology adds typed relationships',
      body: [
        `A taxonomy only has <code>is-a</code>. An <span class="term">ontology</span> adds other <b>typed relationships between classes</b>, each with a declared <b>domain</b> (the class it starts from) and <b>range</b> (the class it points to). <code>:has_part</code> has domain <code>Car</code> and range <code>Engine</code>; <code>:drives</code> has domain <code>Driver</code> and range <code>Car</code>. The relationship itself is modelled, not just the categories.`,
        `Alongside these it encodes <b>rules and constraints</b>: that <code>Car</code> and <code>Motorcycle</code> are <em>disjoint</em> (nothing is both), that <code>:has_part</code> is transitive, that every <code>Car</code> must have at least one <code>Engine</code>. This formal model of classes, properties, relationships and rules is exactly what separates an ontology from a plain hierarchy.`,
      ],
      callout: { kind: 'tip', text: 'Ontology = taxonomy + typed relationships (each with a domain and range) + rules like disjointness and cardinality. Meaning becomes machine-checkable.' },
      aside: [
        { kind: 'practice', text: `Each of these maps to a concrete OWL axiom: a typed relationship is an <code>owl:ObjectProperty</code> with <code>rdfs:domain</code>/<code>rdfs:range</code>; disjointness is <code>owl:disjointWith</code>; transitivity is <code>owl:TransitiveProperty</code>; "at least one engine" is an <code>owl:minCardinality</code> restriction.` },
        { kind: 'gotcha', text: `In OWL, <code>rdfs:domain</code>/<code>rdfs:range</code> are <b>inference</b> axioms, not validation constraints. Assert <code>:drives</code> on something that isn't a <code>:Driver</code> and the reasoner <em>infers it is one</em> rather than rejecting it — a shock if you expected SQL-style rejection. For rejecting bad data, use <span class="term">SHACL</span> shapes instead.` },
      ],
      metrics: { classes: 5, vertices: 5, edges: 4, depth: 2 },
      scene: { view: 'relationships', note: 'Beyond is-a: :has_part (Car→Engine) and :drives (Driver→Car), each a relationship with a domain and a range.' },
    },
    { // 4 — inference
      chapter: 'solution', short: 'Inference',
      title: 'A reasoner derives new facts',
      body: [
        `Because subclass-of is <b>transitive</b> and an instance of a class is an instance of every superclass, a reasoner can walk the hierarchy and <span class="term">infer</span> edges you never wrote. You stated <code>myCar :type Car</code> and <code>Car :is_a Vehicle</code>; the reasoner derives <code>myCar :type Vehicle</code> — drawn here as the <b>dashed</b> edge that appears when the traversal climbs <code>myCar → Car → Vehicle</code>.`,
        `This is the real power of modelling meaning formally. Classification, property inheritance, and relationship rules combine so the machine <b>completes the graph</b>: ask "is myCar a Vehicle?" and the answer follows from the model even though no one asserted it. You curate a small set of truths; inference multiplies them.`,
      ],
      callout: { kind: 'insight', text: 'Inference: myCar :type Car, Car :is_a Vehicle ⟹ myCar :type Vehicle. The derived (dashed) edge is computed, not stored.' },
      aside: [
        { kind: 'practice', text: `Dedicated reasoners do this: <code>HermiT</code>, <code>Pellet</code> and <code>ELK</code> (packaged with Apache Jena or Protégé) compute the full inferred class hierarchy and materialise derived edges like <code>myCar rdf:type :Vehicle</code> so you can query them.` },
        { kind: 'gotcha', text: `OWL reasoning is <b>open-world</b> and makes <em>no unique-name assumption</em>: a missing fact isn't false, and two different IRIs may denote the same thing unless you say <code>owl:differentFrom</code>. That's the opposite of SQL's closed world, and "<code>NOT EXISTS</code> ⟹ false" habits quietly break here.` },
      ],
      metrics: { classes: 3, vertices: 5, edges: 5, depth: 3 },
      scene: { view: 'inference', note: 'Walking myCar → Car → Vehicle, the reasoner derives the dashed edge myCar :type Vehicle — a fact no one wrote.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Model the meaning',
      title: 'From categories to a model that reasons',
      body: [
        `A <b>taxonomy</b> names the categories and stacks them with <code>is-a</code>; an <b>ontology</b> keeps that spine and adds the full semantics — properties that inherit down the tree, typed relationships with a domain and range, and rules like disjointness and cardinality. Classes carry the meaning; instances are the individuals that obey it.`,
        `State the model once and a reasoner does the rest: it classifies instances, inherits properties, and <b>infers</b> the edges that follow transitively. That is the semantics layer sitting above your data — the foundation the knowledge-graph lessons build on, where these inferred relationships become queryable facts.`,
      ],
      callout: { kind: 'tip', text: 'Taxonomy = the is-a tree. Ontology = classes + properties + typed relationships + rules, with inference filling in the rest.' },
      aside: [
        { kind: 'practice', text: `These run at web scale: <span class="term">schema.org</span> is the shared ontology search engines read, and <span class="term">Wikidata</span> publishes a vast class hierarchy anyone can query. OWL also ships tractable profiles — <b>EL</b>, <b>QL</b>, <b>RL</b> — each trading expressivity for reasoning that stays fast on large data.` },
        { kind: 'tryit', text: `Over an inferred graph in a store like Apache Jena or GraphDB, ask SPARQL for everything the reasoner classified as a vehicle: <code>SELECT ?x WHERE { ?x rdf:type :Vehicle }</code>. With entailment on, <code>:myCar</code> comes back even though you only ever asserted it's a <code>:Car</code>.` },
      ],
      metrics: { classes: 3, vertices: 5, edges: 5, depth: 3 },
      scene: { view: 'recap', note: 'Classes in an is-a hierarchy, instances beneath, typed relationships across, and inferred edges a reasoner derives.' },
    },
  ],
};
