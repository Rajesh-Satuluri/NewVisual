/* app.js — the Data Modeling course shell: top bar · course tree · lesson workspace · narrative.
   Three exemplar lessons are fully built; every other catalog concept is navigable
   as a graceful "not built yet" placeholder so the whole curriculum validates.
   Shares the Designed-to-Scale isometric engine with the db-scale course verbatim. */
import { h, mount } from './engine/h.js';
import { createStore } from './engine/store.js';
import { onRoute, go, parseHash } from './engine/router.js';
import { createFlowSystem } from './engine/flows.js';
import { createBeatPlayer, autoBeats } from './engine/beats.js';
import { fitScene, contentBox } from './engine/layout.js';
import { renderCalc, renderMyth, renderCheck, renderQuiz, loadChecks } from './db/learn-cards.js';
import { renderTasks } from './db/lab-tasks.js';
import { renderDataModelBasicsScene } from './db/data-model-basics-scene.js';
import { renderConceptualLogicalPhysicalScene } from './db/conceptual-logical-physical-scene.js';
import { renderEntitiesAttributesScene } from './db/entities-attributes-scene.js';
import { renderRelationshipsCardinalityScene } from './db/relationships-cardinality-scene.js';
import { renderKeysIdentifiersScene } from './db/keys-identifiers-scene.js';
import { renderThreeSchemaArchitectureScene } from './db/three-schema-architecture-scene.js';
import { renderModelingNotationsScene } from './db/modeling-notations-scene.js';
import { renderDataTypesDomainsScene } from './db/data-types-domains-scene.js';
import { renderNullSemanticsScene } from './db/null-semantics-scene.js';
import { renderBusinessRulesScene } from './db/business-rules-scene.js';
import { renderWeakStrongEntitiesScene } from './db/weak-strong-entities-scene.js';
import { renderModelSmellsScene } from './db/model-smells-scene.js';
import { renderErToRelationalScene } from './db/er-to-relational-scene.js';
import { renderAssociativeEntitiesScene } from './db/associative-entities-scene.js';
import { renderSupertypeSubtypeScene } from './db/supertype-subtype-scene.js';
import { renderFunctionalDependenciesScene } from './db/functional-dependencies-scene.js';
import { renderFirstNormalFormScene } from './db/first-normal-form-scene.js';
import { renderSecondNormalFormScene } from './db/second-normal-form-scene.js';
import { renderThirdNormalFormScene } from './db/third-normal-form-scene.js';
import { renderBcnfScene } from './db/bcnf-scene.js';
import { renderHigherNormalFormsScene } from './db/higher-normal-forms-scene.js';
import { renderDenormalizationScene } from './db/denormalization-scene.js';
import { renderSurrogateNaturalKeysScene } from './db/surrogate-natural-keys-scene.js';
import { renderReferentialIntegrityScene } from './db/referential-integrity-scene.js';
import { renderIndexingTheModelScene } from './db/indexing-the-model-scene.js';
import { renderConstraintsTriggersScene } from './db/constraints-triggers-scene.js';
import { renderOltpVsOlapScene } from './db/oltp-vs-olap-scene.js';
import { renderSnowflakeSchemaScene } from './db/snowflake-schema-scene.js';
import { renderFactTablesScene } from './db/fact-tables-scene.js';
import { renderFactTableTypesScene } from './db/fact-table-types-scene.js';
import { renderDimensionTablesScene } from './db/dimension-tables-scene.js';
import { renderGrainScene } from './db/grain-scene.js';
import { renderConformedDimensionsScene } from './db/conformed-dimensions-scene.js';
import { renderScdOverviewScene } from './db/scd-overview-scene.js';
import { renderScdTypesScene } from './db/scd-types-scene.js';
import { renderDegenerateJunkDimensionsScene } from './db/degenerate-junk-dimensions-scene.js';
import { renderBridgeTablesScene } from './db/bridge-tables-scene.js';
import { renderRolePlayingDimensionsScene } from './db/role-playing-dimensions-scene.js';
import { renderBusMatrixScene } from './db/bus-matrix-scene.js';
import { renderAggregateTablesScene } from './db/aggregate-tables-scene.js';
import { renderFactlessFactsScene } from './db/factless-facts-scene.js';
import { renderDocumentModelingScene } from './db/document-modeling-scene.js';
import { renderSingleTableDesignScene } from './db/single-table-design-scene.js';
import { renderQueryFirstDesignScene } from './db/query-first-design-scene.js';
import { renderEmbeddingVsReferencingScene } from './db/embedding-vs-referencing-scene.js';
import { renderKeyValueModelingScene } from './db/key-value-modeling-scene.js';
import { renderWideColumnModelingScene } from './db/wide-column-modeling-scene.js';
import { renderPartitionClusteringKeysScene } from './db/partition-clustering-keys-scene.js';
import { renderSecondaryIndexesNosqlScene } from './db/secondary-indexes-nosql-scene.js';
import { renderMaterializedAggregatesScene } from './db/materialized-aggregates-scene.js';
import { renderWriteVsReadOptimizationScene } from './db/write-vs-read-optimization-scene.js';
import { renderPolyglotPersistenceScene } from './db/polyglot-persistence-scene.js';
import { renderHotKeyHandlingScene } from './db/hot-key-handling-scene.js';
import { renderTimeSeriesModelingScene } from './db/time-series-modeling-scene.js';
import { renderPropertyGraphsScene } from './db/property-graphs-scene.js';
import { renderGraphVsRelationalScene } from './db/graph-vs-relational-scene.js';
import { renderNodesEdgesPropertiesScene } from './db/nodes-edges-properties-scene.js';
import { renderRdfTriplesScene } from './db/rdf-triples-scene.js';
import { renderRelationshipsFirstClassScene } from './db/relationships-first-class-scene.js';
import { renderOntologiesScene } from './db/ontologies-scene.js';
import { renderSemanticLayerScene } from './db/semantic-layer-scene.js';
import { renderEntityResolutionScene } from './db/entity-resolution-scene.js';
import { renderKnowledgeGraphsScene } from './db/knowledge-graphs-scene.js';
import { renderHierarchiesTreesScene } from './db/hierarchies-trees-scene.js';
import { renderSchemaMigrationScene } from './db/schema-migration-scene.js';
import { renderTemporalTablesScene } from './db/temporal-tables-scene.js';
import { renderCdcModelingScene } from './db/cdc-modeling-scene.js';
import { renderExpandContractScene } from './db/expand-contract-scene.js';
import { renderSchemaCompatibilityScene } from './db/schema-compatibility-scene.js';
import { renderSchemaVersioningScene } from './db/schema-versioning-scene.js';
import { renderBitemporalModelingScene } from './db/bitemporal-modeling-scene.js';
import { renderEventModelingScene } from './db/event-modeling-scene.js';
import { renderDataVaultScene } from './db/data-vault-scene.js';
import { renderInmonVsKimballScene } from './db/inmon-vs-kimball-scene.js';
import { renderMedallionArchitectureScene } from './db/medallion-architecture-scene.js';
import { renderPartitioningForScaleScene } from './db/partitioning-for-scale-scene.js';
import { renderStarSchemaScene } from './db/star-schema-scene.js';
import { renderNormalizationLabScene } from './db/normalization-lab-scene.js';
import { renderScdLabScene } from './db/scd-lab-scene.js';
import { renderSingleTableLabScene } from './db/single-table-lab-scene.js';
import { renderStarSchemaQueryLabScene } from './db/star-schema-query-lab-scene.js';
import { renderSqlPracticeJoinsScene } from './db/sql-practice-joins-scene.js';
import { renderSqlPracticeWindowsScene } from './db/sql-practice-windows-scene.js';
import { renderSqlPracticeMetricsScene } from './db/sql-practice-metrics-scene.js';
import { renderErBuilderLabScene } from './db/er-builder-lab-scene.js';
import { renderEndToEndModelSimulatorScene } from './db/end-to-end-model-simulator-scene.js';
import { renderSchemaEvolutionLabScene } from './db/schema-evolution-lab-scene.js';
import { renderConceptMapScene } from './db/concept-map-scene.js';
import { renderModelingRoadmapScene } from './db/modeling-roadmap-scene.js';
import { renderNormalFormsReferenceScene } from './db/normal-forms-reference-scene.js';
import { renderEventTrackingSchemaScene } from './db/event-tracking-schema-scene.js';
import { renderSessionizationScene } from './db/sessionization-scene.js';
import { renderActiveUsersCumulativeScene } from './db/active-users-cumulative-scene.js';
import { renderRetentionCohortsScene } from './db/retention-cohorts-scene.js';
import { renderFunnelAnalysisScene } from './db/funnel-analysis-scene.js';
import { renderExperimentDataModelScene } from './db/experiment-data-model-scene.js';
import { renderSqlWindowPatternsScene } from './db/sql-window-patterns-scene.js';
import { renderLateArrivingIdempotentLoadsScene } from './db/late-arriving-idempotent-loads-scene.js';
import { renderLakehouseTableFormatsScene } from './db/lakehouse-table-formats-scene.js';
import { renderDataContractsQualityScene } from './db/data-contracts-quality-scene.js';
import { renderLedgerMoneyModelingScene } from './db/ledger-money-modeling-scene.js';
import { renderMultiTenancyScene } from './db/multi-tenancy-scene.js';
import { renderIdGenerationScene } from './db/id-generation-scene.js';
import { renderSoftDeleteAuditGdprScene } from './db/soft-delete-audit-gdpr-scene.js';
import { renderPolymorphicEavJsonScene } from './db/polymorphic-eav-json-scene.js';
import { renderPermissionsRbacScene } from './db/permissions-rbac-scene.js';
import { renderBookingInventoryScene } from './db/booking-inventory-scene.js';
import { renderTimezonesTimestampsScene } from './db/timezones-timestamps-scene.js';
import { renderCaseSocialFeedScene } from './db/case-social-feed-scene.js';
import { renderCaseRideSharingScene } from './db/case-ride-sharing-scene.js';
import { renderCaseHomeRentalsScene } from './db/case-home-rentals-scene.js';
import { renderCaseMusicStreamingScene } from './db/case-music-streaming-scene.js';
import { renderCaseEcommerceOrdersScene } from './db/case-ecommerce-orders-scene.js';
import { renderCaseChatMessagingScene } from './db/case-chat-messaging-scene.js';
import { renderCasePaymentsScene } from './db/case-payments-scene.js';
import { renderCaseAdAttributionScene } from './db/case-ad-attribution-scene.js';
import { renderKimballInmonVaultScene } from './db/kimball-inmon-vault-scene.js';
import { renderModelingCheatSheetScene } from './db/modeling-cheat-sheet-scene.js';
import { renderModelingGlossaryScene } from './db/modeling-glossary-scene.js';
import { renderModelingQuizScene } from './db/modeling-quiz-scene.js';
import { renderInterviewCenterScene } from './db/interview-center-scene.js';
import { renderMockModelingInterviewScene } from './db/mock-modeling-interview-scene.js';
import { renderHud, renderLegend } from './db/hud.js';
import { icon } from './engine/icons.js';
import { dataModelBasicsLesson } from './content/data-model-basics.js';
import { conceptualLogicalPhysicalLesson } from './content/conceptual-logical-physical.js';
import { entitiesAttributesLesson } from './content/entities-attributes.js';
import { relationshipsCardinalityLesson } from './content/relationships-cardinality.js';
import { keysIdentifiersLesson } from './content/keys-identifiers.js';
import { threeSchemaArchitectureLesson } from './content/three-schema-architecture.js';
import { modelingNotationsLesson } from './content/modeling-notations.js';
import { dataTypesDomainsLesson } from './content/data-types-domains.js';
import { nullSemanticsLesson } from './content/null-semantics.js';
import { businessRulesLesson } from './content/business-rules.js';
import { weakStrongEntitiesLesson } from './content/weak-strong-entities.js';
import { modelSmellsLesson } from './content/model-smells.js';
import { erToRelationalLesson } from './content/er-to-relational.js';
import { associativeEntitiesLesson } from './content/associative-entities.js';
import { supertypeSubtypeLesson } from './content/supertype-subtype.js';
import { functionalDependenciesLesson } from './content/functional-dependencies.js';
import { firstNormalFormLesson } from './content/first-normal-form.js';
import { secondNormalFormLesson } from './content/second-normal-form.js';
import { thirdNormalFormLesson } from './content/third-normal-form.js';
import { bcnfLesson } from './content/bcnf.js';
import { higherNormalFormsLesson } from './content/higher-normal-forms.js';
import { denormalizationLesson } from './content/denormalization.js';
import { surrogateNaturalKeysLesson } from './content/surrogate-natural-keys.js';
import { referentialIntegrityLesson } from './content/referential-integrity.js';
import { indexingTheModelLesson } from './content/indexing-the-model.js';
import { constraintsTriggersLesson } from './content/constraints-triggers.js';
import { oltpVsOlapLesson } from './content/oltp-vs-olap.js';
import { snowflakeSchemaLesson } from './content/snowflake-schema.js';
import { factTablesLesson } from './content/fact-tables.js';
import { factTableTypesLesson } from './content/fact-table-types.js';
import { dimensionTablesLesson } from './content/dimension-tables.js';
import { grainLesson } from './content/grain.js';
import { conformedDimensionsLesson } from './content/conformed-dimensions.js';
import { scdOverviewLesson } from './content/scd-overview.js';
import { scdTypesLesson } from './content/scd-types.js';
import { degenerateJunkDimensionsLesson } from './content/degenerate-junk-dimensions.js';
import { bridgeTablesLesson } from './content/bridge-tables.js';
import { rolePlayingDimensionsLesson } from './content/role-playing-dimensions.js';
import { busMatrixLesson } from './content/bus-matrix.js';
import { aggregateTablesLesson } from './content/aggregate-tables.js';
import { factlessFactsLesson } from './content/factless-facts.js';
import { documentModelingLesson } from './content/document-modeling.js';
import { singleTableDesignLesson } from './content/single-table-design.js';
import { queryFirstDesignLesson } from './content/query-first-design.js';
import { embeddingVsReferencingLesson } from './content/embedding-vs-referencing.js';
import { keyValueModelingLesson } from './content/key-value-modeling.js';
import { wideColumnModelingLesson } from './content/wide-column-modeling.js';
import { partitionClusteringKeysLesson } from './content/partition-clustering-keys.js';
import { secondaryIndexesNosqlLesson } from './content/secondary-indexes-nosql.js';
import { materializedAggregatesLesson } from './content/materialized-aggregates.js';
import { writeVsReadOptimizationLesson } from './content/write-vs-read-optimization.js';
import { polyglotPersistenceLesson } from './content/polyglot-persistence.js';
import { hotKeyHandlingLesson } from './content/hot-key-handling.js';
import { timeSeriesModelingLesson } from './content/time-series-modeling.js';
import { propertyGraphsLesson } from './content/property-graphs.js';
import { graphVsRelationalLesson } from './content/graph-vs-relational.js';
import { nodesEdgesPropertiesLesson } from './content/nodes-edges-properties.js';
import { rdfTriplesLesson } from './content/rdf-triples.js';
import { relationshipsFirstClassLesson } from './content/relationships-first-class.js';
import { ontologiesLesson } from './content/ontologies.js';
import { semanticLayerLesson } from './content/semantic-layer.js';
import { entityResolutionLesson } from './content/entity-resolution.js';
import { knowledgeGraphsLesson } from './content/knowledge-graphs.js';
import { hierarchiesTreesLesson } from './content/hierarchies-trees.js';
import { schemaMigrationLesson } from './content/schema-migration.js';
import { temporalTablesLesson } from './content/temporal-tables.js';
import { cdcModelingLesson } from './content/cdc-modeling.js';
import { expandContractLesson } from './content/expand-contract.js';
import { schemaCompatibilityLesson } from './content/schema-compatibility.js';
import { schemaVersioningLesson } from './content/schema-versioning.js';
import { bitemporalModelingLesson } from './content/bitemporal-modeling.js';
import { eventModelingLesson } from './content/event-modeling.js';
import { dataVaultLesson } from './content/data-vault.js';
import { inmonVsKimballLesson } from './content/inmon-vs-kimball.js';
import { medallionArchitectureLesson } from './content/medallion-architecture.js';
import { partitioningForScaleLesson } from './content/partitioning-for-scale.js';
import { starSchemaLesson } from './content/star-schema.js';
import { normalizationLabLesson } from './content/normalization-lab.js';
import { scdLabLesson } from './content/scd-lab.js';
import { singleTableLesson } from './content/single-table-lab.js';
import { starSchemaQueryLesson } from './content/star-schema-query-lab.js';
import { sqlPracticeJoinsLesson } from './content/sql-practice-joins.js';
import { sqlPracticeWindowsLesson } from './content/sql-practice-windows.js';
import { sqlPracticeMetricsLesson } from './content/sql-practice-metrics.js';
import { erBuilderLesson } from './content/er-builder-lab.js';
import { endToEndModelLesson } from './content/end-to-end-model-simulator.js';
import { schemaEvolutionLesson } from './content/schema-evolution-lab.js';
import { conceptMapLesson } from './content/concept-map.js';
import { modelingRoadmapLesson } from './content/modeling-roadmap.js';
import { normalFormsReferenceLesson } from './content/normal-forms-reference.js';
import { eventTrackingSchemaLesson } from './content/event-tracking-schema.js';
import { sessionizationLesson } from './content/sessionization.js';
import { activeUsersCumulativeLesson } from './content/active-users-cumulative.js';
import { retentionCohortsLesson } from './content/retention-cohorts.js';
import { funnelAnalysisLesson } from './content/funnel-analysis.js';
import { experimentDataModelLesson } from './content/experiment-data-model.js';
import { sqlWindowPatternsLesson } from './content/sql-window-patterns.js';
import { lateArrivingIdempotentLoadsLesson } from './content/late-arriving-idempotent-loads.js';
import { lakehouseTableFormatsLesson } from './content/lakehouse-table-formats.js';
import { dataContractsQualityLesson } from './content/data-contracts-quality.js';
import { ledgerMoneyModelingLesson } from './content/ledger-money-modeling.js';
import { multiTenancyLesson } from './content/multi-tenancy.js';
import { idGenerationLesson } from './content/id-generation.js';
import { softDeleteAuditGdprLesson } from './content/soft-delete-audit-gdpr.js';
import { polymorphicEavJsonLesson } from './content/polymorphic-eav-json.js';
import { permissionsRbacLesson } from './content/permissions-rbac.js';
import { bookingInventoryLesson } from './content/booking-inventory.js';
import { timezonesTimestampsLesson } from './content/timezones-timestamps.js';
import { caseSocialFeedLesson } from './content/case-social-feed.js';
import { caseRideSharingLesson } from './content/case-ride-sharing.js';
import { caseHomeRentalsLesson } from './content/case-home-rentals.js';
import { caseMusicStreamingLesson } from './content/case-music-streaming.js';
import { caseEcommerceOrdersLesson } from './content/case-ecommerce-orders.js';
import { caseChatMessagingLesson } from './content/case-chat-messaging.js';
import { casePaymentsLesson } from './content/case-payments.js';
import { caseAdAttributionLesson } from './content/case-ad-attribution.js';
import { kimballInmonVaultLesson } from './content/kimball-inmon-vault.js';
import { modelingCheatSheetLesson } from './content/modeling-cheat-sheet.js';
import { modelingGlossaryLesson } from './content/modeling-glossary.js';
import { modelingQuizLesson } from './content/modeling-quiz.js';
import { interviewCenterLesson } from './content/interview-center.js';
import { mockModelingInterviewLesson } from './content/mock-modeling-interview.js';
import { CATALOG, TOTAL, BUILT_COUNT } from './content/catalog.js';

