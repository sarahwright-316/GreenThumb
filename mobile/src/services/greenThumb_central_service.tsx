import mock_data from '../modules/sensor_communication/mock-data.json'
import { mockData, dataSets, lightData } from './light_data_json_export'
import { insertData, createTable } from '../storage/local_data_storage/greenThumbDataBase.ts'
import { light_category } from '../modules/data_organization/light_sector_catagorize'
import { get_time_category } from '../modules/data_organization/time_category'
import { convertToLux } from './convert_to_lux'
import { insert_light_data, query_light_data } from '../storage/local_data_storage/greenThumbDataBase'
import { to_UTC, to_unix } from './convert_time_stamp.ts'
import ConnectDevice, { Reading } from '../modules/sensor_connection/ble_manager';
import mock_history_data from '../modules/sensor_communication/mock_history_data'

interface Reading {
    light_data: number;
    time: number;
}
//data is requested from 'HomeScreen' screen
function get_graph_data() {
    //data is queried, for now use mock data and display 
    //directly to screen
    //data is returned to screen for display
    return mock_data.datasets
}

function prep_light_data(measure: number, timestamp: number) {
    console.log("prep_light_data being called");

    // Convert light measurement to lux
    let lux_data = convertToLux(measure);

    // Convert Unix timestamp to a Date object
    let time_stamp = to_UTC(timestamp)

    // Store the local timestamp
    store_data(lux_data, time_stamp);
}


//Loop through all mock measurements
export async function load_mock_data() {
    console.log("load_mock_data being called")
    for (const dataset of mock_data.datasets) {
        for (const item of dataset.light_data) {
            await prep_light_data(item.measure, item.timestamp);
        }
    }
}

export async function load_data_into_storage(readings: Reading[]) {
    console.log("light data passed into central service")
    for (const item of readings){
    prep_light_data(item.light_data, item.time)
    }
}

//data is passed from sensor_connection 
//final function will take json object argument 
export function store_data(measure: number, timestamp: string,) {
    console.log("store_data called");
    console.log("data stored:", measure)
    insert_light_data(measure, timestamp)

}

export async function query_data_for_home() {

    //grouped_data eg:
    //8: [100, 200],
    //10: [350, 500],
    //12: [700],
    //14: [900]

    const grouped_data: Record<number, number[]> = {};

    const data = await query_light_data();
    console.log("SQLite query data:", data);
    const today = new Date().toDateString(); // eg "Thu Dec 03 2026"
    for (const item of data) {

        const light_measure = Number(item.light_measure)
        console.log("light_measure in query for home: ", light_measure)
        const timestamp = String(item.time);

        // If not today's date, continue
        if (new Date(timestamp).toDateString() !== today) {
            continue;
        }

        const time_category = get_time_category(timestamp);
        console.log("time category: ", time_category)
        // Create an array if one doesn't exist yet
        if (!grouped_data[time_category]) {
            grouped_data[time_category] = [];
        }
        grouped_data[time_category].push(light_measure)
        console.log("Grouped data:", grouped_data);

    }
    return grouped_data;
}

//data is requested from 'LightHistory' screen
//returns the readings for selected_date, averaged for each time category
export async function query_data_for_history(selected_date: Date) {

    //grouped_data eg:
    //8: [1200],
    //10: [5400],
    //12: [11000],
    //14: [9800]
    //each time category holds the average of its readings

    const grouped_data: Record<number, number[]> = {};

    //for now use mock data
    //to use stored readings, replace with: await query_light_data()
    const data = mock_history_data;

    //selected day in local time, eg: "Thu Dec 03 2026"
    const selected_day = selected_date.toDateString();

    //TEMP: track history data
    console.log("[History] service: selected day:", selected_day);
    console.log("[History] service: total mock readings:", data.length,
        "from", data[0]?.time, "to", data[data.length - 1]?.time);
    let matching_readings = 0;

    for (const item of data) {

        const light_measure = Number(item.light_measure)
        const timestamp = String(item.time);

        // Skip readings that are not from the selected day
        if (new Date(timestamp).toDateString() !== selected_day) {
            continue;
        }
        matching_readings++;

        const time_category = get_time_category(timestamp);
        // Create an array if one doesn't exist yet
        if (!grouped_data[time_category]) {
            grouped_data[time_category] = [];
        }
        grouped_data[time_category].push(light_measure)
    }

    // Replace each time category's readings with their average
    for (const time_category in grouped_data) {
        const measurements = grouped_data[time_category];
        const sum = measurements.reduce(
            (total, value) => total + value, 0
        );
        grouped_data[time_category] = [sum / measurements.length];
    }

    //TEMP: track history data
    console.log("[History] service: mock readings matching", selected_day, ":", matching_readings);
    console.log("[History] service: processed data (time category: [average lux]):",
        JSON.stringify(grouped_data));
    return grouped_data;
}



