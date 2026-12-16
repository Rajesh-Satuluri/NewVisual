/* ============================================================
   modules/interview.js — Interview Q&A hub
   Built like the Kafka Study Hub: one filterable page with
   free-text search + topic filter + difficulty filter + live
   count, and click-to-reveal answer cards. Reuses the shared
   study-* / ty-* styles so it matches the Study Deck surface.
   ============================================================ */
(function () {
  "use strict";
  var AV = (window.AirflowViz = window.AirflowViz || {});

  // [topic, question, answer(html), difficulty]
  var QA = [
    // ---- Fundamentals ----
    ["fundamentals", "What is the difference between an Operator, a Task, and a Task Instance?",
     "An <b>Operator</b> is a template for a unit of work (e.g. <code>PythonOperator</code>). Instantiating it inside a DAG creates a <b>Task</b> — a node in the graph. When a DAG runs for a specific logical date, each task produces a <b>Task Instance</b> — the concrete, stateful execution that moves through the state machine and gets a <code>try_number</code>.", "easy"],
    ["fundamentals", "What does it mean that a DAG file must be \"import-safe\"?",
     "The scheduler re-imports every DAG file on each parse loop. Any code at the <i>top level</i> of the file runs every time — so a network call, a heavy computation, or a slow import at module scope stalls parsing for all DAGs. Keep top-level code trivial; put real work inside task callables.", "med"],
    ["fundamentals", "What exactly is a DAG, and why must it be acyclic?",
     "A <b>DAG</b> (Directed Acyclic Graph) is the pipeline definition — a set of tasks plus their dependency edges. <b>Directed</b>: edges point downstream. <b>Acyclic</b>: no task may depend, directly or transitively, on itself. The scheduler resolves execution order by walking the graph topologically; a cycle would have no valid starting point and could never complete, so Airflow rejects a cyclic DAG at parse time.", "easy"],
    ["fundamentals", "TaskFlow API vs classic operators — when do you use each?",
     "The <b>TaskFlow API</b> (<code>@task</code>) lets you write plain Python functions; Airflow wires XComs automatically from return values and arguments, so the DAG reads like normal code. <b>Classic operators</b> (<code>BashOperator</code>, provider operators like <code>S3ToRedshiftOperator</code>) are explicit templates ideal for integrations with external systems. Real DAGs mix both: TaskFlow for Python glue, provider operators for system I/O.", "med"],
    ["fundamentals", "Why does Airflow require tasks to be idempotent?",
     "Tasks get retried, cleared, and backfilled — the same task instance can execute more than once. If re-running produces duplicate rows or corrupt state, retries become dangerous. An <b>idempotent</b> task yields the same result whether it runs once or five times — e.g. it deletes the target partition before inserting, or uses <code>MERGE</code>/upsert keyed on <code>logical_date</code>. Idempotency is what makes retries and backfills safe.", "med"],
    ["fundamentals", "What is the metadata database and what does it store?",
     "The <b>metadata DB</b> (Postgres/MySQL) is Airflow's single source of truth. It holds DAG-run and task-instance state, the serialized DAG structure, XComs, Connections, Variables, Pools, and the scheduler/triggerer heartbeats. Every component reads and writes it; lose it and you lose all run history and state. Everything else — schedulers, workers, API servers — is stateless and recreatable.", "easy"],

    // ---- Architecture ----
    ["architecture", "Walk me through the components of an Airflow deployment.",
     "<b>Scheduler</b>: parses DAGs, creates runs, and decides which task instances are ready. <b>Executor</b>: hands ready tasks to compute (Local, Celery, or Kubernetes). <b>Workers</b>: actually run task code — a Celery pool or K8s pods. <b>Triggerer</b>: runs async triggers for deferrable tasks. <b>API server / webserver</b>: serves the UI and REST API. <b>Metadata DB</b>: the stateful source of truth. In Airflow 3 a separate <b>DAG processor</b> parses the files.", "easy"],
    ["architecture", "What does the scheduler actually do on each loop?",
     "Every loop it asks the same questions against the metadata DB: <i>Are there new DAG runs to create</i> (has an interval elapsed)? <i>Which task instances have all upstream dependencies satisfied</i> and can move to <span class='state-chip scheduled'>scheduled</span>? <i>Are there free pool / parallelism slots</i> to enqueue them? <i>Did running tasks finish, fail, or time out</i>? <i>Are any retries due</i>? It never runs task code itself — it only changes state and hands ready tasks to the executor.", "med"],
    ["architecture", "What is the DAG processor and why was it separated from the scheduler?",
     "Parsing arbitrary user DAG code in the scheduler process is a reliability and security risk — a slow or broken file can stall all scheduling. Airflow isolates <b>DAG parsing</b> into a <b>DAG processor</b> that reads the files, serializes the DAG structure into the metadata DB, and lets the scheduler work purely from that serialized form. This shields the scheduler from user code and lets the UI render DAGs without importing them.", "hard"],
    ["architecture", "Executor vs scheduler — what's the division of labour?",
     "The <b>scheduler</b> decides <i>what</i> should run and <i>when</i>: state transitions, dependency resolution, slot accounting. The <b>executor</b> decides <i>where</i> and <i>how</i> that work runs — it takes a queued task instance onto compute (a Celery worker, a K8s pod, a local subprocess) and reports the result back. Swapping executors changes the runtime substrate without touching your DAGs.", "med"],
    ["architecture", "How are task logs collected and shown in the UI?",
     "A task writes logs on whatever worker or pod runs it. The API server can't reach that local disk, so production uses <b>remote logging</b>: the worker ships logs to S3/GCS/ELK and the UI reads them back from there. Without remote logging, logs vanish when a Kubernetes pod is deleted. The log path is templated by DAG / run / <code>try_number</code>, so each attempt is separately retrievable.", "med"],

    // ---- Scheduling ----
    ["scheduling", "Explain logical_date vs the actual run time.",
     "<code>logical_date</code> (formerly <code>execution_date</code>) is the timestamp the run <i>represents</i> — the start of the data interval. A daily DAG for Jan 15 has <code>logical_date=2024-01-15</code> but actually executes at the <i>end</i> of that interval (early Jan 16). This is why Airflow is ideal for batch: it processes a completed interval.", "med"],
    ["scheduling", "What is catchup and why is it often disabled?",
     "With <code>catchup=True</code>, when a DAG is unpaused the scheduler creates a run for <i>every</i> missed interval from <code>start_date</code> to now. A DAG dormant for a year could spawn 365 runs at once — a stampede. Most teams set <code>catchup=False</code> and use explicit backfills for history.", "easy"],
    ["scheduling", "catchup vs backfill — what's the difference?",
     "<b>catchup</b> is automatic: unpause a DAG with <code>catchup=True</code> and the scheduler creates runs for every missed interval since <code>start_date</code>. <b>backfill</b> is a deliberate, bounded CLI operation — <code>airflow dags backfill -s START -e END</code> — that you run to (re)process a specific historical window on demand. Most teams disable catchup and reach for explicit backfills.", "med"],
    ["scheduling", "How does data-aware (Asset/Dataset) scheduling work?",
     "Instead of a cron, a DAG can be scheduled on <b>Assets</b>. When an upstream task updates an asset it produces, Airflow triggers the downstream DAGs that consume it. This builds event-driven pipelines where a run happens because data is ready, not because a clock ticked.", "med"],
    ["scheduling", "What is a Timetable and when do you need a custom one?",
     "A <b>Timetable</b> is the object that decides a DAG's data intervals and next run; cron and <code>timedelta</code> schedules are built on timetables. You write a <b>custom timetable</b> when your cadence can't be expressed as cron — 'the last business day of each month', 'every weekday except holidays', or trading-session windows. It returns the <code>DataInterval</code> and the next scheduling boundary.", "hard"],
    ["scheduling", "Explain depends_on_past and wait_for_downstream.",
     "<code>depends_on_past=True</code> holds a task instance until the <i>same task</i> in the <i>previous</i> DAG run succeeded — useful for stateful incremental loads that must run in order. <code>wait_for_downstream=True</code> is stronger: a task waits until the previous run's copy of it <i>and everything immediately downstream</i> has succeeded. Both serialize history and can stall a pipeline if an old run is stuck.", "hard"],
    ["scheduling", "What does max_active_runs control, and why cap it?",
     "<code>max_active_runs</code> limits how many DAG runs of the same DAG can be <span class='state-chip running'>running</span> at once. During a catchup or manual backfill, without this cap dozens of runs could execute in parallel and overwhelm a shared source database or blow past API rate limits. Setting it to 1 forces runs to execute strictly one interval at a time.", "med"],

    // ---- Execution ----
    ["execution", "Compare the Celery and Kubernetes executors.",
     "<b>Celery</b>: a warm pool of long-lived workers pulling tasks from a broker (Redis/RabbitMQ) by queue. Near-zero startup latency; idle workers cost money; weaker isolation. <b>Kubernetes</b>: one fresh pod per task instance — perfect isolation and per-task resources, native autoscaling, but seconds of pod-startup latency per task. Combine both with the CeleryKubernetesExecutor.", "med"],
    ["execution", "What problem do deferrable operators and the triggerer solve?",
     "A classic sensor holds a worker slot the entire time it polls — 100 waiting sensors block 100 slots. A <b>deferrable</b> operator instead yields its slot and hands an async <b>trigger</b> to the <b>triggerer</b> process, which watches thousands of conditions on one event loop. When the condition fires, the task is rescheduled onto a worker.", "hard"],
    ["execution", "How do tasks pass data, and what's the anti-pattern?",
     "Via <b>XCom</b> — a small key-value stored in the metadata DB, returned from one task and pulled by another. The anti-pattern is pushing <i>large</i> data (a DataFrame, a file) through XCom: it bloats the DB and is slow. Pass a pointer instead (an S3 path, a table name) and let the downstream task fetch it.", "easy"],
    ["execution", "parallelism vs per-DAG concurrency vs max_active_runs — untangle them.",
     "Three different ceilings. <code>core.parallelism</code>: the cluster-wide cap on task instances running at once across <i>all</i> DAGs. <code>max_active_tasks_per_dag</code>: the cap for a <i>single</i> DAG. <code>max_active_runs</code>: how many <i>runs</i> of one DAG run concurrently. A task can be starved by any of the three, so when tasks sit in <span class='state-chip scheduled'>scheduled</span>, check all three — plus pools.", "hard"],
    ["execution", "What is a Pool and when do you use one?",
     "A <b>Pool</b> caps concurrency against a <i>shared resource</i> rather than the whole cluster. If an external API tolerates only 5 concurrent calls, put its tasks in a pool with 5 slots; the scheduler queues the sixth until a slot frees. Pools cut across DAGs, so they're the right tool for protecting a fragile database, a licensed connector, or a rate-limited API.", "med"],
    ["execution", "How do you route tasks to specific workers?",
     "With the Celery executor each task has a <code>queue</code> and workers subscribe to queues (<code>airflow celery worker -q gpu,default</code>). Route heavy or specialised tasks (GPU jobs, high-memory ETL) to a dedicated queue served by appropriately-sized workers, and everyday tasks to a default queue. With the Kubernetes executor you instead attach a <code>pod_override</code> to request resources per task.", "med"],
    ["execution", "A Sensor can run in 'poke' or 'reschedule' mode — what's the difference?",
     "In <b>poke</b> mode (the default) the sensor holds its worker slot and re-checks on a fixed interval — low latency, but expensive on slots. In <b>reschedule</b> mode it releases the slot between checks and is re-queued each interval — freeing slots for long waits at the cost of scheduling overhead. For very long or numerous waits, prefer a <b>deferrable</b> sensor, which offloads the wait to the triggerer entirely.", "med"],

    // ---- Reliability ----
    ["reliability", "How do retries with exponential backoff behave?",
     "With <code>retries=3</code> and <code>retry_exponential_backoff=True</code>, a failed task waits <code>retry_delay × 2^(try-1)</code> before each retry (5m, 10m, 20m …), capped by <code>max_retry_delay</code>. It stays <span class='state-chip up-for-retry'>up-for-retry</span> between attempts and only becomes <span class='state-chip failed'>failed</span> after exhausting all retries.", "med"],
    ["reliability", "What is a zombie task and how is it handled?",
     "A task instance that shows <span class='state-chip running'>running</span> but whose worker has died (OOM, eviction) without reporting back. Its heartbeat goes stale; the scheduler's zombie detection reaps it after <code>scheduler_zombie_task_threshold</code>, marking it up-for-retry so <code>retries</code> can recover it.", "med"],
    ["reliability", "What is an SLA, and what happens on an SLA miss?",
     "An <b>SLA</b> is a deadline measured from the run's <code>logical_date</code>. If a task isn't done by then, Airflow records an <b>SLA miss</b> and fires <code>sla_miss_callback</code> (and can email). Crucially it does <i>not</i> fail or kill the task — it's an alerting signal that the pipeline is late, so on-call and downstream consumers can react. (SLA semantics have shifted across versions — know your target version.)", "med"],
    ["reliability", "Walk through the task callbacks and when each fires.",
     "<code>on_execute_callback</code> when a task instance starts; <code>on_success_callback</code> when it succeeds; <code>on_retry_callback</code> on each retry; <code>on_failure_callback</code> when it fails <i>terminally</i> (after retries are exhausted); and at DAG level <code>sla_miss_callback</code> for lateness. Put alerting (Slack/PagerDuty) in <code>on_failure_callback</code>, not in the task body, so it fires even on unexpected errors.", "med"],
    ["reliability", "Explain trigger rules — the default and two useful non-defaults.",
     "A <b>trigger rule</b> decides when a task runs based on its upstreams' states. The default is <code>all_success</code>. <code>all_done</code> runs once every upstream finishes regardless of outcome — perfect for a cleanup or 'always send a report' task. <code>one_failed</code> fires the moment any upstream fails — ideal for an alert task. Others include <code>none_failed_min_one_success</code>, <code>all_failed</code>, and <code>always</code>.", "med"],
    ["reliability", "A task failed. How do you re-run just it and its downstream?",
     "Use <b>Clear</b> — in the UI select the failed task instance and clear it with 'Downstream' (and optionally 'Recursive') selected. Clearing resets those task instances to a cleared state and the scheduler re-runs them; upstream successes are untouched. From the CLI: <code>airflow tasks clear DAG -t TASK -d</code>. Because tasks are idempotent, re-running is safe.", "easy"],
    ["reliability", "What's the difference between clearing a task and marking it success?",
     "<b>Clear</b> resets a task instance so the scheduler genuinely re-runs it, respecting dependencies — use it when the work must actually execute again. <b>Mark success</b> forces the state to <span class='state-chip success'>success</span> <i>without running anything</i> — use it to step past a task you've fixed by hand or that's known-good, so downstream tasks unblock. Marking success on a task that never ran can leave data gaps, so do it deliberately.", "med"],

    // ---- Operations ----
    ["ops", "How do you make an Airflow deployment highly available?",
     "Run <b>2+ active-active schedulers</b> (they coordinate via DB row-locking — no leader election), stateless <b>API servers behind a load balancer</b>, an autoscaled <b>worker fleet</b>, redundant <b>triggerers</b>, and an <b>HA metadata DB</b> fronted by <b>PgBouncer</b>. The metadata DB is the one true stateful dependency — protect and back it up.", "hard"],
    ["ops", "The scheduler stopped creating tasks. How do you debug it?",
     "Check <code>scheduler.heartbeat</code> — if stale, the scheduler is down or blocked. A common cause is a slow DAG-parse loop from an expensive top-level import stalling the whole cycle. Also verify DB connectivity and that pools/parallelism aren't exhausted. Running multiple schedulers prevents a single failure from halting scheduling entirely.", "med"],
    ["ops", "DAG parsing is slow and the UI lags. How do you scale it?",
     "Move parsing off the scheduler with a dedicated <b>DAG processor</b>, raise <code>min_file_process_interval</code> so files aren't re-parsed too aggressively, and split giant DAG files (top-level cost is paid every parse). Keep top-level code import-cheap. For very large fleets, shard DAGs across multiple DAG processors and run <b>multiple schedulers</b> for throughput.", "hard"],
    ["ops", "What is PgBouncer and why is it almost mandatory at scale?",
     "Every scheduler loop, worker, and triggerer opens DB connections; hundreds of workers can exhaust Postgres's connection limit and crush it. <b>PgBouncer</b> is a lightweight connection pooler that sits in front of the metadata DB and multiplexes many client connections onto a small pool of real ones. The official Helm chart ships it for exactly this reason.", "med"],
    ["ops", "How should secrets (DB passwords, API keys) be managed?",
     "Never hard-code them in DAGs. Store them as <b>Connections</b> and <b>Variables</b>, which Airflow encrypts at rest with a Fernet key. Better, configure a <b>secrets backend</b> (AWS Secrets Manager, GCP Secret Manager, Vault) so Airflow fetches secrets at runtime and they never live in the metadata DB at all. Scope access with the backend's IAM and rotate the Fernet key carefully.", "med"],
    ["ops", "How do you deploy DAG changes without downtime?",
     "DAGs are just files the scheduler picks up on its next parse, so deploys are rolling by nature: sync new files (git-sync sidecar, baked image, or shared volume) and the scheduler reloads them — no restart needed. Keep changes <b>backward-compatible</b> for in-flight runs, bump a DAG version rather than mutating history, and gate risky changes behind a paused DAG until validated with <code>airflow dags test</code>.", "med"],
    ["ops", "What do you monitor in a production Airflow?",
     "The <b>scheduler heartbeat</b> (stale = scheduling is dead), DAG-parse time, <b>task failure rate</b>, task duration vs baseline (SLA drift), pool <code>open_slots</code> and queued-task backlog, executor/worker health, the triggerer heartbeat, and metadata-DB connections/latency. Export via StatsD/Prometheus and alert on the heartbeat and failure-rate first — they catch the most damaging outages.", "med"],
    ["ops", "How do you upgrade Airflow safely?",
     "Read the release notes for breaking changes and provider bumps; upgrade in staging first; <b>back up the metadata DB</b>; then run <code>airflow db migrate</code> to apply schema migrations. Pause DAGs or drain in-flight runs during the migration window, upgrade schedulers/workers/API server to matching versions together, and validate with <code>airflow dags test</code> before unpausing.", "med"]
  ];

  // topic id → label (for the filter dropdown and per-card tag)
  var TOPICS = [
    ["fundamentals", "Fundamentals"], ["architecture", "Architecture"],
    ["scheduling", "Scheduling"], ["execution", "Execution"],
    ["reliability", "Reliability"], ["ops", "Operations"]
  ];
  var TOPIC_LABEL = {};
  TOPICS.forEach(function (t) { TOPIC_LABEL[t[0]] = t[1]; });

  function escAttr(s) { return s.replace(/"/g, ""); }

  var EDIT_PREFIX = "afviz_iqedit_";

  function editKey(index) { return EDIT_PREFIX + index; }

  function loadEdit(index) {
    try {
      var raw = localStorage.getItem(editKey(index));
      if (!raw) return null;
      var edit = JSON.parse(raw);
      return edit && typeof edit === "object" ? edit : null;
    } catch (e) { return null; }
  }

  function saveEdit(index, edit) {
    try {
      if (edit && (typeof edit.q === "string" || typeof edit.a === "string")) {
        localStorage.setItem(editKey(index), JSON.stringify(edit));
      } else {
        localStorage.removeItem(editKey(index));
      }
    } catch (e) {}
  }

  function applyEdit(index, row) {
    var edit = loadEdit(index);
    return {
      topic: row[0],
      q: edit && typeof edit.q === "string" ? edit.q : row[1],
      a: edit && typeof edit.a === "string" ? edit.a : row[2],
      diff: row[3],
      edited: !!edit
    };
  }

  var module = {
    id: "interview",
    title: "Interview Q&A",
    fullWidth: true,
    _root: null, _handler: null,

    render: function (container) {
      var topicOpts = TOPICS.map(function (t) {
        return '<option value="' + t[0] + '">' + t[1] + "</option>";
      }).join("");

      container.innerHTML =
        '<div class="module-header animate-fade-in-up">' +
          '<div class="module-eyebrow">Apache Airflow · Interview Prep</div>' +
          '<h1 class="module-title">Interview Q&amp;A: the questions you\'ll actually be asked</h1>' +
          '<p class="module-subtitle">' + QA.length + " senior data-engineering questions across " + TOPICS.length +
            " topics, probing how Airflow behaves under the hood. Search the text, filter by topic or difficulty, " +
            "and click a question to reveal a complete, precise answer.</p>" +
        "</div>" +
        '<div class="callout tip"><span class="callout-icon">🎤</span><div class="callout-body">' +
          "Want <b>scenario</b> and <b>community-sourced</b> questions to rehearse out loud? See the <a href=\"#interview-bank\">Interview Question Bank</a>.</div></div>" +
        '<div class="study-toolbar">' +
          '<input class="study-search" id="iv-search" type="text" placeholder="🔍 Search questions…" autocomplete="off" aria-label="Search questions" />' +
          '<select class="study-select" id="iv-topic" aria-label="Topic"><option value="">All topics</option>' + topicOpts + "</select>" +
          '<select class="study-select" id="iv-diff" aria-label="Difficulty"><option value="">All levels</option><option value="easy">Easy</option><option value="med">Medium</option><option value="hard">Hard</option></select>' +
          '<span class="study-count" id="iv-count"></span>' +
        "</div>" +
        '<div class="study-list" id="iv-list"></div>' +
        '<div class="study-empty" id="iv-empty" hidden>No questions match — broaden your filters.</div>';

      var listEl = container.querySelector("#iv-list");
      var countEl = container.querySelector("#iv-count");
      var emptyEl = container.querySelector("#iv-empty");
      var search = container.querySelector("#iv-search");
      var topicSel = container.querySelector("#iv-topic");
      var diffSel = container.querySelector("#iv-diff");
      this._root = container;

      function cardHTML(row, index) {
        var current = applyEdit(index, row);
        var topic = current.topic, q = current.q, a = current.a, diff = current.diff;
        var label = TOPIC_LABEL[topic] || topic;
        var hay = escAttr((q + " " + a + " " + label).toLowerCase());
        return '<div class="study-card afiv-card' + (current.edited ? " afiv-edited" : "") + '" data-index="' + index + '" data-hay="' + hay + '" data-topic="' + topic + '" data-diff="' + diff + '">' +
          '<div class="afiv-card-head">' +
            '<button class="study-q" aria-expanded="false">' +
              '<span class="study-q-text">' + q + "</span>" +
              '<span class="study-tags">' +
                '<span class="study-mod-tag">' + label + '</span><span class="ty-diff ty-' + diff + '">' + diff + "</span>" +
              "</span>" +
            "</button>" +
            '<span class="afiv-tools">' +
              '<span class="afiv-badge"' + (current.edited ? "" : " hidden") + '>edited</span>' +
              '<button type="button" class="afiv-edit" aria-label="Edit this question" title="Edit question and answer">✎</button>' +
            "</span>" +
          "</div>" +
          '<div class="study-a" hidden><p class="afiv-answer">' + a + "</p></div>" +
        "</div>";
      }

      listEl.innerHTML = QA.map(cardHTML).join("");
      var cards = Array.prototype.slice.call(listEl.querySelectorAll(".study-card"));

      function refreshCard(card, row) {
        var index = Number(card.getAttribute("data-index"));
        var current = applyEdit(index, row);
        var label = TOPIC_LABEL[current.topic] || current.topic;
        var qText = card.querySelector(".study-q-text");
        var answer = card.querySelector(".afiv-answer");
        var badge = card.querySelector(".afiv-badge");
        if (qText) qText.innerHTML = current.q;
        if (answer) answer.innerHTML = current.a;
        card.classList.toggle("afiv-edited", current.edited);
        if (badge) {
          badge.hidden = !current.edited;
          badge.style.display = current.edited ? "inline-flex" : "none";
        }
        card.setAttribute("data-hay", escAttr((current.q + " " + current.a + " " + label).toLowerCase()));
      }

      function enterEdit(card, row) {
        var index = Number(card.getAttribute("data-index"));
        var current = applyEdit(index, row);
        var button = card.querySelector(".study-q");
        var answer = card.querySelector(".study-a");
        if (card.classList.contains("afiv-editing")) return;

        card.classList.add("afiv-editing");
        button.setAttribute("aria-expanded", "true");
        answer.hidden = false;
        answer.innerHTML =
          '<div class="afiv-editor">' +
            '<label class="afiv-label">Question</label>' +
            '<div class="afiv-field afiv-question-field" contenteditable="true" role="textbox" aria-label="Edit question">' + current.q + '</div>' +
            '<label class="afiv-label">Answer</label>' +
            '<div class="afiv-field afiv-answer-field" contenteditable="true" role="textbox" aria-label="Edit answer">' + current.a + '</div>' +
            '<div class="afiv-actions">' +
              '<button type="button" class="afiv-btn afiv-save">Save</button>' +
              '<button type="button" class="afiv-btn afiv-cancel">Cancel</button>' +
              '<button type="button" class="afiv-btn afiv-reset"' + (current.edited ? "" : " hidden") + '>Reset to original</button>' +
            '</div>' +
          '</div>';

        var qField = answer.querySelector(".afiv-question-field");
        var aField = answer.querySelector(".afiv-answer-field");
        qField.focus();

        function finish() {
          card.classList.remove("afiv-editing");
          answer.innerHTML = '<p class="afiv-answer">' + applyEdit(index, row).a + "</p>";
          refreshCard(card, row);
        }

        answer.querySelector(".afiv-save").addEventListener("click", function () {
          var q = (qField.innerHTML || "").trim();
          var a = (aField.innerHTML || "").trim();
          var next = {};
          if (q && q !== row[1].trim()) next.q = q;
          if (a && a !== row[2].trim()) next.a = a;
          saveEdit(index, next);
          finish();
        });
        answer.querySelector(".afiv-cancel").addEventListener("click", finish);
        answer.querySelector(".afiv-reset").addEventListener("click", function () {
          saveEdit(index, null);
          finish();
        });
        answer.addEventListener("keydown", function (e) {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            answer.querySelector(".afiv-save").click();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            finish();
          }
        });
      }

      cards.forEach(function (card) {
        var index = Number(card.getAttribute("data-index"));
        var editButton = card.querySelector(".afiv-edit");
        editButton.addEventListener("click", function (e) {
          e.preventDefault();
          e.stopPropagation();
          enterEdit(card, QA[index]);
        });
      });

      function apply() {
        var qv = search.value.trim().toLowerCase();
        var t = topicSel.value, d = diffSel.value;
        var shown = 0;
        cards.forEach(function (c) {
          var ok = (!qv || c.getAttribute("data-hay").indexOf(qv) !== -1) &&
                   (!t || c.getAttribute("data-topic") === t) &&
                   (!d || c.getAttribute("data-diff") === d);
          c.hidden = !ok; if (ok) shown++;
        });
        countEl.textContent = shown + " / " + QA.length;
        emptyEl.hidden = shown !== 0;
      }

      function onClick(e) {
        var btn = e.target.closest(".study-q");
        if (!btn) return;
        var card = btn.closest(".study-card");
        var ans = card.querySelector(".study-a");
        var open = btn.getAttribute("aria-expanded") === "true";
        btn.setAttribute("aria-expanded", String(!open));
        ans.hidden = open;
        card.classList.toggle("open", !open);
      }

      this._handler = function (e) { onClick(e); };
      container.addEventListener("click", this._handler);
      search.addEventListener("input", apply);
      topicSel.addEventListener("change", apply);
      diffSel.addEventListener("change", apply);
      apply();
    },

    destroy: function () {
      if (this._root && this._handler) this._root.removeEventListener("click", this._handler);
      this._root = null; this._handler = null;
    }
  };

  AV.registerModule(module);
})();
