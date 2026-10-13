require('dotenv').config();
const express = require('express');
const axios = require('axios');

const app = express();
app.use(express.json());

const EMERGENCY_NUMBER = process.env.EMERGENCY_NUMBER || '6396274782';
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

// Fast2SMS se SMS bhejna (har SMS ~Rs 5)
async function sendSms(toNumber, message) {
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

// Severity ai-service ke ML model se aayegi. Wo service abhi na chale to
// fail-safe: High maano (emergency mein alert rokna sahi nahi hai).
async function getSeverity(location, telemetry) {
  try {
    const r = await axios.post(
      `${AI_SERVICE_URL}/triage`,
      { location, telemetry },
      { timeout: 3000 }
    );
    return { severity: r.data.severity, source: 'ml-model' };
  } catch (e) {
    return { severity: 'High', source: 'fallback-default' };
  }
}

app.get('/', (req, res) => {
  res.send('ABHAYA Backend is running!');
});

// Mobile app yahan bhejti hai
app.post('/api/incidents/create', async (req, res) => {
  const { userId, location, telemetry } = req.body;
  console.log('Incident received:', userId, location);

  if (!location || typeof location.lat !== 'number' || typeof location.lng !== 'number') {
    return res.status(400).json({ status: 'error', message: 'Valid location (lat, lng) required' });
  }

  const triage = await getSeverity(location, telemetry);

  const message =
    `EMERGENCY (${triage.severity}): I need help. ` +
    `Location: https://maps.google.com/?q=${location.lat},${location.lng}`;

  try {
    const smsResult = await sendSms(EMERGENCY_NUMBER, message);
    console.log('SMS sent:', smsResult, '| severity:', triage.severity, `(${triage.source})`);
    res.json({
      status: 'success',
      data: { severity: triage.severity, triageSource: triage.source },
    });
  } catch (error) {
    const details = error.response ? error.response.data : error.message;
    console.error('SMS failed:', details);
    res.status(502).json({ status: 'error', message: 'SMS failed', details });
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
  console.log('Server running on port 5000');
});