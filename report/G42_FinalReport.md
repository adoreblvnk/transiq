<div align="center"><strong>SIT Restricted</strong></div>

<div style="margin-top: 90pt; text-align: center;">

# Project Report - Database Systems

# TRANSIQ: Door-to-Door Sheltered Transit Routing Engine

## Team number: G42

**Student names:** Joseph Poon (2501079), Zayne Nicholas Lee (2503844), Tan Yan Qi (2500030), Annie Goh (2503469), Ryan Ke (2501911)

## November 2026

<div style="margin-top: 120pt;">
Submitted as part of the requirement for INF2003 Database Systems
</div>

</div>

<div class="page-break"></div>

# 1. Introduction

Mainstream navigation applications such as Google Maps, Apple Maps, and Citymapper optimize routes using travel duration alone, ignoring tropical weather conditions and real-time vehicle crowding in Singapore. During heavy rainstorms or hot afternoons, a time-only routing engine frequently directs commuters across 250 meters of uncovered open car parks just to save 45 seconds of travel time, or sends commuters onto packed Mass Rapid Transit (MRT) trains even when a parallel bus service with available seats operates along the same corridor. Although the Land Transport Authority (LTA) has built over 100 kilometers of covered pedestrian walkways under the Walk2Ride Programme to connect Housing and Development Board (HDB) residential blocks with transit stops [1], existing navigation systems do not combine these physical shelter geometries with live vehicle occupancy records.

To solve this problem for daily commuters, TRANSIQ provides a door-to-door multi-modal transit routing engine that balances 3 commuter priorities: shelter continuity under covered walkways, passenger comfort on vehicles with available seats, and transfer minimization across bus and rail lines. Supporting these priorities requires a backend that validates structured infrastructure updates while traversing 512,134 multi-hop transit and walkway links in milliseconds. Therefore, TRANSIQ uses a dual-database architecture pairing PostgreSQL 16 and PostGIS 3.4 as the relational system of record with Neo4j 5 as a read-optimized property graph projection.

## 1.1 Scope and Team Contributions

Our team built an ingestion pipeline for 10 Singapore government datasets, designed a BCNF relational schema with 12 tables and 3 views, and automated a synchronisation pipeline projecting spatial and transit records into a property graph served via a FastAPI backend (Table 1).

| Team Member | ID | Primary Database Scope |
| :--- | :--- | :--- |
| **Joseph Poon** | 2501079 | Dataset ingestion, OneMap coordinate validation, PostGIS spatial joins |
| **Zayne Nicholas Lee** | 2503844 | Relational schema (12 tables, 3 views), BCNF decomposition, 6 SQL queries |
| **Tan Yan Qi** | 2500030 | Property graph schema, batched `UNWIND` projection, Cypher pathfinding |
| **Annie Goh** | 2503469 | Connection pooling, role-based access control, ACID transactions, locks |
| **Ryan Ke** | 2501911 | Query optimization benchmarks, WAL durability tuning, Docker orchestration |

# 2. System Architecture

## 2.1 Dual-Database Architecture

TRANSIQ separates transactional relational storage from graph pathfinding across 3 tiers (Figure 1):
1. **Relational System of Record (PostgreSQL and PostGIS):** Stores master infrastructure, profiles, saved routes, and 210,155 congestion logs across 12 BCNF tables [4], enforcing ACID transactions, foreign keys, `CHECK` constraints, role-based access control, and 2D GiST spatial indexes [5].
2. **Graph Projection (Neo4j):** Projects PostGIS walkway connections into a property graph of 3 node labels (`19,256` nodes) and 4 relationship types (`512,134` edges), traversing 1 to 45 hops in $O(1)$ pointer operations per hop [6].
3. **Application Tier (FastAPI):** Maintains persistent database connection pools to execute parameterized Cypher pathfinding, transactional CRUD, and analytical queries.

