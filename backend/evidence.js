// ABHAYA Evidence Ledger: har incident ka SHA-256 hash, pichhle hash se linked.
// Ek record badla to uska hash badlega, aur aage ki poori chain toot jayegi.
//
// Limit (viva mein khud bata dena):
// 1. Jiske paas server ki file hai wo poori chain dobara bana sakta hai.
//    Fix: latest hash ko bahar anchor karo (email/SMS/doosra server) ya HMAC secret use karo.
// 2. Sirf aakhri record delete karne se chain valid hi rehti hai, jab tak
//    latest hash bahar save na ho.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const LEDGER_PATH = path.join(DATA_DIR, 'ledger.json');
const GENESIS_HASH = '0'.repeat(64);

function computeHash(block) {
  // Array use kiya taaki fields ka order hamesha fixed rahe
  const payload = JSON.stringify([
    block.index,
    block.timestamp,
    block.userId,
    block.lat,
    block.lng,
    block.severity,
    block.prevHash,
  ]);
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function loadLedger() {
  if (!fs.existsSync(LEDGER_PATH)) return [];
  return JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
}

function saveLedger(ledger) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(LEDGER_PATH, JSON.stringify(ledger, null, 2));
}

function addEvidence({ userId, lat, lng, severity }) {
  const ledger = loadLedger();
  const prev = ledger[ledger.length - 1];

  const block = {
    index: ledger.length,
    timestamp: new Date().toISOString(),
    userId,
    lat,
    lng,
    severity,
    prevHash: prev ? prev.hash : GENESIS_HASH,
  };
  block.hash = computeHash(block);

  ledger.push(block);
  saveLedger(ledger);
  return block;
}

function verifyLedger() {
  const ledger = loadLedger();

  for (let i = 0; i < ledger.length; i++) {
    const block = ledger[i];
    const expectedPrev = i === 0 ? GENESIS_HASH : ledger[i - 1].hash;

    if (block.prevHash !== expectedPrev) {
      return { valid: false, total: ledger.length, brokenAt: i, reason: 'prevHash link toot gaya (record hata ya badla)' };
    }
    if (computeHash(block) !== block.hash) {
      return { valid: false, total: ledger.length, brokenAt: i, reason: 'record ka data badla hua hai' };
    }
  }
  return { valid: true, total: ledger.length, brokenAt: null };
}

module.exports = { addEvidence, verifyLedger, loadLedger };