const LESSONS = {
  'data-model-basics': dataModelBasicsLesson,
  'conceptual-logical-physical': conceptualLogicalPhysicalLesson,
  'entities-attributes': entitiesAttributesLesson,
  'relationships-cardinality': relationshipsCardinalityLesson,
  'keys-identifiers': keysIdentifiersLesson,
  'three-schema-architecture': threeSchemaArchitectureLesson,
  'modeling-notations': modelingNotationsLesson,
  'data-types-domains': dataTypesDomainsLesson,
  'null-semantics': nullSemanticsLesson,
  'business-rules': businessRulesLesson,
  'weak-strong-entities': weakStrongEntitiesLesson,
  'model-smells': modelSmellsLesson,
  'er-to-relational': erToRelationalLesson,
  'associative-entities': associativeEntitiesLesson,
  'supertype-subtype': supertypeSubtypeLesson,
  'functional-dependencies': functionalDependenciesLesson,
  'first-normal-form': firstNormalFormLesson,
  'second-normal-form': secondNormalFormLesson,
  'third-normal-form': thirdNormalFormLesson,
  'bcnf': bcnfLesson,
  'higher-normal-forms': higherNormalFormsLesson,
  'denormalization': denormalizationLesson,
  'surrogate-natural-keys': surrogateNaturalKeysLesson,
  'referential-integrity': referentialIntegrityLesson,
  'indexing-the-model': indexingTheModelLesson,
  'constraints-triggers': constraintsTriggersLesson,
  'oltp-vs-olap': oltpVsOlapLesson,
  'snowflake-schema': snowflakeSchemaLesson,
  'fact-tables': factTablesLesson,
  'fact-table-types': factTableTypesLesson,
  'dimension-tables': dimensionTablesLesson,
  'grain': grainLesson,
  'conformed-dimensions': conformedDimensionsLesson,
  'scd-overview': scdOverviewLesson,
  'scd-types': scdTypesLesson,
  'degenerate-junk-dimensions': degenerateJunkDimensionsLesson,
  'bridge-tables': bridgeTablesLesson,
  'role-playing-dimensions': rolePlayingDimensionsLesson,
  'bus-matrix': busMatrixLesson,
  'aggregate-tables': aggregateTablesLesson,
  'factless-facts': factlessFactsLesson,
  'document-modeling': documentModelingLesson,
  'single-table-design': singleTableDesignLesson,
  'query-first-design': queryFirstDesignLesson,
  'embedding-vs-referencing': embeddingVsReferencingLesson,
  'key-value-modeling': keyValueModelingLesson,
  'wide-column-modeling': wideColumnModelingLesson,
  'partition-clustering-keys': partitionClusteringKeysLesson,
  'secondary-indexes-nosql': secondaryIndexesNosqlLesson,
  'materialized-aggregates': materializedAggregatesLesson,
  'write-vs-read-optimization': writeVsReadOptimizationLesson,
  'polyglot-persistence': polyglotPersistenceLesson,
  'hot-key-handling': hotKeyHandlingLesson,
  'time-series-modeling': timeSeriesModelingLesson,
  'property-graphs': propertyGraphsLesson,
  'graph-vs-relational': graphVsRelationalLesson,
  'nodes-edges-properties': nodesEdgesPropertiesLesson,
  'rdf-triples': rdfTriplesLesson,
  'relationships-first-class': relationshipsFirstClassLesson,
  'ontologies': ontologiesLesson,
  'semantic-layer': semanticLayerLesson,
  'entity-resolution': entityResolutionLesson,
  'knowledge-graphs': knowledgeGraphsLesson,
  'hierarchies-trees': hierarchiesTreesLesson,
  'schema-migration': schemaMigrationLesson,
  'temporal-tables': temporalTablesLesson,
  'cdc-modeling': cdcModelingLesson,
  'expand-contract': expandContractLesson,
  'schema-compatibility': schemaCompatibilityLesson,
  'schema-versioning': schemaVersioningLesson,
  'bitemporal-modeling': bitemporalModelingLesson,
  'event-modeling': eventModelingLesson,
  'data-vault': dataVaultLesson,
  'inmon-vs-kimball': inmonVsKimballLesson,
  'medallion-architecture': medallionArchitectureLesson,
  'partitioning-for-scale': partitioningForScaleLesson,
  'star-schema': starSchemaLesson,
  'normalization-lab': normalizationLabLesson,
  'scd-lab': scdLabLesson,
  'single-table-lab': singleTableLesson,
  'star-schema-query-lab': starSchemaQueryLesson,
  'sql-practice-joins': sqlPracticeJoinsLesson,
  'sql-practice-windows': sqlPracticeWindowsLesson,
  'sql-practice-metrics': sqlPracticeMetricsLesson,
  'er-builder-lab': erBuilderLesson,
  'end-to-end-model-simulator': endToEndModelLesson,
  'schema-evolution-lab': schemaEvolutionLesson,
  'concept-map': conceptMapLesson,
  'modeling-roadmap': modelingRoadmapLesson,
  'normal-forms-reference': normalFormsReferenceLesson,
  'event-tracking-schema': eventTrackingSchemaLesson,
  'sessionization': sessionizationLesson,
  'active-users-cumulative': activeUsersCumulativeLesson,
  'retention-cohorts': retentionCohortsLesson,
  'funnel-analysis': funnelAnalysisLesson,
  'experiment-data-model': experimentDataModelLesson,
  'sql-window-patterns': sqlWindowPatternsLesson,
  'late-arriving-idempotent-loads': lateArrivingIdempotentLoadsLesson,
  'lakehouse-table-formats': lakehouseTableFormatsLesson,
  'data-contracts-quality': dataContractsQualityLesson,
  'ledger-money-modeling': ledgerMoneyModelingLesson,
  'multi-tenancy': multiTenancyLesson,
  'id-generation': idGenerationLesson,
  'soft-delete-audit-gdpr': softDeleteAuditGdprLesson,
  'polymorphic-eav-json': polymorphicEavJsonLesson,
  'permissions-rbac': permissionsRbacLesson,
  'booking-inventory': bookingInventoryLesson,
  'timezones-timestamps': timezonesTimestampsLesson,
  'case-social-feed': caseSocialFeedLesson,
  'case-ride-sharing': caseRideSharingLesson,
  'case-home-rentals': caseHomeRentalsLesson,
  'case-music-streaming': caseMusicStreamingLesson,
  'case-ecommerce-orders': caseEcommerceOrdersLesson,
  'case-chat-messaging': caseChatMessagingLesson,
  'case-payments': casePaymentsLesson,
  'case-ad-attribution': caseAdAttributionLesson,
  'kimball-inmon-vault': kimballInmonVaultLesson,
  'modeling-cheat-sheet': modelingCheatSheetLesson,
  'modeling-glossary': modelingGlossaryLesson,
  'modeling-quiz': modelingQuizLesson,
  'interview-center': interviewCenterLesson,
  'mock-modeling-interview': mockModelingInterviewLesson,
};
// per-lesson scene renderer (Foundations lessons share the schema2d canvas)
const SCENES = {
  'data-model-basics': renderDataModelBasicsScene,
  'conceptual-logical-physical': renderConceptualLogicalPhysicalScene,
  'entities-attributes': renderEntitiesAttributesScene,
  'relationships-cardinality': renderRelationshipsCardinalityScene,
  'keys-identifiers': renderKeysIdentifiersScene,
  'three-schema-architecture': renderThreeSchemaArchitectureScene,
  'modeling-notations': renderModelingNotationsScene,
  'data-types-domains': renderDataTypesDomainsScene,
  'null-semantics': renderNullSemanticsScene,
  'business-rules': renderBusinessRulesScene,
  'weak-strong-entities': renderWeakStrongEntitiesScene,
  'model-smells': renderModelSmellsScene,
  'er-to-relational': renderErToRelationalScene,
  'associative-entities': renderAssociativeEntitiesScene,
  'supertype-subtype': renderSupertypeSubtypeScene,
  'functional-dependencies': renderFunctionalDependenciesScene,
  'first-normal-form': renderFirstNormalFormScene,
  'second-normal-form': renderSecondNormalFormScene,
  'third-normal-form': renderThirdNormalFormScene,
  'bcnf': renderBcnfScene,
  'higher-normal-forms': renderHigherNormalFormsScene,
  'denormalization': renderDenormalizationScene,
  'surrogate-natural-keys': renderSurrogateNaturalKeysScene,
  'referential-integrity': renderReferentialIntegrityScene,
  'indexing-the-model': renderIndexingTheModelScene,
  'constraints-triggers': renderConstraintsTriggersScene,
  'oltp-vs-olap': renderOltpVsOlapScene,
  'snowflake-schema': renderSnowflakeSchemaScene,
  'fact-tables': renderFactTablesScene,
  'fact-table-types': renderFactTableTypesScene,
  'dimension-tables': renderDimensionTablesScene,
  'grain': renderGrainScene,
  'conformed-dimensions': renderConformedDimensionsScene,
  'scd-overview': renderScdOverviewScene,
  'scd-types': renderScdTypesScene,
  'degenerate-junk-dimensions': renderDegenerateJunkDimensionsScene,
  'bridge-tables': renderBridgeTablesScene,
  'role-playing-dimensions': renderRolePlayingDimensionsScene,
  'bus-matrix': renderBusMatrixScene,
  'aggregate-tables': renderAggregateTablesScene,
  'factless-facts': renderFactlessFactsScene,
  'document-modeling': renderDocumentModelingScene,
  'single-table-design': renderSingleTableDesignScene,
  'query-first-design': renderQueryFirstDesignScene,
  'embedding-vs-referencing': renderEmbeddingVsReferencingScene,
  'key-value-modeling': renderKeyValueModelingScene,
  'wide-column-modeling': renderWideColumnModelingScene,
  'partition-clustering-keys': renderPartitionClusteringKeysScene,
  'secondary-indexes-nosql': renderSecondaryIndexesNosqlScene,
  'materialized-aggregates': renderMaterializedAggregatesScene,
  'write-vs-read-optimization': renderWriteVsReadOptimizationScene,
  'polyglot-persistence': renderPolyglotPersistenceScene,
  'hot-key-handling': renderHotKeyHandlingScene,
  'time-series-modeling': renderTimeSeriesModelingScene,
  'property-graphs': renderPropertyGraphsScene,
  'graph-vs-relational': renderGraphVsRelationalScene,
  'nodes-edges-properties': renderNodesEdgesPropertiesScene,
  'rdf-triples': renderRdfTriplesScene,
  'relationships-first-class': renderRelationshipsFirstClassScene,
  'ontologies': renderOntologiesScene,
  'semantic-layer': renderSemanticLayerScene,
  'entity-resolution': renderEntityResolutionScene,
  'knowledge-graphs': renderKnowledgeGraphsScene,
  'hierarchies-trees': renderHierarchiesTreesScene,
  'schema-migration': renderSchemaMigrationScene,
  'temporal-tables': renderTemporalTablesScene,
  'cdc-modeling': renderCdcModelingScene,
  'expand-contract': renderExpandContractScene,
  'schema-compatibility': renderSchemaCompatibilityScene,
  'schema-versioning': renderSchemaVersioningScene,
  'bitemporal-modeling': renderBitemporalModelingScene,
  'event-modeling': renderEventModelingScene,
  'data-vault': renderDataVaultScene,
  'inmon-vs-kimball': renderInmonVsKimballScene,
  'medallion-architecture': renderMedallionArchitectureScene,
  'partitioning-for-scale': renderPartitioningForScaleScene,
  'star-schema': renderStarSchemaScene,
  'normalization-lab': renderNormalizationLabScene,
  'scd-lab': renderScdLabScene,
  'single-table-lab': renderSingleTableLabScene,
  'star-schema-query-lab': renderStarSchemaQueryLabScene,
  'sql-practice-joins': renderSqlPracticeJoinsScene,
  'sql-practice-windows': renderSqlPracticeWindowsScene,
  'sql-practice-metrics': renderSqlPracticeMetricsScene,
  'er-builder-lab': renderErBuilderLabScene,
  'end-to-end-model-simulator': renderEndToEndModelSimulatorScene,
  'schema-evolution-lab': renderSchemaEvolutionLabScene,
  'concept-map': renderConceptMapScene,
  'modeling-roadmap': renderModelingRoadmapScene,
  'normal-forms-reference': renderNormalFormsReferenceScene,
  'event-tracking-schema': renderEventTrackingSchemaScene,
  'sessionization': renderSessionizationScene,
  'active-users-cumulative': renderActiveUsersCumulativeScene,
  'retention-cohorts': renderRetentionCohortsScene,
  'funnel-analysis': renderFunnelAnalysisScene,
  'experiment-data-model': renderExperimentDataModelScene,
  'sql-window-patterns': renderSqlWindowPatternsScene,
  'late-arriving-idempotent-loads': renderLateArrivingIdempotentLoadsScene,
  'lakehouse-table-formats': renderLakehouseTableFormatsScene,
  'data-contracts-quality': renderDataContractsQualityScene,
  'ledger-money-modeling': renderLedgerMoneyModelingScene,
  'multi-tenancy': renderMultiTenancyScene,
  'id-generation': renderIdGenerationScene,
  'soft-delete-audit-gdpr': renderSoftDeleteAuditGdprScene,
  'polymorphic-eav-json': renderPolymorphicEavJsonScene,
  'permissions-rbac': renderPermissionsRbacScene,
  'booking-inventory': renderBookingInventoryScene,
  'timezones-timestamps': renderTimezonesTimestampsScene,
  'case-social-feed': renderCaseSocialFeedScene,
  'case-ride-sharing': renderCaseRideSharingScene,
  'case-home-rentals': renderCaseHomeRentalsScene,
  'case-music-streaming': renderCaseMusicStreamingScene,
  'case-ecommerce-orders': renderCaseEcommerceOrdersScene,
  'case-chat-messaging': renderCaseChatMessagingScene,
  'case-payments': renderCasePaymentsScene,
  'case-ad-attribution': renderCaseAdAttributionScene,
  'kimball-inmon-vault': renderKimballInmonVaultScene,
  'modeling-cheat-sheet': renderModelingCheatSheetScene,
  'modeling-glossary': renderModelingGlossaryScene,
  'modeling-quiz': renderModelingQuizScene,
  'interview-center': renderInterviewCenterScene,
  'mock-modeling-interview': renderMockModelingInterviewScene,
};
const TABS = ['Learn', 'Practice', 'Design Lab', 'Cheatsheets'];
const TAB_ICON = { 'Learn': 'book', 'Practice': 'target', 'Design Lab': 'sliders', 'Cheatsheets': 'grid' };
const SECTION_ICON_COLORS = ['#c98a3e', '#2f8a43', '#6b4fbb', '#2a7a6b', '#c0392b', '#3b82c9', '#b5892b', '#7a8290', '#5a6b8c'];
const CALLOUT_ICON = { warn: 'alert', insight: 'gauge', tip: 'check' };
const ASIDE_ICON = { practice: 'server', gotcha: 'alert', tryit: 'bolt', interview: 'target' };
const ASIDE_LABEL = { practice: 'In practice', gotcha: 'Watch out', tryit: 'Try it', interview: 'Interview angle' };
const CHAPTER_LABEL = { setup: 'Setup', problem: 'Problem', solution: 'Solution', technique: 'How it works', tradeoff: 'Trade-off', recap: 'Recap', insight: 'Insight', numbers: 'In numbers', myth: 'Misconception' };