<div style="text-align: center; margin: 14.54pt 0;">
  <img src="../diagrams/architecture.png" style="max-width: 100%; height: auto; display: block; margin: 0 auto 4pt;" />
  <em style="color: #666;">Figure 1: TRANSIQ architecture connecting 10 government datasets, PostgreSQL, PostGIS, Neo4j, and FastAPI.</em>
</div>

## 2.2 Datasets and Ingestion

We ingested 10 datasets from LTA DataMall [1], Data.gov.sg [2], and SLA OneMap [3] into PostgreSQL (Table 2). During ingestion, we found 38 MRT station entries in the GeoJSON file had placeholder coordinates `(1.35, 103.82)` inside the Central Catchment Nature Reserve; to prevent false spatial joins across reservoirs, the pipeline cross-referenced OneMap to restore their true coordinates before computing spatial buffers.

| Domain Category | Datasets Ingested (Source & Format) | Ingested Records |
| :--- | :--- | ---: |
| **1. Covered Linkways** | Walk2Ride Covered Linkway Network (LTA Shapefile) | 7,183 polygons |
| **2. Buildings & Postals** | HDB Property Info (Data.gov.sg CSV) & OneMap Geocodes (JSON) | 13,280 buildings / 141,726 postals |
| **3. Bus & Rail Network** | Bus Stops, Services, Routes & MRT Exits/Links (LTA & Data.gov.sg) | 5,976 stops / 613 svcs / 26,488 segs |
| **4. Crowding Telemetry** | Hourly Passenger Volume (`PV/Bus`, `PV/Train`) & Live Arrival (`v3/BusArrival`, `PCDRealTime`) | 210,155 logs / 9,409 live rows |

# 3. Relational and Non-Relational Databases

## 3.1 Relational Database

### 3.1.1 Schema and BCNF Normalization

Our relational schema comprises 12 tables across 3 domains: transit infrastructure (`hdb_building`, `covered_linkway`, `transit_stop`, `transit_service`, `transit_route_segment`, `linkway_stop_access`), commuter personalization (`commuter_profile`, `saved_route`, `commuter_saved_route`, `saved_route_stop`), and crowding telemetry (`historical_congestion_log`, `live_crowd_snapshot`), linked by 7 `1:N` foreign keys and 3 `M:N` associative junction tables (Figure 2).

<div style="text-align: center; margin: 14.54pt 0;">
  <img src="../diagrams/er_diagram.png" style="max-width: 100%; height: auto; display: block; margin: 0 auto 4pt;" />
  <em style="color: #666;">Figure 2: Entity-Relationship diagram of all 12 BCNF tables, data types, keys, and cardinalities.</em>
</div>

We decomposed and verified all 12 relations against Boyce-Codd Normal Form (BCNF) [7]:
1. **Decomposing Partial Dependencies in Transit Routes:** Storing service attributes (`operator`, `mode`) inside `transit_route_segment` alongside its composite primary key `(service_no, direction, stop_sequence)` would create the partial dependency `service_no` $\rightarrow$ `operator, mode`, repeating the operator across 30 to 50 stops per service. Extracting `transit_service` (`service_no` PK) ensures every determinant in both tables is a superkey.
2. **Superkey Determinants Across Entity and Junction Tables:** In the 7 single-key tables (`hdb_building`, `covered_linkway`, `transit_stop`, `transit_service`, `saved_route`, `historical_congestion_log`, `live_crowd_snapshot`), all non-key attributes depend on the primary key. In `commuter_profile`, both candidate keys (`user_id` PK and `email` `UNIQUE`) determine every attribute. In the 3 `M:N` junction tables (`linkway_stop_access`, `commuter_saved_route`, `saved_route_stop`), non-key attributes (`walk_distance_m`, `saved_at`, `leg_mode`) depend on the full composite key.

### 3.1.2 Constraints and Spatial Indexes

