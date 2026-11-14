import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BellIcon } from './DashboardIcons';

interface DashboardHeaderProps {
  title?: string;
  subtitle?: string;
  hasUnreadNotifications?: boolean;
  onPressNotifications?: () => void;
}

export function DashboardHeader({
  title = 'VeeCleen',
  subtitle = 'Delivery Agent',
  hasUnreadNotifications = false,
  onPressNotifications,
}: DashboardHeaderProps) {
  return (
    <View style={styles.container}>
      <View style={styles.brandBlock}>
        <Text style={styles.brandTitle}>{title}</Text>
        <Text style={styles.brandSubtitle}>{subtitle}</Text>
      </View>

      {onPressNotifications ? (
        <Pressable
          onPress={onPressNotifications}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          style={({ pressed }) => [styles.bellButton, pressed && styles.bellButtonPressed]}>
          <BellIcon color="#1E293B" hasAlert={hasUnreadNotifications} />
        </Pressable>
      ) : (
        <View style={styles.bellButton} accessible={false}>
          <BellIcon color="#1E293B" hasAlert={false} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
  },
  brandBlock: {
    flexDirection: 'column',
  },
  brandTitle: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '800',
    color: '#2563EB',
    letterSpacing: -0.4,
    includeFontPadding: false,
  },
  brandSubtitle: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
    color: '#0F172A',
    marginTop: 1,
    includeFontPadding: false,
  },
  bellButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellButtonPressed: {
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
  },
});

