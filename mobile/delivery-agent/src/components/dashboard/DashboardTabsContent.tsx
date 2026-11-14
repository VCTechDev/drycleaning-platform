import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatTaskListHeading } from '../../services/dashboardState';
import {
  formatTaskLocation,
  getTaskStatusLabel,
  getTaskTitle,
} from '../../services/logistics';
import type { StoredUserData } from '../../services/storage';
import type { DeliveryAgentAvailability, DeliveryTask } from '../../types/logistics';
import {
  CheckCircleIcon,
  ClipboardEmptyIcon,
  DeliveryTruckBoxIcon,
  PinIcon,
} from './DashboardIcons';

function ReadOnlyTaskRow({ task }: { task: DeliveryTask }) {
  const isCompleted = task.status === 'completed';
  const isInProgress = task.status === 'in_progress';

  return (
    <View style={styles.taskRowCard}>
      <View style={styles.taskRowTop}>
        <View style={[styles.taskIconBox, isCompleted && styles.taskIconBoxSuccess]}>
          {isCompleted ? (
            <CheckCircleIcon color="#16A34A" />
          ) : (
            <DeliveryTruckBoxIcon color="#2563EB" />
          )}
        </View>

        <View style={styles.taskMetaCol}>
          <View style={styles.taskTitleRow}>
            <Text style={styles.taskTitle} numberOfLines={1}>
              {getTaskTitle(task.task_type)}
            </Text>
            <View style={styles.orderBadge}>
              <Text style={styles.orderBadgeText}>{task.order_number}</Text>
            </View>
          </View>

          <View style={styles.locationRow}>
            <PinIcon color="#64748B" />
            <Text style={styles.locationText} numberOfLines={1}>
              {formatTaskLocation(task)}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.statusRow}>
        <View
          style={[
            styles.statusPill,
            isCompleted
              ? styles.statusPillSuccess
              : isInProgress
              ? styles.statusPillProgress
              : styles.statusPillAssigned,
          ]}>
          <Text
            style={[
              styles.statusPillText,
              isCompleted
                ? styles.statusPillTextSuccess
                : isInProgress
                ? styles.statusPillTextProgress
                : styles.statusPillTextAssigned,
            ]}>
            {getTaskStatusLabel(task.status)}
          </Text>
        </View>
      </View>
    </View>
  );
}

interface PaginatedTabProps {
  totalCount: number;
  hasMore: boolean;
  isLoadingMore?: boolean;
  loadMoreError?: string | null;
  refreshErrorBanner?: ReactNode;
  onLoadMore?: () => void;
}

