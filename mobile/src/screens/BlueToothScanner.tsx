import React, { useState, useRef } from 'react';
import { View, Text, FlatList, Button } from 'react-native';
import ConnectDevice, { Reading } from '../modules/sensor_connection/ble_manager';
import { load_data_into_storage } from '../services/greenThumb_central_service'

function BluetoothScanner() {
  // Holds every reading the sensor has sent so far
  const [readings, setReadings] = useState<Reading[]>([]);

  // Tracks whether no devices were found
  const [noDevice, setNoDevicesFound] = useState(false);

  // Holds the startScanning function from ConnectDevice
  const startScanRef = useRef<(() => void) | null>(null);

  return (
    <View style={{ flex: 1, padding: 20 }}>
      <Text style={{ fontSize: 20, fontWeight: 'bold' }}>
        Bluetooth Scanner
      </Text>

      {/* Device list + connect buttons */}
      <View style={{ height: 250 }}>
        <ConnectDevice
          onData={newOnes => {
            setReadings(old => old.concat(newOnes));
            console.log("Incoming data:", newOnes);
            console.log("Is array:", Array.isArray(newOnes));
            console.log("Storage function:", typeof load_data_into_storage);
            load_data_into_storage(newOnes)
           }}
           
          onScanReady={fn => {
            startScanRef.current = fn;
          }}
          onNoDevicesFound={foundNone => {
            setNoDevicesFound(foundNone);
          }}
        />
      </View>

      {/* Incoming readings */}
      <Text style={{ fontSize: 16, marginTop: 10 }}>
        Readings received: {readings.length}
      </Text>

      <FlatList
        data={readings}
        keyExtractor={(item, index) => index.toString()}
        renderItem={({ item }) => (
          <Text>
            {item.time} — light: {item.light_data}
          </Text>
        )}
      />

      {/* Show button only when no devices are found */}
      {noDevice && (
        <Button
          title="Try again"
          onPress={() => {
            setNoDevicesFound(false);
            startScanRef.current?.();
          }}
        />
      )}
    </View>
  );
}

export default BluetoothScanner;