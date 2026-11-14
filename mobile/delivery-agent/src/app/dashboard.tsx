import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  type AppStateStatus,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AvailabilityCard } from '../components/dashboard/AvailabilityCard';
import { CurrentTaskCard } from '../components/dashboard/CurrentTaskCard';
import { DashboardBottomNav } from '../components/dashboard/DashboardBottomNav';
import {
  DashboardErrorState,
  RefreshErrorBanner,
} from '../components/dashboard/DashboardErrorState';
import { DashboardHeader } from '../components/dashboard/DashboardHeader';
import { DashboardSkeleton } from '../components/dashboard/DashboardSkeleton';
import {
  HistoryTabView,
  ProfileTabView,
  TasksTabView,
} from '../components/dashboard/DashboardTabsContent';
import { MetricCardsGrid } from '../components/dashboard/MetricCardsGrid';
import { OfflineGreetingView } from '../components/dashboard/OfflineGreetingView';
import { PendingOffersSection } from '../components/dashboard/PendingOffersSection';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../services/api';
import {
  appendLoadedTasksStable,
  applyConfirmedAvailability,
  computeCombinedTasksSummary,
  createDashboardSequencer,
  type DashboardErrorInfo,
  evaluateAppStateGreeting,
  mergeSnapshotRespectingAvailabilityEpoch,
  mergeUniqueTasksById,
  parseNextPageNumber,
  shouldRefreshDashboardAfterAvailabilityChange,
} from '../services/dashboardState';
import {
  type DashboardSnapshot,
  fetchDashboardSnapshot,
  fetchDeliveryAgentTasks,
  updateDeliveryAgentAvailability,
} from '../services/logistics';
import type { DashboardTab, PendingOfferItem } from '../types/logistics';

const EMPTY_PENDING_OFFERS: PendingOfferItem[] = [];

function mapDashboardError(error: unknown): DashboardErrorInfo {
  if (error instanceof ApiError) {
    return {
      isNetworkError: error.status === 0,
      message: error.message,
    };
  }
  return {
    isNetworkError: false,
    message: 'Unable to load dashboard right now. Please try again.',
  };
}

