// How far is the metro? The map page: metro stations, walk areas and walking routes to grocery stores.
//
// HOW THIS FILE IS ORGANISED
// This script runs once, top to bottom, when map.html loads it. It uses Leaflet (the "L" object),
// a library for web maps. In order, it:
//   1. makes the map and its basemap,
//   2. sets up colours and the walking-distance helpers,
//   3. makes two map layers (stations, walk areas) that start empty,
//   4. adds the wheelchair checkbox and the legend,
//   5. downloads the data files with fetch() and fills the layers once they arrive,
//   6. sets up the two search boxes (by grocery store, by station),
//   7. sets up the search panel and its button.
// fetch() does not wait: the rest of the file keeps running while the files download.
// That is why the code uses .then(...) and Promise.all([...]) - they say "run this once the files are in".

// ---- Page setup: is this a phone? ----
// PHONE is a "media query": PHONE.matches is true when the window is 800 px wide or less.
// document.body.dataset.panel sets the body's data-panel="..." attribute; the CSS uses it to show a panel.
// On a computer the search panel is open when the page loads; on a phone the map starts on its own.
// Set before the map is made, so the map is sized for the panel from the start.
const PHONE = window.matchMedia('(max-width: 800px)');
if (!PHONE.matches) { document.body.dataset.panel = 'search'; }

// ---- The map ----
// L.map('map', ...) puts a map inside the page element with id="map".
// setView([lat, lon], 12) centres it on downtown Montréal at zoom level 12 (higher = closer in).
// preferCanvas draws every circle on one canvas instead of one page element
// per marker, which keeps the map fast with many points.
// zoomControl: false removes the default zoom buttons from the top, so they can go at the bottom (below).
const map = L.map('map', { preferCanvas: true, zoomControl: false }).setView([45.50067037889345, -73.57793888179032], 12);

// The basemap: small square OpenStreetMap images ("tiles"). Leaflet fills in {z} (zoom), {x} and {y}
// to ask for the tiles it needs. The attribution is the credit line OpenStreetMap requires.
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

// ---- Panes: which layers are drawn on top of which ----
// A pane is a see-through sheet on the map. A higher zIndex means the sheet sits higher in the stack.
// Drawing order, bottom to top: basemap, walk areas, the station box's chosen walk area,
// then (on the default canvas) routes, stations, the station box's stores and the search result.
// The two area panes ignore the mouse, so clicks reach the stations above them.
map.createPane('walkAreas');
map.getPane('walkAreas').style.zIndex = 350;
map.getPane('walkAreas').style.opacity = 0.4;         // the whole pane is see-through, so overlapping areas do not get darker
map.getPane('walkAreas').style.pointerEvents = 'none';
map.createPane('pickedArea');
map.getPane('pickedArea').style.zIndex = 360;
map.getPane('pickedArea').style.pointerEvents = 'none';

// ---- Colours ----
// PART 8: one colour per metro line.
// An object used as a lookup table: colours['Green'] gives '#16e164'. The station rings, routes and legend use it.
const colours = { Green: '#16e164', Yellow: 'rgb(225, 235, 28)', Orange: 'rgb(255, 128, 0)', Blue: '#0072ce' };
// AREA_COLOUR is not a metro line colour: it fills the "5-minute walk areas" layer (walkAreaLayer, below)
// and that layer's square in the legend (updateLegend, below), in the page's navy.
const AREA_COLOUR = '#1F2D5A';


// Graduated colour for grocery counts, light to dark.
// colourFor(value) takes a number of grocery stores and returns a colour as text.
// The checks run top to bottom and the first one that is true wins, so 12 gets the "10 or more" colour.
function colourFor(value) {
  if (value >= 15) return '#630a3f';
  if (value >= 10) return '#a51f68';
  if (value >= 5)  return '#d94f8e';
  if (value >= 1)  return '#f295bd';
  if (value == 0)  return '#d9d9d9';   // grey: no stores, not just a low count
  return '#d8cdbc';
}
// The legend's rows for the fill colours: each row is [a number in that class, the label to show].
// updateLegend passes the number to colourFor to get the row's colour.
const COUNT_CLASSES = [[15, '15 or more'], [10, '10 to 14'], [5, '5 to 9'], [1, '1 to 4'], [0, 'none']];

// ---- Walking distances ----
// Every distance below is a real walk on the OpenStreetMap street network, worked out in
// notebooks/walkNetwork.ipynb. Walks longer than WALK_LIMIT_M were not worked out: for those
// the files leave walk_m empty (null) and keep the straight-line distance.
const RADIUS_M = 500;          // the walk areas and the grocery counts
const WALK_LIMIT_M = 1600;     // about a 20-minute walk
const WALK_M_PER_MIN = 80;     // about 4.8 km/h, an average walking pace
const DETOUR_COLOUR = '#d7191c';   // a walk more than 1.5 times the straight line

