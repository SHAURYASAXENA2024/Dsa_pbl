// ============ Simple API helper ============
const API_BASE = "http://127.0.0.1:5000";

async function apiPost(path, payload) {
  const res = await fetch(API_BASE + path, {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(payload)
  });
  return res.json();
}

// ============ DOM refs ============
const el = {
  // stock quick add
  wName: document.getElementById("wName"),
  wCity: document.getElementById("wCity"),
  wPairs: document.getElementById("wPairs"),
  addQuick: document.getElementById("addQuick"),
  clearDraft: document.getElementById("clearDraft"),

  // stock CSV
  dz: document.getElementById("dz"),
  file: document.getElementById("file"),
  addLoaded: document.getElementById("addLoaded"),

  // stock draft table + submit
  draftBody: document.querySelector("#draft tbody"),
  submit: document.getElementById("submit"),
  msg: document.getElementById("msg"),

  // routes quick add
  routeFrom: document.getElementById("routeFrom"),
  routeTo: document.getElementById("routeTo"),
  routeDist: document.getElementById("routeDist"),
  addRoute: document.getElementById("addRoute"),
  clearRoutes: document.getElementById("clearRoutes"),

  // routes CSV
  dzRoutes: document.getElementById("dzRoutes"),
  fileRoutes: document.getElementById("fileRoutes"),
  uploadRoutesBtn: document.getElementById("uploadRoutesBtn"),

  // routes table + status
  routesBody: document.querySelector("#routesDraft tbody"),
  routesStatus: document.getElementById("routesStatus")
};

// ============ STATE ============
let stockDraft = [];       // {name, city, resource, quantity}
let tempLoadedStock = [];  // waiting to be added from CSV/JSON

let routesDraft = [];      // {from, to, distance}
let tempLoadedRoutes = []; // not strictly needed, but kept for clarity

// ============ HELPERS ============

function parseResourcePairs(str) {
  // "Food:300, Water:200" -> [{resource:"Food", quantity:300}, ...]
  const out = [];
  if (!str) return out;
  str.split(",").forEach(part => {
    const p = part.trim();
    if (!p) return;
    const [res, qty] = p.split(":");
    const resource = (res || "").trim();
    const q = parseInt((qty || "").trim(), 10);
    if (resource && Number.isFinite(q) && q >= 0) {
      out.push({resource, quantity: q});
    }
  });
  return out;
}

function renderStockDraft() {
  el.draftBody.innerHTML = "";
  if (!stockDraft.length) return;
  stockDraft.forEach((r, i) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${i + 1}</td>
      <td>${r.name}</td>
      <td>${r.city}</td>
      <td>${r.resource}</td>
      <td>${r.quantity}</td>
    `;
    el.draftBody.appendChild(tr);
  });
}

function renderRoutesDraft() {
  el.routesBody.innerHTML = "";
  if (!routesDraft.length) {
    el.routesStatus.textContent = "No routes in draft yet.";
    el.uploadRoutesBtn.disabled = true;
    return;
  }
  routesDraft.forEach((r, i) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${i + 1}</td>
      <td>${r.from}</td>
      <td>${r.to}</td>
      <td>${r.distance.toFixed(2)}</td>
    `;
    el.routesBody.appendChild(tr);
  });
  el.routesStatus.textContent = `${routesDraft.length} route(s) in draft.`;
  el.uploadRoutesBtn.disabled = false;
}

// ============ STOCK: QUICK ADD ============

el.addQuick.onclick = () => {
  const name = el.wName.value.trim();
  const city = el.wCity.value.trim();
  const pairs = parseResourcePairs(el.wPairs.value.trim());

  if (!name || !city || !pairs.length) {
    alert("Please fill Warehouse Name, City and at least one Resource:Qty.");
    return;
  }

  pairs.forEach(p => {
    stockDraft.push({
      name,
      city,
      resource: p.resource,
      quantity: p.quantity
    });
  });

  renderStockDraft();
  el.msg.textContent = "Added to stock draft.";
  el.wName.value = "";
  el.wCity.value = "";
  el.wPairs.value = "";
};

el.clearDraft.onclick = () => {
  stockDraft = [];
  tempLoadedStock = [];
  el.addLoaded.disabled = true;
  renderStockDraft();
  el.msg.textContent = "Stock draft cleared.";
};

// ============ STOCK: CSV / JSON DRAG & DROP ============

// drag style
["dragenter", "dragover"].forEach(evt => {
  el.dz.addEventListener(evt, e => {
    e.preventDefault();
    e.stopPropagation();
    el.dz.classList.add("dragover");
  });
});
["dragleave", "drop"].forEach(evt => {
  el.dz.addEventListener(evt, e => {
    e.preventDefault();
    e.stopPropagation();
    el.dz.classList.remove("dragover");
  });
});

