import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DashboardTab } from '../../types/logistics';
import {
  ClipboardCheckIcon,
  ClockIcon,
  HomeIcon,
  UserOutlineIcon,
} from './DashboardIcons';

interface DashboardBottomNavProps {
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
}

const NAV_ITEMS: { key: DashboardTab; label: string }[] = [
  { key: 'home', label: 'Home' },
  { key: 'tasks', label: 'Tasks' },
  { key: 'history', label: 'History' },
  { key: 'profile', label: 'Profile' },
];

export function DashboardBottomNav({ activeTab, onSelectTab }: DashboardBottomNavProps) {
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(insets.bottom, 8);

  return (
    <View style={[styles.container, { paddingBottom: bottomPadding }]}>
      {NAV_ITEMS.map((item) => {
        const isActive = activeTab === item.key;
        const color = isActive ? '#2563EB' : '#64748B';

        return (
          <Pressable
            key={item.key}
            onPress={() => onSelectTab(item.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={item.label}
            style={({ pressed }) => [styles.tabItem, pressed && styles.tabItemPressed]}>
            <View style={styles.iconSlot}>
              {item.key === 'home' ? <HomeIcon active={isActive} /> : null}
              {item.key === 'tasks' ? <ClipboardCheckIcon color={color} /> : null}
              {item.key === 'history' ? <ClockIcon color={color} size={20} /> : null}
              {item.key === 'profile' ? <UserOutlineIcon active={isActive} /> : null}
            </View>
            <Text style={[styles.label, isActive ? styles.labelActive : styles.labelInactive]}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 8,
    paddingHorizontal: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    borderRadius: 10,
  },
  tabItemPressed: {
    backgroundColor: '#F1F5F9',
  },
  iconSlot: {
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  label: {
    fontSize: 11,
    lineHeight: 14,
    includeFontPadding: false,
  },
  labelActive: {
    fontWeight: '700',
    color: '#2563EB',
  },
  labelInactive: {
    fontWeight: '500',
    color: '#64748B',
  },
});

