import { open } from 'react-native-nitro-sqlite'



//open db
let db: ReturnType<typeof open> | undefined;

export function initializeDatabase() {
    console.log("1. Starting initialization");
    if (!db) {
        db = open({name: 'greenThumb.db'});
    }

    db.execute(createTable);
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

//table is created in the app.tsx file
// export async function create_light_datatable(){
//     db.execute(createTable);
// }

///////
//////LEFT OFF 
/////why is query for home
///not printing the right stuff???

export async function create_light_datatable() {
    db.execute(createTable);
}

//light data is inserted in the central service module
export async function insert_light_data(light_measure: number, timestamp: string) {
    console.log("timestamp in insert: ", timestamp)
    db.execute(insertData, [light_measure, timestamp]);
}

//returns all data for now, used by home screen 
export async function query_light_data(){
    console.log("query_light_data being called");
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
  db.execute('DELETE FROM light_data_table;');
}

