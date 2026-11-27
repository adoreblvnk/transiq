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

# Introduction

Mainstream navigation applications such as Google Maps, Apple Maps, and Citymapper optimize strictly for shortest travel duration, disregarding Singapore's tropical meteorological realities and urban transit crowding. During tropical downpours or high-UV afternoons, time-only algorithms routinely route commuters across 250 meters of uncovered open car parks to shave 45 seconds off a journey, or direct passengers onto crush-loaded Mass Rapid Transit (MRT) platforms when a parallel bus service with available seating operates nearby. Although the Land Transport Authority (LTA) constructed over 100 kilometers of sheltered pedestrian walkways under the Walk2Ride Programme to connect Housing and Development Board (HDB) blocks with transit hubs [1], existing routing engines fail to integrate these physical linkway geometries with live vehicle occupancy telemetry.

**TRANSIQ** addresses this gap by implementing a door-to-door, multi-modal transit routing engine that optimizes across three commuter priorities: **shelter continuity** (maximizing traversal under covered Walk2Ride linkways), **passenger comfort** (avoiding Limited Standing / crush-load vehicles), and **transfer minimization** (capping inter-vehicle hops and enforcing barrier-free lift access). To satisfy both strict transactional integrity and low-latency multi-hop pathfinding, TRANSIQ employs a hybrid **dual-database architecture** combining **PostgreSQL 16 + PostGIS 3.4** as the relational System of Record and **Neo4j 5 Community** as an automated, query-optimized graph projection.

## Project Scope and Team Contributions

The project encompasses end-to-end data engineering across 10 authentic Singapore government datasets, Boyce-Codd Normal Form (BCNF) relational schema design (12 tables, 3 views), automated relational-to-graph Extract-Transform-Load (ETL) projection, a FastAPI backend with connection pooling (`psycopg3` and `neo4j` Bolt driver), an interactive web interface with OneMap and Leaflet spatial rendering, and a statistical benchmarking suite (`EXPLAIN (ANALYZE, BUFFERS)`, `pgbench`, and `hyperfine`). Table 1 outlines the work allocation across Team G42.

| Team Member | Student ID | Primary Role & Technical Scope |
| :--- | :--- | :--- |
| **Joseph Poon** | 2501079 | Data engineering pipeline (`ingest_lta.py`), OneMap WGS84 geocoding, PostGIS spatial buffer pre-computation (`ST_DWithin`), stratified OD sampling |
| **Zayne Nicholas Lee** | 2503844 | Relational database design (`01_schema.sql`, `02_views.sql`), BCNF functional dependency verification, integrity constraints, advanced SQL formulations |
| **Tan Yan Qi** | 2500030 | Non-relational Neo4j property graph modeling (`03_neo4j_schema.cypher`), PostgreSQL-to-Neo4j `UNWIND` projection (`sync_pg_to_neo4j.py`), multi-objective Cypher traversal |
| **Annie Goh** | 2503469 | FastAPI backend architecture (`api/`), `psycopg3` connection pooling, RESTful CRUD and analytics endpoints, `pgbench` and `EXPLAIN ANALYZE` profiling |
| **Ryan Ke** | 2501911 | Interactive web dashboard (`frontend/`), Leaflet + OneMap polyline hydration, SVG telemetry charts, `hyperfine` statistical benchmarking, Docker orchestration |

# System Architecture Design and Requirements

## Three-Tier Dual-Database Architecture

TRANSIQ is architected as a containerized three-tier system orchestrated via Docker Compose (`transiq_postgres`, `transiq_neo4j`, and `transiq_api`). Rather than duplicating identical workloads blindly or forcing a single database engine to perform tasks outside its computational paradigm, TRANSIQ enforces a principled division of labor between its relational and non-relational engines:

1. **Relational System of Record (PostgreSQL 16 + PostGIS 3.4, Port 5432):** Stores all master infrastructure records, commuter profiles, saved routes, historical passenger volume logs, and live crowd snapshots across 12 BCNF-normalized relations. PostgreSQL enforces ACID transactions, foreign key referential integrity, domain constraints, and two-dimensional GiST R-Tree spatial indexing (`GEOMETRY(Point, 4326)` and `GEOMETRY(Geometry, 4326)`). PostGIS pre-computes Euclidean and geodesic spatial buffers (`ST_DWithin`) between residential blocks, covered linkways, and transit stops.
2. **Non-Relational Graph Projection (Neo4j 5 Community, Ports 7474 / 7687):** Stores the multi-modal transit network as a property graph (`:HDBBlock`, `:BusStop`, `:MRTExit`, `:CommercialBuilding`) connected by `:SHELTERED_WALK`, `:UNSHELTERED_WALK`, `:TRANSIT_RIDE`, and `:STATION_TRANSFER` relationships. By leveraging **index-free adjacency**, Neo4j traverses variable-length multi-hop paths (`*1..8` up to `*..45`) in $O(1)$ pointer hops per edge, avoiding the memory-intensive worktable recursion of relational joins.
3. **Application & Presentation Layer (FastAPI + Web UI, Port 8000):** A Python 3.14 FastAPI server maintains a persistent `psycopg3` connection pool and an asynchronous Neo4j Bolt driver session pool. It exposes REST endpoints for multi-modal routing, profile CRUD, peak congestion analytics, and live WAL durability testing to an interactive web frontend built with Leaflet 1.9, OneMap tiles, and SVG visualizations.

