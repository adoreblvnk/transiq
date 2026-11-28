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

function addBlock(slide, { x, y, w, h, title, titleSize = 15, titleColor = C.text1, body, metric, metricSize = 28, metricColor = C.accent1, name = 'block' }) {
  let curY = y + 0.08;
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
    curY += 0.54;
  }
  if (title) {
    slide.addText(title, {
      x: x + 0.22,
      y: curY,
      w: w - 0.44,
      h: 0.32,
      fontSize: titleSize,
      bold: true,
      color: titleColor,
      margin: 0,
      isTextBox: true,
      objectName: `${name}-title`
    });
    curY += 0.34;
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

// Slide 1: Cover (No scope labels beneath names)
{
  const s = pres.addSlide({ masterName: 'COVER_LAYOUT', sectionTitle: SEC_1 });
  s.addText(
    [
      { text: 'TRANSIQ: ', options: { color: C.text1 } },
      { text: 'Sheltered Transit', options: { italic: true, color: C.accent1 } },
      { text: ' Routing', options: { color: C.text1 } }
    ],
    { placeholder: 'title' }
  );
  s.addText('Relational & Non-Relational Database Systems for Multi-Modal Transit', {
    x: 0.65, y: 2.4, w: 8.7, h: 0.4, fontSize: 17, color: C.text2, margin: 0, isTextBox: true, objectName: 'cover-sub'
  });

  const roster = [
    ['Annie Goh', '2503469'],
    ['Tan Yan Qi', '2500030'],
    ['Zayne Nicholas Lee', '2503844'],
    ['Ryan Ke', '2501911'],
    ['Joseph Poon', '2501079']
  ];
  roster.forEach(([name, id], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const rx = 0.81 + col * 2.95;
    const ry = 3.25 + row * 0.47;
    s.addText(`${name} (${id})`, { x: rx, y: ry, w: 2.43, h: 0.24, fontSize: 12.5, bold: true, color: C.text1, margin: 0, isTextBox: true });
  });

  addSpeakerFooter(s, 'Annie Goh');
  s.addNotes('Hello everyone, we are Team G42, presenting TRANSIQ, our relational and non-relational database application for sheltered transit routing in Singapore. I am Annie Goh, covering our application motivation and real-world datasets. Tan Yan Qi will walk through our conceptual ER diagram, BCNF schema refinement, and property graph model. Zayne Nicholas Lee, Ryan Ke, and Joseph Poon will then demonstrate our application live alongside our SQL queries, NoSQL graph traversal, query optimization, and transaction concurrency proofs.');
}

// Slide 2: Application Motivation & Dual-DBMS Scope
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_1 });
  s.addText(
    [
      { text: 'Application Motivation & ', options: { color: C.text1 } },
      { text: 'Dual-DBMS', options: { italic: true, color: C.accent1 } },
      { text: ' Scope', options: { color: C.text1 } }
    ],
    { placeholder: 'title' }
  );

  addBlock(s, {
    x: 0.6, y: 1.2, w: 2.75, h: 3.6,
    metric: '3 Factors',
    metricColor: C.accent1,
    title: 'Routing Objectives',
    body: 'Balances covered walkway shelter (100 km+), vehicle seat load (SEA, SDA, LSD), and transfer count.',
    name: 'mot-1'
  });
  addBlock(s, {
    x: 3.62, y: 1.2, w: 2.75, h: 3.6,
    metric: 'RDBMS',
    metricColor: C.accent2,
    title: 'Relational Database',
    body: 'Enforces BCNF schema refinement, ACID transactions, integrity constraints, and 2D spatial joins.',
    name: 'mot-2'
  });
  addBlock(s, {
    x: 6.65, y: 1.2, w: 2.75, h: 3.6,
    metric: 'NoSQL',
    metricColor: C.accent3,
    title: 'Graph Database',
    body: 'Models stops and buildings as nodes and traverses 1 to 45 transit hops via local adjacency links.',
    name: 'mot-3'
  });

  addSpeakerFooter(s, 'Annie Goh');
}

