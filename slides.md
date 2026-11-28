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
Hi everyone, we are Team G42 and this is TRANSIQ, our sheltered transit routing system for Singapore. I'm Annie, and I'll start with our motivation and datasets.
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
Standard transit apps only optimize for travel time. Because of that, during heavy rain they will route you across an open car park just to save a few seconds, or put you onto a packed train when an empty bus is running along the same road. To fix that, we need to balance three things at once: shelter coverage, seat availability, and transfers. No single database handles all of that well on its own. So we use a relational database to enforce strict schema rules, transactions, and spatial joins over walkway polygons, and then we pair it with a graph database so we can traverse multi-hop transit routes using direct node pointers.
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
To build this network, we pulled 10 real-world government datasets covering walkways, buildings, transit routes, and nearly a million passenger volume logs. When we inspected the raw MRT exit data, we found that 38 out of 445 exits had placeholder coordinates that placed them right in the middle of the central nature reserve. If we left those in, our spatial join would fail to link those stations to nearby walkways. So before loading the tables, our pipeline queried the OneMap API to restore their true coordinates.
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
I'm Yan Qi. Because we use two databases, we need a clear division of labor between them. PostgreSQL acts as our primary source of truth where all raw datasets land and where we pre-compute 2D spatial walkway joins. Once those spatial links are computed, our sync worker projects the resulting network into Neo4j, and our backend serves both databases through persistent connection pools.
-->

---
layout: default
title: "Conceptual Design: <em>Entity-Relationship</em> Diagram"
foot: Tan Yan Qi
---

<img src="./diagrams/er_diagram.png" style="width: 100%; max-height: 410px; object-fit: contain; display: block; margin: 0 auto;" />

<!--
At the conceptual level, our relational schema has 12 tables across three areas: physical transit infrastructure, user route preferences, and crowding logs. Since a covered linkway can shelter multiple transit stops and a user can save multiple routes, we model those many-to-many relationships using three associative junction tables.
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
To prevent data anomalies when routes or schedules change, we refined all 12 tables into Boyce-Codd Normal Form. For example, in our route segment table, each row is identified by service number, direction, and stop sequence. If we stored the bus operator and transit mode inside that table, those columns would depend only on the service number, which repeats the same operator across 40 stops and causes update anomalies. By splitting service metadata into its own table, every functional dependency across our schema has a superkey determinant. We also back this up with cascading foreign keys and domain check constraints so invalid coordinates or orphaned rows can never enter the database.
-->

---
layout: default
title: NoSQL <em>Property Graph</em> Data Model
foot: Tan Yan Qi
---

<img src="./diagrams/neo4j_graph_model.png" style="width: 100%; max-height: 410px; object-fit: contain; display: block; margin: 0 auto;" />

<!--
While normalized tables are great for write integrity, joining them repeatedly across 10 or 20 transit stops is slow. So we map all buildings and transit stops into three node labels in Neo4j, and we turn the transit segments and walkways into four relationship types that store distance, shelter status, and live crowding directly on the edges.
-->

---
layout: default
title: Dual-Database <em>Synchronisation</em> Sequence
foot: Tan Yan Qi
---

<img src="./diagrams/dual_db_sync.png" style="width: 100%; max-height: 410px; object-fit: contain; display: block; margin: 0 auto;" />

