import BleManager from 'react-native-ble-manager';
import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  FlatList,
} from 'react-native';

import {
    register_sensor,
    query_registered_sensors
} from '../../storage/local_data_storage/greenThumbDataBase';

//perip id: 8e0f1652-a080-93d1-8dac-3a0d19b195be
//services uuid: ffe0
//characteristics id: ffe1

//sets shape of Light Reading 
export type Reading = { light_data: number; time: number };

// The home screen passes in onData, which gets called with new readings
//Also starts scans
type Props = {
  onData?: (readings: Reading[]) => void;
  onScanReady?: (startScan: () => void) => void;
  onNoDevicesFound?: (noDevices: boolean) => void;

};

//Make onData
const ConnectDevice = ({ onData, onScanReady, onNoDevicesFound }: Props) => {

// Devices currently connected
const connectedDevices = useRef<Set<string>>(new Set());

// Devices currently attempting to connect
const connectingDevices = useRef<Set<string>>(new Set());
  //Set isScanning to T or F
  const [isScanning, setScanning] = useState(false);

  //List of devices found 
  const [bleDevices, setDevices] = useState<any[]>([]);

  //Holding area for text that hasn't been received yet 
  const buffer = useRef('');

  // Always call the newest onData (so the effect below never uses an old one)
  const onDataRef = useRef(onData);

  onDataRef.current = onData;

  useEffect(() => {

    //Initialize Bluetooth Manager, do not show alert
    BleManager.start({ showAlert: false })

      //Once initialization is finished...
      .then(() => {

        console.log('Module Initialized');

        //Start scanning for BT devices 
        startScanning();

      })

      //handle errors if initialization fails
      .catch(error => {

        //display error
        console.error(error);

      });

  }, []);


  //Register event listener 
  useEffect(() => {

    //Wait for BLE scan to stop
    const stopListener = BleManager.onStopScan(() => {

      //Update isScanning to false
      setScanning(false);

      //Call handleGetConnectDevices
      handleGetConnectedDevices();

      //Print to console
      console.log('Stop Scanning');
    });

    //remove listener when scan is finished 
    return () => {
      stopListener.remove();
      console.log("Bluetooth listener is being removed");
    }
  
  }, []);

  // Receives the data, turns each text line into a reading, and hands it up
  useEffect(() => {

    //Register function that runs when BT characteristics data arrives
    //assign data object
    const sub = BleManager.onDidUpdateValueForCharacteristic(({ value }) => {

      // Convert received BT bytes into text and append to buffer
      buffer.current += String.fromCharCode(...value);

      //Split on newline
      const lines = buffer.current.split('\n');

      //Store possible incomplete reading in buffer
      buffer.current = lines.pop() || '';

      //convert strings into Reading[] objects 
      // Create an array of Reading objects from the received Bluetooth lines
      const newOnes: Reading[] = lines

        // Remove any empty lines (trim removes extra whitespace)
        .filter(line => line.trim() !== '')

        // Loop through each remaining line and convert it into a Reading object
        .map(line => {

          // Convert the JSON string received from Arduino into a JavaScript object
          const data = JSON.parse(line.trim());

          // Print the received Bluetooth data to the console for testing
          console.log('Bluetooth data received:', data);
          console.log('data received in ble manager:',  data.light_data, data.raw_time)

          // Create and return a Reading object
          return {

            // Get the current date and time in UTC as a string
            time: data.raw_time,

            // Extract the light_data value from the Arduino's JSON object
            light_data: data.light_data,
          };
        });

      //If array contains at least one reading
      if (newOnes.length > 0) {

        //New readings are added to the state
        onDataRef.current?.(newOnes);
      }
    });

    //Remove listener object defined in this effect
    return () => sub.remove();
  }, []);


  //Search for nearby BLE devices 
  const startScanning = () => {
    BleManager.scan({
      serviceUUIDs: [],
      seconds: 8,
      allowDuplicates: false,
    })
      //set isScanning= true once scan has started successfully 
      .then(() => {
        console.log('Scan started');
        setScanning(true);
      })
      .catch(error => {
        console.error(error);
      });
  };

  // Listen for devices disconnecting
  useEffect(() => {

      const listener = BleManager.onDisconnectPeripheral(
          ({ peripheral }) => {

              // Remove the disconnected device from connected devices
              connectedDevices.current.delete(peripheral);

              console.log("Device disconnected:", peripheral);
          }
      );

      // Remove listener when component unmounts
      return () => listener.remove();

  }, []);

  useEffect(() => {
    onScanReady?.(startScanning);
  }, [onScanReady]);

  //Retreive prevously found devices and filter out devices without usable names
  const handleGetConnectedDevices = () => {
    BleManager.getDiscoveredPeripherals()
      .then(async result => {

        // Filter out devices without unusable names
        const allDevices = result.filter(
          item =>
            item != null &&
            typeof item.name === 'string' &&
            item.name.trim() !== '' &&
            item.name.toLowerCase() !== 'null',
        );
//
        // Update the device list
        setDevices(allDevices);

//         // Look for the GreenThumb Bluetooth device
//         const greenThumb = allDevices.find(
//             device => device.name === 'GreenThumb'
//         );

// Automatically connect if GreenThumb is found
// if (greenThumb) {
//     console.log('GreenThumb found! Connecting automatically...');
//     connect(greenThumb);
// }
        // Retrieve previously registered sensors from SQLite
        const registeredSensors = await query_registered_sensors();

        // Loop through all discovered Bluetooth devices
        for (const device of allDevices) {

            // Check whether this device is registered
            const isRegistered = registeredSensors.some(
                sensor => sensor.sensor_id === device.id
            );

            // Automatically connect to registered sensors
            if (isRegistered) {
                console.log("Automatically connecting to:", device.name);

                await connect(device);
            }
        }
        // Tell BluetoothScanner whether devices were found
        if (allDevices.length === 0) {
          console.log('No Devices Found');
          onNoDevicesFound?.(true);
        } else {
          onNoDevicesFound?.(false);
        }

      })
      .catch(error => {
        console.error(error);
      });
  };

  // Connect to the device and start receiving its data
  const connect = async (device: any) => {

        // Prevent connecting to the same device twice
    if (
        connectedDevices.current.has(device.id) ||
        connectingDevices.current.has(device.id)
    ) {
        return;
    }

    // Mark this device as currently connecting
    connectingDevices.current.add(device.id);

    try {

      //Connect to desired device
      await BleManager.connect(device.id);
      
      //Discover the device's services
      const services = await BleManager.retrieveServices(device.id);

      //enable notifications for specific characteristics
      await BleManager.startNotification(device.id, 'FFE0', 'FFE1');
      console.log('Connected and listening');

    const timestamp = Math.floor(Date.now() / 1000);

    const message = timestamp.toString() + '\n';

    const bytes = Array.from(message).map(char => char.charCodeAt(0));

    await BleManager.writeWithoutResponse(
        device.id,
        'FFE0',
        'FFE1',
        bytes
    );

console.log('DATA SENT TO ARD');
// Remember this sensor for future connections
await register_sensor(device.id, device.name);
// Mark the device as successfully connected
connectedDevices.current.add(device.id);

    console.log('Device Name:', device.name);
    console.log('Peripheral ID:', device.id); // Base64-encoded unique ID
    console.log(JSON.stringify(services, null, 2));
    console.log("device chars: ", device.characteristics)
    } 
    catch (error) {
        console.error(error);
    } finally {
        // This device is no longer attempting to connect
        connectingDevices.current.delete(device.id);
    }



    //Send current date time stamp to microcontroller module
    //perip id: 8e0f1652-a080-93d1-8dac-3a0d19b195be
    //services uuid: ffe0
    //characteristics id: ffe1
    
  };


  const renderItem = ({ item }: any) => {
    return (
      <View style={styles.bleCard}>
        <Text style={styles.bleTxt}>{item.name}</Text>
        <TouchableOpacity
            style={styles.button}
            onPress={() => connect(item)}
        >
            <Text style={styles.bntTxt}>Connect</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {isScanning ? (
        <View style={styles.rippleView}>
          <Text>Scanning for devices...</Text>
        </View>
      ) : (
        <FlatList
          data={bleDevices}
          keyExtractor={(item, index) => index.toString()}
          renderItem={renderItem}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  rippleView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  bleCard: {
    width: '90%',
    padding: 10,
    alignSelf: 'center',
    marginVertical: 10,
    backgroundColor: '#eeeeee',
    borderRadius: 5,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  bleTxt: {
    fontSize: 18,
    color: 'black',
  },

  bntTxt: {
    fontSize: 18,
    color: 'white',
  },

  button: {
    width: 100,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 5,
    backgroundColor: 'blue',
  },
});

export default ConnectDevice;
