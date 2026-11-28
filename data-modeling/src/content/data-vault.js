/* content/data-vault.js — "Data Vault" as DATA. Its scene lives on the evolution canvas
   (engine/time2d.js): hubs (business keys), links (relationships) and satellites
   (time-stamped descriptive context) laid out as a small, insert-only, auditable
   warehouse-core network that evolves by ADDING nodes, never altering them. */

export const dataVaultLesson = {
  id: 'data-vault',
  title: 'Data Vault',
  group: 'Evolution, Time & Scale',
  summary: 'Data Vault is an ensemble modeling pattern for an auditable, evolvable warehouse core, built from three node types: hubs (business keys), links (relationships between hubs) and satellites (time-stamped descriptive context). It is highly normalized and insert-only with load-date stamps, so the model is fully auditable and evolves by ADDING hubs, links and satellites rather than altering existing structures.',
  minutes: 8,
  level: 'advanced',
  metrics: ['hubs', 'linksV', 'satellites'],
  legend: [],
  goals: [
    { text: 'A monolithic warehouse dimension is hard to evolve and hard to audit', step: 0 },
    { text: 'A hub isolates a business key — stable identity, nothing descriptive', step: 1 },
    { text: 'A link records a relationship between hubs as its own insert-only node', step: 2 },
    { text: 'A satellite holds descriptive, load-date-stamped context off a hub or link', step: 3 },
    { text: 'A vault is hubs + links + satellites assembled into an auditable network', step: 4 },
    { text: 'Insert-only and load-stamped; evolve by adding nodes, never altering them', step: 5 },
  ],

  steps: [
    { // 0 PROBLEM — monolith
      chapter: 'problem', short: 'The monolith resists change',
      title: 'A monolithic dimension is hard to evolve and audit',
      body: [
        `A classic warehouse packs everything about a customer into one wide <code>dim_customer</code> — the business key, name, address, tier, segment, source-system fields, all in a single table that is <b>updated in place</b> as attributes change. It is comfortable to query, but brittle to <em>evolve</em>: a new source system, a new attribute, a changed grain all mean <b>altering a central, heavily-depended-on table</b>.`,
        `It is also hard to <b>audit</b>. Because attributes are overwritten, "what did this customer's record look like, and where did each field come from, on that load date?" is not reliably answerable. As the business grows to many source systems feeding one model, the monolith becomes the bottleneck for both change and traceability.`,
      ],
      callout: { kind: 'warn', text: 'A wide, update-in-place dimension couples identity, relationships and description into one table — brittle to evolve and hard to audit as sources multiply.' },
      metrics: { hubs: 0, linksV: 0, satellites: 0 },
      scene: { view: 'problem', note: 'One monolithic dim_customer holding keys, descriptive fields and relationships together, updated in place — brittle and hard to audit.' },
    },
    { // 1 TECHNIQUE — hub
      chapter: 'technique', short: 'The hub = a key',
      title: 'A hub isolates the business key',
      body: [
        `Data Vault splits that monolith into three node types, and the first is the <span class="term">hub</span>. A hub holds <b>nothing but the business key</b> and its identity plumbing: the natural key (e.g. <code>customer_id</code>), a surrogate hash key, a <code>load_date</code> and a <code>record_source</code>. No names, no addresses, no descriptive attributes at all.`,
        `The hub is the <b>stable anchor of identity</b>. Because it is just the key, it almost never changes shape, and every other node attaches to it. <code>Hub_Customer</code>, <code>Hub_Product</code>, <code>Hub_Order</code> — one per core business concept. Separating identity from everything else is what lets the rest of the model evolve freely around it.`,
      ],
      callout: { kind: 'insight', text: 'A hub is a business key and nothing else — a stable identity anchor. Strip description and relationships away so the key never has to change.' },
      metrics: { hubs: 1, linksV: 0, satellites: 0 },
      scene: { view: 'hub', note: 'A single hub: the business key customer_id with its hash key, load_date and record_source — pure, stable identity.' },
    },
    { // 2 TECHNIQUE — link
      chapter: 'technique', short: 'The link = a relationship',
      title: 'A link records a relationship between hubs',
      body: [
        `Relationships are not foreign keys buried in a table — they are their own node type: the <span class="term">link</span>. A link is an <b>insert-only association</b> between two or more hubs, holding just their hash keys plus a <code>load_date</code> and <code>record_source</code>. <code>Link_Order</code> joins <code>Hub_Customer</code> and <code>Hub_Product</code> to record "this customer ordered this product".`,
        `Modeling relationships as standalone nodes is what makes the vault <b>flexible</b>. A many-to-many, a relationship that changes over time, a brand-new association discovered later — all are just <b>another link inserted</b>, with no change to the hubs it connects. The grain of the model lives in its links, and new grains are additive.`,
      ],
      callout: { kind: 'tip', text: 'A link is a relationship as a first-class, insert-only node — just the hubs it connects. New or changing associations are new link rows, not altered tables.' },
      metrics: { hubs: 2, linksV: 1, satellites: 0 },
      scene: { view: 'link', note: 'Two hubs joined by a Link node: Link_Order associates Hub_Customer and Hub_Product, holding only their keys plus load metadata.' },
    },
    { // 3 TECHNIQUE — satellite
      chapter: 'technique', short: 'The satellite = context',
      title: 'A satellite holds time-stamped descriptive context',
      body: [
        `All the descriptive attributes the hub and link deliberately left out live in <span class="term">satellites</span>. A satellite hangs off a hub (or a link) and holds its descriptive context — name, tier, address — keyed by the parent's hash key <b>plus a <code>load_date</code></b>. Every change is a <b>new satellite row</b>, so a satellite is a complete, time-stamped version history of those attributes.`,
        `Satellites are where Data Vault's auditability comes from. Because they are <b>insert-only and load-date-stamped</b>, you can reconstruct exactly what the descriptive data was at any past load. You also split satellites by rate of change and by source — fast-changing tier in one, stable demographics in another — so each evolves on its own schedule off the same stable hub.`,
      ],
      callout: { kind: 'insight', text: 'A satellite is insert-only, load-date-stamped description hanging off a hub or link. New values are new rows, so history and source lineage are built in.' },
      metrics: { hubs: 1, linksV: 0, satellites: 2 },
      scene: { view: 'satellite', note: 'A hub with satellites hanging off it: descriptive attributes plus load_date, insert-only, so each change is a new versioned row.' },
    },
    { // 4 TECHNIQUE/TRADEOFF — the assembled vault
      chapter: 'tradeoff', short: 'Assemble the vault',
      title: 'Hubs, links and satellites make an auditable network',
      body: [
        `Put the three together and you get a small <b>network</b>: hubs at the centre as identity anchors, a link between them for the relationship, and satellites orbiting each hub (and the link) with the descriptive, versioned context. This is the <em>raw vault</em> — the auditable, insert-only core of the warehouse.`,
        `The trade-off is deliberate. The vault is <b>highly normalized</b>, so there are many more tables than a star schema and queries need more joins — you do <em>not</em> report directly off it. Instead the raw vault feeds query-friendly marts (often star schemas) built on top. You accept join-heavy storage and a presentation layer in exchange for a core that is auditable by construction and evolves purely by addition.`,
      ],
      callout: { kind: 'warn', text: 'A vault is many normalized, insert-only nodes: more joins, plus a mart layer on top for reporting. The payoff is a fully auditable, additively-evolving core.' },
      metrics: { hubs: 2, linksV: 1, satellites: 2 },
      scene: { view: 'model', note: 'A small vault assembled: two hubs, one link between them, and satellites orbiting each hub — the insert-only, auditable raw core.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Add, never alter',
      title: 'Insert-only, load-stamped, evolve by adding nodes',
      body: [
        `Data Vault decomposes a model into <b>hubs</b> (stable business keys), <b>links</b> (relationships between hubs) and <b>satellites</b> (time-stamped descriptive context). Everything is <b>insert-only and <code>load_date</code>-stamped</b>, so the core is auditable by construction — you can always reconstruct what was loaded, from where, and when.`,
        `And it evolves the way this whole section champions: by <b>addition, never alteration</b>. A new source, attribute or relationship is a new satellite, hub or link appended to the network — existing structures are untouched, exactly like the append-only logs and kept versions of the temporal, bitemporal and event-sourcing lessons. The pattern trades query simplicity for a warehouse core that scales in sources and auditability without rewrites.`,
      ],
      callout: { kind: 'insight', text: 'Hubs for keys, links for relationships, satellites for context — all insert-only and load-stamped. The model grows by adding nodes, never altering them.' },
      metrics: { hubs: 2, linksV: 1, satellites: 2 },
      scene: { view: 'recap', note: 'The Data Vault model: hubs, links and satellites forming an insert-only, load-stamped, additively-evolving auditable warehouse core.' },
    },
  ],
};
