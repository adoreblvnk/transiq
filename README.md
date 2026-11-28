# TRANSIQ: Door-to-Door Sheltered Transit Routing Engine

**Course:** INF2003 Database Systems | **Group:** G42

## Overview

Mainstream navigation applications optimize routes using travel duration alone, ignoring tropical weather conditions and real-time vehicle crowding in Singapore. TRANSIQ is a door-to-door, multi-modal transit routing engine that balances 3 commuter priorities: shelter continuity under covered walkways, passenger comfort on vehicles with available seats (`SEA` / `SDA` / `LSD`), and transfer minimization across bus and rail lines.

It runs on a dual-database architecture: **PostgreSQL 16 and PostGIS 3.4** as the relational system of record (12 BCNF relations, 3 views, 2D GiST R-Tree spatial indexes, ACID transactions, and role-based access control), and **Neo4j 5 Community** as a read-optimized property graph projection (`19,256` nodes across 3 labels and `512,134` relationships) built from PostgreSQL by `scripts/sync_pg_to_neo4j.py`.

![System Architecture](diagrams/architecture.png)
![ER Diagram](diagrams/er_diagram.png)

The final report lives in [`report/G42_FinalReport.pdf`](report/G42_FinalReport.pdf) ([`report/G42_FinalReport.md`](report/G42_FinalReport.md)). The presentation deck and script live in [`report/G42_PresentationSlides.pptx`](report/G42_PresentationSlides.pptx) and [`report/G42_PresentationScript.md`](report/G42_PresentationScript.md). The user manual lives in [`USER_MANUAL.pdf`](USER_MANUAL.pdf) ([`USER_MANUAL.md`](USER_MANUAL.md)).

## Datasets

We ingested 10 Singapore government datasets from LTA DataMall, Data.gov.sg, and SLA OneMap across 4 domains:

| Domain Category | Datasets Ingested (Source & Format) | Ingested Records |
| :--- | :--- | ---: |
| **1. Covered Linkways** | Walk2Ride Covered Linkway Network (LTA Shapefile) | 7,183 polygons |
| **2. Buildings & Postals** | HDB Property Info (Data.gov.sg CSV) & OneMap Geocodes (JSON) | 13,280 buildings / 141,726 postals |
| **3. Bus & Rail Network** | Bus Stops, Services, Routes & MRT Exits/Links (LTA & Data.gov.sg) | 5,976 stops / 613 svcs / 26,488 segs |
| **4. Crowding Telemetry** | Hourly Passenger Volume (`PV/Bus`, `PV/Train`) & Live Arrival (`v3/BusArrival`, `PCDRealTime`) | 210,155 logs / 9,409 live rows |

## Query Optimization Benchmarks

Warm-cache median execution latency (`ms`) and buffer/DB hits across 10 runs measured with `EXPLAIN (ANALYZE, BUFFERS)` in PostgreSQL (`shared_buffers = 128 MB`) and `PROFILE` in Neo4j:

| Query Task | Baseline (A) | Optimized (B) | Speedup | Storage Engine Execution Plan & Buffer Proof |
| :--- | ---: | ---: | ---: | :--- |
| **1. Unsheltered Stops** | 8.34 ms | 6.59 ms | **1.27x** | `NOT EXISTS` 1-pass `Hash Anti Join` (`129` hits) vs `NOT IN` `Materialize` (`162` hits) |
| **2. Sheltered Hubs** | 4.59 ms | 4.15 ms | **1.11x** | 1-pass `INNER JOIN` vs 2-scan `INTERSECT` (`258` hits) |
| **3. Peak Congestion** | 4.51 ms | 1.44 ms | **3.13x** | 1-pass sorted `WindowAgg` (`1,088` hits) vs $O(N^2)$ correlated `SubPlan` (`7,074` hits) |
| **4. Linkway 50m** | 91.50 ms | 0.03 ms | **3,050.00x** | 2D GiST `ST_DWithin` prunes `99.83%` of polygons (`7` hits) vs `ST_Distance` scan (`274` hits) |
| **5. Multi-Hop Route** | 220.14 ms | 3.28 ms | **67.12x** | Neo4j Range index + pointer traversal (`18` DB hits) vs SQL `WITH RECURSIVE` worktables (`140,002` hits) |

## Quickstart

Prerequisites: [Docker Desktop](https://www.docker.com/products/docker-desktop/) running, and [`uv`](https://docs.astral.sh/uv/) for host-side scripts.

```bash
# macOS
curl -LsSf https://astral.sh/uv/install.sh | sh
# Windows (PowerShell)
powershell -c "irm https://astral.sh/uv/install.ps1 | iex"
```

1. Clone and configure:

```bash
git clone https://github.com/adoreblvnk/transiq.git
cd transiq
cp .env.example .env
```

2. Set `LTA_ACCOUNT_KEY` ([register](https://datamall.lta.gov.sg/content/datamall/en/request-for-api.html)) and `ONEMAP_EMAIL` / `ONEMAP_PASSWORD` ([register](https://www.onemap.gov.sg/apidocs/register)) in `.env`, then download the complete datasets into `data/raw/`:

```bash
uv run scripts/fetch_raw_data.py
```

The LTA and Data.gov.sg files download in under a minute. Geocoding all 13,392 HDB blocks through OneMap takes about 56 minutes because OneMap allows 250 requests per minute. Progress is cached, so rerunning after an interruption resumes. Pass `--force` to refresh existing files.

3. Start the services (PostgreSQL + PostGIS, Neo4j, FastAPI). Docker Compose initializes `database/01_schema.sql` and `database/02_views.sql` automatically:

```bash
docker compose up -d
```

4. Ingest the relational data and project the property graph:

```bash
uv run scripts/ingest_lta.py        # load 10 datasets into PostgreSQL + PostGIS and refresh mv_sheltered_access
uv run scripts/sync_pg_to_neo4j.py  # batched Cypher UNWIND projection into Neo4j (16,496 nodes, 185,164 edges)
```

5. Run tests and benchmarks:

```bash
uv run pytest tests/test_api.py -v
uv run scripts/smoke_verify.py
uv run scripts/benchmark_queries.py
```

Optional: `bash scripts/run_pgbench.sh` and `bash scripts/run_hyperfine.sh` for native concurrency and statistical query benchmarks.

## Access

| Interface | URL |
| :--- | :--- |
| Web application (FastAPI serves `frontend/`) | http://localhost:8000 |
| Swagger API docs | http://localhost:8000/docs |
| Neo4j Browser | http://localhost:7474 (`neo4j` / `transiq_secret`) |

## Teardown

```bash
docker compose down    # stops containers, keeps data volumes
docker compose down -v # also wipes database volumes for a fresh start
```

## Team G42 Contributors

| Team Member | ID | Primary Database Scope |
| :--- | :--- | :--- |
| **Joseph Poon** | 2501079 | Dataset ingestion, OneMap coordinate validation, PostGIS spatial joins |
| **Zayne Nicholas Lee** | 2503844 | Relational schema (12 tables, 3 views), BCNF decomposition, 6 SQL queries |
| **Tan Yan Qi** | 2500030 | Property graph schema, batched `UNWIND` projection, Cypher pathfinding |
| **Annie Goh** | 2503469 | Connection pooling, role-based access control, ACID transactions, locks |
| **Ryan Ke** | 2501911 | Query optimization benchmarks, WAL durability tuning, Docker orchestration |