We enforced domain, entity, and referential integrity in PostgreSQL DDL:
1. **Geographic & Domain `CHECK` Constraints:** `hdb_building` enforces 6-digit postal codes and Singapore coordinate bounds (`latitude BETWEEN 1.0 AND 1.5`, `longitude BETWEEN 103.0 AND 104.5`), while `saved_route` enforces `origin_postal <> dest_postal` and `live_crowd_snapshot` restricts occupancy to valid LTA load codes (`SEA`, `SDA`, `LSD`).
2. **Cascading Foreign Keys:** Child and junction tables (`transit_route_segment`, `linkway_stop_access`, `commuter_saved_route`, `saved_route_stop`) define `ON DELETE CASCADE` so deleting a profile, route, or stop atomically purges dependent junction rows.
3. **2D GiST R-Tree & Composite B-Tree Indexes:** Geometry columns (`hdb_building.geom`, `covered_linkway.geom`, `transit_stop.geom`) use PostGIS Generalized Search Tree (`USING GIST`) R-Tree bounding-box indexes [5], paired with composite B-Tree index `idx_congestion_lookup (stop_code, day_type, hour_of_day)` on `historical_congestion_log` [4].

### 3.1.3 Transactions, Views, and Advanced SQL

Saving a route executes a `REPEATABLE READ` multi-table transaction inserting into `saved_route`, `commuter_saved_route`, and `saved_route_stop`, rolling back on any constraint violation, while live crowd updates batch-write to `live_crowd_snapshot` via `unnest()` arrays. We also implemented 3 views and 6 advanced SQL queries (Appendix III, benchmarked in Section 3.3):
1. **Materialized View `mv_sheltered_access` (and `v_sheltered_access`):** Pre-computes the 4-table spatial join (`hdb_building`, `transit_stop`, `linkway_stop_access`, `covered_linkway`) within `ST_DWithin(h.geom, ts.geom, 0.0045)` (~450m) into 398,893 rows indexed by `idx_mv_sheltered_access_pk (postal_code, stop_code, linkway_id)`. Aggregating sheltered stops by town via the live 4-table join takes `351.13 ms` (`112,816` buffer hits), whereas querying `mv_sheltered_access` takes `55.97 ms` (`4,017` hits, **6.27x faster**).
2. **Analytical Views (`v_peak_congestion`, `v_comfort_routes`) and 6 SQL Queries (Appendix III):** `v_peak_congestion` pre-aggregates weekday stop volumes by hour in a CTE before computing a rolling 3-hour moving average (`AVG() OVER`) and rank (`DENSE_RANK() OVER`) (Pattern 5), while `v_comfort_routes` joins saved seat-priority routes with their ordered stops. The remaining SQL queries cover `NOT EXISTS` anti-joins (Pattern 1), `GROUP BY` / `HAVING` aggregation (Pattern 2), `INTERSECT` multi-modal linkways (Pattern 3), `WITH RECURSIVE` pathfinding with `visited_stops` cycle detection (Pattern 4), and GiST `ST_DWithin` geodesic meter buffers (Pattern 6).

## 3.2 Graph Database

### 3.2.1 Graph Schema and Synchronisation

Neo4j is derived from PostgreSQL via an automated synchronisation pipeline (Appendix II), projecting foreign-key joins and PostGIS spatial buffers into direct node-to-node memory pointers for pathfinding [6] (Figure 3):

<div style="text-align: center; margin: 14.54pt 0;">
  <img src="../diagrams/neo4j_graph_model.png" style="max-width: 100%; height: auto; display: block; margin: 0 auto 4pt;" />
  <em style="color: #666;">Figure 3: Neo4j property graph schema showing the 3 Node labels, 4 Relationship types, properties, and multiplicities.</em>
</div>