// click to open
el.dz.addEventListener("click", () => el.file.click());

// choose file via picker
el.file.addEventListener("change", async e => {
  const f = e.target.files && e.target.files[0];
  if (f) await handleStockFile(f);
  el.file.value = "";
});

// file dropped
el.dz.addEventListener("drop", async e => {
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) await handleStockFile(f);
});

async function handleStockFile(file) {
  try {
    // Check if PapaParse is available
    if (typeof Papa === 'undefined') {
      alert("CSV parser library not loaded. Please refresh the page.");
      return;
    }

    const txt = await file.text();
    if (!txt || !txt.trim()) {
      alert("File is empty.");
      return;
    }

    let rows = [];

    if (file.name.toLowerCase().endsWith(".csv")) {
      // CSV: WarehouseName,City,Resource,Quantity
      const parsed = Papa.parse(txt.trim(), {
        skipEmptyLines: true,
        header: false
      });
      
      if (parsed.errors && parsed.errors.length > 0) {
        console.error("CSV parsing errors:", parsed.errors);
      }

      const data = parsed.data || [];

      if (data.length <= 1) {
        alert("CSV file must have at least a header row and one data row.");
        return;
      }

      const out = [];
      for (let i = 1; i < data.length; i++) {
        const r = data[i] || [];
        if (!r || r.length < 4) continue;
        
        const name = (r[0] || "").trim();
        const city = (r[1] || "").trim();
        const resource = (r[2] || "").trim();
        const q = parseInt((r[3] || "").trim(), 10);

        if (name && city && resource && Number.isFinite(q) && q >= 0) {
          out.push({name, city, resource, quantity: q});
        }
      }
      tempLoadedStock = out;

    } else if (file.name.toLowerCase().endsWith(".json")) {
      // JSON: [{name, city, resources:[{resource, quantity}]}]
      const arr = JSON.parse(txt);
      const out = [];
      if (Array.isArray(arr)) {
        arr.forEach(w => {
          (w.resources || []).forEach(r => {
            const name = (w.name || "").trim();
            const city = (w.city || "").trim();
            const resource = (r.resource || "").trim();
            const q = parseInt((r.quantity || 0), 10);
            if (name && city && resource && Number.isFinite(q) && q >= 0) {
              out.push({name, city, resource, quantity: q});
            }
          });
        });
      }
      tempLoadedStock = out;
    } else {
      alert("Use .csv or .json for stock.");
      return;
    }

    el.addLoaded.disabled = tempLoadedStock.length === 0;
    if (tempLoadedStock.length > 0) {
      el.msg.textContent = `Loaded ${tempLoadedStock.length} stock row(s). Click "Add loaded rows" to add them to the draft.`;
      el.msg.style.color = "#0b7285";
    } else {
      el.msg.textContent = "No valid stock rows found in file. Please check the CSV format.";
      el.msg.style.color = "#dc2626";
    }
  } catch (err) {
    console.error(err);
    alert("Failed to read stock file: " + err.message);
    if (el.msg) {
      el.msg.textContent = "Error: " + err.message;
      el.msg.style.color = "#dc2626";
    }
  }
}

el.addLoaded.addEventListener("click", () => {
  if (!tempLoadedStock.length) return;
  stockDraft = stockDraft.concat(tempLoadedStock);
  tempLoadedStock = [];
  el.addLoaded.disabled = true;
  renderStockDraft();
  el.msg.textContent = "Loaded rows added to stock draft.";
});

// ============ STOCK: SUBMIT TO BACKEND ============

el.submit.onclick = async () => {
  if (!stockDraft.length) {
    alert("Nothing in stock draft to submit.");
    return;
  }

  // Group by warehouse + city into backend shape
  const map = new Map();
  stockDraft.forEach(r => {
    const key = `${r.name}__${r.city}`;
    if (!map.has(key)) {
      map.set(key, {
        name: r.name,
        city: r.city,
        resources: []
      });
    }
    map.get(key).resources.push({
      resource: r.resource,
      quantity: r.quantity
    });
  });

  const payload = { warehouses: Array.from(map.values()) };

  try {
    const res = await apiPost("/warehouse/upload", payload);
    if (res.error) {
      alert("Server error: " + res.error);
      return;
    }
    el.msg.textContent = "Stock submitted ✔";
    stockDraft = [];
    renderStockDraft();
  } catch (err) {
    console.error(err);
    alert("Failed to submit stock: " + err.message);
  }
};

// ============ ROUTES: QUICK ADD ============

el.addRoute.onclick = () => {
  const from = el.routeFrom.value.trim();
  const to   = el.routeTo.value.trim();
  const dist = parseFloat((el.routeDist.value || "").trim());

  if (!from || !to || !Number.isFinite(dist) || dist < 0) {
    alert("Fill From, To and a valid Distance (km).");
    return;
  }
  if (from.toLowerCase() === to.toLowerCase()) {
    alert("From and To cannot be the same city.");
    return;
  }

  routesDraft.push({from, to, distance: dist});
  renderRoutesDraft();

  el.routeFrom.value = "";
  el.routeTo.value = "";
  el.routeDist.value = "";
};