// minutes(m) turns a walk in metres into whole minutes of walking, rounded, and never less than 1.
// Example: minutes(420) is 5.
function minutes(m) {
  return Math.max(1, Math.round(m / WALK_M_PER_MIN));
}

// "420 m walk, about 5 min (300 m in a straight line)", plus the detour when there is one.
// walkText(p) takes a feature's properties (p) and returns that sentence as plain text,
// for the buttons in the result lists. === null checks for "no walk was worked out".
function walkText(p) {
  if (p.walk_m === null) {
    return 'more than a ' + WALK_LIMIT_M + ' m walk (' + p.straight_m + ' m in a straight line)';
  }
  let text = p.walk_m + ' m walk, about ' + minutes(p.walk_m) + ' min (' + p.straight_m + ' m in a straight line)';
  if (p.detour_flag) { text += ', a detour: ' + p.detour + ' times the straight line'; }
  return text;
}

// The same, as popup HTML, with the detour in red.
// walkHtml(p) returns HTML text: <br> is a line break and <b> is bold. Popups show it as formatted text.
function walkHtml(p) {
  if (p.walk_m === null) {
    return 'More than a ' + WALK_LIMIT_M + ' m walk, so the straight line is shown: ' + p.straight_m + ' m';
  }
  let html = p.walk_m + ' m walk, about ' + minutes(p.walk_m) + ' min<br>' + p.straight_m + ' m in a straight line';
  if (p.detour_flag) {
    html += '<br><b style="color:' + DETOUR_COLOUR + '">Detour: the walk is ' + p.detour + ' times the straight line</b>';
  }
  return html;
}

// Draw the walk (red when it is a detour), or a dashed straight line when there is no walk.
// lonLats is the route as [[lon, lat], ...], or null.
// The other inputs: layer = where to draw it, p = the properties (for detour_flag),
// from / to = the two ends for the dashed line, colour = the metro line colour.
// GeoJSON stores points as [lon, lat] but Leaflet wants (lat, lon), so .map() swaps each pair.
// It returns the line it drew, so the caller can zoom to it with getBounds().
function drawRoute(layer, lonLats, p, from, to, colour) {
  if (!lonLats) {
    return L.polyline([from, to], { color: colour, weight: 3, dashArray: '6 6', interactive: false }).addTo(layer);
  }
  const latLngs = lonLats.map(function (c) { return L.latLng(c[1], c[0]); });
  L.polyline(latLngs, { color: '#000', weight: 6, opacity: 0.5, interactive: false }).addTo(layer);   // dark edge, so a yellow line shows
  return L.polyline(latLngs, { color: p.detour_flag ? DETOUR_COLOUR : colour, weight: 3, interactive: false }).addTo(layer);
}

// ---- The two map layers: metro stations and 5-minute walk areas ----
// Both layers start empty (L.geoJSON(null, ...)). The data is added later, once the files load.
// layerControl is the box of checkboxes on the map that turns each layer on and off.
// On a phone the layer list folds into a small icon (tap it to open), so it does not cover the map.
const layerControl = L.control.layers(null, {}, { collapsed: window.matchMedia('(max-width: 800px)').matches }).addTo(map);
const wheelchair = {};   // station name -> 'Yes' or 'No', from metro_stations.geojson

// PART 7: one symbol per station. Fill = open grocery stores within a 500 m walk,
// ring = metro line. Wheelchair access is in the popup and the "accessible only" checkbox.
// Leaflet calls stationSymbol once for each station point, giving it the feature and its position.
// It returns two circles stacked as one symbol: a larger dark one underneath, and the coloured one on top.
// "|| '#5639ce'" is a fallback colour for a line name that is not in the colours object.
function stationSymbol(feature, latlng) {
  const p = feature.properties;
  return L.featureGroup([
    L.circleMarker(latlng, { radius: 10, stroke: false, fillColor: '#222', fillOpacity: 1 }),   // thin dark edge, so a yellow ring shows on a light map
    L.circleMarker(latlng, { radius: 7.5, color: colours[p.line] || '#5639ce', weight: 3, opacity: 1, fillColor: colourFor(p.walk_count), fillOpacity: 1 })
  ]);
}

