# How far is the metro? STM walking access in Montréal
Repository link: https://github.com/shrabonidey419/464
GitHub Pages link: https://shrabonidey419.github.io/464/site/

An interactive web map of the 68 STM metro stations in Montréal. It shows which areas of the city are within a 5-minute (500 m) walk of a metro station, and which open grocery stores you can actually reach on foot from each station.

Made for GEOG 464 (Programming for Geospatial Technologies) at Concordia University.

> **Author:** Shraboni Dey
> **Date:** October to December 2026

## The project in five sentences

1. **Problem:** A metro station can look close on a map, but the real walk can be long or blocked by barriers like highways.
2. **Audience:** Students and residents in Montréal who want to know how easy it is to walk to the metro, for example when choosing where to live.
3. **Core action:** They can choose a metro station to see its 5-minute walk area and the grocery stores within a 500 m walk, with the real walking route to each one.
4. **Data:** STM metro stations (GTFS stops), the City of Montréal's food establishments, and the OpenStreetMap walking network, processed in three Python notebooks into GeoJSON.
5. **Why it matters:** Walking access to the metro shapes who can easily use public transit, and this map is a first step toward showing which neighbourhoods are left out.

## Research question

_Which parts of Montréal are within a 5-minute walk (about 500 m) of a metro station, and which neighbourhoods are left out?_
(The map shows the 500 m walk areas; blank space between them is more than a 500 m walk from any station. It does not yet say who lives in those areas.)

## How to run

1. Open the project folder in VS Code.
2. Run the three notebooks in this order, each with Restart → Run All. Each one ends with a check cell that must print `All checks passed`.
   1. `notebooks/MetroStops.ipynb` → `Data/metro_stations.geojson`
   2. `notebooks/GroceryStore.ipynb` → `Data/GroceryOpen.geojson`
   3. `notebooks/walkNetwork.ipynb` → the four walking files the map loads (the first run downloads the OpenStreetMap walking network, which takes several minutes; later runs use the copy in `notebooks/cache/`)
3. Right-click `site/index.html` → **Open with Live Server**.

## Data

| File | Made by | Description |
|------|---------|-------------|
| `Data/MetroStops.shp` (+ `.dbf`, `.shx`, `.prj`, `.cpg`) | QGIS | Input: the 68 metro stations from the STM GTFS stops (location type 1). No notebook writes to it. |
| `Data/GroceryStore.shp` (+ `.dbf`, `.shx`, `.prj`, `.cpg`) | download | Input: the City of Montréal's food establishments, open and closed, every type. |
| `Data/metro_stations.geojson` | `MetroStops.ipynb` | Each station's name, line and wheelchair access. Loaded by the map. |
| `Data/GroceryOpen.geojson` | `GroceryStore.ipynb` | The 1,227 open grocery stores (type Épicerie) with a location. |
| `Data/MetroWalk500m.geojson` | `walkNetwork.ipynb` | The area within a 500 m walk of each station. Loaded by the map. |
| `Data/MetroWalkRoutes.geojson` | `walkNetwork.ipynb` | One walking route from a station to each store within a 500 m walk. Loaded by the map. |
| `Data/MetroNearestGroceryWalk.geojson` | `walkNetwork.ipynb` | Each station's store counts and its closest store by walking. Loaded by the map. |
| `Data/GroceryNearestMetroWalk.geojson` | `walkNetwork.ipynb` | Each store's closest station by walking. Loaded by the map. |
| `Data/MetroGrocery500m.geojson` | `bufferNearMetro.ipynb` | Lab 5 only: grocery stores within a 500 m circle of each station. The map no longer loads it. |

## Sources

