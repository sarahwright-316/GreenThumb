import {Text, View, Dimensions, StyleSheet, Pressable, ScrollView} from 'react-native';
import {useState, useEffect} from 'react';
import {query_data_for_history} from '../services/greenThumb_central_service';
import {LineChart} from 'react-native-chart-kit';
import Svg, {Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop} from 'react-native-svg';
import {categoryToNumber, light_category} from '../modules/data_organization/light_sector_catagorize'

//how far back the user can look, in days
const MAX_DAYS_AGO = 30;

//chart sizing, shared by the chart and its time labels
const chartWidth = Dimensions.get('window').width - 50;
const yAxisWidth = 84; //space for the light category names
const timeLabelWidth = 44; //space each time label needs

const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const monthNames = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

//returns the date a number of days before today, eg: 1 -> yesterday
function getDateFromDaysAgo(daysAgo: number) {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
}

//short name for the selected day, eg: Today, Yesterday, Monday
function formatDayName(daysAgo: number, date: Date) {
  if (daysAgo === 0) {
    return 'Today';
  }
  if (daysAgo === 1) {
    return 'Yesterday';
  }
  return dayNames[date.getDay()];
}

//full date for the selected day, eg: December 3, 2026
function formatFullDate(date: Date) {
  return `${monthNames[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

//show the hour as a simple time, eg: 8 -> 8 AM, 14 -> 2 PM
function formatTimeLabel(time: string) {
  const hour = Number(time);

  if (time === '' || Number.isNaN(hour)) {
    return '';
  }

  return `${hour % 12 || 12} ${hour % 24 < 12 ? 'AM' : 'PM'}`;
}

//leave out labels that would overlap. Hidden labels become '' so every
//label that is shown stays directly under one of its own readings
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

//draw a left or right arrow for the date buttons
function renderArrow(direction: 'left' | 'right') {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path
        d={direction === 'left' ? 'M15 5L8 12L15 19' : 'M9 5L16 12L9 19'}
        stroke="#2e5932"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

export function LightHistory() {

  //selected day, as days before today: 0 = today, 1 = yesterday ...
  const [daysAgo, setDaysAgo] = useState(0);

  //data for line graph
  const [data, setData] = useState({
    labels: [''],
    datasets: [
      {
        data: [] as number[],
      },
    ],
  });

  const selectedDate = getDateFromDaysAgo(daysAgo);

  //load the selected day's data when the screen opens
  //and every time a different day is selected
  useEffect(() => {
    //ignore results for a day that is no longer selected
    let cancelled = false;

    async function loadData() {
      //TEMP: track history data
      console.log("[History] screen: requesting data, days ago:", daysAgo,
        "date:", getDateFromDaysAgo(daysAgo).toDateString());

      const result = await query_data_for_history(getDateFromDaysAgo(daysAgo));

      if (cancelled) {
        console.log("[History] screen: ignoring result, a different day was selected");
        return;
      }

      console.log("[History] screen: data returned from central service:", JSON.stringify(result));

      //create graph data, the same way as the home screen
      const entries = Object.entries(result);

      const labels: string[] = [];
      const values: number[] = [];

      entries.forEach(([time, measurements]) => {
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
          //add a transparent data set to force correct y axis labels
          {
            data: [3],
            color: () => 'transparent',
            strokeWidth: 0,
            withDots: false,
          },
        ],
      };

      //TEMP: track history data
      console.log("[History] screen: final graph data, labels:", JSON.stringify(labels),
        "values:", JSON.stringify(values),
        values.length === 0 ? "(empty, showing 'No readings for this day')" : "");

      setData(graphData);
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, [daysAgo]);

  //readings already on the chart, used for the light summary
  const chartReadings = data.datasets[0].data;

  const isOldest = daysAgo === MAX_DAYS_AGO;
  const isToday = daysAgo === 0;

  return (
  <ScrollView style={styles.screen} contentContainerStyle={styles.container}>

    {/* Header: shade on the left, sunlight on the right */}
    <View style={styles.header}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="historyHeaderLight" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#dcebd8" />
            <Stop offset="1" stopColor="#fbe8b4" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#historyHeaderLight)" />
      </Svg>

      <View style={styles.headerText}>
        <Text style={styles.title}>Light History</Text>
        <Text style={styles.subtitle}>Look back up to {MAX_DAYS_AGO} days</Text>
      </View>

      {/* Calendar page with a small sun */}
      <Svg width={110} height={100} viewBox="0 0 110 100">
        <Circle cx={62} cy={48} r={44} fill="#f2cf7a" opacity={0.25} />
        <Circle cx={62} cy={48} r={33} fill="#f2cf7a" opacity={0.4} />
        <Rect x={40} y={30} width={44} height={42} rx={8} fill="#ffffff" />
        <Rect x={40} y={30} width={44} height={12} rx={6} fill="#2e7d32" />
        <Rect x={40} y={36} width={44} height={6} fill="#2e7d32" />
        <Path d="M51 25V35M73 25V35" stroke="#2e5932" strokeWidth={3} strokeLinecap="round" />
        <Circle cx={62} cy={57} r={7} fill="#f2cf7a" />
      </Svg>
    </View>

    {/* Date selector: arrows move one day back or forward */}
    <View style={styles.dateCard}>
      <Pressable
        onPress={() => setDaysAgo(daysAgo + 1)}
        disabled={isOldest}
        accessibilityRole="button"
        accessibilityLabel="Previous day"
        accessibilityState={{disabled: isOldest}}
        hitSlop={8}
        style={({pressed}) => [
          styles.dateButton,
          pressed && styles.dateButtonPressed,
          isOldest && styles.dateButtonDisabled,
        ]}>
        {renderArrow('left')}
      </Pressable>

      <View style={styles.dateText}>
        <Text style={styles.dateName}>{formatDayName(daysAgo, selectedDate)}</Text>
        <Text style={styles.dateFull}>{formatFullDate(selectedDate)}</Text>
      </View>

      <Pressable
        onPress={() => setDaysAgo(daysAgo - 1)}
        disabled={isToday}
        accessibilityRole="button"
        accessibilityLabel="Next day"
        accessibilityState={{disabled: isToday}}
        hitSlop={8}
        style={({pressed}) => [
          styles.dateButton,
          pressed && styles.dateButtonPressed,
          isToday && styles.dateButtonDisabled,
        ]}>
        {renderArrow('right')}
      </Pressable>
    </View>

    <View style={styles.graphCard}>
      {chartReadings.length === 0 ? (
        <Text style={styles.emptyText}>No readings for this day</Text>
      ) : (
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
          //small dots mark the averaged readings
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
      )}

      {/* Light summary: how the day's time periods are split between light levels */}
      <Text style={styles.summaryTitle}>Share of the day</Text>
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

  </ScrollView>
);

}

export default LightHistory;

//define styles
const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f4f8f2',
  },

  container: {
    paddingTop: 30,
    paddingHorizontal: 15,
    paddingBottom: 30,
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

  dateCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 10,
    marginBottom: 16,
  },

  dateButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e3efdf',
  },

  dateButtonPressed: {
    backgroundColor: '#cfe3c9',
  },

  dateButtonDisabled: {
    opacity: 0.35,
  },

  dateText: {
    flex: 1,
    alignItems: 'center',
  },

  dateName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#2e5932',
  },

  dateFull: {
    fontSize: 13,
    color: '#2e5932',
    marginTop: 2,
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

  emptyText: {
    fontSize: 14,
    color: '#2e5932',
    paddingVertical: 120,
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
});