// The station layer. pointToLayer says how to draw each point (stationSymbol, above).
// onEachFeature runs once per station and attaches its popup.
// The popup is built by a function, so it is only made when someone clicks the station.
const stationLayer = L.geoJSON(null, {
  pointToLayer: stationSymbol,
  // PART 8: a popup built from the properties the notebooks wrote.
  onEachFeature: function (feature, layer) {
    const p = feature.properties;
    layer.bindPopup(function () {
      const div = document.createElement('div');
      div.innerHTML = '<b>' + p.station + '</b><br>Line: ' + p.line + '<br>Wheelchair access: ' + (wheelchair[p.station] || 'unknown') +
        '<br>Open grocery stores within a ' + RADIUS_M + ' m walk: ' + p.walk_count +
        '<br>Within ' + RADIUS_M + ' m in a straight line: ' + p.straight_count + '<br>';
      // The button shows this station's stores in the station box, the same as typing its name there.
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'popup-button';
      button.textContent = 'Show grocery stores within ' + RADIUS_M + ' m';
      button.addEventListener('click', function () { showStationStores(p.station); });
      div.appendChild(button);
      return div;
    });
  }
}).addTo(map);
layerControl.addOverlay(stationLayer, 'Metro stations');

// Every station's walk area together: the blank space between them is more than a 5-minute walk
// from the metro. Off when the page opens.
// It is not added to the map here (no .addTo(map)), which is why it starts off; the layer switcher turns it on.
// It draws in the 'walkAreas' pane made above, so it sits under the stations and is see-through.
const walkAreaLayer = L.geoJSON(null, {
  pane: 'walkAreas',
  renderer: L.svg({ pane: 'walkAreas' }),
  interactive: false,
  style: { stroke: false, fillColor: AREA_COLOUR, fillOpacity: 1 }
});
layerControl.addOverlay(walkAreaLayer, '5-minute walk areas (500 m)');

// ---- Wheelchair checkbox: show only the stations you can use with a wheelchair ----
// It filters the stations and, when that layer is on, their walk areas.
// filtered keeps every layer together with its full list of features, so the filter can always
// start again from the full list. The lists are filled in once the files load.
const accessibleBox = document.getElementById('accessibleOnly');
const filtered = [{ layer: stationLayer, features: [] }, { layer: walkAreaLayer, features: [] }];

// accessibleOnly(features) returns the list unchanged when the box is not ticked,
// or only the features whose station has wheelchair access 'Yes' when it is.
function accessibleOnly(features) {
  if (!accessibleBox.checked) { return features; }
  return features.filter(function (f) { return wheelchair[f.properties.station] === 'Yes'; });
}

// applyAccessFilter() redraws both layers: it empties each one and adds back only the features
// that pass accessibleOnly. Then it fixes the drawing order, updates the legend, and writes
// "X of Y metro stations shown" in the status line. It runs when the checkbox changes and once the files load.
// The "? ... : ..." is a short if/else: the text before the colon when the box is ticked, the text after when it is not.
function applyAccessFilter() {
  filtered.forEach(function (s) {
    s.layer.clearLayers();
    s.layer.addData(accessibleOnly(s.features));
  });
  restack();
  updateLegend();
  const access = Object.values(wheelchair);
  if (access.length === 0) { return; }   // the stations are not in yet
  const yes = access.filter(function (a) { return a === 'Yes'; }).length;
  document.getElementById('status').textContent = accessibleBox.checked
    ? yes + ' of ' + access.length + ' metro stations shown: only the wheelchair-accessible ones'
    : access.length + ' of ' + access.length + ' metro stations shown';
}

accessibleBox.addEventListener('change', applyAccessFilter);

// Keep the canvas in order after anything is drawn: stations above routes,
// the station box's stores above the stations, the search result above everything.
// restack() moves each of those layers to the top, in that order; the last one moved ends up on top.
// picked and searchLayer are made further down; that is fine, because restack only runs after they exist.
function restack() {
  stationLayer.bringToFront();
  if (picked) { picked.markers.bringToFront(); }
  searchLayer.bringToFront();
}

// ---- One legend that follows the layer switcher ----
// It folds up behind a "Legend" button, closed on a phone so it does not cover the small map.
// legend is a Leaflet control (a box fixed in a corner of the map). Leaflet calls legend.onAdd once,
// when the legend is added to the map; onAdd builds the box and returns it.
// legendDiv and legendBody start as null and are kept so updateLegend can change the box later.
let legendDiv = null;
let legendBody = null;
const legend = L.control({ position: 'bottomright' });
legend.onAdd = function () {
  legendDiv = L.DomUtil.create('div', 'legend');
  const details = L.DomUtil.create('details', '', legendDiv);
  details.open = !window.matchMedia('(max-width: 800px)').matches;
  L.DomUtil.create('summary', '', details).textContent = 'Legend';
  legendBody = L.DomUtil.create('div', 'legend-body', details);
  // Tapping or scrolling the legend should not drag or zoom the map underneath.
  L.DomEvent.disableClickPropagation(legendDiv);
  L.DomEvent.disableScrollPropagation(legendDiv);
  updateLegend();
  return legendDiv;
};

