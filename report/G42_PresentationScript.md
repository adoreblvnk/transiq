# TRANSIQ Presentation & Live Demo Script (Team G42 — 14-Slide Deck)

## Speaker Order & Target Pacing (~9:15 Total at ~110 WPM)

1. **Annie Goh** — Slides 1 to 3 (~1:45, ~195 words)
2. **Tan Yan Qi** — Slides 4 to 8 (~1:55, ~215 words)
3. **Zayne Nicholas Lee** — Demo Video 1 (`0:52`) + Slides 9 to 10 (~1:50, ~200 words)
4. **Ryan Ke** — Demo Video 2 (`0:38`) + Slides 11 to 12 (~1:50, ~200 words)
5. **Joseph Poon** — Demo Video 3 (`0:41`) + Slides 13 to 14 (~1:55, ~210 words)

---

## 1. Annie Goh (Slides 1 to 3 — ~1:45)

### [On Slide 1: TRANSIQ: Sheltered Transit Routing]
Hi everyone, we are Team G42 and this is TRANSIQ, our sheltered transit routing system for Singapore. I'm Annie, and I'll start with our problem motivation, why we use two databases, and how we cleaned our real-world datasets.

### [On Slide 2: Application Motivation & Dual-DBMS Scope]
Standard transit apps only optimize for travel time. Because of that, during heavy rain they will route you across an open car park just to save a few seconds, or put you onto a packed train when an empty bus is running along the same road.

To fix that, we balance three factors at the same time: covered walkway shelter, vehicle seat availability, and transfers. Because no single database handles both strict spatial integrity and deep pathfinding well on its own, we use a dual-database design. Our relational database enforces a normalized schema, ACID transactions, and spatial joins over walkway polygons, while our graph database models buildings and stops as nodes so it can traverse multi-hop transit routes using direct pointers.

### [On Slide 3: Real-World Datasets & Data Cleaning]
To build this network, we pulled government datasets covering covered linkways, geocoded buildings, bus and rail routes, and passenger crowd levels.

When we inspected the raw MRT exit file, we found exits with placeholder coordinates that placed them right in the middle of the central nature reserve. If we left those in, our spatial join would fail to link those stations to nearby walkways, so our ingestion pipeline queried the OneMap API by station and exit name to restore their true coordinates before loading the tables.

---

## 2. Tan Yan Qi (Slides 4 to 8 — ~1:55)

### [On Slide 4: Dual-DBMS System Architecture]
I'm Yan Qi. Because we use two databases, we need a clear division of labor between them. PostgreSQL acts as our primary source of truth where all raw datasets land and where PostGIS pre-computes spatial walkway joins. Once those spatial links are computed, our sync worker projects the resulting network into Neo4j, and our backend queries both databases through persistent connection pools.

### [On Slide 5: Conceptual Design: Entity-Relationship Diagram]
At the conceptual level, our relational schema covers three areas: physical transit infrastructure, user route preferences, and crowding logs. Since a covered linkway can shelter multiple transit stops and a user can save multiple routes, we model those many-to-many relationships using associative junction tables connected by foreign keys.

### [On Slide 6: Schema Refinement & BCNF Normalization]
To prevent data anomalies when routes or schedules change, we refined our tables into Boyce-Codd Normal Form. For example, in our route segment table, each row is identified by service number, direction, and stop sequence. If we stored the bus operator inside that table, it would depend only on the service number, repeating the same operator across every stop and causing update anomalies. By splitting service metadata into its own table, every functional dependency has a superkey determinant, backed by cascading foreign keys and check constraints.

### [On Slide 7: NoSQL Property Graph Data Model]
While normalized tables are great for write integrity, joining them repeatedly across many transit stops is slow. So in Neo4j, we map buildings and transit stops into nodes, and we turn the transit segments and walkways into edges that store distance, shelter status, and live crowding directly on the relationships.

### [On Slide 8: Dual-Database Synchronisation Sequence]
To keep Neo4j in sync with PostgreSQL, our pipeline pre-computes which buildings and stops intersect covered walkways in PostGIS and streams those edges into Neo4j in batches, while live crowd updates write to both databases.

---

## 3. Zayne Nicholas Lee (Demo Video 1 + Slides 9 to 10 — ~1:50)

### [On Demo Video: `report/demo_1_zayne_relational.mp4` (0:00 to 0:52)]
*(0:00 – 0:05: Router view under `transiq_admin`)*
I'm Zayne, and I'll demo how our relational features work in the live app, starting under our admin role.

*(0:05 – 0:11: Clicks Save Route and opens the Saved Routes & Profiles modal)*
When I save this route, the backend opens a transaction that inserts the route, links my profile, and inserts every ordered stop across three tables at once.

*(0:11 – 0:23: Updates Max Walk to 35m, then clicks Delete on an older route and closes modal)*
If I update my walking threshold, it runs a parameterized update, and when I delete a route, `ON DELETE CASCADE` cleans up the child rows automatically.

*(0:23 – 0:34: Toggles DB Role to `transiq_guest` and attempts Save Route, triggering HTTP 403 / SQLSTATE 42501)*
Now, if I switch the session role to `transiq_guest`, the backend runs `SET LOCAL ROLE`, so trying to save a route is blocked directly by PostgreSQL with an insufficient-privilege error.

*(0:34 – 0:52: Switches to Congestion tab, opens SQL Query modal, then clicks Refresh Materialized View)*
Over on the congestion tab, we rank peak stations using a window view, and we refresh our pre-joined spatial materialized view concurrently.

