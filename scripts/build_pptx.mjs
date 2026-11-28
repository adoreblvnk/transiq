import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire('/tmp/tahta/package.json');
const pptxgen = require('/tmp/tahta/node_modules/pptxgenjs');
const { applyTheme } = require('/Users/adoreblvnk/.agents/skills/pptx/scripts/apply_theme.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIAG = path.join(ROOT, 'diagrams');
const OUT_PPTX = path.join(ROOT, 'report', 'G42_PresentationSlides.pptx');

const THEME = {
  name: 'Tahta Minimal Urbanist',
  headFontFace: 'Urbanist',
  bodyFontFace: 'Urbanist',
  colors: {
    dk1: '0A0A0A',
    lt1: 'FFFFFF',
    dk2: '52525B',
    lt2: 'F4F4F5',
    accent1: '0F6738',
    accent2: '1D4ED8',
    accent3: 'D97706',
    accent4: 'DC2626',
    accent5: '18181B',
    accent6: 'E4E4E7',
    hlink: '0F6738',
    folHlink: '52525B'
  }
};

const pres = new pptxgen();
pres.layout = 'LAYOUT_16x9'; // 10.0" x 5.625"
pres.author = 'Team G42 (INF2003 Database Systems)';
pres.company = 'Singapore Institute of Technology';
pres.subject = 'TRANSIQ: Sheltered Transit Routing';
pres.title = 'TRANSIQ: INF2003 Group G42 Final Presentation';
pres.theme = {
  headFontFace: THEME.headFontFace,
  bodyFontFace: THEME.bodyFontFace
};

const C = pres.SchemeColor;

pres.defineSlideMaster({
  title: 'COVER_LAYOUT',
  background: { color: C.background1 },
  objects: [
    {
      placeholder: {
        options: {
          name: 'title',
          type: 'title',
          x: 0.65,
          y: 1.25,
          w: 8.7,
          h: 1.05,
          bold: true,
          fontSize: 38,
          color: C.text1,
          align: 'left',
          valign: 'top',
          margin: 0
        },
        text: 'Slide Title'
      }
    }
  ]
});

pres.defineSlideMaster({
  title: 'CONTENT_LAYOUT',
  background: { color: C.background1 },
  objects: [
    {
      placeholder: {
        options: {
          name: 'title',
          type: 'title',
          x: 0.6,
          y: 0.38,
          w: 8.8,
          h: 0.48,
          bold: true,
          fontSize: 24,
          color: C.text1,
          align: 'left',
          valign: 'top',
          margin: 0
        },
        text: 'Slide Title'
      }
    }
  ],
  slideNumber: { x: 9.1, y: 5.2, w: 0.35, h: 0.25, fontSize: 10, color: C.text2 }
});

function addSpeakerFooter(slide, speakerName) {
  slide.addText(speakerName, {
    x: 0.6,
    y: 5.2,
    w: 4.5,
    h: 0.25,
    fontSize: 10,
    color: C.text2,
    margin: 0,
    isTextBox: true,
    objectName: 'speaker-footer'
  });
}

function addBlock(slide, { x, y, w, h, title, body, metric, metricSize = 28, metricColor = C.accent1, fill = C.background2, name = 'block' }) {
  if (fill) {
    slide.addShape(pres.ShapeType.rect, {
      x,
      y,
      w,
      h,
      fill: { color: fill },
      objectName: `${name}-bg`
    });
  }
  let curY = y + 0.22;
  if (metric) {
    slide.addText(metric, {
      x: x + 0.22,
      y: curY,
      w: w - 0.44,
      h: 0.54,
      fontSize: metricSize,
      bold: true,
      color: metricColor,
      margin: 0,
      isTextBox: true,
      objectName: `${name}-metric`
    });
    curY += 0.58;
  }
  if (title) {
    slide.addText(title, {
      x: x + 0.22,
      y: curY,
      w: w - 0.44,
      h: 0.32,
      fontSize: 15,
      bold: true,
      color: C.text1,
      margin: 0,
      isTextBox: true,
      objectName: `${name}-title`
    });
    curY += 0.36;
  }
  if (body) {
    slide.addText(body, {
      x: x + 0.22,
      y: curY,
      w: w - 0.44,
      h: Math.max(0.25, h - (curY - y) - 0.16),
      fontSize: 13,
      color: C.text2,
      valign: 'top',
      margin: 0,
      isTextBox: true,
      objectName: `${name}-body`
    });
  }
}

// Helper that preserves exact native pixel aspect ratio (zero X or Y stretch)
function addExactImage(slide, filePath, pxW, pxH, boxX, boxY, maxW, maxH, name) {
  const aspect = pxW / pxH;
  let w = maxW;
  let h = w / aspect;
  if (h > maxH) {
    h = maxH;
    w = h * aspect;
  }
  const x = boxX + (maxW - w) / 2;
  const y = boxY + (maxH - h) / 2;
  slide.addImage({
    path: filePath,
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    w: Number(w.toFixed(4)),
    h: Number(h.toFixed(4)),
    objectName: name
  });
}

// ============================================================================
// SECTION 1: ANNIE GOH — INTRO & DATA (Slides 1-3)
// ============================================================================
const SEC_1 = '1. Intro & Data (Annie Goh)';
pres.addSection({ title: SEC_1 });

// Slide 1: Cover (Focused on INF2003 Relational & Non-Relational DBMS Scope)
{
  const s = pres.addSlide({ masterName: 'COVER_LAYOUT', sectionTitle: SEC_1 });
  s.addText('TRANSIQ: Sheltered Transit Routing', { placeholder: 'title' });
  s.addText('Relational & Non-Relational Database Systems for Multi-Modal Transit', {
    x: 0.65, y: 2.4, w: 8.7, h: 0.4, fontSize: 17, color: C.text2, margin: 0, isTextBox: true, objectName: 'cover-sub'
  });

  const roster = [
    ['Annie Goh', '2503469', 'Application Scope & Datasets'],
    ['Tan Yan Qi', '2500030', 'ER Model, BCNF & Graph Schema'],
    ['Zayne Nicholas Lee', '2503844', 'Relational CRUD Demo & SQL'],
    ['Ryan Ke', '2501911', 'NoSQL Graph Demo & Traversal'],
    ['Joseph Poon', '2501079', 'Query Optimization & Transactions']
  ];
  roster.forEach(([name, id, focus], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const rx = 0.65 + col * 2.95;
    const ry = 3.25 + row * 0.82;
    s.addShape(pres.ShapeType.rect, { x: rx, y: ry, w: 2.75, h: 0.66, fill: { color: C.background2 }, objectName: `roster-${i}` });
    s.addText(`${name} (${id})`, { x: rx + 0.16, y: ry + 0.1, w: 2.43, h: 0.24, fontSize: 12.5, bold: true, color: C.text1, margin: 0, isTextBox: true });
    s.addText(focus, { x: rx + 0.16, y: ry + 0.36, w: 2.43, h: 0.22, fontSize: 11, color: C.accent1, bold: true, margin: 0, isTextBox: true });
  });

  addSpeakerFooter(s, 'Annie Goh');
  s.addNotes('Hello everyone, we are Team G42, presenting TRANSIQ, our relational and non-relational database application for sheltered transit routing in Singapore. I am Annie Goh, covering our application motivation and real-world datasets. Tan Yan Qi will walk through our conceptual ER diagram, BCNF schema refinement, and property graph model. Zayne Nicholas Lee, Ryan Ke, and Joseph Poon will then demonstrate our application live alongside our SQL queries, NoSQL graph traversal, query optimization, and transaction concurrency proofs.');
}

// Slide 2: Application Motivation & Dual-DBMS Scope
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_1 });
  s.addText('Application Motivation & Dual-DBMS Scope', { placeholder: 'title' });

  addBlock(s, {
    x: 0.6, y: 1.15, w: 2.75, h: 3.7,
    metric: '3 Factors',
    metricColor: C.accent1,
    title: 'Routing Objectives',
    body: 'Balances covered walkway shelter (100 km+), vehicle seat load (SEA, SDA, LSD), and transfer count.',
    name: 'mot-1'
  });
  addBlock(s, {
    x: 3.62, y: 1.15, w: 2.75, h: 3.7,
    metric: 'RDBMS',
    metricColor: C.accent2,
    title: 'Relational Database',
    body: 'Enforces BCNF schema refinement, ACID transactions, integrity constraints, and 2D spatial joins.',
    name: 'mot-2'
  });
  addBlock(s, {
    x: 6.65, y: 1.15, w: 2.75, h: 3.7,
    metric: 'NoSQL',
    metricColor: C.accent3,
    title: 'Graph Database',
    body: 'Models stops and buildings as nodes and traverses 1 to 45 transit hops via local adjacency links.',
    name: 'mot-3'
  });

  addSpeakerFooter(s, 'Annie Goh');
  s.addNotes('Existing transit routers optimize travel duration alone, ignoring heavy rain and crowded trains. TRANSIQ optimizes across 3 factors: covered walkway shelter, vehicle seat load, and transfers. To achieve both data consistency and fast pathfinding, we combine a relational DBMS for BCNF normalization, ACID transactions, and spatial joins with a NoSQL graph DBMS for multi-hop path traversal.');
}