// section index that contains a given slug (for auto-expand)
function sectionOf(slug) {
  for (let i = 0; i < CATALOG.length; i++) if (CATALOG[i].items.some(it => it.slug === slug)) return i;
  return 0;
}
function catalogItem(slug) {
  for (const s of CATALOG) { const it = s.items.find(i => i.slug === slug); if (it) return { ...it, section: s }; }
  return null;
}
// flat catalog order, for stepping to the next concept
const FLAT = CATALOG.flatMap(s => s.items);
function nextConcept(slug) {
  const i = FLAT.findIndex(it => it.slug === slug);
  return i >= 0 && i < FLAT.length - 1 ? FLAT[i + 1] : null;
}

const store = createStore({ slug: 'data-model-basics', step: 0, expanded: new Set([sectionOf('data-model-basics')]) });
let flows = null;
let _paused = false;

/* scene transport. A step plays as a sequence of beats (engine/beats.js):
   ⟲ replay · ⏮ previous beat · ▶/⏸ play-pause (beats, particles and CSS
   motion together) · ⏭ next beat · speed. */
let player = null;
const SPEEDS = [0.5, 0.75, 1, 1.5, 2];
let _speed = (() => { try { const v = JSON.parse(localStorage.getItem('dbs:speed')); return SPEEDS.includes(v) ? v : 1; } catch { return 1; } })();
function tbtn(id, ic, label, title, onClick) {
  return h('button.transport-btn', { id, title, 'aria-label': title, onClick },
    [h('span.transport-btn__ic', { html: icon(ic) }), label ? h('span.transport-btn__t', label) : null]);
}
function renderTransport() {
  return h('div.scene-transport', [
    tbtn('btnReplay', 'replay', 'Replay', 'Replay this step from the first beat', () => restartStep()),
    tbtn('btnPrevBeat', 'prev', '', 'Previous beat  ( , )', () => player && player.prev()),
    tbtn('btnPlayPause', 'pause', 'Pause', 'Play / pause  (Space)', togglePause),
    tbtn('btnNextBeat', 'next', '', 'Next beat  ( . )', () => player && player.next()),
    h('button.transport-btn.transport-btn--speed', { id: 'btnSpeed', title: 'Playback speed', 'aria-label': 'Playback speed', onClick: cycleSpeed },
      [h('span.transport-btn__t', speedLabel())]),
    h('button.transport-btn.transport-btn--explain' + (_explain ? '.is-on' : ''), { id: 'btnExplain', 'aria-pressed': String(_explain),
      title: 'Explain mode: slower, bigger captions, narration follows along', 'aria-label': 'Explain mode', onClick: toggleExplain },
      [h('span.transport-btn__ic', { html: icon('book') }), h('span.transport-btn__t', 'Explain')]),
  ]);
}
const speedLabel = () => (_speed === 1 ? '1×' : String(_speed).replace(/^0/, '') + '×');
/* Explain mode: everything plays at 55% of the chosen speed, captions get
   bigger, and the narrative scrolls to the sentence being animated. */