<!--
To keep Neo4j in sync with PostgreSQL, our pipeline runs in three stages. First, PostGIS computes which buildings and stops connect to covered walkways and streams those results into Neo4j in batches. Second, as live crowd data arrives, we batch-update the load levels on both databases. That way, when a user searches for a route in the third stage, Neo4j already has all the spatial and crowding weights sitting on its edges.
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
I'm Zayne, and I'll demo how our relational features work in the live app. Right now I'm logged in with our admin database role. When I save this route, the backend runs a REPEATABLE READ transaction that inserts the route, links it to my profile, and inserts all 21 ordered transit stops across three normalized tables at once. If I update my walking threshold or delete a saved route, ON DELETE CASCADE automatically cleans up the child rows in the junction tables so no orphaned data is left behind. Now, if I switch the session role at the top to transiq_guest, the backend runs SET LOCAL ROLE inside PostgreSQL. Because we revoked write privileges from the guest role, trying to save or delete a route now gets blocked directly by the database kernel with an insufficient-privilege error. Over on the congestion view, we aggregate nearly a million passenger logs using a window view, and we pre-join our four spatial walkway tables into a materialized view. Pre-computing that spatial join makes our read queries nearly 8 times faster, and refreshing it concurrently updates all 91,000 rows in the background without locking out readers.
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
Behind these features are six SQL query patterns. Rather than going through all six, I'll highlight the three most important ones. First, to find bus stops that have no shelter within 200 meters, we use a correlated NOT EXISTS anti-join instead of NOT IN, which avoids null-value pitfalls and finishes in 8 milliseconds. Second, to rank morning peak bottlenecks, we use window functions to compute a 3-hour rolling average and dense rank in a single pass. And third, to match buildings to nearby linkways, we use an R-Tree spatial join so PostgreSQL only checks polygons inside a 50-meter bounding box.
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
I'm Ryan, and I'll show how our graph database handles routing. When we route from Sengkang to Queensway under the fastest mode, the path takes open-air walkways and crowded trains. When I switch to the fully sheltered mode, we pass a strict parameter into Cypher that prunes uncovered walking edges so every transfer stays under a roof. And if I switch to the less-crowd mode, the query penalizes standing-only segments so the route shifts to vehicles with seats. To make this graph fast to build and query, we made two key design choices. First, instead of modeling 7,000 linkways as separate nodes, which would double the number of hops for every walk, we denormalized the spatial join directly into sheltered and unsheltered walk edges. Second, when loading the 185,000 edges from PostgreSQL, we stream 2,000 tuples per transaction using Cypher UNWIND, which is 57 times faster than inserting row by row and builds the whole graph in under 7 seconds.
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
During pathfinding, Cypher seeks the start and end buildings using a tree index in just 2 database hits, then expands local pointers using our cost formula. Because walk edges don't have a vehicle crowd property, their load value is null; so in our filter we check the edge type first before checking the load, preventing Cypher's three-valued logic from dropping walk legs. Finally, we run an in-query reduce accumulator that tracks when the service number changes, so staying on the same bus across 10 stops counts as zero transfers.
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
I'm Joseph. In our benchmarks workspace, we can inspect the EXPLAIN ANALYZE plans and page buffer hits for our queries, and test live Write-Ahead Log commits at the bottom. Looking at our five optimization pairs, the biggest gains come from how the storage engine accesses data pages. For example, in our 150-meter linkway search, a baseline distance scan has to read 1,842 pages and run trigonometry on all 7,183 polygons. By switching to an R-Tree bounding-box index, PostgreSQL prunes 99.8% of the polygons up front and touches only 12 buffer pages, making it 481 times faster. Similarly, for an 8-hop transit route, a recursive SQL query has to allocate temporary worktables and hash-join them at every hop, costing over 4,000 page hits and 219 milliseconds. Projecting those foreign keys into Neo4j pointers drops that to 18 database hits and 22 milliseconds, which is nearly 10 times faster.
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
That raises an important question: if Neo4j is 10 times faster on deep routes, why not use Neo4j for everything? When we benchmarked both engines head-to-head across other workloads, we found the exact opposite. On shallow 1-to-4 hop routes, bulk 1,000-row crowd updates, and 2D spatial searches, PostgreSQL beats Neo4j by up to 15 times because of its compact heap pages and R-Tree indexes. That proves why a dual-database design is necessary: each engine handles the workload its storage structure was built for. Finally, on the transaction side, pooling database connections cuts query latency by 52 times, concurrent materialized view refreshes eliminate the 326-millisecond exclusive lock wait for readers, and turning off synchronous WAL disk flushes on replaceable 60-second crowd polls nearly triples write throughput while keeping full ACID durability for user data. Thank you!
-->
