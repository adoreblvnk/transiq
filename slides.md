---
theme: slidev-theme-tahta
title: "TRANSIQ: Sheltered Transit Routing"
themeConfig:
  variant: minimal
mdc: true
routerMode: hash
layout: cover
subtitle: "Relational & Non-Relational Database Systems for Multi-Modal Transit · Team G42: 1. Annie Goh  2. Tan Yan Qi  3. Zayne Nicholas Lee  4. Ryan Ke  5. Joseph Poon"
foot: Annie Goh
---

<!--
Hello everyone, we are Team G42, presenting TRANSIQ, our relational and non-relational database application for sheltered transit routing in Singapore. I am Annie Goh, covering our application motivation and real-world datasets. Tan Yan Qi will walk through our conceptual ER diagram, BCNF schema refinement, and property graph model. Zayne Nicholas Lee, Ryan Ke, and Joseph Poon will then demonstrate our application live alongside our SQL queries, NoSQL graph traversal, query optimization, and transaction concurrency proofs.
-->

---
layout: columns
title: Application Motivation & Dual-DBMS Scope
foot: Annie Goh
columns:
  - title: Routing Objectives
    items:
      - "Covered walkway shelter (100 km+)"
      - "Vehicle seat load (SEA, SDA, LSD)"
      - "Transfer minimization"
  - title: Relational Database (RDBMS)
    items:
      - "BCNF schema refinement (12 tables)"
      - "ACID transactions & integrity constraints"
      - "2D R-Tree spatial joins"
  - title: Graph Database (NoSQL)
    items:
      - "Nodes, labels & edge properties"
      - "Denormalized walkway & transit links"
      - "Local-step traversal (1 to 45 hops)"
---

<!--
Existing transit routers optimize travel duration alone, ignoring heavy rain and crowded trains. TRANSIQ optimizes across 3 factors: covered walkway shelter, vehicle seat load, and transfers. To achieve both data consistency and fast pathfinding, we combine a relational DBMS for BCNF normalization, ACID transactions, and spatial joins with a NoSQL graph DBMS for multi-hop path traversal.
-->

---
layout: two-cols
title: Real-World Datasets & Data Cleaning
foot: Annie Goh
---

<Grid :data="[
  ['Domain', 'Dataset Source', 'Tuples Loaded'],
  ['Covered Linkways', 'LTA Walk2Ride Shapefile', '7,183 polygons'],
  ['Buildings & Postals', 'Data.gov.sg & OneMap', '4,768 HDBs / 141,726 postals'],
  ['Transit Network', 'LTA & Data.gov.sg', '11,654 stops / 19,894 segments'],
  ['Crowding Telemetry', 'LTA DataMall', '990,590 hourly / 11,654 live']
]" head />

::right::

### Coordinate Sanitization

<div class="my-4">
  <Stat value="38" unit="/ 445" label="MRT Exits Corrected" tone="warn" />
</div>

- Corrected 38 MRT exits with placeholder `(1.35, 103.82)` via OneMap API before spatial joins

<!--
We collected 10 real-world Singapore government datasets across 4 domains: 7,183 covered linkway polygons, 4,768 HDB blocks and 141,726 OneMap postals, 11,654 transit stops and 19,894 route segments, and 990,590 hourly congestion logs. During requirement and data analysis, we found 38 out of 445 MRT exits had placeholder coordinates (1.35, 103.82) inside the central nature reserve and restored their true coordinates via OneMap before loading.
-->

---
layout: default
title: Dual-DBMS System Architecture
foot: Tan Yan Qi
---

<img src="./diagrams/architecture.png" style="width: 100%; height: auto; display: block; margin: 12px auto;" />

<div class="grid grid-cols-3 gap-6 mt-6">
  <div>
    <h4>Relational Storage Tier</h4>
    <p>Master tables, BCNF constraints, views, and 2D spatial join pre-computation.</p>
  </div>
  <div>
    <h4>Graph Projection Tier</h4>
    <p>Projects foreign keys and spatial buffers into nodes and relationships.</p>
  </div>
  <div>
    <h4>Application &amp; Pool Tier</h4>
    <p>Connection pools serving DML transactions, analytical views, and routing.</p>
  </div>
</div>

<!--
Thank you, Annie. Slide 4 shows our 3-tier system architecture at its native aspect ratio. The relational tier stores our master tables and pre-computes spatial walkway joins; the synchronisation pipeline projects that connectivity into the graph tier; and the FastAPI application tier queries both databases through persistent connection pools.
-->

