import React, { useState, useEffect, useRef } from 'react';
import { Text, TouchableOpacity, StyleSheet, Alert, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import * as SMS from 'expo-sms';
import { Accelerometer } from 'expo-sensors';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKEND_URL = 'http://192.168.1.49:5000';
const EMERGENCY_CONTACT = '6396274782';
const QUEUE_KEY = 'ABHAYA_OFFLINE_SOS_QUEUE';

type ThreatLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export default function HomeScreen() {
  const [guardianActive, setGuardianActive] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);

  const [liveJerk, setLiveJerk] = useState(0.10);
  const [spatialRisk, setSpatialRisk] = useState(0.15);
  const [zoneName, setZoneName] = useState('Scanning Area...');
  const [nearestPolice, setNearestPolice] = useState('Locating...');
  const [liveThreat, setLiveThreat] = useState<ThreatLevel>('LOW');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [lastScanTime, setLastScanTime] = useState<string>('Initializing...');

  const lastAutoSosRef = useRef<number>(0);

  // 1. Live Accelerometer Motion Monitor (300ms)
  useEffect(() => {
    Accelerometer.setUpdateInterval(300);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      const totalG = Math.sqrt(x * x + y * y + z * z);
      const deltaG = Math.abs(totalG - 1.0);
      const normalized = Math.min(1.0, Math.max(0.05, Number((deltaG / 1.4).toFixed(2))));
      setLiveJerk(normalized);
    });
    return () => sub.remove();
  }, []);

  // 2. Continuous Autonomous Scanner (Har 4 sec mein live GPS + Backend Geo-Dataset se khud check karta hai)
  useEffect(() => {
    if (!guardianActive) return;

    const runAutonomousScan = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;

        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        const lat = loc.coords.latitude;
        const lng = loc.coords.longitude;
        setCoords({ lat, lng });

        let areaRisk = 0.25;
        try {
          const geoRes = await fetch(`${BACKEND_URL}/api/risk/inspect?lat=${lat}&lng=${lng}`);
          if (geoRes.ok) {
            const geoData = await geoRes.json();
            areaRisk = geoData.risk ?? 0.25;
            setSpatialRisk(areaRisk);
            setZoneName(geoData.zone || 'General Corridor');
            setNearestPolice(
              geoData.nearestPolice ? `${geoData.nearestPolice} (${geoData.policeKm} km)` : 'N/A'
            );
            setIsOnline(true);
          }
        } catch {
          setIsOnline(false);
          const hour = new Date().getHours();
          areaRisk = hour >= 22 || hour < 5 ? 0.55 : 0.25;
          setSpatialRisk(areaRisk);
          setZoneName('Offline Edge Mode');
        }

        const estimatedAcoustic = liveJerk > 0.65 ? 0.88 : liveJerk > 0.35 ? 0.52 : 0.18;
        const fusedScore = liveJerk * 0.45 + estimatedAcoustic * 0.35 + areaRisk * 0.20;

        let detected: ThreatLevel = 'LOW';
        if (liveJerk > 0.72 || fusedScore >= 0.65) {
          detected = 'HIGH';
        } else if (liveJerk > 0.35 || fusedScore >= 0.36) {
          detected = 'MEDIUM';
        }

        setLiveThreat(detected);
        setLastScanTime(new Date().toLocaleTimeString());

        // Auto-Dispatch SOS if HIGH danger detected (15s cooldown)
        const now = Date.now();
        if (detected === 'HIGH' && now - lastAutoSosRef.current > 15000) {
          lastAutoSosRef.current = now;
          dispatchAlert(lat, lng, liveJerk, estimatedAcoustic, areaRisk, true);
        }
      } catch {
        // Ignore transient GPS errors
      }
    };

    runAutonomousScan();
    const timer = setInterval(runAutonomousScan, 4000);
    return () => clearInterval(timer);
  }, [guardianActive, liveJerk]);

  // 3. Offline Queue Auto-Sync Watcher
  useEffect(() => {
    const syncQueue = async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/`, { method: 'GET' });
        const reachable = res.ok;
        setIsOnline(reachable);

        const raw = await AsyncStorage.getItem(QUEUE_KEY);
        const queue = raw ? JSON.parse(raw) : [];
        setPendingCount(queue.length);

        if (reachable && queue.length > 0) {
          const remaining = [];
          for (const item of queue) {
            try {
              const r = await fetch(`${BACKEND_URL}/api/incidents/create`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(item),
              });
              if (!r.ok) remaining.push(item);
            } catch {
              remaining.push(item);
            }
          }
          await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
          setPendingCount(remaining.length);
        }
      } catch {
        setIsOnline(false);
      }
    };

    syncQueue();
    const interval = setInterval(syncQueue, 5000);
    return () => clearInterval(interval);
  }, []);

  const dispatchAlert = async (
    lat: number,
    lng: number,
    jerk: number,
    acoustic: number,
    risk: number,
    isAuto: boolean
  ) => {
    setIsSending(true);
    const payload = {
      userId: 'USR_VICTIM_MOBILE',
      location: { lat, lng },
      telemetry: {
        kinematicJerk: jerk,
        acousticRms: acoustic,
        spatialCrimeRisk: risk,
      },
      isHardwareTrigger: isAuto || jerk > 0.72,
    };

    try {
      const response = await fetch(`${BACKEND_URL}/api/incidents/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();

      if (data.status === 'success') {
        setIsOnline(true);
        Alert.alert(
          isAuto ? 'AUTO-GUARDIAN TRIGGERED!' : 'Guardian Alert Dispatched',
          `AI Severity: ${data.data.severity}\n` +
          `Zone: ${data.data.geoContext?.zone || 'General'}\n` +
          `Nearest PS: ${data.data.geoContext?.nearestPolice || 'N/A'}\n` +
          `Evidence Block: #${data.data.evidenceIndex}`
        );
      }
    } catch {
      setIsOnline(false);
      const raw = await AsyncStorage.getItem(QUEUE_KEY);
      const queue = raw ? JSON.parse(raw) : [];
      queue.push(payload);
      await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
      setPendingCount(queue.length);

      const smsText = `ABHAYA OFFLINE SOS (${liveThreat}): Need urgent help! GPS: https://maps.google.com/?q=${lat},${lng}`;
      const smsAvailable = await SMS.isAvailableAsync();
      if (smsAvailable) {
        SMS.sendSMSAsync([EMERGENCY_CONTACT], smsText);
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleManualSOS = async () => {
    const lat = coords?.lat ?? 29.3752;
    const lng = coords?.lng ?? 79.5322;
    const acoustic = liveThreat === 'HIGH' ? 0.88 : liveThreat === 'MEDIUM' ? 0.52 : 0.18;
    await dispatchAlert(lat, lng, liveJerk, acoustic, spatialRisk, false);
  };

  const threatColor =
    liveThreat === 'HIGH' ? '#EF4444' : liveThreat === 'MEDIUM' ? '#F59E0B' : '#22C55E';

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>ABHAYA</Text>
      <Text style={styles.subtitle}>Autonomous Continuous Guardian</Text>

      <View style={[styles.monitorCard, { borderColor: threatColor }]}>
        <View style={styles.monitorHeader}>
          <Text style={styles.monitorLabel}>AUTO-DETECTED THREAT</Text>
          <TouchableOpacity onPress={() => setGuardianActive(!guardianActive)}>
            <Text style={styles.toggleText}>
              {guardianActive ? '● LIVE SCAN' : '○ PAUSED'}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.threatBadge, { color: threatColor }]}>{liveThreat}</Text>

        <Text style={styles.telemetryLine}>
          Motion: {liveJerk.toFixed(2)}g  |  Area Risk: {spatialRisk.toFixed(2)}
        </Text>
        <Text style={styles.locationLine}>Zone: {zoneName}</Text>
        <Text style={styles.locationLine}>Police: {nearestPolice}</Text>
        <Text style={styles.scanTime}>Last Auto-Scan: {lastScanTime}</Text>
      </View>

      <TouchableOpacity
        style={[styles.sosButton, isSending && styles.sosButtonDisabled]}
        onPress={handleManualSOS}
        disabled={isSending}
      >
        <Text style={styles.sosText}>{isSending ? 'SENDING...' : 'SOS'}</Text>
      </TouchableOpacity>

      <Text style={styles.hint}>
        No manual selection needed — evaluates GPS + Police Datasets + Motion automatically!
      </Text>

      <View style={styles.statusContainer}>
        <Text style={[styles.statusText, { color: isOnline ? '#22C55E' : '#F59E0B' }]}>
          Internet: {isOnline ? 'ON (Cloud ML + Geo Datasets)' : 'OFF (Offline Queue + SMS)'}
        </Text>
        {pendingCount > 0 && (
          <Text style={styles.queueText}>Queued Alerts Pending Sync: {pendingCount}</Text>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  title: {
    fontSize: 36,
    fontWeight: '800',
    color: '#EF4444',
    letterSpacing: 2,
  },
  subtitle: {
    fontSize: 13,
    color: '#94A3B8',
    marginBottom: 16,
  },
  monitorCard: {
    width: '100%',
    backgroundColor: '#1E293B',
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 14,
    marginBottom: 22,
    alignItems: 'center',
  },
  monitorHeader: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  monitorLabel: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '700',
  },
  toggleText: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '700',
  },
  threatBadge: {
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginVertical: 2,
  },
  telemetryLine: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 2,
  },
  locationLine: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
  },
  scanTime: {
    color: '#64748B',
    fontSize: 10,
    marginTop: 4,
  },
  sosButton: {
    width: 185,
    height: 185,
    borderRadius: 92.5,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 12,
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
  },
  sosButtonDisabled: {
    backgroundColor: '#7F1D1D',
  },
  sosText: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: 'bold',
  },
  hint: {
    marginTop: 20,
    color: '#64748B',
    fontSize: 12,
    textAlign: 'center',
  },
  statusContainer: {
    marginTop: 10,
    alignItems: 'center',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  queueText: {
    marginTop: 4,
    color: '#FBBF24',
    fontSize: 12,
  },
});