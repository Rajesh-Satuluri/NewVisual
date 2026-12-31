/* catalog.js — Data Modeling curriculum (122 concepts, 11 sections).
   Sibling course to db-scale; shares the Designed-to-Scale engine. 'built' marks
   lessons with a full implementation; the rest are navigable placeholders. */
export const CATALOG = [
  {
    "n": "01",
    "name": "Modeling Foundations",
    "items": [
      {
        "slug": "data-model-basics",
        "title": "Data Model Basics",
        "icon": "🎯",
        "built": true
      },
      {
        "slug": "conceptual-logical-physical",
        "title": "Conceptual · Logical · Physical",
        "icon": "🧱",
        "built": true
      },
      {
        "slug": "entities-attributes",
        "title": "Entities & Attributes",
        "icon": "🧩",
        "built": true
      },
      {
        "slug": "relationships-cardinality",
        "title": "Relationships & Cardinality",
        "icon": "🔗",
        "built": true
      },
      {
        "slug": "keys-identifiers",
        "title": "Keys & Identifiers",
        "icon": "🔑",
        "built": true
      },
      {
        "slug": "three-schema-architecture",
        "title": "Three-Schema Architecture",
        "icon": "🏛️",
        "built": true
      },
      {
        "slug": "modeling-notations",
        "title": "Modeling Notations",
        "icon": "✒️",
        "built": true
      },
      {
        "slug": "data-types-domains",
        "title": "Data Types & Domains",
        "icon": "🔤",
        "built": true
      },
      {
        "slug": "null-semantics",
        "title": "Null Semantics",
        "icon": "⬜",
        "built": true
      },
      {
        "slug": "business-rules",
        "title": "Business Rules & Constraints",
        "icon": "📜",
        "built": true
      },
      {
        "slug": "weak-strong-entities",
        "title": "Weak & Strong Entities",
        "icon": "🫥",
        "built": true
      },
      {
        "slug": "model-smells",
        "title": "Model Smells & Quality",
        "icon": "🧪",
        "built": true
      }
    ]
  },
  {
    "n": "02",
    "name": "ER & Relational Design",
    "items": [
      {
        "slug": "er-to-relational",
        "title": "ER → Relational Mapping",
        "icon": "🔁",
        "built": true
      },
      {
        "slug": "associative-entities",
        "title": "Associative Entities",
        "icon": "🧷",
        "built": true
      },
      {
        "slug": "supertype-subtype",
        "title": "Supertype / Subtype",
        "icon": "🧬",
        "built": true
      },
      {
        "slug": "functional-dependencies",
        "title": "Functional Dependencies",
        "icon": "➡️",
        "built": true
      },
      {
        "slug": "first-normal-form",
        "title": "First Normal Form (1NF)",
        "icon": "1️⃣",
        "built": true
      },
      {
        "slug": "second-normal-form",
        "title": "Second Normal Form (2NF)",
        "icon": "2️⃣",
        "built": true
      },
      {
        "slug": "third-normal-form",
        "title": "Third Normal Form (3NF)",
        "icon": "3️⃣",
        "built": true
      },
      {
        "slug": "bcnf",
        "title": "Boyce–Codd Normal Form",
        "icon": "🅱️",
        "built": true
      },
      {
        "slug": "higher-normal-forms",
        "title": "4NF & 5NF",
        "icon": "🔢",
        "built": true
      },
      {
        "slug": "denormalization",
        "title": "Denormalization Tradeoffs",
        "icon": "⚖️",
        "built": true
      },
      {
        "slug": "surrogate-natural-keys",
        "title": "Surrogate vs Natural Keys",
        "icon": "🆔",
        "built": true
      },
      {
        "slug": "referential-integrity",
        "title": "Referential Integrity",
        "icon": "🔒",
        "built": true
      },
      {
        "slug": "indexing-the-model",
        "title": "Indexing the Model",
        "icon": "🗂️",
        "built": true
      },
      {
        "slug": "constraints-triggers",
        "title": "Constraints & Triggers",
        "icon": "🧯",
        "built": true
      }
    ]
  },
  {
    "n": "03",
    "name": "Dimensional Modeling",
    "items": [
      {
        "slug": "oltp-vs-olap",
        "title": "OLTP vs OLAP",
        "icon": "🔀",
        "built": true
      },
      {
        "slug": "star-schema",
        "title": "Star Schema",
        "icon": "⭐",
        "built": true
      },
      {
        "slug": "snowflake-schema",
        "title": "Snowflake Schema",
        "icon": "❄️",
        "built": true
      },
      {
        "slug": "fact-tables",
        "title": "Fact Tables",
        "icon": "📊",
        "built": true
      },
      {
        "slug": "fact-table-types",
        "title": "Transaction · Periodic · Accumulating",
        "icon": "📈",
        "built": true
      },
      {
        "slug": "dimension-tables",
        "title": "Dimension Tables",
        "icon": "📁",
        "built": true
      },
      {
        "slug": "grain",
        "title": "Declaring the Grain",
        "icon": "🌾",
        "built": true
      },
      {
        "slug": "conformed-dimensions",
        "title": "Conformed Dimensions",
        "icon": "🧭",
        "built": true
      },
      {
        "slug": "scd-overview",
        "title": "Slowly-Changing Dimensions",
        "icon": "🕰️",
        "built": true
      },
      {
        "slug": "scd-types",
        "title": "SCD Types 0–7",
        "icon": "🔢",
        "built": true
      },
      {
        "slug": "degenerate-junk-dimensions",
        "title": "Degenerate & Junk Dimensions",
        "icon": "🎛️",
        "built": true
      },
      {
        "slug": "bridge-tables",
        "title": "Bridge Tables",
        "icon": "🌉",
        "built": true
      },
      {
        "slug": "role-playing-dimensions",
        "title": "Role-Playing Dimensions",
        "icon": "🎭",
        "built": true
      },
      {
        "slug": "bus-matrix",
        "title": "Kimball Bus Matrix",
        "icon": "🚌",
        "built": true
      },
      {
        "slug": "aggregate-tables",
        "title": "Aggregate Tables",
        "icon": "🧮",
        "built": true
      },
      {
        "slug": "factless-facts",
        "title": "Factless Fact Tables",
        "icon": "🫧",
        "built": true
      }
    ]
  },
  {
    "n": "04",
    "name": "NoSQL & Access-Pattern Modeling",
    "items": [
      {
        "slug": "query-first-design",
        "title": "Query-First Design",
        "icon": "❓",
        "built": true
      },
      {
        "slug": "document-modeling",
        "title": "Document Modeling",
        "icon": "📄",
        "built": true
      },
      {
        "slug": "embedding-vs-referencing",
        "title": "Embedding vs Referencing",
        "icon": "🪆",
        "built": true
      },
      {
        "slug": "key-value-modeling",
        "title": "Key-Value Modeling",
        "icon": "🗝️",
        "built": true
      },
      {
        "slug": "wide-column-modeling",
        "title": "Wide-Column Modeling",
        "icon": "🏛️",
        "built": true
      },
      {
        "slug": "partition-clustering-keys",
        "title": "Partition & Clustering Keys",
        "icon": "🧱",
        "built": true
      },
      {
        "slug": "single-table-design",
        "title": "Single-Table Design",
        "icon": "🍱",
        "built": true
      },
      {
        "slug": "secondary-indexes-nosql",
        "title": "Secondary Indexes (GSI/LSI)",
        "icon": "🗂️",
        "built": true
      },
      {
        "slug": "materialized-aggregates",
        "title": "Materialized Aggregates",
        "icon": "🧊",
        "built": true
      },
      {
        "slug": "write-vs-read-optimization",
        "title": "Write vs Read Optimization",
        "icon": "✍️",
        "built": true
      },
      {
        "slug": "polyglot-persistence",
        "title": "Polyglot Persistence",
        "icon": "🗣️",
        "built": true
      },
      {
        "slug": "hot-key-handling",
        "title": "Hot Keys & Write Sharding",
        "icon": "🔥",
        "built": true
      },
      {
        "slug": "time-series-modeling",
        "title": "Time-Series Modeling",
        "icon": "⏱️",
        "built": true
      }
    ]
  },
  {
    "n": "05",
    "name": "Graph & Semantic Models",
    "items": [
      {
        "slug": "property-graphs",
        "title": "Property Graphs",
        "icon": "🕸️",
        "built": true
      },
      {
        "slug": "nodes-edges-properties",
        "title": "Nodes · Edges · Properties",
        "icon": "🔵",
        "built": true
      },
      {
        "slug": "rdf-triples",
        "title": "RDF & Triples",
        "icon": "🔺",
        "built": true
      },
      {
        "slug": "relationships-first-class",
        "title": "Relationships as First-Class",
        "icon": "🔗",
        "built": true
      },
      {
        "slug": "graph-vs-relational",
        "title": "Graph vs Relational Traversal",
        "icon": "🧭",
        "built": true
      },
      {
        "slug": "ontologies",
        "title": "Ontologies & Taxonomies",
        "icon": "🧠",
        "built": true
      },
      {
        "slug": "semantic-layer",
        "title": "Semantic / Metrics Layer",
        "icon": "📐",
        "built": true
      },
      {
        "slug": "entity-resolution",
        "title": "Entity Resolution",
        "icon": "🧩",
        "built": true
      },
      {
        "slug": "knowledge-graphs",
        "title": "Knowledge Graphs",
        "icon": "🌐",
        "built": true
      },
      {
        "slug": "hierarchies-trees",
        "title": "Modeling Hierarchies & Trees",
        "icon": "🌳",
        "built": true
      }
    ]
  },
  {
    "n": "06",
    "name": "Evolution, Time & Scale",
    "items": [
      {
        "slug": "schema-migration",
        "title": "Schema Migration Patterns",
        "icon": "🚜",
        "built": true
      },
      {
        "slug": "expand-contract",
        "title": "Expand / Contract Migration",
        "icon": "↔️",
        "built": true
      },
      {
        "slug": "schema-compatibility",
        "title": "Backward / Forward Compatibility",
        "icon": "🔄",
        "built": true
      },
      {
        "slug": "schema-versioning",
        "title": "Schema Versioning & Registry",
        "icon": "🏷️",
        "built": true
      },
      {
        "slug": "temporal-tables",
        "title": "Temporal Tables",
        "icon": "⏳",
        "built": true
      },
      {
        "slug": "bitemporal-modeling",
        "title": "Bitemporal Modeling",
        "icon": "⌛",
        "built": true
      },
      {
        "slug": "event-modeling",
        "title": "Event / Append-Only Modeling",
        "icon": "📜",
        "built": true
      },
      {
        "slug": "data-vault",
        "title": "Data Vault",
        "icon": "🏦",
        "built": true
      },
      {
        "slug": "inmon-vs-kimball",
        "title": "Inmon vs Kimball",
        "icon": "🏗️",
        "built": true
      },
      {
        "slug": "medallion-architecture",
        "title": "Medallion Architecture",
        "icon": "🥇",
        "built": true
      },
      {
        "slug": "partitioning-for-scale",
        "title": "Partitioning for Scale",
        "icon": "🪓",
        "built": true
      },
      {
        "slug": "cdc-modeling",
        "title": "Change Data Capture Modeling",
        "icon": "🔁",
        "built": true
      }
    ]
  },
  {
    "n": "07",
    "name": "Product Analytics Modeling",
    "items": [
      {
        "slug": "event-tracking-schema",
        "title": "Event & Telemetry Schemas",
        "icon": "📡",
        "built": true
      },
      {
        "slug": "sessionization",
        "title": "Sessionization",
        "icon": "⏱️",
        "built": true
      },
      {
        "slug": "active-users-cumulative",
        "title": "DAU / MAU & Cumulative Tables",
        "icon": "📈",
        "built": true
      },
      {
        "slug": "retention-cohorts",
        "title": "Retention & Cohorts",
        "icon": "🔁",
        "built": true
      },
      {
        "slug": "funnel-analysis",
        "title": "Funnel Analysis",
        "icon": "🔻",
        "built": true
      },
      {
        "slug": "experiment-data-model",
        "title": "A/B Experiment Data",
        "icon": "🧪",
        "built": true
      },
      {
        "slug": "sql-window-patterns",
        "title": "SQL Patterns on the Model",
        "icon": "🪟",
        "built": true
      },
      {
        "slug": "late-arriving-idempotent-loads",
        "title": "Late Data & Idempotent Loads",
        "icon": "🕰️",
        "built": true
      },
      {
        "slug": "lakehouse-table-formats",
        "title": "Lakehouse Table Formats",
        "icon": "🏞️",
        "built": true
      },
      {
        "slug": "data-contracts-quality",
        "title": "Data Contracts & Quality",
        "icon": "📝",
        "built": true
      }
    ]
  },
  {
    "n": "08",
    "name": "Application Data Patterns",
    "items": [
      {
        "slug": "ledger-money-modeling",
        "title": "Money & Ledgers",
        "icon": "💰",
        "built": true
      },
      {
        "slug": "multi-tenancy",
        "title": "Multi-Tenancy",
        "icon": "🏢",
        "built": true
      },
      {
        "slug": "id-generation",
        "title": "ID Generation",
        "icon": "🔢",
        "built": true
      },
      {
        "slug": "soft-delete-audit-gdpr",
        "title": "Soft Delete, Audit & GDPR",
        "icon": "🗑️",
        "built": true
      },
      {
        "slug": "polymorphic-eav-json",
        "title": "Polymorphism, EAV & JSON",
        "icon": "🧩",
        "built": true
      },
      {
        "slug": "permissions-rbac",
        "title": "Permissions & RBAC",
        "icon": "🛡️",
        "built": true
      },
      {
        "slug": "booking-inventory",
        "title": "Bookings & Inventory",
        "icon": "📅",
        "built": true
      },
      {
        "slug": "timezones-timestamps",
        "title": "Time Zones & Timestamps",
        "icon": "🌐",
        "built": true
      }
    ]
  },
  {
    "n": "09",
    "name": "Interview Case Studies",
    "items": [
      {
        "slug": "case-social-feed",
        "title": "Case: Social Feed & Likes",
        "icon": "📸",
        "built": true
      },
      {
        "slug": "case-ride-sharing",
        "title": "Case: Ride-Sharing Trips",
        "icon": "🚕",
        "built": true
      },
      {
        "slug": "case-home-rentals",
        "title": "Case: Home-Rental Marketplace",
        "icon": "🏠",
        "built": true
      },
      {
        "slug": "case-music-streaming",
        "title": "Case: Music Streaming Plays",
        "icon": "🎧",
        "built": true
      },
      {
        "slug": "case-ecommerce-orders",
        "title": "Case: E-commerce Orders",
        "icon": "🛒",
        "built": true
      },
      {
        "slug": "case-chat-messaging",
        "title": "Case: Chat & Messaging",
        "icon": "💬",
        "built": true
      },
      {
        "slug": "case-payments",
        "title": "Case: Payments Platform",
        "icon": "💳",
        "built": true
      },
      {
        "slug": "case-ad-attribution",
        "title": "Case: Ad Clicks & Attribution",
        "icon": "📣",
        "built": true
      }
    ]
  },
  {
    "n": "10",
    "name": "Interactive Labs",
    "items": [
      {
        "slug": "normalization-lab",
        "title": "Normalization Lab",
        "icon": "🧪",
        "built": true
      },
      {
        "slug": "scd-lab",
        "title": "Slowly-Changing Dimension Lab",
        "icon": "🕰️",
        "built": true
      },
      {
        "slug": "single-table-lab",
        "title": "Single-Table Design Lab",
        "icon": "🍱",
        "built": true
      },
      {
        "slug": "er-builder-lab",
        "title": "ER Builder Lab",
        "icon": "🧩",
        "built": true
      },
      {
        "slug": "star-schema-query-lab",
        "title": "Star-Schema Query Lab",
        "icon": "⭐",
        "built": true
      },
      {
        "slug": "schema-evolution-lab",
        "title": "Schema Evolution Lab",
        "icon": "🚜",
        "built": true
      },
      {
        "slug": "end-to-end-model-simulator",
        "title": "End-to-End Model Simulator",
        "icon": "🎛️",
        "built": true
      },
      {
        "slug": "sql-practice-joins",
        "title": "SQL Practice: Joins & Aggregates",
        "icon": "🧮",
        "built": true
      },
      {
        "slug": "sql-practice-windows",
        "title": "SQL Practice: Window Functions",
        "icon": "🪟",
        "built": true
      },
      {
        "slug": "sql-practice-metrics",
        "title": "SQL Practice: Product Metrics",
        "icon": "📈",
        "built": true
      }
    ]
  },
  {
    "n": "11",
    "name": "Mastery & Review",
    "items": [
      {
        "slug": "concept-map",
        "title": "Concept Map",
        "icon": "🗺️",
        "built": true
      },
      {
        "slug": "modeling-roadmap",
        "title": "Data Modeling Roadmap",
        "icon": "🧭",
        "built": true
      },
      {
        "slug": "kimball-inmon-vault",
        "title": "Kimball · Inmon · Data Vault",
        "icon": "⚖️",
        "built": true
      },
      {
        "slug": "modeling-cheat-sheet",
        "title": "Cheat Sheet",
        "icon": "📝",
        "built": true
      },
      {
        "slug": "interview-center",
        "title": "Interview Center",
        "icon": "🎤",
        "built": true
      },
      {
        "slug": "mock-modeling-interview",
        "title": "Mock Modeling Interview",
        "icon": "🗣️",
        "built": true
      },
      {
        "slug": "modeling-quiz",
        "title": "Quiz",
        "icon": "❓",
        "built": true
      },
      {
        "slug": "modeling-glossary",
        "title": "Glossary",
        "icon": "📖",
        "built": true
      },
      {
        "slug": "normal-forms-reference",
        "title": "Normal Forms Reference",
        "icon": "🔢",
        "built": true
      }
    ]
  }
];

export const TOTAL = 122;
export const BUILT_COUNT = 122;