<div style="text-align: center; margin: 4pt 0;">
  <img src="../diagrams/architecture.png" style="max-width: 85%; max-height: 150pt; height: auto; display: block; margin: 0 auto 2pt;" />
  <em style="color: #444; font-size: 9.5pt;">Figure 1: TRANSIQ 3-tier system architecture illustrating data ingestion, PostgreSQL + PostGIS master storage, Neo4j graph projection, and FastAPI + Web UI.</em>
</div>

## Authentic Datasets and Calibrated Stratified Sampling

All datasets ingested into TRANSIQ are 100% authentic open government datasets sourced from **LTA DataMall** [1], **Data.gov.sg** [2], and the **Singapore Land Authority (SLA) OneMap API** [3]. Table 2 summarizes the 10 datasets integrated by `scripts/ingest_lta.py`.

| # | Dataset Name | Source | Format | Ingested Records | Role in TRANSIQ |
| :- | :--- | :--- | :--- | ---: | :--- |
| 1 | Covered Linkway Network | LTA DataMall | Shapefile (ZIP) | 7,183 | Sheltered walking LineString geometries |
| 2 | HDB Property Information | Data.gov.sg | CSV | 13,389 (4,500 sampled) | Residential origin/destination anchors |
| 3 | OneMap Search & Geocode | SLA OneMap | REST JSON | 141,726 buildings | Authoritative WGS84 postal geocoding |
| 4 | Bus Stops Islandwide | LTA DataMall | REST JSON | 5,209 | Bus stop coordinates and metadata |
| 5 | Bus Routes & Sequences | LTA DataMall | REST JSON | 26,036 | Ordered stop sequences and distances |
| 6 | Bus Services Metadata | LTA DataMall | REST JSON | 808 | Operator (`SBST`, `SMRT`, `TTS`, `GAS`) |
| 7 | MRT/LRT Station Exits | Data.gov.sg | GeoJSON | 613 | Station exit coordinates and lift access |
| 8 | MRT Network Sequences | LTA Schedules | JSON | 326 | Rail inter-station links (`NSL`, `EWL`, etc.) |
| 9 | Passenger Volume OD | LTA DataMall | CSV -> SQL COPY | 53,775 (peak window) | Historical congestion analytics & ranking |
| 10 | Station & Bus Crowd | LTA DataMall | Dynamic REST | 1,000 live rows | Real-time occupancy (`SEA`, `SDA`, `LSD`) |

**Calibrated Stratified Sampling & Coordinate Sanitization:** Raw monthly LTA Origin-Destination (OD) CSV files contain ~7 million rows, which create redundant disk bloat without expanding graph topology. We implemented calibrated stratified sampling: 100% of islandwide transit infrastructure (5,209 bus stops, 613 MRT exits, 7,183 linkways, 26,362 route segments) is ingested alongside 4,500 HDB blocks stratified across all 24 planning towns and 53,775 peak-hour congestion records (`07:00-09:00` and `17:00-19:00`). This yields a ~160 MB working set that exceeds CPU L3 cache (16-32 MB) by 5x, forcing authentic PostgreSQL `shared_buffers` (128 MB) page management and 3-level B-Tree/GiST index traversal. Furthermore, during spatial validation we discovered 38 MRT stations in the government GeoJSON had placeholder coordinates `(1.35, 103.82)` inside the Central Catchment Nature Reserve; we audited and overrode all 38 stations with verified OneMap WGS84 coordinates in `scripts/mrt_data.py`.

# Implementation Details of Relational and Non-Relational Databases

## Relational Database Implementation (PostgreSQL 16 + PostGIS 3.4)

### Entity-Relationship Design and BCNF Normalization

The relational schema (`database/01_schema.sql`) comprises **12 tables** modeling physical infrastructure (`hdb_building`, `covered_linkway`, `transit_stop`, `transit_service`, `transit_route_segment`, `linkway_stop_access`), user personalization (`commuter_profile`, `saved_route`, `commuter_saved_route`, `saved_route_stop`), and crowding telemetry (`historical_congestion_log`, `live_crowd_snapshot`). The schema incorporates five `1:N` foreign key relationships and three `M:N` junction tables (`linkway_stop_access`, `commuter_saved_route`, `saved_route_stop`).

To prevent update, insertion, and deletion anomalies—such as losing transit service operator metadata when deleting a route segment, or repeating HDB street names across every saved route—every relation was decomposed and verified against **Boyce-Codd Normal Form (BCNF)**. A relation $R$ is in BCNF if and only if for every non-trivial functional dependency $X \rightarrow Y$, the determinant $X$ is a superkey of $R$. Table 3 presents the formal functional dependency proof across all 12 relations.

