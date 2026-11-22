const fs = require('fs');
const path = require('path');

const DATASET_DIR = path.join(__dirname, 'datasets');
const FAR_KM = 10;
const NIGHT_BOOST = 0.15;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const r3 = (x) => Math.round(x * 1000) / 1000;

function loadJson(name) {
  const p = path.join(DATASET_DIR, name);
  if (!fs.existsSync(p)) return [];
  try {
    const data = JSON.parse(fs.readFileSync(p, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

const policeStations = loadJson('police_stations.json').filter(
  (s) => Number.isFinite(s.lat) && Number.isFinite(s.lng)
);
const riskZones = loadJson('risk_zones.json').filter(
  (z) =>
    z.enabled !== false &&
    Number.isFinite(z.lat) &&
    Number.isFinite(z.lng) &&
    Number.isFinite(z.radiusKm) &&
    Number.isFinite(z.risk)
);
console.log(`[geo] ${policeStations.length} police stations, ${riskZones.length} risk zones load hue`);

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

function istHour() {
  return new Date(Date.now() + 5.5 * 3600 * 1000).getUTCHours();
}

function computeSpatialRisk(lat, lng, hour = istHour()) {
  let nearest = null;
  let nearestKm = null;
  for (const s of policeStations) {
    const km = haversineKm(lat, lng, s.lat, s.lng);
    if (nearestKm === null || km < nearestKm) {
      nearestKm = km;
      nearest = s;
    }
  }
  const policeRisk = nearestKm === null ? 0 : clamp(nearestKm / FAR_KM, 0, 1);

  let zoneRisk = 0;
  let zoneLabel = null;
  for (const z of riskZones) {
    const km = haversineKm(lat, lng, z.lat, z.lng);
    let r = 0;
    if (km <= z.radiusKm) r = z.risk;
    else if (km <= z.radiusKm * 1.5) r = z.risk * (1 - (km - z.radiusKm) / (z.radiusKm * 0.5));
    if (r > zoneRisk) {
      zoneRisk = r;
      zoneLabel = z.label || 'unnamed zone';
    }
  }

  // Police Station Safe-Buffer: 800m ke andar hone par risk drastically kam ho jata hai
  if (nearestKm !== null && nearestKm <= 0.8) {
    zoneRisk = zoneRisk * 0.25;
    if (!zoneLabel) zoneLabel = `Near ${nearest.name} (Safe Buffer)`;
  }

  const isNight = hour >= 22 || hour < 5;
  const nightBoost = isNight ? NIGHT_BOOST : 0;

  const risk = clamp(Math.max(policeRisk, zoneRisk) + nightBoost, 0, 1);

  return {
    risk: r3(risk),
    policeKm: nearestKm === null ? null : r3(nearestKm),
    nearestPolice: nearest ? nearest.name || 'Police (unnamed)' : null,
    policeRisk: r3(policeRisk),
    zone: zoneLabel,
    zoneRisk: r3(zoneRisk),
    isNight,
    nightBoost,
    policeDataLoaded: policeStations.length > 0,
  };
}

const getPoliceStations = () =>
  policeStations.map((s) => ({ name: s.name || 'Police (unnamed)', lat: s.lat, lng: s.lng }));
const getRiskZones = () =>
  riskZones.map((z) => ({ label: z.label, lat: z.lat, lng: z.lng, radiusKm: z.radiusKm, risk: z.risk }));

module.exports = { computeSpatialRisk, getPoliceStations, getRiskZones, haversineKm };