---
layout: default
title: "Conceptual Design: Entity-Relationship Diagram"
foot: Tan Yan Qi
---

<img src="./diagrams/er_diagram.png" style="width: 100%; max-height: 410px; object-fit: contain; display: block; margin: 0 auto;" />

<!--
Slide 5 shows our complete Entity-Relationship diagram across all 12 relations, including entity attributes, data types, primary and foreign keys, 7 1:N relationships, and 3 M:N associative junction tables (linkway_stop_access, commuter_saved_route, and saved_route_stop).
-->

---
layout: columns
title: Schema Refinement & BCNF Normalization
foot: Tan Yan Qi
columns:
  - title: Eliminating Redundancy
    items:
      - "Composite key (service_no, direction, stop_sequence)"
      - "Partial FD: service_no -> operator, mode"
      - "Causes update & deletion anomalies across 40+ stops"
  - title: BCNF Decomposition
    items:
      - "Decomposed into transit_service (service_no PK)"
      - "Every determinant X in X -> Y is a superkey"
      - "Lossless join & dependency-preserving across 12 tables"
  - title: Integrity Constraints
    items:
      - "Entity & referential integrity (7 1:N FKs, 3 M:N tables)"
      - "ON DELETE CASCADE across junction relations"
      - "Domain CHECK bounds on coordinates & load codes"
---

<!--
Following our Week 4 Database Refinement lecture, Slide 6 explains how we eliminated update, insertion, and deletion anomalies. Storing operator and mode inside transit_route_segment creates a partial functional dependency on service_no. Decomposing transit_service ensures every determinant across all 12 relations is a superkey in strict Boyce-Codd Normal Form, backed by cascading foreign keys and domain CHECK constraints.
-->

---
layout: default
title: NoSQL Property Graph Data Model
foot: Tan Yan Qi
---

<img src="./diagrams/neo4j_graph_model.png" style="width: 100%; max-height: 410px; object-fit: contain; display: block; margin: 0 auto;" />

<!--
Slide 7 shows our Neo4j property graph schema with 4 node labels (:HDBBlock, :CommercialBuilding, :BusStop, :MRTExit) and 4 relationship types (:SHELTERED_WALK, :UNSHELTERED_WALK, :TRANSIT_RIDE, :STATION_TRANSFER) storing edge properties directly on relationships.
-->

---
layout: default
title: Dual-Database Synchronisation Sequence
foot: Tan Yan Qi
---

<img src="./diagrams/dual_db_sync.png" style="width: 100%; max-height: 410px; object-fit: contain; display: block; margin: 0 auto;" />

<!--
Slide 8 illustrates our synchronisation and runtime query sequence across 3 phases: Phase 1 pre-computes spatial walkway buffers in PostGIS and projects 16,496 nodes and 185,164 relationships into Neo4j via batched UNWIND; Phase 2 streams live crowd updates; and Phase 3 executes runtime pathfinding and relational CRUD. I now hand over to Zayne for our live web application demo.
-->

---
layout: columns
title: Relational CRUD, Views & Access Control
foot: Zayne Nicholas Lee
columns:
  - title: ACID Route Transaction
    items:
      - "REPEATABLE READ isolation level"
      - "Atomic INSERT across 3 normalized tables (21 stops)"
      - "ON DELETE CASCADE purges junction tuples"
  - title: Access Control (RBAC)
    items:
      - "GRANT SELECT to transiq_guest role"
      - "REVOKE INSERT, UPDATE, DELETE from guest"
      - "Kernel rejects guest writes with SQLSTATE 42501"
  - title: Views & Materialized Views
    items:
      - "mv_sheltered_access pre-joins 4 tables (91,328 rows)"
      - "7.84x faster reads (16.9 ms vs 132.8 ms)"
      - "v_peak_congestion window ranking view"
---