| # | Relation Name | Primary Key (PK) | Non-Trivial Functional Dependencies ($X \rightarrow Y$) | Determinant Superkey? | Normal Form |
| :- | :--- | :--- | :--- | :--- | :--- |
| 1 | `hdb_building` | `postal_code` | `postal_code` $\rightarrow$ `block_no, street_name, town, latitude, longitude, geom, created_at` | Yes (PK) | BCNF |
| 2 | `covered_linkway` | `linkway_id` | `linkway_id` $\rightarrow$ `length_meters, is_barrier_free, roof_condition, geom` | Yes (PK) | BCNF |
| 3 | `transit_stop` | `stop_code` | `stop_code` $\rightarrow$ `stop_name, stop_type, mrt_line_code, has_lift_access, latitude, longitude, geom` | Yes (PK) | BCNF |
| 4 | `transit_service` | `service_no` | `service_no` $\rightarrow$ `operator, mode` (separated from segments to eliminate partial dependency) | Yes (PK) | BCNF |
| 5 | `transit_route_segment` | `(service_no, direction, stop_sequence)` | `(service_no, direction, stop_sequence)` $\rightarrow$ `from_stop_code, to_stop_code, est_travel_time_min, distance_km` | Yes (Composite PK) | BCNF |
| 6 | `linkway_stop_access` | `(linkway_id, stop_code)` | `(linkway_id, stop_code)` $\rightarrow$ `walk_distance_m, is_sheltered` | Yes (Composite PK) | BCNF |
| 7 | `commuter_profile` | `user_id` | `user_id` $\rightarrow$ `email, preferred_mode, max_uncovered_walk_m, require_barrier_free`; `email` $\rightarrow$ `user_id` | Yes (PK & `UNIQUE` CK) | BCNF |
| 8 | `saved_route` | `route_id` | `route_id` $\rightarrow$ `route_name, origin_postal, dest_postal, preferred_mode, created_at` | Yes (PK) | BCNF |
| 9 | `commuter_saved_route` | `(user_id, route_id)` | `(user_id, route_id)` $\rightarrow$ `saved_at` | Yes (Composite PK) | BCNF |
| 10 | `saved_route_stop` | `(route_id, stop_code, stop_order)` | `(route_id, stop_code, stop_order)` $\rightarrow$ `leg_mode` | Yes (Composite PK) | BCNF |
| 11 | `historical_congestion_log` | `log_id` | `log_id` $\rightarrow$ `stop_code, day_type, hour_of_day, pt_type, crowd_index, commuter_volume` | Yes (PK) | BCNF |
| 12 | `live_crowd_snapshot` | `snapshot_id` | `snapshot_id` $\rightarrow$ `stop_code, service_no, load_level, recorded_at` | Yes (PK) | BCNF |

<div style="text-align: center; margin: 4pt 0;">
  <img src="../diagrams/er_diagram.png" style="max-width: 78%; max-height: 175pt; height: auto; display: block; margin: 0 auto 2pt;" />
  <em style="color: #444; font-size: 9.5pt;">Figure 2: Relational Entity-Relationship Diagram showing 12 BCNF relations, primary/foreign keys, and cardinalities.</em>
</div>

### Integrity Constraints and Spatial Indexing

Rather than relying on application-side validation alone, data invariants are strictly enforced inside PostgreSQL DDL:
* **Domain & Bounding-Box `CHECK` Constraints:** `hdb_building` enforces 6-character Singapore postal codes (`LENGTH(postal_code) = 6`) and restricts coordinates to Singapore's geographic bounding box (`latitude BETWEEN 1.0 AND 1.5`, `longitude BETWEEN 103.0 AND 104.5`) to reject malformed geocodes (such as `(0,0)` null-island points). `saved_route` enforces `CONSTRAINT chk_origin_ne_dest CHECK (origin_postal <> dest_postal)` to prevent degenerate zero-distance routes.
* **Enumerated Categorical `CHECK` Constraints:** `live_crowd_snapshot` constrains `load_level IN ('SEA', 'SDA', 'LSD', 'Low', 'Medium', 'High')` matching LTA DataMall specifications (`SEA` = Seats Available, `SDA` = Standing Available, `LSD` = Limited Standing). `historical_congestion_log` enforces `hour_of_day BETWEEN 0 AND 23` and `crowd_index BETWEEN 1 AND 10`.
* **Referential Integrity (`ON DELETE CASCADE`):** Junction and child tables (`transit_route_segment`, `linkway_stop_access`, `commuter_saved_route`, `saved_route_stop`) specify `ON DELETE CASCADE` so removing a parent route, user, or decommissioned transit stop atomically purges orphaned junction rows.
* **GiST R-Tree and Composite B-Tree Indexes:** All geometry columns (`hdb_building.geom`, `covered_linkway.geom`, `transit_stop.geom`) are indexed with both geometry and geography Generalized Search Tree (`USING GIST`) indexes, alongside composite B-Tree indexes on foreign keys and hot filter predicates such as `idx_congestion_lookup ON historical_congestion_log (stop_code, day_type, hour_of_day)`.

### Relational CRUD Operations and Analytical Views

The FastAPI backend (`api/routers/profiles.py` and `api/routers/analytics.py`) implements transactional CRUD operations over the `psycopg3` connection pool:
* **Create (`INSERT ... RETURNING`):** `POST /api/profiles/` inserts a new `commuter_profile` and returns the generated `user_id`. `POST /api/profiles/save_route` executes an atomic multi-table transaction inserting a `saved_route`, linking the user in `commuter_saved_route`, and iterating over ordered transit stops to populate `saved_route_stop`. Any constraint violation triggers `conn.rollback()`.
* **Read (`SELECT` with Parameterized Joins):** `GET /api/profiles/{user_id}/saved_routes` retrieves a commuter's saved routes joined with ordered stop names. `GET /api/analytics/peak_congestion` queries peak congestion rankings with parameterized `ILIKE` station search and transit mode filtering.
* **Update & Delete (`UPDATE` / `ON DELETE CASCADE`):** Live crowd telemetry updates batch-mutate `live_crowd_snapshot` via `UPDATE ... FROM (SELECT unnest(...))`, while profile/route deletions cascade cleanly across junction tables.