// updateLegend() rewrites the legend so it only explains the layers that are on the map now.
// It collects one block of HTML per visible layer in parts, then joins them.
// When no layer is on, it hides the whole legend.
function updateLegend() {
  if (!legendDiv) { return; }
  const parts = [];
  if (map.hasLayer(stationLayer)) {
    parts.push('<strong>Metro stations</strong><br>Fill: open grocery stores within a ' + RADIUS_M + ' m walk<br>' +
      COUNT_CLASSES.map(function (r) {
        return '<span style="background:' + colourFor(r[0]) + '"></span>' + r[1];
      }).join('<br>') +
      '<br>Ring: metro line<br>' +
      Object.keys(colours).map(function (k) {
        return '<span class="ring" style="border-color:' + colours[k] + '"></span>' + k;
      }).join('<br>'));
  }
  if (map.hasLayer(walkAreaLayer)) {
    parts.push('<span class="area" style="background:' + AREA_COLOUR + '"></span>Within a ' + RADIUS_M + ' m walk of ' +
      (accessibleBox.checked ? 'a wheelchair-accessible station' : 'a station'));
  }
  legendBody.innerHTML = parts.join('<br><br>');
  legendDiv.style.display = parts.length ? '' : 'none';
}

legend.addTo(map);
// When the reader ticks or unticks a layer in the layer switcher, update the legend to match.
map.on('overlayadd overlayremove', updateLegend);

// ---- Load the stations ----
// metro_stations.geojson (written by notebooks/MetroStops.ipynb): wheelchair access. MetroNearestGroceryWalk.geojson: each station, its grocery
// counts and its closest store by walking (also used by the station box).
// Each fetch follows the same steps: download the file, stop with an error if the server says no
// (response.ok is false), read it as JSON, then use the data. If any step fails, .catch writes a
// message on the page and the details in the browser console.
// accessLoaded and stationsLoaded are promises: values that say "this file has finished loading".
let stationResults = [];
const stationLatLngs = {};   // station name -> position, for a store's straight line to its station

// File 1: fills the wheelchair lookup, station name -> 'Yes' or 'No'.
const accessLoaded = fetch('../Data/metro_stations.geojson')
  .then(function (response) {
    if (!response.ok) { throw new Error('HTTP ' + response.status + ' loading metro_stations.geojson'); }
    return response.json();
  })
  .then(function (data) {
    data.features.forEach(function (f) { wheelchair[f.properties.station] = f.properties.wheelchair_access; });
  })
  .catch(function (err) {
    document.getElementById('status').textContent =
      'Could not load the wheelchair access (metro_stations.geojson). Open the console (F12) for details.';
    console.error(err);
  });

// File 2: keeps every station's feature, records each station's position,
// and gives the list to the station layer's filter (filtered[0]).
const stationsLoaded = fetch('../Data/MetroNearestGroceryWalk.geojson')
  .then(function (response) {
    if (!response.ok) { throw new Error('HTTP ' + response.status + ' loading MetroNearestGroceryWalk.geojson'); }
    return response.json();
  })
  .then(function (data) {
    stationResults = data.features;
    stationResults.forEach(function (f) {
      stationLatLngs[f.properties.station] = L.latLng(f.geometry.coordinates[1], f.geometry.coordinates[0]);
    });
    filtered[0].features = stationResults;
  })
  .catch(function (err) {
    document.getElementById('status').textContent = 'Could not load the metro stations. Open the console (F12) for details.';
    document.getElementById('searchResults').innerHTML = '<li>Could not load the metro stations for search.</li>';
    console.error(err);
  });

// Draw the stations once both files are in, so every symbol knows its wheelchair access.
Promise.all([accessLoaded, stationsLoaded]).then(applyAccessFilter);

// ---- Search: a grocery store's closest metro station, or a station's closest grocery store ----
// Closest by walking; GroceryNearestMetroWalk.geojson holds each open store and its closest station.
// searchLayer holds what the store search draws, so it can all be cleared in one step.
// stores starts empty and is filled once the grocery file loads.
const MAX_RESULTS = 10;
const searchLayer = L.featureGroup().addTo(map);   // the chosen result and its route
let stores = [];