// Slide 3: Real-World Datasets & Data Cleaning
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_1 });
  s.addText('Real-World Datasets & Data Cleaning', { placeholder: 'title' });

  const tableRows = [
    [
      { text: 'Domain', options: { bold: true, fill: { color: C.accent5 }, color: C.background1 } },
      { text: 'Dataset Source', options: { bold: true, fill: { color: C.accent5 }, color: C.background1 } },
      { text: 'Tuples Loaded', options: { bold: true, fill: { color: C.accent5 }, color: C.background1, align: 'right' } }
    ],
    ['Covered Linkways', 'LTA Walk2Ride Shapefile', { text: '7,183 polygons', options: { align: 'right', bold: true } }],
    ['Buildings & Postals', 'Data.gov.sg & OneMap', { text: '4,768 HDBs / 141,726 postals', options: { align: 'right', bold: true } }],
    ['Transit Network', 'LTA & Data.gov.sg', { text: '11,654 stops / 19,894 segments', options: { align: 'right', bold: true } }],
    ['Crowding Telemetry', 'LTA DataMall', { text: '990,590 hourly / 11,654 live', options: { align: 'right', bold: true } }]
  ];

  s.addTable(tableRows, {
    x: 0.6,
    y: 1.2,
    w: 5.55,
    colW: [1.75, 1.85, 1.95],
    rowH: [0.46, 0.58, 0.58, 0.58, 0.58],
    fontSize: 12,
    color: C.text1,
    valign: 'middle',
    border: { type: 'none' },
    fill: { color: C.background2 }
  });

  addBlock(s, {
    x: 6.4, y: 1.2, w: 3.0, h: 2.78,
    metric: '38 / 445',
    metricColor: C.accent4,
    title: 'Coordinate Sanitization',
    body: 'Corrected 38 MRT exits with placeholder (1.35, 103.82) via OneMap API before spatial joins.',
    name: 'sanitize-block'
  });

  addSpeakerFooter(s, 'Annie Goh');
  s.addNotes('We collected 10 real-world Singapore government datasets across 4 domains: 7,183 covered linkway polygons, 4,768 HDB blocks and 141,726 OneMap postals, 11,654 transit stops and 19,894 route segments, and 990,590 hourly congestion logs. During requirement and data analysis, we found 38 out of 445 MRT exits had placeholder coordinates (1.35, 103.82) inside the central nature reserve and restored their true coordinates via OneMap before loading.');
}

