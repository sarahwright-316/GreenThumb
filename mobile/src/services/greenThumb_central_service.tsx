import mock_data from '../modules/sensor_communication/mock-data.json'
import { mockData, dataSets, lightData } from './light_data_json_export'
import { insertData, createTable } from '../storage/local_data_storage/greenThumbDataBase.ts'
import { light_category } from '../modules/data_organization/light_sector_catagorize'
import { get_time_category } from '../modules/data_organization/time_category'
import { convertToLux } from './convert_to_lux'
import { insert_light_data, query_light_data } from '../storage/local_data_storage/greenThumbDataBase'
import { to_UTC, to_unix } from './convert_time_stamp.ts'
import ConnectDevice, { Reading } from '../modules/sensor_connection/ble_manager';


//data is requested from 'HomeScreen' screen
function get_graph_data() {
    //data is queried, for now use mock data and display 
    //directly to screen
    //data is returned to screen for display
    return mock_data.datasets
}

function prep_light_data(measure: number, timestamp: number) {
    console.log("prep_light_data being called")
    let lux_data = convertToLux(measure);
    let utc_stamp = to_UTC(timestamp);
    //let category = light_category(measure);

    store_data(lux_data, utc_stamp);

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

export async function load_data_into_storage(reading: any) {
    console.log("light data passed into central service")
    const data = JSON.parse(reading)
    prep_light_data(data.measure, data.timestamp)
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
    console.log("SQLite data:", data);
    console.log("data: ", data)
    console.log("he")
    let count = 1; //sanity check 
    for (const item of data) {
        console.log("count: ", count);
        count = count + 1
        const light_measure = Number(item.light_measure)
        console.log("light_measure in query for home: ", light_measure)
        const timestamp = String(item.time);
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
function get_history_data() {
    //historical data is queried 
    //data is returned to screen for display 
}