// Slide 3: Real-World Datasets & Data Cleaning
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_1 });
  s.addText(
    [
      { text: 'Real-World Datasets & ', options: { color: C.text1 } },
      { text: 'Data Cleaning', options: { italic: true, color: C.accent1 } }
    ],
    { placeholder: 'title' }
  );

  const tableRows = [
    [
      { text: 'DOMAIN', options: { bold: true, fontSize: 9.5, color: C.text2 } },
      { text: 'DATASET SOURCE', options: { bold: true, fontSize: 9.5, color: C.text2 } },
      { text: 'TUPLES LOADED', options: { bold: true, fontSize: 9.5, color: C.text2, align: 'right' } }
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
    valign: 'middle'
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
}

// ============================================================================
// SECTION 2: TAN YAN QI — DIAGRAMS & SCHEMAS (Slides 4-8)
// ============================================================================
const SEC_2 = '2. Diagrams & Schemas (Tan Yan Qi)';
pres.addSection({ title: SEC_2 });

// Slide 4: System Architecture
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_2 });
  s.addText(
    [
      { text: 'Dual-DBMS', options: { italic: true, color: C.accent1 } },
      { text: ' System Architecture', options: { color: C.text1 } }
    ],
    { placeholder: 'title' }
  );

  addExactImage(s, path.join(DIAG, 'architecture.png'), 1440, 240, 0.6, 1.15, 8.8, 1.6, 'img-arch');

  addBlock(s, {
    x: 0.6, y: 2.84, w: 2.75, h: 1.75,
    title: 'Relational Storage Tier',
    titleColor: C.accent1,
    body: 'Master tables, BCNF constraints, views, and 2D spatial join pre-computation.',
    name: 'arch-1'
  });
  addBlock(s, {
    x: 3.62, y: 2.84, w: 2.75, h: 1.75,
    title: 'Graph Projection Tier',
    titleColor: C.accent2,
    body: 'Projects foreign keys and spatial buffers into nodes and relationships.',
    name: 'arch-2'
  });
  addBlock(s, {
    x: 6.65, y: 2.84, w: 2.75, h: 1.75,
    title: 'Application & Pool Tier',
    titleColor: C.accent3,
    body: 'Connection pools serving DML transactions, analytical views, and routing.',
    name: 'arch-3'
  });

  addSpeakerFooter(s, 'Tan Yan Qi');
}

// Slide 5: Entity-Relationship (ER) Diagram
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_2 });
  s.addText(
    [
      { text: 'Conceptual Design: ', options: { color: C.text1 } },
      { text: 'Entity-Relationship', options: { italic: true, color: C.accent1 } },
      { text: ' Diagram', options: { color: C.text1 } }
    ],
    { placeholder: 'title' }
  );

  addExactImage(s, path.join(DIAG, 'er_diagram.png'), 1286, 567, 0.6, 1.05, 8.8, 3.95, 'img-er');
  addSpeakerFooter(s, 'Tan Yan Qi');
}

// Slide 6: Database Refinement & BCNF Normalization
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_2 });
  s.addText(
    [
      { text: 'Schema Refinement & ', options: { color: C.text1 } },
      { text: 'BCNF', options: { italic: true, color: C.accent1 } },
      { text: ' Normalization', options: { color: C.text1 } }
    ],
    { placeholder: 'title' }
  );

  addBlock(s, {
    x: 0.6, y: 1.2, w: 2.75, h: 3.6,
    title: 'Eliminating Redundancy',
    titleColor: C.accent1,
    body: 'In transit_route_segment (service_no, direction, stop_sequence), service_no -> operator, mode is a partial dependency that repeats operator data across 40+ stops.',
    name: 'bcnf-1'
  });
  addBlock(s, {
    x: 3.62, y: 1.2, w: 2.75, h: 3.6,
    title: 'BCNF Decomposition',
    titleColor: C.accent2,
    body: 'Decomposing transit_service (service_no PK) ensures every functional dependency X -> Y across all 12 relations has a superkey determinant X.',
    name: 'bcnf-2'
  });
  addBlock(s, {
    x: 6.65, y: 1.2, w: 2.75, h: 3.6,
    title: 'Integrity Constraints',
    titleColor: C.accent3,
    body: 'Enforces entity integrity (PK), referential integrity (7 1:N FKs & 3 M:N tables with ON DELETE CASCADE), and domain CHECK constraints.',
    name: 'bcnf-3'
  });

  addSpeakerFooter(s, 'Tan Yan Qi');
}

// Slide 7: Property Graph Data Model
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_2 });
  s.addText(
    [
      { text: 'NoSQL ', options: { color: C.text1 } },
      { text: 'Property Graph', options: { italic: true, color: C.accent1 } },
      { text: ' Data Model', options: { color: C.text1 } }
    ],
    { placeholder: 'title' }
  );

  addExactImage(s, path.join(DIAG, 'neo4j_graph_model.png'), 996, 490, 0.6, 1.05, 8.8, 3.95, 'img-neo4j');
  addSpeakerFooter(s, 'Tan Yan Qi');
}

