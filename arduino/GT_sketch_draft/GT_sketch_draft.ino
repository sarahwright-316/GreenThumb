#include <ArduinoJson.h>
#include <SoftwareSerial.h>

// ===== Bluetooth and Sensor Pins =====

// Arduino pin 3 (RX) receives data from HM-10 TX
// Arduino pin 4 (TX) sends data to HM-10 RX
SoftwareSerial BTSerial(3, 4);

// Analog pin connected to the light sensor
const int sensorPin = A0;


// ===== Measurement Timing =====

// Take an individual light sample every second
const unsigned long sampleInterval = 1000UL;

// Calculate an average every 30 seconds
// Change to 900000UL for 15 minutes
const unsigned long interval = 30000UL;

// Stores the time of the last individual sample
unsigned long previousSampleMillis = 0;

// Stores the time of the last averaged measurement
unsigned long previousMillis = 0;


// ===== Running Average =====

// Sum of all light samples taken during the current interval
unsigned long lightSum = 0;

// Number of samples taken during the current interval
int sampleCount = 0;


// ===== Time Synchronization =====

// Unix timestamp received from the phone
unsigned long baseTimestamp = 0;

// Arduino time when the timestamp was received
unsigned long syncMillis = 0;

// Tracks whether the Arduino has received a valid timestamp
// This does NOT indicate whether Bluetooth is currently connected
bool timeSynced = false;


// ===== Saved Readings =====

// Maximum number of averaged readings stored in memory
// 96 readings = 48 minutes at 30-second intervals
// 96 readings = 24 hours at 15-minute intervals
const int MAX_READINGS = 96;

// Stores averaged light measurements
int lightReadings[MAX_READINGS];

// Stores the Arduino time associated with each measurement
unsigned long readingMillis[MAX_READINGS];

// Number of readings currently stored in the arrays
int readingCount = 0;


// ===== Remove Oldest Reading =====

// Removes the oldest reading by shifting all remaining
// readings one position to the left
void removeOldestReading()
{
    if (readingCount == 0)
    {
        return;
    }

    for (int i = 1; i < readingCount; i++)
    {
        lightReadings[i - 1] = lightReadings[i];
        readingMillis[i - 1] = readingMillis[i];
    }

    readingCount--;
}


// ===== Save Reading =====

// Stores an averaged light reading and its measurement time
// Readings are saved regardless of Bluetooth connection
void saveReading(int light, unsigned long ms)
{
    // If the arrays are full, remove the oldest reading
    // to make room for the newest reading
    if (readingCount == MAX_READINGS)
    {
        removeOldestReading();
    }

    // Store the light measurement and its associated time
    lightReadings[readingCount] = light;
    readingMillis[readingCount] = ms;

    // Increase the number of stored readings
    readingCount++;

    // Debug output
    Serial.print("Saved average: ");
    Serial.println(light);

    Serial.print("Stored readings: ");
    Serial.println(readingCount);
}


// ===== Sample Light =====

// Takes an individual light sample every second
void sampleLight(unsigned long currentMillis)
{
    // Check whether the sampling interval has passed
    if (currentMillis - previousSampleMillis >= sampleInterval)
    {
        previousSampleMillis = currentMillis;

        // Read the current light level (0-1023)
        int light_data = analogRead(sensorPin);

        // Add the measurement to the running sum
        lightSum += light_data;

        // Increase the number of samples collected
        sampleCount++;

        // Debug output
        Serial.print("Light sample: ");
        Serial.println(light_data);
    }
}


// ===== Calculate Average =====

// Calculates an average of all samples collected
// during the current measurement interval
void calculateAverage(unsigned long currentMillis)
{
    // Check whether the measurement interval has passed
    if (currentMillis - previousMillis >= interval)
    {
        previousMillis = currentMillis;

        // Make sure at least one sample exists
        // to avoid dividing by zero
        if (sampleCount > 0)
        {
            // Calculate the average light measurement
            int averageLight = lightSum / sampleCount;

            // Save the average and its associated time
            saveReading(averageLight, currentMillis);

            // Debug output
            Serial.print("Samples used in average: ");
            Serial.println(sampleCount);

            // Reset the running sum and sample count
            // for the next measurement interval
            lightSum = 0;
            sampleCount = 0;
        }
    }
}