// Lower case, no accents or hyphens, so "cote des neiges" finds "Côte-Des-Neiges".
// plain(text) returns a simplified copy of the text, used on both what the reader types and the names it is compared with.
// normalize('NFD') splits "ô" into "o" plus an accent mark; the first replace removes the marks (\p{M});
// the second turns hyphens and apostrophes into spaces; trim() removes spaces at the ends.
function plain(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[-'’]/g, ' ').toLowerCase().trim();
}

// showStore(feature) shows one grocery store from the search on the map:
// it clears the last result, draws the walk from the store's closest station, zooms to fit it,
// adds a white circle at the store, and opens the store's popup.
// If the station's position is unknown, it just zooms to the store.
function showStore(feature) {
  const p = feature.properties;
  const storeLatLng = L.latLng(feature.geometry.coordinates[1], feature.geometry.coordinates[0]);
  const station = stationLatLngs[p.station];

  searchLayer.clearLayers();
  if (station) {
    const line = drawRoute(searchLayer, p.route, p, station, storeLatLng, colours[p.line] || '#000');
    map.fitBounds(line.getBounds(), { padding: [60, 60], maxZoom: 16 });
  } else {
    map.setView(storeLatLng, 16);
  }
  const marker = L.circleMarker(storeLatLng, { radius: 8, color: '#000', weight: 2, fillColor: '#fff', fillOpacity: 1 })
    .bindPopup('<b>' + p.name + '</b><br>' + p.address + '<br>Closest metro: <b>' + p.station + '</b> (' + p.line + ' line)<br>' + walkHtml(p))
    .addTo(searchLayer);
  restack();
  marker.openPopup();
}

// The grocery store search: list the matches and show the first on the map.
// Inputs: query = what the reader typed; features = the list to search; field = the property to match
// (here 'name'); labelFor = a function that writes each result's button text; show = the function that
// draws a result on the map; noMatch = the start of the "nothing found" message.
// It lists at most MAX_RESULTS buttons, and says how many more there are.
// The sort uses true - false = 1 and false - true = -1, so an exact name match moves to the top.
function search(query, features, field, labelFor, show, noMatch) {
  const list = document.getElementById('searchResults');
  list.innerHTML = '';
  const q = plain(query);
  if (!q) return;

  const matches = features.filter(function (f) { return plain(f.properties[field]).includes(q); });
  // A full name comes first, so "Sherbrooke" shows Sherbrooke before Longueuil- U. De Sherbrooke.
  matches.sort(function (a, b) { return (plain(b.properties[field]) === q) - (plain(a.properties[field]) === q); });

  if (matches.length === 0) {
    const none = document.createElement('li');
    none.textContent = noMatch + ' "' + query + '".';
    list.appendChild(none);
    searchLayer.clearLayers();
    return;
  }

  matches.slice(0, MAX_RESULTS).forEach(function (f) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = labelFor(f.properties);
    button.addEventListener('click', function () { show(f); });
    li.appendChild(button);
    list.appendChild(li);
  });
  if (matches.length > MAX_RESULTS) {
    const more = document.createElement('li');
    more.textContent = (matches.length - MAX_RESULTS) + ' more: type more of the name to narrow it down.';
    list.appendChild(more);
  }
  show(matches[0]);
}

// File 3: the grocery stores for the store search. Same steps as the station files above.
fetch('../Data/GroceryNearestMetroWalk.geojson')
  .then(function (response) {
    if (!response.ok) { throw new Error('HTTP ' + response.status + ' loading GroceryNearestMetroWalk.geojson'); }
    return response.json();
  })
  .then(function (data) {
    stores = data.features;
  })
  .catch(function (err) {
    document.getElementById('searchResults').innerHTML = '<li>Could not load the grocery stores for search.</li>';
    console.error(err);
  });

// When the reader submits the store search form (Enter or the button): stop the browser from reloading
// the page (preventDefault), clear the station box's result, then search the stores by name.
document.getElementById('storeSearch').addEventListener('submit', function (e) {
  e.preventDefault();
  clearPicked();   // one result on the map at a time
  search(document.getElementById('storeName').value, stores, 'name', function (p) {
    return p.name + ', ' + p.address + ' → ' + p.station + ': ' + walkText(p);
  }, showStore, 'No open grocery store matches');
});

// ---- Station box: every open grocery store within a 500 m walk of the station you type ----
// MetroWalk500m.geojson holds each station's walk area, MetroWalkRoutes.geojson one route per station and store.
// pickedRenderer draws the chosen walk area in the 'pickedArea' pane, above the faint walk-area layer.
let picked = null;           // the chosen station's map layers and results
const walkAreas = {};        // station name -> walk area feature
const walkRoutes = {};       // station name -> its routes, shortest first
const pickedRenderer = L.svg({ pane: 'pickedArea' });

