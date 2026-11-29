// Library used to create and serialize JSON objects
#include <ArduinoJson.h>

// Library used to communicate with the Bluetooth module
// through digital pins instead of the default serial pins
#include <SoftwareSerial.h>

// Define Bluetooth communication pins
// Arduino pin 3 (RX) receives data from HM-10 TX
// Arduino pin 4 (TX) sends data to HM-10 RX
SoftwareSerial BTSerial(3, 4);

// Analog pin connected to the light sensor
const int sensorPin = A0;

// Stores the time at which the last measurement was taken
unsigned long previousMillis = 0;

// Amount of time between light measurements in milliseconds
// Currently 30 seconds for testing
// Change to 900000UL for 15 minutes
const unsigned long interval = 30000UL;

// Stores the Unix timestamp received from the phone
unsigned long baseTimestamp = 0;

// Stores how long the Arduino has been running
// when the timestamp is received from the phone
unsigned long syncMillis = 0;

// Tracks whether the Arduino has received a timestamp
// from the phone yet
bool timeSynced = false;


// Runs once when the Arduino starts
void setup()
{
    // Start communication with the computer's Serial Monitor
    Serial.begin(9600);

    // Start communication with the HM-10 Bluetooth module
    BTSerial.begin(9600);

    // Set the Bluetooth module's advertised name
    BTSerial.print("AT+NAMEGreenThumb");
}


// Runs repeatedly while the Arduino is powered on
void loop()
{
    // Check whether the phone has sent data over Bluetooth
    if (BTSerial.available() > 0)
    {
        // Read incoming characters until a newline is received
        // The phone sends a Unix timestamp followed by '\n'
        String receivedData = BTSerial.readStringUntil('\n');

        // Convert the received timestamp from a string
        // into an unsigned long integer
        // c_str() converts the Arduino String into a C-style string
        // NULL means we are not tracking where parsing stopped
        // 10 means the number is in base 10 (decimal)
        baseTimestamp = strtoul(receivedData.c_str(), NULL, 10);

        // Record how many milliseconds the Arduino has been
        // running at the moment the timestamp is received
        syncMillis = millis();

        // Indicate that the Arduino now has a reference
        // for calculating the current date and time
        timeSynced = true;

        // Print the received timestamp to the Serial Monitor
        // for debugging purposes
        Serial.println(baseTimestamp);
    }

    // Get the number of milliseconds that have passed
    // since the Arduino was powered on
    unsigned long currentMillis = millis();

    // Only take a measurement if:
    // 1. A timestamp has been received from the phone
    // 2. The measurement interval has passed
    if (timeSynced && currentMillis - previousMillis >= interval)
    {
        // Update the time of the most recent measurement
        // so the next measurement occurs after another interval
        previousMillis = currentMillis;

        // Create a JSON document to hold the measurement
        // and its associated timestamp
        JsonDocument doc;

        // Read the light sensor's analog value
        // The Arduino Uno returns a value between 0 and 1023
        int light_data = analogRead(sensorPin);

        // Calculate the current Unix timestamp:
        //
        // currentMillis - syncMillis:
        // Milliseconds elapsed since receiving the timestamp
        //
        // Dividing by 1000:
        // Converts elapsed milliseconds into seconds
        //
        // Adding baseTimestamp:
        // Calculates the current Unix timestamp
        unsigned long currentTimestamp =
            baseTimestamp + (currentMillis - syncMillis) / 1000;

        // Add the light measurement to the JSON document
        doc["light_data"] = light_data;

        // Add the calculated Unix timestamp to the JSON document
        doc["raw_time"] = currentTimestamp;

        Serial.print("Timestamp being sent: ");
        Serial.println(currentTimestamp);
        
        // Convert the JSON document into text and send
        // it to the phone through the Bluetooth module
        serializeJson(doc, BTSerial);

        // Send a newline character so the React Native app
        // knows that the current JSON message is complete
        BTSerial.println();
    }
}