import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { DashboardMetrics } from '../../types/logistics';
import {
  BoltIcon,
  CheckCircleIcon,
  ClipboardCheckIcon,
  HourglassIcon,
} from './DashboardIcons';

interface MetricCardItemProps {
  icon: ReactNode;
  iconBgColor: string;
  value: number | null;
  label: string;
}

function MetricCardItem({ icon, iconBgColor, value, label }: MetricCardItemProps) {
  const isUnavailable = value === null;

  return (
    <View
      style={styles.card}
      accessibilityLabel={
        isUnavailable ? `${label.replace('\n', ' ')}: unavailable` : `${label.replace('\n', ' ')}: ${value}`
      }>
      <View style={[styles.iconBox, { backgroundColor: iconBgColor }]}>{icon}</View>
      <View style={styles.textCol}>
        <Text style={[styles.valueText, isUnavailable && styles.valueTextUnavailable]}>
          {isUnavailable ? '—' : value}
        </Text>
        <Text style={styles.labelText} numberOfLines={2}>
          {label}
        </Text>
      </View>
    </View>
  );
}

interface MetricCardsGridProps {
  metrics: DashboardMetrics;
}

export function MetricCardsGrid({ metrics }: MetricCardsGridProps) {
  return (
    <View style={styles.grid}>
      <View style={styles.row}>
        <MetricCardItem
          icon={<ClipboardCheckIcon color="#2563EB" />}
          iconBgColor="#EFF6FF"
          value={metrics.assigned}
          label="Assigned"
        />
        <MetricCardItem
          icon={<BoltIcon color="#EAB308" />}
          iconBgColor="#FEF9C3"
          value={metrics.inProgress}
          label="In Progress"
        />
      </View>

      <View style={styles.row}>
        <MetricCardItem
          icon={<CheckCircleIcon color="#22C55E" />}
          iconBgColor="#DCFCE7"
          value={metrics.completedToday}
          label={'Completed\nToday'}
        />
        <MetricCardItem
          icon={<HourglassIcon color="#EA580C" />}
          iconBgColor="#FFEDD5"
          value={metrics.pendingOffers}
          label={'Pending\nOffers'}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  card: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8EEF7',
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
  valueText: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700',
    color: '#0F172A',
    includeFontPadding: false,
  },
  valueTextUnavailable: {
    color: '#94A3B8',
  },
  labelText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '500',
    color: '#475569',
    marginTop: 2,
    includeFontPadding: false,
  },
});