let _explain = (() => { try { return JSON.parse(localStorage.getItem('dbs:explain')) === true; } catch { return false; } })();
const effSpeed = () => _speed * (_explain ? 0.55 : 1);
function toggleExplain() {
  _explain = !_explain;
  try { localStorage.setItem('dbs:explain', JSON.stringify(_explain)); } catch {}
  document.documentElement.classList.toggle('is-explain', _explain);
  if (player) player.setSpeed(effSpeed());
  const b = document.getElementById('btnExplain');
  if (b) { b.classList.toggle('is-on', _explain); b.setAttribute('aria-pressed', String(_explain)); }
}
function cycleSpeed() {
  _speed = SPEEDS[(SPEEDS.indexOf(_speed) + 1) % SPEEDS.length];
  try { localStorage.setItem('dbs:speed', JSON.stringify(_speed)); } catch {}
  if (player) player.setSpeed(effSpeed());
  const b = document.querySelector('#btnSpeed .transport-btn__t'); if (b) b.textContent = speedLabel();
}
function restartStep() {
  if (_paused) setPaused(false);
  if (player) player.restart(); else render();
}
function setPaused(on) {
  _paused = on;
  const box = document.querySelector('.scene-box');
  if (on) { if (flows) flows.pause(); if (box) box.classList.add('is-paused'); if (player) player.pause(); }
  else { if (flows) flows.resume(); if (box) box.classList.remove('is-paused'); if (player) player.play(); }
  syncTransport();
}
function togglePause() {
  // finished sequence + Play = watch it again
  if (!_paused && player && !player.playing) { player.play(); syncTransport(); return; }
  setPaused(!_paused);
}
function syncTransport() {
  const btn = document.getElementById('btnPlayPause');
  if (!btn) return;
  const showPlay = _paused || (player && !player.playing);
  btn.innerHTML = `<span class="transport-btn__ic">${icon(showPlay ? 'play' : 'pause')}</span>`
    + `<span class="transport-btn__t">${showPlay ? 'Play' : 'Pause'}</span>`;
}

