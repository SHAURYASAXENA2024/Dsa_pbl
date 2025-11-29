/* ========= SARA — Relief Center Portal ========= */
import { API_PATHS, api, $, parsePairs, toast } from "./api.js";

/* ----- state ----- */
let draft = [];            // table rows
let tempLoadedNeeds = [];  // parsed relief rows waiting to be added
let loadedRoutes = [];     // parsed routes edges

/* ----- elements ----- */
const el = {
  name: $("#rName"),
  city: $("#rCity"),
  people: $("#rPeople"),
  urg: $("#rUrg"),
  pairs: $("#rPairs"),

  addQuick: $("#addQuick"),
  clearDraft: $("#clearDraft"),

  needsDz: $("#needsDz"),
  needsFile: $("#needsFile"),
  addLoaded: $("#addLoaded"),

  routesDz: $("#routesDz"),
  routesFile: $("#routesFile"),
  saveRoutes: $("#saveRoutes"),
  routesMsg: $("#routesMsg"),

  tableBody: $("#draft tbody"),
  submit: $("#submit"),
  msg: $("#msg")
};

/* ================= Quick Add ================= */

el.addQuick.onclick = () => {
  const name = el.name.value.trim();
  const city = el.city.value.trim();
  const people = parseInt(el.people.value || "0", 10) || 0;
  const urgency = parseInt(el.urg.value || "0", 10) || 0;
  const needs = parsePairs(el.pairs.value.trim(), ";", ":"); // "Food:120; Water:60"

  if (!name || !city || !needs.length) {
    alert("Please provide Name, City, and at least one Need:Qty");
    return;
  }

  needs.forEach(n => {
    draft.push({
      name,
      city,
      resource: n.resource,
      quantity: n.quantity,
      people,
      urgency
    });
  });

  el.name.value = "";
  el.city.value = "";
  el.people.value = "";
  el.urg.value = "";
  el.pairs.value = "";
  renderDraft();
  toast("Added to draft");
};

el.clearDraft.onclick = () => {
  draft = [];
  renderDraft();
};

/* ================= Relief CSV / JSON ================= */

["dragenter", "dragover"].forEach(evt =>
  el.needsDz.addEventListener(evt, e => {
    e.preventDefault();
    el.needsDz.classList.add("dragover");
  })
);
["dragleave", "drop"].forEach(evt =>
  el.needsDz.addEventListener(evt, e => {
    e.preventDefault();
    el.needsDz.classList.remove("dragover");
  })
);

el.needsDz.addEventListener("click", () => el.needsFile.click());

el.needsDz.addEventListener("drop", async e => {
  const f = e.dataTransfer.files?.[0];
  if (f) await handleNeedsFile(f);
});

el.needsFile.onchange = async e => {
  const f = e.target.files?.[0];
  if (f) await handleNeedsFile(f);
  el.needsFile.value = "";
};

async function handleNeedsFile(file) {
  try {
    const text = await file.text();
    let out = [];

    if (file.name.toLowerCase().endsWith(".csv")) {
      // AreaName,City,Resource1,Qty1,Resource2,Qty2,Resource3,Qty3,People,Urgency
      const parsed = Papa.parse(text.trim());
      const rows = parsed.data;

      for (let i = 1; i < rows.length; i++) {
        const r = rows[i] || [];
        const name = (r[0] || "").trim();
        const city = (r[1] || "").trim();
        const people = parseInt(r[8] || "0", 10) || 0;
        const urgency = parseInt(r[9] || "0", 10) || 0;

        const res = [];
        for (let j = 2; j <= 6; j += 2) {
          const rn = (r[j] || "").trim();
          const q = parseInt(r[j + 1] || "", 10);
          if (rn && Number.isFinite(q) && q >= 0) {
            res.push({ resource: rn, quantity: q });
          }
        }

        if (name && city && res.length) {
          res.forEach(n => {
            out.push({
              name,
              city,
              resource: n.resource,
              quantity: n.quantity,
              people,
              urgency
            });
          });
        }
      }
    } else if (file.name.toLowerCase().endsWith(".json")) {
      // [{name, city, people, urgency, resources:[{resource,quantity}]}]
      const arr = JSON.parse(text);
      if (Array.isArray(arr)) {
        arr.forEach(a => {
          const name = String(a.name || "").trim();
          const city = String(a.city || "").trim();
          const people = parseInt(a.people || "0", 10) || 0;
          const urgency = parseInt(a.urgency || "0", 10) || 0;

          (a.resources || []).forEach(n => {
            if (!name || !city || !n.resource) return;
            out.push({
              name,
              city,
              resource: n.resource,
              quantity: +n.quantity || 0,
              people,
              urgency
            });
          });
        });
      }
    } else {
      throw new Error("Use .csv or .json");
    }

    tempLoadedNeeds = out;
    el.addLoaded.disabled = tempLoadedNeeds.length === 0;
    toast(`${tempLoadedNeeds.length} row(s) parsed. Click "Add loaded rows".`);
  } catch (err) {
    alert(err.message || "Failed to parse file");
  }
}

