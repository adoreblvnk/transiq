---
theme: slidev-theme-tahta
title: "TRANSIQ: <em>Sheltered Transit</em> Routing"
themeConfig:
  variant: minimal
  accent: '#0f6738'
mdc: true
routerMode: hash
layout: cover
subtitle: "Relational & Non-Relational Database Systems for Multi-Modal Transit · Team G42: 1. Annie Goh  2. Tan Yan Qi  3. Zayne Nicholas Lee  4. Ryan Ke  5. Joseph Poon"
foot: Annie Goh
---

<!--
Hi everyone, we are Team G42 and this is TRANSIQ, our sheltered transit routing system for Singapore. I'm Annie, and I'll cover our problem motivation, why we use two databases, and how we cleaned our datasets.
-->

---
layout: columns
title: Application Motivation & <em>Dual-DBMS</em> Scope
foot: Annie Goh
columns:
  - title: Routing Objectives
    items:
      - "Balances <mark>covered walkway shelter</mark> (100 km+)"
      - "Tracks <mark>vehicle seat load</mark> (SEA, SDA, LSD)"
      - "Optimizes <mark>transfer count</mark>"
  - title: Relational Database (RDBMS)
    items:
      - "Enforces <mark>BCNF schema refinement</mark> (12 tables)"
      - "Guarantees <mark>ACID transactions</mark> & <mark>integrity constraints</mark>"
      - "Executes <mark>2D spatial joins</mark>"
  - title: Graph Database (NoSQL)
    items:
      - "Models stops and buildings as <mark>nodes</mark>"
      - "Stores denormalized walk and transit properties"
      - "Traverses 1 to 45 hops via <mark>local adjacency links</mark>"
---

<!--
Standard transit apps only optimize for travel time. Because of that, during heavy rain they will route you across an open car park just to save a few seconds, or put you onto a packed train when an empty bus is running along the same road. To fix that, we balance three factors at once: covered walkway shelter, seat availability, and transfers. Because no single database handles both strict spatial integrity and deep pathfinding well on its own, we use a dual-database design. Our relational database enforces a normalized schema, ACID transactions, and spatial joins over walkway polygons, while our graph database models buildings and stops as nodes so it can traverse multi-hop routes using direct pointers.
-->

---
layout: two-cols
title: Real-World Datasets & <em>Data Cleaning</em>
foot: Annie Goh
---

<Grid :data="[
  ['Domain', 'Dataset Source', 'Tuples Loaded'],
  ['Covered Linkways', 'LTA Walk2Ride Shapefile', '7,183 polygons'],
  ['Buildings & Postals', 'Data.gov.sg & OneMap', '13,280 bldgs / 141,726 postals'],
  ['Transit Network', 'LTA & Data.gov.sg', '5,976 stops / 26,488 segments'],
  ['Crowding Telemetry', 'LTA DataMall', '210,155 hourly / 9,409 live']

::right::

### Coordinate Sanitization

<div class="my-4">
  <Stat value="38" unit="/ 445" label="MRT Exits Corrected" tone="warn" />
</div>

- Corrected 38 MRT exits with <mark>placeholder (1.35, 103.82)</mark> via OneMap API before <mark>spatial joins</mark>

<!--
To build this network, we pulled government datasets covering covered linkways, buildings, bus and rail routes, and passenger crowd levels. When we inspected the raw MRT exit file, we found exits with placeholder coordinates right in the middle of the central nature reserve. Leaving those in would break our spatial join and disconnect those stations from nearby walkways, so our pipeline queried the OneMap API by station and exit name to restore their true coordinates before loading.
-->

---
layout: default
title: <em>Dual-DBMS</em> System Architecture
foot: Tan Yan Qi
---

<img src="./diagrams/architecture.png" style="width: 100%; height: auto; display: block; margin: 12px auto;" />

<div class="grid grid-cols-3 gap-6 mt-6">
  <div>
    <h4>Relational Storage Tier</h4>
    <p>Master tables, <mark>BCNF constraints</mark>, views, and <mark>2D spatial join</mark> pre-computation.</p>
  </div>
  <div>
    <h4>Graph Projection Tier</h4>
    <p>Projects <mark>foreign keys</mark> and <mark>spatial buffers</mark> into nodes and relationships.</p>
  </div>
  <div>
    <h4>Application &amp; Pool Tier</h4>
    <p><mark>Connection pools</mark> serving <mark>DML transactions</mark>, analytical views, and routing.</p>
  </div>
</div>