/* caption bar under the scene: one dot per beat + what is happening now */
let _transcript = (() => { try { return JSON.parse(localStorage.getItem('dbs:transcript')) === true; } catch { return false; } })();
function renderBeatCap() {
  return h('div.beatcap-wrap', [
    h('div.beatcap', { id: 'beatcap' }, [
      h('div.beatcap__dots', { id: 'beatdots' }),
      h('div.beatcap__say', { id: 'beatsay', 'aria-live': 'polite' }),
      h('button.beatcap__tx' + (_transcript ? '.is-on' : ''), { id: 'btnTranscript', title: 'Show every beat of this step as text',
        'aria-expanded': String(_transcript), 'aria-controls': 'beatlist', onClick: toggleTranscript }, [h('span', { html: icon('listOrdered') }), h('span', 'Transcript')]),
    ]),
    h('ol.beatlist', { id: 'beatlist', hidden: !_transcript }),
  ]);
}
function toggleTranscript() {
  _transcript = !_transcript;
  try { localStorage.setItem('dbs:transcript', JSON.stringify(_transcript)); } catch {}
  const l = document.getElementById('beatlist'), b = document.getElementById('btnTranscript');
  if (l) l.hidden = !_transcript;
  if (b) { b.classList.toggle('is-on', _transcript); b.setAttribute('aria-expanded', String(_transcript)); }
}
function onBeat(i, b, total, beats) {
  const dots = document.getElementById('beatdots'), say = document.getElementById('beatsay');
  if (!dots || !say) return;
  if (dots.childElementCount !== total) {
    dots.innerHTML = '';
    for (let k = 0; k < total; k++) {
      const d = h('button.beatbar__dot', { title: beats[k].say, 'aria-label': `Beat ${k + 1}: ${beats[k].say}`, onClick: () => { if (_paused) { _paused = false; const box = document.querySelector('.scene-box'); if (box) box.classList.remove('is-paused'); if (flows) flows.resume(); } player && player.goto(k); syncTransport(); } });
      dots.appendChild(d);
    }
  }
  [...dots.children].forEach((d, k) => { d.classList.toggle('is-on', k === i); d.classList.toggle('is-done', k < i); });
  const list = document.getElementById('beatlist');
  if (list) {
    if (list.childElementCount !== total) {
      list.innerHTML = '';
      beats.forEach((bt, k) => list.appendChild(h('li', [h('button.beatlist__item', { onClick: () => { player && player.goto(k); syncTransport(); } }, bt.say)])));
    }
    [...list.children].forEach((li, k) => { li.classList.toggle('is-on', k === i); li.classList.toggle('is-done', k < i); });
  }
  // explain mode: keep the sentence being animated in view
  if (_explain && b) { const sp = document.querySelector('#rail .rail__body p.is-speaking'); if (sp) sp.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  const cap = document.getElementById('beatcap');
  if (b) {
    say.innerHTML = `<span class="beatcap__n">${i + 1}/${total}</span><span class="beatcap__t"></span>`;
    say.querySelector('.beatcap__t').textContent = b.say;
    cap.classList.remove('is-done');
    cap.classList.toggle('is-callout', b.kind === 'callout');
  } else {
    say.innerHTML = `<span class="beatcap__n">✓</span><span class="beatcap__t">That's the step. Press → for the next one, or Replay to watch again.</span>`;
    cap.classList.add('is-done');
  }
  syncTransport();
}
function startBeats(L, st, svg) {
  if (player) { player.destroy(); player = null; }
  if (!svg) return;
  const beats = (st.beats && st.beats.length) ? st.beats : autoBeats(st, svg);
  const cap = document.getElementById('beatcap');
  if (!beats.length) { if (cap) cap.hidden = true; return; }
  const paras = [...document.querySelectorAll('#rail .rail__body p')];
  player = createBeatPlayer({ svg, beats, speed: effSpeed(), paras,
    onChange: (i, b) => onBeat(i, b, beats.length, beats) });
  window.__dbsBeats = { player, beats, authored: !!(st.beats && st.beats.length) };   // test hook (tools/check-scenes.cjs --beats)
  onBeat(-1, { say: beats[0].say }, beats.length, beats);
  const say = document.getElementById('beatsay'); if (say) say.querySelector('.beatcap__n').textContent = '…';
}



/* Remember the last lesson + step the user had open, so a bare visit reopens it.
   Keyed per-app (db-scale and data-modeling share an origin). */
const LAST_KEY = 'dm:last';
function loadLast() {
  try { const v = JSON.parse(localStorage.getItem(LAST_KEY) || 'null');
    return v && typeof v.slug === 'string' ? v : null; } catch { return null; }
}
function saveLast(slug, step) {
  try { localStorage.setItem(LAST_KEY, JSON.stringify({ slug, step: step || 0 })); } catch {}
}

function boot() {
  document.documentElement.classList.toggle('is-explain', _explain);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => {
    if (_framesStale) { _framesStale = false; _frames.clear(); render(); }
  });
  const app = document.getElementById('app');
  mount(app, h('div.shell', [
    renderTopbar(),
    h('div.layout', [
      h('aside.sidebar', { id: 'sidebar' }),
      h('main.workspace', { id: 'workspace' }),
      h('section.rail', { id: 'rail' }),
    ]),
  ]));
  // No explicit lesson in the URL → reopen the last lesson/step the user left off at.
  if (!parseHash().lesson) {
    const last = loadLast();
    if (last && (LESSONS[last.slug] || catalogItem(last.slug))) go({ lesson: last.slug, step: last.step || 0 });
  }
  onRoute(({ lesson, step }) => {
    const slug = lesson || store.get().slug;
    const exp = store.get().expanded; exp.add(sectionOf(slug));
    store.set({ slug, step: step || 0, expanded: exp });
    saveLast(slug, step || 0);
    render();
  });
}