1. **Node Labels and Range Indexes:** Records in `hdb_building` and `transit_stop` project into 3 node labels (`:Building` unifying all `13,280` residential and commercial postal locations, `:BusStop` with `5,210` nodes, and `:MRTExit` with `766` station and exit nodes) totaling 19,256 nodes, each indexed by a uniqueness Range index for $O(\log V)$ `NodeIndexSeek` lookups [6].
2. **Collapsing Spatial Joins into Walk Relationships:** Modeling 7,183 linkways as intermediate nodes would double path depth. Instead, the pipeline runs `ST_DWithin` spatial joins in PostGIS and projects each pair bidirectionally as `[:SHELTERED_WALK]` (`271,742` edges storing `distance_m`, `is_covered`, `barrier_free`) and `[:UNSHELTERED_WALK]` (`211,820` edges).
3. **Transit Edges and Batched `UNWIND` Projection:** Route segments joined with `live_crowd_snapshot` project into `26,394` directed `[:TRANSIT_RIDE]` edges alongside `2,178` `[:STATION_TRANSFER]` edges (`512,134` total edges). Streaming rows in 2,000-row Cypher `UNWIND $batch` transactions (`20.93 ms` per 500 nodes vs. `1,203.13 ms` for individual queries, **57.47x faster**) builds the entire 512,134-edge graph in 19.1 seconds.

### 3.2.2 Graph CRUD and Cypher Pathfinding

Graph writes use parameterized `MERGE` for on-demand `:Building` nodes, batched `UNWIND` to update `r.live_load` on `[:TRANSIT_RIDE]` edges, and `DETACH DELETE` to remove nodes with incident edges. For multi-objective routing, Cypher traverses 1 to 8 hops (and up to 45 hops via `shortestPath` for rail), prunes `[:UNSHELTERED_WALK]` and `LSD` transit edges when `$strict_mode = true`, and scores paths via $\text{Score}(p) = T_{\text{transit}}(p) + w_{\text{walk}} D_{\text{open}}(p) + w_{\text{crowd}} N_{\text{LSD}}(p) + w_{\text{transfer}} N_{\text{transfer}}(p)$, counting service changes via `reduce()`:

```cypher
MATCH p = (start:Building {postal_code: $origin_postal})
  -[:SHELTERED_WALK|UNSHELTERED_WALK|TRANSIT_RIDE|STATION_TRANSFER*1..8]->
  (dest:Building {postal_code: $dest_postal})
WHERE ($strict_mode = false OR ALL(r IN relationships(p)
  WHERE type(r) <> 'UNSHELTERED_WALK' AND (type(r) <> 'TRANSIT_RIDE' OR r.live_load <> 'LSD')))
WITH p, [r IN relationships(p) WHERE type(r)='TRANSIT_RIDE'] AS legs,
  [r IN relationships(p) WHERE type(r)='UNSHELTERED_WALK'] AS u_walks
WITH p, reduce(t=0.0, r IN legs | t+r.avg_duration_min) AS base_t,
  reduce(u=0.0, r IN u_walks | u+r.distance_m) AS open_m,
  reduce(a={c:0, p:''}, r IN legs | CASE WHEN a.p='' OR a.p=r.service
    THEN {c:a.c, p:r.service} ELSE {c:a.c+1, p:r.service} END).c AS xfers,
  size([r IN legs WHERE r.live_load='LSD']) AS lsd
RETURN [n IN nodes(p) | coalesce(n.name, n.postal_code, n.code)] AS route,
  (base_t + open_m*$w_walk + lsd*$w_crowd + xfers*$w_xfer) AS score
ORDER BY score ASC LIMIT 1;
```

## 3.3 Query Optimization and Benchmarks

We benchmarked 5 pairs of baseline versus optimized queries using `EXPLAIN (ANALYZE, BUFFERS)` in PostgreSQL (`shared_buffers = 128 MB`) [4] and `PROFILE` in Neo4j [6] on an Apple Silicon M-series Docker host, reporting the warm-cache median across 10 runs (Table 3).

