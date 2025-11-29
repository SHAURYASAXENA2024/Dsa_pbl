/* ---------------- API helpers ---------------- */
const API = {
  async get(url) {
    const r = await fetch(url);
    return r.json();
  },
  async post(url, body = null) {
    const r = await fetch(url, {
      method: "POST",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : null
    });
    return r.json();
  }
};

/* ---------------- Tabs ---------------- */
document.querySelectorAll(".tab").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    document
      .querySelectorAll(".tabpane")
      .forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document
      .getElementById("tab-" + btn.dataset.tab)
      .classList.add("active");

    if (btn.dataset.tab === "overview" && window.allocations) {
      drawNetwork(window.allocations, document.getElementById("colorMode").value);
    }
    if (btn.dataset.tab === "routes") drawRoutesPreview();
  };
});

/* ---------------- State ---------------- */
let allocations = [];
let summary = null;
let chart = null;

/* ---------------- Overview: KPIs + Chart ---------------- */
function setKpis(s) {
  document.getElementById("kpi-req").textContent = s?.totalRequested ?? 0;
  document.getElementById("kpi-alloc").textContent = s?.totalAllocated ?? 0;
  document.getElementById("kpi-cov").textContent = (s?.coveragePct ?? 0) + "%";
}

function buildBarChart(s) {
  const ctx = document.getElementById("barChart");
  if (chart) {
    chart.destroy();
    chart = null;
  }
  const labels = Array.from(
    new Set([
      ...Object.keys(s.byResourceRequested || {}),
      ...Object.keys(s.byResourceAllocated || {})
    ])
  );
  const req = labels.map((k) => (s.byResourceRequested || {})[k] || 0);
  const got = labels.map((k) => (s.byResourceAllocated || {})[k] || 0);
  chart = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Requested", data: req },
        { label: "Allocated", data: got }
      ]
    },
    options: {
      responsive: true,
      plugins: { legend: { position: "bottom" } },
      scales: { y: { beginAtZero: true } }
    }
  });
}

/* ---------------- Data Tab: table + filters ---------------- */
function renderTable(rows) {
  const tb = document.querySelector("#alloc tbody");
  tb.innerHTML = "";
  if (!rows.length) {
    tb.innerHTML = `<tr><td colspan="8" class="muted">No results</td></tr>`;
    return;
  }
  rows.forEach((a) => {
    const statusClass =
      a.status === "Met"
        ? "met"
        : a.status === "Partial"
        ? "partial"
        : "unmet";
    tb.insertAdjacentHTML(
      "beforeend",
      `
      <tr>
        <td>${a.sourceType || ""}</td>
        <td>${a.center || ""}</td>
        <td>${a.destType || ""}</td>
        <td>${a.area || ""}</td>
        <td>${a.resource || ""}</td>
        <td>${a.allocated || 0}</td>
        <td><span class="status ${statusClass}">${a.status || ""}</span></td>
        <td>${a.distanceKm ?? "N/A"}</td>
      </tr>
    `
    );
  });

  const fCity = document.getElementById("fCity");
  const fArea = document.getElementById("fArea");
  const cities = Array.from(
    new Set(
      rows
        .flatMap((r) => [r.destCity, r.sourceCity].filter(Boolean))
        .filter(Boolean)
    )
  ).sort();
  const areas = Array.from(
    new Set(rows.map((r) => r.area).filter(Boolean))
  ).sort();
  fCity.innerHTML =
    `<option value="">All</option>` +
    cities.map((c) => `<option>${c}</option>`).join("");
  fArea.innerHTML =
    `<option value="">All</option>` +
    areas.map((a) => `<option>${a}</option>`).join("");
}

function applyFilters() {
  const c = document.getElementById("fCity").value;
  const a = document.getElementById("fArea").value;
  let rows = allocations.slice();
  if (c) rows = rows.filter((x) => x.destCity === c || x.sourceCity === c);
  if (a) rows = rows.filter((x) => x.area === a);
  renderTable(rows);
  drawNetwork(rows, document.getElementById("colorMode").value);
}

["fCity", "fArea"].forEach((id) => {
  document.getElementById(id).addEventListener("change", applyFilters);
});

