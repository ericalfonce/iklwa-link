import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import cytoscape, { Core } from "cytoscape";
import {
  Activity,
  Archive,
  Boxes,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Command,
  Database,
  Download,
  FileSearch,
  FileUp,
  Filter,
  GitBranch,
  Grid3X3,
  History,
  Layers3,
  Lock,
  Maximize2,
  MoreHorizontal,
  Network,
  PanelLeftClose,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Table2,
  Target,
  TerminalSquare,
  Upload,
  Waypoints,
  X,
  Zap,
} from "lucide-react";
type E = {
  id: string;
  type: string;
  value: string;
  properties: Record<string, unknown>;
};
type R = {
  id: string;
  source_id: string;
  target_id: string;
  type: string;
  origin: string;
};
type V = {
  id: string;
  relationship_id: string;
  source: string;
  collected_at: string;
  transform: string;
  version: string;
  record: Record<string, unknown>;
};
type B = {
  case: {
    id: string;
    name: string;
    description: string;
    layout: Record<string, { x: number; y: number }>;
  };
  entities: E[];
  relationships: R[];
  evidence: V[];
};
type C = { id: string; name: string; description: string };
type J = {
  id: string;
  status: string;
  progress: number;
  result?: { proposals: Array<{ entity: { type: string; value: string } }> };
  error?: string;
};
const A = "/api",
  colors: Record<string, string> = {
    domain: "#54a8ff",
    hostname: "#7cb8ff",
    ip: "#35d0ba",
    url: "#b995ff",
    organization: "#ffb85c",
    file: "#ea7f9b",
    hash: "#ff7272",
    note: "#d5c17a",
    custom: "#92a3bc",
  },
  glyph: Record<string, string> = {
    domain: "◎",
    hostname: "◉",
    ip: "⌁",
    url: "↗",
    organization: "◆",
    file: "▤",
    hash: "#",
    note: "✎",
    custom: "◇",
  };
