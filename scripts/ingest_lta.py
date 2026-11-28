#!/usr/bin/env python3
"""
TRANSIQ — Ingestion and Sampling Engine
Loads authentic Singapore transit and geospatial data into PostgreSQL with PostGIS:
1. Transit Stops (5,200+ Bus Stops, 180+ MRT Stations, 600+ MRT Exits)
2. Transit Services (Bus services & MRT lines)
3. Transit Route Segments (Bus route sequences & MRT station-to-station segments)
4. Covered Linkways (7,180+ linkway polygons/geometries from LTA Walk2Ride)
5. HDB Buildings (12,000+ geocoded HDB blocks with postal codes and coordinates)
6. Linkway Stop Access (M:N spatial calculation via ST_DWithin)
7. Historical Congestion Logs (Representative peak-hour volume and crowd indices)
8. Live Crowd Snapshots (Real-time load levels SEA, SDA, LSD)
9. Commuter Profiles, Saved Routes, and Itineraries
"""

from __future__ import annotations

import csv
import json
import math
import os
import random
import re
import sys
import time
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Set, Tuple

import geopandas as gpd
import psycopg
from dotenv import load_dotenv
from shapely import wkt

# Load environment credentials
ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")

DATA_DIR = ROOT_DIR / "data" / "raw"

# Import MRT helper
sys.path.insert(0, str(ROOT_DIR))
from scripts.mrt_data import (
    MRT_LINES,
    clean_station_name,
    get_mrt_services,
    get_mrt_station_segments,
    get_station_centroids,
    get_station_exits_map,
)


def get_pg_connection():
    return psycopg.connect(
        host=os.getenv("POSTGRES_HOST", "localhost"),
        port=int(os.getenv("POSTGRES_PORT", 5432)),
        dbname=os.getenv("POSTGRES_DB", "transiq_db"),
        user=os.getenv("POSTGRES_USER", "transiq"),
        password=os.getenv("POSTGRES_PASSWORD", "transiq_secret"),
        autocommit=False,
    )


def norm_street(s: str) -> str:
    s = s.upper().strip()
    subs = [
        (r"\bRD\b", "ROAD"),
        (r"\bAVE\b", "AVENUE"),
        (r"\bST\b", "STREET"),
        (r"\bDR\b", "DRIVE"),
        (r"\bCL\b", "CLOSE"),
        (r"\bPL\b", "PLACE"),
        (r"\bCRES\b", "CRESCENT"),
        (r"\bTER\b", "TERRACE"),
        (r"\bWAY\b", "WAY"),
        (r"\bSTH\b", "SOUTH"),
        (r"\bNTH\b", "NORTH"),
        (r"\bCTRL\b", "CENTRAL"),
        (r"\bPK\b", "PARK"),
        (r"\bBT\b", "BUKIT"),
        (r"\bKG\b", "KAMPONG"),
        (r"\bJLN\b", "JALAN"),
        (r"\bLOR\b", "LORONG"),
        (r"\bUPP\b", "UPPER"),
        (r"\bC'WEALTH\b", "COMMONWEALTH"),
        (r"[^A-Z0-9]", " "),
    ]
    for p, r in subs:
        s = re.sub(p, r, s)
    return " ".join(s.split())