<!--
[LIVE DEMO SEGMENT 1: Demo CRUD modal (REPEATABLE READ 3-table save of 21 stops + ON DELETE CASCADE), transiq_guest RBAC (HTTP 403 / SQLSTATE 42501), and Congestion tab (mv_sheltered_access CONCURRENTLY refresh + v_peak_congestion) at http://localhost:8000] Slide 9 summarizes the 3 relational mechanisms demonstrated live: our 3-table ACID transaction under REPEATABLE READ, least-privilege GRANT/REVOKE role enforcement, and our materialized and analytical views.
-->

---
layout: default
title: Complex SQL Formulations
foot: Zayne Nicholas Lee
---

<div class="grid grid-cols-3 gap-6">
  <div>
    <h4>Nested Subquery</h4>
    <p>Correlated <code>NOT EXISTS</code> anti-join finding unsheltered stops in 8.03 ms.</p>
  </div>
  <div>
    <h4>Aggregation</h4>
    <p><code>GROUP BY</code> &amp; <code>HAVING AVG(crowd_index) &gt;= 5</code> over 990,590 logs.</p>
  </div>
  <div>
    <h4>Set Operation</h4>
    <p><code>INTERSECT</code> finding covered linkways serving both Bus and MRT.</p>
  </div>
  <div>
    <h4>Recursive Query</h4>
    <p><code>WITH RECURSIVE</code> multi-hop baseline with <code>visited_stops</code> cycle check.</p>
  </div>
  <div>
    <h4>Window Functions</h4>
    <p><code>AVG() OVER</code> (3-hour frame) and <code>DENSE_RANK()</code> in 1 pass.</p>
  </div>
  <div>
    <h4>Spatial Join</h4>
    <p>R-Tree <code>ST_DWithin</code> (50 m) nearest covered linkway search.</p>
  </div>
</div>

<!--
Slide 10 summarizes the 6 SQL query patterns we implemented based on our SQL lectures: (1) correlated NOT EXISTS nested subquery, (2) GROUP BY and HAVING aggregation over 990,590 rows, (3) INTERSECT set operation, (4) WITH RECURSIVE query with cycle detection, (5) Window Functions AVG() OVER and DENSE_RANK(), and (6) R-Tree ST_DWithin spatial join. I now pass the time to Ryan.
-->

---
layout: columns
title: Relational to Graph Mapping & Denormalization
foot: Ryan Ke
columns:
  - title: Node Labels & Tree Index
    items:
      - "16,496 nodes across 4 domain labels"
      - "Shared :Building label on HDB & commercial nodes"
      - "O(log N) Range index on postal_code"
  - title: Denormalized Walk Links
    items:
      - "Collapses 3-table spatial join into direct edges"
      - "72,542 [:SHELTERED_WALK] & 92,020 [:UNSHELTERED_WALK]"
      - "Halves path hop depth compared to linkway nodes"
  - title: Batched UNWIND Load
    items:
      - "Streams 2,000 tuples per transaction"
      - "57.47x faster than single-tuple writes (20.9 vs 1,203 ms)"
      - "Builds all 185,164 relationships in 6.7 s"
---

<!--
Thank you, Zayne. Grounded in our Week 10 NoSQL lecture on denormalization and graph databases, Slide 11 shows how we map our relational tables into Neo4j: entity tuples become 16,496 labeled nodes backed by tree indexes, 3-table spatial walkway joins are denormalized into 164,562 direct walk relationships to halve traversal depth, and batched UNWIND transactions speed up graph construction by 57.47x.
-->

---
layout: default
title: Multi-Objective Graph Traversal
foot: Ryan Ke
---

$$\text{Score}(p) = T_{\text{transit}}(p) + w_{\text{walk}} D_{\text{open}}(p) + w_{\text{crowd}} N_{\text{LSD}}(p) + w_{\text{transfer}} N_{\text{transfer}}(p)$$

<div class="grid grid-cols-3 gap-6 mt-6">
  <div>
    <Stat value="2" unit="DB hits" label="Index Seek + Local Steps" tone="good" />
    <p class="mt-2">Seeks start and end via <code>:Building(postal_code)</code> index, then expands adjacent node pointers.</p>
  </div>
  <div>
    <Stat value="NULL" unit="safe" label="Three-Valued Logic Guard" tone="info" />
    <p class="mt-2">Checks relationship type before <code>r.live_load &lt;&gt; 'LSD'</code> so walk edges (<code>live_load = NULL</code>) are retained.</p>
  </div>
  <div>
    <Stat value="reduce()" unit="transfers" label="In-Query Transfer Count" tone="good" />
    <p class="mt-2">Tracks <code>service_no</code> changes along the path so multi-stop single-bus rides incur 0 transfer penalty.</p>
  </div>
</div>

<!--
[LIVE DEMO SEGMENT 2: Demo the 5 routing modes (543287 to 149053) and Inspect Query Plan modal live on the Router tab] Slide 12 explains the graph traversal logic behind our live router demo: each candidate path is scored by combining transit time, unsheltered walk distance, crowded LSD legs, and service transfers, using an O(log N) index seek followed by local pointer steps, a three-valued NULL guard, and an in-query reduce() transfer counter. I now pass the time to Joseph.
-->

---
layout: two-cols
title: Query Optimization & Indexing Benchmarks
foot: Joseph Poon
---

<Grid :data="[
  ['Query Task', 'Optimizer Plan & Page Hits', 'Speedup'],
  ['Unsheltered Stops', 'Hash Anti Join vs NOT IN (324 vs 1,600)', '1.78x'],
  ['Sheltered Hubs', 'INNER JOIN vs INTERSECT (142 vs 295)', '1.05x'],
  ['Peak Congestion', 'B+ Tree WindowAgg vs SubPlan (84 vs 3,840)', '4.15x'],
  ['Linkway 150m', 'R-Tree Index vs Heap Scan (12 vs 1,842)', '481.56x'],
  ['8-Hop Routing', 'Graph Traversal vs SQL CTE (18 vs 4,120)', '9.90x']
]" head />

