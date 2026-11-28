// Uniqueness constraints (3 Node Labels: :Building, :BusStop, :MRTExit)
CREATE CONSTRAINT unique_building_postal IF NOT EXISTS
FOR (b:Building) REQUIRE b.postal_code IS UNIQUE;

CREATE CONSTRAINT unique_bus_stop IF NOT EXISTS
FOR (b:BusStop) REQUIRE b.code IS UNIQUE;

CREATE CONSTRAINT unique_mrt_exit IF NOT EXISTS
FOR (m:MRTExit) REQUIRE m.id IS UNIQUE;

// Indexes for name and station code lookups
CREATE INDEX idx_bus_stop_name IF NOT EXISTS
FOR (b:BusStop) ON (b.name);

CREATE INDEX idx_mrt_exit_station IF NOT EXISTS
FOR (m:MRTExit) ON (m.station_code);