def ingest_transit_stops(conn) -> Set[str]:
    print("\n[1/9] Ingesting Transit Stops (Bus Stops + MRT Stations + MRT Exits)...")
    valid_stops: Set[str] = set()

    with conn.cursor() as cur:
        # A. Bus Stops
        bus_stops_file = DATA_DIR / "bus_stops.json"
        if bus_stops_file.exists():
            with open(bus_stops_file) as f:
                bus_stops = json.load(f)

            bus_rows = []
            for bs in bus_stops:
                code = str(bs["BusStopCode"]).strip()
                name = str(bs.get("Description", "Bus Stop"))[:100].strip()
                lat = float(bs["Latitude"])
                lon = float(bs["Longitude"])
                if 1.0 <= lat <= 1.5 and 103.0 <= lon <= 104.5:
                    bus_rows.append((code, name, "BUS_STOP", None, True, lat, lon))
                    valid_stops.add(code)

            cur.executemany(
                """
                INSERT INTO transit_stop (stop_code, stop_name, stop_type, mrt_line_code, has_lift_access, latitude, longitude, geom)
                VALUES (%s, %s, %s, %s, %s, %s, %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326))
                ON CONFLICT (stop_code) DO UPDATE
                SET stop_name = EXCLUDED.stop_name, latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, geom = EXCLUDED.geom;
                """,
                [(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[6], r[5]) for r in bus_rows],
            )
            print(f"  Inserted {len(bus_rows)} bus stops.")

        # B. MRT Station Stations & Centroids
        centroids = get_station_centroids()
        mrt_stn_rows = []
        for line_code, line_data in MRT_LINES.items():
            for code, name in line_data["stations"]:
                norm_name = name.upper()
                lat, lon = centroids.get(norm_name, (1.3521, 103.8198))
                mrt_stn_rows.append((code, f"{name} MRT Station", "MRT_EXIT", line_code[:5], True, lat, lon))
                valid_stops.add(code)

        cur.executemany(
            """
            INSERT INTO transit_stop (stop_code, stop_name, stop_type, mrt_line_code, has_lift_access, latitude, longitude, geom)
            VALUES (%s, %s, %s, %s, %s, %s, %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326))
            ON CONFLICT (stop_code) DO UPDATE
            SET stop_name = EXCLUDED.stop_name, latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, geom = EXCLUDED.geom;
            """,
            [(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[6], r[5]) for r in mrt_stn_rows],
        )
        print(f"  Inserted {len(mrt_stn_rows)} MRT stations.")

        # C. MRT Individual Exits
        exits_map = get_station_exits_map()
        exit_rows = []
        for stn_name, exit_list in exits_map.items():
            for e in exit_list:
                stop_code = e["stop_code"]
                stop_name = f"{stn_name} {e['exit_code']}"[:100]
                lat = float(e["latitude"])
                lon = float(e["longitude"])
                exit_rows.append((stop_code, stop_name, "MRT_EXIT", None, True, lat, lon))
                valid_stops.add(stop_code)

        cur.executemany(
            """
            INSERT INTO transit_stop (stop_code, stop_name, stop_type, mrt_line_code, has_lift_access, latitude, longitude, geom)
            VALUES (%s, %s, %s, %s, %s, %s, %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326))
            ON CONFLICT (stop_code) DO UPDATE
            SET stop_name = EXCLUDED.stop_name, latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, geom = EXCLUDED.geom;
            """,
            [(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[6], r[5]) for r in exit_rows],
        )
        print(f"  Inserted {len(exit_rows)} MRT exits.")

    conn.commit()
    return valid_stops


def ingest_transit_services(conn):
    print("\n[2/9] Ingesting Transit Services (Bus + MRT)...")
    with conn.cursor() as cur:
        # A. Bus Services
        bus_services_file = DATA_DIR / "bus_services.json"
        service_rows = []
        if bus_services_file.exists():
            with open(bus_services_file) as f:
                bus_services = json.load(f)

            for bs in bus_services:
                s_no = str(bs["ServiceNo"]).strip()
                raw_op = str(bs.get("Operator", "SBST")).strip().upper()
                # Map operator to allowed check constraints: ('SBST', 'SMRT', 'Tower', 'TTS', 'GAS', 'SLRT')
                if raw_op in ("GAS", "GO-AHEAD"):
                    op = "GAS"
                elif raw_op in ("TTS", "TOWER"):
                    op = "TTS"
                elif "SMRT" in raw_op:
                    op = "SMRT"
                else:
                    op = "SBST"
                service_rows.append((s_no, op, "BUS"))

        # B. MRT Services
        mrt_services = get_mrt_services()
        for ms in mrt_services:
            service_rows.append((ms["service_no"], ms["operator"], ms["mode"]))

        cur.executemany(
            """
            INSERT INTO transit_service (service_no, operator, mode)
            VALUES (%s, %s, %s)
            ON CONFLICT (service_no) DO UPDATE
            SET operator = EXCLUDED.operator, mode = EXCLUDED.mode;
            """,
            service_rows,
        )
        print(f"  Inserted {len(service_rows)} transit services.")

    conn.commit()