// showPicked(feature) shows one station's result. It:
//   1. clears the store search,
//   2. draws the station's walk area and a dashed 500 m circle,
//   3. puts a marker at every store within the walk (clicking one draws its route),
//   4. writes a heading, a note and a list of store buttons in the panel,
//   5. remembers what it drew in picked, so clearPicked can remove it later, and zooms the map to fit.
// With no store in reach, it draws the walk to the closest store instead.
function showPicked(feature) {
  const p = feature.properties;
  const lineColour = colours[p.line] || '#000';
  const stationLatLng = L.latLng(feature.geometry.coordinates[1], feature.geometry.coordinates[0]);
  const near = walkRoutes[p.station] || [];

  // Clear the grocery store search, so only this station's stores are on the map.
  searchLayer.clearLayers();
  document.getElementById('searchResults').innerHTML = '';

  const layer = L.layerGroup().addTo(map);
  // The chosen walk area, outlined in the line colour, above the faint walk-area layer.
  const area = L.geoJSON(walkAreas[p.station], {
    pane: 'pickedArea', renderer: pickedRenderer, interactive: false,
    style: { color: lineColour, weight: 2, fillOpacity: 0.15 }
  }).addTo(layer);
  // The 500 m straight-line circle, faint and dashed, so the reader can compare it with the real walk.
  L.circle(stationLatLng, {
    pane: 'pickedArea', renderer: pickedRenderer, interactive: false,
    radius: RADIUS_M, color: '#555', weight: 1, dashArray: '4 6', fill: false
  }).addTo(layer);
  const routeLayer = L.layerGroup().addTo(layer);    // the route to the store the reader picked
  const markers = L.featureGroup().addTo(layer);     // the stores, kept above the stations
  // The map view: both the walk area and the 500 m circle.
  const view = stationLatLng.toBounds(2 * RADIUS_M).extend(area.getBounds());

  // Draw the walking route from the station to one store and open its popup.
  // showRoute is made inside showPicked, so it can use this station's routeLayer and lineColour.
  // r is one entry from walkRoutes: { feature: the route, marker: the store's circle }.
  // It passes null for from / to because these routes always have their own coordinates.
  function showRoute(r) {
    routeLayer.clearLayers();
    drawRoute(routeLayer, r.feature.geometry.coordinates, r.feature.properties, null, null, lineColour);
    restack();
    r.marker.openPopup();
  }

  // One circle per store in reach. Each is saved on r.marker so showRoute can open its popup.
  near.forEach(function (r) {
    const q = r.feature.properties;
    const coords = r.feature.geometry.coordinates;
    const end = coords[coords.length - 1];   // the route ends at the store
    r.marker = L.circleMarker(L.latLng(end[1], end[0]), {
      radius: 6, color: q.detour_flag ? DETOUR_COLOUR : '#000', weight: 2, fillColor: '#fff', fillOpacity: 1
    })
      .bindPopup('<b>' + q.store + '</b><br>' + q.address + '<br>From ' + p.station + ': ' + walkHtml(q))
      .on('click', function () { showRoute(r); })
      .addTo(markers);
  });

  // The text in the panel. The three cases: no store and the station is off the island,
  // no store within the walk, or some stores (then a tip about choosing one).
  const results = document.createElement('div');
  const heading = document.createElement('h3');
  heading.textContent = p.station + ': ' + near.length + ' open grocery ' + (near.length === 1 ? 'store' : 'stores') +
    ' within a ' + RADIUS_M + ' m walk (' + p.straight_count + ' within ' + RADIUS_M + ' m in a straight line)';
  results.appendChild(heading);
  if (near.length === 0 && p.off_island) {
    const note = document.createElement('p');
    note.textContent = 'The grocery data stops at the Island of Montréal, so stores near this station may be missing.';
    results.appendChild(note);
  } else if (near.length === 0) {
    const note = document.createElement('p');
    note.textContent = 'No open grocery store within a ' + RADIUS_M + ' m walk. The closest one, shown on the map: ' + p.store + ', ' + walkText(p) + '.';
    results.appendChild(note);
    // Draw the walk to the closest store instead, so the reader still sees how far it is.
    const storeLatLng = L.latLng(p.store_lat, p.store_lon);
    const line = drawRoute(routeLayer, p.route, p, stationLatLng, storeLatLng, lineColour);
    L.circleMarker(storeLatLng, { radius: 6, color: p.detour_flag ? DETOUR_COLOUR : '#000', weight: 2, fillColor: '#fff', fillOpacity: 1 })
      .bindPopup('<b>' + p.store + '</b><br>' + p.address + '<br>Closest store to ' + p.station + ': ' + walkHtml(p))
      .addTo(markers);
    view.extend(line.getBounds());   // zoom out far enough to show the store
  } else {
    const tip = document.createElement('p');
    tip.textContent = 'Choose a store to see its walking route. Red routes are detours: the walk is more than 1.5 times the straight line.';
    results.appendChild(tip);
  }
  // One button per store, shortest walk first. Clicking it draws that store's route.
  const list = document.createElement('ul');
  near.forEach(function (r) {
    const q = r.feature.properties;
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = q.store + ', ' + q.address + ': ' + walkText(q);
    button.addEventListener('click', function () { showRoute(r); });
    li.appendChild(button);
    list.appendChild(li);
  });
  results.appendChild(list);
  document.getElementById('pickerResults').appendChild(results);

  picked = { station: p.station, layer: layer, markers: markers };
  restack();
  // On a phone the open panel covers the bottom of the map, so leave that much room at the
  // bottom: the station and its stores then show in the part of the map above the panel.
  const panelOpen = PHONE.matches && document.body.dataset.panel === 'search';
  const below = panelOpen ? document.getElementById('searchPanel').offsetHeight : 0;
  map.fitBounds(view, { paddingTopLeft: [30, 30], paddingBottomRight: [30, 30 + below] });
}