function PaginationFooter({
  hasMore,
  isLoadingMore = false,
  loadMoreError = null,
  onLoadMore,
}: {
  hasMore: boolean;
  isLoadingMore?: boolean;
  loadMoreError?: string | null;
  onLoadMore?: () => void;
}) {
  if (!hasMore && !loadMoreError) return null;

  return (
    <View style={styles.paginationFooter}>
      {loadMoreError ? (
        <Text style={styles.loadMoreErrorText} accessibilityLiveRegion="polite">
          {loadMoreError}
        </Text>
      ) : null}

      {hasMore && onLoadMore ? (
        <Pressable
          onPress={onLoadMore}
          disabled={isLoadingMore}
          accessibilityRole="button"
          accessibilityLabel="Load more tasks"
          style={({ pressed }) => [
            styles.loadMoreButton,
            pressed && !isLoadingMore && styles.loadMoreButtonPressed,
            isLoadingMore && styles.loadMoreButtonDisabled,
          ]}>
          {isLoadingMore ? (
            <ActivityIndicator size="small" color="#2563EB" />
          ) : null}
          <Text style={styles.loadMoreButtonText}>
            {isLoadingMore ? 'Loading more...' : loadMoreError ? 'Retry Load More' : 'Load More'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function TasksTabView({
  tasks,
  totalCount,
  hasMore,
  isLoadingMore = false,
  loadMoreError = null,
  refreshErrorBanner = null,
  onLoadMore,
}: PaginatedTabProps & { tasks: DeliveryTask[] }) {
  if (tasks.length === 0 && totalCount === 0) {
    return (
      <View style={styles.listContainer}>
        {refreshErrorBanner}
        <View style={styles.centeredEmptyCardNoMargin}>
          <ClipboardEmptyIcon />
          <Text style={styles.emptyHeading}>{"You don't have any assigned tasks."}</Text>
          <Text style={styles.emptySubtext}>
            When a task is assigned to you, it will appear here.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.listContainer}>
      {refreshErrorBanner}
      <Text style={styles.sectionTitle}>
        {formatTaskListHeading('Assigned & Active Tasks', tasks.length, totalCount)}
      </Text>
      {tasks.map((task) => (
        <ReadOnlyTaskRow key={task.id} task={task} />
      ))}
      <PaginationFooter
        hasMore={hasMore}
        isLoadingMore={isLoadingMore}
        loadMoreError={loadMoreError}
        onLoadMore={onLoadMore}
      />
    </View>
  );
}

export function HistoryTabView({
  completedTasks,
  refreshErrorBanner = null,
}: {
  completedTasks: DeliveryTask[];
  refreshErrorBanner?: ReactNode;
}) {
  if (completedTasks.length === 0) {
    return (
      <View style={styles.listContainer}>
        {refreshErrorBanner}
        <View style={styles.centeredEmptyCardNoMargin}>
          <ClipboardEmptyIcon />
          <Text style={styles.emptyHeading}>No Completed Tasks Yet</Text>
          <Text style={styles.emptySubtext}>
            Your completed pickup and delivery tasks will appear here.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.listContainer}>
      {refreshErrorBanner}
      <Text style={styles.sectionTitle}>
        {`Completed Tasks (${completedTasks.length})`}
      </Text>
      {completedTasks.map((task) => (
        <ReadOnlyTaskRow key={task.id} task={task} />
      ))}
    </View>
  );
}

interface ProfileTabViewProps {
  user: StoredUserData;
  availability: DeliveryAgentAvailability | null;
  isLoggingOut: boolean;
  refreshErrorBanner?: ReactNode;
  onSignOut: () => void;
}

export function ProfileTabView({
  user,
  availability,
  isLoggingOut,
  refreshErrorBanner = null,
  onSignOut,
}: ProfileTabViewProps) {
  const formatTimeShort = (rawTime: string) => {
    const parts = rawTime.split(':');
    return parts.length >= 2 ? `${parts[0]}:${parts[1]}` : rawTime;
  };

  const shiftLabel =
    availability?.shift_starts_at && availability?.shift_ends_at
      ? `${formatTimeShort(availability.shift_starts_at)} - ${formatTimeShort(availability.shift_ends_at)}`
      : null;

  return (
    <View style={styles.listContainer}>
      {refreshErrorBanner}
      <View style={styles.profileCard}>
        <Text style={styles.profileTitle}>Account Information</Text>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Agent ID</Text>
          <Text style={styles.infoValue}>{user.agent_id || availability?.public_agent_id || '—'}</Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Username</Text>
          <Text style={styles.infoValue}>{user.username}</Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Registered Email</Text>
          <Text style={styles.infoValue}>{user.email}</Text>
        </View>

        {shiftLabel ? (
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Shift Window</Text>
            <Text style={styles.infoValue}>{shiftLabel}</Text>
          </View>
        ) : null}

        <View style={styles.infoRowLast}>
          <Text style={styles.infoLabel}>Role</Text>
          <View style={styles.rolePill}>
            <Text style={styles.rolePillText}>Delivery Agent</Text>
          </View>
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.logoutButton,
            pressed && styles.logoutButtonPressed,
            isLoggingOut && styles.logoutButtonDisabled,
          ]}
          onPress={onSignOut}
          disabled={isLoggingOut}
          accessibilityRole="button"
          accessibilityLabel="Sign out of delivery agent account">
          {isLoggingOut ? (
            <ActivityIndicator color="#FFFFFF" size="small" style={{ marginRight: 8 }} />
          ) : null}
          <Text style={styles.logoutButtonText}>
            {isLoggingOut ? 'Signing out...' : 'Sign Out'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  listContainer: {
    paddingHorizontal: 16,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 2,
    includeFontPadding: false,
  },
  taskRowCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8EEF7',
    padding: 14,
    gap: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  taskRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  taskIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskIconBoxSuccess: {
    backgroundColor: '#DCFCE7',
  },
  taskMetaCol: {
    flex: 1,
    gap: 4,
  },
  taskTitleRow: {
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
  locationRow: {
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
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  statusPill: {
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  statusPillProgress: {
    backgroundColor: '#DBEAFE',
  },
  statusPillAssigned: {
    backgroundColor: '#E0E7FF',
  },
  statusPillSuccess: {
    backgroundColor: '#DCFCE7',
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
    includeFontPadding: false,
  },
  statusPillTextProgress: {
    color: '#1D4ED8',
  },
  statusPillTextAssigned: {
    color: '#4338CA',
  },
  statusPillTextSuccess: {
    color: '#15803D',
  },
  centeredEmptyCard: {
    marginHorizontal: 16,
    marginTop: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E8EEF7',
    paddingHorizontal: 24,
    paddingVertical: 34,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  emptyHeading: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
    marginTop: 14,
    includeFontPadding: false,
  },
  emptySubtext: {
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    includeFontPadding: false,
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E8EEF7',
    padding: 18,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  profileTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 14,
    includeFontPadding: false,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 12,
  },
  infoRowLast: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
    marginBottom: 20,
  },
  infoLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    includeFontPadding: false,
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'right',
    flexShrink: 1,
    includeFontPadding: false,
  },
  rolePill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  rolePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
    includeFontPadding: false,
  },
  logoutButton: {
    flexDirection: 'row',
    backgroundColor: '#DC2626',
    borderRadius: 10,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutButtonPressed: {
    backgroundColor: '#B91C1C',
  },
  logoutButtonDisabled: {
    opacity: 0.65,
  },
  logoutButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    includeFontPadding: false,
  },
  centeredEmptyCardNoMargin: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E8EEF7',
    paddingHorizontal: 24,
    paddingVertical: 34,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  paginationFooter: {
    marginTop: 4,
    gap: 8,
    alignItems: 'center',
  },
  loadMoreErrorText: {
    fontSize: 12,
    lineHeight: 16,
    color: '#DC2626',
    textAlign: 'center',
    includeFontPadding: false,
  },
  loadMoreButton: {
    width: '100%',
    height: 42,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadMoreButtonPressed: {
    backgroundColor: '#EFF6FF',
  },
  loadMoreButtonDisabled: {
    opacity: 0.65,
  },
  loadMoreButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2563EB',
    includeFontPadding: false,
  },
});

