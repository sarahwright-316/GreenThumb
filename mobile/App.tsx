import HomeScreen from './src/screens/HomeScreen';
import {useState, useEffect} from 'react';
import SideMenu from './src/components/side_menu';
import BlueToothScanner from './src/screens/BlueToothScanner';
import LightHistory from './src/screens/LightHistory';
import Settings from './src/screens/Settings';
import {create_light_datatable} from './src/storage/local_data_storage/greenThumbDataBase'
import {initializeDatabase} from './src/storage/local_data_storage/greenThumbDataBase';

function App() {
  const [screen, setScreen] = useState('home');
  const [dbReady, setDbReady] = useState(false);


useEffect(() => {
    initializeDatabase();
    setDbReady(true);
}, []);

if (!dbReady) {
    return null;
}

  function changeScreen(newScreen: string) {
    setScreen(newScreen);
  }

  return (
    <>

    <SideMenu onChangeScreen={changeScreen} />

    {screen === 'home' && <HomeScreen />}

    {screen === 'bluetooth' && <BlueToothScanner />}

    {screen === 'light_history' && <LightHistory />}

    {screen === 'settings' && <Settings />} 

    </>
  );
}

export default App;