"""Generate TRANSIQ progress report matching G42 INF2003 template format exactly.

Template format extracted from G42 INF2003 Progress Report.pdf:
- Page: US Letter (612x792pt)
- Footer: Consolas 11pt "INF2003  Page X of 2" at y=38 from bottom
- Header: Calibri 12pt "SIT Restricted" centered at y=18 from top
- Cover title: Arial 20pt
- Cover subtitle: Arial-Bold 14pt
- Section headers: Calibri-Bold 12pt (underlined)
- Body: Calibri 12pt
- Margins: 1 inch (72pt) all sides
"""

from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch
from reportlab.lib.colors import HexColor, black
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_JUSTIFY
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, Image
)
import os

PAGE_W, PAGE_H = letter  # 612 x 792
MARGIN = 72  # 1 inch

# ── Styles ──
style_body = ParagraphStyle(
    "Body", fontName="Helvetica", fontSize=12, leading=15,
    alignment=TA_JUSTIFY, spaceAfter=4,
)

style_section = ParagraphStyle(
    "Section", fontName="Helvetica-Bold", fontSize=12, leading=14,
    alignment=TA_LEFT, spaceBefore=6, spaceAfter=2,
)

style_cover_title = ParagraphStyle(
    "CoverTitle", fontName="Helvetica", fontSize=20, leading=24,
    alignment=TA_CENTER, spaceAfter=16,
)

style_cover_sub = ParagraphStyle(
    "CoverSub", fontName="Helvetica-Bold", fontSize=14, leading=18,
    alignment=TA_CENTER, spaceAfter=12,
)

style_cover_info = ParagraphStyle(
    "CoverInfo", fontName="Helvetica", fontSize=12, leading=16,
    alignment=TA_CENTER, spaceAfter=8,
)

style_caption = ParagraphStyle(
    "Caption", fontName="Helvetica", fontSize=10, leading=12,
    alignment=TA_CENTER, spaceBefore=4,
)

# ── Header & Footer ──
def header_footer(canv, doc):
    canv.saveState()
    pg = canv.getPageNumber()
    # Header: "SIT Restricted" centered at y=18 from top (template y=18, we adjust for reportlab coords)
    # Template y=18 from top -> reportlab y = PAGE_H - 18 - 12(font) = 762
    canv.setFont("Helvetica", 12)
    canv.drawCentredString(PAGE_W / 2, PAGE_H - 30, "SIT Restricted")
    # Footer: "INF2003" left at x=72, "Page X of 2" right-aligned at x=474+
    # Template: INF2003 at x=72, "Page X of 2" at x=474 (right side)
    if pg <= 3:
        canv.setFont("Courier", 11)
        canv.drawString(MARGIN, 38, "INF2003")
        # "Page X of 2" right-aligned - template ends at x=540, "Page 1 of 2" is ~66pt wide
        page_text = f"Page {pg} of 2"
        canv.drawRightString(PAGE_W - MARGIN, 38, page_text)
    canv.restoreState()

# ── Build ──
output = os.path.join(os.path.dirname(__file__), "progress_report.pdf")
doc = SimpleDocTemplate(
    output, pagesize=letter,
    leftMargin=MARGIN, rightMargin=MARGIN, topMargin=MARGIN, bottomMargin=MARGIN,
    title="TRANSIQ Progress Report", author="G42",
)

story = []

# ═══ COVER PAGE ═══
story.append(Spacer(1, 100))
story.append(Paragraph("Project Proposal - Database Systems", style_cover_title))
story.append(Spacer(1, 20))
story.append(Paragraph("TRANSIQ: Sheltered Transit Router", style_cover_sub))
story.append(Spacer(1, 40))
story.append(Paragraph("<b>Team number:</b> G42", style_cover_info))
story.append(Spacer(1, 8))
story.append(Paragraph(
    "Student names: Joseph Poon (2501079), Zayne Nicholas Lee (2503844), "
    "Tan Yan Qi (2500030), Annie Goh (2503469), Ryan Ke (2501911)",
    style_cover_info))
story.append(Spacer(1, 20))
story.append(Paragraph("September 2026", style_cover_info))
story.append(PageBreak())

# ═══ CONTENT PAGE 1 ═══

