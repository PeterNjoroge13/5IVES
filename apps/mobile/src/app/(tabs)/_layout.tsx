import { Tabs } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DevPanel } from '../../features/dev/DevPanel';
import { PlayPanel } from '../../features/dev/PlayPanel';
import { env } from '../../lib/env';
import { useData } from '../../lib/data';
import { ids } from '../../lib/testIds';
import { columnWidth, FeedIcon, HomeIcon, PeopleIcon, space, TuneIcon, Txt, useColors } from '../../ui';

const TABS = {
  home: { label: 'Home', icon: HomeIcon, id: ids.tab.home },
  feed: { label: 'Feed', icon: FeedIcon, id: ids.tab.feed },
  friends: { label: 'Friends', icon: PeopleIcon, id: ids.tab.friends },
  settings: { label: 'Settings', icon: TuneIcon, id: ids.tab.settings },
} as const;

export default function TabLayout() {
  const c = useColors();
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}
        tabBar={({ state, navigateToTab }) => (
          <Bar
            active={state.routes[state.index]?.name ?? 'home'}
            go={(name) => {
              const route = state.routes.find((r) => r.name === name);
              if (route) navigateToTab(route.key);
            }}
          />
        )}
      >
        <Tabs.Screen name="home" />
        <Tabs.Screen name="feed" />
        <Tabs.Screen name="friends" />
        <Tabs.Screen name="settings" />
      </Tabs>
      {env.play ? <PlayPanel /> : <DevPanel />}
    </View>
  );
}

const Bar = ({ active, go }: { active: string; go: (name: string) => void }) => {
  const c = useColors();
  const edge = useSafeAreaInsets();
  const { requests } = useData();
  return (
    <View role="tablist" style={{ borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: c.line, backgroundColor: c.bg, paddingBottom: edge.bottom, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: columnWidth, flexDirection: 'row' }}>
        {(Object.keys(TABS) as (keyof typeof TABS)[]).map((name) => {
          const { label, icon: IconC, id } = TABS[name];
          const on = active === name;
          const waiting = name === 'friends' && requests.length > 0;
          return (
            <Pressable key={name} role="tab" aria-selected={on} accessibilityLabel={waiting ? `${label}, someone is waiting for your answer` : label} onPress={() => go(name)} testID={id} style={{ flex: 1, minHeight: 58, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: space.s }}>
              <View>
                <IconC color={on ? c.text : c.soft} />
                {waiting ? <View style={{ position: 'absolute', top: -2, right: -6, width: 10, height: 10, borderRadius: 5, backgroundColor: c.lamp, borderWidth: 1.5, borderColor: c.bg }} /> : null}
              </View>
              <Txt v={on ? 'smallStrong' : 'small'} c={on ? 'text' : 'soft'} maxFontSizeMultiplier={1.3}>{label}</Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};
