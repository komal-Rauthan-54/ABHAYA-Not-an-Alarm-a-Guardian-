require('dotenv').config();
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const { computeSpatialRisk, getPoliceStations, getRiskZones } = require('./geo');

const app = express();
const PORT = process.env.PORT || 5000;
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000';
const DRY_RUN = process.env.DRY_RUN !== 'false';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ==========================================
// 1. SHA-256 TAMPER-EVIDENT FORENSIC LEDGER
// ==========================================
const DATA_DIR = path.join(__dirname, 'data');
const LEDGER_FILE = path.join(DATA_DIR, 'ledger.json');

function sha256(data) {
  return crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

function initLedger() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(LEDGER_FILE)) {
    const genesisBlock = {
      index: 0,
      timestamp: new Date().toISOString(),
      userId: 'SYSTEM_GENESIS',
      location: { lat: 29.3752, lng: 79.5322 },
      severity: 'LOW',
      telemetry: { kinematicJerk: 0, acousticRms: 0, spatialCrimeRisk: 0.15 },
      prevHash: '0'.repeat(64),
    };
    genesisBlock.hash = sha256(genesisBlock);
    fs.writeFileSync(LEDGER_FILE, JSON.stringify([genesisBlock], null, 2));
  }
}

function readLedger() {
  initLedger();
  return JSON.parse(fs.readFileSync(LEDGER_FILE, 'utf8'));
}

function appendToLedger(entry) {
  const ledger = readLedger();
  const prevBlock = ledger[ledger.length - 1];
  const newBlock = {
    index: prevBlock.index + 1,
    timestamp: new Date().toISOString(),
    ...entry,
    prevHash: prevBlock.hash,
  };
  newBlock.hash = sha256(newBlock);
  ledger.push(newBlock);
  fs.writeFileSync(LEDGER_FILE, JSON.stringify(ledger, null, 2));
  return newBlock;
}

function verifyLedgerChain() {
  const ledger = readLedger();
  for (let i = 0; i < ledger.length; i++) {
    const block = ledger[i];
    const { hash, ...blockWithoutHash } = block;
    const recalculated = sha256(blockWithoutHash);
    if (hash !== recalculated) {
      return { valid: false, brokenIndex: i, totalRecords: ledger.length };
    }
    if (i > 0 && block.prevHash !== ledger[i - 1].hash) {
      return { valid: false, brokenIndex: i, totalRecords: ledger.length };
    }
  }
  return { valid: true, brokenIndex: null, totalRecords: ledger.length };
}

initLedger();

// ==========================================
// 2. HEALTH & DASHBOARD ROUTES
// ==========================================
app.get('/', (req, res) => {
  res.json({
    service: 'ABHAYA Guardian Gateway',
    status: 'ONLINE',
    dryRun: DRY_RUN,
    datasets: {
      policeStations: getPoliceStations().length,
      riskZones: getRiskZones().length,
    },
  });
});

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

// ==========================================
// 3. GEO-SPATIAL DATASETS & LIVE INSPECTOR
// ==========================================
app.get('/api/geo/datasets', (req, res) => {
  res.json({
    policeStations: getPoliceStations(),
    riskZones: getRiskZones(),
  });
});

app.get('/api/risk/inspect', (req, res) => {
  const lat = parseFloat(req.query.lat);
  const lng = parseFloat(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: 'Valid lat and lng required' });
  }
  const info = computeSpatialRisk(lat, lng);
  const threatLevel = info.risk >= 0.65 ? 'HIGH' : info.risk >= 0.35 ? 'MEDIUM' : 'LOW';
  res.json({ ...info, threatLevel });
});