// clearPicked() removes the station box's result: the text in the panel and, if a station
// was shown, all its map layers. Then picked goes back to null ("nothing chosen").
function clearPicked() {
  document.getElementById('pickerResults').innerHTML = '';
  if (!picked) { return; }
  map.removeLayer(picked.layer);
  picked = null;
}

// Files 4 and 5, downloaded at the same time. Promise.all waits for both, then gives them as files[0] and files[1].
// Walk areas go into the walkAreas lookup and the walk-area layer's filter (filtered[1]).
// Routes are grouped by station: the "x = x || []" line makes an empty list the first time a station
// comes up, then .push adds the route. Each station's list is then sorted by walk length.
const walkLoaded = Promise.all([
  fetch('../Data/MetroWalk500m.geojson').then(function (response) {
    if (!response.ok) { throw new Error('HTTP ' + response.status + ' loading MetroWalk500m.geojson'); }
    return response.json();
  }),
  fetch('../Data/MetroWalkRoutes.geojson').then(function (response) {
    if (!response.ok) { throw new Error('HTTP ' + response.status + ' loading MetroWalkRoutes.geojson'); }
    return response.json();
  })
]).then(function (files) {
  files[0].features.forEach(function (f) { walkAreas[f.properties.station] = f; });
  filtered[1].features = files[0].features;   // the walk-area layer
  files[1].features.forEach(function (f) {
    (walkRoutes[f.properties.station] = walkRoutes[f.properties.station] || []).push({ feature: f });
  });
  Object.values(walkRoutes).forEach(function (list) {
    list.sort(function (a, b) { return a.feature.properties.walk_m - b.feature.properties.walk_m; });
  });
}).catch(function (err) {
  console.error(err);
});

// The walk-area layer also needs the wheelchair access before it can be filtered.
Promise.all([accessLoaded, walkLoaded]).then(applyAccessFilter);

// The station popup's button: open the search panel and show that station's stores.
// pickStation is set by buildStationSearch once the walk areas and routes are in.
let pickStation = null;
// showStationStores(station) closes the popup, opens the search panel, writes the station's name
// in the station box, and shows its stores (only if the station search is ready).
function showStationStores(station) {
  map.closePopup();
  setPanel('search');   // before showing the stores, so the map is zoomed to the right size
  document.getElementById('stationName').value = station;
  if (pickStation) { pickStation(station); }
}

// Runs once every file is in, so a station always has its walk area and routes to work with.
// buildStationSearch() sets up the station box: if the files did not load, it says so and stops.
// Otherwise it sorts the stations A to Z (French order, so accents sort correctly), fills the
// name suggestions, connects the box's events, and turns the box and its button on.
function buildStationSearch() {
  const input = document.getElementById('stationName');
  const button = document.querySelector('#stationSearch button');
  if (stationResults.length === 0 || Object.keys(walkAreas).length === 0) {
    input.placeholder = 'Could not load the stations or walking areas.';
    return;
  }
  const sorted = stationResults.slice().sort(function (a, b) {
    return a.properties.station.localeCompare(b.properties.station, 'fr');
  });

  // The box suggests station names as you type.
  const names = document.getElementById('stationNames');
  sorted.forEach(function (f) {
    const option = document.createElement('option');
    option.value = f.properties.station;
    option.label = f.properties.line + ' line';
    names.appendChild(option);
  });

  // exactStation(q) returns the station whose simplified name is exactly q, or undefined when none is.
  function exactStation(q) {
    return sorted.find(function (f) { return plain(f.properties.station) === q; });
  }

  // Show one station's stores. With a part of a name, show it if only one station matches,
  // otherwise list the matching stations to choose from.
  function pick(query) {
    const q = plain(query);
    clearPicked();
    if (!q) { return; }
    const matches = sorted.filter(function (f) { return plain(f.properties.station).includes(q); });
    const exact = exactStation(q);
    if (exact || matches.length === 1) {
      showPicked(exact || matches[0]);
      return;
    }
    const box = document.getElementById('pickerResults');
    const note = document.createElement('p');
    note.textContent = matches.length === 0
      ? 'No metro station matches "' + query + '".'
      : matches.length + ' stations match "' + query + '". Choose one:';
    box.appendChild(note);
    const list = document.createElement('ul');
    matches.forEach(function (f) {
      const li = document.createElement('li');
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.dataset.keepOpen = 'yes';   // choosing a station shows its store list, so the phone panel stays open
      choice.textContent = f.properties.station + ' (' + f.properties.line + ' line)';
      choice.addEventListener('click', function () {
        input.value = f.properties.station;
        pick(f.properties.station);
      });
      li.appendChild(choice);
      list.appendChild(li);
    });
    box.appendChild(list);
  }

  // Picking a suggestion, or typing a full name, shows the stores right away.
  // 'input' fires on every key press. It only redraws when the name is a full station name
  // and that station is not already shown, so typing does not redraw the map over and over.
  input.addEventListener('input', function () {
    const q = plain(input.value);
    if (!q) { clearPicked(); return; }
    const exact = exactStation(q);
    if (exact && !(picked && picked.station === exact.properties.station)) { pick(input.value); }
  });
  document.getElementById('stationSearch').addEventListener('submit', function (e) {
    e.preventDefault();
    pick(input.value);
  });

  // Hand pick to the station popups' button (showStationStores), then turn the box on.
  pickStation = pick;
  input.placeholder = 'e.g. Namur, Berri-UQAM';
  input.disabled = false;
  button.disabled = false;
}

