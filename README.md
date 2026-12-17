# TriAtlas – die All-in-One-App für Triathleten

Rennkarte, Radstrecken in 3D, Routenplaner, Saisonplanung, Race-Day-Plan, Rechner, Ausrüstung, Medaillen und Wissen in einer App. TriAtlas läuft im Browser und lässt sich als App installieren (PWA). Ein Konto brauchst du nicht, deine Daten bleiben auf deinem Gerät und es gibt keine KI-Funktionen.

![Cockpit mit 3D-Globus und allen Rennen](docs/screenshots/cockpit.webp)

| 3D-Gelände der Radstrecke                                     | Race Day mit Pacing aus dem eigenen Profil                |
| ------------------------------------------------------------- | --------------------------------------------------------- |
| ![3D-Geländemodell Embrunman](docs/screenshots/gelaende.webp) | ![Race Day Challenge Roth](docs/screenshots/raceday.webp) |
| **Garage mit 3D-Zeitfahrrad**                                 | **Erfolge mit 3D-Medaillen**                              |
| ![Garage](docs/screenshots/garage.webp)                       | ![Erfolge](docs/screenshots/erfolge.webp)                 |

![TriAtlas auf dem Handy: Cockpit, 3D-Gelände, Race Day](docs/screenshots/mobile.webp)

## Funktionen

| Bereich        | Was du damit machst                                                                                                                                                                                                                                                        |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cockpit**    | Startseite mit drehbarem 3D-Globus aller Rennen, Kennzahlen zu deiner Saison, Countdown zum nächsten Rennen und legendäre Strecken zum Entdecken.                                                                                                                          |
| **Rennkarte**  | 51 Rennen weltweit von Sprint bis Xtreme, mit Filtern, Suche, Clustern und Merkliste. Fünf Kartenstile (Nacht, Hell, Satellit, Radkarte, Topo), Globus-Ansicht, 3D-Gelände beim Neigen und ein Kameraflug entlang der Radstrecke.                                          |
| **3D-Gelände** | 12 Radstrecken als Geländemodell mit Seen und Meer. Die Strecke ist nach Steigung eingefärbt, ein Fahrer fährt sie ab. Dazu ein Höhenprofil zum Scrubben, eine Kamera, die dem Fahrer folgt, und 1–5-fache Überhöhung.                                                     |
| **Strecken**   | Routenplaner für Rad, Laufen und Schwimmen mit Routing (Straße, Gravel, Wege oder Luftlinie). Mit Höhenprofil, erkannten Anstiegen, Rückgängig/Wiederholen, GPX-Import per Drag & Drop, GPX-Export und gespeicherten Strecken. Rennstrecken lassen sich als Vorlage laden. |
| **Saison**     | Rennen als A-, B- oder C-Rennen einplanen. Daraus entsteht eine Periodisierung von der Grundlage bis zum Tapering. Export als Kalender (.ics).                                                                                                                             |
| **Race Day**   | Countdown, Zeitplan vom Wecker bis zum Zieleinlauf, Pacing für Schwimmen, Rad und Laufen aus deinem Profil, Verpflegungsplan und eine Packliste mit 53 Punkten. Der Plan lässt sich exportieren.                                                                           |
| **Rechner**    | Neun Rechner: Renn-Splits, Pace & VDOT, Schwimmen & CSS, Watt & Aero, Trainingszonen, Verpflegung, Schweißrate, Übersetzung und Neopren-Check.                                                                                                                             |
| **Garage**     | Zeitfahrrad in 3D lackieren (Schemata, Farben, Scheibe, Trispoke) und als Bild speichern. Material mit Kilometern und Wartungsintervallen verwalten.                                                                                                                       |
| **Erfolge**    | Medaillen-Vitrine in 3D mit Zeit und Platz auf der Rückseite. Dazu Bestzeiten, Ergebnisse mit Splits, die Entwicklung über die Zeit und 20 Abzeichen.                                                                                                                      |
| **Wissen**     | Distanzen im Vergleich, Rennablauf, Regeln, Windschatten, Wechselzone, Tipps, Rennwoche, Geschichte, ein Glossar und ein Quiz.                                                                                                                                             |
| **Profil**     | Athletenpass, Leistungswerte (CSS, FTP, Schwellentempo, Puls), Einstellungen sowie Backup-Export und -Import, auch auf ein anderes Gerät.                                                                                                                                  |
| **Training**   | _Vorschau:_ So könnte ein Trainingsplan aussehen. Die Seite ist bewusst nicht funktionsfähig und zeigt Beispieldaten.                                                                                                                                                      |
| **Analyse**    | _Vorschau:_ So könnte eine Trainingsanalyse aussehen (Fitness, Ermüdung, Form, Leistungskurve, Zonen, Heatmap). Auch diese Seite ist bewusst nicht funktionsfähig und zeigt Beispieldaten.                                                                                 |

Außerdem gibt es eine globale Suche (<kbd>Strg</kbd>+<kbd>K</kbd>), Offline-Betrieb über den Service Worker und eine Ersatzkarte, wenn keine Kartenkacheln geladen werden können. Animationen werden reduziert, wenn das System „Bewegung reduzieren“ verlangt.

## Schnellstart

Voraussetzung: Node.js 20.19 oder neuer (empfohlen: 22).

```bash
npm ci          # Abhängigkeiten installieren
npm run dev     # Entwicklungsserver auf http://localhost:5173
npm run build   # Typprüfung + Produktions-Build nach dist/
npm run preview # Produktions-Build lokal ansehen
```

## Veröffentlichen

### GitHub Pages

Der Workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) prüft und baut die App bei jedem Push und bei jedem Pull Request. Ein Push auf den Standard-Branch veröffentlicht sie zusätzlich auf GitHub Pages. Solange Pages noch nicht eingerichtet ist, überspringt der Workflow diesen Schritt und zeigt stattdessen einen Hinweis an.

