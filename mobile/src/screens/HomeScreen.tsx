import {Text, View, Dimensions, StyleSheet} from 'react-native';
import {useState, useEffect} from 'react';
import {
  query_data_for_home,
  load_mock_data,
} from '../services/greenThumb_central_service';
import {
  clear_light_data,
} from '../storage/local_data_storage/greenThumbDataBase';
import {LineChart} from 'react-native-chart-kit';
import Svg, {Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop} from 'react-native-svg';
import {to_UTC} from '../services/convert_time_stamp'
import {categoryToNumber, light_category} from '../modules/data_organization/light_sector_catagorize'

//chart sizing, shared by the chart and its time labels
const chartWidth = Dimensions.get('window').width - 50;
const yAxisWidth = 84; //space for the light category names
const timeLabelWidth = 44; //space each time label needs



//show the hour as a simple time, eg: 8 -> 8 AM, 14 -> 2 PM
function formatTimeLabel(time: string) {
  const hour = Number(time);

  if (time === '' || Number.isNaN(hour)) {
    return '';
  }

  return `${hour % 12 || 12} ${hour % 24 < 12 ? 'AM' : 'PM'}`;
}

//there is one label per reading, so show each time only once and leave out
//labels that would overlap. Hidden labels become '' so every label that is
//shown stays directly under one of its own readings
function getVisibleLabels(labels: string[]) {
  const spacing = (chartWidth - yAxisWidth) / Math.max(labels.length, 1);
  let lastTime = '';
  let lastPosition = -timeLabelWidth;

  return labels.map((time, index) => {
    const position = index * spacing;
    const fits =
      position - lastPosition >= timeLabelWidth &&
      position + timeLabelWidth / 2 <= chartWidth - yAxisWidth;

    if (time === lastTime || !fits) {
      return '';
    }

    lastTime = time;
    lastPosition = position;
    return time;
  });
}

//names and colors for each light level, in the same order as the chart values:
//0 = Full Shade, 1 = Partial Shade, 2 = Partial Sun, 3 = Full Sun
const lightLevels = [
  {name: 'Full Shade', color: '#8aa596'},
  {name: 'Partial Shade', color: '#86b37c'},
  {name: 'Partial Sun', color: '#d8bd58'},
  {name: 'Full Sun', color: '#e8ae35'},
];

const sunColor = '#e8ae35';
const cloudColor = '#a3b9aa';
const cloudPath =
  'M7 19h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 12.1A3.5 3.5 0 0 0 7 19z';

//draw a sun with 8 short rays
function renderSun(cx: number, cy: number, radius: number) {
  return (
    <G>
      <Circle cx={cx} cy={cy} r={radius} fill={sunColor} />
      {[0, 45, 90, 135, 180, 225, 270, 315].map(angle => {
        const x = Math.cos((angle * Math.PI) / 180);
        const y = Math.sin((angle * Math.PI) / 180);

        return (
          <Line
            key={angle}
            x1={cx + x * (radius + 2)}
            y1={cy + y * (radius + 2)}
            x2={cx + x * (radius + 3.5)}
            y2={cy + y * (radius + 3.5)}
            stroke={sunColor}
            strokeWidth={1.5}
            strokeLinecap="round"
          />
        );
      })}
    </G>
  );
}

//draw the icon for a light level on a 24 x 24 grid
//the less light there is, the more the cloud covers the sun
function renderLightIcon(level: number) {
  switch (level) {
    case 3: //Full Sun: sun only
      return renderSun(12, 12, 5);
    case 2: //Partial Sun: large sun, small cloud
      return (
        <G>
          {renderSun(10, 10, 4.5)}
          <Path d={cloudPath} fill={cloudColor} transform="translate(8.5 9) scale(0.65)" />
        </G>
      );
    case 1: //Partial Shade: large cloud, small sun
      return (
        <G>
          {renderSun(16, 8, 3.5)}
          <Path d={cloudPath} fill={cloudColor} transform="translate(-1 3) scale(0.95)" />
        </G>
      );
    default: //Full Shade: cloud only
      return <Path d={cloudPath} fill={cloudColor} transform="translate(0 -1)" />;
  }
}