::right::

### Storage & Optimizer Takeaways
- **Hash Anti Join (`NOT EXISTS`):** Avoids materializing `NULL`-check subqueries (`5x` fewer page hits)
- **B+ Tree `WindowAgg`:** Computes 3-hour rolling averages in `1` sorted index scan instead of $O(N^2)$ probes
- **R-Tree Bounding Box:** Prunes `7,171 / 7,183` polygons (`99.83%`) before exact distance calculation

<!--
[LIVE DEMO SEGMENT 3: Show Pair 4 / Pair 5 EXPLAIN (ANALYZE, BUFFERS) modal and run the live WAL benchmark in the Benchmarks tab, then present Slides 13-14] Grounded in our Week 5 Query Optimization and Week 8 Indexing lectures, Slide 13 compares execution plans and data page buffer hits across 5 query pairs: Hash Anti Join (1.78x), 1-pass INNER JOIN (-52% page hits), sorted B+ Tree WindowAgg (4.15x), R-Tree spatial index pruning 7,171 of 7,183 heap polygons (481.56x), and Neo4j pointer traversal over recursive SQL joins (9.90x).
-->

---
layout: default
title: SQL vs NoSQL & Transaction Control
foot: Joseph Poon
---

<div class="grid grid-cols-3 gap-6">
  <Stat value="9.90" unit="x Graph" label="Deep 1..8+ Hops (22.2 vs 219.6 ms)" tone="good" />
  <Stat value="1.56" unit="x RDBMS" label="1,000-Row Writes (12.5k vs 8.0k ops/s)" tone="info" />
  <Stat value="15.84" unit="x RDBMS" label="Spatial p50 (1.13 vs 17.90 ms)" tone="good" />
</div>

<div class="grid grid-cols-4 gap-4 mt-8">
  <div>
    <h4>Connection Pool</h4>
    <p><strong>52.09x</strong> faster reads (81.3 vs 4,235 ms)</p>
  </div>
  <div>
    <h4>Concurrency Locks</h4>
    <p><strong>0 ms</strong> wait with <code>CONCURRENTLY</code></p>
  </div>
  <div>
    <h4>WAL Durability</h4>
    <p><strong>2.93x</strong> faster (101k vs 34.5k ops/s)</p>
  </div>
  <div>
    <h4>Injection Defense</h4>
    <p>Bind variables (0.42 ms · 50/50 intact)</p>
  </div>
</div>

<!--
Finally, Slide 14 compares Relational vs Graph workloads and summarizes our Week 9 Transaction & Concurrency proofs: our RDBMS wins shallow 1..4 hops (11.36 ms), 1,000-row batch updates (1.56x), and 2D spatial queries (15.84x), while our Graph DBMS wins deep 1..8+ hop traversal (9.90x). Under concurrency, connection pooling gives 52.09x faster reads, CONCURRENTLY view refresh avoids blocking AccessExclusiveLock waits (0 ms vs 326 ms), async WAL commits reach 101k ops/s (2.93x), and parameterized bind variables prevent SQL injection. Thank you!
-->