// ============================================================================
// SECTION 2: TAN YAN QI — DIAGRAMS & SCHEMAS (Slides 4-8)
// ============================================================================
const SEC_2 = '2. Diagrams & Schemas (Tan Yan Qi)';
pres.addSection({ title: SEC_2 });

// Slide 4: System Architecture (1440 x 240 px -> exact 6.000 aspect ratio)
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_2 });
  s.addText('Dual-DBMS System Architecture', { placeholder: 'title' });

  addExactImage(s, path.join(DIAG, 'architecture.png'), 1440, 240, 0.6, 1.15, 8.8, 1.6, 'img-arch');

  addBlock(s, {
    x: 0.6, y: 3.05, w: 2.75, h: 1.75,
    title: 'Relational Storage Tier',
    body: 'Master tables, BCNF constraints, views, and 2D spatial join pre-computation.',
    name: 'arch-1'
  });
  addBlock(s, {
    x: 3.62, y: 3.05, w: 2.75, h: 1.75,
    title: 'Graph Projection Tier',
    body: 'Projects foreign keys and spatial buffers into nodes and relationships.',
    name: 'arch-2'
  });
  addBlock(s, {
    x: 6.65, y: 3.05, w: 2.75, h: 1.75,
    title: 'Application & Pool Tier',
    body: 'Connection pools serving DML transactions, analytical views, and routing.',
    name: 'arch-3'
  });

  addSpeakerFooter(s, 'Tan Yan Qi');
  s.addNotes('Thank you, Annie. Slide 4 shows our 3-tier system architecture at its native aspect ratio. The relational tier stores our master tables and pre-computes spatial walkway joins; the synchronisation pipeline projects that connectivity into the graph tier; and the FastAPI application tier queries both databases through persistent connection pools.');
}

