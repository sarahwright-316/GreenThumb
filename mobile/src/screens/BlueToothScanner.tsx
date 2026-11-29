// ===== Imports =====
import React, { useState, useRef } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet } from 'react-native'; // CHANGED: replaced Button with TouchableOpacity (can be styled) and added StyleSheet
// ConnectDevice handles Bluetooth; Reading describes one light reading
import ConnectDevice, { Reading } from '../modules/sensor_connection/ble_manager';
// The central service converts readings and saves them in SQLite
import { load_data_into_storage } from '../services/greenThumb_central_service'

// ===== Types =====
// This screen uses the Reading type imported above.

// App.tsx hides this screen instead of removing it. That keeps ConnectDevice
// running, so readings still arrive and are saved while other screens are open.
function BluetoothScanner() {
  // ===== State & Refs =====

  // Holds every reading the sensor has sent so far
  const [readings, setReadings] = useState<Reading[]>([]);

  // Tracks whether no devices were found
  const [noDevice, setNoDevicesFound] = useState(false);

  // Holds the startScanning function from ConnectDevice
  // (a ref, because saving the function doesn't need to redraw the screen)
  const startScanRef = useRef<(() => void) | null>(null);

  // ===== Initialization =====
  // ConnectDevice starts Bluetooth and the first scan (see ble_manager.tsx).

  // ===== Event Listeners =====
  // Bluetooth listeners are in ble_manager.tsx. They send information here
  // through the onData, onScanReady and onNoDevicesFound callbacks below.

  // ===== Scanning =====
  // The "Try again" button below starts a scan using startScanRef.

  // ===== Connection Management =====
  // ble_manager.tsx connects and disconnects each device.

  // ===== UI Rendering =====

  // NEW: content above the readings, which scrolls with them in one list
  // Keep this as an element (<View>...</View>), not a function made inside this
  // component. A new function on each render would restart ConnectDevice.
  const listHeader = (
    <View>
      <Text style={styles.title}>{/* CHANGED: moved the inline style to styles and used the app's green */}
        Bluetooth Scanner
      </Text>

      {/* Device list + connect buttons */}
      <View>{/* CHANGED: removed height: 250, which cut off long device lists */}
        <ConnectDevice
          // Runs whenever new readings arrive from a sensor
          onData={newOnes => {
            // Add the new readings to the ones already on screen
            setReadings(old => old.concat(newOnes));
            console.log("Incoming data:", newOnes);
            console.log("Is array:", Array.isArray(newOnes));
            console.log("Storage function:", typeof load_data_into_storage);
            // Send the new readings to the central service to be saved
            load_data_into_storage(newOnes)
           }}
           
          // Saves the scan function so "Try again" can use it
          onScanReady={fn => {
            startScanRef.current = fn;
          }}
          // Shows or hides the "no devices" message
          onNoDevicesFound={foundNone => {
            setNoDevicesFound(foundNone);
          }}
        />
      </View>

      {/* Show button only when no devices are found */}
      {/* CHANGED: moved above the readings so it's easy to find */}
      {noDevice && (
        // NEW: friendly card around the existing "Try again" action
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No devices found</Text>
          <Text style={styles.emptyText}>
            Make sure your sensor is powered on and nearby, and that Bluetooth
            is turned on.
          </Text>
          {/* CHANGED: replaced Button with TouchableOpacity so it can match the app's design */}
          <TouchableOpacity
            style={styles.tryAgainButton}
            accessibilityRole="button"
            onPress={() => {
              setNoDevicesFound(false);
              startScanRef.current?.();
            }}
          >
            <Text style={styles.tryAgainText}>Try again</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Incoming readings */}
      <Text style={styles.readingsTitle}>{/* CHANGED: moved the inline style to styles and used the app's green */}
        Readings received: {readings.length}
      </Text>
    </View>
  );

  return (
    <View style={styles.screen}>{/* CHANGED: moved the inline style to styles and added the app's background color */}
      {/* This is the page's only scrolling list. FlatList doesn't draw every
          off-screen row at once, so it can handle lots of readings. */}
      <FlatList
        data={readings}
        keyExtractor={(item, index) => index.toString()}
        ListHeaderComponent={listHeader} // NEW: makes the top of the page scroll with the readings
        contentContainerStyle={styles.listContent} // NEW: adds space around the content
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            Readings will appear here once a sensor sends data.
          </Text>
        } // NEW: message shown before any readings arrive
        renderItem={({ item }) => (
          <Text style={styles.readingRow}>{/* CHANGED: added a style so each reading is in a rounded row */}
            {item.time} — light: {item.light_data}
          </Text>
        )}
      />
    </View>
  );
}

// ===== Styles =====
// NEW: styles that use the same colors as HomeScreen
const styles = StyleSheet.create({
  // Fills the space below the menu
  screen: {
    flex: 1,
    backgroundColor: '#f4f8f2',
  },

  // Space around everything that scrolls
  listContent: {
    padding: 20,
    paddingBottom: 40,
  },

  // Page title
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2e5932',
    marginBottom: 16,
  },

  // Heading above the readings
  readingsTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#2e5932',
    marginTop: 20,
    marginBottom: 8,
  },

  // One reading
  readingRow: {
    padding: 12,
    marginVertical: 4,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#ffffff',
    color: 'rgb(50, 50, 50)',
  },

  // Card shown when no devices are found
  emptyCard: {
    alignItems: 'center',
    padding: 24,
    marginVertical: 6,
    borderRadius: 16,
    backgroundColor: '#ffffff',
  },

  // Heading in the "no devices" card
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#2e5932',
    marginBottom: 8,
  },

  // Help text in both empty messages
  emptyText: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    color: 'rgb(50, 50, 50)',
  },

  // "Try again" button
  tryAgainButton: {
    minHeight: 44,
    marginTop: 16,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#2e7d32',
  },

  // "Try again" text
  tryAgainText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
});

export default BluetoothScanner;