1. Im Repository unter **Settings → Pages → Build and deployment** als **Source** „GitHub Actions“ wählen.
2. Auf den Standard-Branch pushen, oder unter **Actions → Build & Deploy → Run workflow** von Hand starten.
3. Die App liegt danach unter `https://<benutzer>.github.io/<repository>/`.

### Andere Hosts

Der Build verwendet relative Pfade und Hash-Routing (`#karte`, `#strecken` …). Der Inhalt von `dist/` läuft deshalb auf jedem statischen Webserver und in jedem Unterordner, zum Beispiel auf Netlify, Cloudflare Pages oder nginx. Eine Umleitungsregel braucht es dafür nicht. Für den Service Worker muss die Seite über HTTPS ausgeliefert werden (oder lokal über `localhost`).

## Daten neu erzeugen

Die aufbereiteten Daten liegen fertig in `src/data/generated/`. Für Build und Deployment brauchst du die folgenden Skripte nicht.

| Befehl                 | Was passiert                                                                                                                                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run data:courses` | Glättet die Streckendefinitionen aus `scripts/course-defs.mjs` und lädt Höhen aus den AWS Terrain Tiles. Daraus entstehen Profile, Kennzahlen und die Höhenraster für das 3D-Gelände (Netzwerkzugriff nötig). |
| `npm run data:globe`   | Erzeugt die Landpunkte für den 3D-Globus und die Ersatzkarte aus `world-atlas` (Natural Earth, 1:110 Mio.).                                                                                                   |
| `npm run icons`        | Rendert die App-Icons mit Playwright/Chromium aus dem Logo.                                                                                                                                                   |

## Technik

- **React 19**, **TypeScript** (strict), **Vite 7**, **Tailwind CSS 4**
- **MapLibre GL JS** für die Karten, **Supercluster** für Cluster
- **three.js** mit **React Three Fiber** und **drei** für Globus, Gelände, Rad und Medaillen, eigene Shader für Gelände und Wasser
- **Motion** für Animationen, **Zustand** für den Zustand (lokal gespeichert)
- **vite-plugin-pwa** (Workbox) für Installation und Offline-Betrieb

```
src/
  components/   UI-Bausteine (Buttons, Karten, Dialoge, Navigation)
  data/         Rennen, Strecken, Wissen; generated/ enthält vorberechnete Daten
  features/     Seiten: cockpit, racemap, routes, season, raceday, tools,
                garage, trophies, knowledge, profile, preview
  lib/          Formatierung, Geo-Funktionen, Höhenprofile, Prognosen
  map/          Kartenstile und Basiskarte
  store/        App- und UI-Zustand
  three/        3D-Szenen (Globus, Gelände, Rad, Medaillen)
scripts/        Datenaufbereitung (Strecken, Globus, Icons)
```

## Daten, Datenschutz und Hinweise

- **Keine KI, kein Konto, kein Tracking.** Profil, Saison, Strecken, Ausrüstung und Ergebnisse speichert TriAtlas nur im Browser (`localStorage`). Über das Backup im Profil kannst du die Daten sichern und auf ein anderes Gerät übertragen.
- **Externe Dienste** werden nur für Kartenkacheln, Höhendaten, Routing und die Ortssuche angefragt. Dabei sehen diese Dienste deine IP-Adresse und den Kartenausschnitt.
- **Renntermine** sind zum Teil aus früheren Austragungen geschätzt und in der App als „Datum geschätzt“ markiert. Bitte immer beim Veranstalter prüfen.
- **Radstrecken** sind Annäherungen an den veröffentlichten Streckenverlauf und keine offiziellen GPX-Tracks.
- **Prognosen und Rechner** liefern Richtwerte aus anerkannten Faustformeln. Sie ersetzen keine Leistungsdiagnostik und kein Training mit Trainer.
- Marken wie IRONMAN oder Challenge gehören ihren Inhabern. TriAtlas steht in keiner Verbindung zu den Veranstaltern.

## Quellen und Lizenzen

| Quelle                                                                                          | Verwendung                                                       |
| ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| [OpenStreetMap](https://www.openstreetmap.org/copyright)                                        | Kartendaten © OpenStreetMap-Mitwirkende (ODbL)                   |
| [CARTO](https://carto.com/attributions)                                                         | Kartenstile „Nacht“ und „Hell“                                   |
| [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) | Satellitenbilder (Esri, Maxar, Earthstar Geographics)            |
| [CyclOSM](https://www.cyclosm.org)                                                              | Radkarte (CC BY-SA)                                              |
| [OpenTopoMap](https://opentopomap.org/about)                                                    | Topografische Karte (CC BY-SA), SRTM                             |
| [Terrain Tiles auf AWS](https://registry.opendata.aws/terrain-tiles/)                           | Höhendaten von Mapzen (u. a. SRTM, GMTED2010, ETOPO1)            |
| [BRouter](https://brouter.de)                                                                   | Radrouting mit Höhenprofil                                       |
| [OSRM (FOSSGIS)](https://routing.openstreetmap.de/about.html)                                   | Routing über routing.openstreetmap.de                            |
| [Photon](https://photon.komoot.io)                                                              | Ortssuche von komoot                                             |
| [Natural Earth](https://www.naturalearthdata.com) über `world-atlas`                            | Landflächen für Globus und Ersatzkarte (gemeinfrei)              |
| Inter, Barlow Condensed, JetBrains Mono                                                         | Schriften ([SIL Open Font License](https://openfontlicense.org)) |
| [Lucide](https://lucide.dev)                                                                    | Icons (ISC)                                                      |

Die Quellen stehen auch in der App unter **Profil → Über TriAtlas**.