<!--
I'm Yan Qi. Because we use two databases, we need a clear division of labor between them. PostgreSQL acts as our primary source of truth where raw datasets land and where PostGIS pre-computes spatial walkway joins. Our sync worker then projects that network into Neo4j, and our backend queries both engines through connection pools.
-->

---
layout: default
title: "Conceptual Design: <em>Entity-Relationship</em> Diagram"
foot: Tan Yan Qi
---

<img src="./diagrams/er_diagram.png" style="width: 100%; max-height: 410px; object-fit: contain; display: block; margin: 0 auto;" />

<!--
At the conceptual level, our relational schema covers physical transit infrastructure, user preferences, and crowding logs. Since a covered linkway can shelter multiple transit stops and a user can save multiple routes, we resolve those many-to-many relationships using associative junction tables.
-->

---
layout: columns
title: Schema Refinement & <em>BCNF</em> Normalization
foot: Tan Yan Qi
columns:
  - title: Eliminating Redundancy
    items:
      - "Composite key (service_no, direction, stop_sequence)"
      - "<mark>service_no -> operator, mode</mark> is a <mark>partial dependency</mark>"
      - "Repeats operator data across 40+ stops per service"
  - title: BCNF Decomposition
    items:
      - "Decomposes <mark>transit_service</mark> (service_no PK)"
      - "Every <mark>functional dependency X -> Y</mark> has a <mark>superkey determinant X</mark>"
      - "Lossless join across all 12 relations"
  - title: Integrity Constraints
    items:
      - "Enforces <mark>entity integrity (PK)</mark> & <mark>referential integrity</mark>"
      - "7 1:N FKs & 3 M:N tables with <mark>ON DELETE CASCADE</mark>"
      - "Domain <mark>CHECK constraints</mark> on coordinates & loads"
---

<!--
To prevent data anomalies when routes change, we refined our tables into Boyce-Codd Normal Form. For example, in our route segment table, each row is identified by service number, direction, and stop sequence. Storing the bus operator inside that table would make it depend only on the service number, repeating the operator across every stop and causing update anomalies, so we split service metadata into its own table.
-->

---
layout: default
title: NoSQL <em>Property Graph</em> Data Model
foot: Tan Yan Qi
---

<img src="./diagrams/neo4j_graph_model.png" style="width: 100%; max-height: 410px; object-fit: contain; display: block; margin: 0 auto;" />

<!--
While normalized tables are great for write integrity, joining them repeatedly across many transit stops is slow. So in Neo4j, we map buildings and stops into nodes, and turn transit segments and walkways into edges that store distance, shelter status, and live crowding directly on the relationships.
-->

---
layout: default
title: Dual-Database <em>Synchronisation</em> Sequence
foot: Tan Yan Qi
---

<img src="./diagrams/dual_db_sync.png" style="width: 100%; max-height: 410px; object-fit: contain; display: block; margin: 0 auto;" />

<!--
To keep Neo4j in sync with PostgreSQL, our pipeline computes which buildings and stops intersect covered walkways in PostGIS and streams those edges into Neo4j in batches, while live crowd updates write to both databases.
-->

---
layout: columns
title: Relational CRUD, Views & <em>Access Control</em>
foot: Zayne Nicholas Lee
columns:
  - title: ACID Route Transaction
    items:
      - "<mark>REPEATABLE READ</mark> isolation level"
      - "Atomic INSERT across 3 normalized tables (21 stops)"
      - "<mark>ON DELETE CASCADE</mark> purges junction tuples"
  - title: Access Control (RBAC)
    items:
      - "transiq_guest role has <mark>SELECT privilege only</mark>"
      - "REVOKE INSERT, UPDATE, DELETE from guest"
      - "DBMS rejects guest writes with <mark>SQLSTATE 42501</mark>"
  - title: Views & Materialized Views
    items:
      - "<mark>mv_sheltered_access</mark> pre-computes 398,893 spatial rows"
      - "6.27x faster reads (56.0 ms vs 351.1 ms)"
      - "<mark>v_peak_congestion</mark> ranks hourly stop volume"
---

<!--
[Demo Video 1 (0:00-0:52): I'm Zayne, and I'll demo our relational features in the live app, starting under our admin role. When I save a route, the backend opens a transaction that inserts the route, links my profile, and saves every ordered stop at once. Updating my walking limit runs a parameterized update, and deleting a route triggers ON DELETE CASCADE to clean up child rows automatically. If I switch to the guest role, the backend runs SET LOCAL ROLE, so trying to save a route is blocked directly by PostgreSQL with an insufficient-privilege error. Finally, the congestion tab ranks peak stations using a window view and refreshes our pre-joined spatial materialized view concurrently.] Looking under the hood, running that multi-table route save at the REPEATABLE READ isolation level ensures that if any stop fails a constraint check, the entire transaction rolls back cleanly. And by indexing our materialized view on a unique composite key, PostgreSQL can diff and refresh the pre-joined walkway rows in the background without locking out live readers.
-->

