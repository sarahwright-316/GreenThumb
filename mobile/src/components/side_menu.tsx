import {Text, View, Pressable} from 'react-native';
import {useState} from 'react';

type SideMenuProps = {
  onChangeScreen: (newScreen: string) => void;
};

function SideMenu({onChangeScreen}: SideMenuProps) {

  // Tracks whether the menu is open or closed
  const [menuOpen, setMenuOpen] = useState(false);

  function navigate(screen: string) {
    onChangeScreen(screen);
    setMenuOpen(false);
  }

  return (
    <View style={{paddingTop: 70, paddingLeft: 20}}>

      {/* Three-line menu button */}
      <Pressable onPress={() => setMenuOpen(!menuOpen)}>
        <Text style={{fontSize: 30}}>☰</Text>
      </Pressable>

      {/* Only display navigation options when menu is open */}
      {menuOpen && (
        <View style={{paddingTop: 20}}>

          <Pressable onPress={() => navigate('home')}>
            <Text>Home</Text>
          </Pressable>

          <Pressable onPress={() => navigate('bluetooth')}>
            <Text>Bluetooth</Text>
          </Pressable>

          <Pressable onPress={() => navigate('light_history')}>
            <Text>Light History</Text>
          </Pressable>

          <Pressable onPress={() => navigate('settings')}>
            <Text>Settings</Text>
          </Pressable>

        </View>
      )}

    </View>
  );
}

export default SideMenu;