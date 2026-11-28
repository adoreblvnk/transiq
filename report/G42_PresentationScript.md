# TRANSIQ Presentation & Live Demo Script (Team G42)

## Speaker Order

1. **Annie Goh** (Slides 1 to 3)
2. **Tan Yan Qi** (Slides 4 to 8)
3. **Zayne Nicholas Lee** (Live Relational Demo + Slides 9 to 10)
4. **Ryan Ke** (Live NoSQL Demo + Slides 11 to 12)
5. **Joseph Poon** (Live Benchmark Demo + Slides 13 to 14)

---

## 1. Annie Goh (Slides 1 to 3)

### Slide 1: Title
> "Hi everyone, we are Team G42 and this is TRANSIQ, our sheltered transit routing system for Singapore. I'm Annie, and I'll start with our motivation and datasets."

### Slide 2: Application Motivation & Dual-DBMS Scope
> "Standard transit apps only optimize for travel time. Because of that, during heavy rain they will route you across an open car park just to save a few seconds, or put you onto a packed train when an empty bus is running along the same road.
>
> To fix that, we need to balance three things at once: shelter coverage, seat availability, and transfers. No single database handles all of that well on its own. So we use a relational database to enforce strict schema rules, transactions, and spatial joins over walkway polygons, and then we pair it with a graph database so we can traverse multi-hop transit routes using direct node pointers."

### Slide 3: Real-World Datasets & Data Cleaning
> "To build this network, we pulled 10 real-world government datasets covering walkways, buildings, transit routes, and casi-million passenger volume logs.
>
> When we inspected the raw MRT exit data, we found that 38 out of 445 exits had placeholder coordinates that placed them right in the middle of the central nature reserve. If we left those in, our spatial join would fail to link those stations to nearby walkways. So before loading the tables, our pipeline queried the OneMap API to restore their true coordinates."

---

## 2. Tan Yan Qi (Slides 4 to 8)

### Slide 4: Dual-DBMS System Architecture
> "To build this network, we pulled 10 real-world government datasets covering walkways, buildings, transit routes, and nearly a million passenger volume logs.

### Slide 5: Conceptual Design: Entity-Relationship Diagram
> "At the conceptual level, our relational schema has 12 tables across three areas: physical transit infrastructure, user route preferences, and crowding logs. Since a covered linkway can shelter multiple transit stops and a user can save multiple routes, we model those many-to-many relationships using three associative junction tables."

### Slide 6: Schema Refinement & BCNF Normalization
> "To prevent data anomalies when routes or schedules change, we refined all 12 tables into Boyce-Codd Normal Form.
>
> For example, in our route segment table, each row is identified by service number, direction, and stop sequence. If we stored the bus operator and transit mode inside that table, those columns would depend only on the service number, which repeats the same operator across 40 stops and causes update anomalies. By splitting service metadata into its own table, every functional dependency across our schema has a superkey determinant. We also back this up with cascading foreign keys and domain check constraints so invalid coordinates or orphaned rows can never enter the database."

### Slide 7: NoSQL Property Graph Data Model
> "While normalized tables are great for write integrity, joining them repeatedly across 10 or 20 transit stops is slow. So we map our buildings and transit stops into four node labels in Neo4j, and we turn the transit segments and walkways into four relationship types that store distance, shelter status, and live crowding directly on the edges."

### Slide 8: Dual-Database Synchronisation Sequence
> "To keep Neo4j in sync with PostgreSQL, our pipeline runs in three stages. First, PostGIS computes which buildings and stops connect to covered walkways and streams those results into Neo4j in batches. Second, as live crowd data arrives, we batch-update the load levels on both databases. That way, when a user searches for a route in the third stage, Neo4j already has all the spatial and crowding weights sitting on its edges."

---

## 3. Zayne Nicholas Lee (Live Relational Demo + Slides 9 to 10)

### Live Demo Segment 1 (`http://localhost:8000` — CRUD Modal, RBAC & Congestion View)
*Actions on screen:*
1. Click **`[+ Save Route]`** under `transiq_admin` $\rightarrow$ show the saved route with 21 stops in the modal, update **Max Walk (m)**, and click **`[Delete]`** on an older route.
2. Toggle **`DB Role`** to `transiq_guest` and click **`[+ Save Route]`** $\rightarrow$ show the `HTTP 403` / `SQLSTATE 42501` error toast, then switch back to `transiq_admin`.
3. Open the **`Congestion`** tab $\rightarrow$ click **`[(?) SQL Query]`** and **`[Refresh Materialized View]`**.

### Spoken Script (During Live Demo + Slide 9: Relational CRUD, Views & Access Control)
> "I'm Zayne, and I'll demo how our relational features work in the live app.
>
> Right now I'm logged in with our admin database role. When I save this route, the backend runs a `REPEATABLE READ` transaction that inserts the route, links it to my profile, and inserts all 21 ordered transit stops across three normalized tables at once. If I update my walking threshold or delete a saved route, `ON DELETE CASCADE` automatically cleans up the child rows in the junction tables so no orphaned data is left behind.
>
> Now, if I switch the session role at the top to `transiq_guest`, the backend runs `SET LOCAL ROLE` inside PostgreSQL. Because we revoked write privileges from the guest role, trying to save or delete a route now gets blocked directly by the database kernel with an insufficient-privilege error.
>
> Over on the congestion view, we aggregate nearly a million passenger logs using a window view, and we pre-join our four spatial walkway tables into a materialized view. Pre-computing that spatial join makes our read queries nearly 8 times faster, and refreshing it concurrently updates all 91,000 rows in the background without locking out readers."