---
layout: default
title: Complex <em>SQL</em> Formulations
foot: Zayne Nicholas Lee
---

<div class="grid grid-cols-3 gap-6">
  <div>
    <h4>Nested Subquery</h4>
    <p>Correlated <mark>NOT EXISTS</mark> anti-join finding unsheltered stops in 6.59 ms.</p>
  </div>
  <div>
    <h4>Aggregation</h4>
    <p><mark>GROUP BY &amp; HAVING</mark> filtering peak stops with <mark>AVG(crowd) &gt;= 5</mark>.</p>
  </div>
  <div>
    <h4>Set Operation</h4>
    <p><mark>INTERSECT</mark> finding covered linkways serving both Bus and MRT.</p>
  </div>
  <div>
    <h4>Recursive Query</h4>
    <p><mark>WITH RECURSIVE CTE</mark> multi-hop baseline with <mark>cycle check</mark>.</p>
  </div>
  <div>
    <h4>Window Functions</h4>
    <p><mark>AVG() OVER &amp; DENSE_RANK()</mark> 3-hour rolling congestion average.</p>
  </div>
  <div>
    <h4>Spatial Join</h4>
    <p><mark>R-Tree ST_DWithin</mark> (50 m) nearest covered linkway search.</p>
  </div>
</div>

<!--
For our analytical queries, we use GROUP BY and HAVING to isolate morning peak bottlenecks above our crowd threshold, and we use a WITH RECURSIVE query that tracks visited stops in an array to prevent cycles when benchmarking pure-SQL pathfinding.
-->

---
layout: columns
title: Relational to Graph Mapping & <em>Denormalization</em>
foot: Ryan Ke
columns:
  - title: Node Labels & Tree Index
    items:
      - "19,256 nodes across 3 domain labels"
      - "Unified <mark>:Building</mark> label (13,280 postal nodes)"
      - "<mark>O(log N) Range indexes</mark> on postal_code"
  - title: Denormalized Walk Links
    items:
      - "Collapses 3-table spatial join into direct edges"
      - "271,742 <mark>[:SHELTERED_WALK]</mark> & 211,820 <mark>[:UNSHELTERED_WALK]</mark>"
      - "Direct pointers <mark>halve hop depth</mark>"
  - title: Batched UNWIND Load
    items:
      - "Streams <mark>2,000 tuples per transaction</mark>"
      - "57.47x faster than single-tuple writes (20.9 vs 1,203 ms)"
      - "Builds all 512,134 relationships in <mark>19.1 seconds</mark>"
---

<!--
[Demo Video 2 (0:00-0:38): I'm Ryan, and I'll demo our graph routing. Under the fastest mode, the path takes open walkways and crowded transfers. Switching to the sheltered mode passes a filter into Cypher that prunes uncovered walking edges so every transfer stays under cover. And switching to the less-crowd or fewer-transfers modes adjusts the edge weights to avoid standing-only segments and extra transfers. Opening the query plan modal shows the parameterized Cypher query executing alongside our recursive SQL baseline.] To make this graph fast to build and query, we put all buildings under a single label and index so any location can route to any other without discriminating between residential and commercial buildings. Instead of modeling linkways as separate nodes—which would double the hops for every walk—we collapsed the spatial join directly into walk edges, and streamed them into Neo4j in batches using UNWIND.
-->

---
layout: default
title: Multi-Objective <em>Graph Traversal</em>
foot: Ryan Ke
---

$$\text{Score}(p) = T_{\text{transit}}(p) + w_{\text{walk}} D_{\text{open}}(p) + w_{\text{crowd}} N_{\text{LSD}}(p) + w_{\text{transfer}} N_{\text{transfer}}(p)$$

<div class="grid grid-cols-3 gap-6 mt-3">
  <div>
    <Stat value="2" unit="DB hits" label="Index Seek + Local Steps" tone="good" />
    <p class="mt-1">Seeks origin and destination via <mark>:Building(postal_code)</mark> index, then expands <mark>adjacent node pointers</mark>.</p>
  </div>
  <div>
    <Stat value="NULL" unit="safe" label="3-Valued Logic Guard" tone="info" />
    <p class="mt-1">Checks <mark>edge type</mark> before <code>r.live_load &lt;&gt; 'LSD'</code> so walk edges (where <mark>live_load is NULL</mark>) are retained.</p>
  </div>
  <div>
    <Stat value="reduce()" unit="transfers" label="In-Query Transfer Count" tone="good" />
    <p class="mt-1">Tracks <mark>service_no changes</mark> along the path so multi-stop single-bus rides incur <mark>0 transfer penalty</mark>.</p>
  </div>
