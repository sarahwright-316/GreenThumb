// ===== Imports =====
// BleManager is the library that talks to the phone's Bluetooth hardware
import BleManager from 'react-native-ble-manager';
import React, { useState, useEffect, useRef } from 'react';
// Built-in React Native building blocks for the screen
import {
  Animated, // NEW: built-in animation tools for the scanning ripple
  Easing, // NEW: keeps the ripple moving at a steady speed
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  // CHANGED: removed FlatList; the screen's single FlatList now does all scrolling (no nested lists)
} from 'react-native';

// SQLite helpers: save a sensor, and look up the sensors saved before
import {
    register_sensor,
    query_registered_sensors
} from '../../storage/local_data_storage/greenThumbDataBase';

//perip id: 8e0f1652-a080-93d1-8dac-3a0d19b195be
//services uuid: ffe0
//characteristics id: ffe1

// How often the phone sends its time to each connected sensor (30 seconds)
// Each time the Arduino receives the time, it sends every reading it has saved,
// so new readings arrive while connected and saved ones arrive on reconnection
const SEND_TIME_INTERVAL = 30000;

// Send the phone's time in Unix seconds to one device, because the Arduino has no clock.
// The Arduino uses it to timestamp its readings, then sends all of its saved readings.
const sendTimestamp = async (deviceId: string) => {
    const timestamp = Math.floor(Date.now() / 1000);

    // The newline tells the Arduino that the message is complete
    const message = timestamp.toString() + '\n';

    // Bluetooth sends numbers (bytes), so convert each character to its code
    const bytes = Array.from(message).map(char => char.charCodeAt(0));

    await BleManager.writeWithoutResponse(
        deviceId,
        'FFE0',
        'FFE1',
        bytes
    );
};

// ===== Types =====

//sets shape of Light Reading 
export type Reading = { light_data: number; time: number };

// The home screen passes in onData, which gets called with new readings
//Also starts scans
type Props = {
  onData?: (readings: Reading[]) => void;
  onNoDevicesFound?: (noDevices: boolean) => void;

};

// NEW: the connection stages a device can be in
type DeviceStatus = 'disconnected' | 'connecting' | 'connected' | 'disconnecting';