// Slide 5: Entity-Relationship (ER) Diagram (1286 x 567 px -> exact 2.2681 aspect ratio)
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_2 });
  s.addText('Conceptual Design: Entity-Relationship Diagram', { placeholder: 'title' });

  addExactImage(s, path.join(DIAG, 'er_diagram.png'), 1286, 567, 0.6, 1.05, 8.8, 3.95, 'img-er');

  addSpeakerFooter(s, 'Tan Yan Qi');
  s.addNotes('Slide 5 shows our complete Entity-Relationship diagram across all 12 relations, including entity attributes, data types, primary and foreign keys, 7 1:N relationships, and 3 M:N associative junction tables (linkway_stop_access, commuter_saved_route, and saved_route_stop).');
}

// Slide 6: Database Refinement & BCNF Normalization
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_2 });
  s.addText('Schema Refinement & BCNF Normalization', { placeholder: 'title' });

  addBlock(s, {
    x: 0.6, y: 1.2, w: 2.75, h: 3.6,
    title: 'Eliminating Redundancy',
    body: 'In transit_route_segment (service_no, direction, stop_sequence), service_no -> operator, mode is a partial dependency that repeats operator data across 40+ stops.',
    name: 'bcnf-1'
  });
  addBlock(s, {
    x: 3.62, y: 1.2, w: 2.75, h: 3.6,
    title: 'BCNF Decomposition',
    body: 'Decomposing transit_service (service_no PK) ensures every functional dependency X -> Y across all 12 relations has a superkey determinant X.',
    name: 'bcnf-2'
  });
  addBlock(s, {
    x: 6.65, y: 1.2, w: 2.75, h: 3.6,
    title: 'Integrity Constraints',
    body: 'Enforces entity integrity (PK), referential integrity (7 1:N FKs & 3 M:N tables with ON DELETE CASCADE), and domain CHECK constraints.',
    name: 'bcnf-3'
  });

  addSpeakerFooter(s, 'Tan Yan Qi');
  s.addNotes('Following our Week 4 Database Refinement lecture, Slide 6 explains how we eliminated update, insertion, and deletion anomalies. Storing operator and mode inside transit_route_segment creates a partial functional dependency on service_no. Decomposing transit_service ensures every determinant across all 12 relations is a superkey in strict Boyce-Codd Normal Form, backed by cascading foreign keys and domain CHECK constraints.');
}

// Slide 7: Property Graph Data Model (996 x 490 px -> exact 2.0327 aspect ratio)
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_2 });
  s.addText('NoSQL Property Graph Data Model', { placeholder: 'title' });

  addExactImage(s, path.join(DIAG, 'neo4j_graph_model.png'), 996, 490, 0.6, 1.05, 8.8, 3.95, 'img-neo4j');

  addSpeakerFooter(s, 'Tan Yan Qi');
  s.addNotes('Slide 7 shows our Neo4j property graph schema with 4 node labels (:HDBBlock, :CommercialBuilding, :BusStop, :MRTExit) and 4 relationship types (:SHELTERED_WALK, :UNSHELTERED_WALK, :TRANSIT_RIDE, :STATION_TRANSFER) storing edge properties directly on relationships.');
}

// Slide 8: Dual-Database Synchronisation Sequence (1253 x 713 px -> exact 1.7574 aspect ratio)
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_2 });
  s.addText('Dual-Database Synchronisation Sequence', { placeholder: 'title' });

  addExactImage(s, path.join(DIAG, 'dual_db_sync.png'), 1253, 713, 0.6, 1.05, 8.8, 3.95, 'img-sync');

  addSpeakerFooter(s, 'Tan Yan Qi');
  s.addNotes('Slide 8 illustrates our synchronisation and runtime query sequence across 3 phases: Phase 1 pre-computes spatial walkway buffers in PostGIS and projects 16,496 nodes and 185,164 relationships into Neo4j via batched UNWIND; Phase 2 streams live crowd updates; and Phase 3 executes runtime pathfinding and relational CRUD. I now hand over to Zayne for our live web application demo.');
}