- **STM bus and metro lines and stops (GTFS)**, Société de transport de Montréal. [STM open data](https://www.stm.info/en/about/developers) / [Données Québec](https://www.donneesquebec.ca/recherche/fr/dataset/a0073997-3a02-4c34-8acf-758a2ee950f4). Licence: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with credit to the STM. Accessed 3 October 2026.
- **Établissements alimentaires (food establishments)**, Ville de Montréal. [donnees.montreal.ca](https://donnees.montreal.ca/en/dataset/etablissements-alimentaires). Licence: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Accessed 23 October 2026.
- **Walking network** © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors ([ODbL](https://opendatacommons.org/licenses/odbl/)), downloaded with OSMnx on 8 November 2026.
- Basemap: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.

## Method

1. **Metro stations** (`MetroStops.ipynb`): I downloaded the STM GTFS data and filtered it to metro stations in QGIS (68 stations, saved as `Data/MetroStops.shp`). The notebook keeps only stations (location type 1), drops rows with no coordinates (0 dropped), cleans the names (`STATION DE L'ÉGLISE` → `De L'Église`), turns the wheelchair codes 1/2 into Yes/No, and works out the metro line from the stop ID (M1 = Green, M2 = Orange, M4 = Yellow, M5 = Blue). It writes `Data/metro_stations.geojson`, and a check cell tests the count (68), that every point is inside Montréal, and that every station has a line and a name.
2. **Grocery stores** (`GroceryStore.ipynb`): the notebook keeps the food establishments that are open (`statut` = `Ouvert`), of type Épicerie, and have a location: 1,227 stores. It writes `Data/GroceryOpen.geojson`.
3. **Walking distances** (`walkNetwork.ipynb`): the notebook downloads Montréal's walking network from OpenStreetMap with OSMnx, joins each station and store to its closest street corner, and uses networkx to find the shortest walk from each station to each store, up to 1,600 m. A store counts for a station when the walk is 500 m or less and the store is inside the station's 500 m walk area. A walk more than 1.5 times the straight line is a detour, when the straight line is at least 50 m. It writes the four walking files, and its check cell tests that the counts in the popups match the store lists, that every route goes to a store the search can find, and that no walk is shorter than its straight line.
4. **The map** (`site/`): the Leaflet page loads those files and shows the stations, the walk areas, the two search boxes and the walking routes.

## Testing

- **Check cell:** my first run wrote 0 features and overwrote my input file, because the loop was still the empty lab template and the output path pointed to the input file. The feature count showed the problem. I fixed the loop and now write to a separate output file, `metro_stations.geojson`. Later I found that the input GeoJSON had still been replaced by a copy of the output, so the notebook now reads the original shapefile, `MetroStops.shp`, and its check cell fails if the output path is ever the input. The check cell passes with 68 stations.
- **Stranger test:** see [Part 3](#part-3-what-i-found-and-one-fix) below: a tester on a phone missed one of the search boxes, so I moved the search into its own panel behind a 🔍 Search button.

## Not in this iteration

- **Long walks:** walks are worked out up to 1,600 m (about 20 minutes). A store further than that from every station shows its straight-line distance instead, and says so. Walk times assume 80 m a minute and ignore hills, stairs and waiting at lights.
- **Wheelchair routes:** the walk areas and routes use the walking network, which includes stairs, curbs and steep streets. With the wheelchair box ticked, the map shows the accessible stations, not routes checked for a wheelchair.
- **Indoor paths:** OpenStreetMap does not have walks through malls, parking lots and the underground city, so a store inside a mall can look out of reach.
- **Grocery list:** only the city's Épicerie type is counted. It includes dépanneurs, tabagies and some pharmacies, but not supermarkets (type Supermarché). The data stops at the Island of Montréal, so stations in Laval and Longueuil may have a closer store than the one shown.
- **Who is left out:** the map shows where the gaps are, but it has no population or neighbourhood data, so it cannot yet say who lives in them.
- **One borough focus:** I kept the whole metro network to keep the pipeline simple. Next, I will focus on Côte-des-Neiges–NDG, where many students live and the Décarie expressway creates walking barriers (for example near Namur station).
- **Transfer stations:** stations like Berri-UQAM and Lionel-Groulx appear under one line only, because that is how the STM file stores them.

## Next step

Focus on Côte-des-Neiges–NDG, add supermarkets to the grocery list, and add population data so the map can show who lives outside the 5-minute walk areas.

## Project structure

```
464/
├── README.md
├── Data/                     inputs (.shp) and the GeoJSON files the notebooks write
├── notebooks/
│   ├── MetroStops.ipynb      1. metro stations  → Data/metro_stations.geojson
│   ├── GroceryStore.ipynb    2. grocery stores  → Data/GroceryOpen.geojson
│   ├── walkNetwork.ipynb     3. walking network → the four walking files
│   ├── bufferNearMetro.ipynb Lab 5 record: 500 m circles (not used by the map)
│   └── cache/                OSMnx's copy of the walking network (not in git)
└── site/
    ├── index.html            home page
    ├── map.html              the map
    ├── about.html            who it is for, what it does and does not do
    ├── data.html             sources, method and the files the map loads
    ├── app.js                the map code
    ├── memory.js             "Add a missing grocery store" (readers' stores)
    ├── style.css             the look of every page
    └── images/               the screenshot on the home page
```

## Layer 2: Grocery stores within 500 m of each metro station

_This is the Lab 5 version. The map now counts stores within a 500 m **walk** instead of a 500 m circle (see the A3 feature and the AI disclosure below)._

**How it was computed:** In my notebook, I drew a 500 m buffer around each STM metro station and counted the grocery stores from the City of Montréal's food establishments data (receipt below) that fall inside it. The notebook keeps only the open ones (`statut` = `Ouvert`), so closed stores are not counted. The count is stored as `within_500m` in `MetroGrocery500m.geojson`.

**Grocery data receipt**
- **Title and publisher:** *Établissements alimentaires* (Food establishments), Ville de Montréal
- **Link:** https://donnees.montreal.ca/en/dataset/etablissements-alimentaires
- **Licence:** Creative Commons Attribution 4.0 International (CC BY 4.0)
- **Date accessed:** October 23, 2026
- **What I changed:** The download has 54,783 food establishments of all kinds (restaurants, daycares, vending machines, etc.). `GroceryStore.shp` keeps the food shop types (12,467 establishments, open and closed). `GroceryStore.ipynb` keeps only the grocery stores (type Épicerie) that are open: 1,287 stores, and 60 of those have no location, which leaves 1,227 on the map.

**Total check:** The layer has 68 stations, the same as `metro_stations.geojson` (68), so no station was dropped. A store near two stations is counted for both, so the counts are not meant to add up to the 1,227 open grocery stores with a location.

## Reading the map

Darker circles are metro stations with more open grocery stores within a 500 m walk. The ring colour is the metro line. Tick **5-minute walk areas** to see the area within a 500 m walk of each station; blank space is further than that.

## A3 feature: Barrier Check

For A3 I will add a click-a-station tool that shows walking routes to the 3 nearest grocery stores, so that my reader can see where barriers like highways make nearby stores far on foot.

It has depth because it brings in grocery store data and computes a detour ratio (walking distance ÷ straight-line distance), flagging routes above 1.5 in red.

I will know it works when Namur station shows the Walmart route flagged red.

My edge case is a station with no grocery store within a 500m walk; the popup will say "No grocery store within 500m."

**What I built in the end:** the tool shows every open grocery store within a 500 m walk (not just 3). The Walmart on Chemin de la Côte-des-Neiges turned out to be closest to Plamondon station, a 1,215 m walk, so it is not in Namur's list. Namur does show a red detour: Tabagie Metro Namur is 51 m away in a straight line but a 92 m walk. A detour is only flagged when the straight line is at least 50 m, because for a store across the street any walk looks like a big detour.

Test 1. I type "Namur" in the station search box.
  Expected: The map zooms to Namur and draws its 500 m walk area (outlined in
  the line colour) and a dashed 500 m circle. The 4 open grocery stores within
  a 500 m walk appear as points and in a list, shortest walk first. When I
  click a store (on the map or in the list), the map draws its walking route
  and the popup shows its name, address, walking distance and straight-line
  distance. The route to Tabagie Metro Namur is red.

Test 2. I type another metro station, Mont-Royal.
  Expected: Namur's walk area, store points and route are removed. Mont-Royal's
  walk area and its 14 stores appear.

Test 3. I type De La Savane, which has no grocery store within a 500 m walk.
  Expected: No store points appear inside the walk area. The panel says "No
  open grocery store within a 500 m walk", names the closest one (Dépanneur
  Voisin, a 789 m walk), and the map draws that walk. The browser console
  shows no errors.


## Pre-flight report (Lab 7)
| Check | Result | What I did |
| --- | --- | --- |
| 1. Cold start | Pass. The page loaded with no console errors. | Opened the page in a fresh private window with the console open. No fix needed. |
| 2. Read every label | Fault. The grocery store and metro station lists showed distances as "(250 m)", which reads like a walking distance. The app measured straight-line distance at the time. | Fixed. The lists said "m in a straight line." (They now show real walking distances.) |
| 3. Ask twice | TODO: Pass or Fault, and what happened. | TODO: the steps you took. |
| 4. The edge | Pass. The page shows "No open grocery store matches 'hhh'" and "No metro station matches 'xxx'." | Typed "hhh" and "xxx" in the search boxes. No fix needed. |
| 5. The data does not come | TODO: Pass or Fault, and what happened. | TODO: the steps you took. |
| 6. On a phone | Pass. The search box and popups fit the screen and work by touch. | Tested in the browser's phone-size view and on my own phone. No fix needed. |
| 7. Mouse in my pocket | Pass. The map moved to a different position. | TODO: the steps you took. |
| 8. Accessibility audit | Fault. Lighthouse score 97. Two issues: headings skipped a level (an h3 with no h2 before it), and the page had no main landmark. | Ran Lighthouse (Accessibility only) in DevTools. Fixed with Claude's help: changed the h3 to an h2 and wrapped the search panel and map in a `<main>` element. Re-ran in an incognito window: 100. |

## AI disclosure

I used Claude (Claude Code, an AI assistant) for these parts of the project:

- **Walking distance instead of straight lines.** In Lab 7 every distance was a straight line, which I felt was not useful for my users (residents and students), because nobody walks in a straight line. I asked Claude how to measure real walks. It wrote the notebook `notebooks/walkNetwork.ipynb`, which downloads Montréal's walking network from OpenStreetMap with OSMnx and uses networkx to find the streets within a 500 m walk of each station. That gives each station a 500 m walking area (not a circle), the open grocery stores inside it, and the walking route to each one.
- **Walking routes on the page.** When I type a metro station's name, the map shows its 500 m walking area and every grocery store inside it, and when I click a store (in the list or on the map) it shows the walking route. A station with no store that close shows the walk to its closest store instead. The grocery store search box finds a store's closest station by walking and draws the route. Routes more than 1.5 times the straight line are shown in red as detours (this was my A3 plan). Walks longer than 1,600 m were not worked out, so those keep the straight-line distance and say so.
- **Wheelchair checkbox.** My checkbox was on the page but did nothing, because no code was connected to it. Claude connected it, so it now shows only the wheelchair-accessible stations.
- **One station layer.** My metro station circles and my grocery-count circles sat on top of each other. Claude merged them into one symbol: the fill is the number of grocery stores within a 500 m walk and the ring is the metro line. The popup shows both, plus wheelchair access, which I really like. It also added a layer for the 5-minute walk areas, so the layer switcher now has two layers, and one legend that follows them. With Claude's help, I made the legend open and close with a click, because it did not fit on my phone screen.
- **Accessibility audit fix.** Claude helped me fix the heading levels and add a `<main>` element (check 8 above).
- **Review and clean-up (December 2026).** I asked Claude to review the project. It found that the station popups and the station search counted different sets of stores, so their numbers did not match. It rewrote `MetroStops.ipynb` and `GroceryStore.ipynb` so they start from the original data, made `walkNetwork.ipynb` write every file the map loads, fixed the data paths so the notebooks also run on a Mac, and removed data files that nothing used. It also removed the "i" button from the map (its panel had moved to the About page), added a heading to the map page for screen readers, and helped me update this README.

I chose what to build and which options to use. Claude wrote most of the code and ran checks on the results; for example, the notebook checks that no walk is shorter than its straight line.


## Part 3: what I found, and one fix

Evidence: In Round 1, on the phone, the tester overlooked one of the search boxes and didn't notice it was there. In Round 3, the group suggested adding symbols and hiding the description so the map is bigger and easier to see.

Severity: 2. Missing a search box slowed the tester down, but it didn't stop them from finishing the task.

My change: I will put the search boxes in their own panel with a search (🔍) icon, and replace the description with an icon that opens it, so the search is easy to spot and the map has more room. I also changed the wheelchair checkbox: when it is ticked, it now shows only the wheelchair-accessible stations, instead of marking them with a dot.

Recheck: I'll give the same task to someone new on a phone, with no help. Fixed means: they find the search box and start typing without hesitating or asking where to search.

After the recheck: I added a "Show grocery stores within 500 m" button to each metro station's popup. Clicking it opens the search panel and shows the open grocery stores within a 500 m walk of that station. When I select one of those stores, the map draws the walking route to it.

Before the fix:
![Before the fix: the description and both search boxes fill a navy side panel, which leaves less room for the map. The map shows Côte-Sainte-Catherine station's walk area and a popup for a store 278 m away.](<Screenshot 2026-11-08 190039-1.png>)

After the fix:
![After the fix: the map fills the screen, with an "i" button and a Search button in the top-left corner. The 5-minute walk areas are on, Crémazie station's stores are shown, and the legend is open.](<Screenshot 2026-11-13 162023-2.png>)

(The "i" button was removed later, after the description moved to the About page in Lab 10.)


## My feature explained

What it does: My map shows the real walking route to grocery stores, not a straight line. Users can search for a store, and clicking a store opens a pop-up with its details.

Which lines do the work:

Walking route (Python): In `notebooks/walkNetwork.ipynb`, section 2 (cell 6) downloads the street and path network, section 3 (cell 8) joins each station and store to its closest street corner, section 4 (cell 10) finds the shortest walk from each station to each store and works out the real walking distance, section 5 (cell 12) keeps the stores within a 500 m walk and draws their routes, and section 7 (cell 16) saves the routes as GeoJSON files (`MetroWalkRoutes.geojson` and the two "closest" files).
Walking route (JS): In `site/app.js`, lines 560–580 load the walk areas and the route file from the notebook, lines 412–423 load each store's route to its closest station, and lines 122–129 (`drawRoute`) draw a route on the map as a line (red when it is a detour).
Search box: In `site/app.js`, lines 427–433 take what the user types, lines 376–409 (`search`) find the matching stores, and lines 351–368 (`showStore`) draw the route and move the map to it.
Pop-up: In `site/app.js`, lines 364, 495 and 519 show the store's name, address and walking distance, and lines 496 and 535 draw the walking route when a user clicks a store on the map or in the list (`showRoute`, lines 480–485). Lines 154–174 build the metro station's pop-up: its name, line, wheelchair access, the number of grocery stores nearby, and a button that lists them.

One thing I do not yet fully understand: I don't fully understand how the map decides how far to zoom when it finds a store.

AI disclosure: I used Claude to help build the two search boxes, turn the description and the search boxes into two separate icons, and add the button to the metro station popup.

![The map on 20 November 2026 with the search panel open on the left: the wheelchair checkbox, the grocery store search and the station search. All 68 stations are shown, coloured by the number of grocery stores within a 500 m walk, with the legend open and the "Add a point" panel in the top-right corner.](<Screenshot 2026-11-20 163042.png>)

## Lab 10

What changed: I added three new HTML pages: `map.html` (the map), `about.html` and `data.html`. `index.html` is now a landing page with an "Open the map" button, and every page has the same menu (Home, Map, About, Data).

Why: to make the map page less crowded. The description, data sources and method are now on their own pages, so the map has more room.

How I checked it works: I opened the site with Live Server.

Later: I removed the "i" button from the map, because the description it opened is now the About page, and added a heading for screen readers to the map page.

AI disclosure: I used AI to create  `index.html`, `data.html` and `about.html`. and clean the leftover code.