# Application Description
story.append(Paragraph("<u>Application Description</u>", style_section))
story.append(Paragraph(
    "Current navigation platforms optimize strictly for shortest travel time, "
    "ignoring Singapore's tropical climate and urban density. Commuters get routed "
    "through 200-300m of unsheltered space to save 45 seconds, or squeezed onto "
    "crush-load trains when a direct seated bus exists. LTA built over 100km of "
    "covered linkways connecting HDB blocks to transit stops, yet no routing engine "
    "prioritizes them.", style_body))
story.append(Paragraph(
    "We are building a door-to-door, multi-modal routing engine that guides commuters "
    "from HDB void deck to destination lobby via covered linkways, live congestion-aware "
    "transit, and sheltered interchanges with minimal transfers. We support 3 commuter "
    "modes: <b>Rain &amp; Sun Shield</b> (maximize sheltered walking), <b>Comfort &amp; "
    "Seats</b> (avoid crush-load buses and crowded platforms), and <b>Least Transfers</b> "
    "(cap transfers, enforce barrier-free access). Our dual-database architecture uses "
    "<b>PostgreSQL + PostGIS</b> for relational infrastructure and <b>Neo4j</b> for "
    "graph-based multi-modal pathfinding.", style_body))

# System Architecture
story.append(Paragraph("<u>System Architecture</u>", style_section))
story.append(Paragraph(
    "A Python worker fetches data from LTA DataMall REST APIs (bus arrival, "
    "crowdedness, stops, routes, OD volume), Data.gov.sg static files (linkway "
    "Shapefile, HDB CSV, MRT exit GeoJSON), and OneMap API (HDB geocoding). "
    "PostgreSQL + PostGIS stores 12 relational tables (infrastructure, profiles, 7M+ "
    "congestion logs, live snapshots). Neo4j stores routing topology as a property "
    "graph (5 node types, 4 relationship types). A query layer issues SQL (recursive "
    "CTE, window functions, spatial buffers) and Cypher (variable-length traversal "
    "with multi-objective filtering), feeding results to a Streamlit demo interface.",
    style_body))
# Data
story.append(Paragraph("<u>Data</u>", style_section))
story.append(Paragraph(
    "We use <b>10 datasets</b>: 3 static downloads, 7 REST APIs (LTA DataMall "
    "AccountKey, OneMap bearer token).", style_body))

# Data table
data_rows = [
    ["#", "Dataset", "Type", "Records"],
    ["1", "Covered Linkway", "Static SHP", "10K+ segments"],
    ["2", "HDB Property Info", "Static CSV", "13,357 rows"],
    ["3", "OneMap Search API", "REST API", "Per query"],
    ["4", "Bus Arrival & Load", "REST API (live)", "Per stop"],
    ["5", "Station Crowd Density", "REST API (live)", "Per line"],
    ["6", "Bus Stops", "REST API", "~5,000 stops"],
    ["7", "Bus Routes", "REST API", "Full sequences"],
    ["8", "MRT/LRT Exits", "Static GeoJSON", "160+ stations"],
    ["9", "Passenger Volume OD (Train)", "REST API > CSV", "~907K/month"],
    ["10", "Passenger Volume OD (Bus)", "REST API > CSV", "~6.1M/month"],
]
data_tbl = Table(data_rows, colWidths=[0.4*inch, 2.4*inch, 1.6*inch, 1.4*inch])
data_tbl.setStyle(TableStyle([
    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
    ("FONTSIZE", (0, 0), (-1, -1), 9),
    ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
    ("LEADING", (0, 0), (-1, -1), 10),
    ("GRID", (0, 0), (-1, -1), 0.5, black),
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("TOPPADDING", (0, 0), (-1, -1), 2),
]))
story.append(data_tbl)
story.append(Paragraph(
    "Data sources: data.gov.sg, datamall.lta.gov.sg, onemap.gov.sg", style_body))
story.append(Paragraph(
    "Our schema has <b>12 BCNF-normalized tables</b> with 3 many-to-many junctions "
    "and 5 one-to-many FKs. Constraints: PKs, FKs with "
    "<font face='Courier'>ON DELETE CASCADE</font>, CHECK, UNIQUE, PostGIS GiST "
    "R-Tree. The Neo4j graph is a denormalized projection of the relational master "
    "data. (Full ERD in Appendix.)", style_body))

# Functionalities
story.append(Paragraph("<u>Functionalities and Implementation Plan</u>", style_section))
story.append(Paragraph(
    "<b>1. Relational (PostgreSQL + PostGIS):</b> CRUD for profiles and routes; "
    "spatial proximity queries; window-function congestion ranking; recursive CTE "
    "multi-hop pathfinding; 3 views.", style_body))