// ==========================================
// 4. INCIDENT TRIAGE + LEDGER + SMS DISPATCH
// ==========================================
async function evaluateSeverityWithML(telemetry, isHardwareTrigger) {
  try {
    const response = await fetch(`${AI_SERVICE_URL}/v1/triage/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kinematic_jerk: telemetry.kinematicJerk ?? 0.2,
        acoustic_rms: telemetry.acousticRms ?? 0.2,
        spatial_crime_risk: telemetry.spatialCrimeRisk ?? 0.2,
        is_hardware_trigger: Boolean(isHardwareTrigger),
      }),
    });
    if (!response.ok) throw new Error(`ML HTTP ${response.status}`);
    const data = await response.json();
    return {
      severity: (data.severity || 'HIGH').toUpperCase(),
      source: 'ml-model',
      confidence: data.confidence || null,
    };
  } catch (err) {
    const score =
      (telemetry.kinematicJerk ?? 0) * 0.45 +
      (telemetry.acousticRms ?? 0) * 0.35 +
      (telemetry.spatialCrimeRisk ?? 0) * 0.2;
    const severity = isHardwareTrigger || score >= 0.65 ? 'HIGH' : score >= 0.35 ? 'MEDIUM' : 'LOW';
    return { severity, source: 'rule-fallback', confidence: null };
  }
}

async function dispatchEmergencySMS(severity, location) {
  const mapsLink = `https://maps.google.com/?q=${location.lat},${location.lng}`;
  const message = `EMERGENCY (${severity}): I need help. Location: ${mapsLink}`;

  if (DRY_RUN) {
    console.log(`[DRY_RUN] SMS nahi bheja: ${message}`);
    return { dryRun: true };
  }

  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
    const twilio = require('twilio')(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    const res = await twilio.messages.create({
      body: message,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: process.env.EMERGENCY_CONTACT_NUMBER,
    });
    return { dryRun: false, sid: res.sid };
  }

  console.log(`[SMS_SKIPPED_NO_CREDS] ${message}`);
  return { dryRun: true, reason: 'No Twilio credentials configured' };
}

app.post('/api/incidents/create', async (req, res) => {
  try {
    const { userId = 'USR_UNKNOWN', location, telemetry = {}, isHardwareTrigger = false } = req.body;

    if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng)) {
      return res.status(400).json({ status: 'error', message: 'Valid location {lat, lng} required' });
    }

    console.log('Incident received:', userId, location);

    // Always compute real spatial risk from our datasets (police_stations.json + risk_zones.json)
    const geoInfo = computeSpatialRisk(location.lat, location.lng);
    const mergedTelemetry = {
      kinematicJerk: Number((telemetry.kinematicJerk ?? 0.15).toFixed(2)),
      acousticRms: Number((telemetry.acousticRms ?? 0.18).toFixed(2)),
      spatialCrimeRisk: Number((telemetry.spatialCrimeRisk ?? geoInfo.risk).toFixed(2)),
    };

    const triage = await evaluateSeverityWithML(mergedTelemetry, isHardwareTrigger);

    const block = appendToLedger({
      userId,
      location: { lat: location.lat, lng: location.lng },
      severity: triage.severity,
      telemetry: mergedTelemetry,
      geoContext: {
        nearestPolice: geoInfo.nearestPolice,
        policeKm: geoInfo.policeKm,
        zone: geoInfo.zone,
      },
      triageSource: triage.source,
    });

    console.log(`Evidence #${block.index} ${block.hash.slice(0, 16)}...`);

    const smsResult = await dispatchEmergencySMS(triage.severity, location);
    console.log(`SMS result:`, smsResult, `| severity: ${triage.severity} (${triage.source})`);

    res.json({
      status: 'success',
      data: {
        incidentId: `INC_${block.index}`,
        evidenceIndex: block.index,
        hash: block.hash,
        severity: triage.severity,
        triageSource: triage.source,
        geoContext: geoInfo,
      },
    });
  } catch (err) {
    console.error('Incident creation error:', err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// ==========================================
// 5. EVIDENCE LEDGER API ENDPOINTS
// ==========================================
app.get('/api/evidence', (req, res) => {
  const records = readLedger();
  res.json({ total: records.length, records });
});

app.get('/api/evidence/verify', (req, res) => {
  const verification = verifyLedgerChain();
  res.json(verification);
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT} (DRY_RUN: ${DRY_RUN ? 'SMS band' : 'LIVE SMS'})`);
  console.log(`Live Dashboard: http://localhost:${PORT}/dashboard`);
});