/* ── Top bar ── */
function renderTopbar() {
  return h('header.topbar', [
    h('button.chip-btn.chip-btn--icon.sidebar-toggle', { id: 'sidebarToggle', title: 'Toggle sidebar', 'aria-label': 'Toggle sidebar' }, [
      h('span.sidebar-toggle__ic', { html: icon('sidebar') }),
    ]),
    h('div.topbar__brand', [
      h('span.brand__dot'),
      h('div.courseswitch', { 'aria-label': 'Course' }, [
        h('a.courseswitch__opt', { href: '../db-scale/', title: 'Switch to the Database Internals course' }, [h('span.courseswitch__ic', { html: icon('database') }), h('span', 'Database Internals')]),
        h('span.courseswitch__opt.is-active', { 'aria-current': 'page' }, [h('span.courseswitch__ic', { html: icon('layers') }), h('span', 'Data Modeling')]),
      ]),
    ]),
    h('nav.tabs', TABS.map((t, i) => h('button.tab' + (i === 0 ? '.is-active' : ''), { title: i ? 'Coming soon' : '' }, [
      h('span.tab__ic', { html: icon(TAB_ICON[t]) }),
      h('span', { text: t }),
    ]))),
    h('div.topbar__right', [
      h('a.chip-btn.navlink', { href: '../', title: 'Back to all labs (home)', 'aria-label': 'Home — back to all labs' }, [h('span.chip-btn__ic', { html: icon('home') }), h('span.navlink__t', 'Home')]),
      h('a.chip-btn.navlink', { href: 'data-modeling.zip', download: 'data-modeling.zip', rel: 'nofollow', title: 'Download this tool as a .zip backup (works offline)', 'aria-label': 'Backup — download this tool as a .zip' }, [h('span.chip-btn__ic', { html: icon('download') }), h('span.navlink__t', 'Backup')]),
      h('div.search', [
        h('span.search__ic', { html: icon('search') }),
        h('span.search__ph', 'Search concepts…'),
        h('kbd.search__kbd', '⌘K'),
      ]),
      h('button.chip-btn.chip-btn--lang', [h('span.chip-btn__ic', { html: icon('globe') }), h('span', 'EN'), h('span.chip-btn__caret', { html: icon('chevron') })]),
      h('button.chip-btn.chip-btn--icon', { id: 'themeToggle2', title: 'Toggle theme', 'aria-label': 'Toggle theme' }, [
        h('span.ic-moon', { html: icon('moon') }),
        h('span.ic-sun', { html: icon('sun') }),
      ]),
    ]),
  ]);
}

function render() {
  const { slug, step } = store.get();
  const lesson = LESSONS[slug];
  renderSidebar(slug);
  if (lesson) { renderBuilt(lesson, step); }
  else { renderPlaceholder(slug); }
}