| Query Task | Baseline vs. Optimized | Latency (ms) | Speedup | Storage Engine Execution Plan and Buffer Proof |
| :--- | :--- | :--- | ---: | :--- |
| **1. Unsheltered Stops** | A: `NOT IN` subquery<br>B: `NOT EXISTS` anti-join | 8.34 $\rightarrow$ 6.59 | **1.27x** | `NOT IN` scans and materializes 162 buffer hits for `NULL` checks; `NOT EXISTS` runs a 1-pass `Hash Anti Join` against `linkway_stop_access` (129 hits). |
| **2. Sheltered Hubs** | A: `INTERSECT` 2 queries<br>B: 1-pass `INNER` `JOIN` | 4.59 $\rightarrow$ 4.15 | **1.11x** | `INTERSECT` scans `linkway_stop_access` 2 times (`HashSetOp`, 258 hits); `INNER` `JOIN` runs 1 `Hash` `Join` pass without set-duplication overhead. |
| **3. Peak Congestion** | A: Correlated `SubPlan`<br>B: Window `AVG()` `OVER` | 4.51 $\rightarrow$ 1.44 | **3.13x** | Self-join re-scans the index per row ($O(N^2)$, 7,074 hits); `WindowAgg` computes the moving average in 1 sorted pass over `idx_congestion_lookup` (1,088 hits). |
| **4. Linkway 150m** | A: `ST_Distance` $\le 50$<br>B: GiST `ST_DWithin` | 91.50 $\rightarrow$ 0.03 | **3,050.00x** | `ST_Distance` evaluates all 7,183 linkways (274 hits); `ST_DWithin` uses `idx_linkway_geom` (`&&`), pruning 99.83% of polygons and checking 7 buffer pages. |
| **5. Multi-Hop Route** | A: SQL `WITH` `RECURSIVE`<br>B: Neo4j Cypher pointers | 220.14 $\rightarrow$ 3.28 | **67.12x** | SQL CTE allocates temporary `WorkTable` joins per hop (140,002 hits); Neo4j seeks the start node via Range index and traverses direct pointers (18 DB hits). |

We also ran 3 cross-engine experiments comparing PostgreSQL and Neo4j:
1. **Short-Hop vs. Deep Multi-Hop Routing:** For shallow `1..4` hop bus queries, PostgreSQL recursive CTEs (`3.73 ms`) match Neo4j (`3.70 ms`). For deeper multi-hop journeys across the 26,488-segment network (Pair 5), SQL worktable join cost grows to `220.14 ms`, whereas Neo4j pointer traversal completes in `3.28 ms` (**67.12x faster**).
2. **Bulk Tabular Write Throughput:** Updating a 1,000-row batch in `live_crowd_snapshot` via PostgreSQL `UPDATE ... FROM (VALUES ...)` achieved **24,188.7 updates/sec** (`41.3 ms`), while Neo4j `UNWIND` edge updates reached **38,677.5 updates/sec** (`25.9 ms`).
3. **Spatial Proximity Search Across 50 Origins:** PostGIS GiST `ST_DWithin` achieved **p50 = 0.23 ms, p95 = 0.57 ms, and p99 = 1.19 ms**, outperforming Neo4j `point.distance()` (**p50 = 1.34 ms, p95 = 2.42 ms, and p99 = 9.03 ms**) by **5.83x at the median** (`7.59x` at p99), justifying why spatial joins are pre-computed in PostGIS.

# 4. Discussions

## 4.1 Database Verification

The web interface exercises all relational and graph database operations directly against the live containers:
1. **Graph Pathfinding & Transactional CRUD:** Route searches execute parameterized Cypher traversals in Neo4j, while saving, updating, or deleting routes and profiles executes the `REPEATABLE READ` 3-table insert (`saved_route`, `commuter_saved_route`, `saved_route_stop`), profile `UPDATE`, and `ON DELETE CASCADE` purge under the selected PostgreSQL session role (`transiq_admin` or `transiq_guest`).
2. **Analytical Views & Concurrent Refresh:** The telemetry view queries `v_peak_congestion`, `v_comfort_routes`, and `historical_congestion_log` via parameterized `ILIKE` station filters and triggers non-blocking `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_sheltered_access`.
3. **Execution Plans & WAL Durability:** The benchmark runner executes live `EXPLAIN (ANALYZE, BUFFERS)` plans and tests batch update throughput under `SET LOCAL synchronous_commit = ON | OFF`.

