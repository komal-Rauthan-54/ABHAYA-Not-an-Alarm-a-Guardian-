// Ek baar chalao: node fetch_police_stations.js
// OpenStreetMap (Overpass API) se police stations ki real locations laata hai
// aur datasets/police_stations.json mein save karta hai.
// Data: (c) OpenStreetMap contributors, ODbL licence. Report/PPT mein credit likhna.
//
// Dhyan: OSM mein kuch local chowki/stations missing ho sakte hain.
// File kholke check karo, kuch missing ho to haath se add kar sakte ho.
const fs = require('fs');
const path = require('path');

// south, west, north, east: Kumaon + Terai (Rudrapur, Haldwani, Nainital, Almora tak)
const BBOX = '28.6,78.8,30.0,80.3';

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const QUERY = `[out:json][timeout:90];
(
  node["amenity"="police"](${BBOX});
  way["amenity"="police"](${BBOX});
  relation["amenity"="police"](${BBOX});
);
out center tags;`;

function toStations(elements) {
  return elements
    .map((el) => {
      const lat = el.lat ?? (el.center && el.center.lat);
      const lng = el.lon ?? (el.center && el.center.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const tags = el.tags || {};
      return {
        name: tags.name || tags['name:en'] || 'Police (unnamed)',
        lat,
        lng,
        osmId: `${el.type}/${el.id}`,
      };
    })
    .filter(Boolean);
}

async function main() {
  for (const url of ENDPOINTS) {
    try {
      console.log('Trying', url, '...');
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'abhaya-student-project/1.0',
        },
        body: 'data=' + encodeURIComponent(QUERY),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();

      const stations = toStations(json.elements || []);
      const outDir = path.join(__dirname, 'datasets');
      fs.mkdirSync(outDir, { recursive: true });
      const outPath = path.join(outDir, 'police_stations.json');
      fs.writeFileSync(outPath, JSON.stringify(stations, null, 2));

      console.log(`Saved ${stations.length} police stations -> ${outPath}`);
      console.log('Sample:', stations.slice(0, 5).map((s) => s.name).join(' | '));
      return;
    } catch (e) {
      console.error('Fail:', e.message);
    }
  }
  console.error('Dono servers fail hue. Internet check karke thodi der baad dobara try karo.');
  process.exit(1);
}

if (require.main === module) main();

module.exports = { toStations };