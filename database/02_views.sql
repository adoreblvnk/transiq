-- Materialized View 1: Sheltered Walkway Access around HDBs (Materialized O(1) Reads)
DROP VIEW IF EXISTS v_sheltered_access CASCADE;
DROP MATERIALIZED VIEW IF EXISTS mv_sheltered_access CASCADE;

CREATE MATERIALIZED VIEW mv_sheltered_access AS
SELECT
    h.postal_code, h.block_no, h.town,
    l.linkway_id, l.is_barrier_free, l.roof_condition,
    lsa.walk_distance_m, lsa.is_sheltered,
    ts.stop_code
FROM hdb_building h
JOIN transit_stop ts ON ST_DWithin(h.geom, ts.geom, 0.0045)
JOIN linkway_stop_access lsa ON lsa.stop_code = ts.stop_code
JOIN covered_linkway l ON l.linkway_id = lsa.linkway_id;

CREATE UNIQUE INDEX idx_mv_sheltered_access_pk
    ON mv_sheltered_access (postal_code, stop_code, linkway_id);

-- Refresh routine using CONCURRENTLY to avoid blocking read queries
CREATE OR REPLACE FUNCTION refresh_sheltered_access()
RETURNS VOID AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY mv_sheltered_access;
END;
$$ LANGUAGE plpgsql;

-- Dynamic view wrapper for API backwards compatibility
CREATE OR REPLACE VIEW v_sheltered_access AS
SELECT postal_code, block_no, town, linkway_id, is_barrier_free, roof_condition, walk_distance_m, is_sheltered
FROM mv_sheltered_access;
-- View 2: Peak Hour Congestion with Window Functions
CREATE OR REPLACE VIEW v_peak_congestion AS
WITH hourly_agg AS (
    SELECT
        stop_code,
        hour_of_day,
        ROUND(AVG(commuter_volume))::int AS commuter_volume,
        ROUND(AVG(crowd_index))::int AS crowd_index
    FROM historical_congestion_log
    WHERE day_type = 'WEEKDAY' AND hour_of_day BETWEEN 7 AND 9
    GROUP BY stop_code, hour_of_day
)
SELECT
    stop_code,
    hour_of_day,
    commuter_volume,
    crowd_index,
    AVG(commuter_volume) OVER (
        PARTITION BY stop_code ORDER BY hour_of_day
        ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING
    ) AS rolling_3hr_avg,
    DENSE_RANK() OVER (
        PARTITION BY hour_of_day ORDER BY commuter_volume DESC
    ) AS congestion_rank
FROM hourly_agg;

-- View 3: Saved Comfort Routes & Stops
CREATE OR REPLACE VIEW v_comfort_routes AS
SELECT
    sr.route_id, sr.route_name, srs.stop_code, srs.leg_mode,
    srs.stop_order, ts.stop_name
FROM saved_route sr
JOIN saved_route_stop srs ON sr.route_id = srs.route_id
JOIN transit_stop ts ON srs.stop_code = ts.stop_code
WHERE sr.preferred_mode = 'COMFORT_SEATS'
ORDER BY sr.route_id, srs.stop_order;

-- Ensure RBAC SELECT/CRUD privileges cover all views and tables
GRANT USAGE ON SCHEMA public TO transiq_guest, transiq_admin;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO transiq_guest;
REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public FROM transiq_guest;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO transiq_admin;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO transiq_admin;
GRANT transiq_guest, transiq_admin TO transiq;
