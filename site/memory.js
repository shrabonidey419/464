/* GEOG 464 memory.js: let your Leaflet map remember what a reader adds.
   (c) 2026 Luke Russell. All rights reserved. Students may copy and adapt it for GEOG 464.

   HOW TO USE
   1. Save this file as memory.js in the same folder as your index.html.
   2. In index.html, AFTER the script that makes your map, add:
        <script src="memory.js"></script>
        <script>addMemory(map, layerControl);</script>
      (use your own map and layer control names if they are different).
      The layer control is optional: without it, the readers' layer is simply always on.
   3. Change only the part marked CHANGE THIS PART below.

   TWO ROUTES, SAME CREDIT
   - Personal (default): points are saved in the reader's own browser (localStorage).
     They survive a reload; nobody else sees them. Nothing to set up.
   - Shared: paste your own Firebase web config below, publish the rules from the kit,
     and every reader sees every point within a second.

   THIS VERSION: readers add a missing grocery store. They tap the map, then fill a short form:
   store name (required), type, walking access and a comment.
*/

// ===== CHANGE THIS PART =====
const MEMORY = {
  layerName: "Added by readers",     // the name in the layer control
  colour: "#00796b",                 // dark teal: not the white dots of the official stores, not the station pinks
  // Store types and walking access a reader can choose. The key is saved, the label is shown.
  types: {
    supermarket: "Supermarket",
    depanneur:   "Dépanneur",
    fruiterie:   "Fruiterie",
    market:      "Market"
  },
  access: {
    easy: "Easy",
    ok:   "OK",
    hard: "Hard"
  },
  maxName: 80,                       // characters
  maxNote: 200,                      // characters, for the comment
  // Where points may go: south, north, west, east. null means anywhere.
  bounds: null,                      // e.g. { south: 45.40, north: 45.60, west: -73.75, east: -73.45 }
  storageKey: null,                  // personal route: null gives each page folder its own notebook
  position: "topright",              // where the panel sits: topright, topleft, bottomright, bottomleft
  collection: "points",              // shared route: the Firestore collection name
  // Shared route only: paste your Firebase web config here. Leave apiKey as PASTE for the personal route.
  firebaseConfig: {
    apiKey: "AIzaSyC-T59e8wZ-d2KAQQksf7QpMlPPj1mweZU",
    authDomain: "project-9205301661144409651.firebaseapp.com",
    projectId: "project-9205301661144409651",
    appId: "1:991969997990:web:dbcf9aa665529957697067"
  }
};
// ===== END OF THE PART TO CHANGE =====

const MEMORY_SDK = "https://www.gstatic.com/firebasejs/12.18.0/";   // pinned version