// ============================================================================
// SECTION 3: ZAYNE NICHOLAS LEE — WEB APP DEMO & SQL (Slides 9-10)
// ============================================================================
const SEC_3 = '3. Web App Demo & SQL (Zayne Nicholas Lee)';
pres.addSection({ title: SEC_3 });

// Slide 9: Relational DML, Views & Access Control (Live Demo)
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_3 });
  s.addText('Relational CRUD, Views & Access Control', { placeholder: 'title' });

  addBlock(s, {
    x: 0.6, y: 1.2, w: 2.75, h: 3.6,
    metric: '3 Tables',
    metricColor: C.accent1,
    title: 'ACID Route Transaction',
    body: 'REPEATABLE READ transaction inserts across saved_route, commuter_saved_route, and 21 stops in saved_route_stop with ON DELETE CASCADE.',
    name: 'crud-1'
  });
  addBlock(s, {
    x: 3.62, y: 1.2, w: 2.75, h: 3.6,
    metric: 'GRANT / REVOKE',
    metricSize: 20,
    metricColor: C.accent4,
    title: 'Access Control (RBAC)',
    body: 'transiq_guest role has SELECT privilege only; write attempts are rejected by the DBMS with SQLSTATE 42501 (HTTP 403).',
    name: 'crud-2'
  });
  addBlock(s, {
    x: 6.65, y: 1.2, w: 2.75, h: 3.6,
    metric: '7.84x Faster',
    metricColor: C.accent2,
    title: 'Materialized & Window Views',
    body: 'mv_sheltered_access pre-computes 91,328 spatial join rows (16.9 ms vs 132.8 ms); v_peak_congestion ranks hourly stop volume.',
    name: 'crud-3'
  });

  addSpeakerFooter(s, 'Zayne Nicholas Lee');
  s.addNotes('[LIVE DEMO SEGMENT 1: Demo CRUD modal (REPEATABLE READ 3-table save of 21 stops + ON DELETE CASCADE), transiq_guest RBAC (HTTP 403 / SQLSTATE 42501), and Congestion tab (mv_sheltered_access CONCURRENTLY refresh + v_peak_congestion) at http://localhost:8000] Slide 9 summarizes the 3 relational mechanisms demonstrated live: our 3-table ACID transaction under REPEATABLE READ, least-privilege GRANT/REVOKE role enforcement, and our materialized and analytical views.');
}

// Slide 10: Complex SQL Queries (DML & Relational Algebra)
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_3 });
  s.addText('Complex SQL Formulations', { placeholder: 'title' });

  const sqlPatterns = [
    ['Nested Subquery', 'NOT EXISTS correlated anti-join\nFinds unsheltered stops in 8.03 ms'],
    ['Aggregation', 'GROUP BY & HAVING\nFilters peak stops with AVG(crowd) >= 5'],
    ['Set Operation', 'INTERSECT\nFinds linkways serving Bus & MRT'],
    ['Recursive Query', 'WITH RECURSIVE CTE\nMulti-hop baseline with cycle check'],
    ['Window Functions', 'AVG() OVER & DENSE_RANK()\n3-hour rolling congestion average'],
    ['Spatial Join', 'R-Tree ST_DWithin (50 m)\nNearest covered linkway search']
  ];

  sqlPatterns.forEach(([title, body], idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    addBlock(s, {
      x: 0.6 + col * 3.02,
      y: 1.2 + row * 1.9,
      w: 2.76,
      h: 1.62,
      title,
      body,
      name: `sql-pat-${idx}`
    });
  });

  addSpeakerFooter(s, 'Zayne Nicholas Lee');
  s.addNotes('Slide 10 summarizes the 6 SQL query patterns we implemented based on our SQL lectures: (1) correlated NOT EXISTS nested subquery, (2) GROUP BY and HAVING aggregation over 990,590 rows, (3) INTERSECT set operation, (4) WITH RECURSIVE query with cycle detection, (5) Window Functions AVG() OVER and DENSE_RANK(), and (6) R-Tree ST_DWithin spatial join. I now pass the time to Ryan.');
}

