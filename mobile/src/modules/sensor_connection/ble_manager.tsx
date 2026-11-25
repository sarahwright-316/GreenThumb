import BleManager from 'react-native-ble-manager';
import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  FlatList,
} from 'react-native';

//sets shape of Light Reading 
export type Reading = { time: string; light: number };

// The home screen passes in onData, which gets called with new readings
//Also starts scans
type Props = {
  onData?: (readings: Reading[]) => void;
  onScanReady?: (startScan: () => void) => void;
  onNoDevicesFound?: (noDevices: boolean) => void;
};

//Make onData
const ConnectDevice = ({ onData, onScanReady, onNoDevicesFound }: Props) => {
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

//   useEffect(() => {
//   // Listen for changes to the iPhone's Bluetooth state
//   const subscription = BleManager.onDidUpdateState(({state}) => {
//     console.log('Bluetooth state:', state);

//     // Only scan once Bluetooth is powered on
//     if (state === 'on') {
//       startScanning();
//     }
//   });

//   // Initialize the Bluetooth manager
//   BleManager.start({showAlert: false})
//     .then(() => {
//       console.log('Bluetooth initialized');

//       // Ask the manager to report its current state
//       BleManager.checkState();
//     })
//     .catch(error => {
//       console.error('Bluetooth initialization error:', error);
//     });

//   // Clean up the listener
//   return () => subscription.remove();
// }, []);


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
    return () => stopListener.remove();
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

          // Create and return a Reading object
          return {

            // Get the current date and time in UTC as a string
            time: new Date().toISOString(),

            // Extract the light_data value from the Arduino's JSON object
            light: data.light_data,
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

//   const startScanning = async () => {
//   try {
//     console.log('Attempting Bluetooth scan');

//     await BleManager.scan({
//       serviceUUIDs: [],
//       seconds: 8,
//       allowDuplicates: false,
//     });

//     console.log('Scan started');
//     setScanning(true);
//   } catch (error) {
//     console.error('Scan error:', error);
//   }
// };

  useEffect(() => {
    onScanReady?.(startScanning);
  }, [onScanReady]);

  //Retreive prevously found devices and filter out devices without usable names
  const handleGetConnectedDevices = () => {
    BleManager.getDiscoveredPeripherals()
      .then(result => {

        // Filter out devices without usable names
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
    try {

      //Connect to desired device
      await BleManager.connect(device.id);

      //Discover the device's services
      await BleManager.retrieveServices(device.id);

      //enable notifications for specific characteristics
      await BleManager.startNotification(device.id, 'FFE0', 'FFE1');
      console.log('Connected and listening');
    } catch (error) {
      console.error(error);
    }
  };

  const renderItem = ({ item }: any) => {
    return (
      <View style={styles.bleCard}>
        <Text style={styles.bleTxt}>{item.name}</Text>
        <TouchableOpacity style={styles.button} onPress={() => connect(item)}>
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