el.clearRoutes.onclick = () => {
  routesDraft = [];
  tempLoadedRoutes = [];
  renderRoutesDraft();
};

// ============ ROUTES: CSV / JSON DRAG & DROP ============

// drag visuals
["dragenter", "dragover"].forEach(evt => {
  el.dzRoutes.addEventListener(evt, e => {
    e.preventDefault();
    e.stopPropagation();
    el.dzRoutes.classList.add("dragover");
  });
});
["dragleave", "drop"].forEach(evt => {
  el.dzRoutes.addEventListener(evt, e => {
    e.preventDefault();
    e.stopPropagation();
    el.dzRoutes.classList.remove("dragover");
  });
});

// click to open picker
el.dzRoutes.addEventListener("click", () => el.fileRoutes.click());

// picker change
el.fileRoutes.addEventListener("change", async e => {
  const f = e.target.files && e.target.files[0];
  if (f) await handleRoutesFile(f);
  el.fileRoutes.value = "";
});

// drop
el.dzRoutes.addEventListener("drop", async e => {
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) await handleRoutesFile(f);
});

async function handleRoutesFile(file) {
  try {
    // Check if PapaParse is available
    if (typeof Papa === 'undefined') {
      alert("CSV parser library not loaded. Please refresh the page.");
      return;
    }

    const txt = await file.text();
    if (!txt || !txt.trim()) {
      alert("File is empty.");
      return;
    }

    if (file.name.toLowerCase().endsWith(".csv")) {
      // CSV: From,To,DistanceKm
      const parsed = Papa.parse(txt.trim(), {
        skipEmptyLines: true,
        header: false
      });
      
      if (parsed.errors && parsed.errors.length > 0) {
        console.error("CSV parsing errors:", parsed.errors);
      }

      const data = parsed.data || [];
      
      if (data.length <= 1) {
        alert("CSV file must have at least a header row and one data row.");
        return;
      }

      for (let i = 1; i < data.length; i++) {
        const r = data[i] || [];
        if (!r || r.length < 3) continue;
        
        const from = (r[0] || "").trim();
        const to   = (r[1] || "").trim();
        const dist = parseFloat((r[2] || "").trim());
        if (from && to && Number.isFinite(dist) && dist >= 0) {
          routesDraft.push({from, to, distance: dist});
        }
      }
    } else if (file.name.toLowerCase().endsWith(".json")) {
      // JSON: [{from, to, distance} or {from, to, distanceKm}]
      const arr = JSON.parse(txt);
      if (Array.isArray(arr)) {
        arr.forEach(r => {
          const from = (r.from || "").trim();
          const to   = (r.to || "").trim();
          // Support both 'distance' and 'distanceKm' field names
          const dist = parseFloat((r.distanceKm || r.distance || "").toString());
          if (from && to && Number.isFinite(dist) && dist >= 0) {
            routesDraft.push({from, to, distance: dist});
          }
        });
      }
    } else {
      alert("Use .csv or .json for routes.");
      return;
    }

    if (routesDraft.length === 0) {
      alert("No valid routes found in file. Please check the format:\nCSV: From,To,DistanceKm\nJSON: [{from, to, distanceKm}]");
      return;
    }
    renderRoutesDraft();
    el.routesStatus.textContent = `${routesDraft.length} route(s) loaded. Click "Save routes to server" when ready.`;
  } catch (err) {
    console.error(err);
    alert("Failed to read routes file: " + err.message);
    if (el.routesStatus) {
      el.routesStatus.textContent = "Error loading file: " + err.message;
      el.routesStatus.style.color = "#dc2626";
    }
  }
}

// ============ ROUTES: SUBMIT TO BACKEND ============

el.uploadRoutesBtn.onclick = async () => {
  if (!routesDraft.length) {
    alert("No routes in draft to upload.");
    return;
  }

  try {
    // Server expects array directly and uses 'distanceKm' field name
    const routesArray = routesDraft.map(r => ({
      from: r.from,
      to: r.to,
      distanceKm: r.distance  // Convert 'distance' to 'distanceKm' for server
    }));

    const res = await apiPost("/admin/upload/routes", routesArray);
    if (res.error) {
      alert("Server error: " + res.error);
      return;
    }
    alert(`Saved ${res.saved || routesDraft.length} route(s) to server.`);
    el.routesStatus.textContent = `${res.saved || routesDraft.length} route(s) saved to server.`;
  } catch (err) {
    console.error(err);
    alert("Failed to upload routes: " + err.message);
  }
};