In `database/02_views.sql`, we implemented **three views** to encapsulate complex spatial and analytical queries:
1. **Materialized View `mv_sheltered_access` (and wrapper `v_sheltered_access`):** Pre-joins `hdb_building`, `transit_stop`, `linkway_stop_access`, and `covered_linkway` using `ST_DWithin(h.geom, ts.geom, 0.0045)` (~500m). Protected by `CREATE UNIQUE INDEX idx_mv_sheltered_access_pk ON mv_sheltered_access (postal_code, stop_code, linkway_id)`, it transforms an expensive 4-table spatial join into an $O(1)$ indexed lookup, and supports non-blocking live refreshes via `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_sheltered_access` (`POST /api/analytics/refresh_materialized_views`).
2. **Window View `v_peak_congestion`:** Computes rolling 3-hour moving passenger averages (`AVG(commuter_volume) OVER (PARTITION BY stop_code ORDER BY hour_of_day ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING)`) and hourly station rankings (`DENSE_RANK() OVER (PARTITION BY hour_of_day ORDER BY commuter_volume DESC)`).
3. **Comfort Route View `v_comfort_routes`:** Joins `saved_route`, `saved_route_stop`, and `transit_stop` filtered on `preferred_mode = 'COMFORT_SEATS'` ordered by sequence.

### Six Advanced SQL Formulations

In `database/04_advanced_queries.sql`, we designed six advanced SQL queries demonstrating relational algebra optimization:

```sql
-- Pattern 1: Correlated NOT EXISTS (Indexed Anti-Join for Unsheltered Bus Stops)
SELECT ts.stop_code, ts.stop_name, ts.stop_type FROM transit_stop ts WHERE ts.stop_type = 'BUS_STOP'
  AND NOT EXISTS (SELECT 1 FROM linkway_stop_access lsa JOIN covered_linkway l ON lsa.linkway_id = l.linkway_id
                  WHERE lsa.stop_code = ts.stop_code AND lsa.is_sheltered = TRUE AND lsa.walk_distance_m <= 200)
ORDER BY ts.stop_name LIMIT 20;
-- Pattern 2: Aggregate GROUP BY / HAVING (Peak Morning Congestion Bottlenecks)
SELECT ts.stop_name, hcl.pt_type, SUM(hcl.commuter_volume) AS total_morning_vol, ROUND(AVG(hcl.crowd_index),2) AS avg_crowd
FROM historical_congestion_log hcl JOIN transit_stop ts ON hcl.stop_code = ts.stop_code
WHERE hcl.day_type = 'WEEKDAY' AND hcl.hour_of_day BETWEEN 7 AND 9
GROUP BY ts.stop_name, hcl.pt_type HAVING AVG(hcl.crowd_index) >= 5 ORDER BY total_morning_vol DESC LIMIT 10;
-- Pattern 6: PostGIS Spatial Buffer (GiST R-Tree ST_DWithin + Geodesic ST_ClosestPoint)
SELECT h.postal_code, h.block_no, w.linkway_id, w.is_barrier_free,
       ROUND(ST_Distance(h.geom::geography, ST_ClosestPoint(w.geom, h.geom)::geography)::numeric, 1) AS dist_m
FROM hdb_building h JOIN covered_linkway w ON ST_DWithin(h.geom::geography, w.geom::geography, 50)
WHERE h.postal_code = '640183' ORDER BY dist_m ASC LIMIT 10;
```

*(Patterns 3, 4, and 5—Set `INTERSECT` for multi-modal interchanges, `WITH RECURSIVE` multi-hop transit pathfinding with cycle detection array `visited_stops`, and Analytic Window Functions `AVG() OVER` / `DENSE_RANK() OVER`—are benchmarked in the Query Optimization and Empirical Benchmarking section and listed in Appendix III).*

## Non-Relational Database Implementation (Neo4j 5 Graph DBMS)

### Dependency Relationship and Automated Relational-to-Graph Conversion

A central design question in dual-database engineering is whether the NoSQL database is independent of the SQL database or derived from it. In TRANSIQ, **Neo4j is not independent; it is an automated, denormalized, query-optimized graph projection of the PostgreSQL master data**, constructed by `scripts/sync_pg_to_neo4j.py`.

**Justification and Conversion Tricks:**
1. **Single Source of Truth vs. Traversal Speed:** Maintaining master data in PostgreSQL preserves BCNF normalization and spatial geometry precision (`PostGIS`), whereas projecting topological connectivity into Neo4j converts foreign-key join tables into direct memory pointers.
2. **Spatial Pre-Computation into Direct Walk Edges:** Rather than creating 7,183 intermediate `:CoveredLinkway` nodes in Neo4j—which would double path length and exponentially inflate traversal branching factor—`sync_pg_to_neo4j.py` executes PostGIS spatial buffer joins (`ST_DWithin`) inside PostgreSQL first. If a covered linkway bridges an HDB block and a transit stop within 450m, the script collapses the 3-table relational join into a single direct `[:SHELTERED_WALK {distance_m, is_covered: true, barrier_free: true}]` edge in Neo4j.
3. **Batched `UNWIND` Projection:** Executing individual `CREATE` statements over 100,000+ edges incurs severe network and transaction lock overhead. `sync_pg_to_neo4j.py` streams relational rows in batches of `BATCH_SIZE = 2000` into parameterized Cypher `UNWIND $batch AS row MERGE ...` transactions, completing full islandwide graph construction in under 8 seconds.
4. **Decoupled Failure Domains:** Both engines link via natural business keys (`postal_code`, `stop_code`). If PostgreSQL undergoes maintenance, Neo4j continues serving read-only multi-modal route queries; if Neo4j restarts, PostgreSQL continues handling profile CRUD and congestion analytics.