//show how much of the chart's readings are in one light level, eg: 25%
function formatShare(count: number, total: number) {
  if (total === 0) {
    return '–';
  }

  const percent = (count / total) * 100;

  //don't round a small number of readings down to 0%
  return percent > 0 && percent < 1 ? '<1%' : `${Math.round(percent)}%`;
}

export function HomeScreen() {

  //data for line graph 
 const [data, setData] = useState({
    labels: [''],
    datasets: [
        {
            data: [] as number[],
        },
    ],
});

useEffect(() => {
  async function loadData() {
    //await clear_light_data();
    const result = await query_data_for_home();

    console.log("Data returned for graph:", result);



    //create graph data
//     if (result) {
//     const entries = Object.entries(result);

//     const graphData = {
//       labels: entries.map(([time]) => time),

//         datasets: [
//             {
//                 data: entries.map(([time, measurements]) => {
//                     console.log("Time:", time);
//                     console.log("Measurements:", measurements);
                  
//                     const sum = measurements.reduce(
//                         (total, value) => total + value, 0
//                     );
//                     console.log("sum:", sum)

//                     const average = sum / measurements.length;

//                     const category = light_category(average);

//                     return categoryToNumber(category);
//                 }),
//             },
//               //add a transparent data set to force correct y axis labels 
//             {
//               data: [3],
//               color: () => 'transparent',
//               strokeWidth: 0,
//               withDots: false,
//             },

//         ],
//     };
//     console.log("graphdata:", graphData)
//     setData(graphData);
//     }
//   }

if (result) {
    const entries = Object.entries(result);

    const labels: string[] = [];
    const values: number[] = [];

    entries.forEach(([time, measurements]) => {
      console.log("in graph stuff: ", time, measurements)
        measurements.forEach(value => {
            labels.push(time);

            const category = light_category(value);
            values.push(categoryToNumber(category));
        });
    });

    const graphData = {
        labels: labels,
        datasets: [
            {
                data: values,
                strokeWidth: 0,
                withDots: true,
            },
            {
                data: [3],
                color: () => 'transparent',
                strokeWidth: 0,
                withDots: false,
            },
        ],
    };

    console.log("Graph data:", graphData);
    setData(graphData);
}
  }
// clear_light_data().then(loadData);
loadData();

// Refresh the graph every 5 seconds
const interval = setInterval(() => {
    loadData();
}, 5000);

// Stop refreshing when leaving the home screen
return () => clearInterval(interval);

}, []);

  //readings already on the chart, used for the light summary
  const chartReadings = data.datasets[0].data;

  return (
  <View style={styles.container}>

    {/* Header: shade on the left, sunlight on the right */}
    <View style={styles.header}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="headerLight" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#dcebd8" />
            <Stop offset="1" stopColor="#fbe8b4" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#headerLight)" />
      </Svg>

      <View style={styles.headerText}>
        <Text style={styles.title}>Today's Lighting</Text>
        <Text style={styles.subtitle}>From soft shade to full sun</Text>
      </View>

      {/* Seedling in front of the sun */}
      <Svg width={110} height={100} viewBox="0 0 110 100">
        <Circle cx={62} cy={48} r={44} fill="#f2cf7a" opacity={0.25} />
        <Circle cx={62} cy={48} r={33} fill="#f2cf7a" opacity={0.4} />
        <Circle cx={62} cy={48} r={22} fill="#f2cf7a" />
        <Path
          d="M62 100V68"
          stroke="#2e7d32"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <Path d="M62 82C48 82 41 74 40 63C54 63 62 70 62 82z" fill="#5a9e5f" />
        <Path d="M62 74C62 61 70 54 85 53C84 66 76 74 62 74z" fill="#2e7d32" />
      </Svg>
    </View>

    <View style={styles.graphCard}>
      <LineChart
        //only the visible labels change, the readings are passed in as they are
        data={{...data, labels: getVisibleLabels(data.labels)}}
        width={chartWidth}
        height={280}
        fromZero
        segments={3}
        withVerticalLines={false}
        yLabelsOffset={12}
        xLabelsOffset={6}
        formatXLabel={formatTimeLabel}
        formatYLabel={(value) => {
          const categories = [
            'Full Shade',
            'Partial Shade',
            'Partial Sun',
            'Full Sun',
          ];

          return categories[Math.round(Number(value))] ?? '';
        }}
        //color each dot to match its light level
        getDotColor={(value) => lightLevels[value]?.color ?? '#5a9e5f'}
        //draw each weather icon just above its category name
        decorator={({height, paddingTop, paddingRight}: any) =>
          lightLevels.map((light, level) => {
            //the library uses the top 75% of its height for the graph
            const y = paddingTop + height * 0.75 * (1 - level / 3);

            return (
              <G
                key={light.name}
                transform={`translate(${paddingRight - 33} ${y - 16}) scale(0.875)`}>
                {renderLightIcon(level)}
              </G>
            );
          })
        }
        chartConfig={{
          //shade in the bottom left, sunlight in the top right
          backgroundGradientFrom: '#edf4ea',
          backgroundGradientTo: '#fff7df',
          decimalPlaces: 0,
          //the library draws the line at 20% opacity, so use a solid color
          color: () => '#5a9e5f',
          labelColor: (opacity = 1) => `rgba(46, 89, 50, ${opacity})`,
          strokeWidth: 2.5,
          linejoinType: 'round',
          //soft sunlight at the top, fading into pale green
          fillShadowGradientFrom: '#f2cf7a',
          fillShadowGradientFromOpacity: 0.5,
          fillShadowGradientTo: '#a8d5a2',
          fillShadowGradientToOpacity: 0.08,
          fillShadowGradientToOffset: 0.8,
          //thin, solid, barely visible gridlines
          propsForBackgroundLines: {
            stroke: 'rgba(46, 89, 50, 0.08)',
            strokeDasharray: '',
          },
          //small dots mark the actual readings
          propsForDots: {
            r: '3',
            strokeWidth: '0',
          },
          propsForLabels: {
            fontSize: 10,
          },
          //move the category names down to leave room for their icons
          propsForHorizontalLabels: {
            dy: 14,
          },
        }}
        style={styles.chart}
      />

      {/* Light summary: how the chart's readings are split between light levels */}
      <Text style={styles.summaryTitle}>Share of readings</Text>
      <View style={styles.summaryRow}>
        {lightLevels.map((light, level) => (
          <View key={light.name} style={styles.summaryItem}>
            <Svg width={30} height={30} viewBox="0 0 24 24">
              {renderLightIcon(level)}
            </Svg>
            <Text style={styles.summaryValue}>
              {formatShare(
                chartReadings.filter(value => value === level).length,
                chartReadings.length,
              )}
            </Text>
            <Text style={styles.summaryLabel}>{light.name}</Text>
          </View>
        ))}
      </View>
    </View>

    {/* Raw chart data, kept below the card for testing */}
    <Text style={styles.rawData}>
    {JSON.stringify(data, null, 2)}
    </Text>

  </View>


);
  
}

