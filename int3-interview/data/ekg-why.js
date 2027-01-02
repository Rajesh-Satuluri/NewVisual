// How EKG works, Tasks 1-22: phase label and "In the big picture" line per task.
(function () {
  var W = {
    1: ['Design', 'Opens a design file for this customer\u2019s integration, built on o9\u2019s reference model (PMM release), so you don\u2019t start from scratch.'],
    2: ['Design', 'Decides the scope: only the tables and fields kept here get Delta tables and pipelines later. Anything excluded simply won\u2019t exist.'],
    3: ['Design', 'Sets the data-quality rules. These become the checks that decide which rows load and which go back to the customer.'],
    4: ['Design', 'Tells EKG where each raw file comes from and which IN table it lands in \u2014 the first link of the chain.'],
    5: ['Design', 'Writes the business logic: how IN columns become the o9 model (ODM) and then GraphCube attributes (LSU).'],
    6: ['Design', 'Defines when things run and in what order, e.g. dimensions before facts, so a fact never meets a missing member.'],
    7: ['Handover', 'Freezes the design as a validated spec. It is the contract the Deployment tenant builds from; nothing changes there until you publish.'],
    8: ['Connect', 'Connects the real solution tenant to that spec, and to the servers where files come from and errors go.'],
    9: ['Connect', 'A pre-flight check that everything is reachable, so generation doesn\u2019t fail halfway.'],
    10: ['Build', 'The build: the spec becomes real Delta tables, then the pipelines that fill them.'],
    11: ['Build', 'Shows what the build actually changed, so you catch surprises before any data flows.'],
    12: ['Run', 'Shows the run order the generator wired up \u2014 the map you use to run or debug a batch.'],
    13: ['Run', 'The first real load: one click starts the batch and data flows RAW \u2192 IN \u2192 ODM \u2192 LSU \u2192 GraphCube. (Your project starts batches with its own CAT_* pipelines instead.)'],
    14: ['Run', 'Where you watch a run and read why a step failed.'],
    15: ['Run', 'Proves the data arrived correctly by comparing each layer\u2019s table with the tenant.'],
    16: ['Operate', 'Where project-specific logic lives, outside the generated code, so regeneration doesn\u2019t wipe it.'],
    17: ['Operate', 'Closes the loop with the customer: rejected rows and their reasons go back so the source can be fixed.'],
    18: ['Use case', 'The everyday change request: a new attribute carried through every layer.'],
    19: ['Use case', 'Combining two sources into one target, e.g. enriching a fact with master data.'],
    20: ['Use case', 'How you apply changes to a live project safely, touching only what changed.'],
    21: ['Use case', 'The operations view: how long batches take and how many rows were rejected, per batch.'],
    22: ['Use case', 'Gives the project its own calendar (weeks, months, planning years), which every time-based measure depends on.']
  };
  var G = window.INT3_EKG_GUIDE;
  if (G && G.timeline) G.timeline.forEach(function (t) { var w = W[t.n]; if (w) { t.phase = w[0]; t.why = w[1]; } });
})();