const groups: Array<[string, Array<[string, string]>]> = [
  [
    "Infrastructure",
    [
      ["domain", "Domain"],
      ["hostname", "DNS name"],
      ["ip", "IP address"],
      ["url", "URL"],
      ["hash", "Hash"],
    ],
  ],
  [
    "Identity",
    [
      ["organization", "Organization"],
      ["note", "Analyst note"],
    ],
  ],
  [
    "Evidence",
    [
      ["file", "File"],
      ["custom", "Custom entity"],
    ],
  ],
];
async function api<T>(p: string, o?: RequestInit): Promise<T> {
  const r = await fetch(p, o);
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => ({ detail: r.statusText }))).detail,
    );
  return r.json();
}
export default function App() {
  const [cases, setCases] = useState<C[]>([]),
    [cid, setCid] = useState("seed-investigation"),
    [data, setData] = useState<B | null>(null),
    [sel, setSel] = useState<string[]>([]),
    [edge, setEdge] = useState(""),
    [query, setQuery] = useState(""),
    [tab, setTab] = useState<"details" | "transforms" | "history">("details"),
    [modal, setModal] = useState(""),
    [preset, setPreset] = useState("domain"),
    [job, setJob] = useState<J | null>(null),
    [view, setView] = useState<"graph" | "table">("graph"),
    [consoleOpen, setConsole] = useState(true),
    [palette, setPalette] = useState(true),
    [locked, setLocked] = useState(false),
    [msg, setMsg] = useState("Workspace ready"),
    [entityFilter, setEntityFilter] = useState(""),
    [layout, setLayout] = useState("cose");
  const ref = useRef<HTMLDivElement>(null),
    cy = useRef<Core | null>(null);
  const loadCases = () => api<C[]>(`${A}/cases`).then(setCases),
    load = () =>
      api<B>(`${A}/cases/${cid}`).then((x) => {
        setData(x);
        setMsg(
          `Loaded ${x.entities.length} entities and ${x.relationships.length} links`,
        );
      });
  useEffect(() => {
    void loadCases();
  }, []);
  useEffect(() => {
    void load();
  }, [cid]);
  useEffect(() => {
    if (!ref.current || !data || view !== "graph") return;
    cy.current?.destroy();
    const pos = data.case.layout || {},
      c = cytoscape({
        container: ref.current,
        elements: [
          ...data.entities.map((x) => ({
            data: {
              id: x.id,
              label: x.value,
              type: x.type,
              glyph: glyph[x.type] || "◇",
            },
            position: pos[x.id],
          })),
          ...data.relationships.map((x) => ({
            data: {
              id: x.id,
              source: x.source_id,
              target: x.target_id,
              label: x.type,
              origin: x.origin,
            },
          })),
        ],
        minZoom: 0.12,
        maxZoom: 4,
        wheelSensitivity: 0.22,
        boxSelectionEnabled: true,
        selectionType: "additive",
        layout: Object.keys(pos).length
          ? { name: "preset" }
          : {
              name: "cose",
              animate: false,
              nodeRepulsion: 9500,
              idealEdgeLength: 120,
            },
        style: [
          {
            selector: "node",
            style: {
              "background-color": (n) => colors[n.data("type")] || "#8fa0b8",
              "background-opacity": 0.14,
              "border-color": (n) => colors[n.data("type")] || "#8fa0b8",
              "border-width": 2,
              width: 34,
              height: 34,
              label: "data(label)",
              "font-size": 8,
              color: "#253449",
              "text-valign": "bottom",
              "text-halign": "center",
              "text-margin-y": 7,
              "text-background-color": "#ffffff",
              "text-background-opacity": 0.86,
              "text-background-padding": "2px",
              "text-max-width": "92px",
              "text-wrap": "ellipsis",
              "overlay-opacity": 0,
            },
          },
          {
            selector: "edge",
            style: {
              width: 1.2,
              "line-color": "#72b9b7",
              "target-arrow-color": "#72b9b7",
              "target-arrow-shape": "triangle",
              "arrow-scale": 0.75,
              "curve-style": "bezier",
              label: "data(label)",
              "font-size": 8,
              color: "#536579",
              "text-background-color": "#ffffff",
              "text-background-opacity": 0.8,
              "text-background-padding": "3px",
              "text-rotation": "autorotate",
            },
          },
          {
            selector: 'edge[origin="analyst"]',
            style: { "line-style": "dashed" },
          },
          {
            selector: ":selected",
            style: {
              "border-width": 4,
              "border-color": "#f2c66d",
              "background-opacity": 0.3,
              "line-color": "#f2c66d",
              "target-arrow-color": "#f2c66d",
            },
          },
          { selector: ".faded", style: { opacity: 0.08 } },
          {
            selector: ".path",
            style: {
              "border-color": "#ffcc66",
              "line-color": "#ffcc66",
              "target-arrow-color": "#ffcc66",
              opacity: 1,
              "z-index": 999,
            },
          },
        ],
      });
    c.on("select unselect", "node", () => {
      setSel(c.$("node:selected").map((n: cytoscape.NodeSingular) => n.id()));
      setEdge("");
    });
    c.on("select", "edge", (e) => {
      setEdge(e.target.id());
      setSel([]);
      setTab("details");
    });
    c.on("cxttap", "node", (e) => {
      e.target.select();
      setTab("transforms");
    });
    cy.current = c;
    return () => c.destroy();
  }, [data, view]);
  useEffect(() => {
    if (!job || !["queued", "running"].includes(job.status)) return;
    const t = setInterval(
      () =>
        api<J>(`${A}/jobs/${job.id}`).then((x) => {
          setJob(x);
          if (x.status === "preview")
            setMsg(
              `${x.result?.proposals.length || 0} results ready to review`,
            );
        }),
      500,
    );
    return () => clearInterval(t);
  }, [job]);
  const entity =
      sel.length === 1
        ? data?.entities.find((x) => x.id === sel[0])
        : undefined,
    relation = data?.relationships.find((x) => x.id === edge),
    evidence = data?.evidence.filter((x) => x.relationship_id === edge) || [],
    stats = useMemo(
      () => ({
        e: data?.entities.length || 0,
        l: data?.relationships.length || 0,
        s: new Set(data?.evidence.map((x) => x.source)).size,
      }),
      [data],
    );
  function setGraphLayout(name: string) {
    setLayout(name);
    cy.current
      ?.layout({
        name,
        animate: true,
        animationDuration: 380,
        fit: true,
        padding: 80,
      } as any)
      .run();
    setMsg(`${name} layout applied`);
  }
  function search() {
    const q = query.trim().toLowerCase(),
      g = cy.current;
    if (!g) return;
    g.elements().removeClass("faded");
    g.elements().unselect();
    if (!q) {
      g.fit(undefined, 70);
      return;
    }
    const m = g
      .nodes()
      .filter(
        (n) =>
          String(n.data("label")).toLowerCase().includes(q) ||
          String(n.data("type")).includes(q),
      );
    g.nodes().not(m).addClass("faded");
    m.select();
    if (m.length) g.fit(m, 120);
    setMsg(`${m.length} matching entities`);
  }
  async function save() {
    if (!cy.current) return;
    const positions = Object.fromEntries(
      cy.current.nodes().map((n) => [n.id(), n.position()]),
    );
    await api(`${A}/cases/${cid}/layout`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ positions }),
    });
    setMsg("Graph layout saved");
  }
  async function path() {
    if (sel.length !== 2)
      return setMsg("Select exactly two entities to trace a path");
    const r = await api<{ entity_ids: string[]; relationship_ids: string[] }>(
      `${A}/cases/${cid}/analysis?kind=shortest_path&source=${sel[0]}&target=${sel[1]}`,
    );
    cy.current?.elements().removeClass("path faded");
    if (!r.entity_ids.length)
      return setMsg("No path connects the selected entities");
    cy.current?.elements().addClass("faded");
    [...r.entity_ids, ...r.relationship_ids].forEach((id) =>
      cy.current?.getElementById(id).removeClass("faded").addClass("path"),
    );
    setMsg(`Shortest path: ${r.entity_ids.length - 1} hops`);
  }
  function selectRelated(mode: "parents" | "neighbours" | "children") {
    const graph = cy.current;
    const current = graph?.nodes(":selected");
    if (!graph || !current?.length) {
      setMsg("Select one or more entities first");
      return;
    }
    const related =
      mode === "parents"
        ? current.incomers("node")
        : mode === "children"
          ? current.outgoers("node")
          : current.neighborhood("node");
    graph.elements().unselect();
    related.union(current).select();
    graph.fit(related.union(current), 110);
    setMsg(`Selected ${related.length} ${mode}`);
  }
  function showMenu(name: string) {
    if (name === "File") setModal("case");
    else if (name === "Entities") setModal("entity");
    else if (name === "Transforms" || name === "Investigate")
      setTab("transforms");
    else if (name === "View") setView(view === "graph" ? "table" : "graph");
    else setMsg("Select entities, then use the ribbon to edit the graph");
  }
  async function dns() {
    if (!sel.length) return;
    setJob(
      await api<J>(`${A}/cases/${cid}/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transform: "dns", entity_ids: sel, limit: 50 }),
      }),
    );
    setTab("history");
    setMsg("DNS transform queued");
  }
  async function apply() {
    if (!job) return;
    await api(`${A}/jobs/${job.id}/apply`, { method: "POST" });
    setJob(null);
    await load();
    setMsg("Results applied without duplicates");
  }
  function add(type: string) {
    setPreset(type);
    setModal("entity");
  }
  return (
    <div
      className={`workbench ${palette ? "" : "no-palette"} ${consoleOpen ? "" : "no-console"}`}
    >
      <header className="topbar">
        <div className="brand">
          <span>
            <Waypoints />
          </span>
          <div>
            <b>
              IKLWA<i>LINK</i>
            </b>
            <small>INVESTIGATION WORKBENCH</small>
          </div>
        </div>
        <div className="case-switch">
          <label>ACTIVE CASE</label>
          <button
            onClick={() =>
              setMsg(`Active case: ${data?.case.name || "loading"}`)
            }
          >
            {data?.case.name || "Loading case"}
            <ChevronDown />
          </button>
        </div>
        <div className="top-actions">
          <button
            onClick={() =>
              document
                .querySelector<HTMLInputElement>(".graph-search input")
                ?.focus()
            }
          >
            <Command />
            <kbd>Ctrl K</kbd>
          </button>
          <button
            onClick={() =>
              setMsg("All case data is stored in the local workspace")
            }
          >
            <ShieldCheck />
            Local workspace
          </button>
          <button
            className="avatar"
            onClick={() => setMsg("Local single-user analyst profile")}
          >
            IL
          </button>
        </div>
      </header>
      <div className="menubar">
        <div className="menu-strip">
          {[
            "File",
            "Edit",
            "Investigate",
            "Entities",
            "Transforms",
            "View",
          ].map((name) => (
            <button key={name} onClick={() => showMenu(name)}>
              {name}
            </button>
          ))}
        </div>
        <div className="ribbon">
          <section>
            <button onClick={() => setModal("case")}>
              <Plus />
              <span>New case</span>
            </button>
            <button onClick={() => setModal("entity")}>
              <CircleDot />
              <span>Add entity</span>
            </button>
            <button onClick={() => setModal("import")}>
              <FileUp />
              <span>Import</span>
            </button>
          </section>
          <section>
            <button onClick={path}>
              <Waypoints />
              <span>Trace path</span>
            </button>
            <button onClick={() => selectRelated("parents")}>
              <Layers3 />
              <span>Parents</span>
            </button>
            <button onClick={() => selectRelated("neighbours")}>
              <Network />
              <span>Neighbours</span>
            </button>
            <button onClick={() => selectRelated("children")}>
              <Target />
              <span>Children</span>
            </button>
          </section>
          <section>
            <button onClick={() => setGraphLayout("breadthfirst")}>
              <GitBranch />
              <span>Hierarchy</span>
            </button>
            <button onClick={() => setGraphLayout("cose")}>
              <Sparkles />
              <span>Organic</span>
            </button>
            <button onClick={() => setGraphLayout("circle")}>
              <CircleDot />
              <span>Circular</span>
            </button>
            <button onClick={() => setGraphLayout("grid")}>
              <Grid3X3 />
              <span>Grid</span>
            </button>
          </section>
          <section>
            <button onClick={() => setTab("transforms")}>
              <Play />
              <span>Run transforms</span>
            </button>
            <button
              onClick={() => setView(view === "graph" ? "table" : "graph")}
            >
              <Table2 />
              <span>Table view</span>
            </button>
            <button onClick={save}>
              <Download />
              <span>Save graph</span>
            </button>
          </section>
        </div>
        <div className="case-tabs">
          {cases.slice(0, 4).map((x) => (
            <button
              key={x.id}
              className={x.id === cid ? "active" : ""}
              onClick={() => setCid(x.id)}
            >
              <CircleDot />
              {x.name}
              <span>×</span>
            </button>
          ))}
          <button onClick={() => setModal("case")}>
            <Plus />
          </button>
        </div>
        <div className="saved">
          <i />
          Saved locally
        </div>
      </div>
      <nav className="activitybar">
        <button className="active" onClick={() => setView("graph")}>
          <Network />
          <span>Graph</span>
        </button>
        <button onClick={() => setTab("details")}>
          <FileSearch />
          <span>Evidence</span>
        </button>
        <button
          onClick={() => {
            setTab("details");
            setMsg(`${stats.s} evidence sources in this case`);
          }}
        >
          <Database />
          <span>Sources</span>
        </button>
        <button onClick={() => setTab("transforms")}>
          <Boxes />
          <span>Transforms</span>
        </button>
        <button onClick={() => setModal("case")}>
          <Archive />
          <span>Cases</span>
        </button>
        <div />
        <button
          onClick={() =>
            setMsg("Audit history is planned for the team-deployment milestone")
          }
        >
          <ShieldCheck />
          <span>Audit</span>
        </button>
      </nav>
      <aside className="palette">
        <Title text="ENTITY PALETTE" close={() => setPalette(false)} />
        <div className="palette-search">
          <Search />
          <input
            value={entityFilter}
            onChange={(event) => setEntityFilter(event.target.value)}
            placeholder="Find entity type…"
          />
        </div>
        <div className="recent">
          <label>RECENT</label>
          <div>
            {["domain", "ip", "organization"].map((t) => (
              <button key={t} onClick={() => add(t)}>
                <i style={{ color: colors[t] }}>{glyph[t]}</i>
                <span>{t}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="entity-groups">
          {groups.map(([name, items]) => (
            <section key={name}>
              <h3>
                <ChevronDown />
                {name}
                <span>{items.length}</span>
              </h3>
              {items
                .filter(([type, label]) =>
                  `${type} ${label}`
                    .toLowerCase()
                    .includes(entityFilter.toLowerCase()),
                )
                .map(([type, label]) => (
                  <button key={type} onClick={() => add(type)} draggable>
                    <i style={{ color: colors[type] }}>{glyph[type]}</i>
                    <span>
                      <b>{label}</b>
                      <small>iklwa.{type}</small>
                    </span>
                    <Plus />
                  </button>
                ))}
            </section>
          ))}
        </div>
        <div className="palette-footer">
          <button onClick={() => setModal("import")}>
            <Upload />
            Import entities
          </button>
          <button onClick={() => setModal("entity")}>
            <Plus />
            Custom type
          </button>
        </div>
        <div className="run-view">
          <h3>
            <Play /> RUN VIEW <span>×</span>
          </h3>
          <label>
            <ChevronDown /> TRANSFORMS
          </label>
          <button onClick={() => setTab("transforms")}>
            <Network />
            <span>
              <b>Resolve infrastructure</b>
              <small>DNS and network enrichment</small>
            </span>
            <Play />
          </button>
          <button onClick={() => setTab("transforms")}>
            <FileSearch />
            <span>
              <b>Extract indicators</b>
              <small>Parse local evidence</small>
            </span>
            <Play />
          </button>
          <label>
            <ChevronDown /> MACHINES
          </label>
          <button disabled>
            <Sparkles />
            <span>
              <b>Footprint discovery</b>
              <small>Chained investigation workflow</small>
            </span>
            <Play />
          </button>
        </div>
      </aside>
      <main className="workspace">
        <div className="graph-toolbar">
          <div className="cluster">
            <button
              className={!palette ? "active" : ""}
              onClick={() => setPalette(!palette)}
            >
              <PanelLeftClose />
            </button>
            <button
              className={locked ? "active" : ""}
              onClick={() => {
                setLocked(!locked);
                locked
                  ? cy.current?.nodes().unlock()
                  : cy.current?.nodes().lock();
              }}
            >
              <Lock />
            </button>
            <span />
            <button
              className={layout === "cose" ? "active" : ""}
              onClick={() => setGraphLayout("cose")}
            >
              <Network />
            </button>
            <button
              className={layout === "breadthfirst" ? "active" : ""}
              onClick={() => setGraphLayout("breadthfirst")}
            >
              <GitBranch />
            </button>
            <button
              className={layout === "circle" ? "active" : ""}
              onClick={() => setGraphLayout("circle")}
            >
              <Target />
            </button>
            <button
              className={layout === "grid" ? "active" : ""}
              onClick={() => setGraphLayout("grid")}
            >
              <Grid3X3 />
            </button>
            <span />
            <button onClick={() => cy.current?.fit(undefined, 70)}>
              <Maximize2 />
            </button>
          </div>
          <div className="graph-search">
            <Search />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && search()}
              placeholder="Quick find entities, values, types…"
            />
            <kbd>Enter</kbd>
          </div>
          <div className="cluster right">
            <button onClick={path}>
              <Waypoints />
              <em>Trace path</em>
            </button>
            <button onClick={save}>
              <Download />
              <em>Save view</em>
            </button>
            <button
              onClick={() => setView(view === "graph" ? "table" : "graph")}
            >
              <Table2 />
              <em>{view === "graph" ? "Table" : "Graph"}</em>
            </button>
            <button
              onClick={() => {
                cy.current?.elements().removeClass("faded path");
                cy.current?.elements().unselect();
                cy.current?.fit(undefined, 70);
                setMsg("Graph view reset");
              }}
            >
              <MoreHorizontal />
            </button>
          </div>
        </div>
        {view === "graph" ? (
          <>
            <div ref={ref} className="graph-canvas" />
            <div className="canvas-label">
              <span>GRAPH</span>
              <b>{data?.case.name}</b>
              <small>
                {stats.e} entities · {stats.l} relationships
              </small>
            </div>
            <div className="zoom">
              <button onClick={() => cy.current?.zoom(cy.current.zoom() * 1.2)}>
                +
              </button>
              <span>{Math.round((cy.current?.zoom() || 1) * 100)}%</span>
              <button onClick={() => cy.current?.zoom(cy.current.zoom() * 0.8)}>
                −
              </button>
            </div>
            <div className="minimap">
              <div>
                <i />
                <i />
                <i />
                <i />
                <i />
              </div>
              <span>OVERVIEW</span>
            </div>
          </>
        ) : (
          <Table
            data={data}
            select={(id) => {
              setView("graph");
              setTimeout(() => {
                cy.current?.getElementById(id).select();
                cy.current?.fit(cy.current.getElementById(id), 180);
              }, 100);
            }}
          />
        )}
      </main>
      <aside className="inspector">
        <div className="tabs">
          <button
            className={tab === "details" ? "active" : ""}
            onClick={() => setTab("details")}
          >
            Details
          </button>
          <button
            className={tab === "transforms" ? "active" : ""}
            onClick={() => setTab("transforms")}
          >
            Transforms
          </button>
          <button
            className={tab === "history" ? "active" : ""}
            onClick={() => setTab("history")}
          >
            History{job && <i />}
          </button>
        </div>
        {tab === "details" ? (
          <Details
            entity={entity}
            relation={relation}
            evidence={evidence}
            count={sel.length}
          />
        ) : tab === "transforms" ? (
          <Transforms entity={entity} count={sel.length} dns={dns} />
        ) : (
          <HistoryPanel job={job} apply={apply} />
        )}
        <div className="inspector-actions">
          <button onClick={() => setModal("link")}>
            <GitBranch />
            Link selected
          </button>
          <a href={`${A}/cases/${cid}/export/json`}>
            <Download />
            Export
          </a>
        </div>
      </aside>
      <footer className="console">
        <button onClick={() => setConsole(!consoleOpen)}>
          <TerminalSquare />
          ACTIVITY CONSOLE
          <ChevronDown />
        </button>
        <div>
          <span>
            {new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
          <i>INFO</i>
          <p>{msg}</p>
        </div>
        <section>
          <span>
            <b>{stats.e}</b> ENTITIES
          </span>
          <span>
            <b>{stats.l}</b> LINKS
          </span>
          <span>
            <b>{stats.s}</b> SOURCES
          </span>
          <span>
            <Activity />
            API ONLINE
          </span>
        </section>
      </footer>
      {modal && (
        <Dialog
          kind={modal}
          cid={cid}
          data={data}
          preset={preset}
          close={() => setModal("")}
          done={() => {
            setModal("");
            void load();
            void loadCases();
          }}
          setCid={setCid}
        />
      )}
    </div>
  );
}
function Title({ text, close }: { text: string; close: () => void }) {
  return (
    <div className="pane-title">
      <span>{text}</span>
      <button onClick={close}>
        <PanelLeftClose />
      </button>
    </div>
  );
}
function Details({
  entity,
  relation,
  evidence,
  count,
}: {
  entity?: E;
  relation?: R;
  evidence: V[];
  count: number;
}) {
  if (count > 1)
    return (
      <div className="multi">
        <Layers3 />
        <b>{count} entities selected</b>
        <p>Run a batch transform, trace a path, or create a collection.</p>
        <button disabled title="Use the Neighbours command in the ribbon">
          Select neighbours
        </button>
      </div>
    );
  if (entity)
    return (
      <div className="detail">
        <div className="identity">
          <i style={{ color: colors[entity.type] }}>{glyph[entity.type]}</i>
          <div>
            <small>{entity.type}</small>
            <b>{entity.value}</b>
            <span>Observed entity</span>
          </div>
          <Star />
        </div>
        <section>
          <h4>
            PROPERTIES <Plus />
          </h4>
          <dl>
            <dt>Value</dt>
            <dd>{entity.value}</dd>
            <dt>Type</dt>
            <dd>iklwa.{entity.type}</dd>
            <dt>Entity ID</dt>
            <dd>
              <code>{entity.id.slice(0, 16)}</code>
            </dd>
            {Object.entries(entity.properties).map(([k, v]) => (
              <span className="property" key={k}>
                <dt>{k}</dt>
                <dd>{String(v)}</dd>
              </span>
            ))}
          </dl>
        </section>
        <section>
          <h4>CONNECTIONS</h4>
          <div className="connection">
            <span>
              <b>—</b>Incoming
            </span>
            <span>
              <b>—</b>Outgoing
            </span>
            <span>
              <b>—</b>Neighbours
            </span>
          </div>
        </section>
        <section>
          <h4>
            ANALYST NOTES <Plus />
          </h4>
          <p className="muted">No analyst notes attached.</p>
        </section>
      </div>
    );
  if (relation)
    return (
      <div className="detail">
        <div className="relation">
          <GitBranch />
          <div>
            <small>RELATIONSHIP</small>
            <b>{relation.type}</b>
            <span>{relation.origin} link</span>
          </div>
        </div>
        <section>
          <h4>DATA LINEAGE</h4>
          {evidence.map((x) => (
            <article className="evidence" key={x.id}>
              <div>
                <Database />
                <b>{x.source}</b>
              </div>
              <small>{new Date(x.collected_at).toLocaleString()}</small>
              <code>
                {x.transform} · v{x.version}
              </code>
            </article>
          ))}
        </section>
      </div>
    );
  return (
    <div className="empty">
      <div className="radar">
        <i />
        <i />
        <i />
        <Target />
      </div>
      <b>Nothing selected</b>
      <p>
        Select an entity or relationship to inspect properties, transforms, and
        evidence lineage.
      </p>
      <kbd>Shift + click</kbd>
      <small>to select multiple</small>
    </div>
  );
}
function Transforms({
  entity,
  count,
  dns,
}: {
  entity?: E;
  count: number;
  dns: () => void;
}) {
  const compatible = entity && ["domain", "hostname"].includes(entity.type);
  return (
    <div className="transform-pane">
      <div className="context">
        <span>INPUT</span>
        <b>{count ? `${count} selected entities` : "Select an entity"}</b>
      </div>
      <div className="transform-search">
        <Search />
        <input placeholder="Search transforms and machines…" />
      </div>
      <TransformGroup title="FAVORITES">
        <button disabled={!compatible} onClick={dns}>
          <i>
            <Network />
          </i>
          <span>
            <b>Resolve DNS records</b>
            <small>A and AAAA · Local provider</small>
          </span>
          <Play />
        </button>
        <button disabled={!entity}>
          <i>
            <FileSearch />
          </i>
          <span>
            <b>Extract local indicators</b>
            <small>Evidence parser · Offline</small>
          </span>
          <Play />
        </button>
      </TransformGroup>
      <TransformGroup title="MACHINES">
        <button disabled>
          <i>
            <Sparkles />
          </i>
          <span>
            <b>Infrastructure footprint</b>
            <small>6 chained transforms</small>
          </span>
          <Play />
        </button>
        <button disabled>
          <i>
            <Zap />
          </i>
          <span>
            <b>Indicator enrichment</b>
            <small>4 chained transforms</small>
          </span>
          <Play />
        </button>
      </TransformGroup>
      <p className="hint">
        Right-click an entity to open compatible transforms.
      </p>
    </div>
  );
}
function TransformGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="transform-group">
      <h4>
        <ChevronDown />
        {title}
      </h4>
      {children}
    </div>
  );
}
function HistoryPanel({ job, apply }: { job: J | null; apply: () => void }) {
  return (
    <div className="history">
      <header>
        <span>TRANSFORM RUNS</span>
        <Filter />
      </header>
      {job ? (
        <article className="job">
          <div>
            <i className={job.status} />
            <span>
              <b>Resolve DNS records</b>
              <small>Local provider · just now</small>
            </span>
            <em>{job.status}</em>
          </div>
          <progress value={job.progress} max="100" />
          <p>{job.error || `${job.progress}% complete`}</p>
          {job.status === "preview" && (
            <>
              <section>
                {job.result?.proposals.slice(0, 8).map((x, i) => (
                  <code key={i}>
                    {x.entity.type}
                    <b>{x.entity.value}</b>
                  </code>
                ))}
              </section>
              <button onClick={apply}>
                Apply {job.result?.proposals.length || 0} results
              </button>
            </>
          )}
        </article>
      ) : (
        <div className="history-empty">
          <History />
          <b>No transform runs</b>
          <p>Runtime activity and result lineage appear here.</p>
        </div>
      )}
    </div>
  );
}
function Table({
  data,
  select,
}: {
  data: B | null;
  select: (id: string) => void;
}) {
  return (
    <div className="entity-table">
      <header>
        <div>
          <Table2 />
          <b>Entity table</b>
          <span>{data?.entities.length || 0} records</span>
        </div>
        <button disabled title="Use Quick Find to filter entities">
          <Filter />
          Filter
        </button>
      </header>
      <table>
        <thead>
          <tr>
            <th />
            <th>Value</th>
            <th>Entity type</th>
            <th>Connections</th>
            <th>Properties</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {data?.entities.map((x) => (
            <tr key={x.id} onDoubleClick={() => select(x.id)}>
              <td>
                <i style={{ color: colors[x.type] }}>{glyph[x.type]}</i>
              </td>
              <td>
                <b>{x.value}</b>
              </td>
              <td>iklwa.{x.type}</td>
              <td>—</td>
              <td>{Object.keys(x.properties).length}</td>
              <td>
                <ChevronRight />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Dialog({
  kind,
  cid,
  data,
  preset,
  close,
  done,
  setCid,
}: {
  kind: string;
  cid: string;
  data: B | null;
  preset: string;
  close: () => void;
  done: () => void;
  setCid: (x: string) => void;
}) {
  const [a, setA] = useState(""),
    [b, setB] = useState(preset),
    [c, setC] = useState(""),
    [file, setFile] = useState<File | null>(null),
    [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      if (kind === "case") {
        const x = await api<{ id: string }>(`${A}/cases`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: a, description: c }),
        });
        setCid(x.id);
      } else if (kind === "entity")
        await api(`${A}/cases/${cid}/entities`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: b, value: a }),
        });
      else if (kind === "link")
        await api(`${A}/cases/${cid}/relationships`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source_id: a,
            target_id: b,
            type: c || "related_to",
            source: "Analyst observation",
          }),
        });
      else if (file) {
        const f = new FormData();
        f.append("file", file);
        if (file.name.endsWith(".json"))
          setCid(
            (
              await api<{ id: string }>(`${A}/import/json`, {
                method: "POST",
                body: f,
              })
            ).id,
          );
        else
          await api(`${A}/cases/${cid}/import/csv`, {
            method: "POST",
            body: f,
          });
      }
      done();
    } catch (x) {
      setError((x as Error).message);
    }
  }
  return (
    <div className="scrim">
      <form className="dialog" onSubmit={submit}>
        <header>
          <div>
            <span>IKLWALABS LINK</span>
            <h2>
              {kind === "case"
                ? "Create investigation"
                : kind === "entity"
                  ? "Add entity to graph"
                  : kind === "link"
                    ? "Create relationship"
                    : "Import investigation data"}
            </h2>
          </div>
          <button type="button" onClick={close}>
            <X />
          </button>
        </header>
        {kind === "case" && (
          <>
            <label>
              Case name
              <input
                required
                autoFocus
                value={a}
                onChange={(e) => setA(e.target.value)}
                placeholder="Operation name"
              />
            </label>
            <label>
              Description
              <textarea
                value={c}
                onChange={(e) => setC(e.target.value)}
                placeholder="Scope and objective"
              />
            </label>
          </>
        )}
        {kind === "entity" && (
          <>
            <label>
              Entity type
              <select value={b} onChange={(e) => setB(e.target.value)}>
                {groups
                  .flatMap((g) => g[1])
                  .map(([t, l]) => (
                    <option key={t} value={t}>
                      {l}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Primary value
              <input
                required
                autoFocus
                value={a}
                onChange={(e) => setA(e.target.value)}
                placeholder="Enter entity value"
              />
            </label>
            <p className="note">
              <ShieldCheck />
              Normalized and deduplicated within this case.
            </p>
          </>
        )}
        {kind === "link" && (
          <>
            <label>
              Source
              <select required value={a} onChange={(e) => setA(e.target.value)}>
                <option value="">Choose source…</option>
                {data?.entities.map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.value}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Target
              <select required value={b} onChange={(e) => setB(e.target.value)}>
                <option value="">Choose target…</option>
                {data?.entities.map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.value}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Relationship
              <input
                value={c}
                onChange={(e) => setC(e.target.value)}
                placeholder="related_to"
              />
            </label>
          </>
        )}
        {kind === "import" && (
          <>
            <label>
              Evidence or case bundle
              <input
                required
                type="file"
                accept=".csv,.json"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </label>
            <p className="note">
              <FileUp />
              CSV expects type and value. JSON preserves lineage.
            </p>
          </>
        )}
        {error && <p className="error">{error}</p>}
        <footer>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary">
            {kind === "import" ? "Import data" : "Add to workspace"}
          </button>
        </footer>
      </form>
    </div>
  );
}
