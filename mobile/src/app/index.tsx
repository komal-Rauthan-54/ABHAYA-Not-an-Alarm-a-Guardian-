import React, { useState, useEffect } from 'react';
import { Text, TouchableOpacity, StyleSheet, Alert, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKEND_URL = 'http://192.168.31.235:5000';
const QUEUE_KEY = 'ABHAYA_OFFLINE_SOS_QUEUE';

export default function HomeScreen() {
  const [isSending, setIsSending] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);

  // Check backend reachability & flush offline queue every 5 seconds
  useEffect(() => {
    const syncEngine = async () => {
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
          if (remaining.length === 0) {
            Alert.alert('Offline SOS Synced', 'Queued emergency alert has been delivered to ABHAYA server!');
          }
        }
      } catch {
        setIsOnline(false);
        const raw = await AsyncStorage.getItem(QUEUE_KEY);
        setPendingCount(raw ? JSON.parse(raw).length : 0);
      }
    };

    syncEngine();
    const interval = setInterval(syncEngine, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleSOSPress = async () => {
    setIsSending(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location access is required to dispatch emergency response.');
        setIsSending(false);
        return;
      }

      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const payload = {
        userId: 'USR_VICTIM_MOBILE',
        location: {
          lat: currentLocation.coords.latitude,
          lng: currentLocation.coords.longitude,
        },
        telemetry: {
          kinematicJerk: 0.88,
          acousticRms: 0.91,
          spatialCrimeRisk: 0.80,
        },
        isHardwareTrigger: false,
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
            'Guardian Alert Dispatched',
            `Location: ${payload.location.lat.toFixed(4)}, ${payload.location.lng.toFixed(4)}\nAI Severity: ${data.data.severity}\nEvidence Block: #${data.data.evidenceIndex}`
          );
          return;
        }
      } catch {
        setIsOnline(false);
        const raw = await AsyncStorage.getItem(QUEUE_KEY);
        const queue = raw ? JSON.parse(raw) : [];
        queue.push(payload);
        await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
        setPendingCount(queue.length);

        Alert.alert(
          'Offline Mode: SOS Queued',
          'No internet connection. Your GPS & telemetry are saved locally and will auto-dispatch the moment connectivity returns.'
        );
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>ABHAYA</Text>
      <Text style={styles.subtitle}>Not an Alarm, a Guardian</Text>

      <TouchableOpacity
        style={[styles.sosButton, isSending && styles.sosButtonDisabled]}
        onPress={handleSOSPress}
        disabled={isSending}
      >
        <Text style={styles.sosText}>{isSending ? 'DISPATCHING...' : 'SOS'}</Text>
      </TouchableOpacity>

      <Text style={styles.hint}>Tap to trigger instant AI Triage & Dispatch</Text>

      <View style={styles.statusContainer}>
        <Text style={[styles.statusText, { color: isOnline ? '#22C55E' : '#F59E0B' }]}>
          Internet: {isOnline ? 'ON' : 'OFF (Offline Queue Active)'}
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
    fontSize: 38,
    fontWeight: '800',
    color: '#EF4444',
    letterSpacing: 2,
  },
  subtitle: {
    fontSize: 14,
    color: '#94A3B8',
    marginBottom: 60,
  },
  sosButton: {
    width: 220,
    height: 220,
    borderRadius: 110,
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
    fontSize: 30,
    fontWeight: 'bold',
  },
  hint: {
    marginTop: 40,
    color: '#64748B',
    fontSize: 13,
    textAlign: 'center',
  },
  statusContainer: {
    marginTop: 14,
    alignItems: 'center',
  },
  statusText: {
    fontSize: 13,
    fontWeight: '700',
  },
  queueText: {
    marginTop: 4,
    color: '#FBBF24',
    fontSize: 12,
  },
});