def ingest_transit_route_segments(conn, valid_stops: Set[str]):
    print("\n[3/9] Ingesting Transit Route Segments...")
    with conn.cursor() as cur:
        # A. Bus Route Segments
        bus_routes_file = DATA_DIR / "bus_routes.json"
        segment_rows = []
        if bus_routes_file.exists():
            with open(bus_routes_file) as f:
                raw_routes = json.load(f)

            # Group by (ServiceNo, Direction)
            by_service_dir: Dict[Tuple[str, int], List[Dict[str, Any]]] = {}
            for r in raw_routes:
                key = (str(r["ServiceNo"]).strip(), int(r["Direction"]))
                by_service_dir.setdefault(key, []).append(r)

            for (s_no, direction), stops_list in by_service_dir.items():
                stops_list.sort(key=lambda x: int(x["StopSequence"]))
                for i in range(len(stops_list) - 1):
                    s1 = stops_list[i]
                    s2 = stops_list[i + 1]
                    c1 = str(s1["BusStopCode"]).strip()
                    c2 = str(s2["BusStopCode"]).strip()
                    if c1 not in valid_stops or c2 not in valid_stops:
                        continue

                    dist1 = float(s1.get("Distance", 0.0) or 0.0)
                    dist2 = float(s2.get("Distance", 0.0) or 0.0)
                    dist_km = max(0.0, round(dist2 - dist1, 2))
                    # Bus speed ~20 km/h: 3 min per km + 0.5 min stop buffer
                    travel_time = max(1.0, round(dist_km * 3.0 + 0.5, 1))
                    seq = int(s1["StopSequence"])

                    segment_rows.append((s_no, direction, seq, c1, c2, travel_time, dist_km))

            print(f"  Computed {len(segment_rows)} bus route segments.")

        # B. MRT Segments
        mrt_segments = get_mrt_station_segments()
        for ms in mrt_segments:
            if ms["from_stop_code"] in valid_stops and ms["to_stop_code"] in valid_stops:
                segment_rows.append((
                    ms["service_no"],
                    ms["direction"],
                    ms["stop_sequence"],
                    ms["from_stop_code"],
                    ms["to_stop_code"],
                    ms["est_travel_time_min"],
                    ms["distance_km"],
                ))

        print(f"  Total route segments (Bus + MRT): {len(segment_rows)}")

        cur.executemany(
            """
            INSERT INTO transit_route_segment (service_no, direction, stop_sequence, from_stop_code, to_stop_code, est_travel_time_min, distance_km)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (service_no, direction, stop_sequence) DO UPDATE
            SET from_stop_code = EXCLUDED.from_stop_code,
                to_stop_code = EXCLUDED.to_stop_code,
                est_travel_time_min = EXCLUDED.est_travel_time_min,
                distance_km = EXCLUDED.distance_km;
            """,
            segment_rows,
        )

    conn.commit()


