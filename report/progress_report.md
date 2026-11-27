<div align="center"><strong>SIT Restricted</strong></div>

# Project Proposal - Database Systems

# TRANSIQ: Sheltered Transit Router

## Team number: G42

Student names: Joseph Poon (2501079), Zayne Nicholas Lee (2503844), Tan Yan Qi (2500030), Annie Goh (2503469), Ryan Ke (2501911)

## September 2026

<div align="center">INF2003 Page 1 of 2</div>

<div style="page-break-after: always;"></div>

<div align="center"><strong>SIT Restricted</strong></div>

## <u>Application Description</u>

Current navigation platforms optimize strictly for shortest travel time, ignoring Singapore's tropical climate and urban density. Commuters get routed through 200-300m of unsheltered space to save 45 seconds, or squeezed onto crush-load trains when a direct seated bus exists. LTA's Walk2Ride Programme built over 100km of covered linkways connecting HDB blocks to transit stops, yet no routing engine prioritizes them.

We are building a door-to-door, multi-modal routing engine that guides commuters from HDB void deck to destination lobby via covered linkways, live congestion-aware transit, and sheltered interchanges with minimal transfers. We support 3 commuter modes: **Rain & Sun Shield** (maximize sheltered walking), **Comfort & Seats** (avoid crush-load buses and crowded platforms), and **Least Transfers** (cap transfers, enforce barrier-free access). Our dual-database architecture uses **PostgreSQL + PostGIS** for relational infrastructure, commuter profiles, and historical analytics, and **Neo4j** for graph-based multi-modal pathfinding, leveraging ACID compliance and spatial indexing on the relational side and O(1) hop traversal on the graph side.

## <u>System Architecture</u>

A Python ingestion worker fetches data from LTA DataMall REST APIs (bus arrival, crowdedness, stops, routes, OD volume), Data.gov.sg static files (linkway Shapefile, HDB CSV, MRT exit GeoJSON), and OneMap API (HDB geocoding). PostgreSQL + PostGIS stores 12 relational tables (infrastructure, profiles, 7M+ congestion logs, live snapshots). Neo4j stores routing topology as a property graph (5 node types, 4 relationship types). A query layer issues SQL (recursive CTE, window functions, spatial buffers) and Cypher (variable-length traversal with multi-objective filtering), feeding results to a Streamlit demo interface.

## <u>Data</u>

All datasets are 100% authentic, open, and free from Singapore government repositories. We use **10 datasets** combining 3 static downloads and 7 REST APIs (LTA DataMall AccountKey, OneMap bearer token).

| # | Dataset | Type | Records |
|:--|:--------|:-----|:--------|
| 1 | Covered Linkway | Static SHP | 10K+ segments |
| 2 | HDB Property Info | Static CSV | 13,357 rows |
| 3 | OneMap Search API | REST API | Per query |
| 4 | Bus Arrival & Load | REST API (live) | Per stop |
| 5 | Station Crowd Density | REST API (live) | Per line |
| 6 | Bus Stops | REST API | ~5,000 stops |
| 7 | Bus Routes | REST API | Full sequences |
| 8 | MRT/LRT Exits | Static GeoJSON | 160+ stations |
| 9 | Passenger Volume OD (Train) | REST API > CSV | ~907K/month |
| 10 | Passenger Volume OD (Bus) | REST API > CSV | ~6.1M/month |

Our schema has **12 BCNF-normalized tables** with 3 many-to-many junctions and 5 one-to-many FKs. Constraints: PKs, FKs with `ON DELETE CASCADE`, CHECK, UNIQUE, PostGIS GiST R-Tree. The Neo4j graph is a denormalized projection of the relational master data. (Full ERD in Appendix.)

## <u>Functionalities and Implementation Plan</u>

1. **Relational (PostgreSQL + PostGIS):** CRUD for profiles and routes; spatial proximity queries; window-function congestion ranking; recursive CTE multi-hop pathfinding; 3 views.
2. **Non-relational (Neo4j):** Multi-objective Cypher traversal (shelter coverage, bus load, transfer count); dynamic edge weight updates; subgraph pruning.
3. **Benchmarking:** `hyperfine` across 3 experiments: multi-hop route latency, crowd update throughput, spatial proximity search (p50/p95/p99).

| Week | Phase | Key Deliverable |
|:-----|:------|:----------------|
| 2-3 | Formation & Data Eng | Enrollment, API keys, fetch/clean 10 datasets |
| 4-5 | DB Modeling & Proposal | Schema + DDL, Neo4j graph, submit report (Oct 4) |
| 6-9 | Core Logic & Ingestion | SQL/Cypher queries, live crowd feed worker |
| 10-12 | Benchmark & Frontend | hyperfine tests, Streamlit demo, integration |
| 13 | **Final Submission** | **Report, slides, video, source code (Nov 29)** |

## <u>Current Deliverables</u>

We verified all 10 data sources (3 static, 7 API), designed 12 BCNF tables with ERD, 3 views, and 6 SQL patterns. We modeled the Neo4j graph (5 labels, 4 relationship types) and planned a 3-experiment benchmarking suite. The dual-DB architecture is justified: relational DB as system of record, graph DB as query-optimized projection.

<div align="center">INF2003 Page 2 of 2</div>

<div style="page-break-after: always;"></div>

<div align="center"><strong>SIT Restricted</strong></div>

# Appendix

## A1. Full ER Diagram

<div align="center">
<img src="../diagrams/er_diagram.png" style="max-height: 260px; width: auto; max-width: 90%; display: block; margin: 0 auto;" />
<p align="center" style="text-align: center;">Figure 1: ER Diagram (12 tables, 3 M:N, 5 1:N relationships)</p>
</div>

## A2. System Architecture Diagram

<div align="center">
<img src="../diagrams/architecture.png" style="max-height: 260px; width: auto; max-width: 90%; display: block; margin: 0 auto;" />
<p align="center" style="text-align: center;">Figure 2: System architecture (ingestion to PostgreSQL + Neo4j to Streamlit)</p>
</div>