/* ── Course tree (full catalog) ── */
function renderSidebar(activeSlug) {
  const host = document.getElementById('sidebar');
  const { expanded } = store.get();
  const checks = loadChecks();
  const passed = Object.values(checks).filter(c => c && c.ok).length;
  mount(host, h('div.course', [
    h('div.course__head', [h('span', { html: icon('layers') }), h('b', 'Course'), h('span.course__count', `${TOTAL} concepts`)]),
    h('div.sections', CATALOG.map((sec, i) => {
      const open = expanded.has(i);
      const builtN = sec.items.filter(x => x.built).length;
      return h('div.section' + (open ? '.is-open' : ''), [
        h('button.section__head', { onClick: () => toggleSection(i) }, [
          h('span.section__caret', open ? '▾' : '▸'),
          h('span.section__folder', { html: icon('folder'), style: { color: SECTION_ICON_COLORS[i % SECTION_ICON_COLORS.length] } }),
          h('span.section__n', { text: sec.n }),
          h('span.section__name', { text: sec.name }),
          h('span.section__count', { text: `${builtN}/${sec.items.length}` }),
        ]),
        open ? h('div.items', sec.items.map(it =>
          h('button.item' + (it.slug === activeSlug ? '.is-active' : '') + (it.built ? '.is-built' : '') + (checks[it.slug] && checks[it.slug].ok ? '.is-passed' : ''),
            { onClick: () => go({ lesson: it.slug, step: 0 }), title: checks[it.slug] && checks[it.slug].ok ? 'Check passed' : '' }, [
            h('span.item__icon', { text: checks[it.slug] && checks[it.slug].ok ? '✓' : it.built ? '●' : '○' }),
            h('span.item__title', { text: it.title }),
            it.built ? h('span.item__badge', 'live') : null,
          ])) ) : null,
      ]);
    })),
    h('div.progress', [
      h('div.progress__bar', [h('div.progress__fill', { style: { width: (BUILT_COUNT / TOTAL * 100).toFixed(1) + '%' } })]),
      h('div.progress__txt', `${BUILT_COUNT} / ${TOTAL} built` + (passed ? `  ·  ${passed} checks passed` : '')),
    ]),
  ]));
}
function toggleSection(i) {
  const exp = store.get().expanded;
  exp.has(i) ? exp.delete(i) : exp.add(i);
  store.set({ expanded: exp }); renderSidebar(store.get().slug);
}

/* ── Built lesson workspace ── */
/* Frame each lesson's diagrams with ONE lesson-wide box (the union of every
   step's drawing), so a sparse diagram fills the scene instead of floating in
   empty space, and shapes that persist across steps keep their size/place. */
