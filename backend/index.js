require('dotenv').config();
const express = require('express');
const axios = require('axios');
const path = require('path');
const { addEvidence, verifyLedger, loadLedger } = require('./evidence');

const app = express();
app.use(express.json());

const EMERGENCY_NUMBER = process.env.EMERGENCY_NUMBER || '6396274782';
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';
// .env mein DRY_RUN=true rakho to SMS nahi jayega aur paise nahi katenge (testing ke liye)
const DRY_RUN = process.env.DRY_RUN === 'true';

// Fast2SMS se SMS bhejna (har SMS ~Rs 5)
async function sendSms(toNumber, message) {
  if (DRY_RUN) {
    console.log('[DRY_RUN] SMS nahi bheja:', message);
    return { dryRun: true };
  }
  const res = await axios.post(
    'https://www.fast2sms.com/dev/bulkV2',
    { route: 'q', message, language: 'english', flash: 0, numbers: toNumber },
    {
      headers: {
        authorization: process.env.FAST2SMS_API_KEY,
        'Content-Type': 'application/json',
      },
      timeout: 10000,
    }
  );
  return res.data;
}

// Severity ai-service ke ML model se aati hai. Wo service na chale to
// fail-safe: High maano (emergency mein alert rokna sahi nahi hai).
async function getSeverity(userId, telemetry, isHardwareTrigger) {
  try {
    const r = await axios.post(
      `${AI_SERVICE_URL}/v1/triage/evaluate`,
      {
        userId: userId || 'UNKNOWN',
        kinematicJerk: telemetry?.kinematicJerk ?? 0,
        acousticRms: telemetry?.acousticRms ?? 0,
        spatialCrimeRisk: telemetry?.spatialCrimeRisk ?? 0,
        isHardwareTrigger: Boolean(isHardwareTrigger),
      },
      { timeout: 3000 }
    );
    return { severity: r.data.severity, source: 'ml-model', confidence: r.data.confidence };
  } catch (e) {
    console.error('AI service call failed:', e.message);
    return { severity: 'HIGH', source: 'fallback-default' };
  }
}

app.get('/', (req, res) => {
  res.send('ABHAYA Backend is running!');
});

// Live Responder Web Dashboard
app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

// Mobile app yahan bhejti hai
app.post('/api/incidents/create', async (req, res) => {
  const { userId, location, telemetry, isHardwareTrigger } = req.body;
  console.log('Incident received:', userId, location);

  if (!location || typeof location.lat !== 'number' || typeof location.lng !== 'number') {
    return res.status(400).json({ status: 'error', message: 'Valid location (lat, lng) required' });
  }

  const triage = await getSeverity(userId, telemetry, isHardwareTrigger);

  // Evidence record. Fail ho to bhi alert nahi rukna chahiye.
  let evidence = null;
  try {
    evidence = addEvidence({
      userId,
      lat: location.lat,
      lng: location.lng,
      severity: triage.severity,
    });
    console.log('Evidence #' + evidence.index, evidence.hash.slice(0, 16) + '...');
  } catch (e) {
    console.error('Evidence log failed:', e.message);
  }

  const message =
    `EMERGENCY (${triage.severity}): I need help. ` +
    `Location: https://maps.google.com/?q=${location.lat},${location.lng}`;

  try {
    const smsResult = await sendSms(EMERGENCY_NUMBER, message);
    console.log('SMS result:', smsResult, '| severity:', triage.severity, `(${triage.source})`);
    res.json({
      status: 'success',
      data: {
        severity: triage.severity,
        triageSource: triage.source,
        confidence: triage.confidence ?? null,
        evidenceIndex: evidence ? evidence.index : null,
        evidenceHash: evidence ? evidence.hash : null,
      },
    });
  } catch (error) {
    const details = error.response ? error.response.data : error.message;
    console.error('SMS failed:', details);
    res.status(502).json({ status: 'error', message: 'SMS failed', details });
  }
});

// Evidence ledger dekhna (abhi koi login nahi hai, sirf local testing ke liye)
app.get('/api/evidence', (req, res) => {
  try {
    res.json({ status: 'success', data: loadLedger() });
  } catch (e) {
    res.status(500).json({ status: 'error', message: e.message });
  }
});

// Chain ki jaanch: koi record badla ho to yahan pakda jayega
app.get('/api/evidence/verify', (req, res) => {
  try {
    res.json({ status: 'success', data: verifyLedger() });
  } catch (e) {
    res.status(500).json({
      status: 'error',
      message: 'Ledger padha nahi ja raha (file corrupt ho sakti hai)',
      details: e.message,
    });
  }
});

// Purana route, Postman test ke liye
app.post('/trigger-emergency', async (req, res) => {
  const { latitude, longitude, toNumber } = req.body;
  try {
    const data = await sendSms(
      toNumber || EMERGENCY_NUMBER,
      `EMERGENCY ALERT: I need help. Location: https://maps.google.com/?q=${latitude},${longitude}`
    );
    res.json({ status: 'success', data });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      details: error.response ? error.response.data : error.message,
    });
  }
});

app.listen(5000, '0.0.0.0', () => {
  console.log('Server running on port 5000' + (DRY_RUN ? ' (DRY_RUN: SMS band)' : ''));
});