## 4.2 Scalability, Concurrency, Durability, and Security

Table 4 summarizes the database bottlenecks addressed in TRANSIQ and their empirical measurements on our deployed containers.

| Pillar, Mechanism, and Database Bottleneck Solved | Measured Empirical Proof on Deployed Databases |
| :--- | :--- |
| **Scalability:** Connection Pool (`min=2`, `max=10`) & `unnest()` Batching eliminate per-request TCP/process forks and per-row commit locks. | 100 stop queries: **4,234.84 ms** unpooled vs. **81.29 ms** pooled (**52.09x faster**). 500 crowd updates: **559.36 ms** (500 commits) vs. **14.50 ms** via 1 `unnest()` batch (**38.58x faster**). |
| **Concurrency:** `REFRESH` `MATERIALIZED` `VIEW` `CONCURRENTLY` avoids the blocking `AccessExclusiveLock` of standard materialized view rebuilds. | Standard refresh blocked readers for **326.25 ms**; `CONCURRENTLY` refresh (`ExclusiveLock` via unique index) ran in **1,938.46 ms** in the background with **0 ms reader lock wait**. |
| **Durability:** MVCC & Tunable WAL `synchronous_commit` avoid physical disk `fsync` stalls on replaceable 60-second crowd polls. | 500-row `unnest()` crowd batch: `synchronous_commit = ON` (RPO = 0, disk `fsync`) took **14.50 ms** (`34,471 ops/s`); `OFF` returned upon OS WAL write in **4.95 ms** (`101,013 ops/s`, **2.93x faster**). |
| **Reliability:** Cross-Engine Fallback & ACID Rollback isolate Neo4j maintenance and prevent partial multi-table route writes. | Stopping Neo4j triggered the automatic SQL `WITH` `RECURSIVE` fallback (**0** HTTP 500s). Invalid FK route save triggered `conn.rollback()`, leaving **0 orphaned rows** across all 3 tables. |
| **Security:** Role-Based Access Control (`transiq_guest` vs. `transiq_admin`) & Parameterized Bind Variables (`%s`, `$param`) enforce least-privilege `SELECT` and block SQL/Cypher injection. | `SET` `LOCAL` `ROLE` `transiq_guest` rejected `POST`/`DELETE` on `saved_route` with `HTTP 403` (`SQLSTATE` `42501`). Passing `' OR '1'='1';` `DROP` `TABLE` `commuter_profile; --` bound the string as a literal in `0.42 ms` with all **50 profiles** intact. |

## 4.3 Trade-offs and Future Work

1. **Variable-Length Cypher Enumeration vs. Weighted Shortest-Path:** Executing pathfinding inside Neo4j evaluates live edge weights (`SEA`, `SDA`, `LSD`) alongside index-free pointers without pulling 512,134 edges into the application tier. However, variable-length Cypher (`*1..8`) enumerates candidate paths before sorting; integrating native weighted Dijkstra or A* branch-and-bound pruning on read replicas would bound worst-case traversal cost under high concurrency.
2. **Batch Graph Synchronisation vs. Change Data Capture:** Structural edits to `hdb_building` or `covered_linkway` currently require running the batch projection script (`19.1 seconds`). Streaming PostgreSQL WAL events via logical replication (Debezium CDC) would propagate structural inserts into Neo4j incrementally.

# 5. Reflection