// Slide 8: Dual-Database Synchronisation Sequence
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_2 });
  s.addText(
    [
      { text: 'Dual-Database ', options: { color: C.text1 } },
      { text: 'Synchronisation', options: { italic: true, color: C.accent1 } },
      { text: ' Sequence', options: { color: C.text1 } }
    ],
    { placeholder: 'title' }
  );

  addExactImage(s, path.join(DIAG, 'dual_db_sync.png'), 1253, 713, 0.6, 1.05, 8.8, 3.95, 'img-sync');
  addSpeakerFooter(s, 'Tan Yan Qi');
}

// ============================================================================
// SECTION 3: ZAYNE NICHOLAS LEE — WEB APP DEMO & SQL (Slides 9-10)
// ============================================================================
const SEC_3 = '3. Web App Demo & SQL (Zayne Nicholas Lee)';
pres.addSection({ title: SEC_3 });

// Slide 9: Relational DML, Views & Access Control
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_3 });
  s.addText(
    [
      { text: 'Relational CRUD, Views & ', options: { color: C.text1 } },
      { text: 'Access Control', options: { italic: true, color: C.accent1 } }
    ],
    { placeholder: 'title' }
  );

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
    titleSize: 12,
    body: 'mv_sheltered_access pre-computes 91,328 spatial join rows (16.9 ms vs 132.8 ms); v_peak_congestion ranks hourly stop volume.',
    name: 'crud-3'
  });

  addSpeakerFooter(s, 'Zayne Nicholas Lee');
}

// Slide 10: Complex SQL Queries
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_3 });
  s.addText(
    [
      { text: 'Complex ', options: { color: C.text1 } },
      { text: 'SQL', options: { italic: true, color: C.accent1 } },
      { text: ' Formulations', options: { color: C.text1 } }
    ],
    { placeholder: 'title' }
  );

  const sqlPatterns = [
    ['Nested Subquery', 'NOT EXISTS correlated anti-join\nFinds unsheltered stops in 8.03 ms', C.accent1],
    ['Aggregation', 'GROUP BY & HAVING\nFilters peak stops with AVG(crowd) >= 5', C.accent2],
    ['Set Operation', 'INTERSECT\nFinds linkways serving Bus & MRT', C.accent3],
    ['Recursive Query', 'WITH RECURSIVE CTE\nMulti-hop baseline with cycle check', C.accent1],
    ['Window Functions', 'AVG() OVER & DENSE_RANK()\n3-hour rolling congestion average', C.accent2],
    ['Spatial Join', 'R-Tree ST_DWithin (50 m)\nNearest covered linkway search', C.accent3]
  ];

  sqlPatterns.forEach(([title, body, tCol], idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    addBlock(s, {
      x: 0.6 + col * 3.02,
      y: 1.2 + row * 1.54,
      w: 2.76,
      h: 1.4,
      title,
      titleColor: tCol,
      body,
      name: `sql-pat-${idx}`
    });
  });

  addSpeakerFooter(s, 'Zayne Nicholas Lee');
}

// ============================================================================
// SECTION 4: RYAN KE — NOSQL GRAPH & TRAVERSAL (Slides 11-12)
// ============================================================================
const SEC_4 = '4. NoSQL Graph & Traversal (Ryan Ke)';
pres.addSection({ title: SEC_4 });

