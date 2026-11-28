/* content/schema-versioning.js — "Schema Versioning & Registry" as DATA. Its scene
   lives on the evolution canvas (engine/time2d.js): a central schema registry holds
   versioned schemas with IDs, producers and consumers connect to it, messages carry
   a schema-id, and the registry enforces a compatibility policy on every new version. */

export const schemaVersioningLesson = {
  id: 'schema-versioning',
  title: 'Schema Versioning & Registry',
  group: 'Evolution, Time & Scale',
  summary: 'When producers and consumers each carry their own copy of the schema they drift and misread each other. A schema registry gives every version a stable identity and ID, stores it centrally, and enforces a compatibility policy on every new version — rejecting a breaking one before it ships.',
  minutes: 7,
  level: 'advanced',
  metrics: ['versions', 'compat', 'schemaVer'],
  legend: [],
  goals: [
    { text: 'Without a shared source of truth, producers and consumers guess the schema', step: 0 },
    { text: 'A registry stores versioned schemas centrally and assigns each one an ID', step: 1 },
    { text: 'Every message carries a schema-id that points into the registry', step: 2 },
    { text: 'The registry enforces a compatibility policy and rejects a breaking version', step: 3 },
    { text: 'Approved versions form a compatible evolution chain: v1 → v2 → v3', step: 4 },
    { text: 'A registry turns the compatibility rules into an automatic gate everyone shares', step: 5 },
  ],

  steps: [
    { // 0 PROBLEM
      chapter: 'problem', short: 'Everyone guesses',
      title: 'Each side carries its own copy of the schema',
      body: [
        `When there is no shared source of truth, every service bakes in its <b>own copy</b> of the schema — a hand-written class, a struct, a parsing function. A producer updates its copy and starts writing a new shape; the consumers never got the memo and keep parsing the old one. Nobody agreed on what the data <em>is</em>.`,
        `The result is silent drift: fields appear that readers do not expect, fields vanish that readers still require, and a mismatch shows up as a parse error or, worse, a wrong value far downstream. The compatibility rules from the last lesson only help if everyone is checking against the <b>same</b> schema — and here no such schema exists in one place.`,
      ],
      callout: { kind: 'warn', text: 'If every service holds its own copy of the schema, they drift apart and misread each other. Compatibility rules need one shared definition to check against.' },
      metrics: { versions: 3, compat: 'none', schemaVer: 'v?' },
      scene: { view: 'problem', note: 'A producer and two consumers each hold a different, drifting copy of the schema — nobody agrees on the shape.' },
    },
    { // 1 TECHNIQUE — the registry
      chapter: 'technique', short: 'The registry',
      title: 'A central registry of versioned schemas',
      body: [
        `A <span class="term">schema registry</span> — Confluent Schema Registry, an Avro or Protobuf registry — is a service that stores schemas centrally. Each schema is registered under a <b>subject</b>, and every change creates a new immutable <b>version</b> with a stable <b>ID</b>: <code>v1</code>, <code>v2</code>, <code>v3</code>, each a frozen definition the registry hands back on request.`,
        `Now there is exactly one source of truth. Producers register the schema they write and get back its ID; consumers fetch a schema by ID to parse with. The schema stops living inside each service's code and lives in one versioned store that every side agrees on — the same role a central catalog plays for tables.`,
      ],
      callout: { kind: 'insight', text: 'The registry is the single source of truth: every schema version is registered once, frozen, and given an ID that producers and consumers both resolve against.' },
      metrics: { versions: 3, compat: 'backward', schemaVer: 'v3' },
      scene: { view: 'registry', note: 'A central registry holds v1, v2, v3 as frozen versions; producers and consumers connect to it instead of hard-coding the schema.' },
    },
    { // 2 TECHNIQUE — the schema-id
      chapter: 'technique', short: 'The schema-id',
      title: 'Every message carries a schema-id',
      body: [
        `The link between a record and its definition is a small <span class="term">schema-id</span> written into each message. A producer serializes a record and prepends the ID of the exact schema version it used; the bytes on the wire say, in effect, "parse me with version <code>v2</code>."`,
        `A consumer reads the ID first, fetches that version from the registry (caching it), and parses the payload with precisely the schema that wrote it. There is no guessing and no drift: even a record written months ago, under a version nobody runs any more, is still readable because its ID resolves to a schema the registry has kept. The ID is tiny; the schema it points to can be large and is fetched once.`,
      ],
      callout: { kind: 'tip', text: 'A record carries only a schema-id, not the whole schema. The consumer resolves the ID against the registry and parses with the exact version that wrote the data.' },
      metrics: { versions: 3, compat: 'backward', schemaVer: 'v2' },
      scene: { view: 'id', note: 'A message carries schema-id=v2; the consumer resolves it against the registry row to get the exact writing schema.' },
    },
    { // 3 TECHNIQUE — enforcement
      chapter: 'technique', short: 'Enforcement',
      title: 'The registry rejects a breaking version',
      body: [
        `The registry's real power is that it does not just store versions — it <b>enforces a compatibility policy</b> on every new one. Each subject is configured with a mode (<code>BACKWARD</code>, <code>FORWARD</code>, <code>FULL</code>), and when a producer tries to register a new schema, the registry checks it against the previous version(s) under that policy.`,
        `A compatible change — a new optional field — is accepted and becomes the next version. A <b>breaking</b> change — dropping a required field, a rename, a retype — is <b>rejected at registration time</b>, before a single bad message is written. The compatibility rules stop being a convention people might forget and become an automatic gate the whole organization runs against.`,
      ],
      callout: { kind: 'warn', text: 'A breaking v4 never reaches production: the registry checks it against the policy at registration and refuses it, failing the deploy early instead of corrupting data.' },
      metrics: { versions: 3, compat: 'full', schemaVer: 'v3' },
      scene: { view: 'enforce', note: 'A breaking v4 is submitted and the registry rejects it against the compatibility policy — the check fails before anything ships.' },
    },
    { // 4 TECHNIQUE — the evolution chain
      chapter: 'technique', short: 'Evolution chain',
      title: 'Approved versions form a compatible chain',
      body: [
        `Because every accepted version passed the policy against its predecessor, the stored history is a <b>chain of compatible steps</b>: <code>v1 → v2 → v3</code>, each a safe, additive evolution of the one before. The registry is not just a bag of schemas; it is a verified lineage where every arrow is guaranteed compatible.`,
        `That lineage is what makes long-lived data trustworthy. A consumer can read any record from any point in the chain, and an operator can reason about which versions can coexist just by looking at the policy. The registry has turned "we were careful" into "it is provably compatible, version by version."`,
      ],
      callout: { kind: 'insight', text: 'The version history is a verified chain — v1 → v2 → v3 — where every step passed the compatibility gate, so any record from any version stays readable.' },
      metrics: { versions: 3, compat: 'full', schemaVer: 'v3' },
      scene: { view: 'evolution', note: 'The accepted versions as a done track v1 → v2 → v3, each a compatibility-checked step.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Identity + enforcement',
      title: 'Give each version an identity, enforce it centrally',
      body: [
        `Schema versioning is two ideas working together. First, <b>identity</b>: every version is frozen, stored centrally, and given an ID, so a record can always point at the exact definition that wrote it. Second, <b>enforcement</b>: the registry checks every new version against a compatibility policy and rejects the ones that would break readers.`,
        `Together they close the loop that began with expand/contract and the compatibility rules: evolution is now safe <em>and</em> verified. Producers and consumers agree because they resolve the same IDs; they stay compatible because the registry will not let an incompatible version in. The schema has become a governed, versioned contract rather than a copy each service guesses at.`,
      ],
      callout: { kind: 'insight', text: 'A registry gives each schema version an identity and enforces compatibility on the next. Agreement by ID, safety by policy — evolution becomes a governed contract.' },
      metrics: { versions: 3, compat: 'full', schemaVer: 'v3' },
      scene: { view: 'recap', note: 'The registry as the hub: identity via IDs for all sides, plus an enforced compatibility chain v1 → v2 → v3.' },
    },
  ],
};
