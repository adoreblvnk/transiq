<div align="center"><strong>SIT Restricted</strong></div>

<div style="margin-top: 90pt; text-align: center;">

# User Manual & System Deployment Guide

# TRANSIQ: Door-to-Door Sheltered Transit Routing Engine

## Team number: G42

**Student names:** Joseph Poon (2501079), Zayne Nicholas Lee (2503844), Tan Yan Qi (2500030), Annie Goh (2503469), Ryan Ke (2501911)

## INF2003 Database Systems - November 2026

</div>

<div class="page-break"></div>

# 1. System Overview & Prerequisites

**TRANSIQ** is a multi-modal transit routing and crowding analytics system for Singapore powered by a dual-database backend: **PostgreSQL 16 and PostGIS 3.4** as the relational system of record (`12` BCNF tables, `3` views, 2D GiST R-Tree spatial indexes, ACID transactions, and role-based access control) and **Neo4j 5 Community** as the read-optimized property graph projection (`19,256` nodes across 3 labels and `512,134` relationships), served by a **FastAPI** backend and web interface.

## 1.1 Hardware & Software Requirements

| Requirement | Minimum Specification | Purpose |
| :--- | :--- | :--- |
| **Operating System** | macOS 13+, Windows 10/11 (WSL2), or Linux (Ubuntu 22.04+) | Host environment |
| **Docker Engine** | Docker Desktop 4.25+ or OrbStack (with `docker compose`) | Container orchestration (`postgres`, `neo4j`, `api`) |
| **Python & `uv`** | Python 3.12+ and `uv` package manager (`0.5+`) | Host-side ingestion, sync, and benchmarking scripts |
| **Memory & Disk** | 4 GB RAM available (2 GB Neo4j heap + 128 MB PG shared buffers), 2 GB disk | Database working set and container images |
| **Network Ports** | `8000` (Web UI / FastAPI), `5432` (PostgreSQL), `7474` & `7687` (Neo4j) | Localhost service communication |

# 2. Step-by-Step Environment Setup & Configuration

## Step 1: Extract the Source Code Package

Unzip `G42_SourceCode.zip` (or clone the repository) and navigate into the `transiq/` directory:

```bash
unzip G42_SourceCode.zip
cd transiq
```

## Step 2: Configure Environment Variables (`.env`)

Copy the provided `.env.example` template to `.env`. Default database credentials are pre-configured for local Docker execution:

```bash
cp .env.example .env
```

The configuration parameters in `.env` are:

```ini
# PostgreSQL 16 + PostGIS 3.4 Configuration
POSTGRES_USER=transiq
POSTGRES_PASSWORD=transiq_secret
POSTGRES_DB=transiq_db
POSTGRES_HOST=localhost
POSTGRES_PORT=5432

# Neo4j 5 Community Graph Configuration
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=transiq_secret

# External Singapore Government Open Data APIs (Optional for live refreshes)
LTA_ACCOUNT_KEY=your_lta_datamall_key
ONEMAP_EMAIL=your_registered_onemap_email
ONEMAP_PASSWORD=your_onemap_password
```

## Step 3: Verify Raw Datasets (`data/raw/`)

All 10 Singapore government datasets are pre-bundled in `data/raw.zip` (and pre-extracted into `data/raw/` if present). If `data/raw/` is empty, extract `data/raw.zip`:

```bash
unzip -o data/raw.zip -d data/
```

This populates `bus_stops.json` (5,210 bus stops), `bus_routes.json` (26,972 bus segments), `bus_services.json` (805 service entries), `buildings.json` (13,212 geocoded buildings), `hdb_property_info.csv` (13,392 HDB residential blocks), `mrt_exits.geojson` (613 MRT and LRT exits), `CoveredLinkWay.zip` (7,183 LTA Walk2Ride covered linkway polygons), `pv_bus.csv` (203,649 bus passenger volume logs), `pv_train.csv` (7,380 train passenger volume logs), and `live_crowd.json` (4,762 live arrival load snapshots).

<div class="page-break"></div>

# 3. Launching Databases, Ingestion, and Application

## Step 4: Start the Multi-Container Stack via Docker Compose

Launch PostgreSQL + PostGIS, Neo4j, and the FastAPI application server in detached mode:

```bash
docker compose up -d
```