export default HomeScreen;

//define styles
const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 30,
    paddingHorizontal: 15,
    backgroundColor: '#f4f8f2',
    alignItems: 'center',
  },

  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2e5932',
    marginBottom: 4,
  },

  header: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 24,
    overflow: 'hidden',
    marginBottom: 16,
  },

  headerText: {
    flex: 1,
    paddingLeft: 20,
    paddingVertical: 16,
  },

  subtitle: {
    fontSize: 14,
    color: '#2e5932',
  },

  graphCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 24,
    paddingVertical: 16,
    alignItems: 'center',
  },

  chart: {
    borderRadius: 16,
    //the chart library uses paddingRight as the space for the left labels,
    //so set the width to keep that padding from shifting the chart
    width: chartWidth,
    paddingRight: yAxisWidth,
  },

  summaryTitle: {
    alignSelf: 'flex-start',
    fontSize: 14,
    fontWeight: '600',
    color: '#2e5932',
    marginTop: 16,
    marginBottom: 10,
    marginLeft: 20,
  },

  summaryRow: {
    width: '100%',
    flexDirection: 'row',
    paddingHorizontal: 8,
  },

  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },

  summaryValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2e5932',
    marginTop: 4,
  },

  summaryLabel: {
    fontSize: 11,
    textAlign: 'center',
    color: '#2e5932',
    marginTop: 2,
  },

  rawData: {
    marginTop: 20,
  },
});