### Slide 10: Complex SQL Formulations
> "Behind these features are six SQL query patterns. Rather than going through all six, I'll highlight the three most important ones.
>
> First, to find bus stops that have no shelter within 200 meters, we use a correlated `NOT EXISTS` anti-join instead of `NOT IN`, which avoids null-value pitfalls and finishes in 8 milliseconds. Second, to rank morning peak bottlenecks, we use window functions to compute a 3-hour rolling average and dense rank in a single pass. And third, to match buildings to nearby linkways, we use an R-Tree spatial join so PostgreSQL only checks polygons inside a 50-meter bounding box."

---

## 4. Ryan Ke (Live NoSQL Demo + Slides 11 to 12)

### Live Demo Segment 2 (`http://localhost:8000` — Router Mode Switching & Query Plan Modal)
*Actions on screen:*
1. On the **`Router`** tab (`543287` to `149053`), click **`Fastest`** $\rightarrow$ **`Fully Sheltered`** $\rightarrow$ **`Less Crowd`**.
2. Click **`[Inspect Query Plan]`** to show the parameterized Cypher query and execution stats (`22.2 ms`, `18` DB hits).

### Spoken Script (During Live Demo + Slides 11 & 12: Graph Mapping & Traversal)
> "I'm Ryan, and I'll show how our graph database handles routing.
>
> When we route from Sengkang to Queensway under the fastest mode, the path takes open-air walkways and crowded trains. When I switch to the fully sheltered mode, we pass a strict parameter into Cypher that prunes uncovered walking edges so every transfer stays under a roof. And if I switch to the less-crowd mode, the query penalizes standing-only segments so the route shifts to vehicles with seats.
>
> To make this graph fast to build and query, we made two key design choices. First, instead of modeling 7,000 linkways as separate nodes—which would double the number of hops for every walk—we denormalized the spatial join directly into sheltered and unsheltered walk edges. Second, when loading the 185,000 edges from PostgreSQL, we stream 2,000 tuples per transaction using Cypher `UNWIND`, which is 57 times faster than inserting row by row and builds the whole graph in under 7 seconds.
>
> During pathfinding, Cypher seeks the start and end buildings using a tree index in just 2 database hits, then expands local pointers using our cost formula. Because walk edges don't have a vehicle crowd property, their load value is null; so in our filter we check the edge type first before checking the load, preventing Cypher's three-valued logic from dropping walk legs. Finally, we run an in-query `reduce` accumulator that tracks when the service number changes, so staying on the same bus across 10 stops counts as zero transfers."

---

## 5. Joseph Poon (Live Benchmark Demo + Slides 13 to 14)

### Live Demo Segment 3 (`http://localhost:8000` — Benchmarks Modal & WAL Runner)
*Actions on screen:*
1. On the **`Benchmarks`** tab, click **`Linkway 150m (481.56x)`** to show the `EXPLAIN (ANALYZE, BUFFERS)` plan and buffer hits.
2. Scroll to the bottom **WAL Runner** and click **`Run WAL Test`**.

### Spoken Script (During Live Demo + Slide 13: Query Optimization & Indexing Benchmarks)
> "I'm Joseph. In our benchmarks workspace, we can inspect the `EXPLAIN ANALYZE` plans and page buffer hits for our queries, and test live Write-Ahead Log commits at the bottom.
>
> Looking at our five optimization pairs, the biggest gains come from how the storage engine accesses data pages. For example, in our 150-meter linkway search, a baseline distance scan has to read 1,842 pages and run trigonometry on all 7,183 polygons. By switching to an R-Tree bounding-box index, PostgreSQL prunes 99.8% of the polygons up front and touches only 12 buffer pages, making it 481 times faster.
>
> Similarly, for an 8-hop transit route, a recursive SQL query has to allocate temporary worktables and hash-join them at every hop, costing over 4,000 page hits and 219 milliseconds. Projecting those foreign keys into Neo4j pointers drops that to 18 database hits and 22 milliseconds, which is nearly 10 times faster."

### Slide 14: SQL vs NoSQL & Transaction Control
> "That raises an important question: if Neo4j is 10 times faster on deep routes, why not use Neo4j for everything?
>
> When we benchmarked both engines head-to-head across other workloads, we found the exact opposite. On shallow 1-to-4 hop routes, bulk 1,000-row crowd updates, and 2D spatial searches, PostgreSQL beats Neo4j by up to 15 times because of its compact heap pages and R-Tree indexes. That proves why a dual-database design is necessary: each engine handles the workload its storage structure was built for.
>
> Finally, on the transaction side, pooling database connections cuts query latency by 52 times, concurrent materialized view refreshes eliminate the 326-millisecond exclusive lock wait for readers, and turning off synchronous WAL disk flushes on replaceable 60-second crowd polls nearly triples write throughput while keeping full ACID durability for user data. Thank you!"