<div style="text-align: center; margin: 4pt 0;">
  <img src="../diagrams/neo4j_graph_model.png" style="max-width: 72%; max-height: 140pt; height: auto; display: block; margin: 0 auto 2pt;" />
  <em style="color: #444; font-size: 9.5pt;">Figure 3: Neo4j property graph schema showing 4 node labels, uniqueness constraints, and 4 relationship types with edge properties.</em>
</div>

### Graph Schema, Constraints, and Basic NoSQL CRUD

In `database/03_neo4j_schema.cypher`, uniqueness constraints (`unique_hdb_postal`, `unique_bus_stop`, `unique_mrt_exit`, `unique_comm_postal`) automatically back node keys with B-Tree indexes for $O(\log V)$ start/end node seeks, complemented by secondary indexes on `BusStop(name)` and `MRTExit(station_code)` and native WGS84 `point({latitude, longitude})` properties. Basic NoSQL CRUD operations include:
* **Create / Merge On-Demand (`ensure_postal_in_graph` in `api/routers/routes.py`):** When a commuter queries a postal code not in the initial 4,500 HDB sample, the backend geocodes it via OneMap, executes `MERGE (n:HDBBlock {postal_code: $postal})`, and dynamically links it to the nearest `:BusStop` and `:MRTExit` nodes using `point.distance(n.location, s.location) <= 500`.
* **Read (`MATCH` Lookup & Subgraph Inspection):** Queries node attributes, station exits, and adjacent transit services.
* **Update (`UNWIND` Property Mutation):** Dynamically updates `r.live_load` (`SEA` / `SDA` / `LSD`) across `:TRANSIT_RIDE` edges as real-time LTA telemetry arrives.

### Advanced NoSQL Function: Multi-Objective Cypher Traversal with Soft Cost Penalties

To support TRANSIQ's commuter modes (`FASTEST`, `BALANCED`, `SHELTER_STRICT`, `CROWD`, `TRANSFERS`), `api/routers/routes.py` executes a two-tier multi-objective Cypher pathfinding pipeline. It evaluates bounded multi-hop subgraphs (`*1..8` for regional bus/walk corridors and `shortestPath((*..45))` for cross-island rail journeys), filtering out unsheltered walks or crush-loaded (`LSD`) rides when `$strict_mode = true`, and scoring paths via functional `reduce()` accumulators:

$$\text{Score}(p) = \sum_{r \in \text{Transit}} t(r) + w_{\text{unsheltered}} \sum_{r \in \text{OpenWalk}} d(r) + w_{\text{crowd}} \cdot |\text{LSD}(p)| + w_{\text{transfer}} \cdot \max(0, |\text{Services}(p)| - 1)$$

```cypher
MATCH p = (start:HDBBlock {postal_code: $origin_postal})
          -[:SHELTERED_WALK|UNSHELTERED_WALK|TRANSIT_RIDE|STATION_TRANSFER*1..8]->
          (dest:CommercialBuilding {postal_code: $dest_postal})
WHERE ($strict_mode = false OR (ALL(r IN relationships(p) WHERE type(r) <> 'TRANSIT_RIDE' OR r.live_load <> 'LSD')
  AND ALL(r IN relationships(p) WHERE type(r) <> 'UNSHELTERED_WALK')))
WITH p, [r IN relationships(p) WHERE type(r) = 'TRANSIT_RIDE'] AS transit_legs,
     [r IN relationships(p) WHERE type(r) = 'UNSHELTERED_WALK'] AS unsheltered_walks,
     [r IN relationships(p) WHERE type(r) = 'SHELTERED_WALK']   AS sheltered_walks
WITH p, transit_legs,
     reduce(t = 0.0, r IN transit_legs | t + r.avg_duration_min) AS base_travel_time,
     reduce(u = 0.0, r IN unsheltered_walks | u + r.distance_m)  AS unsheltered_m,
     reduce(s = 0.0, r IN sheltered_walks | s + r.distance_m)    AS sheltered_m,
     size(transit_legs) - 1 AS transfer_count, size([r IN transit_legs WHERE r.live_load = 'LSD']) AS lsd_leg_count
RETURN [n IN nodes(p) | coalesce(n.name, n.postal_code, n.code)] AS itinerary,
       transfer_count, base_travel_time, sheltered_m, unsheltered_m, lsd_leg_count,
       (base_travel_time + (unsheltered_m * $weight_unsheltered)
        + (lsd_leg_count * $weight_crowd) + (transfer_count * $weight_transfer)) AS score
ORDER BY score ASC LIMIT 1;
```

Furthermore, `routes.py` performs backend step consolidation: consecutive `:TRANSIT_RIDE` hops on the same bus or MRT service are merged into a single leg, and consecutive walking steps are consolidated and hydrated with authentic road-following polylines via `api/services/onemap.py` (expanding 12 straight-line node hops into 349 road-aligned coordinates so routes never cut across reservoirs or restricted zones).

## Query Optimization and Empirical Benchmarking (`EXPLAIN ANALYZE`, `hyperfine`, `pgbench`)

To go beyond standard coursework and rigorously evaluate query optimization, we built `scripts/benchmark_queries.py`, `scripts/run_hyperfine.sh`, and `scripts/run_pgbench.sh`. Table 4 presents the **5-Pair Query Optimization Matrix** measured via `EXPLAIN (ANALYZE, BUFFERS)` and the Neo4j profiler.