// ============================================================================
// SECTION 4: RYAN KE — NOSQL GRAPH & TRAVERSAL (Slides 11-12)
// ============================================================================
const SEC_4 = '4. NoSQL Graph & Traversal (Ryan Ke)';
pres.addSection({ title: SEC_4 });

// Slide 11: Relational vs Graph Data Model & Denormalization
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_4 });
  s.addText('Relational to Graph Mapping & Denormalization', { placeholder: 'title' });

  addBlock(s, {
    x: 0.6, y: 1.2, w: 2.75, h: 3.6,
    metric: '16,496 Nodes',
    metricColor: C.accent1,
    title: 'Node Labels & Tree Index',
    body: 'Maps entity tables to :HDBBlock, :CommercialBuilding (shared :Building label), :BusStop, and :MRTExit with O(log N) Range indexes.',
    name: 'nosql-1'
  });
  addBlock(s, {
    x: 3.62, y: 1.2, w: 2.75, h: 3.6,
    metric: '185,164 Edges',
    metricSize: 24,
    metricColor: C.accent2,
    title: 'Denormalized Walk Links',
    body: 'Collapses the 3-table spatial join into direct [:SHELTERED_WALK] (72,542) and [:UNSHELTERED_WALK] (92,020) edges to halve hop depth.',
    name: 'nosql-2'
  });
  addBlock(s, {
    x: 6.65, y: 1.2, w: 2.75, h: 3.6,
    metric: '57.47x Faster',
    metricSize: 24,
    metricColor: C.accent3,
    title: 'Batched UNWIND Load',
    body: 'Streams 2,000 tuples per transaction (20.9 ms vs 1,203.1 ms per 500 nodes), building the full graph in 6.7 seconds.',
    name: 'nosql-3'
  });

  addSpeakerFooter(s, 'Ryan Ke');
  s.addNotes('Thank you, Zayne. Grounded in our Week 10 NoSQL lecture on denormalization and graph databases, Slide 11 shows how we map our relational tables into Neo4j: entity tuples become 16,496 labeled nodes backed by tree indexes, 3-table spatial walkway joins are denormalized into 164,562 direct walk relationships to halve traversal depth, and batched UNWIND transactions speed up graph construction by 57.47x.');
}

// Slide 12: Graph Traversal & Multi-Objective Scoring (Live Demo)
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_4 });
  s.addText('Multi-Objective Graph Traversal', { placeholder: 'title' });

  addBlock(s, {
    x: 0.6, y: 1.15, w: 8.8, h: 1.25,
    title: 'Path Cost Function Across 5 Commuter Modes',
    body: 'Score(p)  =  Transit_Time(p)  +  w_walk * Unsheltered_Dist(p)  +  w_crowd * LSD_Legs(p)  +  w_transfer * Service_Transfers(p)',
    name: 'cypher-formula'
  });

  addBlock(s, {
    x: 0.6, y: 2.65, w: 2.75, h: 2.25,
    metric: '2 DB Hits',
    metricColor: C.accent1,
    title: 'Index Seek + Local Steps',
    body: 'Seeks origin and destination via :Building(postal_code) index, then expands adjacent node pointers.',
    name: 'trav-1'
  });
  addBlock(s, {
    x: 3.62, y: 2.65, w: 2.75, h: 2.25,
    metric: 'NULL-Safe',
    metricColor: C.accent2,
    title: 'Three-Valued Logic Guard',
    body: 'Checks edge type before r.live_load <> LSD so walk edges (where live_load is NULL) are retained.',
    name: 'trav-2'
  });
  addBlock(s, {
    x: 6.65, y: 2.65, w: 2.75, h: 2.25,
    metric: 'reduce()',
    metricColor: C.accent3,
    title: 'In-Query Transfer Count',
    body: 'Tracks service_no changes along the path so multi-stop single-bus rides incur 0 transfer penalty.',
    name: 'trav-3'
  });

  addSpeakerFooter(s, 'Ryan Ke');
  s.addNotes('[LIVE DEMO SEGMENT 2: Demo the 5 routing modes (543287 to 149053) and Inspect Query Plan modal live on the Router tab] Slide 12 explains the graph traversal logic behind our live router demo: each candidate path is scored by combining transit time, unsheltered walk distance, crowded LSD legs, and service transfers, using an O(log N) index seek followed by local pointer steps, a three-valued NULL guard, and an in-query reduce() transfer counter. I now pass the time to Joseph.');
}

