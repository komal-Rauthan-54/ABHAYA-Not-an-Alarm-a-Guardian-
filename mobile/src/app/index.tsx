import React, { useState } from 'react';
import { Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';

// Aapke Wi-Fi ka IPv4 Address
const BACKEND_URL = 'http://192.168.31.235:5000';

export default function HomeScreen() {
  const [isSending, setIsSending] = useState(false);

  const handleSOSPress = async () => {
    setIsSending(true);
    try {
      // 1. GPS Permission Check
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location access is required to dispatch emergency response.');
        setIsSending(false);
        return;
      }

      // 2. High-Accuracy Live Location
      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const latitude = currentLocation.coords.latitude;
      const longitude = currentLocation.coords.longitude;

      // 3. Send Incident Data to Backend Relay
      const response = await fetch(`${BACKEND_URL}/api/incidents/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: 'USR_VICTIM_MOBILE',
          location: {
            lat: latitude,
            lng: longitude,
          },
          telemetry: {
            kinematicJerk: 0.88,
            acousticRms: 0.91,
            spatialCrimeRisk: 0.80
          },
          isHardwareTrigger: false
        }),
      });

      const data = await response.json();

      if (data.status === 'success') {
        Alert.alert(
          'Guardian Alert Dispatched',
          `Location Captured:\nLat: ${latitude.toFixed(4)}, Lng: ${longitude.toFixed(4)}\nAI Severity: ${data.data.severity}`
        );
      } else {
        Alert.alert('Dispatch Error', 'Failed to route emergency alert.');
      }
    } catch (error) {
      Alert.alert('Connection Error', 'Could not reach ABHAYA backend server. Check Wi-Fi connection.');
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
});