def ingest_covered_linkways(conn):
    print("\n[4/9] Ingesting Covered Linkways from Shapefile...")
    zip_path = DATA_DIR / "CoveredLinkWay.zip"
    if not zip_path.exists():
        print("  CoveredLinkWay.zip not found! Skipping linkways.")
        return

    # LTA renames the inner folder every quarter (e.g. CoveredLinkWay_Sep2026/), so locate the .shp.
    with zipfile.ZipFile(zip_path) as zf:
        shp_name = next(n for n in zf.namelist() if n.lower().endswith(".shp"))
    gdf = gpd.read_file(f"zip://{zip_path.as_posix()}!{shp_name}")
    print(f"  Loaded {len(gdf)} raw linkway features. Reprojecting to WGS84 (EPSG:4326)...")
    gdf_4326 = gdf.to_crs(epsg=4326)

    linkway_rows = []
    for idx, row in gdf_4326.iterrows():
        oid = row.get("OBJECTID", idx + 1)
        linkway_id = f"LW_{oid}"
        geom = row.geometry
        if geom is None or geom.is_empty:
            continue
        # Approximate perimeter or length
        length_m = max(5.0, round(row.geometry.length * 111320.0, 1))
        # Keep realistic bounds
        if length_m > 9999.0:
            length_m = 9999.0
        wkt_str = geom.wkt
        linkway_rows.append((linkway_id, length_m, True, "GOOD", wkt_str))

    with conn.cursor() as cur:
        cur.executemany(
            """
            INSERT INTO covered_linkway (linkway_id, length_meters, is_barrier_free, roof_condition, geom)
            VALUES (%s, %s, %s, %s, ST_GeomFromText(%s, 4326))
            ON CONFLICT (linkway_id) DO UPDATE
            SET length_meters = EXCLUDED.length_meters, geom = EXCLUDED.geom;
            """,
            linkway_rows,
        )
    conn.commit()
    print(f"  Inserted {len(linkway_rows)} covered linkways.")


def ingest_hdb_buildings(conn):
    print("\n[5/9] Ingesting HDB Buildings (Geocoded with authentic postal codes)...")
    bldgs_file = DATA_DIR / "buildings.json"
    hdb_info_file = DATA_DIR / "hdb_property_info.csv"

    if not bldgs_file.exists() or not hdb_info_file.exists():
        print("  Missing buildings.json or hdb_property_info.csv! Skipping HDB ingestion.")
        return

    with open(bldgs_file) as f:
        bldgs = json.load(f)

    # Index buildings by (normalized_blk, normalized_road)
    bldg_map: Dict[Tuple[str, str], Dict[str, Any]] = {}
    for b in bldgs:
        postal = str(b.get("POSTAL", "")).strip().zfill(6)
        if len(postal) == 6 and postal.isdigit():
            blk = norm_street(str(b.get("BLK_NO", "")))
            road = norm_street(str(b.get("ROAD_NAME", "")))
            bldg_map[(blk, road)] = b
            # fetch_raw_data.py also records the HDB source keys for an exact join
            if b.get("HDB_BLK_NO") and b.get("HDB_STREET"):
                bldg_map[(norm_street(b["HDB_BLK_NO"]), norm_street(b["HDB_STREET"]))] = b

    town_names = {
        "BD": "Bedok", "AMK": "Ang Mo Kio", "BM": "Bukit Merah", "BB": "Bukit Batok",
        "BP": "Bukit Panjang", "CL": "Clementi", "CT": "Central", "GL": "Geylang",
        "HG": "Hougang", "JE": "Jurong East", "JW": "Jurong West", "KWN": "Kallang/Whampoa",
        "MP": "Marine Parade", "PRC": "Pasir Ris", "PG": "Punggol", "QT": "Queenstown",
        "SB": "Sembawang", "SK": "Sengkang", "SN": "Serangoon", "TAM": "Tampines",
        "TP": "Toa Payoh", "WL": "Woodlands", "YS": "Yishun",
        "TAP": "Tampines", "SGN": "Serangoon", "BH": "Bishan", "BT": "Bukit Timah",
        "CCK": "Choa Chu Kang", "TG": "Tengah",
    }

    with open(hdb_info_file) as f:
        hdb_rows = list(csv.DictReader(f))

    seen_postals: Set[str] = set()
    hdb_insert_rows = []
    unmatched = 0

    for r in hdb_rows:
        blk_raw = r["blk_no"].strip()
        street_raw = r["street"].strip()
        blk_n = norm_street(blk_raw)
        street_n = norm_street(street_raw)
        town_code = r.get("bldg_contract_town", "CT").strip().upper()
        town = town_names.get(town_code, town_code)

        b = bldg_map.get((blk_n, street_n))
        if not b:
            # No authentic OneMap geocode: skip rather than invent a postal code or coordinates
            unmatched += 1
            continue
        postal = str(b.get("POSTAL", "")).strip().zfill(6)
        lat = float(b["LATITUDE"])
        lon = float(b["LONGITUDE"])

        if postal not in seen_postals and 1.0 <= lat <= 1.5 and 103.0 <= lon <= 104.5:
            seen_postals.add(postal)
            hdb_insert_rows.append((postal, blk_raw[:10], street_raw[:100], town[:50], lat, lon))

    print(f"  Prepared {len(hdb_insert_rows)} unique HDB buildings ({unmatched} blocks without a geocode skipped).")
    with conn.cursor() as cur:
        cur.executemany(
            """
            INSERT INTO hdb_building (postal_code, block_no, street_name, town, latitude, longitude, geom)
            VALUES (%s, %s, %s, %s, %s, %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326))
            ON CONFLICT (postal_code) DO UPDATE
            SET block_no = EXCLUDED.block_no, street_name = EXCLUDED.street_name, town = EXCLUDED.town,
                latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, geom = EXCLUDED.geom;
            """,
            [(r[0], r[1], r[2], r[3], r[4], r[5], r[5], r[4]) for r in hdb_insert_rows],
        )
    conn.commit()
    print(f"  Inserted {len(hdb_insert_rows)} HDB buildings into PostgreSQL.")