// ============================================================================
// SECTION 5: JOSEPH POON — PERFORMANCE & CONCURRENCY (Slides 13-14)
// ============================================================================
const SEC_5 = '5. Performance & Concurrency (Joseph Poon)';
pres.addSection({ title: SEC_5 });

// Slide 13: Query Optimization & Indexing Benchmarks
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_5 });
  s.addText('Query Optimization & Indexing Benchmarks', { placeholder: 'title' });

  s.addChart(
    pres.ChartType.bar,
    [
      {
        name: 'Baseline (ms)',
        labels: ['P1: Subquery', 'P2: Set Op', 'P3: Window', 'P4: Spatial', 'P5: 8-Hop Route'],
        values: [14.33, 4.24, 1.90, 94.87, 219.60]
      },
      {
        name: 'Optimized (ms)',
        labels: ['P1: Subquery', 'P2: Set Op', 'P3: Window', 'P4: Spatial', 'P5: 8-Hop Route'],
        values: [8.03, 4.03, 0.46, 0.20, 22.18]
      }
    ],
    {
      x: 0.6,
      y: 1.15,
      w: 4.35,
      h: 3.75,
      barDir: 'bar',
      barGrouping: 'clustered',
      chartColors: ['DC2626', '0F6738'],
      showTitle: true,
      title: 'Execution Latency in ms (Lower is Faster)',
      titleFontFace: '+mj-lt',
      titleFontSize: 11,
      titleColor: '0A0A0A',
      showLegend: true,
      legendPos: 'b',
      legendFontFace: '+mn-lt',
      legendFontSize: 9.5,
      legendColor: '52525B',
      catAxisLabelFontFace: '+mn-lt',
      catAxisLabelFontSize: 9.5,
      catAxisLabelColor: '0A0A0A',
      valAxisLabelFontFace: '+mn-lt',
      valAxisLabelFontSize: 9,
      valAxisLabelColor: '52525B',
      valGridLine: { color: 'E4E4E7', size: 0.5 },
      catGridLine: { style: 'none' },
      showValue: true,
      dataLabelPosition: 'outEnd',
      dataLabelFontFace: '+mn-lt',
      dataLabelFontSize: 8.5,
      dataLabelColor: '0A0A0A'
    }
  );

  const benchRows = [
    [
      { text: 'Query Task', options: { bold: true, fill: { color: C.accent5 }, color: C.background1 } },
      { text: 'Optimizer Plan & Page Hits', options: { bold: true, fill: { color: C.accent5 }, color: C.background1 } },
      { text: 'Speedup', options: { bold: true, fill: { color: C.accent5 }, color: C.background1, align: 'right' } }
    ],
    ['Unsheltered Stops', 'Hash Anti Join vs NOT IN (324 vs 1,600 hits)', { text: '1.78x', options: { align: 'right', bold: true, color: C.accent1 } }],
    ['Sheltered Hubs', '1-Pass INNER JOIN vs INTERSECT (142 vs 295 hits)', { text: '1.05x', options: { align: 'right', bold: true, color: C.accent1 } }],
    ['Peak Congestion', 'B+ Tree WindowAgg vs SubPlan (84 vs 3,840 hits)', { text: '4.15x', options: { align: 'right', bold: true, color: C.accent1 } }],
    ['Linkway 150m', 'R-Tree Index vs Heap Scan (12 vs 1,842 hits)', { text: '481.56x', options: { align: 'right', bold: true, color: C.accent1 } }],
    ['8-Hop Routing', 'Graph Traversal vs SQL CTE (18 DB vs 4,120 hits)', { text: '9.90x', options: { align: 'right', bold: true, color: C.accent1 } }]
  ];

  s.addTable(benchRows, {
    x: 5.1,
    y: 1.2,
    w: 4.3,
    colW: [1.35, 2.2, 0.75],
    rowH: [0.46, 0.62, 0.62, 0.62, 0.62, 0.62],
    fontSize: 10,
    color: C.text1,
    valign: 'middle',
    border: { type: 'none' },
    fill: { color: C.background2 }
  });

  addSpeakerFooter(s, 'Joseph Poon');
  s.addNotes('[LIVE DEMO SEGMENT 3: Show Pair 4 / Pair 5 EXPLAIN (ANALYZE, BUFFERS) modal and run the live WAL benchmark in the Benchmarks tab, then present Slides 13-14] Grounded in our Week 5 Query Optimization and Week 8 Indexing lectures, Slide 13 compares execution plans and data page buffer hits across 5 query pairs: Hash Anti Join (1.78x), 1-pass INNER JOIN (-52% page hits), sorted B+ Tree WindowAgg (4.15x), R-Tree spatial index pruning 7,171 of 7,183 heap polygons (481.56x), and Neo4j pointer traversal over recursive SQL joins (9.90x).');
}