Promise.all([stationsLoaded, walkLoaded]).then(buildStationSearch);

// ---- The search panel (🔍) ----
// Open or closed. Its button sits in the map's top-left corner,
// and the zoom in / zoom out buttons in the bottom-left corner.
// panelButtons takes the button already written in map.html (id="panelButtons") and places it on the map.
// (The description used to be a second panel behind an "i" button; it is now the About page.)
const panelButtons = L.control({ position: 'topleft' });
panelButtons.onAdd = function () {
  const div = document.getElementById('panelButtons');
  L.DomEvent.disableClickPropagation(div);   // a click on a button should not also click the map
  return div;
};
panelButtons.addTo(map);
L.control.zoom({ position: 'bottomleft' }).addTo(map);

const toggles = document.querySelectorAll('.panel-toggle');
// setPanel(name) opens the panel ('search'), or closes it when name is ''. The CSS reads body's data-panel
// to show the panel. aria-expanded tells screen readers whether the button's panel is open.
// invalidateSize() tells Leaflet the map's size changed, so it redraws to fill the new space.
function setPanel(name) {   // 'search' or '' for none
  if (name) { document.body.dataset.panel = name; } else { delete document.body.dataset.panel; }
  toggles.forEach(function (b) { b.setAttribute('aria-expanded', b.dataset.panel === name ? 'true' : 'false'); });
  map.invalidateSize();   // on a computer the map gets wider or narrower when a panel opens or closes
}
setPanel(document.body.dataset.panel || '');   // the buttons show which panel is open when the page loads

// A button opens its panel, or closes it when it is already open.
toggles.forEach(function (b) {
  b.addEventListener('click', function () {
    setPanel(document.body.dataset.panel === b.dataset.panel ? '' : b.dataset.panel);
    // On a computer, opening the search puts the cursor in the station box, ready to type.
    // Not on a phone, where it would pop the keyboard up over the panel.
    if (document.body.dataset.panel === 'search' && !PHONE.matches) { document.getElementById('stationName').focus(); }
  });
});
// The panel's close (×) button and the Escape key close it.
document.querySelectorAll('.panel-close').forEach(function (b) {
  b.addEventListener('click', function () { setPanel(''); });
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { setPanel(''); } });
// On a phone, choosing a store in a result list closes the panel, so the reader sees it on the map.
// One listener on each list catches clicks on any button inside it (closest('button') finds the button
// that was clicked). Buttons marked data-keep-open, such as station choices, leave the panel open.
['searchResults', 'pickerResults'].forEach(function (id) {
  document.getElementById(id).addEventListener('click', function (e) {
    const button = e.target.closest('button');
    if (button && !button.dataset.keepOpen && PHONE.matches) { setPanel(''); }
  });
});
// On a phone, opening a popup (for example by tapping a store on the map) closes the panel too,
// so the popup is not squeezed into the strip of map above the panel.
map.on('popupopen', function () {
  if (PHONE.matches && document.body.dataset.panel) { setPanel(''); }
});
// On a phone, the map slides a new popup down below the buttons in the top corners
// (Search on the left; layers and "Add a store" on the right, about 150 px tall), so they do not cover it.
// Setting it on L.Popup.prototype.options makes it the default for every popup on the map.
if (PHONE.matches) { L.Popup.prototype.options.autoPanPaddingTopLeft = L.point(10, 150); }
