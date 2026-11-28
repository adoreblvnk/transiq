#!/usr/bin/env python3
"""
TRANSIQ raw dataset downloader.

Populates data/raw/ with the complete source datasets consumed by ingest_lta.py:

  bus_stops.json         LTA DataMall BusStops (all pages)
  bus_services.json      LTA DataMall BusServices (all pages)
  bus_routes.json        LTA DataMall BusRoutes (all pages)
  hdb_property_info.csv  Data.gov.sg HDB Property Information (all blocks)
  mrt_exits.geojson      Data.gov.sg LTA MRT Station Exit (GeoJSON)
  CoveredLinkWay.zip     LTA DataMall static Covered Linkway shapefile (latest quarter)
  buildings.json         OneMap geocodes (postal code + coordinates) for every HDB block,
                         matched from a OneMap address dump, with live OneMap search for newer blocks

Credentials are read from .env:
  LTA_ACCOUNT_KEY                  LTA DataMall API key
  ONEMAP_EMAIL, ONEMAP_PASSWORD    OneMap account used to obtain a search token

Existing files are kept unless --force is passed. OneMap geocoding is cached in
buildings.partial.jsonl so an interrupted run resumes where it stopped.

Usage:
  uv run scripts/fetch_raw_data.py
  uv run scripts/fetch_raw_data.py --force --only bus_routes buildings
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import os
import re
import sys
import threading
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

import httpx
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")

LTA_BASE = "https://datamall2.mytransport.sg/ltaodataservice"
LTA_PAGE_SIZE = 500
LTA_STATIC_PAGE = "https://datamall.lta.gov.sg/content/datamall/en/static-data.html"
LTA_STATIC_HOST = "https://datamall.lta.gov.sg"

DATAGOV_API = "https://api-open.data.gov.sg/v1/public/api/datasets"
HDB_PROPERTY_DATASET = "d_17f5382f26140b1fdae0ba2ef6239d2f"
MRT_EXITS_DATASET = "d_b39d3a0871985372d7e1637193335da5"

# OneMap address dump (141,726 buildings scraped from OneMap search, pinned commit) used to
# geocode most blocks in one download. Blocks built after the dump fall back to live OneMap search.
ONEMAP_DUMP_URL = (
    "https://raw.githubusercontent.com/xkjyeah/singapore-postal-codes/"
    "7730c57d77c851b51fddbf2a259cf5564f42997a/buildings.json"
)
ONEMAP_TOKEN_URL = "https://www.onemap.gov.sg/api/auth/post/getToken"
ONEMAP_SEARCH_URL = "https://www.onemap.gov.sg/api/common/elastic/search"
ONEMAP_MAX_PER_MIN = 240  # OneMap allows 250 requests per minute
ONEMAP_WORKERS = 8

TIMEOUT = httpx.Timeout(60.0, connect=15.0)


def log(msg: str) -> None:
    print(msg, flush=True)


def require_env(*names: str) -> Dict[str, str]:
    values = {n: os.getenv(n, "").strip() for n in names}
    missing = [n for n, v in values.items() if not v or v.startswith("your_")]
    if missing:
        sys.exit(f"Missing credentials in .env: {', '.join(missing)} (see .env.example)")
    return values


def write_atomic(path: Path, data: bytes) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


def write_json(path: Path, obj: Any) -> None:
    write_atomic(path, json.dumps(obj, ensure_ascii=False).encode("utf-8"))


def with_retries(fn: Callable[[], Any], what: str, attempts: int = 6, base_delay: float = 3.0) -> Any:
    for i in range(1, attempts + 1):
        try:
            return fn()
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
            if i == attempts:
                raise RuntimeError(f"{what} failed after {attempts} attempts: {exc}") from exc
            delay = base_delay * i
            log(f"  {what}: {exc.__class__.__name__}: {exc}. Retrying in {delay:.0f}s")
            time.sleep(delay)


# LTA DataMall dynamic APIs

def fetch_lta_paginated(client: httpx.Client, endpoint: str) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    skip = 0
    while True:
        def get_page() -> List[Dict[str, Any]]:
            r = client.get(f"{LTA_BASE}/{endpoint}", params={"$skip": skip})
            r.raise_for_status()
            return r.json()["value"]

        page = with_retries(get_page, f"{endpoint} skip={skip}")
        if not page:
            break
        rows.extend(page)
        skip += LTA_PAGE_SIZE
        if skip % 5000 == 0:
            log(f"  {endpoint}: {len(rows)} rows so far")
    return rows


def fetch_lta_bus(out_dir: Path, name: str, endpoint: str) -> None:
    key = require_env("LTA_ACCOUNT_KEY")["LTA_ACCOUNT_KEY"]
    headers = {"AccountKey": key, "accept": "application/json"}
    with httpx.Client(headers=headers, timeout=TIMEOUT) as client:
        rows = fetch_lta_paginated(client, endpoint)
    if not rows:
        raise RuntimeError(f"{endpoint} returned no rows; check LTA_ACCOUNT_KEY")
    write_json(out_dir / name, rows)
    log(f"  Saved {len(rows)} rows to {name}")


# Data.gov.sg

def fetch_datagov_file(client: httpx.Client, dataset_id: str) -> bytes:
    def resolve_url() -> str:
        r = client.get(f"{DATAGOV_API}/{dataset_id}/poll-download")
        r.raise_for_status()
        data = r.json().get("data") or {}
        url = data.get("url")
        if not url:
            # Not yet generated or rate limited: trigger generation, then retry the poll.
            client.get(f"{DATAGOV_API}/{dataset_id}/initiate-download")
            raise ValueError(f"download URL not ready ({r.json().get('errorMsg') or data.get('status')})")
        return url

    url = with_retries(resolve_url, f"data.gov.sg {dataset_id}", attempts=8)

    def download() -> bytes:
        r = client.get(url)
        r.raise_for_status()
        return r.content

    return with_retries(download, f"download {dataset_id}")


def fetch_hdb_property_info(out_dir: Path) -> None:
    with httpx.Client(timeout=TIMEOUT, follow_redirects=True) as client:
        body = fetch_datagov_file(client, HDB_PROPERTY_DATASET)
    rows = list(csv.DictReader(body.decode("utf-8-sig").splitlines()))
    for col in ("blk_no", "street", "bldg_contract_town"):
        if rows and col not in rows[0]:
            raise RuntimeError(f"HDB Property Information is missing column '{col}'")
    write_atomic(out_dir / "hdb_property_info.csv", body)
    log(f"  Saved {len(rows)} HDB blocks to hdb_property_info.csv")


def fetch_mrt_exits(out_dir: Path) -> None:
    with httpx.Client(timeout=TIMEOUT, follow_redirects=True) as client:
        body = fetch_datagov_file(client, MRT_EXITS_DATASET)
    features = json.loads(body).get("features", [])
    if not features or "STATION_NA" not in features[0].get("properties", {}):
        raise RuntimeError("MRT exit GeoJSON has an unexpected format (missing STATION_NA)")
    write_atomic(out_dir / "mrt_exits.geojson", body)
    log(f"  Saved {len(features)} MRT exits to mrt_exits.geojson")


# LTA DataMall static Covered Linkway shapefile

def fetch_covered_linkway(out_dir: Path) -> None:
    with httpx.Client(timeout=TIMEOUT, follow_redirects=True) as client:
        def find_link() -> str:
            r = client.get(LTA_STATIC_PAGE)
            r.raise_for_status()
            links = re.findall(r'href="([^"]*CoveredLinkWay[^"]*\.zip)"', r.text, re.IGNORECASE)
            if not links:
                raise ValueError("Covered Linkway link not found on the LTA static data page")
            return links[0]

        link = with_retries(find_link, "LTA static data page")
        url = link if link.startswith("http") else LTA_STATIC_HOST + link

        def download() -> bytes:
            r = client.get(url)
            r.raise_for_status()
            if not r.content.startswith(b"PK"):
                raise ValueError("response is not a zip archive")
            return r.content

        body = with_retries(download, "Covered Linkway download")
    write_atomic(out_dir / "CoveredLinkWay.zip", body)
    log(f"  Saved {url.rsplit('/', 1)[-1]} ({len(body) / 1e6:.1f} MB) as CoveredLinkWay.zip")


# OneMap geocoding of every HDB block

class RateLimiter:
    def __init__(self, per_minute: int) -> None:
        self.interval = 60.0 / per_minute
        self.lock = threading.Lock()
        self.next_at = time.monotonic()

    def wait(self) -> None:
        with self.lock:
            now = time.monotonic()
            if self.next_at < now:
                self.next_at = now
            delay = self.next_at - now
            self.next_at += self.interval
        if delay > 0:
            time.sleep(delay)


def onemap_token() -> str:
    creds = require_env("ONEMAP_EMAIL", "ONEMAP_PASSWORD")

    def get() -> str:
        r = httpx.post(
            ONEMAP_TOKEN_URL,
            json={"email": creds["ONEMAP_EMAIL"], "password": creds["ONEMAP_PASSWORD"]},
            timeout=TIMEOUT,
        )
        r.raise_for_status()
        return r.json()["access_token"]

    return with_retries(get, "OneMap token", attempts=3)


def pick_onemap_result(results: List[Dict[str, Any]], blk: str, street: str) -> Optional[Dict[str, Any]]:
    """Choose the OneMap result for this exact block, matching block number and road name."""
    from scripts.ingest_lta import norm_street

    blk_n, street_n = norm_street(blk), norm_street(street)
    candidates = [
        r for r in results
        if norm_street(str(r.get("BLK_NO", ""))) == blk_n
        and str(r.get("POSTAL", "")).isdigit() and len(str(r.get("POSTAL", ""))) == 6
    ]
    for r in candidates:
        if norm_street(str(r.get("ROAD_NAME", ""))) == street_n:
            return r
    # Abbreviations the normaliser does not expand (e.g. "GDNS", "HTS") still share the leading words.
    street_head = street_n.split()[:2]
    for r in candidates:
        if norm_street(str(r.get("ROAD_NAME", ""))).split()[:2] == street_head:
            return r
    return None


def to_building(hit: Dict[str, Any], blk: str, street: str) -> Dict[str, Any]:
    return {
        "POSTAL": str(hit["POSTAL"]),
        "BLK_NO": str(hit["BLK_NO"]),
        "ROAD_NAME": str(hit["ROAD_NAME"]),
        "LATITUDE": float(hit["LATITUDE"]),
        "LONGITUDE": float(hit["LONGITUDE"]),
        # Source keys from hdb_property_info.csv so ingest_lta.py joins without re-matching names.
        "HDB_BLK_NO": blk,
        "HDB_STREET": street,
    }


def match_from_dump(blocks: List[Tuple[str, str]]) -> Dict[Tuple[str, str], Dict[str, Any]]:
    from scripts.ingest_lta import norm_street

    log("  Downloading OneMap address dump (57 MB)")

    def download() -> List[Dict[str, Any]]:
        r = httpx.get(ONEMAP_DUMP_URL, timeout=TIMEOUT, follow_redirects=True)
        r.raise_for_status()
        return r.json()

    by_blk: Dict[str, List[Dict[str, Any]]] = {}
    for rec in with_retries(download, "OneMap address dump"):
        by_blk.setdefault(norm_street(str(rec.get("BLK_NO", ""))), []).append(rec)

    matched = {}
    for blk, street in blocks:
        hit = pick_onemap_result(by_blk.get(norm_street(blk), []), blk, street)
        if hit:
            matched[(blk, street)] = to_building(hit, blk, street)
    return matched


def fetch_buildings(out_dir: Path) -> None:
    hdb_file = out_dir / "hdb_property_info.csv"
    if not hdb_file.exists():
        raise RuntimeError("hdb_property_info.csv is required before geocoding buildings")

    with open(hdb_file, encoding="utf-8-sig") as f:
        blocks = sorted({(r["blk_no"].strip(), r["street"].strip()) for r in csv.DictReader(f)})

    cache_file = out_dir / "buildings.partial.jsonl"
    done: Dict[Tuple[str, str], Optional[Dict[str, Any]]] = {}
    if cache_file.exists():
        with open(cache_file, encoding="utf-8") as f:
            for line in f:
                rec = json.loads(line)
                done[(rec["blk_no"], rec["street"])] = rec["result"]

    todo = [b for b in blocks if b not in done]
    if todo:
        done.update(match_from_dump(todo))
        todo = [b for b in blocks if b not in done]
    eta_min = len(todo) / ONEMAP_MAX_PER_MIN
    log(f"  {len(blocks)} HDB blocks, {len(blocks) - len(todo)} matched from dump or cache, "
        f"{len(todo)} to geocode via OneMap (~{eta_min:.0f} min)")

    if todo:
        token = onemap_token()
        limiter = RateLimiter(ONEMAP_MAX_PER_MIN)
        write_lock = threading.Lock()
        client = httpx.Client(headers={"Authorization": token}, timeout=TIMEOUT)

        def geocode(blk: str, street: str) -> Optional[Dict[str, Any]]:
            def search() -> List[Dict[str, Any]]:
                limiter.wait()
                r = client.get(
                    ONEMAP_SEARCH_URL,
                    params={"searchVal": f"{blk} {street}", "returnGeom": "Y",
                            "getAddrDetails": "Y", "pageNum": 1},
                )
                if r.status_code == 429:
                    raise httpx.HTTPStatusError("rate limited", request=r.request, response=r)
                r.raise_for_status()
                return r.json().get("results", [])

            hit = pick_onemap_result(with_retries(search, f"OneMap {blk} {street}", base_delay=10.0), blk, street)
            return to_building(hit, blk, street) if hit else None

        with open(cache_file, "a", encoding="utf-8") as cache, \
                ThreadPoolExecutor(max_workers=ONEMAP_WORKERS) as pool:
            futures = {pool.submit(geocode, blk, street): (blk, street) for blk, street in todo}
            for i, fut in enumerate(as_completed(futures), 1):
                blk, street = futures[fut]
                result = fut.result()
                done[(blk, street)] = result
                with write_lock:
                    cache.write(json.dumps({"blk_no": blk, "street": street, "result": result}) + "\n")
                    cache.flush()
                if i % 500 == 0 or i == len(todo):
                    log(f"  Geocoded {i}/{len(todo)}")
        client.close()

    buildings = [r for r in done.values() if r is not None]
    missed = sorted(f"{b[0]} {b[1]}" for b, r in done.items() if r is None)
    write_json(out_dir / "buildings.json", buildings)
    log(f"  Saved {len(buildings)} geocoded buildings to buildings.json ({len(missed)} blocks without a OneMap match)")
    if missed:
        log(f"  Unmatched examples: {', '.join(missed[:10])}")
    cache_file.unlink(missing_ok=True)


def fetch_lta_pv(out_dir: Path, filename: str, endpoint: str) -> None:
    key = require_env("LTA_ACCOUNT_KEY")["LTA_ACCOUNT_KEY"]
    headers = {"AccountKey": key, "accept": "application/json"}
    with httpx.Client(headers=headers, timeout=TIMEOUT, follow_redirects=True) as client:
        def get_link() -> str:
            r = client.get(f"{LTA_BASE}/{endpoint}")
            r.raise_for_status()
            val = r.json().get("value") or []
            if not val or "Link" not in val[0]:
                raise ValueError(f"{endpoint} returned no download Link")
            return val[0]["Link"]

        link = with_retries(get_link, endpoint)
        zbytes = with_retries(lambda: client.get(link).content, f"{endpoint} zip")
    with zipfile.ZipFile(io.BytesIO(zbytes)) as zf:
        csv_name = next(n for n in zf.namelist() if n.lower().endswith(".csv"))
        csv_bytes = zf.read(csv_name)
    write_atomic(out_dir / filename, csv_bytes)
    row_cnt = csv_bytes.count(b"\n") - 1
    log(f"  Saved {row_cnt} rows from {csv_name} to {filename}")


def fetch_live_crowd(out_dir: Path) -> None:
    key = require_env("LTA_ACCOUNT_KEY")["LTA_ACCOUNT_KEY"]
    headers = {"AccountKey": key, "accept": "application/json"}
    stops_file = out_dir / "bus_stops.json"
    if not stops_file.exists():
        raise RuntimeError("bus_stops.json is required before fetching live_crowd.json")
    bus_stops = [str(s["BusStopCode"]).strip() for s in json.loads(stops_file.read_text())]

    records: List[Dict[str, Optional[str]]] = []
    pcd_map = {"l": "SEA", "m": "SDA", "h": "LSD"}
    train_lines = ["EWL", "NSL", "NEL", "CCL", "DTL", "TEL", "BPL", "SLRT", "PLRT"]

    with httpx.Client(headers=headers, timeout=TIMEOUT) as client:
        for line in train_lines:
            try:
                r = client.get(f"{LTA_BASE}/PCDRealTime", params={"TrainLine": line})
                if r.status_code == 200:
                    for item in r.json().get("value", []):
                        stn = str(item.get("Station", "")).strip()
                        lvl = pcd_map.get(str(item.get("CrowdLevel", "l")).lower(), "SEA")
                        if stn:
                            records.append({"stop_code": stn, "service_no": line, "load_level": lvl})
            except httpx.HTTPError:
                pass

        def fetch_stop_arrival(stop_code: str) -> List[Dict[str, Optional[str]]]:
            try:
                r = client.get(f"{LTA_BASE}/v3/BusArrival", params={"BusStopCode": stop_code})
                if r.status_code != 200:
                    return []
                svcs = r.json().get("Services") or []
                out: List[Dict[str, Optional[str]]] = []
                for svc in svcs:
                    s_no = str(svc.get("ServiceNo", "")).strip()
                    load = str((svc.get("NextBus") or {}).get("Load", "")).strip()
                    if load in ("SEA", "SDA", "LSD"):
                        out.append({"stop_code": stop_code, "service_no": s_no or None, "load_level": load})
                return out
            except httpx.HTTPError:
                return []

        with ThreadPoolExecutor(max_workers=32) as pool:
            futures = {pool.submit(fetch_stop_arrival, c): c for c in bus_stops}
            for i, fut in enumerate(as_completed(futures), 1):
                records.extend(fut.result())
                if i % 1000 == 0 or i == len(bus_stops):
                    log(f"  Polled v3/BusArrival for {i}/{len(bus_stops)} bus stops ({len(records)} live crowd records)")

    write_json(out_dir / "live_crowd.json", records)
    log(f"  Saved {len(records)} live crowd records to live_crowd.json")


STEPS: Dict[str, Tuple[str, Callable[[Path], None]]] = {
    "bus_stops": ("bus_stops.json", lambda d: fetch_lta_bus(d, "bus_stops.json", "BusStops")),
    "bus_services": ("bus_services.json", lambda d: fetch_lta_bus(d, "bus_services.json", "BusServices")),
    "bus_routes": ("bus_routes.json", lambda d: fetch_lta_bus(d, "bus_routes.json", "BusRoutes")),
    "hdb_property_info": ("hdb_property_info.csv", fetch_hdb_property_info),
    "mrt_exits": ("mrt_exits.geojson", fetch_mrt_exits),
    "covered_linkway": ("CoveredLinkWay.zip", fetch_covered_linkway),
    "buildings": ("buildings.json", fetch_buildings),
    "pv_bus": ("pv_bus.csv", lambda d: fetch_lta_pv(d, "pv_bus.csv", "PV/Bus")),
    "pv_train": ("pv_train.csv", lambda d: fetch_lta_pv(d, "pv_train.csv", "PV/Train")),
    "live_crowd": ("live_crowd.json", fetch_live_crowd),
}


def main() -> None:
    parser = argparse.ArgumentParser(description="Download the complete TRANSIQ source datasets into data/raw/")
    parser.add_argument("--out-dir", type=Path, default=ROOT_DIR / "data" / "raw")
    parser.add_argument("--force", action="store_true", help="re-download files that already exist")
    parser.add_argument("--only", nargs="+", choices=list(STEPS), help="run only these steps")
    args = parser.parse_args()

    sys.path.insert(0, str(ROOT_DIR))
    out_dir: Path = args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)

    t0 = time.time()
    for step in args.only or list(STEPS):
        filename, fn = STEPS[step]
        target = out_dir / filename
        if target.exists() and not args.force:
            log(f"[{step}] {filename} exists, skipping (use --force to refresh)")
            continue
        log(f"[{step}] Fetching {filename}")
        fn(out_dir)

    log(f"Raw datasets ready in {out_dir} ({time.time() - t0:.0f}s)")


if __name__ == "__main__":
    main()