def compute_linkway_stop_access(conn):
    print("\n[6/9] Computing linkway_stop_access M:N spatial junction (ST_DWithin <= 50m)...")
    with conn.cursor() as cur:
        t0 = time.time()
        cur.execute(
            """
            INSERT INTO linkway_stop_access (linkway_id, stop_code, walk_distance_m, is_sheltered)
            SELECT
                w.linkway_id,
                s.stop_code,
                GREATEST(1.0, ROUND(ST_Distance(w.geom::geography, s.geom::geography)::numeric, 1)) AS walk_distance_m,
                TRUE AS is_sheltered
            FROM covered_linkway w
            JOIN transit_stop s ON ST_DWithin(w.geom, s.geom, 0.00045)
            ON CONFLICT (linkway_id, stop_code) DO NOTHING;
            """
        )
        row_count = cur.rowcount
        conn.commit()
        print(f"  Computed and inserted {row_count} linkway_stop_access rows in {time.time()-t0:.2f}s.")


def ingest_congestion_logs(conn):
    print("\n[7/9] Ingesting Historical Congestion Logs from LTA Passenger Volume CSVs (pv_bus.csv & pv_train.csv)...")
    pv_bus_file = DATA_DIR / "pv_bus.csv"
    pv_train_file = DATA_DIR / "pv_train.csv"
    if not pv_bus_file.exists() and not pv_train_file.exists():
        print("  Missing pv_bus.csv and pv_train.csv! Run fetch_raw_data.py first.")
        return

    with conn.cursor() as cur:
        cur.execute("TRUNCATE historical_congestion_log RESTART IDENTITY;")
        conn.commit()
        cur.execute("SELECT stop_code FROM transit_stop;")
        valid_stops = {r[0] for r in cur.fetchall()}

    logs_data = []
    day_map = {
        "WEEKDAY": "WEEKDAY",
        "WEEKENDS/HOLIDAY": "WEEKEND",
        "WEEKEND": "WEEKEND",
        "HOLIDAY": "HOLIDAY",
    }

    if pv_bus_file.exists():
        with open(pv_bus_file, encoding="utf-8-sig") as f:
            for r in csv.DictReader(f):
                code = str(r.get("PT_CODE", "")).strip()
                if code not in valid_stops:
                    continue
                day_type = day_map.get(str(r.get("DAY_TYPE", "")).strip().upper(), "WEEKDAY")
                hour = int(r.get("TIME_PER_HOUR", 0) or 0) % 24
                tap_in = int(float(r.get("TOTAL_TAP_IN_VOLUME", 0) or 0))
                tap_out = int(float(r.get("TOTAL_TAP_OUT_VOLUME", 0) or 0))
                vol = max(0, tap_in + tap_out)
                crowd = min(10, max(1, int(round(math.log10(max(10, vol)) * 2.2))))
                logs_data.append((code, day_type, hour, "BUS", crowd, vol))

    if pv_train_file.exists():
        with open(pv_train_file, encoding="utf-8-sig") as f:
            for r in csv.DictReader(f):
                raw_code = str(r.get("PT_CODE", "")).strip()
                day_type = day_map.get(str(r.get("DAY_TYPE", "")).strip().upper(), "WEEKDAY")
                hour = int(r.get("TIME_PER_HOUR", 0) or 0) % 24
                tap_in = int(float(r.get("TOTAL_TAP_IN_VOLUME", 0) or 0))
                tap_out = int(float(r.get("TOTAL_TAP_OUT_VOLUME", 0) or 0))
                vol = max(0, tap_in + tap_out)
                crowd = min(10, max(1, int(round(math.log10(max(10, vol)) * 2.0))))
                for code in raw_code.split("/"):
                    c_clean = code.strip()
                    if c_clean in valid_stops:
                        logs_data.append((c_clean, day_type, hour, "TRAIN", crowd, vol))

    t0 = time.time()
    with conn.cursor() as cur:
        with cur.copy(
            "COPY historical_congestion_log (stop_code, day_type, hour_of_day, pt_type, crowd_index, commuter_volume) FROM STDIN"
        ) as copy:
            for row in logs_data:
                copy.write_row(row)
    conn.commit()
    print(f"  Inserted {len(logs_data)} real LTA congestion records in {time.time()-t0:.2f}s.")