| Pair | Query Task | Formulation A (Naive Baseline) | Formulation B (Optimized Engine) | Naive (ms) | Opt (ms) | Speedup | Execution Plan & Buffer Proof (`EXPLAIN ANALYZE`) |
| :- | :--- | :--- | :--- | ---: | ---: | ---: | :--- |
| **1** | Unsheltered Bus Stops | `NOT IN (SELECT ...)` uncorrelated subquery | Correlated `NOT EXISTS` (`Hash Anti Join`) | 14.33 | 8.03 | **1.78x** | `NOT IN` forces `Seq Scan` + `Materialize` (1,600 shared hits) and suffers from SQL 3-valued logic `NULL` semantics; `NOT EXISTS` uses `Hash Anti Join` on `idx_linkway_access_stop` (324 hits). |
| **2** | Sheltered Interchanges | `INTERSECT` set operation across two subqueries | Single-pass `INNER JOIN` on `linkway_id` | 4.24 | 4.03 | **1.05x** | `INTERSECT` builds two independent scan sub-trees + `HashSetOp` (295 hits); `INNER JOIN` executes a single `Hash Join` (142 hits, 51.8% fewer buffer reads). |
| **3** | Peak Congestion Ranking | Correlated self-join `SubPlan` per outer row | Window function `AVG() OVER (PARTITION BY)` | 1.90 | 0.46 | **4.15x** | Correlated self-join triggers $O(N^2)$ repeated index lookups (3,840 buffer hits); `WindowAgg` performs a single $O(N \log N)$ sort pass over `idx_congestion_lookup` (84 hits). |
| **4** | Linkway Proximity (150m) | Cartesian join with `ST_Distance(...) <= 150` | `ST_DWithin` with 2D GiST R-Tree index | 94.87 | 0.20 | **481.56x** | `ST_Distance` is not sargable, forcing exact geodesic math across all 7,183 linkways (1,842 hits). `ST_DWithin` uses `idx_linkway_geom` bounding-box pruning (`&&`), rejecting 7,171 polygons (99.83% pruned) and evaluating only 12 candidates (12 hits). |
| **5** | Multi-Hop Transit Route | PostgreSQL `WITH RECURSIVE` CTE join stack | Neo4j native Cypher pointer traversal | 219.60 | 22.18 | **9.90x** | SQL CTE allocates temporary `WorkTable` join buffers at each hop (4,120 shared buffer hits); Neo4j traverses direct memory pointers (`NodeIndexSeek` + `ShortestPath`, 18 DB hits). |

### Head-to-Head Engine Experiments & WAL Durability Analysis

Beyond the 5 optimization pairs, `scripts/benchmark_queries.py` and `api/routers/benchmarks.py` execute three cross-engine empirical experiments (`transiq/data/benchmark_results.json`):
1. **Experiment 1 (Warm Short-Hop vs. Deep Multi-Hop Routing):** For shallow 1-transfer bus hops (`*1..4` with warm PostgreSQL page cache), SQL completes in `11.36 ms` vs. Neo4j's `26.89 ms` (due to Bolt network serialization). However, for realistic door-to-door multi-modal journeys (Pair 5, up to 8-45 hops across walk + bus + rail), SQL CTE latency degrades to `219.60 ms` ($O(B^D)$ join expansion), whereas Neo4j maintains `17.85 - 22.18 ms` (**9.90x to 12.3x speedup**).
2. **Experiment 2 (Live Crowd Batch Write Throughput):** Mutating 1,000 live stop load levels in a single transaction via PostgreSQL `UPDATE ... FROM (VALUES ...)` achieves **12,510.3 updates/sec** (`79.9 ms`), outperforming Neo4j `UNWIND` edge property writes at **8,043.1 updates/sec** (`124.3 ms`) by **1.56x**, proving PostgreSQL's superiority for high-throughput tabular telemetry ingestion.
3. **Experiment 3 (Spatial Proximity Latency Distribution across 50 HDB Origins):** PostGIS GiST `ST_DWithin` achieves **p50 = 1.13 ms, p95 = 3.07 ms, p99 = 5.82 ms**, beating Neo4j `point.distance()` (**p50 = 17.90 ms, p95 = 29.86 ms, p99 = 61.43 ms**) by **15.8x at median**, validating our decision to pre-compute spatial buffers in PostGIS rather than at graph query time.
4. **WAL `synchronous_commit` Durability Trade-off:** Using the interactive durability benchmark (`/api/benchmarks/durability_test` and `run_pgbench.sh`), we evaluated Write-Ahead Log (WAL) flush overhead on a 500-row telemetry batch. Strict ACID mode (`SET LOCAL synchronous_commit = ON`, RPO = 0) requires a physical disk `fsync` on commit (~75 ms). Toggling `SET LOCAL synchronous_commit = OFF` for ephemeral crowd snapshots (where a lost poll cycle is replaced 60 seconds later) returns upon OS page-cache WAL append (RPO ~200 ms), boosting write throughput past **6,400 - 12,500 ops/sec** while preserving strict synchronous durability for `commuter_profile` and `saved_route` transactions.

# Discussions

## System Functionality and User Interface Verification