// ===== Send All Saved Readings =====

// Sends every saved reading to the phone over Bluetooth
// Called when the phone sends a valid Unix timestamp
void sendAllReadings()
{
    // A timestamp is needed to calculate measurement times
    if (!timeSynced)
    {
        return;
    }

    Serial.print("Sending readings: ");
    Serial.println(readingCount);

    // Loop through all saved readings
    for (int i = 0; i < readingCount; i++)
    {
        // Calculate how many seconds the reading occurred
        // before or after the most recent time synchronization
        //
        // Casting to long allows negative values for readings
        // that were taken before the phone connected
        long secondsFromSync =
            (long)(readingMillis[i] - syncMillis) / 1000;

        // Convert the Arduino measurement time
        // into a Unix timestamp
        unsigned long readingTimestamp =
            baseTimestamp + secondsFromSync;

        // Create a JSON document for the reading
        JsonDocument doc;

        // Add the averaged light measurement
        doc["light_data"] = lightReadings[i];

        // Add the original measurement timestamp
        doc["raw_time"] = readingTimestamp;

        // Send the JSON document through Bluetooth
        serializeJson(doc, BTSerial);

        // Send a newline so the phone knows
        // where the JSON message ends
        BTSerial.println();

        // Debug output
        serializeJson(doc, Serial);
        Serial.println();

        // Small pause to avoid flooding the Bluetooth module
        delay(50);
    }

    // Clear the saved readings after attempting transmission
    // The old values remain in memory but are no longer used
    readingCount = 0;

    Serial.println("Finished sending saved readings");
}


// ===== Process Timestamp =====

// Processes a timestamp received from the phone
void processTimestamp(String receivedData)
{
    // Remove whitespace and invisible characters
    receivedData.trim();

    // Tracks where timestamp conversion stopped
    char* end;

    // Convert the received string into a Unix timestamp
    unsigned long newTimestamp =
        strtoul(receivedData.c_str(), &end, 10);

    // Only accept valid numeric timestamps
    if (newTimestamp > 0 && *end == '\0')
    {
        // Store the phone's current Unix timestamp
        baseTimestamp = newTimestamp;

        // Store the Arduino time at synchronization
        syncMillis = millis();

        // Indicate that the clock has been synchronized
        timeSynced = true;

        // Debug output
        Serial.print("Time synced: ");
        Serial.println(baseTimestamp);

        // Since the phone is communicating with the Arduino,
        // attempt to send all accumulated readings
        sendAllReadings();
    }
    else
    {
        Serial.print("Invalid message: ");
        Serial.println(receivedData);
    }
}


// ===== Listen to Phone =====

// Checks whether the phone has sent a Bluetooth message
void listenToPhone()
{
    if (BTSerial.available() > 0)
    {
        // Read incoming characters until a newline is received
        String receivedData = BTSerial.readStringUntil('\n');

        // Process the received timestamp
        processTimestamp(receivedData);
    }
}


// ===== Setup =====

// Runs once when the Arduino is powered on
void setup()
{
    // Start communication with the Serial Monitor
    Serial.begin(9600);

    // Start communication with the HM-10 Bluetooth module
    BTSerial.begin(9600);

    // Limit how long the Arduino waits for incoming messages
    BTSerial.setTimeout(100);

    // Set the Bluetooth module's advertised name
    BTSerial.print("AT+NAMEGreenThumb");

    // Initialize measurement timers
    previousSampleMillis = millis();
    previousMillis = millis();

    Serial.println("Green Thumb sensor started");
}


// ===== Main Loop =====

// Runs continuously while the Arduino is powered on
void loop()
{
    // Get the current Arduino time
    unsigned long currentMillis = millis();

    // Take an individual light sample every second
    sampleLight(currentMillis);

    // Calculate and store an average every 30 seconds
    calculateAverage(currentMillis);

    // Check whether the phone has sent a timestamp
    // and send stored readings if requested
    listenToPhone();
}



