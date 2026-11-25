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
import {to_UTC} from '../services/convert_time_stamp'
import {categoryToNumber, light_category} from '../modules/data_organization/light_sector_catagorize'

export function HomeScreen() {

  //data for line graph 
  const [data, setData] = useState({
    //start with empty data 
    labels: [''],

    datasets: [
      {
        data: [[]],
      },
    ],
  });

useEffect(() => {
  async function loadData() {
    await clear_light_data();
    await load_mock_data();
    const result = await query_data_for_home();


    //create graph data
    if (result) {
    const entries = Object.entries(result);

    const graphData = {
      labels: entries.map(([time]) => time),

        datasets: [
            {
                data: entries.map(([time, measurements]) => {
                    console.log("Time:", time);
                    console.log("Measurements:", measurements);
                  
                    const sum = measurements.reduce(
                        (total, value) => total + value, 0
                    );
                    console.log("sum:", sum)

                    const average = sum / measurements.length;

                    const category = light_category(average);

                    return categoryToNumber(category);
                }),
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
    console.log("graphdata:", graphData)
    setData(graphData);
    }
  }

  loadData();
}, []);


  return (
  <View style={styles.container}>
    <Text style={styles.title}>Today's Lighting</Text>

    <View style={styles.graphCard}>
      <LineChart
         data={data}
        width={Dimensions.get('window').width - 50}
        height={280}
        bezier
        fromZero
        segments={3}
        yLabelsOffset={5}
        xLabelsOffset={5}
        formatYLabel={(value) => {
          const categories = [
            'Full Shade',
            'Partial Shade',
            'Partial Sun',
            'Full Sun',
          ];

          return categories[Math.round(Number(value))] ?? '';
        }}
        chartConfig={{
          backgroundGradientFrom: '#ffffff',
          backgroundGradientTo: '#ffffff',
          decimalPlaces: 0,
          color: (opacity = 1) => `rgba(46, 125, 50, ${opacity})`,
          labelColor: (opacity = 1) => `rgba(50, 50, 50, ${opacity})`,
          propsForDots: {
            r: '4',
            strokeWidth: '2',
            stroke: '#2e7d32',
          },
          propsForLabels: {
          fontSize: 8.5,
          },
        }}
        style={styles.chart}
      />
      <Text style={{marginTop: 20}}>
      {JSON.stringify(data, null, 2)}
      </Text>
    </View>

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
    marginBottom: 20,
  },

  graphCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    paddingVertical: 20,
    alignItems: 'center',
  },

  chart: {
    borderRadius: 12
  },
});