</div>

<!--
During traversal, because walk edges don't have a vehicle crowd property, their load value is null; so in our filter we check the edge type before checking the load, preventing Cypher's three-valued logic from dropping walk legs. We also run an in-query reduce accumulator that tracks when the service number changes, so staying on the same bus across multiple stops counts as zero transfers.
-->

---
layout: two-cols
title: Query Optimization & <em>Indexing</em> Benchmarks
foot: Joseph Poon
---

<Grid :data="[
  ['Query Task', 'Optimizer Plan & Page Hits', 'Speedup'],
  ['Unsheltered Stops', 'Hash Anti Join vs NOT IN (129 vs 162)', '1.27x'],
  ['Sheltered Hubs', 'INNER JOIN vs INTERSECT (258 hits)', '1.11x'],
  ['Peak Congestion', 'B+ Tree WindowAgg vs SubPlan (1,088 vs 7,074)', '3.13x'],
  ['Linkway 50m', 'R-Tree Index vs Heap Scan (7 vs 274)', '3,050x'],
  ['Multi-Hop Routing', 'Graph Traversal vs SQL CTE (18 vs 140k)', '67.12x']

::right::

### Storage & Optimizer Takeaways
- **Hash Anti Join:** Avoids materializing <mark>NULL-check subqueries</mark> (`5x` fewer page hits)
- **B+ Tree WindowAgg:** Computes 3-hour rolling averages in <mark>1 sorted index scan</mark>
- **R-Tree Bounding Box:** Prunes <mark>7,171 / 7,183 polygons</mark> (`99.83%`) before exact distance

<!--
[Demo Video 3 (0:00-0:41): I'm Joseph. In our benchmarks tab, we can inspect the EXPLAIN ANALYZE plans and buffer hits for each query pair. For spatial search, the plan shows how our R-Tree index uses bounding boxes to prune almost every non-intersecting linkway, touching just 7 buffer pages instead of scanning the whole table. For multi-hop routing, the plan compares PostgreSQL's recursive worktable joins against Neo4j's pointer traversal. And at the bottom, we run live crowd update batches to compare Write-Ahead Log throughput with synchronous_commit turned off versus on.] Alongside our spatial and graph speedups, our relational query optimizations also cut buffer reads significantly. Replacing NOT IN with NOT EXISTS lets PostgreSQL run a single-pass Hash Anti Join instead of materializing null checks, and replacing a correlated self-join with a window function computes our rolling congestion average in one sorted B+ Tree scan.
-->

---
layout: default
title: SQL vs NoSQL & <em>Transaction Control</em>
foot: Joseph Poon
---

<div class="grid grid-cols-3 gap-6">
  <Stat value="67.12" unit="x Graph" label="Deep Multi-Hop (3.28 vs 220.1 ms)" tone="good" />
  <Stat value="24.2k" unit="ops/s" label="1,000-Row RDBMS Batch (41.3 ms)" tone="info" />
  <Stat value="5.83" unit="x RDBMS" label="Spatial p50 (0.23 vs 1.34 ms)" tone="good" />

<div class="grid grid-cols-4 gap-4 mt-8">
  <div>
    <h4>Connection Pool</h4>
    <p><mark>52.09x faster</mark> reads (81.3 vs 4,235 ms)</p>
  </div>
  <div>
    <h4>Concurrency Locks</h4>
    <p><mark>0 ms wait</mark> with <code>CONCURRENTLY</code></p>
  </div>
  <div>
    <h4>WAL Durability</h4>
    <p><mark>2.93x faster</mark> (101k vs 34.5k ops/s)</p>
  </div>
  <div>
    <h4>Injection Defense</h4>
    <p><mark>Bind variables</mark> (0.42 ms · 50/50 intact)</p>
  </div>
</div>

<!--
That raises a natural question: if Neo4j is so much faster on deep routes, why not use it for everything? When we benchmarked both engines across other workloads, PostgreSQL beat Neo4j on shallow routes and spatial searches because of its compact heap pages and R-Tree indexes. That proves why a dual-database design is needed: each engine handles what its storage layout was built for, while connection pooling and concurrent view refreshes keep both fast under load. Thank you!
-->