Building and benchmarking TRANSIQ showed that relational and graph engines optimize fundamentally different access patterns. Decomposing our 12 PostgreSQL tables into BCNF eliminated update anomalies and accelerated bulk tabular writes and 2D GiST spatial joins over Neo4j, whereas projecting foreign keys and spatial buffers into Neo4j relationships resolved deep multi-hop pathfinding without the per-hop `WorkTable` join overhead of `WITH RECURSIVE` SQL. Inspecting `EXPLAIN (ANALYZE, BUFFERS)` plans and `pg_locks` further demonstrated how physical indexing and transaction tuning govern database throughput: replacing `NOT IN` materialization with `Hash Anti Join` (`NOT EXISTS`), computing rolling window metrics in a single sorted `WindowAgg` pass, indexing materialized views for non-blocking `CONCURRENTLY` refreshes, and tuning WAL `synchronous_commit` to match data criticality.

<h1 style="break-before: page">References</h1>

[1] Land Transport Authority (LTA), "LTA DataMall Static and Dynamic Datasets and API User Guide v6.9," *datamall.lta.gov.sg*, 2026. [Online]. Available: https://datamall.lta.gov.sg/content/datamall/en.html

[2] Open Government Products, "Data.gov.sg: HDB Property Information and LTA MRT Station Exit GeoJSON," *data.gov.sg*, 2026. [Online]. Available: https://data.gov.sg/

[3] Singapore Land Authority (SLA), "OneMap REST API Documentation: Search, Geocoding, and Routing Services," *onemap.gov.sg*, 2026. [Online]. Available: https://www.onemap.gov.sg/apidocs/

[4] PostgreSQL Global Development Group, "PostgreSQL 16 Documentation: Chapter 14 Performance Tips, EXPLAIN, Concurrency Control, and Write-Ahead Logging (WAL)," *postgresql.org*, 2026. [Online]. Available: https://www.postgresql.org/docs/16/

[5] PostGIS Project Steering Committee, "PostGIS 3.4 Manual: Spatial Indexing with GiST R-Trees and Geography Functions," *postgis.net*, 2026. [Online]. Available: https://postgis.net/docs/manual-3.4/

[6] Neo4j Inc., "Neo4j 5 Cypher Manual and Graph Database Concepts: Index-Free Adjacency and Query Tuning," *neo4j.com*, 2026. [Online]. Available: https://neo4j.com/docs/cypher-manual/current/

[7] A. Silberschatz, H. F. Korth, and S. Sudarshan, *Database System Concepts*, 7th ed. New York, NY, USA: McGraw-Hill Education, 2019.

<div class="page-break"></div>

# Appendix I: Source Code

