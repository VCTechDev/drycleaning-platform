import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  formatTaskLocation,
  getTaskStatusLabel,
  getTaskTitle,
} from '../../services/logistics';
import type { DeliveryTask } from '../../types/logistics';
import {
  ChevronRightIcon,
  ClipboardEmptyIcon,
  CubeIcon,
  DeliveryTruckBoxIcon,
  PinIcon,
} from './DashboardIcons';

interface CurrentTaskCardProps {
  task: DeliveryTask | null;
  distanceLabel?: string;
  onViewDetails?: (task: DeliveryTask) => void;
}

export function CurrentTaskCard({
  task,
  distanceLabel,
  onViewDetails,
}: CurrentTaskCardProps) {
  if (!task) {
    return (
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <CubeIcon color="#2563EB" />
          <Text style={styles.sectionTitle}>Current Task</Text>
        </View>

        <View style={styles.emptyInner}>
          <ClipboardEmptyIcon />
          <Text style={styles.emptyTitle}>No active tasks right now.</Text>
        </View>
      </View>
    );
  }

  const taskTitle = getTaskTitle(task.task_type);
  const locationText = formatTaskLocation(task);
  const locationWithDistance = distanceLabel ? `${locationText} \u2022 ${distanceLabel}` : locationText;
  const statusLabel = getTaskStatusLabel(task.status);
  const isInProgress = task.status === 'in_progress';

  return (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeader}>
        <CubeIcon color="#2563EB" />
        <Text style={styles.sectionTitle}>Current Task</Text>
      </View>

      <View style={styles.innerCard}>
        <View style={styles.topRow}>
          <View style={styles.taskIconContainer}>
            <DeliveryTruckBoxIcon color="#2563EB" />
          </View>

          <View style={styles.taskInfoCol}>
            <View style={styles.titleBadgeRow}>
              <Text style={styles.taskTitle} numberOfLines={1}>
                {taskTitle}
              </Text>
              <View style={styles.orderBadge}>
                <Text style={styles.orderBadgeText}>{task.order_number}</Text>
              </View>
            </View>

            <View style={styles.metaRow}>
              <View style={styles.locationRow}>
                <PinIcon color="#64748B" />
                <Text style={styles.locationText} numberOfLines={1}>
                  {locationWithDistance}
                </Text>
              </View>

              <View
                style={[
                  styles.statusBadge,
                  isInProgress ? styles.statusBadgeInProgress : styles.statusBadgeAssigned,
                ]}>
                <Text
                  style={[
                    styles.statusBadgeText,
                    isInProgress ? styles.statusBadgeTextInProgress : styles.statusBadgeTextAssigned,
                  ]}>
                  {statusLabel}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <Pressable
          onPress={() => onViewDetails?.(task)}
          accessibilityRole="button"
          accessibilityLabel={`View details for ${task.order_number}`}
          style={({ pressed }) => [styles.viewDetailsButton, pressed && styles.viewDetailsButtonPressed]}>
          <Text style={styles.viewDetailsButtonText}>View Details</Text>
          <ChevronRightIcon color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E8EEF7',
    padding: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: '#0F172A',
    includeFontPadding: false,
  },
  innerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E8EEF7',
    padding: 12,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  taskIconContainer: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskInfoCol: {
    flex: 1,
    gap: 6,
  },
  titleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  taskTitle: {
    flex: 1,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: '#0F172A',
    includeFontPadding: false,
  },
  orderBadge: {
    backgroundColor: '#EFF6FF',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  orderBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#1E40AF',
    includeFontPadding: false,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  locationRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    color: '#475569',
    includeFontPadding: false,
  },
  statusBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusBadgeInProgress: {
    backgroundColor: '#DBEAFE',
  },
  statusBadgeAssigned: {
    backgroundColor: '#E0E7FF',
  },
  statusBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    includeFontPadding: false,
  },
  statusBadgeTextInProgress: {
    color: '#1D4ED8',
  },
  statusBadgeTextAssigned: {
    color: '#4338CA',
  },
  viewDetailsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#2563EB',
    borderRadius: 10,
    height: 40,
  },
  viewDetailsButtonPressed: {
    backgroundColor: '#1D4ED8',
  },
  viewDetailsButtonText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  emptyInner: {
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 12,
  },
  emptyTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 10,
    includeFontPadding: false,
  },
  emptySubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    includeFontPadding: false,
  },
});