story.append(Paragraph(
    "<b>2. Non-relational (Neo4j):</b> Multi-objective Cypher traversal (shelter "
    "coverage, bus load, transfer count); dynamic edge weight updates; subgraph "
    "pruning.", style_body))
story.append(Paragraph(
    "<b>3. Benchmarking:</b> <font face='Courier'>hyperfine</font> across 3 "
    "experiments: multi-hop route latency, crowd update throughput, spatial "
    "proximity search (p50/p95/p99).", style_body))

# Timeline table
tl_rows = [
    ["Week", "Phase", "Key Deliverable"],
    ["2-3", "Formation & Data Eng", "Enrollment, API keys, fetch/clean 10 datasets"],
    ["4-5", "DB Modeling & Proposal", "Schema + DDL, Neo4j graph, submit report (Oct 4)"],
    ["6-9", "Core Logic & Ingestion", "SQL/Cypher queries, live crowd feed worker"],
    ["10-12", "Benchmark & Frontend", "hyperfine tests, Streamlit demo, integration"],
    ["13", "Final Submission", "Report, slides, video, source code (Nov 29)"],
]
tl_tbl = Table(tl_rows, colWidths=[0.8*inch, 2.2*inch, 3.1*inch])
tl_tbl.setStyle(TableStyle([
    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
    ("FONTSIZE", (0, 0), (-1, -1), 9),
    ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
    ("LEADING", (0, 0), (-1, -1), 10),
    ("GRID", (0, 0), (-1, -1), 0.5, black),
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("TOPPADDING", (0, 0), (-1, -1), 2),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
]))
story.append(tl_tbl)

# Team task assignment
team_rows = [
    ["Member", "Role", "Tasks"],
    ["Joseph Poon", "Data Engineering", "Dataset ingestion, OneMap geocoding, data cleaning"],
    ["Zayne Lee", "Relational DB", "PostgreSQL schema, DDL, SQL queries, views"],
    ["Tan Yan Qi", "NoSQL DB", "Neo4j graph model, Cypher traversal, graph projection"],
    ["Annie Goh", "Benchmarking", "hyperfine experiments, performance comparison, docs"],
    ["Ryan Ke", "Frontend & Integration", "Streamlit demo, API layer, Docker, user manual"],
]
team_tbl = Table(team_rows, colWidths=[1.0*inch, 1.5*inch, 3.6*inch])
team_tbl.setStyle(TableStyle([
    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
    ("FONTSIZE", (0, 0), (-1, -1), 9),
    ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
    ("LEADING", (0, 0), (-1, -1), 10),
    ("GRID", (0, 0), (-1, -1), 0.5, black),
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("TOPPADDING", (0, 0), (-1, -1), 2),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
]))
story.append(team_tbl)
# Current Deliverables
story.append(Paragraph("<u>Current Deliverables</u>", style_section))
story.append(Paragraph(
    "We verified all 10 data sources (3 static, 7 API), designed 12 BCNF tables "
    "with ERD, 3 views, and 6 SQL patterns. We modeled the Neo4j graph (5 labels, "
    "4 relationship types) and planned a 3-experiment benchmarking suite. The "
    "dual-DB architecture is justified: relational DB as system of record, graph "
    "DB as query-optimized projection.", style_body))

# ═══ APPENDIX ═══
story.append(PageBreak())
story.append(Paragraph("<u>Appendix</u>", style_section))
story.append(Spacer(1, 8))

arch_img = Image(os.path.join(os.path.dirname(__file__), "..", "diagrams", "architecture.png"))
arch_img._restrictSize(5.5 * inch, 3.5 * inch)
story.append(arch_img)
story.append(Paragraph("Figure 1: System architecture (ingestion to PostgreSQL + Neo4j to Streamlit)", style_caption))
story.append(Spacer(1, 12))

er_img = Image(os.path.join(os.path.dirname(__file__), "..", "diagrams", "er_diagram.png"))
er_img._restrictSize(5.5 * inch, 3.5 * inch)
story.append(er_img)
story.append(Paragraph("Figure 2: ER Diagram (12 tables, 3 M:N, 5 1:N relationships)", style_caption))

doc.build(story, onFirstPage=header_footer, onLaterPages=header_footer)
print(f"PDF generated: {output}")