// Slide 11: Relational vs Graph Data Model & Denormalization
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_4 });
  s.addText(
    [
      { text: 'Relational to Graph Mapping & ', options: { color: C.text1 } },
      { text: 'Denormalization', options: { italic: true, color: C.accent1 } }
    ],
    { placeholder: 'title' }
  );

  addBlock(s, {
    x: 0.6, y: 1.2, w: 2.75, h: 3.6,
    metric: '16,496 Nodes',
    metricColor: C.accent1,
    title: 'Node Labels & Tree Index',
    titleSize: 14,
    body: 'Maps entity tables to :HDBBlock, :CommercialBuilding (shared :Building label), :BusStop, and :MRTExit with O(log N) Range indexes.',
    name: 'nosql-1'
  });
  addBlock(s, {
    x: 3.62, y: 1.2, w: 2.75, h: 3.6,
    metric: '185,164 Edges',
    metricSize: 24,
    metricColor: C.accent2,
    title: 'Denormalized Walk Links',
    titleSize: 14,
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
}

// Slide 12: Graph Traversal & Multi-Objective Scoring
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_4 });
  s.addText(
    [
      { text: 'Multi-Objective ', options: { color: C.text1 } },
      { text: 'Graph Traversal', options: { italic: true, color: C.accent1 } }
    ],
    { placeholder: 'title' }
  );

  addBlock(s, {
    x: 0.6, y: 1.1, w: 8.8, h: 1.0,
    title: 'Path Cost Function Across 5 Commuter Modes',
    body: 'Score(p)  =  Transit_Time(p)  +  w_walk * Unsheltered_Dist(p)  +  w_crowd * LSD_Legs(p)  +  w_transfer * Service_Transfers(p)',
    name: 'cypher-formula'
  });

  addBlock(s, {
    x: 0.6, y: 2.14, w: 2.75, h: 2.4,
    metric: '2 DB Hits',
    metricColor: C.accent1,
    title: 'Index Seek + Local Steps',
    titleSize: 14,
    body: 'Seeks origin and destination via :Building(postal_code) index, then expands adjacent node pointers.',
    name: 'trav-1'
  });
  addBlock(s, {
    x: 3.62, y: 2.14, w: 2.75, h: 2.4,
    metric: 'NULL-Safe',
    metricColor: C.accent2,
    title: '3-Valued Logic Guard',
    body: 'Checks edge type before r.live_load <> LSD so walk edges (where live_load is NULL) are retained.',
    name: 'trav-2'
  });
  addBlock(s, {
    x: 6.65, y: 2.14, w: 2.75, h: 2.4,
    metric: 'reduce()',
    metricColor: C.accent3,
    title: 'In-Query Transfer Count',
    body: 'Tracks service_no changes along the path so multi-stop single-bus rides incur 0 transfer penalty.',
    name: 'trav-3'
  });

  addSpeakerFooter(s, 'Ryan Ke');
}

// ============================================================================
// SECTION 5: JOSEPH POON — PERFORMANCE & CONCURRENCY (Slides 13-14)
// ============================================================================
const SEC_5 = '5. Performance & Concurrency (Joseph Poon)';
pres.addSection({ title: SEC_5 });

// Slide 13: Query Optimization & Indexing Benchmarks
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_5 });
  s.addText(
    [
      { text: 'Query Optimization & ', options: { color: C.text1 } },
      { text: 'Indexing', options: { italic: true, color: C.accent1 } },
      { text: ' Benchmarks', options: { color: C.text1 } }
    ],
    { placeholder: 'title' }
  );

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
      { text: 'QUERY TASK', options: { bold: true, fontSize: 9.5, color: C.text2 } },
      { text: 'OPTIMIZER PLAN & PAGE HITS', options: { bold: true, fontSize: 9.5, color: C.text2 } },
      { text: 'SPEEDUP', options: { bold: true, fontSize: 8, color: C.text2, align: 'right' } }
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
    valign: 'middle'
  });

  addSpeakerFooter(s, 'Joseph Poon');
}

// Slide 14: SQL vs NoSQL Comparison & Transaction Control
{
  const s = pres.addSlide({ masterName: 'CONTENT_LAYOUT', sectionTitle: SEC_5 });
  s.addText(
    [
      { text: 'SQL vs NoSQL & ', options: { color: C.text1 } },
      { text: 'Transaction Control', options: { italic: true, color: C.accent1 } }
    ],
    { placeholder: 'title' }
  );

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
    x: 5.15, y: 1.2, w: 2.05, h: 1.65,
    metric: '52.09x',
    metricColor: C.accent1,
    title: 'Connection Pool',
    body: '81.3 vs 4,235 ms',
    name: 'proof-1'
  });
  addBlock(s, {
    x: 7.35, y: 1.2, w: 2.05, h: 1.65,
    metric: '0 ms Wait',
    metricSize: 24,
    metricColor: C.accent2,
    title: 'Concurrency Locks',
    titleSize: 12,
    body: 'CONCURRENTLY view',
    name: 'proof-2'
  });
  addBlock(s, {
    x: 5.15, y: 2.87, w: 2.05, h: 1.65,
    metric: '2.93x',
    metricColor: C.accent3,
    title: 'WAL Durability',
    body: '101k vs 34.5k ops/s',
    name: 'proof-3'
  });
  addBlock(s, {
    x: 7.35, y: 2.87, w: 2.05, h: 1.65,
    metric: '50 / 50',
    metricColor: C.accent4,
    title: 'Injection Defense',
    titleSize: 14,
    body: 'Bind variables (0.42 ms)',
    name: 'proof-4'
  });

  addSpeakerFooter(s, 'Joseph Poon');
}

await pres.writeFile({ fileName: OUT_PPTX });
await applyTheme(OUT_PPTX, THEME);
console.log('Successfully generated and themed 14-slide lecture-grounded deck:', OUT_PPTX);