// This component finds sensors, connects to them, and receives their data.
// IMPORTANT: it must stay mounted (App.tsx hides it instead of removing it)
// because its data listener is what keeps readings arriving on other screens.
//Make onData
const ConnectDevice = ({ onData, onNoDevicesFound }: Props) => {

// ===== State & Refs =====
// State (useState) redraws the screen when it changes.
// Refs (useRef) remember values WITHOUT redrawing, and listeners can always
// read their newest value.

// Devices currently connected
const connectedDevices = useRef<Set<string>>(new Set());

// Devices currently attempting to connect
const connectingDevices = useRef<Set<string>>(new Set());
  //Set isScanning to T or F
  const [isScanning, setScanning] = useState(false);

  //List of devices found 
  const [bleDevices, setDevices] = useState<any[]>([]);

  // NEW: each device's connection status, stored by device ID (the UI reads this)
  // A device that is not in this map is treated as disconnected
  const [deviceStatus, setDeviceStatus] = useState<Record<string, DeviceStatus>>({});

  // NEW: the phone's Bluetooth state, such as 'on', 'off' or 'unauthorized'
  const [bluetoothState, setBluetoothState] = useState<string>('unknown');

  // NEW: IDs the user disconnected by hand, so auto-connect skips them
  // This is only in memory, so it resets when the app restarts
  const manuallyDisconnected = useRef<Set<string>>(new Set());

  // NEW: ripple progress, which repeatedly goes from 0 (start) to 1 (end)
  const rippleProgress = useRef(new Animated.Value(0)).current;

  //Holding area for text that hasn't been received yet 
  // Bluetooth sends small chunks, so one reading can arrive in several pieces
  const buffer = useRef<Record<string, string>>({}); // CHANGED: one buffer per device ID so sensors' messages can't mix

  // Always call the newest onData (so the effect below never uses an old one)
  const onDataRef = useRef(onData);

  onDataRef.current = onData;

  // ===== Initialization =====

  // Turn on the Bluetooth library once, when this component first appears.
  // The empty [] at the end means "run only once".
  useEffect(() => {

    //Initialize Bluetooth Manager, do not show alert
    BleManager.start({ showAlert: false })

      //Once initialization is finished...
      .then(() => {

        console.log('Module Initialized');

        //Start scanning for BT devices 
        startScanning();

        // NEW: get the starting Bluetooth state for the status indicator
        BleManager.checkState()
          .then(state => setBluetoothState(state))
          .catch(error => console.error(error));

      })

      //handle errors if initialization fails
      .catch(error => {

        //display error
        console.error(error);

      });

  }, []);


  // ===== Event Listeners =====
  // Each effect returns a cleanup function that removes its listener if this
  // component unmounts. Changing screens does NOT unmount it, so listeners
  // keep working in the background.

  // NEW: update the status indicator when Bluetooth is turned on or off
  useEffect(() => {
    const stateListener = BleManager.onDidUpdateState(({ state }) => {
      setBluetoothState(state);

      // No device can stay connected while Bluetooth is off
      if (state === 'off') {
        connectedDevices.current.clear();
        buffer.current = {};

        // Keep "connecting" and "disconnecting": those functions set the
        // final status themselves when they finish
        setDeviceStatus(old =>
          Object.fromEntries(
            Object.entries(old).filter(([, status]) => status !== 'connected'),
          ),
        );
      }
    });

    return () => stateListener.remove();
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

  // Every 30 seconds, send the time to each connected device
  // so the Arduino sends its newest readings
  useEffect(() => {
    const timer = setInterval(() => {
      connectedDevices.current.forEach(deviceId => {
        sendTimestamp(deviceId).catch(error =>
          console.log('Could not send time to', deviceId, error),
        );
      });
    }, SEND_TIME_INTERVAL);

    // Stop sending if this component unmounts
    return () => clearInterval(timer);
  }, []);

  // Receives the data, turns each text line into a reading, and hands it up
  useEffect(() => {

    //Register function that runs when BT characteristics data arrives
    //assign data object
    const sub = BleManager.onDidUpdateValueForCharacteristic(({ value, peripheral }) => { // CHANGED: also read which device sent the data

      // Convert received BT bytes into text and append to buffer
      buffer.current[peripheral] = (buffer.current[peripheral] ?? '') + String.fromCharCode(...value); // CHANGED: add to this device's buffer only

      //Split on newline
      const lines = buffer.current[peripheral].split('\n'); // CHANGED: split this device's buffer only

      //Store possible incomplete reading in buffer
      buffer.current[peripheral] = lines.pop() || ''; // CHANGED: save the unfinished text for this device only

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


  // Listen for devices disconnecting
  useEffect(() => {

      const listener = BleManager.onDisconnectPeripheral(
          ({ peripheral }) => {

              // Remove the disconnected device from connected devices
              connectedDevices.current.delete(peripheral);

              // NEW: drop half-received text so it can't corrupt the next reading
              delete buffer.current[peripheral];

              // NEW: update the card, even if the device dropped on its own
              // If it's reconnecting, connect() sets the final status instead
              if (!connectingDevices.current.has(peripheral)) {
                updateDeviceStatus(peripheral, 'disconnected');
              }

              console.log("Device disconnected:", peripheral);
          }
      );

      // Remove listener when component unmounts
      return () => listener.remove();

  }, []);

  // ===== Scanning =====

  //Search for nearby BLE devices 
  // Scans for 8 seconds; the onStopScan listener above runs when it ends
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

  // NEW: run the ripple only while scanning
  useEffect(() => {
    if (!isScanning) {
      return;
    }

    rippleProgress.setValue(0);

    const rippleAnimation = Animated.loop(
      Animated.timing(rippleProgress, {
        toValue: 1,
        duration: 2400,
        easing: Easing.linear,
        useNativeDriver: true, // keeps the animation smooth while JS is busy
      }),
    );
    rippleAnimation.start();

    // Runs when scanning ends AND when the component unmounts
    return () => rippleAnimation.stop();
  }, [isScanning, rippleProgress]);

  // NEW: hide the "no devices" message as soon as a new scan starts
  useEffect(() => {
    if (isScanning) {
      onNoDevicesFound?.(false);
    }
  }, [isScanning, onNoDevicesFound]);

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

        // Update the device list
        setDevices(allDevices);

        // Retrieve previously registered sensors from SQLite
        const registeredSensors = await query_registered_sensors();

        // Loop through all discovered Bluetooth devices
        for (const device of allDevices) {

            // Check whether this device is registered
            const isRegistered = registeredSensors.some(
                sensor => sensor.sensor_id === device.id
            );

            // Automatically connect to registered sensors
            // (one at a time: each connection finishes before the next starts)
            if (isRegistered && !manuallyDisconnected.current.has(device.id)) { // CHANGED: skip devices the user disconnected by hand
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

  // ===== Connection Management =====

  // NEW: change one device's status without affecting the others
  const updateDeviceStatus = (id: string, status: DeviceStatus) => {
    // Copy the old map, then replace this device's entry. React needs a new
    // object to notice the change and redraw the screen.
    setDeviceStatus(old => ({ ...old, [id]: status }));
  };

  // Connect to the device and start receiving its data
  // Used by both auto-connect and the Connect button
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

    // NEW: show "Connecting..." and disable this device's button
    updateDeviceStatus(device.id, 'connecting');

    try {

      //Connect to desired device
      await BleManager.connect(device.id);
      
      //Discover the device's services
      const services = await BleManager.retrieveServices(device.id);

      //enable notifications for specific characteristics
      await BleManager.startNotification(device.id, 'FFE0', 'FFE1');
      console.log('Connected and listening');

    // Send the phone's time right away, so the Arduino sends the
    // readings it saved while it was not connected
    await sendTimestamp(device.id);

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

        // NEW: setup failed, so close any half-open connection. Otherwise the
        // phone could stay connected while the card says "Not connected".
        BleManager.disconnect(device.id).catch(disconnectError =>
          console.log('Cleanup after failed connection:', disconnectError),
        );
    } finally {
        // This device is no longer attempting to connect
        connectingDevices.current.delete(device.id);

        // NEW: show the final result (the ref is only set if every step worked)
        updateDeviceStatus(
          device.id,
          connectedDevices.current.has(device.id) ? 'connected' : 'disconnected',
        );
    }



    //Send current date time stamp to microcontroller module
    //perip id: 8e0f1652-a080-93d1-8dac-3a0d19b195be
    //services uuid: ffe0
    //characteristics id: ffe1
    
  };


  // NEW: runs when the user taps Connect
  const handleConnectPress = (device: any) => {
    // Tapping Connect allows this device to auto-connect again
    manuallyDisconnected.current.delete(device.id);
    connect(device);
  };

  // NEW: disconnect only this device; its SQLite registration is kept
  const disconnectDevice = async (device: any) => {
    // Block auto-connect right away, in case a scan ends during the disconnect
    manuallyDisconnected.current.add(device.id);
    updateDeviceStatus(device.id, 'disconnecting');

    try {
      // Stop the notifications that connect() started
      try {
        await BleManager.stopNotification(device.id, 'FFE0', 'FFE1');
      } catch (error) {
        // Still disconnect, even if notifications could not be stopped
        console.log('Could not stop notifications:', error);
      }

      await BleManager.disconnect(device.id);

      connectedDevices.current.delete(device.id);
      delete buffer.current[device.id];
    } catch (error) {
      console.error(error);

      // If it's still connected, the disconnect failed, so undo the block
      if (connectedDevices.current.has(device.id)) {
        manuallyDisconnected.current.delete(device.id);
      }
    } finally {
      // Show what actually happened
      updateDeviceStatus(
        device.id,
        connectedDevices.current.has(device.id) ? 'connected' : 'disconnected',
      );
    }
  };

  // ===== UI Rendering =====

  // NEW: values for the Bluetooth status indicator
  const bluetoothOn = bluetoothState === 'on';
  const connectedCount = Object.values(deviceStatus).filter(
    status => status === 'connected',
  ).length;

  // NEW: turn the Bluetooth state into a friendly message
  const getBluetoothMessage = () => {
    switch (bluetoothState) {
      case 'on':
        return 'Bluetooth is on';
      case 'off':
        return 'Bluetooth is off. Please turn it on.';
      case 'unauthorized':
        return 'Please allow Bluetooth in your phone settings.';
      case 'unsupported':
        return 'This device does not support Bluetooth.';
      default:
        return 'Checking Bluetooth...';
    }
  };

  // NEW: draw one ripple ring. The offset (0 to 1) spaces the rings apart.
  const renderRipple = (offset: number) => {
    // Modulo wraps the value back to 0 after it reaches 1
    const progress = Animated.modulo(Animated.add(rippleProgress, offset), 1);

    return (
      <Animated.View
        key={offset}
        style={[
          styles.rippleRing,
          {
            // Fade out while growing
            opacity: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [0.5, 0],
            }),
            transform: [
              {
                scale: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.4, 1],
                }),
              },
            ],
          },
        ]}
      />
    );
  };

  // Draws the card for one Bluetooth device
  const renderItem = ({ item }: any) => {
    // NEW: read this device's status from state so its card updates itself
    const status = deviceStatus[item.id] ?? 'disconnected';
    const isConnected = status === 'connected';
    const isBusy = status === 'connecting' || status === 'disconnecting';

    // NEW: choose the button text for the current status
    const buttonLabels: Record<DeviceStatus, string> = {
      disconnected: 'Connect',
      connecting: 'Connecting...',
      connected: 'Disconnect',
      disconnecting: 'Disconnecting...',
    };

    return (
      <View key={item.id} style={styles.bleCard}>{/* CHANGED: added a key because cards are now drawn with map() */}
        {/* NEW: groups the device's name and status */}
        <View style={styles.deviceInfo}>
        <Text style={styles.bleTxt}>{item.name}</Text>
          {/* NEW: end of the ID, to tell apart sensors with the same name */}
          <Text style={styles.deviceId}>ID: ...{item.id.slice(-6)}</Text>
          {/* NEW: status dot and label */}
          <View style={styles.statusRow}>
            <View style={[styles.statusDot, isConnected && styles.statusDotOn]} />
            <Text style={styles.statusText}>
              {isConnected ? 'Connected' : 'Not connected'}
            </Text>
          </View>
        </View>
        <TouchableOpacity
            style={[
              styles.button,
              isConnected && styles.disconnectButton,
              isBusy && styles.disabledButton,
            ]} // CHANGED: the button's look now matches the device's status
            disabled={isBusy} // NEW: block extra taps while connecting or disconnecting
            accessibilityRole="button" // NEW: tells screen readers this is a button
            onPress={() => isConnected ? disconnectDevice(item) : handleConnectPress(item)} // CHANGED: one button now connects or disconnects
        >
            {/* CHANGED: the text and its color now match the device's status */}
            <Text style={[styles.bntTxt, isConnected && styles.disconnectTxt]}>
              {buttonLabels[status]}
            </Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* NEW: Bluetooth status indicator and Scan button */}
      <View style={styles.statusCard}>
        <View style={styles.deviceInfo}>
          <View style={styles.statusRow}>
            <View style={[styles.statusDot, bluetoothOn && styles.statusDotOn]} />
            <Text style={styles.statusTitle}>{getBluetoothMessage()}</Text>
          </View>
          <Text style={styles.statusText}>Connected devices: {connectedCount}</Text>
        </View>
        <TouchableOpacity
          style={[styles.scanButton, isScanning && styles.disabledButton]}
          disabled={isScanning}
          accessibilityRole="button"
          onPress={startScanning}
        >
          <Text style={styles.bntTxt}>Scan</Text>
        </TouchableOpacity>
      </View>

      {/* CHANGED: scanning no longer replaces the list, so Disconnect stays available */}
      {isScanning && (
        <View style={styles.rippleView}>
          {/* NEW: three evenly spaced rings around a solid center */}
          <View style={styles.rippleArea}>
            {[0, 1 / 3, 2 / 3].map(renderRipple)}
            <View style={styles.rippleCenter} />
          </View>
          <Text style={styles.scanningText}>Scanning for devices...</Text>{/* CHANGED: styled to match the app */}
        </View>
      )}

      {/* CHANGED: map() replaces FlatList because the parent FlatList does the scrolling */}
      {bleDevices.map(item => renderItem({ item }))}
    </View>
  );
};

// ===== Styles =====
// Colors come from HomeScreen: #2e5932 (dark green), #2e7d32 (green),
// #ffffff (white) and rgb(50, 50, 50) (dark gray)
const styles = StyleSheet.create({
  container: {
    width: '100%', // CHANGED: replaced flex: 1, which doesn't suit a list header
  },

  rippleView: {
    paddingVertical: 20, // CHANGED: replaced flex: 1 so the ripple takes only the space it needs
    justifyContent: 'center',
    alignItems: 'center',
  },

  bleCard: {
    width: '100%', // CHANGED: was 90%; the screen already adds side spacing
    padding: 16, // CHANGED: was 10; adds space inside the card
    alignSelf: 'center',
    marginVertical: 6, // CHANGED: was 10; keeps spacing between cards even
    backgroundColor: '#ffffff', // CHANGED: was gray; matches the Home screen card
    borderRadius: 16, // CHANGED: was 5; matches the Home screen card
    flexDirection: 'row',
    alignItems: 'center', // NEW: centers the button vertically
    justifyContent: 'space-between',
  },

  bleTxt: {
    fontSize: 18,
    fontWeight: '600', // NEW: makes the device name stand out
    color: '#2e5932', // CHANGED: was black; uses the app's dark green
  },

  bntTxt: {
    fontSize: 14, // CHANGED: was 18; "Disconnecting..." must fit
    fontWeight: '600', // NEW: makes the button text easier to read
    color: 'white',
  },

  button: {
    minWidth: 120, // CHANGED: was width: 100; leaves room for longer labels
    minHeight: 44, // CHANGED: was height: 40; easier to tap and fits larger text
    paddingHorizontal: 12, // NEW: adds space beside the text
    borderWidth: 1, // NEW: keeps the size the same when the outline shows
    borderColor: '#2e7d32', // NEW: outline color
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12, // CHANGED: was 5; matches the rounded cards
    backgroundColor: '#2e7d32', // CHANGED: was blue; uses the app's green
  },

  // NEW: outlined style for the Disconnect button
  disconnectButton: {
    backgroundColor: '#ffffff',
  },

  // NEW: green text for the Disconnect button
  disconnectTxt: {
    color: '#2e7d32',
  },

  // NEW: faded look for buttons that can't be tapped
  disabledButton: {
    opacity: 0.6,
  },

  // NEW: lets the text use the free space and wrap before reaching the button
  deviceInfo: {
    flex: 1,
    marginRight: 12,
  },

  // NEW: small device ID text
  deviceId: {
    fontSize: 12,
    color: 'rgb(50, 50, 50)',
    marginTop: 2,
  },

  // NEW: puts the status dot and text side by side
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 4,
  },

  // NEW: gray dot (off or not connected)
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
    backgroundColor: 'rgba(50, 50, 50, 0.4)',
  },

  // NEW: green dot (on or connected)
  statusDotOn: {
    backgroundColor: '#2e7d32',
  },

  // NEW: small status text
  statusText: {
    fontSize: 14,
    color: 'rgb(50, 50, 50)',
  },

  // NEW: Bluetooth status message
  statusTitle: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '600',
    color: '#2e5932',
  },

  // NEW: card for the Bluetooth status and Scan button
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    marginBottom: 10,
    borderRadius: 16,
    backgroundColor: 'rgba(46, 125, 50, 0.12)',
  },

  // NEW: Scan button
  scanButton: {
    minHeight: 44,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#2e7d32',
  },

  // NEW: fixed space for the ripple, so the page doesn't move as rings grow
  rippleArea: {
    width: 180,
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // NEW: one ring; absolute positioning stacks the rings on top of each other
  rippleRing: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: '#2e7d32',
  },

  // NEW: solid circle in the middle of the ripple
  rippleCenter: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#2e7d32',
  },

  // NEW: scanning message under the ripple
  scanningText: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: '600',
    color: '#2e5932',
  },
});

export default ConnectDevice;