### [On Slide 9: Relational CRUD, Views & Access Control]
Looking under the hood of what we just saw, running our multi-table route save at the `REPEATABLE READ` isolation level guarantees that if any stop violates a foreign key or check constraint, the entire transaction rolls back cleanly. Similarly, by indexing our materialized view on a unique composite key of postal code, stop code, and linkway, PostgreSQL can diff and refresh the spatial rows concurrently without locking out readers.

### [On Slide 10: Complex SQL Formulations]
Behind our analytics are six SQL query patterns. For example, to isolate morning peak bottlenecks, we group our congestion logs by stop and filter them with a `HAVING` clause on the average crowd index; to find multi-modal hubs, we use `INTERSECT` to find linkways serving both bus stops and MRT exits; and to benchmark pure-SQL routing, we use a `WITH RECURSIVE` query that tracks visited stops in an array to prevent cycles.

---

## 4. Ryan Ke (Demo Video 2 + Slides 11 to 12 — ~1:50)

### [On Demo Video: `report/demo_2_ryan_nosql.mp4` (0:00 to 0:38)]
*(0:00 – 0:07: Shows Fastest route between Sengkang 543287 and Queensway 149053)*
I'm Ryan, and I'll show how our graph database handles routing. Under the fastest mode, the path takes open walkways and crowded trains.

*(0:07 – 0:15: Switches to Fully Sheltered mode)*
When I switch to the sheltered mode, we pass a strict filter into Cypher that prunes uncovered walking edges so every transfer stays under a roof.

*(0:15 – 0:27: Switches to Less Crowd mode, then Fewer Transfers mode)*
And if I switch to the less-crowd or fewer-transfers modes, the query adjusts the edge weights to avoid standing-only segments and extra transfers.

*(0:27 – 0:38: Opens Inspect Query Plan modal showing the parameterized Cypher query vs SQL CTE)*
Opening the query plan modal shows our parameterized Cypher traversal executing alongside the recursive SQL baseline.

### [On Slide 11: Relational to Graph Mapping & Denormalization]
To make this graph fast to build and query, we made three design choices. First, we unified all buildings under a single label and tree index, so any building can route to any other without discriminating between residential and commercial properties. Second, instead of modeling linkways as separate nodes—which would double the hops for every walk—we collapsed the spatial join directly into sheltered and unsheltered walk edges. And third, when loading edges from PostgreSQL, we stream them in batches using Cypher `UNWIND` rather than inserting row by row.

### [On Slide 12: Multi-Objective Graph Traversal]
During pathfinding, Cypher seeks the start and end buildings using our tree index, then expands local pointers using our cost formula. Because walk edges don't have a vehicle crowd property, their load value is null; so in our filter we check the edge type first before checking the load, preventing Cypher's three-valued logic from dropping walk legs. Finally, we run an in-query `reduce` accumulator that tracks when the service number changes, so staying on the same bus across multiple stops counts as zero transfers.

---

## 5. Joseph Poon (Demo Video 3 + Slides 13 to 14 — ~1:55)

### [On Demo Video: `report/demo_3_joseph_benchmarks.mp4` (0:00 to 0:41)]
*(0:00 – 0:05: Benchmarks workspace overview)*
I'm Joseph. In our benchmarks workspace, we can inspect the `EXPLAIN ANALYZE` plans and buffer hits for each query pair.

*(0:05 – 0:15: Opens Pair 4 Linkway Proximity modal showing R-Tree ST_DWithin vs ST_Distance)*
For our linkway proximity search, the execution plan shows that a baseline distance scan reads across the whole table, whereas our R-Tree index prunes almost every polygon using bounding boxes and touches just 7 buffer pages.

*(0:15 – 0:24: Opens Pair 5 Multi-Hop Transit Route modal showing Neo4j PROFILE vs SQL CTE)*
For multi-hop routing, the plan compares PostgreSQL's recursive worktable joins against Neo4j's pointer traversal.

*(0:24 – 0:41: Scrolls to the bottom WAL Durability Runner and executes async vs sync 500-row batches)*
And down at the bottom, we trigger live crowd update batches to compare Write-Ahead Log throughput with `synchronous_commit` turned off versus on.

### [On Slide 13: Query Optimization & Indexing Benchmarks]
Looking across all five optimization pairs, the biggest speedups come from reducing buffer page reads. Replacing `NOT IN` with `NOT EXISTS` lets PostgreSQL run a single-pass `Hash Anti Join` instead of materializing null checks, and replacing a correlated self-join with a window function computes our rolling congestion average in one sorted B+ Tree scan. Combined with R-Tree bounding-box pruning on spatial queries and pointer hopping in Neo4j, each query avoids full-table scans.

### [On Slide 14: SQL vs NoSQL & Transaction Control]
That raises an important question: if Neo4j is so much faster on deep routes, why not use Neo4j for everything?

When we benchmarked both engines head-to-head across other workloads, we found that on shallow routes and spatial searches, PostgreSQL and PostGIS beat Neo4j because of their compact heap pages and R-Tree indexes. That proves why a dual-database design is necessary: each engine handles the workload its storage structure was built for. Pairing both engines with connection pooling, concurrent view refreshes with zero reader lock wait, and asynchronous WAL commits on replaceable crowd polls gives us both high throughput and strict ACID safety. Thank you!