// // Library used to create and serialize JSON objects
// #include <ArduinoJson.h>

// // Library used to communicate with the Bluetooth module
// // through digital pins instead of the default serial pins
// #include <SoftwareSerial.h>

// // Define Bluetooth communication pins
// // Arduino pin 3 (RX) receives data from HM-10 TX
// // Arduino pin 4 (TX) sends data to HM-10 RX
// SoftwareSerial BTSerial(3, 4);

// // Analog pin connected to the light sensor
// const int sensorPin = A0;

// // Stores the time at which the last measurement was taken
// unsigned long previousMillis = 0;

// // Amount of time between light measurements in milliseconds
// // Currently 30 seconds for testing
// // Change to 900000UL for 15 minutes
// const unsigned long interval = 30000UL;

// // Stores the Unix timestamp received from the phone
// unsigned long baseTimestamp = 0;

// // Stores how long the Arduino has been running
// // when the timestamp is received from the phone
// unsigned long syncMillis = 0;

// // Tracks whether the Arduino has received a timestamp
// // from the phone yet
// bool timeSynced = false;

// // Runs once when the Arduino starts
// void setup()
// {
//     // Start communication with the computer's Serial Monitor
//     Serial.begin(9600);

//     // Start communication with the HM-10 Bluetooth module
//     BTSerial.begin(9600);

//     // Set the Bluetooth module's advertised name
//     BTSerial.print("AT+NAMEGreenThumb");
// }

// // Runs repeatedly while the Arduino is powered on
// void loop()
// {
//     // Check whether the phone has sent data over Bluetooth
//     if (BTSerial.available() > 0)
//     {
//         // Read incoming characters until a newline is received
//         // The phone sends a Unix timestamp followed by '\n'
//         String receivedData = BTSerial.readStringUntil('\n');

//         // Convert the received timestamp from a string
//         // into an unsigned long integer
//         // c_str() converts the Arduino String into a C-style string
//         // NULL means we are not tracking where parsing stopped
//         // 10 means the number is in base 10 (decimal)
//         baseTimestamp = strtoul(receivedData.c_str(), NULL, 10);

//         // Record how many milliseconds the Arduino has been
//         // running at the moment the timestamp is received
//         syncMillis = millis();

//         // Indicate that the Arduino now has a reference
//         // for calculating the current date and time
//         timeSynced = true;

//         // Print the received timestamp to the Serial Monitor
//         // for debugging purposes
//         Serial.println(baseTimestamp);
//     }

//     // Get the number of milliseconds that have passed
//     // since the Arduino was powered on
//     unsigned long currentMillis = millis();

//     // Only take a measurement if:
//     // 1. A timestamp has been received from the phone
//     // 2. The measurement interval has passed
//     if (timeSynced && currentMillis - previousMillis >= interval)
//     {
//         // Update the time of the most recent measurement
//         // so the next measurement occurs after another interval
//         previousMillis = currentMillis;

//         // Create a JSON document to hold the measurement
//         // and its associated timestamp
//         JsonDocument doc;

//         // Read the light sensor's analog value
//         // The Arduino Uno returns a value between 0 and 1023
//         int light_data = analogRead(sensorPin);

//         // Calculate the current Unix timestamp:
//         //
//         // currentMillis - syncMillis:
//         // Milliseconds elapsed since receiving the timestamp
//         //
//         // Dividing by 1000:
//         // Converts elapsed milliseconds into seconds
//         //
//         // Adding baseTimestamp:
//         // Calculates the current Unix timestamp
//         unsigned long currentTimestamp =
//             baseTimestamp + (currentMillis - syncMillis) / 1000;

//         // Add the light measurement to the JSON document
//         doc["light_data"] = light_data;

//         // Add the calculated Unix timestamp to the JSON document
//         doc["raw_time"] = currentTimestamp;

//         Serial.print("Timestamp being sent: ");
//         Serial.println(currentTimestamp);

//         // Convert the JSON document into text and send
//         // it to the phone through the Bluetooth module
//         serializeJson(doc, BTSerial);

//         // Send a newline character so the React Native app
//         // knows that the current JSON message is complete
//         BTSerial.println();
//     }
// }