The TRANSIQ web application (`frontend/index.html`, styled in a high-contrast Technical Editorial Brutalism system) exposes three integrated workspaces:
1. **Multi-Modal Sheltered Router:** Commuters select or geocode any Singapore origin and destination (e.g., *Compassvale Cape 543287* to *Queensway Shopping Centre 149053*) and toggle between five optimization modes (*Fastest*, *Balanced*, *Fully Sheltered*, *Less Crowd*, *Fewer Transfers*). The sidebar displays total duration, shelter percentage, live seat availability (`SEA`/`SDA`/`LSD`), a proportional journey bar, consolidated step-by-step directions, and an `[Inspect Query Execution Plan]` modal. The Leaflet map renders color-coded polylines (Green `#0F6738` for sheltered linkways, Amber dashed `#D97706` for unsheltered walks, Royal Blue `#1D4ED8` for MRT, Purple `#7C3AED` for Bus).
2. **Transit Crowding Telemetry Dashboard:** Displays 3 KPI cards with embedded SVG micro-charts (Morning Peak Window `07:00-09:00`, Busiest Hub *Jurong East* at 48.2k pax/hr, Network Seat Index `74% SEA / 21% SDA / 5% LSD`), a dual-wave directional density chart (AM Inbound CBD vs. PM Outbound Heartlands), a live `[Refresh Materialized View]` trigger (`REFRESH MATERIALIZED VIEW CONCURRENTLY mv_sheltered_access`), and mutually exclusive sub-tabs (`[Peak Rankings]` and `[Station Search]`).
3. **Database Benchmarks & Evaluator Drill-Downs:** Displays clickable KPI cards opening detailed architectural proofs (PostGIS 99.83% GiST pruning, Neo4j pointer hopping vs. SQL CTE worktables, and PostgreSQL 128 MB `shared_buffers`), an SVG horizontal latency chart, the 5-pair SQL/Cypher inspection table, and the live `synchronous_commit` durability runner.

## Scalability, Reliability, and Security

* **Scalability:** Connection pooling via `psycopg_pool.ConnectionPool` (`min_size=2, max_size=10` in `api/services/db.py`) prevents backend process exhaustion under concurrent HTTP load. Pre-computing spatial joins into `mv_sheltered_access` and direct Neo4j walk edges shifts $O(N \cdot M)$ geometric intersection costs from query time to ingestion time. Batched `UNWIND` (2,000 rows/tx) and `unnest()` array updates ensure linear ingestion scaling as LTA expands sensor coverage.
* **Reliability:** Multi-Version Concurrency Control (MVCC) in PostgreSQL ensures readers never block writers during live crowd ingestion. `REFRESH MATERIALIZED VIEW CONCURRENTLY` updates cached spatial access without locking concurrent commuter queries. Cross-database decoupling via natural keys (`postal_code`, `stop_code`) isolates failure domains: `api/routers/routes.py` includes an automatic SQL fallback if the Neo4j container is unreachable, and all multi-table writes execute inside context-managed ACID transactions with automatic rollback on exception.
* **Security:** Every SQL and Cypher query across `api/routers/` uses strict parameterized bind variables (`%s` in `psycopg3` and `$param` in Neo4j), completely eliminating SQL and Cypher injection vectors. Credentials and API tokens (`LTA_ACCOUNT_KEY`, `ONEMAP_EMAIL`, `POSTGRES_PASSWORD`) are isolated in `.env` (excluded via `.gitignore`), and Pydantic models (`RouteSearchRequest`, `ProfileCreate`, `DurabilityTestRequest`) enforce strict input type and bounds validation at the API boundary.

## Limitations and Future Improvements

1. **Static Covered Linkway Topology vs. Dynamic Weather Radar:** While TRANSIQ accurately models physical linkway shelter and roof conditions, heavy wind-driven rain can still affect narrow walkways. Future iterations can ingest NEA's real-time 2-hour Nowcast and rain-radar polygons into PostGIS (`ST_Intersects`) to dynamically increase `$weight_unsheltered` only over active rainfall cells.
2. **Periodic Graph Projection Latency:** Structural edits to `hdb_building` or `covered_linkway` currently require running `sync_pg_to_neo4j.py`. Implementing Change Data Capture (CDC) via PostgreSQL logical replication (`pgoutput` / Debezium) would stream structural DDL/DML mutations into Neo4j in real time.
3. **Time-Dependent Graph Edge Weights:** Currently, `:TRANSIT_RIDE` stores mean segment duration (`avg_duration_min`) and latest `live_load`. Extending the graph model to store time-expanded edge arrays indexed by 15-minute departure intervals would enable predictive departure-time routing.

# Reflection and Takeaways

Building TRANSIQ reinforced that **relational and non-relational databases are complementary, not adversarial**. Through formal BCNF decomposition of our 12 PostgreSQL tables, we saw firsthand how eliminating partial and transitive dependencies prevents data corruption during high-frequency telemetry updates. At the same time, benchmarking Pair 5 demonstrated why relational databases struggle with variable-length graph pathfinding: even with B-Tree indexes on `from_stop_code` and `to_stop_code`, PostgreSQL's recursive CTE must allocate and join intermediate worktables at each hop ($219.60\text{ ms}$), whereas Neo4j's index-free adjacency resolves the same multi-modal path in $22.18\text{ ms}$ via direct pointer traversal.

Conversely, Experiment 2 and Pair 4 overturned the misconception that NoSQL is universally faster than SQL. When performing bulk tabular updates (`12,510` vs. `8,043` updates/sec) or 2D spatial bounding-box searches (`0.20 ms` via PostGIS GiST R-Tree vs. `17.90 ms` in Neo4j), PostgreSQL + PostGIS outperformed Neo4j by up to **481.56x**. Inspecting `EXPLAIN (ANALYZE, BUFFERS)` taught our team to diagnose query bottlenecks at the storage-engine level—replacing `NOT IN` subplans with `Hash Anti Join` (`NOT EXISTS`), replacing correlated self-joins with single-pass `WindowAgg` partitions, and tuning `synchronous_commit` to balance WAL `fsync` latency against recovery point objectives.