el.addLoaded.onclick = () => {
  draft = draft.concat(tempLoadedNeeds);
  tempLoadedNeeds = [];
  el.addLoaded.disabled = true;
  renderDraft();
  toast("Loaded rows added to draft");
};

/* ================= Routes CSV / JSON (same as warehouse) ================= */

["dragenter", "dragover"].forEach(evt =>
  el.routesDz.addEventListener(evt, e => {
    e.preventDefault();
    el.routesDz.classList.add("dragover");
  })
);
["dragleave", "drop"].forEach(evt =>
  el.routesDz.addEventListener(evt, e => {
    e.preventDefault();
    el.routesDz.classList.remove("dragover");
  })
);

el.routesDz.addEventListener("click", () => el.routesFile.click());

el.routesDz.addEventListener("drop", async e => {
  const f = e.dataTransfer.files?.[0];
  if (f) await handleRoutesFile(f);
});

el.routesFile.onchange = async e => {
  const f = e.target.files?.[0];
  if (f) await handleRoutesFile(f);
  el.routesFile.value = "";
};

async function handleRoutesFile(file) {
  try {
    const text = await file.text();
    let edges = [];

    if (file.name.toLowerCase().endsWith(".csv")) {
      const parsed = Papa.parse(text.trim());
      const rows = parsed.data;
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i] || [];
        const from = String(r[0] || "").trim();
        const to = String(r[1] || "").trim();
        const dist = parseFloat(r[2] || "0");
        if (from && to && Number.isFinite(dist) && dist >= 0) {
          edges.push({ from, to, distance: dist });
        }
      }
    } else if (file.name.toLowerCase().endsWith(".json")) {
      const arr = JSON.parse(text);
      if (Array.isArray(arr)) {
        edges = arr
          .map(e => ({
            from: String(e.from || "").trim(),
            to: String(e.to || "").trim(),
            distance: +e.distance || 0
          }))
          .filter(e => e.from && e.to && e.distance >= 0);
      }
    } else {
      throw new Error("Use .csv or .json");
    }

    loadedRoutes = edges;
    el.routesMsg.textContent =
      `${edges.length} route(s) parsed. Click "Save routes to server".`;
    toast("Routes file parsed");
  } catch (err) {
    alert(err.message || "Failed to parse routes file");
  }
}

el.saveRoutes.onclick = async () => {
  if (!loadedRoutes.length) {
    alert("No routes loaded yet.");
    return;
  }
  try {
    const res = await api.post(API_PATHS.routesUpload, loadedRoutes);
    if (res?.error) {
      alert("Server error: " + res.error);
      return;
    }
    el.routesMsg.textContent =
      `Saved ${res?.saved ?? loadedRoutes.length} route(s) to server.`;
    toast("Routes saved to server");
    loadedRoutes = [];
  } catch (err) {
    alert("Network error: " + err.message);
  }
};

/* ================= Draft table + submit ================= */

function renderDraft() {
  el.tableBody.innerHTML = "";
  if (!draft.length) return;

  draft.forEach((r, i) => {
    const tr = document.createElement("tr");
    tr.innerHTML =
      `<td>${i + 1}</td>` +
      `<td>${r.name}</td>` +
      `<td>${r.city}</td>` +
      `<td>${r.resource}</td>` +
      `<td>${r.quantity}</td>` +
      `<td>${r.people}</td>` +
      `<td>${r.urgency}</td>`;
    el.tableBody.appendChild(tr);
  });
}

function groupAreas(flat) {
  const map = new Map(); // key: name|city|people|urgency
  flat.forEach(r => {
    const key = `${r.name}__${r.city}__${r.people}__${r.urgency}`;
    if (!map.has(key)) {
      map.set(key, {
        name: r.name,
        city: r.city,
        people: r.people,
        urgency: r.urgency,
        resources: []
      });
    }
    map.get(key).resources.push({
      resource: r.resource,
      quantity: r.quantity
    });
  });
  return Array.from(map.values());
}

el.submit.onclick = async () => {
  if (!draft.length) {
    alert("Nothing to submit.");
    return;
  }

  const payload = { areas: groupAreas(draft) };
  const res = await api.post(API_PATHS.reliefUpload, payload);
  if (res?.error) return;

  toast("Relief center data submitted ✔");
  el.msg.textContent = "Submitted ✔";
  draft = [];
  renderDraft();
};