const _frames = new Map();
let _framesStale = false;
function lessonFrame(L, width) {
  const wpx = Math.round(width || 1040);
  const key = L.id + '@' + wpx;
  if (_frames.has(key)) return _frames.get(key);
  const renderScene = SCENES[L.id] || renderDataModelBasicsScene;
  const host = document.createElement('div');
  host.style.cssText = `position:absolute;left:-20000px;top:0;width:${wpx}px;visibility:hidden;pointer-events:none`;
  document.body.appendChild(host);
  let box = null, base = null;
  for (const st of L.steps) {
    if (!st.scene || st.scene.lab) continue;
    try {
      const r = renderScene(st.scene, { hiKey: st.scene.hiKey, pulse: st.scene.pulse, probe: st.probe || [] });
      host.appendChild(r.svg);
      const vb = r.svg.viewBox.baseVal;
      if (!base && vb && vb.width) base = { x: vb.x, y: vb.y, w: vb.width, h: vb.height };
      fitScene(r.svg);
      const b = contentBox(r.svg);
      if (b) box = box ? { x: Math.min(box.x, b.x), y: Math.min(box.y, b.y),
        w: Math.max(box.x + box.w, b.x + b.w) - Math.min(box.x, b.x),
        h: Math.max(box.y + box.h, b.y + b.h) - Math.min(box.y, b.y) } : b;
      r.svg.remove();
    } catch (e) { /* a scene that cannot render off-screen keeps its own viewBox */ }
  }
  host.remove();
  let frame = null;
  if (box && base) {
    const pad = 24;
    let x = box.x - pad, y = box.y - pad, w = box.w + pad * 2, hh = box.h + pad * 2;
    const minW = base.w * 0.72;               // never zoom past ~1.4x the authored scale
    if (w < minW) { x -= (minW - w) / 2; w = minW; }
    const minH = w * 0.34;                    // never a sliver
    if (hh < minH) { y -= (minH - hh) / 2; hh = minH; }
    frame = { x, y, w, h: hh };
  }
  if (!document.fonts || document.fonts.status === 'loaded') _frames.set(key, frame);
  else _framesStale = true;
  return frame;
}
function frameScene(svg, L) {
  const f = lessonFrame(L, svg.getBoundingClientRect().width);
  if (!f) return;
  svg.setAttribute('viewBox', `${f.x.toFixed(1)} ${f.y.toFixed(1)} ${f.w.toFixed(1)} ${f.h.toFixed(1)}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
}

function renderBuilt(L, step) {
  step = Math.min(Math.max(0, step), L.steps.length - 1);
  const st = L.steps[step];
  const ws = document.getElementById('workspace');
  _paused = false;   // a fresh render always starts playing
  if (flows) { flows.clear(); flows = null; }
  if (player) { player.destroy(); player = null; }
  window.__dbsBeats = null;   // a lab step (or a step with no beats) has none

  const header = h('div.ws-head', [
    h('div.breadcrumb', { text: `${L.group}  /  ${L.title}` }),
    h('div.ws-head__row', [
      h('div.ws-head__main', [
        h('h1.ws-title', { text: L.title }),
        h('p.ws-sub', { text: L.summary }),
      ]),
      h('div.badges', [
        h('span.badge', [h('span.badge__ic', { html: icon('clock') }), h('span', `${L.minutes} min`)]),
        h('span.badge', [h('span.badge__ic', { html: icon('gauge') }), h('span', L.level)]),
        h('span.badge.badge--steps', [h('span.badge__ic', { html: icon('listOrdered') }), h('span', `${L.steps.length} steps`)]),
      ]),
    ]),
  ]);

  // scene
  let sceneBox, legendEl, sceneSvg = null;
  if (st.scene && st.scene.lab) { sceneBox = h('div', { id: 'labmount' }); }
  else {
    const renderScene = SCENES[L.id] || renderDataModelBasicsScene;
    const r = renderScene(st.scene, { hiKey: st.scene.hiKey, pulse: st.scene.pulse, probe: st.probe || [] });
    sceneBox = h('div.scene-box', [r.svg, renderBeatCap(), h('div.scene-note', { text: r.note })]);
    sceneSvg = r.svg;
    flows = createFlowSystem(r.layer);
    const renderedKinds = new Set();
    (r.flows || []).forEach(f => { const p = r.rail(f.id); if (!p) return; renderedKinds.add(f.kind); flows.add({ path: p, kind: f.kind, speed: f.speed, size: f.size }); });
    // the legend names only the particle kinds actually moving in this step
    const legendKinds = renderedKinds.size
      ? [...(L.legend || []).filter(k => renderedKinds.has(k)), ...[...renderedKinds].filter(k => !(L.legend || []).includes(k))]
      : null;
    legendEl = legendKinds ? renderLegend(legendKinds) : null;
  }

  const isLab = !!(st.scene && st.scene.lab);
  mount(ws, h('div', [
    header,
    st.metrics ? h('div.hud-row', [renderHud(st.metrics, L.metrics, step > 0 ? L.steps[step - 1].metrics : null)]) : h('div'),
    st.calc && st.chapter === 'numbers' ? renderCalc(st.calc) : null,
    h('div.scene-wrap', [isLab ? null : renderTransport(), sceneBox]),
    legendEl || h('div'),
    st.calc && st.chapter !== 'numbers' ? renderCalc(st.calc) : null,
    st.quiz ? renderQuiz(L, step, st.quiz) : null,
    st.task ? renderTasks(L, step, st.task) : null,
    (step === L.steps.length - 1 && L.check) ? renderCheck(L, () => renderSidebar(L.id)) : null,
    renderStepRail(L, step),
  ]));

  if (sceneSvg) { fitScene(sceneSvg); frameScene(sceneSvg, L); }
  renderNarrative(L, step);
  if (!isLab) startBeats(L, st, sceneSvg);
}

/* horizontal step scrubber ("IN THIS LESSON") */
function renderStepRail(L, step) {
  return h('div.steprail', [
    h('div.steprail__head', [h('span', 'In this lesson'), h('span.steprail__count', `Step ${step + 1} of ${L.steps.length}`)]),
    h('div.steprail__track', L.steps.map((s, i) =>
      h('button.srnode' + (i === step ? '.is-active' : '') + (i < step ? '.is-done' : ''),
        { onClick: () => go({ lesson: L.id, step: i }) }, [
        h('span.srnode__dot', { text: String(i + 1) }),
        h('span.srnode__label', { text: s.short }),
      ])),
    ),
  ]);
}

/* ── Narrative rail ── */
function renderNarrative(L, step) {
  const st = L.steps[step];
  mount(document.getElementById('rail'), h('div.rail__inner', [
    h('div.rail__scroll', [
      h('div.rail__top', [
        h('span.rail__stepno', { text: `STEP ${step + 1} / ${L.steps.length}` }),
        h('span.rail__chaptag.chap--' + st.chapter, { text: (CHAPTER_LABEL[st.chapter] || st.chapter).toUpperCase() }),
      ]),
      h('h2.rail__title', { text: st.title }),
      st.myth ? renderMyth(st.myth) : null,
      h('div.rail__body', st.body.map(p => h('p', { html: p }))),
      st.changes ? h('ul.changes', st.changes.map(c => {
        const t = c[0] === '+' ? 'add' : c[0] === '-' ? 'del' : 'mod'; return h('li.change--' + t, { html: c });
      })) : null,
      st.callout ? h('div.callout.callout--' + st.callout.kind, [
        h('span.callout__icon', { html: icon(CALLOUT_ICON[st.callout.kind] || 'check') }), h('span', { html: st.callout.text }),
      ]) : null,
      ...(st.aside ? (Array.isArray(st.aside) ? st.aside : [st.aside]).map(a => h('div.aside.aside--' + a.kind, [
        h('div.aside__label', [h('span.aside__ic', { html: icon(ASIDE_ICON[a.kind] || 'server') }), h('span', ASIDE_LABEL[a.kind] || 'In practice')]),
        h('div.aside__text', { html: a.text }),
      ])) : []),
    ]),
    h('div.rail__foot', [
      (() => {
        const nc = nextConcept(L.id);
        const last = step === L.steps.length - 1;
        return [
          last ? h('div.lesson-done', { key: 'done-' + L.id }, [
            h('span.lesson-done__badge', { html: icon('check') }),
            h('span.lesson-done__body', [
              h('span.lesson-done__ttl', 'Lesson complete'),
              h('span.lesson-done__sub', `${L.goals.length} key ideas covered — ${L.title}`),
            ]),
            nc
              ? h('button.lesson-done__cta', { title: `Next concept: ${nc.title}`, onClick: () => go({ lesson: nc.slug, step: 0 }) }, 'Next concept →')
              : h('button.lesson-done__cta', { onClick: () => go({ lesson: L.id, step: 0 }) }, 'Restart ↻'),
          ]) : null,
          h('div.nav', [
            h('button.nav__btn', { disabled: step === 0, onClick: () => go({ lesson: L.id, step: step - 1 }) }, '← Back'),
            last ? null : h('button.nav__btn.nav__btn--primary', { onClick: () => go({ lesson: L.id, step: step + 1 }) }, `Next: ${L.steps[step + 1].short} →`),
            (!last && nc) ? h('button.nav__btn.nav__btn--concept', { title: `Next concept: ${nc.title}`, onClick: () => go({ lesson: nc.slug, step: 0 }) },
              [h('span.nav__btn-sub', 'Next concept'), h('span.nav__btn-main', `${nc.title} ⇥`)]) : null,
          ]),
        ];
      })(),
      h('div.nav-hint', [
        h('kbd', '←'), h('kbd', '→'), h('span', 'step'),
        h('span.nav-hint__dot', '·'), h('kbd', ','), h('kbd', '.'), h('span', 'beat'),
        h('span.nav-hint__dot', '·'), h('kbd', 'Home'), h('span', 'restart'),
      ]),
      h('div.youll', [
        h('div.youll__label', 'You will learn'),
        ...L.goals.map(g => {
          const done = step >= g.step;
          return h('button.youll__item' + (done ? '.is-done' : ''), { onClick: () => go({ lesson: L.id, step: g.step }) }, [
            h('span.youll__box' + (done ? '.is-checked' : ''), done ? { html: icon('check') } : {}),
            h('span', { html: g.text }),
          ]);
        }),
      ]),
    ]),
  ]));
}

/* ── Placeholder for not-yet-built concepts ── */
function renderPlaceholder(slug) {
  if (flows) { flows.clear(); flows = null; }
  const it = catalogItem(slug) || { title: slug, section: { name: '' } };
  mount(document.getElementById('workspace'), h('div', [
    h('div.ws-head', [
      h('div.breadcrumb', { text: `${it.section.name}  /  ${it.title}` }),
      h('h1.ws-title', { text: it.title }),
      h('p.ws-sub', 'This lesson is on the roadmap — this concept is on the Data Modeling roadmap; its Designed-to-Scale lesson is pending.'),
    ]),
    h('div.placeholder', [
      h('div.placeholder__icon', { text: it.icon || '◇' }),
      h('div.placeholder__title', 'Not built yet'),
      h('div.placeholder__sub', `“${it.title}” will become a guided, animated lesson like the built exemplars.`),
      h('button.placeholder__cta', { onClick: () => go({ lesson: 'star-schema', step: 0 }) }, 'Open the Star Schema lesson →'),
    ]),
  ]));
  mount(document.getElementById('rail'), h('div.rail__inner', [
    h('div.rail__top', [h('span.rail__stepno', 'PREVIEW')]),
    h('h2.rail__title', { text: it.title }),
    h('p.rail__muted', 'Pick a section on the left to browse the full curriculum. Lessons marked “live” are built; the rest are placeholders for now.'),
  ]));
}

function wireTheme() {
  document.addEventListener('click', e => {
    const t = e.target && e.target.closest && e.target.closest('#themeToggle2, #sidebarToggle');
    if (!t) return;
    if (t.id === 'themeToggle2') {
      const dark = document.documentElement.dataset.theme === 'dark';
      document.documentElement.dataset.theme = dark ? 'light' : 'dark';
      try { localStorage.setItem('dbs:theme', JSON.stringify(dark ? 'light' : 'dark')); } catch {}
    } else if (t.id === 'sidebarToggle') {
      const collapsed = document.documentElement.dataset.sidebar === 'collapsed';
      document.documentElement.dataset.sidebar = collapsed ? 'open' : 'collapsed';
      t.setAttribute('aria-expanded', String(collapsed));
      try { localStorage.setItem('dbs:sidebar', JSON.stringify(collapsed ? 'open' : 'collapsed')); } catch {}
    }
  });
}

/* keyboard navigation through a lesson's steps (Designed-to-Scale parity) */
function wireKeys() {
  document.addEventListener('keydown', e => {
    const tag = (e.target && e.target.tagName) || '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
    const { slug, step } = store.get();
    const L = LESSONS[slug]; if (!L) return;
    if (e.key === 'ArrowRight' && step < L.steps.length - 1) { e.preventDefault(); go({ lesson: slug, step: step + 1 }); }
    else if (e.key === 'ArrowLeft' && step > 0) { e.preventDefault(); go({ lesson: slug, step: step - 1 }); }
    else if (e.key === 'Home' && step !== 0) { e.preventDefault(); go({ lesson: slug, step: 0 }); }
    else if (e.key === ' ' && document.getElementById('btnPlayPause')) { if (/^(BUTTON|A)$/.test(tag)) return; e.preventDefault(); togglePause(); }
    else if (e.key === ',' && player) { e.preventDefault(); player.prev(); }
    else if (e.key === '.' && player) { e.preventDefault(); player.next(); }
  });
}

wireTheme();
wireKeys();
boot();