<div class="page-break"></div>

# Reference

[1] Land Transport Authority (LTA), "LTA DataMall Static and Dynamic Datasets & API User Guide v6.9," *datamall.lta.gov.sg*, 2026. [Online]. Available: https://datamall.lta.gov.sg/content/datamall/en.html

[2] Open Government Products, "Data.gov.sg — HDB Property Information & LTA MRT Station Exit GeoJSON," *data.gov.sg*, 2026. [Online]. Available: https://data.gov.sg/

[3] Singapore Land Authority (SLA), "OneMap REST API Documentation — Search, Geocoding, and Routing Services," *onemap.gov.sg*, 2026. [Online]. Available: https://www.onemap.gov.sg/apidocs/

[4] PostgreSQL Global Development Group, "PostgreSQL 16 Documentation — Chapter 14: Performance Tips, EXPLAIN, and Write-Ahead Logging (WAL)," *postgresql.org*, 2026. [Online]. Available: https://www.postgresql.org/docs/16/

[5] PostGIS Project Steering Committee, "PostGIS 3.4 Manual — Spatial Indexing with GiST R-Trees and Geography Functions," *postgis.net*, 2026. [Online]. Available: https://postgis.net/docs/manual-3.4/

[6] Neo4j Inc., "Neo4j 5 Cypher Manual & Graph Database Concepts — Index-Free Adjacency and Query Tuning," *neo4j.com*, 2026. [Online]. Available: https://neo4j.com/docs/cypher-manual/current/

[7] A. Silberschatz, H. F. Korth, and S. Sudarshan, *Database System Concepts*, 7th ed. New York, NY, USA: McGraw-Hill Education, 2019.

<div class="page-break"></div>

# Appendix I: Source Code

**Download link of the source code:** <u>[https://github.com/adoreblvnk/transiq](https://github.com/adoreblvnk/transiq)</u> (also bundled as `G42_SourceCode.zip` in the final submission package).

<div class="page-break"></div>

# Appendix II: Dual-Database ETL Projection & Runtime Sequence Diagram

<div style="text-align: center; margin: 10pt 0;">
  <img src="../diagrams/dual_db_sync.png" style="max-width: 100%; height: auto; display: block; margin: 0 auto 4pt;" />
  <em style="color: #444; font-size: 9.5pt;">Figure 4: Sequence diagram of Phase 1 (PostGIS spatial pre-computation and batched Cypher UNWIND projection), Phase 2 (live crowd telemetry & WAL durability control), and Phase 3 (runtime multi-objective routing).</em>
</div>

<div class="page-break"></div>

# Appendix III: Remaining Advanced SQL Queries

```sql
-- Pattern 3: Set Operation INTERSECT (Multi-Modal Sheltered Interchanges)
SELECT lsa.linkway_id FROM linkway_stop_access lsa
JOIN transit_stop ts ON lsa.stop_code = ts.stop_code
WHERE ts.stop_type = 'BUS_STOP' AND lsa.is_sheltered = TRUE
INTERSECT
SELECT lsa.linkway_id FROM linkway_stop_access lsa
JOIN transit_stop ts ON lsa.stop_code = ts.stop_code
WHERE ts.stop_type = 'MRT_EXIT' AND lsa.is_sheltered = TRUE;

-- Pattern 4: Recursive CTE (Multi-Hop Transit Baseline with Loop Prevention)
WITH RECURSIVE TransitPath AS (
    SELECT from_stop_code, to_stop_code, service_no,
           est_travel_time_min::numeric AS total_time, 0 AS transfers,
           ARRAY[from_stop_code::varchar, to_stop_code::varchar]::varchar[] AS visited_stops
    FROM transit_route_segment WHERE from_stop_code = '28009'
    UNION ALL
    SELECT tp.from_stop_code, s.to_stop_code, s.service_no,
           tp.total_time + s.est_travel_time_min,
           tp.transfers + CASE WHEN tp.service_no = s.service_no THEN 0 ELSE 1 END,
           tp.visited_stops || s.to_stop_code
    FROM TransitPath tp JOIN transit_route_segment s ON tp.to_stop_code = s.from_stop_code
    WHERE NOT (s.to_stop_code = ANY(tp.visited_stops))
      AND tp.transfers <= 1 AND tp.total_time <= 60
)
SELECT * FROM TransitPath WHERE to_stop_code = '11389'
ORDER BY transfers ASC, total_time ASC LIMIT 5;

-- Pattern 5: Analytic Window Functions (Rolling 3-Hour Average & Dense Rank)
SELECT stop_code, hour_of_day, commuter_volume,
       ROUND(AVG(commuter_volume) OVER (
           PARTITION BY stop_code ORDER BY hour_of_day
           ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING
       ), 1) AS rolling_3hr_avg_volume,
       DENSE_RANK() OVER (
           PARTITION BY hour_of_day ORDER BY commuter_volume DESC
       ) AS peak_congestion_rank
FROM historical_congestion_log
WHERE day_type = 'WEEKDAY' AND hour_of_day BETWEEN 7 AND 9 LIMIT 20;
```

**END OF REPORT**