function addMemory(map, layerControl) {
  const shared = !String(MEMORY.firebaseConfig.apiKey).startsWith("PASTE");
  // Your github.io projects share one browser storage area, so each page folder gets its own key.
  const storageKey = MEMORY.storageKey || ("geog464-memory:" + location.pathname.replace(/[^/]*$/, ""));
  // The readers' stores get their own layer, with its own checkbox in the layer control.
  const layer = L.layerGroup().addTo(map);
  if (layerControl) layerControl.addOverlay(layer, swatchHtml() + MEMORY.layerName);
  let points = [];       // {id, lat, lng, name, type, access, note, uid, ts}
  let adding = false;    // "Add a store" mode: the next tap on the map places a store
  let myUid = "me";
  let fb = null;         // Firebase functions, shared route only
  const small = window.matchMedia("(max-width: 800px)").matches;   // a phone: keep the panel and form compact

  function swatchHtml() {
    return '<span aria-hidden="true" style="display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:6px;vertical-align:-1px;border:2px solid #fff;box-shadow:0 0 0 1px #333;background:' + MEMORY.colour + '"></span>';
  }

  // ---------- a small panel on the map ----------
  const Panel = L.Control.extend({
    onAdd() {
      const box = L.DomUtil.create("div", "memory-panel");
      box.style.cssText = "background:#fff;border-radius:8px;box-shadow:0 1px 4px rgba(0,0,0,.35);font-family:Arial,sans-serif;" +
        (small ? "padding:5px 6px;font-size:12px;max-width:140px" : "padding:8px 10px;font-size:14px;max-width:230px");
      // On a phone: a short button and the count only. The legend line is already in the layer list,
      // and downloading a GeoJSON file is a computer task, so those two are hidden.
      const hide = small ? "display:none;" : "";
      box.innerHTML =
        '<button type="button" data-m="add" style="width:100%;min-height:40px;font-weight:bold;cursor:pointer">' + addLabel() + '</button>' +
        '<div data-m="status" role="status" style="margin:' + (small ? "4px 0 0" : "6px 0") + '">Loading...</div>' +
        '<div data-m="legend" style="' + hide + 'margin:0 0 6px">' + swatchHtml() + MEMORY.layerName + '</div>' +
        '<button type="button" data-m="export" style="' + hide + 'width:100%;cursor:pointer">Download stores (GeoJSON)</button>';
      L.DomEvent.disableClickPropagation(box);
      return box;
    }
  });
  const panel = new Panel({ position: MEMORY.position || "topright" }).addTo(map).getContainer();
  const $ = (k) => panel.querySelector('[data-m="' + k + '"]');
  function status(text) { $("status").textContent = text; }
  function addLabel() { return small ? "+ Add a store" : "Add a missing grocery store"; }

  // Only stores are drawn: older points in the same collection without a store name are skipped.
  function stores() { return points.filter((p) => p.name); }

  function draw() {
    layer.clearLayers();
    const list = stores();
    for (const p of list) {
      L.circleMarker([p.lat, p.lng], { radius: 9, color: "#fff", weight: 2, fillColor: MEMORY.colour, fillOpacity: 0.95 })
        .bindPopup(() => popup(p)).addTo(layer);
    }
    const n = list.length + " store" + (list.length === 1 ? "" : "s");
    status(small ? n + " added by readers"
                 : (shared ? "Shared: " : "Saved in this browser: ") + n + " added by readers");
  }

  // A reader's words are typed by a stranger: show them with textContent, never innerHTML.
  function popup(p) {
    const box = document.createElement("div");
    const h = document.createElement("strong");
    h.textContent = p.name;
    const tag = document.createElement("div");
    tag.style.cssText = "font-size:12px;color:#555;margin-bottom:4px";
    tag.textContent = "Added by a reader";
    const t = document.createElement("div");
    t.textContent = "Type: " + (MEMORY.types[p.type] || p.type || "unknown");
    const a = document.createElement("div");
    a.textContent = "Walking access: " + (MEMORY.access[p.access] || p.access || "unknown");
    const n = document.createElement("div");
    n.style.marginTop = "4px";
    n.textContent = p.note ? "Comment: " + p.note : "(no comment)";
    box.append(h, tag, t, a, n);
    if (!shared || p.uid === myUid) {
      const del = document.createElement("button");
      del.type = "button"; del.textContent = "Delete my store"; del.style.marginTop = "6px";
      del.addEventListener("click", () => remove(p.id));
      box.append(del);
    }
    return box;
  }

  // ---------- personal route: localStorage ----------
  function loadLocal() {
    try { points = JSON.parse(localStorage.getItem(storageKey) || "[]"); }
    catch (e) { points = []; }
    draw();
  }
  function saveLocal() {
    try { localStorage.setItem(storageKey, JSON.stringify(points)); return true; }
    catch (e) { status("This browser would not save it (private mode?)"); return false; }
  }

  // ---------- shared route: Firebase ----------
  async function startShared() {
    status("Connecting...");
    try {
      const app = await import(MEMORY_SDK + "firebase-app.js");
      const fs = await import(MEMORY_SDK + "firebase-firestore.js");
      const au = await import(MEMORY_SDK + "firebase-auth.js");
      const fapp = app.initializeApp(MEMORY.firebaseConfig);
      const db = fs.getFirestore(fapp);
      const auth = au.getAuth(fapp);
      await au.signInAnonymously(auth);            // a random, anonymous id for this browser
      myUid = auth.currentUser.uid;
      fb = { fs, db };
      const q = fs.query(fs.collection(db, MEMORY.collection), fs.orderBy("ts", "desc"), fs.limit(500));
      fs.onSnapshot(q, (snap) => {
        points = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        draw();
      }, (err) => status("The database said no: " + (err.code || err.message)));
    } catch (err) {
      console.error(err);
      status("Could not reach the database: " + (err.code || err.message));
    }
  }

  // ---------- adding and removing ----------
  function inside(lat, lng) {
    const b = MEMORY.bounds;
    return !b || (lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east);
  }

  async function add(lat, lng, store) {
    const name = (store.name || "").trim().slice(0, MEMORY.maxName);
    const note = (store.note || "").trim().slice(0, MEMORY.maxNote);
    const type = store.type, access = store.access;
    lat = Math.round(lat * 1e5) / 1e5; lng = Math.round(lng * 1e5) / 1e5;   // about 1 m
    if (!inside(lat, lng)) { status("That is outside this map's area"); return; }
    if (!name) { status("The store needs a name"); return; }
    if (!MEMORY.types[type]) { status("Choose a type of store"); return; }
    if (!MEMORY.access[access]) { status("Choose the walking access"); return; }
    if (!map.hasLayer(layer)) layer.addTo(map);   // the reader should see the store they just added
    if (shared) {
      if (!fb) { status("Not connected yet"); return; }
      try {
        await fb.fs.addDoc(fb.fs.collection(fb.db, MEMORY.collection),
          { lat, lng, name, type, access, note, uid: myUid, ts: fb.fs.serverTimestamp() });
      } catch (err) {
        status(err.code === "permission-denied" ? "The rules said no" : "Not saved: " + (err.code || err.message));
      }
    } else {
      points.unshift({ id: "p" + Date.now(), lat, lng, name, type, access, note, uid: "me", ts: Date.now() });
      if (saveLocal()) draw(); else points.shift();   // not saved: do not pretend it was
    }
  }

  async function remove(id) {
    map.closePopup();
    if (shared) {
      try { await fb.fs.deleteDoc(fb.fs.doc(fb.db, MEMORY.collection, id)); }
      catch (err) { status("Not deleted: " + (err.code || err.message)); }
    } else {
      const before = points;
      points = points.filter((p) => p.id !== id);
      if (saveLocal()) draw(); else points = before;   // not deleted: keep showing it
    }
  }

  // "Add a store" switches on adding for ONE tap. While it is on, memory.js catches that tap
  // before Leaflet sees it, so your map's own click actions (nearest place, popups) do not also fire.
  function setAdding(on) {
    adding = on;
    $("add").textContent = on
      ? (small ? "Tap the map (or here to cancel)" : "Now tap the map where the store is (or press again to cancel)")
      : addLabel();
    map.getContainer().style.cursor = on ? "crosshair" : "";
  }
  $("add").addEventListener("click", () => setAdding(!adding));

  map.getContainer().addEventListener("click", (ev) => {
    if (!adding) return;
    if (ev.target.closest(".leaflet-control, .leaflet-popup")) return;   // clicks on panels and popups pass through
    ev.stopPropagation();                    // your other map click handlers do not run for this click
    setAdding(false);
    openForm(map.mouseEventToLatLng(ev));
  }, true);                                  // true = catch it on the way in, before Leaflet

  // ---------- the form: name (required), type, walking access, comment ----------
  let formCount = 0;   // gives each form's fields their own ids, so the labels point at the right field
  function openForm(latlng) {
    const id = "memf" + (++formCount) + "-";
    const form = document.createElement("form");
    form.noValidate = true;                  // we show our own, clearer error message
    form.style.cssText = small ? "font:13px Arial,sans-serif" : "font:14px Arial,sans-serif;min-width:200px";
    // font-size 16px on the fields stops iPhones from zooming the page in when a field is tapped.
    const fieldCss = "display:block;width:100%;box-sizing:border-box;font:inherit;" +
      (small ? "margin:1px 0 5px;font-size:16px" : "margin:2px 0 8px");

    function label(forId, text) {
      const l = document.createElement("label");
      l.htmlFor = forId; l.textContent = text; l.style.fontWeight = "bold";
      return l;
    }
    function select(fieldId, options) {
      const s = document.createElement("select");
      s.id = fieldId; s.style.cssText = fieldCss;
      for (const [k, text] of Object.entries(options)) {
        const o = document.createElement("option"); o.value = k; o.textContent = text; s.append(o);
      }
      return s;
    }

    const title = document.createElement("strong");
    title.textContent = "Add a missing grocery store";
    title.style.cssText = "display:block;margin-bottom:6px";

    const name = document.createElement("input");
    name.id = id + "name"; name.type = "text"; name.maxLength = MEMORY.maxName;
    name.autocomplete = "off"; name.style.cssText = fieldCss;
    name.setAttribute("aria-required", "true");
    name.setAttribute("aria-describedby", id + "err");
    const err = document.createElement("div");
    err.id = id + "err"; err.setAttribute("role", "alert");
    err.style.cssText = "color:#b00020;font-weight:bold;margin:-4px 0 8px";

    const type = select(id + "type", MEMORY.types);
    const access = select(id + "access", MEMORY.access);

    const note = document.createElement("textarea");
    note.id = id + "note"; note.maxLength = MEMORY.maxNote; note.rows = small ? 2 : 3;
    note.placeholder = "Optional. No names of people, please.";
    note.style.cssText = fieldCss + ";resize:vertical";
    const count = document.createElement("div");
    count.style.cssText = "font-size:12px;color:#555;margin:-6px 0 8px;text-align:right";
    const updateCount = () => { count.textContent = note.value.length + " / " + MEMORY.maxNote; };
    note.addEventListener("input", updateCount); updateCount();

    const ok = document.createElement("button"); ok.type = "submit"; ok.textContent = "Save store";
    ok.style.cssText = "min-height:36px;font-weight:bold;cursor:pointer;margin-right:6px";
    const cancel = document.createElement("button"); cancel.type = "button"; cancel.textContent = "Cancel";
    cancel.style.cssText = "min-height:36px;cursor:pointer";
    cancel.addEventListener("click", () => map.closePopup());

    function showError(text) {
      err.textContent = text;
      name.setAttribute("aria-invalid", text ? "true" : "false");
      name.style.outline = text ? "2px solid #b00020" : "";
    }
    name.addEventListener("input", () => { if (name.value.trim()) showError(""); });

    form.append(
      title,
      label(name.id, "Store name (required)"), name, err,
      label(type.id, "Type"), type,
      label(access.id, "Walking access"), access,
      label(note.id, "Comment"), note, count,
      ok, cancel
    );
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      if (!name.value.trim()) {
        showError("Please type the store's name. It is required.");
        name.focus();
        return;
      }
      map.closePopup();
      add(latlng.lat, latlng.lng, { name: name.value, type: type.value, access: access.value, note: note.value });
    });
    if (small) {
      // On a phone: narrower, at most 45% of the screen tall (the rest scrolls inside the popup),
      // and the map pans so the form stays clear of the buttons in the top corners.
      L.popup({
        minWidth: 180, maxWidth: Math.min(260, window.innerWidth - 70),
        maxHeight: Math.round(window.innerHeight * 0.45),
        autoPanPaddingTopLeft: L.point(10, 150), autoPanPaddingBottomRight: L.point(10, 10)
      }).setLatLng(latlng).setContent(form).openOn(map);
      // No automatic focus: it would open the keyboard at once and push the form off the screen.
    } else {
      L.popup({ minWidth: 220, maxWidth: 280 }).setLatLng(latlng).setContent(form).openOn(map);
      setTimeout(() => name.focus(), 50);
    }
  }

  // ---------- download what is on the map ----------
  $("export").addEventListener("click", () => {
    const gj = { type: "FeatureCollection", features: stores().map((p) => ({
      type: "Feature", geometry: { type: "Point", coordinates: [p.lng, p.lat] },
      properties: {
        name: p.name,
        type: MEMORY.types[p.type] || p.type,
        walking_access: MEMORY.access[p.access] || p.access,
        comment: p.note,
        source: MEMORY.layerName
      } })) };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(gj, null, 2)], { type: "application/geo+json" }));
    a.download = "reader-grocery-stores.geojson"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  if (shared) startShared(); else loadLocal();
  return { get points() { return points; }, get shared() { return shared; } };   // handy for testing
}