export default function DashboardScreen() {
  const { user, isAuthenticated, isLoading: isAuthLoading, logout } = useAuth();

  const [activeTab, setActiveTab] = useState<DashboardTab>('home');
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isRetrying, setIsRetrying] = useState<boolean>(false);
  const [errorState, setErrorState] = useState<DashboardErrorInfo | null>(null);

  const [isUpdatingAvailability, setIsUpdatingAvailability] = useState<boolean>(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [showWelcomeGreeting, setShowWelcomeGreeting] = useState<boolean>(false);

  const [isLoadingMoreTasks, setIsLoadingMoreTasks] = useState<boolean>(false);
  const [tasksLoadMoreError, setTasksLoadMoreError] = useState<string | null>(null);

  const [isLoggingOut, setIsLoggingOut] = useState<boolean>(false);

  const [sequencer] = useState(() => createDashboardSequencer());
  const isRefreshingRef = useRef<boolean>(false);
  const isRetryingRef = useRef<boolean>(false);
  const wasBackgroundedRef = useRef<boolean>(false);
  const isOnlineRef = useRef<boolean>(false);
  const showWelcomeGreetingRef = useRef<boolean>(false);

  useEffect(() => {
    isOnlineRef.current = snapshot?.availability.is_online ?? false;
  }, [snapshot?.availability.is_online]);

  useEffect(() => {
    showWelcomeGreetingRef.current = showWelcomeGreeting;
  }, [showWelcomeGreeting]);

  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      router.replace('/');
    }
  }, [isAuthenticated, isAuthLoading]);

  // Show contextual "Welcome Back!" greeting only after genuine background -> active return while offline
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const outcome = evaluateAppStateTransitionHelper(
        nextState,
        wasBackgroundedRef.current,
        isOnlineRef.current,
        showWelcomeGreetingRef.current
      );
      wasBackgroundedRef.current = outcome.nextWasBackgrounded;
      if (outcome.nextShowGreeting !== showWelcomeGreetingRef.current) {
        showWelcomeGreetingRef.current = outcome.nextShowGreeting;
        setShowWelcomeGreeting(outcome.nextShowGreeting);
      }
    });

    return () => subscription.remove();
  }, []);

  const commitSnapshotIfLatest = useCallback(
    (
      token: ReturnType<typeof sequencer.beginSnapshot>,
      nextSnapshot: DashboardSnapshot
    ): boolean => {
      if (!sequencer.isLatestSnapshot(token)) {
        return false;
      }

      const availabilityMutated = sequencer.wasAvailabilityConfirmedAfter(token);
      setSnapshot((prev) =>
        mergeSnapshotRespectingAvailabilityEpoch(prev, nextSnapshot, availabilityMutated)
      );
      if (!availabilityMutated) {
        isOnlineRef.current = nextSnapshot.availability.is_online;
        setAvailabilityError(null);
      }
      sequencer.markSnapshotCommitted();
      setErrorState(null);
      setIsLoadingMoreTasks(false);
      setTasksLoadMoreError(null);
      return true;
    },
    [sequencer]
  );

  const executeSequencedSnapshot = useCallback(async () => {
    const token = sequencer.beginSnapshot();
    try {
      const nextSnapshot = await fetchDashboardSnapshot();
      commitSnapshotIfLatest(token, nextSnapshot);
    } catch (error) {
      if (sequencer.isLatestSnapshot(token)) {
        setErrorState(mapDashboardError(error));
      }
    }
  }, [commitSnapshotIfLatest, sequencer]);

  // Initial dashboard data fetch after authentication resolves
  useEffect(() => {
    if (isAuthLoading || !isAuthenticated) return;
    let isCancelled = false;
    const token = sequencer.beginSnapshot();

    async function loadInitialSnapshot() {
      try {
        const nextSnapshot = await fetchDashboardSnapshot();
        if (!isCancelled) {
          commitSnapshotIfLatest(token, nextSnapshot);
        }
      } catch (error) {
        if (!isCancelled && sequencer.isLatestSnapshot(token)) {
          setErrorState(mapDashboardError(error));
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingData(false);
        }
      }
    }

    loadInitialSnapshot();
    return () => {
      isCancelled = true;
    };
  }, [isAuthLoading, isAuthenticated, commitSnapshotIfLatest, sequencer]);

  const handleRefresh = useCallback(async () => {
    if (isRefreshingRef.current) return;
    isRefreshingRef.current = true;
    setIsRefreshing(true);
    try {
      await executeSequencedSnapshot();
    } finally {
      isRefreshingRef.current = false;
      setIsRefreshing(false);
    }
  }, [executeSequencedSnapshot]);

  const handleRetry = useCallback(async () => {
    if (isRetryingRef.current) return;
    isRetryingRef.current = true;
    setIsRetrying(true);
    try {
      await executeSequencedSnapshot();
    } finally {
      isRetryingRef.current = false;
      setIsRetrying(false);
    }
  }, [executeSequencedSnapshot]);

  const handleToggleAvailability = useCallback(
    async (nextOnline: boolean) => {
      if (!sequencer.beginAvailabilityToggle()) return;
      setIsUpdatingAvailability(true);

      try {
        const updated = await updateDeliveryAgentAvailability(nextOnline);
        sequencer.confirmAvailabilityMutation();
        isOnlineRef.current = updated.is_online;
        showWelcomeGreetingRef.current = false;
        setShowWelcomeGreeting(false);
        setAvailabilityError(null);

        setSnapshot((prev) => applyConfirmedAvailability(prev, updated));

        // Only refresh tasks & counts when transitioning Online; preserve cached tasks when going Offline
        if (shouldRefreshDashboardAfterAvailabilityChange(updated.is_online)) {
          await executeSequencedSnapshot();
        }
      } catch (error) {
        const mapped = mapDashboardError(error);
        setAvailabilityError(mapped.message);
      } finally {
        sequencer.finishAvailabilityToggle();
        setIsUpdatingAvailability(false);
      }
    },
    [executeSequencedSnapshot, sequencer]
  );

  const handleLoadMoreTasks = useCallback(async () => {
    if (!snapshot) return;
    const { inProgress, assigned } = snapshot;
    if (inProgress.nextPage === null && assigned.nextPage === null) return;

    const pageToken = sequencer.beginTasksLoadMore();
    if (!pageToken) return;

    setIsLoadingMoreTasks(true);
    setTasksLoadMoreError(null);

    try {
      const [nextInProgressRes, nextAssignedRes] = await Promise.all([
        inProgress.nextPage !== null
          ? fetchDeliveryAgentTasks({ status: 'in_progress', page: inProgress.nextPage })
          : Promise.resolve(null),
        assigned.nextPage !== null
          ? fetchDeliveryAgentTasks({ status: 'assigned', page: assigned.nextPage })
          : Promise.resolve(null),
      ]);

      if (!sequencer.isLatestTasksLoadMore(pageToken)) {
        return;
      }

      const newlyFetched = [
        ...(nextInProgressRes?.results ?? []),
        ...(nextAssignedRes?.results ?? []),
      ];

      setSnapshot((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          inProgress: nextInProgressRes
            ? {
                items: mergeUniqueTasksById(prev.inProgress.items, nextInProgressRes.results),
                totalCount: nextInProgressRes.count,
                nextPage: parseNextPageNumber(nextInProgressRes.next),
              }
            : prev.inProgress,
          assigned: nextAssignedRes
            ? {
                items: mergeUniqueTasksById(prev.assigned.items, nextAssignedRes.results),
                totalCount: nextAssignedRes.count,
                nextPage: parseNextPageNumber(nextAssignedRes.next),
              }
            : prev.assigned,
          tasksFeedItems: appendLoadedTasksStable(prev.tasksFeedItems, newlyFetched),
        };
      });
    } catch (error) {
      if (sequencer.isLatestTasksLoadMore(pageToken)) {
        setTasksLoadMoreError(mapDashboardError(error).message);
      }
    } finally {
      if (sequencer.isLatestTasksLoadMore(pageToken)) {
        sequencer.finishTasksLoadMore();
        setIsLoadingMoreTasks(false);
      }
    }
  }, [sequencer, snapshot]);

  const handleSignOut = useCallback(async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      router.replace('/');
    } finally {
      setIsLoggingOut(false);
    }
  }, [logout]);

  if (isAuthLoading || !user) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.sessionLoadingContainer}>
          <ActivityIndicator size="large" color="#2563EB" />
          <Text style={styles.sessionLoadingText}>Loading session...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const refreshBanner =
    errorState && snapshot ? (
      <RefreshErrorBanner
        isNetworkError={errorState.isNetworkError}
        message={errorState.message}
        isRetrying={isRetrying}
        onRetry={handleRetry}
      />
    ) : null;

  const renderHomeContent = () => {
    if (isLoadingData && !snapshot) {
      return <DashboardSkeleton />;
    }

    if (errorState && !snapshot) {
      return (
        <DashboardErrorState
          isNetworkError={errorState.isNetworkError}
          message={errorState.message}
          isRetrying={isRetrying}
          onRetry={handleRetry}
        />
      );
    }

    if (snapshot && !snapshot.availability.is_online) {
      return (
        <View style={styles.offlineWrapper}>
          {refreshBanner ? (
            <View style={styles.offlineBannerContainer}>{refreshBanner}</View>
          ) : null}
          <OfflineGreetingView
            showWelcomeGreeting={showWelcomeGreeting}
            isActive={snapshot.availability.is_active}
            isUpdating={isUpdatingAvailability}
            errorMessage={availabilityError}
            onGoOnline={() => handleToggleAvailability(true)}
          />
        </View>
      );
    }

    if (!snapshot) {
      return <DashboardSkeleton />;
    }

    return (
      <View style={styles.onlineBody}>
        {refreshBanner}

        <AvailabilityCard
          isOnline={snapshot.availability.is_online}
          isActive={snapshot.availability.is_active}
          isUpdating={isUpdatingAvailability}
          errorMessage={availabilityError}
          onToggle={handleToggleAvailability}
        />

        <MetricCardsGrid metrics={snapshot.metrics} />

        <CurrentTaskCard
          task={snapshot.currentTask}
          onViewDetails={() => setActiveTab('tasks')}
        />

        <PendingOffersSection
          offers={EMPTY_PENDING_OFFERS}
          isOfferFeedAvailable={false}
        />
      </View>
    );
  };

  const renderTabBody = () => {
    if (activeTab === 'home') {
      return renderHomeContent();
    }

    if (activeTab === 'tasks') {
      if (isLoadingData && !snapshot) return <DashboardSkeleton />;
      if (errorState && !snapshot) {
        return (
          <DashboardErrorState
            isNetworkError={errorState.isNetworkError}
            message={errorState.message}
            isRetrying={isRetrying}
            onRetry={handleRetry}
          />
        );
      }
      const tasksSummary = snapshot
        ? computeCombinedTasksSummary(snapshot.inProgress, snapshot.assigned)
        : { totalCount: 0, hasMore: false };
      const combinedTasks = snapshot ? snapshot.tasksFeedItems : [];

      return (
        <TasksTabView
          tasks={combinedTasks}
          totalCount={tasksSummary.totalCount}
          hasMore={tasksSummary.hasMore}
          isLoadingMore={isLoadingMoreTasks}
          loadMoreError={tasksLoadMoreError}
          refreshErrorBanner={refreshBanner}
          onLoadMore={handleLoadMoreTasks}
        />
      );
    }

    if (activeTab === 'history') {
      if (isLoadingData && !snapshot) return <DashboardSkeleton />;
      if (errorState && !snapshot) {
        return (
          <DashboardErrorState
            isNetworkError={errorState.isNetworkError}
            message={errorState.message}
            isRetrying={isRetrying}
            onRetry={handleRetry}
          />
        );
      }
      return (
        <HistoryTabView
          completedTasks={snapshot?.completed.items ?? []}
          refreshErrorBanner={refreshBanner}
        />
      );
    }

    return (
      <ProfileTabView
        user={user}
        availability={snapshot?.availability ?? null}
        isLoggingOut={isLoggingOut}
        refreshErrorBanner={refreshBanner}
        onSignOut={handleSignOut}
      />
    );
  };

  const isOfflineFullView =
    activeTab === 'home' &&
    !isLoadingData &&
    snapshot !== null &&
    !snapshot.availability.is_online;

  const isFullHeightState =
    isOfflineFullView ||
    (Boolean(errorState) &&
      !snapshot &&
      (activeTab === 'home' || activeTab === 'tasks' || activeTab === 'history'));

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.screenRoot}>
        <View style={styles.topWaveBackdrop} pointerEvents="none" />

        <View style={styles.maxWidthFrame}>
          <DashboardHeader />

          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={[
              styles.scrollContent,
              isFullHeightState && styles.scrollContentCentered,
            ]}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={handleRefresh}
                tintColor="#2563EB"
                colors={['#2563EB']}
              />
            }>
            {renderTabBody()}
          </ScrollView>
        </View>

        <DashboardBottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
      </View>
    </SafeAreaView>
  );
}

function evaluateAppStateTransitionHelper(
  nextAppState: AppStateStatus,
  wasBackgrounded: boolean,
  isOnline: boolean,
  currentShowGreeting: boolean
) {
  return evaluateAppStateGreeting({
    nextAppState,
    wasBackgrounded,
    isOnline,
    currentShowGreeting,
  });
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F8FF',
  },
  screenRoot: {
    flex: 1,
    backgroundColor: '#F5F8FF',
  },
  topWaveBackdrop: {
    position: 'absolute',
    top: -40,
    left: -30,
    right: -30,
    height: 240,
    borderBottomLeftRadius: 120,
    borderBottomRightRadius: 120,
    backgroundColor: '#EAF2FF',
  },
  maxWidthFrame: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  scrollContentCentered: {
    flexGrow: 1,
  },
  onlineBody: {
    paddingHorizontal: 16,
    gap: 14,
  },
  offlineWrapper: {
    flex: 1,
  },
  offlineBannerContainer: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  sessionLoadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sessionLoadingText: {
    marginTop: 12,
    fontSize: 13,
    color: '#64748B',
    includeFontPadding: false,
  },
});
