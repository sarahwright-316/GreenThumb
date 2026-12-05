//mock light readings for the 'LightHistory' screen
//covers today and the past 30 days, with a reading every 15 minutes
//(the interval the final version of the arduino will use)
//
//each reading has the same shape as a row in light_data_table:
//  id: row number
//  light_measure: light level in lux
//  time: UTC timestamp, eg: "2026-12-03T14:30:00.000Z"

export interface MockLightReading {
    id: number;
    light_measure: number;
    time: string;
}

//number of past days to create readings for, not counting today
const DAYS_OF_HISTORY = 30;

//minutes between readings
const READING_INTERVAL = 15;

//sunrise and sunset, in hours
const SUNRISE = 7;
const SUNSET = 18;

//brightest possible reading at midday, in lux
const CLEAR_SKY_LUX = 14000;

//returns a random number generator that always gives the same
//numbers for the same seed, so each day keeps the same readings
//every time the app is opened
//(mulberry32: seeds that are close together, like dates next to
//each other, still give very different numbers)
/* eslint-disable no-bitwise */
function seeded_random(seed: number) {
    let state = seed;
    return function () {
        state = (state + 0x6d2b79f5) | 0;
        let result = Math.imul(state ^ (state >>> 15), 1 | state);
        result = (result + Math.imul(result ^ (result >>> 7), 61 | result)) ^ result;
        return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
    };
}
/* eslint-enable no-bitwise */

//returns a random number between min and max
function random_between(random: () => number, min: number, max: number) {
    return min + random() * (max - min);
}

//returns how much light reaches the sensor for one reading,
//1 = no clouds, 0.1 = heavy clouds
//weather types are:
//sunny, partly_cloudy, overcast, rainy
function get_cloud_cover(weather: string, random: () => number) {
    if (weather === 'sunny') {
        return random_between(random, 0.85, 1);
    }

    else if (weather === 'partly_cloudy') {
        //clouds pass in front of the sun now and then
        if (random() < 0.35) {
            return random_between(random, 0.25, 0.55);
        }
        return random_between(random, 0.8, 1);
    }

    else if (weather === 'overcast') {
        return random_between(random, 0.15, 0.3);
    }

    //rainy
    return random_between(random, 0.04, 0.12);
}

//creates every reading for one day
function create_day_readings(day: Date, first_id: number, now: Date) {
    const readings: MockLightReading[] = [];

    //seed from the date eg: 20261203, so a day always has the same weather
    const random = seeded_random(
        day.getFullYear() * 10000 + (day.getMonth() + 1) * 100 + day.getDate(),
    );

    //pick the weather for the day
    const weather_roll = random();
    let weather = 'rainy';
    if (weather_roll < 0.4) {
        weather = 'sunny';
    }
    else if (weather_roll < 0.7) {
        weather = 'partly_cloudy';
    }
    else if (weather_roll < 0.9) {
        weather = 'overcast';
    }

    const readings_per_day = (24 * 60) / READING_INTERVAL;

    for (let i = 0; i < readings_per_day; i++) {
        const minutes = i * READING_INTERVAL;

        //local time of the reading
        const reading_time = new Date(
            day.getFullYear(),
            day.getMonth(),
            day.getDate(),
            Math.floor(minutes / 60),
            minutes % 60,
        );

        //no readings from the future
        if (reading_time > now) {
            break;
        }

        const hour = minutes / 60;
        let light_measure = 0;

        //only measure light between sunrise and sunset
        if (hour > SUNRISE && hour < SUNSET) {
            //the sun rises, peaks at midday, then sets
            const sun_height = Math.sin(
                (Math.PI * (hour - SUNRISE)) / (SUNSET - SUNRISE),
            );
            light_measure =
                CLEAR_SKY_LUX * sun_height * get_cloud_cover(weather, random);
        }

        readings.push({
            id: first_id + readings.length,
            light_measure: Math.round(light_measure * 10) / 10,
            time: reading_time.toISOString(),
        });
    }

    return readings;
}

//creates the readings for today and the past 30 days, oldest first
function create_mock_history_data() {
    const readings: MockLightReading[] = [];
    const now = new Date();

    for (let days_ago = DAYS_OF_HISTORY; days_ago >= 0; days_ago--) {
        const day = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate() - days_ago,
        );
        readings.push(...create_day_readings(day, readings.length + 1, now));
    }

    return readings;
}

//readings are created once when the app starts,
//so they stay the same when switching between dates
const mock_history_data = create_mock_history_data();

export default mock_history_data;
