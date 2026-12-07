import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radii, shadows, sizes, type } from '../../theme';

const tabIcons = {
  home: '⌂',
  estatisticas: '▥',
  decks_buscar: '⌕',
  adicionar: '+',
  perfil: '♙',
};

/** "Adicionar" é a ação primária: ganha o orbe dourado do guia de estilo. */
const PRIMARY_TAB = 'adicionar';

export default function GroupLayout() {
  const { t } = useTranslation();
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bgDeep },
        tabBarActiveTintColor: colors.gold,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabLabel,
        tabBarItemStyle: styles.tabItem,
        tabBarIcon: ({ color, focused }) => (
          <TabIcon
            color={color}
            focused={focused}
            symbol={tabIcons[route.name]}
            primary={route.name === PRIMARY_TAB}
          />
        ),
      })}
    >
      <Tabs.Screen name="home" options={{ title: t('inicio') }} />
      <Tabs.Screen name="decks_buscar" options={{ title: t('decks_buscar') }} />
      <Tabs.Screen name="adicionar" options={{ title: t('adicionar') }} />
      <Tabs.Screen name="estatisticas" options={{ title: t('estatisticas') }} />
      <Tabs.Screen name="perfil" options={{ title: t('perfil') }} />
    </Tabs>
  );
}

function TabIcon({ color, focused, symbol, primary }) {
  if (primary) {
    return (
      <View style={styles.orb}>
        <Text style={styles.orbIcon}>{symbol}</Text>
      </View>
    );
  }

  return (
    <Text style={[styles.icon, { color, fontSize: focused ? 24 : 22 }]}>{symbol}</Text>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    height: sizes.tabBar,
    paddingTop: 8,
    paddingBottom: 12,
    backgroundColor: colors.glassNav,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    ...shadows.elevated,
  },
  tabItem: { paddingTop: 2 },
  tabLabel: { ...type.labelSm, marginTop: 2 },
  icon: { lineHeight: 26 },
  orb: {
    width: 42,
    height: 42,
    borderRadius: radii.pill,
    marginTop: -10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.gold,
    ...shadows.gold,
  },
  orbIcon: {
    color: colors.textOnLight,
    fontSize: 26,
    lineHeight: 29,
    fontFamily: fonts.bodyBold,
  },
});
