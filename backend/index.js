require('dotenv').config();
const express = require('express');
const axios = require('axios');

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.send('ABHAYA Backend is running!');
});

app.post('/trigger-emergency', async (req, res) => {
  const { latitude, longitude, toNumber } = req.body;

  try {
    const response = await axios.post('https://www.fast2sms.com/dev/bulkV2', {
      route: 'q',
      message: `EMERGENCY ALERT: I need help. My location: https://maps.google.com/?q=${latitude},${longitude}`,
      language: 'english',
      flash: 0,
      numbers: toNumber
    }, {
      headers: {
        authorization: process.env.FAST2SMS_API_KEY,
        'Content-Type': 'application/json'
      }
    });

    console.log('SMS sent:', response.data);
    res.json({ status: 'success', message: 'Emergency alert sent', data: response.data });
  } catch (error) {
    console.error('Error sending SMS:', error.response ? error.response.data : error.message);
    res.status(500).json({
      status: 'error',
      message: error.message,
      details: error.response ? error.response.data : null
    });
  }
});

app.listen(5000, () => {
  console.log('Server running on port 5000');
});