def ingest_live_crowd_snapshots(conn):
    print("\n[8/9] Ingesting Live Crowd Snapshots from LTA live_crowd.json (v3/BusArrival & PCDRealTime)...")
    live_file = DATA_DIR / "live_crowd.json"
    with conn.cursor() as cur:
        cur.execute("TRUNCATE live_crowd_snapshot RESTART IDENTITY;")
        cur.execute("SELECT stop_code FROM transit_stop;")
        valid_stops = {r[0] for r in cur.fetchall()}

        snapshots = []
        seen_stops = set()
        if live_file.exists():
            raw_live = json.loads(live_file.read_text())
            for item in raw_live:
                sc = str(item.get("stop_code", "")).strip()
                svc = item.get("service_no")
                lvl = str(item.get("load_level", "SEA")).strip()
                if sc in valid_stops and lvl in ("SEA", "SDA", "LSD"):
                    snapshots.append((sc, str(svc)[:10] if svc else None, lvl))
                    seen_stops.add(sc)

        for sc in valid_stops:
            if sc not in seen_stops:
                snapshots.append((sc, None, "SEA"))

        cur.executemany(
            """
            INSERT INTO live_crowd_snapshot (stop_code, service_no, load_level)
            VALUES (%s, %s, %s);
            """,
            snapshots,
        )
    conn.commit()
    print(f"  Inserted {len(snapshots)} live crowd snapshots ({len(seen_stops)} stops with active LTA arrivals).")