// Slide 14: SQL vs NoSQL Comparison & Transaction Control
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_5 });
  s.addText('SQL vs NoSQL & Transaction Control', { placeholder: 'title' });

  s.addChart(
    pres.ChartType.bar,
    [
      {
        name: 'Relational DBMS (ms)',
        labels: ['1..4 Hops', '1..8+ Hops', '1,000 Writes', 'Spatial p50'],
        values: [11.36, 219.60, 79.90, 1.13]
      },
      {
        name: 'Graph DBMS (ms)',
        labels: ['1..4 Hops', '1..8+ Hops', '1,000 Writes', 'Spatial p50'],
        values: [26.89, 22.18, 124.30, 17.90]
      }
    ],
    {
      x: 0.6,
      y: 1.15,
      w: 4.35,
      h: 3.75,
      barDir: 'col',
      barGrouping: 'clustered',
      chartColors: ['1D4ED8', '0F6738'],
      showTitle: true,
      title: 'Relational vs Graph Latency in ms',
      titleFontFace: '+mj-lt',
      titleFontSize: 11,
      titleColor: '0A0A0A',
      showLegend: true,
      legendPos: 'b',
      legendFontFace: '+mn-lt',
      legendFontSize: 9.5,
      legendColor: '52525B',
      catAxisLabelFontFace: '+mn-lt',
      catAxisLabelFontSize: 9.5,
      catAxisLabelColor: '0A0A0A',
      valAxisLabelFontFace: '+mn-lt',
      valAxisLabelFontSize: 9,
      valAxisLabelColor: '52525B',
      valGridLine: { color: 'E4E4E7', size: 0.5 },
      catGridLine: { style: 'none' },
      showValue: true,
      dataLabelPosition: 'outEnd',
      dataLabelFontFace: '+mn-lt',
      dataLabelFontSize: 8.5,
      dataLabelColor: '0A0A0A'
    }
  );

  addBlock(s, {
    x: 5.15, y: 1.15, w: 2.05, h: 1.78,
    metric: '52.09x',
    metricColor: C.accent1,
    title: 'Connection Pool',
    body: '81.3 vs 4,235 ms',
    name: 'proof-1'
  });
  addBlock(s, {
    x: 7.35, y: 1.15, w: 2.05, h: 1.78,
    metric: '0 ms Wait',
    metricSize: 24,
    metricColor: C.accent2,
    title: 'Concurrency Locks',
    body: 'CONCURRENTLY view',
    name: 'proof-2'
  });
  addBlock(s, {
    x: 5.15, y: 3.12, w: 2.05, h: 1.78,
    metric: '2.93x',
    metricColor: C.accent3,
    title: 'WAL Durability',
    body: '101k vs 34.5k ops/s',
    name: 'proof-3'
  });
  addBlock(s, {
    x: 7.35, y: 3.12, w: 2.05, h: 1.78,
    metric: '50 / 50',
    metricColor: C.accent4,
    title: 'Injection Defense',
    body: 'Bind variables (0.42 ms)',
    name: 'proof-4'
  });

  addSpeakerFooter(s, 'Joseph Poon');
  s.addNotes('Finally, Slide 14 compares Relational vs Graph workloads and summarizes our Week 9 Transaction & Concurrency proofs: our RDBMS wins shallow 1..4 hops (11.36 ms), 1,000-row batch updates (1.56x), and 2D spatial queries (15.84x), while our Graph DBMS wins deep 1..8+ hop traversal (9.90x). Under concurrency, connection pooling gives 52.09x faster reads, CONCURRENTLY view refresh avoids blocking AccessExclusiveLock waits (0 ms vs 326 ms), async WAL commits reach 101k ops/s (2.93x), and parameterized bind variables prevent SQL injection. Thank you!');
}

await pres.writeFile({ fileName: OUT_PPTX });
await applyTheme(OUT_PPTX, THEME);
console.log('Successfully generated and themed 14-slide lecture-grounded deck:', OUT_PPTX);
