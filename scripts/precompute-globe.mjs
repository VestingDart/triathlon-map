// ---------------------------------------------------------------------------
//  Pre-computes data for the 3D dotted globe and the offline fallback map.
//    node scripts/precompute-globe.mjs
//  Outputs:
//    src/data/generated/globe-dots.json  – land dots on a Fibonacci sphere (Int16 lat/lon ×100, base64)
//    src/data/generated/world-110m.json  – land polygons + country borders (GeoJSON, rounded)
// ---------------------------------------------------------------------------
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { feature, mesh } from 'topojson-client';
import { geoContains } from 'd3-geo';

const read = (p) => JSON.parse(readFileSync(new URL(`../node_modules/world-atlas/${p}`, import.meta.url)));
const out = new URL('../src/data/generated/', import.meta.url);
mkdirSync(out, { recursive: true });

const land110 = read('land-110m.json');
const countries110 = read('countries-110m.json');
const land = feature(land110, land110.objects.land);

// --- globe dots -------------------------------------------------------------
const N = Number(process.env.DOTS ?? 42000);
const golden = Math.PI * (3 - Math.sqrt(5));
const dots = [];
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const y = 1 - (i / (N - 1)) * 2;
  const r = Math.sqrt(1 - y * y);
  const theta = golden * i;
  const lat = (Math.asin(y) * 180) / Math.PI;
  const lon = ((((theta * 180) / Math.PI) % 360) + 540) % 360 - 180;
  void r;
  if (lat < -62) continue; // skip Antarctica – keeps the globe readable
  if (geoContains(land, [lon, lat])) dots.push([lat, lon]);
}
const buf = Buffer.alloc(dots.length * 4);
dots.forEach(([lat, lon], i) => {
  buf.writeInt16LE(Math.round(lat * 100), i * 4);
  buf.writeInt16LE(Math.round(lon * 100), i * 4 + 2);
});
writeFileSync(new URL('globe-dots.json', out), JSON.stringify({ count: dots.length, data: buf.toString('base64') }));
console.log(`globe dots: ${dots.length} of ${N} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);

// --- offline world map --------------------------------------------------------
const round = (c) => (typeof c[0] === 'number' ? [Math.round(c[0] * 100) / 100, Math.round(c[1] * 100) / 100] : c.map(round));
// The topology is spherical: rings may jump across the antimeridian (e.g. Chukotka is part of the
// Eurasia ring). Planar renderers such as MapLibre need continuous coordinates, so rings are unwrapped
// (longitudes may exceed ±180) and circumpolar rings (Antarctica) are closed via the pole.
function unwrapRing(ring) {
  const out = [[ring[0][0], ring[0][1]]];
  let offset = 0;
  for (let i = 1; i < ring.length; i++) {
    const d = ring[i][0] - ring[i - 1][0];
    if (d > 180) offset -= 360;
    else if (d < -180) offset += 360;
    out.push([ring[i][0] + offset, ring[i][1]]);
  }
  if (offset !== 0) {
    const last = out[out.length - 1];
    const poleLat = last[1] < 0 ? -90 : 90;
    out.push([last[0], poleLat], [out[0][0], poleLat], [out[0][0], out[0][1]]);
    return out;
  }
  // keep the bulk of the ring inside the primary world copy
  let minX = Infinity;
  let maxX = -Infinity;
  for (const [x] of out) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
  }
  const shift = Math.round((minX + maxX) / 2 / 360) * 360;
  return shift ? out.map(([x, y]) => [x - shift, y]) : out;
}
const planarPolys = [];
for (const f of land.features) {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const poly of polys) planarPolys.push(poly.map(unwrapRing));
}
const landOut = {
  type: 'FeatureCollection',
  features: [{ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: round(planarPolys) } }],
};
const borders = mesh(countries110, countries110.objects.countries, (a, b) => a !== b);
// split border lines where they jump across the antimeridian
const borderLines = [];
for (const line of borders.type === 'LineString' ? [borders.coordinates] : borders.coordinates) {
  let cur = [line[0]];
  for (let i = 1; i < line.length; i++) {
    if (Math.abs(line[i][0] - line[i - 1][0]) > 180) {
      if (cur.length > 1) borderLines.push(cur);
      cur = [];
    }
    cur.push(line[i]);
  }
  if (cur.length > 1) borderLines.push(cur);
}
const bordersOut = { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: round(borderLines) } };
writeFileSync(new URL('world-110m.json', out), JSON.stringify({ land: landOut, borders: bordersOut }));
console.log('world-110m.json written');