def ingest_sample_profiles_and_routes(conn):
    print("\n[9/9] Ingesting Commuter Profiles & Saved Routes...")
    with conn.cursor() as cur:
        # Profiles
        cur.execute(
            """
            INSERT INTO commuter_profile (email, preferred_mode, max_uncovered_walk_m, require_barrier_free)
            VALUES 
                ('joseph.poon@sit.singaporetech.edu.sg', 'RAIN_SHIELD', 30, FALSE),
                ('zayne.lee@sit.singaporetech.edu.sg', 'COMFORT_SEATS', 100, FALSE),
                ('yanqi.tan@sit.singaporetech.edu.sg', 'LEAST_TRANSFERS', 50, TRUE),
                ('annie.goh@sit.singaporetech.edu.sg', 'FASTEST', 150, FALSE),
                ('ryan.ke@sit.singaporetech.edu.sg', 'RAIN_SHIELD', 20, TRUE)
            ON CONFLICT (email) DO NOTHING;
            """
        )

        # Get 2 real postal codes from hdb_building
        cur.execute("SELECT postal_code FROM hdb_building ORDER BY postal_code LIMIT 2;")
        postals = [r[0] for r in cur.fetchall()]
        if len(postals) >= 2:
            p1, p2 = postals[0], postals[1]
            cur.execute(
                """
                INSERT INTO saved_route (route_name, origin_postal, dest_postal, preferred_mode)
                VALUES 
                    ('Morning Sheltered Commute', %s, %s, 'RAIN_SHIELD'),
                    ('Seated Peak Travel', %s, %s, 'COMFORT_SEATS')
                ON CONFLICT DO NOTHING RETURNING route_id;
                """,
                (p1, p2, p1, p2),
            )
            routes = cur.fetchall()
            if routes:
                rid = routes[0][0]
                cur.execute(
                    """
                    INSERT INTO commuter_saved_route (user_id, route_id)
                    VALUES (1, %s) ON CONFLICT DO NOTHING;
                    """,
                    (rid,),
                )
                # Sample stops
                cur.execute("SELECT stop_code FROM transit_stop LIMIT 3;")
                sample_s = [r[0] for r in cur.fetchall()]
                for order, s_code in enumerate(sample_s, 1):
                    cur.execute(
                        """
                        INSERT INTO saved_route_stop (route_id, stop_code, stop_order, leg_mode)
                        VALUES (%s, %s, %s, 'BUS') ON CONFLICT DO NOTHING;
                        """,
                        (rid, s_code, order),
                    )

        # Sync verified 88 landmark/commercial postal codes into hdb_building for FK integrity
        catalog_file = ROOT_DIR / "data" / "verified_88_locations.json"
        if catalog_file.exists():
            with open(catalog_file) as f:
                landmarks = json.load(f)
            for lm in landmarks:
                p_code = str(lm.get("postal_code", "")).strip()
                lat = float(lm.get("latitude", 1.35))
                lon = float(lm.get("longitude", 103.82))
                label = str(lm.get("label", "Landmark")).split("(")[0].strip()[:95]
                if len(p_code) == 6 and 1.0 <= lat <= 1.5 and 103.0 <= lon <= 104.5:
                    cur.execute(
                        """
                        INSERT INTO hdb_building (postal_code, block_no, street_name, town, latitude, longitude, geom)
                        VALUES (%s, 'HUB', %s, 'SINGAPORE', %s, %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326))
                        ON CONFLICT (postal_code) DO NOTHING;
                        """,
                        (p_code, label, lat, lon, lon, lat),
                    )

        # Refresh materialized view mv_sheltered_access and update planner statistics
        cur.execute("REFRESH MATERIALIZED VIEW mv_sheltered_access;")
        cur.execute("ANALYZE;")

    conn.commit()
    print("  Inserted sample profiles, synced landmark postals, refreshed mv_sheltered_access, and ran ANALYZE.")

def main():
    print("=========================================================")
    print("  TRANSIQ — Ingestion & Spatial Preprocessing Engine   ")
    print("=========================================================")
    t_start = time.time()

    conn = get_pg_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "TRUNCATE saved_route_stop, commuter_saved_route, saved_route, commuter_profile, "
                "live_crowd_snapshot, historical_congestion_log, linkway_stop_access, "
                "transit_route_segment, transit_service, transit_stop, covered_linkway, hdb_building "
                "RESTART IDENTITY CASCADE;"
            )
        conn.commit()
        valid_stops = ingest_transit_stops(conn)
        ingest_transit_services(conn)
        ingest_transit_route_segments(conn, valid_stops)
        ingest_covered_linkways(conn)
        ingest_hdb_buildings(conn)
        compute_linkway_stop_access(conn)
        ingest_congestion_logs(conn)
        ingest_live_crowd_snapshots(conn)
        ingest_sample_profiles_and_routes(conn)
    finally:
        conn.close()

    print(f"\nAll ingestion and spatial calculations completed in {time.time()-t_start:.1f}s.")


if __name__ == "__main__":
    main()
