import { open } from 'react-native-nitro-sqlite'



//open db
let db: ReturnType<typeof open> | undefined;

export function initializeDatabase() {
    console.log("1. Starting initialization");

    if (!db) {
        db = open({name: 'greenThumb.db'});
    }

    db.execute(createTable);
    db.execute(createSensorTable);
}
//create table
const createTable = 
`
CREATE TABLE IF NOT EXISTS light_data_table (
    id INTEGER PRIMARY KEY,
    light_measure REAL NOT NULL, 
    time TEXT NOT NULL
);
`


//insert data
const insertData = 
`
INSERT INTO light_data_table(light_measure, time)
VALUES (?,?);
`

const selectData = 
`
SELECT *
FROM light_data_table;
`

const createSensorTable = `
CREATE TABLE IF NOT EXISTS registered_sensors (
    sensor_id TEXT PRIMARY KEY,
    sensor_name TEXT NOT NULL
);
`;

//table is created in the app.tsx file
// export async function create_light_datatable(){
//     db.execute(createTable);
// }

///////
//////LEFT OFF 
/////why is query for home
///not printing the right stuff???

export async function create_light_datatable() {
    if (!db) {
        throw new Error("Database connection not initialized");
    }
    db.execute(createTable);

}

//light data is inserted in the central service module
export async function insert_light_data(light_measure: number, timestamp: string) {
    console.log("timestamp in insert: ", timestamp)
    if (!db) {
        throw new Error("Database connection not initialized");
    }
    db.execute(insertData, [light_measure, timestamp]);
}

//returns all data for now, used by home screen 
export async function query_light_data(){
    console.log("query_light_data being called");
    if (!db) {
        throw new Error("Database connection not initialized");
    }
    const result = db.execute(selectData);
    console.log("result in db query: ", result);
    if (result.rows != null){
        return result.rows._array;
    }
    else {
        return [];
    }
}


export async function clear_light_data() {
    if (!db) {
        throw new Error("Database connection not initialized");
    }
  db.execute('DELETE FROM light_data_table;');
}

// Save a sensor for future automatic connections
export async function register_sensor(id: string, name: string) {
    if (!db) {
        throw new Error("Database connection not initialized");
    }
    db.execute(
        `INSERT OR IGNORE INTO registered_sensors
        (sensor_id, sensor_name)
        VALUES (?, ?);`,
        [id, name]
    );
}

// Retrieve all previously registered sensors
export async function query_registered_sensors() {
    if (!db) {
        throw new Error("Database connection not initialized");
    }
    const result = db.execute(
        'SELECT * FROM registered_sensors;'
    );

    return result.rows?._array ?? [];
}



