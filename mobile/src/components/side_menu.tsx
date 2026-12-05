import {Text, View, Pressable, StyleSheet} from 'react-native';
import {useState} from 'react';
import Svg, {Circle, Path} from 'react-native-svg';

type SideMenuProps = {
  onChangeScreen: (newScreen: string) => void;
};

// Colors used by the rest of the app
const darkGreen = '#2e5932';
const green = '#2e7d32';

// The pages in the menu, in the order they are shown
// screen: the name passed to onChangeScreen
// icon: drawn on a 24 x 24 grid
const menuItems = [
  {
    screen: 'home',
    label: 'Home',
    icon: <Path d="M4 11L12 4L20 11V20H14.5V14.5H9.5V20H4Z" />,
  },
  {
    screen: 'bluetooth',
    label: 'Bluetooth',
    icon: <Path d="M7 7L17 17L12 21.5V2.5L17 7L7 17" />,
  },
  {
    screen: 'light_history',
    label: 'Light History',
    icon: <Path d="M4 20H20M4 16L9 11L13 14L20 7" />,
  },
  {
    screen: 'settings',
    label: 'Settings',
    icon: (
      <>
        <Path d="M4 7H20M4 17H20" />
        <Circle cx={9} cy={7} r={2.5} fill="#ffffff" />
        <Circle cx={15} cy={17} r={2.5} fill="#ffffff" />
      </>
    ),
  },
];

function SideMenu({onChangeScreen}: SideMenuProps) {

  // Tracks whether the menu is open or closed
  const [menuOpen, setMenuOpen] = useState(false);

  // The page that was last chosen, so it can be highlighted
  // Starts on 'home' because the app opens on the home page
  const [currentScreen, setCurrentScreen] = useState('home');

  function navigate(screen: string) {
    onChangeScreen(screen);
    setCurrentScreen(screen);
    setMenuOpen(false);
  }

  return (
    <View style={styles.container}>

      <View style={styles.header}>
        {/* Three-line menu button */}
        <Pressable
          onPress={() => setMenuOpen(!menuOpen)}
          accessibilityRole="button"
          accessibilityLabel={menuOpen ? 'Close menu' : 'Open menu'}
          accessibilityState={{expanded: menuOpen}}
          hitSlop={8}
          style={({pressed}) => [
            styles.menuButton,
            (menuOpen || pressed) && styles.menuButtonActive,
          ]}>
          <View style={styles.menuLine} />
          <View style={styles.menuLine} />
          <View style={styles.menuLine} />
        </Pressable>

        {/* App name with a small leaf */}
        <View style={styles.brand}>
          <Svg width={22} height={22} viewBox="0 0 24 24">
            <Path d="M5 19C5 10 11 5 20 4C19 13 14 19 5 19Z" fill="#5a9e5f" />
            <Path
              d="M5 19L13 11"
              stroke="#ffffff"
              strokeWidth={1.5}
              strokeLinecap="round"
            />
          </Svg>
          <Text style={styles.brandText}>Green Thumb</Text>
        </View>
      </View>

      {/* Only display navigation options when menu is open */}
      {menuOpen && (
        <View style={styles.menuCard}>
          {menuItems.map(item => {
            const isCurrent = item.screen === currentScreen;

            return (
              <Pressable
                key={item.screen}
                onPress={() => navigate(item.screen)}
                accessibilityRole="button"
                accessibilityState={{selected: isCurrent}}
                style={({pressed}) => [
                  styles.menuItem,
                  isCurrent && styles.menuItemCurrent,
                  pressed && styles.menuItemPressed,
                ]}>
                {/* Page icon */}
                <View style={[styles.iconBox, isCurrent && styles.iconBoxCurrent]}>
                  <Svg
                    width={20}
                    height={20}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke={isCurrent ? '#ffffff' : green}
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round">
                    {item.icon}
                  </Svg>
                </View>

                <Text
                  style={[styles.menuText, isCurrent && styles.menuTextCurrent]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

    </View>
  );
}

export default SideMenu;

//define styles
const styles = StyleSheet.create({
  container: {
    paddingTop: 70,
    paddingHorizontal: 20,
    paddingBottom: 8,
    backgroundColor: '#f4f8f2',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  menuButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },

  menuButtonActive: {
    backgroundColor: '#e3efdf',
  },

  menuLine: {
    width: 18,
    height: 2,
    borderRadius: 1,
    marginVertical: 2,
    backgroundColor: darkGreen,
  },

  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 12,
  },

  brandText: {
    marginLeft: 6,
    fontSize: 18,
    fontWeight: '600',
    color: darkGreen,
  },

  menuCard: {
    marginTop: 12,
    padding: 8,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    shadowColor: darkGreen,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: {width: 0, height: 4},
    elevation: 3,
  },

  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: 8,
    borderRadius: 14,
  },

  menuItemCurrent: {
    backgroundColor: 'rgba(46, 125, 50, 0.08)',
  },

  menuItemPressed: {
    backgroundColor: 'rgba(46, 125, 50, 0.14)',
  },

  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e3efdf',
  },

  iconBoxCurrent: {
    backgroundColor: green,
  },

  menuText: {
    marginLeft: 12,
    fontSize: 16,
    color: darkGreen,
  },

  menuTextCurrent: {
    fontWeight: '600',
  },
});