/* ---------------- Download CSV ---------------- */
document.getElementById("downloadBtn").onclick = () => {
  if (!allocations.length) {
    alert("No results to download");
    return;
  }
  const header = [
    "SourceType",
    "Source",
    "DestType",
    "Destination",
    "Resource",
    "Allocated",
    "Status",
    "DistanceKm"
  ];
  const rows = allocations.map((a) => [
    a.sourceType || "",
    a.center || "",
    a.destType || "",
    a.area || "",
    a.resource || "",
    a.allocated || 0,
    a.status || "",
    a.distanceKm ?? "N/A"
  ]);
  const csv = [header]
    .concat(rows)
    .map((r) => r.map((x) => String(x).replaceAll('"', '""')).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "allocations.csv";
  a.click();
  URL.revokeObjectURL(url);
};

/* ---------------- Run + Publish ---------------- */
document.getElementById("runBtn").onclick = async () => {
  document.getElementById("msg").textContent = "Running allocation...";
  const data = await API.post(
    "http://127.0.0.1:5000/admin/allocate?pretty=1"
  );
  if (data.error) {
    alert(data.error);
    return;
  }
  allocations = data.allocations || [];
  summary = data.summary || null;
  setKpis(summary || {});
  buildBarChart(summary || {});
  renderTable(allocations);
  drawNetwork(allocations, document.getElementById("colorMode").value);
  document.getElementById("msg").textContent = "Done.";
};

document.getElementById("publishBtn").onclick = async () => {
  if (!allocations.length) {
    alert("Run allocation first.");
    return;
  }
  alert("Snapshot ready for viewers (use /public/allocations).");
};

/* ---------------- Route Visualization (Overview) ---------------- */
function colorFor(a, mode = "status") {
  if (mode === "status") {
    if (a.status === "Met") return "#22c55e";
    if (a.status === "Partial") return "#f59e0b";
    return "#ef4444";
  }
  const pal = {
    Water: "#3b82f6",
    Food: "#16a34a",
    Medicine: "#ef4444",
    Blankets: "#8b5cf6"
  };
  return pal[a.resource] || "#0ea5e9";
}

function drawNetwork(rows, mode = "status") {
  const wrap = document.querySelector("#tab-overview .map-wrap").getBoundingClientRect();
  const canvas = document.getElementById("routeCanvas");
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(wrap.width * dpr);
  canvas.height = Math.floor(wrap.height * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, wrap.width, wrap.height);

  const cities = new Set();
  rows.forEach((a) => (a.path || []).forEach((c) => cities.add(c)));
  rows.forEach((a) => {
    if (a.sourceCity) cities.add(a.sourceCity);
    if (a.destCity) cities.add(a.destCity);
  });
  const list = Array.from(cities);
  const pos = {};
  const R = Math.min(wrap.width, wrap.height) * 0.38;
  const cx = wrap.width / 2;
  const cy = wrap.height / 2;
  list.forEach((name, i) => {
    const t = (i / list.length) * Math.PI * 2;
    pos[name] = [cx + R * Math.cos(t), cy + R * Math.sin(t)];
  });

  rows.forEach((a) => {
    const p = a.path || [];
    if (p.length < 1) return;
    const thick = Math.max(1.5, Math.min(10, (a.allocated || 0) / 50));
    ctx.lineWidth = thick;
    ctx.strokeStyle = colorFor(a, mode);
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(...pos[p[0]]);
    for (let i = 1; i < p.length; i++) ctx.lineTo(...pos[p[i]]);
    ctx.stroke();

    if (typeof a.distanceKm === "number") {
      const mid = p[Math.floor(p.length / 2)];
      const [x, y] = pos[mid];
      ctx.fillStyle = "rgba(0,0,0,.65)";
      ctx.font = "12px system-ui";
      ctx.fillText(`${a.distanceKm.toFixed(0)} km`, x + 8, y - 8);
    }
  });

  list.forEach((c) => {
    const [x, y] = pos[c];
    ctx.beginPath();
    ctx.fillStyle = "#0f172a";
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1f2a44";
    ctx.font = "12px system-ui";
    ctx.fillText(c, x + 6, y - 6);
  });
}

document.getElementById("colorMode").addEventListener("change", () => {
  drawNetwork(allocations, document.getElementById("colorMode").value);
});

/* ---------------- ROUTES tab: local editor + preview ---------------- */
const dz = document.getElementById("dz");
const fi = document.getElementById("file");
const tbl = document.getElementById("tbl");
const count = document.getElementById("count");
const cv = document.getElementById("cv");
const spStart = document.getElementById("spStart");
const spEnd = document.getElementById("spEnd");

let loadedEdges = [];
let edges = [];

function uniqKey(e) {
  return `${e.from}__${e.to}`.toLowerCase();
}

function renderRoutesTable() {
  tbl.innerHTML = "";
  edges.forEach((e, i) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${i + 1}</td>
      <td>${e.from}</td>
      <td>${e.to}</td>
      <td>${(+e.distance).toFixed(2)}</td>
      <td><button data-i="${i}" class="secondary">Delete</button></td>
    `;
    tbl.appendChild(tr);
  });
  count.textContent = edges.length;
  tbl.querySelectorAll("button[data-i]").forEach((b) => {
    b.onclick = (ev) => {
      const i = +ev.currentTarget.dataset.i;
      edges.splice(i, 1);
      renderRoutesTable();
      drawRoutesPreview();
      populateCitySelects();
    };
  });
}

function drawRoutesPreview() {
  const wrap = cv.parentElement.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  cv.width = Math.floor(wrap.width * dpr);
  cv.height = Math.floor(wrap.height * dpr);
  const ctx = cv.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, wrap.width, wrap.height);

  const citySet = new Set();
  edges.forEach((e) => {
    citySet.add(e.from);
    citySet.add(e.to);
  });
  const cities = Array.from(citySet);

  const pos = {};
  const R = Math.min(wrap.width, wrap.height) * 0.38;
  const cx = wrap.width / 2;
  const cy = wrap.height / 2;
  cities.forEach((c, i) => {
    const t = (i / cities.length) * Math.PI * 2;
    pos[c] = [cx + R * Math.cos(t), cy + R * Math.sin(t)];
  });

  ctx.lineWidth = 2;
  ctx.strokeStyle = "#3b82f6";
  ctx.globalAlpha = 0.9;
  edges.forEach((e) => {
    const a = pos[e.from];
    const b = pos[e.to];
    if (!a || !b) return;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    ctx.fillStyle = "rgba(0,0,0,.65)";
    ctx.font = "12px system-ui";
    ctx.fillText(`${(+e.distance).toFixed(0)} km`, mx + 6, my - 6);
  });

  ctx.fillStyle = "#0f172a";
  cities.forEach((c) => {
    const [x, y] = pos[c];
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1f2a44";
    ctx.font = "12px system-ui";
    ctx.fillText(c, x + 6, y - 6);
    ctx.fillStyle = "#0f172a";
  });
}

function populateCitySelects() {
  const set = new Set();
  edges.forEach((e) => {
    set.add(e.from);
    set.add(e.to);
  });
  const cities = Array.from(set).sort();
  const fill = (sel) =>
    (sel.innerHTML =
      `<option value="">—</option>` +
      cities.map((c) => `<option>${c}</option>`).join(""));
  fill(spStart);
  fill(spEnd);
}

function dijkstra(start, goal) {
  const adj = {};
  edges.forEach((e) => {
    if (!adj[e.from]) adj[e.from] = [];
    if (!adj[e.to]) adj[e.to] = [];
    adj[e.from].push([e.to, +e.distance]);
    adj[e.to].push([e.from, +e.distance]);
  });
  const dist = {};
  const prev = {};
  const pq = [];
  Object.keys(adj).forEach((k) => {
    dist[k] = Infinity;
    prev[k] = null;
  });
  if (!adj[start] || !adj[goal]) return { distance: Infinity, path: [] };
  dist[start] = 0;
  pq.push([0, start]);
  while (pq.length) {
    pq.sort((a, b) => a[0] - b[0]);
    const [d, u] = pq.shift();
    if (d > dist[u]) continue;
    if (u === goal) break;
    for (const [v, w] of adj[u]) {
      const nd = d + w;
      if (nd < dist[v]) {
        dist[v] = nd;
        prev[v] = u;
        pq.push([nd, v]);
      }
    }
  }
  if (!isFinite(dist[goal])) return { distance: Infinity, path: [] };
  const path = [];
  let cur = goal;
  while (cur) {
    path.push(cur);
    cur = prev[cur];
  }
  path.reverse();
  return { distance: dist[goal], path };
}

/* DZ */
function attachDZ() {
  dz.onclick = () => fi.click();
  ["dragenter", "dragover"].forEach((evt) =>
    dz.addEventListener(evt, (e) => {
      e.preventDefault();
      dz.classList.add("dragover");
    })
  );
  ["dragleave", "drop"].forEach((evt) =>
    dz.addEventListener(evt, (e) => {
      e.preventDefault();
      dz.classList.remove("dragover");
    })
  );
  dz.addEventListener("drop", async (e) => {
    const f = e.dataTransfer.files?.[0];
    if (f) await handleFile(f);
  });
  fi.onchange = async (e) => {
    const f = e.target.files?.[0];
    if (f) await handleFile(f);
    fi.value = "";
  };
}

async function handleFile(file) {
  try {
    const txt = await file.text();
    if (file.name.toLowerCase().endsWith(".csv")) {
      const parsed = Papa.parse(txt.trim());
      const rows = parsed.data.filter(
        (r) => r && r.length >= 3 && r.some((c) => String(c).trim().length)
      );
      loadedEdges = [];
      for (let i = 1; i < rows.length; i++) {
        const [from, to, dist] = rows[i];
        const e = {
          from: String(from || "").trim(),
          to: String(to || "").trim(),
          distance: parseFloat(dist || 0)
        };
        if (e.from && e.to && isFinite(e.distance) && e.distance >= 0)
          loadedEdges.push(e);
      }
    } else if (file.name.toLowerCase().endsWith(".json")) {
      const arr = JSON.parse(txt);
      loadedEdges = (Array.isArray(arr) ? arr : [])
        .map((r) => ({
          from: String(r.from || "").trim(),
          to: String(r.to || "").trim(),
          distance: +(r.distance || 0)
        }))
        .filter(
          (e) => e.from && e.to && isFinite(e.distance) && e.distance >= 0
        );
    } else {
      alert("Use .csv or .json");
      return;
    }
    document.getElementById("btn-add").disabled = loadedEdges.length === 0;
    alert(
      `Loaded ${loadedEdges.length} edge(s). Click "Add loaded rows" to merge.`
    );
  } catch (err) {
    alert("Parse failed: " + err.message);
  }
}

/* Routes tab actions */
document.getElementById("btn-add").onclick = () => {
  const seen = new Set(edges.map(uniqKey));
  for (const e of loadedEdges) {
    const k = uniqKey(e);
    if (seen.has(k)) continue;
    edges.push(e);
    seen.add(k);
  }
  loadedEdges = [];
  renderRoutesTable();
  drawRoutesPreview();
  populateCitySelects();
  document.getElementById("btn-add").disabled = true;
};

document.getElementById("btn-add-edge").onclick = () => {
  const from = document.getElementById("fromCity").value.trim();
  const to = document.getElementById("toCity").value.trim();
  const dist = parseFloat(document.getElementById("dist").value || "0");
  if (!from || !to || !isFinite(dist) || dist < 0) {
    alert("Fill From, To, Distance");
    return;
  }
  if (from.toLowerCase() === to.toLowerCase()) {
    alert("From and To cannot be the same");
    return;
  }
  const k = uniqKey({ from, to });
  if (edges.some((e) => uniqKey(e) === k)) {
    alert("Edge already exists");
    return;
  }
  edges.push({ from, to, distance: dist });
  renderRoutesTable();
  drawRoutesPreview();
  populateCitySelects();
};

document.getElementById("btn-clear").onclick = () => {
  if (!confirm("Clear all unsaved edges?")) return;
  edges = [];
  renderRoutesTable();
  drawRoutesPreview();
  populateCitySelects();
};

document.getElementById("btn-save").onclick = async () => {
  if (!edges.length) {
    alert("Nothing to save");
    return;
  }
  try {
    const resp = await API.post(
      "http://127.0.0.1:5000/admin/upload/routes",
      edges
    );
    if (resp.error) {
      alert("Server error: " + resp.error);
      return;
    }
    alert(`Saved ${resp.saved} route(s) to server.`);
  } catch (err) {
    alert("Network error: " + err.message);
  }
};

document.getElementById("btn-test").onclick = () => {
  const a = spStart.value.trim();
  const b = spEnd.value.trim();
  if (!a || !b) {
    alert("Select start and end");
    return;
  }
  const res = dijkstra(a, b);
  const out = document.getElementById("spOut");
  if (!isFinite(res.distance)) {
    out.textContent = "No path found.";
    return;
  }
  out.textContent = `Shortest: ${res.distance.toFixed(
    1
  )} km via ${res.path.join(" → ")}`;
};

/* ---------------- Init ---------------- */
(async function init() {
  try {
    const data = await API.get("http://127.0.0.1:5000/public/allocations");
    allocations = data.allocations || [];
    summary = data.summary || null;
  } catch {
    allocations = [];
    summary = null;
  }

  setKpis(summary || {});
  if (summary) buildBarChart(summary);
  renderTable(allocations);
  drawNetwork(allocations, document.getElementById("colorMode").value);

  attachDZ();
  renderRoutesTable();
  drawRoutesPreview();
  populateCitySelects();

  window.addEventListener("resize", () => {
    if (document.getElementById("tab-overview").classList.contains("active")) {
      drawNetwork(allocations, document.getElementById("colorMode").value);
    }
    if (document.getElementById("tab-routes").classList.contains("active")) {
      drawRoutesPreview();
    }
  });
})();
