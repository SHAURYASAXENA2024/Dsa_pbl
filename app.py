from flask import Flask, request, jsonify, send_from_directory, abort
from pathlib import Path

# ---------------- PATHS ----------------

BASE_DIR = Path(__file__).resolve().parent          # Current directory
FRONTEND_DIR = BASE_DIR                             # Files are in the root directory

app = Flask(__name__)

# Enable CORS for all routes
@app.after_request
def after_request(response):
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type,Authorization')
    response.headers.add('Access-Control-Allow-Methods', 'GET,PUT,POST,DELETE,OPTIONS')
    return response

# ---------------- IN-MEMORY DATA ----------------

WAREHOUSE_DATA = []   # list of {name, city, resource, quantity}
RELIEF_DATA = []      # list of {name, city, resource, quantity, people, urgency}
ROUTES_DATA = []      # list of {from, to, distanceKm}
ALLOC_DATA = {"allocations": [], "summary": {}}


# ================= FRONTEND ROUTES =================

# Home (index)
@app.route("/")
def home():
    return send_from_directory(FRONTEND_DIR, "index.html")


# Warehouse portal
@app.route("/warehouse")
def warehouse_page():
    return send_from_directory(FRONTEND_DIR, "warehouse.html")


# Relief portal
@app.route("/relief")
def relief_page():
    return send_from_directory(FRONTEND_DIR, "relief.html")


# Government login + dashboard
@app.route("/gov-login")
def gov_login_page():
    return send_from_directory(FRONTEND_DIR, "gov-login.html")


@app.route("/gov")
def gov_page():
    return send_from_directory(FRONTEND_DIR, "gov.html")


# Generic static files (CSS, JS, images)
# This route must come after all API routes to avoid conflicts
@app.route("/<path:filename>")
def static_files(filename):
    """
    Serves any file in the root directory, e.g.
      /style.css
      /warehouse.js
      /relief.js
      /gov.js
      /bg.png
    """
    file_path = FRONTEND_DIR / filename
    if file_path.exists() and file_path.is_file():
        return send_from_directory(FRONTEND_DIR, filename)
    else:
        abort(404)


# ================== API: WAREHOUSE ==================

@app.route("/warehouse/upload", methods=["POST"])
def upload_warehouse():
    """
    Expects JSON: { "warehouses": [ {name, city, resources:[{resource, quantity}]}, ... ] }
    OR: { "rows": [ {name, city, resource, quantity}, ... ] }
    Called by warehouse.js when you click 'Submit to Server'.
    """
    global WAREHOUSE_DATA
    data = request.get_json(silent=True) or {}
    
    cleaned = []
    
    # Handle warehouses format: { warehouses: [{name, city, resources: [...]}] }
    if "warehouses" in data:
        warehouses = data.get("warehouses", [])
        for w in warehouses:
            name = (w.get("name") or "").strip()
            city = (w.get("city") or "").strip()
            resources = w.get("resources", [])
            for r in resources:
                resource = (r.get("resource") or "").strip()
                qty = int(r.get("quantity") or 0)
                if name and city and resource and qty >= 0:
                    cleaned.append({
                        "name": name,
                        "city": city,
                        "resource": resource,
                        "quantity": qty
                    })
    # Handle rows format: { rows: [{name, city, resource, quantity}] }
    elif "rows" in data:
        rows = data.get("rows", [])
        for r in rows:
            name = (r.get("name") or "").strip()
            city = (r.get("city") or "").strip()
            resource = (r.get("resource") or "").strip()
            qty = int(r.get("quantity") or 0)
            if name and city and resource and qty >= 0:
                cleaned.append({
                    "name": name,
                    "city": city,
                    "resource": resource,
                    "quantity": qty
                })

    WAREHOUSE_DATA.extend(cleaned)
    return jsonify({"saved": len(cleaned)})


# ================== API: RELIEF ==================

@app.route("/relief/upload", methods=["POST"])
def upload_relief():
    """
    Expects JSON: { "areas": [ {name, city, people, urgency, resources:[{resource,quantity}]}, ... ] }
    Called by relief.js when you click 'Submit to Server'.
    """
    global RELIEF_DATA
    data = request.get_json(silent=True) or {}
    areas = data.get("areas", [])

    cleaned = []
    for a in areas:
        name = (a.get("name") or "").strip()
        city = (a.get("city") or "").strip()
        people = int(a.get("people") or 0)
        urgency = int(a.get("urgency") or 0)
        resources = a.get("resources") or []
        for r in resources:
            res_name = (r.get("resource") or "").strip()
            qty = int(r.get("quantity") or 0)
            if name and city and res_name and qty >= 0:
                cleaned.append({
                    "name": name,
                    "city": city,
                    "resource": res_name,
                    "quantity": qty,
                    "people": people,
                    "urgency": urgency,
                })

    RELIEF_DATA.extend(cleaned)
    return jsonify({"saved": len(cleaned)})


# ================== API: ROUTES ==================

@app.route("/admin/upload/routes", methods=["POST"])
def upload_routes():
    """
    Expects JSON: [ {from, to, distanceKm}, ... ]
    Called by warehouse.js AND relief.js for routes.csv/.json upload.
    """
    global ROUTES_DATA
    data = request.get_json(silent=True) or []

    cleaned = []
    for r in data:
        f = (r.get("from") or "").strip()
        t = (r.get("to") or "").strip()
        d = float(r.get("distanceKm") or 0)
        if f and t and d >= 0:
            cleaned.append({"from": f, "to": t, "distanceKm": d})

    ROUTES_DATA = cleaned
    return jsonify({"saved": len(cleaned)})


# ================== API: ALLOCATION (stub) ==================

@app.route("/admin/allocate", methods=["POST"])
def admin_allocate():
    """
    This is where you would call main.c and compute allocations using
    WAREHOUSE_DATA, RELIEF_DATA and ROUTES_DATA.

    For now, it just returns an empty allocation structure that the gov
    dashboard can still render without crashing.
    """
    global ALLOC_DATA, WAREHOUSE_DATA, RELIEF_DATA, ROUTES_DATA

    # ---- TODO: replace stub with real C integration ----
    ALLOC_DATA = {
        "allocations": [],
        "summary": {
            "totalRequested": 0,
            "totalAllocated": 0,
            "coveragePct": 0,
            "byResourceRequested": {},
            "byResourceAllocated": {}
        }
    }
    return jsonify(ALLOC_DATA)


@app.route("/public/allocations", methods=["GET"])
def public_allocations():
    """
    Government dashboard uses this to load latest allocations snapshot.
    """
    global ALLOC_DATA
    return jsonify(ALLOC_DATA)


# ================== MAIN ==================

if __name__ == "__main__":
    print("Frontend dir:", FRONTEND_DIR)
    app.run(debug=True)