When `transiq_postgres` starts for the first time, it automatically executes:
* `database/01_schema.sql`: Creates PostGIS extensions, all 12 BCNF tables, 7 `1:N` foreign keys and 3 `M:N` junction tables (`ON DELETE CASCADE`), domain `CHECK` constraints, 2D GiST R-Tree spatial indexes, and database roles (`transiq_guest` and `transiq_admin`).
* `database/02_views.sql`: Creates Materialized View `mv_sheltered_access` (`398,893` rows indexed by `idx_mv_sheltered_access_pk`), `v_sheltered_access`, `v_peak_congestion`, `v_comfort_routes`, and role-based `GRANT` / `REVOKE` permissions.

## Step 5: Ingest Relational Data and Project the Neo4j Property Graph

Run the ingestion worker to populate the 12 PostgreSQL tables and refresh `mv_sheltered_access`, then run the graph sync worker to project `19,256` nodes and `512,134` relationships into Neo4j using batched Cypher `UNWIND` transactions:

```bash
# 1. Load 10 datasets into PostgreSQL + PostGIS and refresh mv_sheltered_access
uv run scripts/ingest_lta.py

# 2. Project relational tables and spatial walk links into Neo4j property graph
uv run scripts/sync_pg_to_neo4j.py
```

# 4. Accessing and Verifying Database Operations

Once the containers and data sync complete, open the interfaces in any desktop browser:

| Service Interface | URL | Credentials |
| :--- | :--- | :--- |
| **TRANSIQ Web Interface** | `http://localhost:8000` | None required |
| **FastAPI Interactive Swagger Docs** | `http://localhost:8000/docs` | None required |
| **Neo4j Browser UI** | `http://localhost:7474` | User: `neo4j` / Pass: `transiq_secret` |

## 4.1 Database Verification Across the Three Workspaces

1. **Router Workspace (NoSQL Cypher Traversal, ACID CRUD & RBAC):**
   * Enter any origin and destination postal code (e.g., `543287` *Compassvale Cape* to `149053` *Queensway Shopping Centre*) and select 1 of the 5 routing modes (**Fastest**, **Balanced**, **Fully Sheltered**, **Less Crowd**, or **Fewer Transfers**) to execute parameterized Cypher traversal in Neo4j.
   * Click **`[Inspect Query Plan]`** to view the parameterized Cypher query and SQL `WITH RECURSIVE` baseline.
   * Click **`[+ Save Route]`** to execute a PostgreSQL `REPEATABLE READ` transaction inserting across `saved_route`, `commuter_saved_route`, and `saved_route_stop` (`21` ordered stops), or click **`[Delete]`** in the **Saved Routes & Profiles** modal to verify `ON DELETE CASCADE`.
   * Toggle **`DB Role`** in the header from `transiq_admin` to `transiq_guest` (`SET LOCAL ROLE transiq_guest`) and attempt a write operation to verify PostgreSQL RBAC rejection (`HTTP 403`, `SQLSTATE 42501`).
2. **Congestion Workspace (Analytical Views & Concurrent Refresh):**
   * Queries `v_peak_congestion` (`WITH hourly_agg` CTE + `AVG() OVER` 3-hour window and `DENSE_RANK() OVER`) across `990,590` historical congestion logs and supports parameterized `ILIKE` station search.
   * Click **`[Refresh Materialized View]`** to trigger non-blocking `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_sheltered_access` (`91,328` spatial rows, `7.84x` faster reads, `0 ms` reader lock wait), or click **`[(?) SQL Query]`** to inspect `v_peak_congestion`.
3. **Benchmarks Workspace (Optimizer Execution Plans & WAL Durability):**
   * Click any of the 3 top cards (**Graph Traversal Gain 9.90x**, **PostGIS GiST R-Tree 481.56x**, **Shared Buffers Pool 100%**) or click **`[View SQL]`** on any of the 5 benchmark pairs to compare baseline vs. optimized queries and `EXPLAIN (ANALYZE, BUFFERS)` / `PROFILE` execution trees.
   * Use the **Live WAL Durability Benchmark** runner at the bottom to test `500`-row `unnest()` batch updates under `SET LOCAL synchronous_commit = OFF` (`101,013 ops/s`, `4.95 ms`) versus `ON` (`34,471 ops/s`, `14.50 ms`).

# 5. Running Automated Tests and CLI Benchmarks

```bash
# Run end-to-end API, CRUD, and schema integrity test suite
uv run pytest tests/test_api.py -v

# Run automated 5-pair EXPLAIN (ANALYZE, BUFFERS) + 3 cross-engine experiments
uv run scripts/benchmark_queries.py

# Optional: Run native PostgreSQL concurrency & WAL benchmarks (pgbench) and hyperfine
bash scripts/run_pgbench.sh
bash scripts/run_hyperfine.sh
```