**Download link of the source code:** <u>[https://github.com/adoreblvnk/transiq](https://github.com/adoreblvnk/transiq)</u> (also bundled with the datasets and user manual in `G42_SourceCode.zip`).

<div class="page-break"></div>

# Appendix II: Synchronisation and Query Sequence

<div style="text-align: center; margin: 14.54pt 0;">
  <img src="../diagrams/dual_db_sync.png" style="max-width: 100%; height: auto; display: block; margin: 0 auto 4pt;" />
  <em style="color: #666;">Figure 4: Sequence diagram of PostGIS spatial pre-computation, batched Cypher UNWIND projection, WAL crowd updates, and multi-objective route execution.</em>
</div>

<div class="page-break"></div>

# Appendix III: Advanced SQL Queries

```sql
-- Pattern 1: Correlated NOT EXISTS Indexed Anti-Join (Unsheltered Bus Stops)
SELECT ts.stop_code, ts.stop_name, ts.stop_type
FROM transit_stop ts
WHERE ts.stop_type = 'BUS_STOP'
  AND NOT EXISTS (
    SELECT 1 FROM linkway_stop_access lsa
    WHERE lsa.stop_code = ts.stop_code
      AND lsa.is_sheltered = TRUE AND lsa.walk_distance_m <= 200
  )
ORDER BY ts.stop_name LIMIT 20;

-- Pattern 2: Aggregate GROUP BY and HAVING (Peak Morning Congestion Bottlenecks)
SELECT ts.stop_name, hcl.pt_type,
       SUM(hcl.commuter_volume) AS total_morning_vol,
       ROUND(AVG(hcl.crowd_index), 2) AS avg_crowd
FROM historical_congestion_log hcl
JOIN transit_stop ts ON hcl.stop_code = ts.stop_code
WHERE hcl.day_type = 'WEEKDAY' AND hcl.hour_of_day BETWEEN 7 AND 9
GROUP BY ts.stop_name, hcl.pt_type
HAVING AVG(hcl.crowd_index) >= 5
ORDER BY total_morning_vol DESC LIMIT 10;

-- Pattern 3: Set Operation INTERSECT (Multi-Modal Sheltered Interchanges)
SELECT lsa.linkway_id FROM linkway_stop_access lsa
JOIN transit_stop ts ON lsa.stop_code = ts.stop_code
WHERE ts.stop_type = 'BUS_STOP' AND lsa.is_sheltered = TRUE
INTERSECT
SELECT lsa.linkway_id FROM linkway_stop_access lsa
JOIN transit_stop ts ON lsa.stop_code = ts.stop_code
WHERE ts.stop_type = 'MRT_EXIT' AND lsa.is_sheltered = TRUE;
```

```sql
-- Pattern 4: Recursive CTE (Multi-Hop Transit Baseline with Loop Prevention)
WITH RECURSIVE TransitPath AS (
  SELECT from_stop_code, to_stop_code, service_no,
         est_travel_time_min::numeric AS total_time, 0 AS transfers,
         ARRAY[from_stop_code::varchar,
               to_stop_code::varchar]::varchar[] AS visited_stops
  FROM transit_route_segment WHERE from_stop_code = '28009'
  UNION ALL
  SELECT tp.from_stop_code, s.to_stop_code, s.service_no,
         tp.total_time + s.est_travel_time_min,
         tp.transfers + CASE WHEN tp.service_no = s.service_no
                             THEN 0 ELSE 1 END,
         tp.visited_stops || s.to_stop_code
  FROM TransitPath tp
  JOIN transit_route_segment s ON tp.to_stop_code = s.from_stop_code
  WHERE NOT (s.to_stop_code = ANY(tp.visited_stops))
    AND tp.transfers <= 1 AND tp.total_time <= 60
)
SELECT * FROM TransitPath WHERE to_stop_code = '11389'
ORDER BY transfers ASC, total_time ASC LIMIT 5;

-- Pattern 5: Analytic Window Functions (Rolling 3-Hour Average and Dense Rank)
WITH hourly_agg AS (
  SELECT stop_code, hour_of_day,
         ROUND(AVG(commuter_volume))::int AS commuter_volume
  FROM historical_congestion_log
  WHERE day_type = 'WEEKDAY' AND hour_of_day BETWEEN 7 AND 9
  GROUP BY stop_code, hour_of_day
)
SELECT stop_code, hour_of_day, commuter_volume,
  ROUND(AVG(commuter_volume) OVER (
    PARTITION BY stop_code ORDER BY hour_of_day
    ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING
  ), 1) AS rolling_3hr_avg_volume,
  DENSE_RANK() OVER (
    PARTITION BY hour_of_day ORDER BY commuter_volume DESC
  ) AS peak_congestion_rank
FROM hourly_agg LIMIT 20;

-- Pattern 6: PostGIS Spatial Buffer (2D GiST R-Tree ST_DWithin + Geodesic Distance)
SELECT h.postal_code, h.block_no, w.linkway_id, w.is_barrier_free,
  ROUND(ST_Distance(
    h.geom::geography, ST_ClosestPoint(w.geom, h.geom)::geography
  )::numeric, 1) AS dist_m
FROM hdb_building h
JOIN covered_linkway w
  ON ST_DWithin(h.geom::geography, w.geom::geography, 50)
WHERE h.postal_code = '640183' ORDER BY dist_m ASC LIMIT 10;
```

**END OF REPORT**
