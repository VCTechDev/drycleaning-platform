import type {
  AvailabilityUpdateResponse,
  DeliveryAgentAvailability,
  DeliveryTask,
  PaginatedResponse,
  PaginatedTaskListState,
} from '../types/logistics';

export type AppLifecycleState = 'active' | 'background' | 'inactive' | 'unknown' | 'extension';

export interface DashboardErrorInfo {
  isNetworkError: boolean;
  message: string;
}

export interface AvailabilityTransitionSnapshot {
  availability: DeliveryAgentAvailability;
}

export interface SnapshotRequestToken {
  snapshotSeq: number;
  availabilityEpoch: number;
}

export interface TasksPaginationToken {
  tasksListEpoch: number;
  tasksPaginationSeq: number;
}

export function isSameLocalDay(isoTimestamp: string | null, referenceDate = new Date()): boolean {
  if (!isoTimestamp) return false;
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) return false;

  return (
    parsed.getFullYear() === referenceDate.getFullYear() &&
    parsed.getMonth() === referenceDate.getMonth() &&
    parsed.getDate() === referenceDate.getDate()
  );
}

export function mergeUniqueTasksById(
  existing: DeliveryTask[],
  incoming: DeliveryTask[]
): DeliveryTask[] {
  const seenIds = new Set<number>(existing.map((item) => item.id));
  const appended: DeliveryTask[] = [];

  for (const task of incoming) {
    if (!seenIds.has(task.id)) {
      seenIds.add(task.id);
      appended.push(task);
    }
  }

  return appended.length === 0 ? existing : [...existing, ...appended];
}

export function parseNextPageNumber(nextUrl: string | null): number | null {
  if (!nextUrl || typeof nextUrl !== 'string') return null;
  const match = nextUrl.match(/[?&]page=(\d+)(?:&|#|$)/);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 1 ? parsed : null;
}

export function selectCurrentTask(
  inProgressTasks: DeliveryTask[],
  assignedTasks: DeliveryTask[]
): DeliveryTask | null {
  return inProgressTasks[0] ?? assignedTasks[0] ?? null;
}

export function countTasksCompletedOnDate(
  tasks: DeliveryTask[],
  referenceDate = new Date()
): number {
  const seenIds = new Set<number>();
  let total = 0;

  for (const task of tasks) {
    if (seenIds.has(task.id)) continue;
    seenIds.add(task.id);
    if (isSameLocalDay(task.completed_at, referenceDate)) {
      total += 1;
    }
  }

  return total;
}

const MAX_CONSECUTIVE_DUPLICATE_PAGES = 3;

/**
 * Traverses all `next` pages of completed tasks without an arbitrary page limit.
 * Continues past isolated shifted pages that yield no new IDs (under offset pagination),
 * while guarding against infinite loops via visited-page tracking, empty pages,
 * and a multi-page duplicate threshold. Any page error rejects the entire operation.
 */
export async function collectCompletedTasksAcrossPages(
  fetchPage: (page: number) => Promise<PaginatedResponse<DeliveryTask>>
): Promise<PaginatedTaskListState> {
  const page1 = await fetchPage(1);
  let collected = mergeUniqueTasksById([], page1.results);
  const visitedPages = new Set<number>([1]);
  let consecutiveDuplicatePages = 0;

  let nextPage = parseNextPageNumber(page1.next);

  while (nextPage !== null && !visitedPages.has(nextPage)) {
    visitedPages.add(nextPage);
    const pageData = await fetchPage(nextPage);
    if (pageData.results.length === 0) {
      break;
    }

    const beforeCount = collected.length;
    collected = mergeUniqueTasksById(collected, pageData.results);
    if (collected.length === beforeCount) {
      consecutiveDuplicatePages += 1;
      if (consecutiveDuplicatePages >= MAX_CONSECUTIVE_DUPLICATE_PAGES) {
        break;
      }
    } else {
      consecutiveDuplicatePages = 0;
    }

    nextPage = parseNextPageNumber(pageData.next);
  }

  return {
    items: collected,
    totalCount: page1.count,
    nextPage: null,
  };
}

export function computeCombinedTasksSummary(
  inProgress: PaginatedTaskListState,
  assigned: PaginatedTaskListState
): { items: DeliveryTask[]; totalCount: number; hasMore: boolean } {
  const items = mergeUniqueTasksById(inProgress.items, assigned.items);
  const hasMore = inProgress.nextPage !== null || assigned.nextPage !== null;

  if (!hasMore) {
    return {
      items,
      totalCount: items.length,
      hasMore: false,
    };
  }

  const inProgressIds = new Set<number>(inProgress.items.map((t) => t.id));
  let overlapCount = 0;
  for (const task of assigned.items) {
    if (inProgressIds.has(task.id)) {
      overlapCount += 1;
    }
  }

  const adjustedTotal = Math.max(
    items.length,
    inProgress.totalCount + assigned.totalCount - overlapCount
  );

  return {
    items,
    totalCount: adjustedTotal,
    hasMore: true,
  };
}

export function appendLoadedTasksStable(
  currentVisibleItems: DeliveryTask[],
  newlyFetchedItems: DeliveryTask[]
): DeliveryTask[] {
  return mergeUniqueTasksById(currentVisibleItems, newlyFetchedItems);
}

export function formatTaskListHeading(
  baseTitle: string,
  loadedCount: number,
  totalCount: number
): string {
  if (loadedCount < totalCount) {
    return `${baseTitle} (Showing ${loadedCount} of ${totalCount})`;
  }
  return `${baseTitle} (${loadedCount})`;
}

export function applyConfirmedAvailability<T extends AvailabilityTransitionSnapshot>(
  previous: T | null,
  updated: AvailabilityUpdateResponse
): T | null {
  if (!previous) return previous;
  return {
    ...previous,
    availability: {
      ...previous.availability,
      is_online: updated.is_online,
      is_active: updated.is_active,
    },
  };
}

export function shouldRefreshDashboardAfterAvailabilityChange(isOnline: boolean): boolean {
  return isOnline;
}

export function mergeSnapshotRespectingAvailabilityEpoch<T extends AvailabilityTransitionSnapshot>(
  previous: T | null,
  incoming: T,
  availabilityMutatedSinceStart: boolean
): T {
  if (availabilityMutatedSinceStart && previous) {
    return {
      ...incoming,
      availability: previous.availability,
    };
  }
  return incoming;
}

/**
 * Multi-channel request sequencer coordinating snapshot fetches, confirmed
 * availability mutations, and task list pagination without locking unrelated operations.
 */
export function createDashboardSequencer() {
  let snapshotSeq = 0;
  let availabilityEpoch = 0;
  let tasksListEpoch = 0;
  let tasksPaginationSeq = 0;

  let isTogglingAvailability = false;
  let isLoadingMoreTasks = false;

  return {
    beginSnapshot(): SnapshotRequestToken {
      snapshotSeq += 1;
      return {
        snapshotSeq,
        availabilityEpoch,
      };
    },
    isLatestSnapshot(token: SnapshotRequestToken): boolean {
      return token.snapshotSeq === snapshotSeq;
    },
    wasAvailabilityConfirmedAfter(token: SnapshotRequestToken): boolean {
      return token.availabilityEpoch !== availabilityEpoch;
    },
    markSnapshotCommitted(): void {
      tasksListEpoch += 1;
      tasksPaginationSeq += 1;
      isLoadingMoreTasks = false;
    },

    beginAvailabilityToggle(): boolean {
      if (isTogglingAvailability) return false;
      isTogglingAvailability = true;
      return true;
    },
    confirmAvailabilityMutation(): number {
      availabilityEpoch += 1;
      return availabilityEpoch;
    },
    finishAvailabilityToggle(): void {
      isTogglingAvailability = false;
    },

    beginTasksLoadMore(): TasksPaginationToken | null {
      if (isLoadingMoreTasks) return null;
      isLoadingMoreTasks = true;
      tasksPaginationSeq += 1;
      return {
        tasksListEpoch,
        tasksPaginationSeq,
      };
    },
    isLatestTasksLoadMore(token: TasksPaginationToken): boolean {
      return (
        token.tasksListEpoch === tasksListEpoch &&
        token.tasksPaginationSeq === tasksPaginationSeq
      );
    },
    finishTasksLoadMore(): void {
      isLoadingMoreTasks = false;
    },
  };
}

export function evaluateAppStateGreeting(params: {
  nextAppState: AppLifecycleState;
  wasBackgrounded: boolean;
  isOnline: boolean;
  currentShowGreeting: boolean;
}): { nextWasBackgrounded: boolean; nextShowGreeting: boolean } {
  const { nextAppState, wasBackgrounded, isOnline, currentShowGreeting } = params;

  if (nextAppState === 'background') {
    return {
      nextWasBackgrounded: true,
      nextShowGreeting: currentShowGreeting,
    };
  }

  if (nextAppState === 'active' && wasBackgrounded) {
    return {
      nextWasBackgrounded: false,
      nextShowGreeting: !isOnline,
    };
  }

  return {
    nextWasBackgrounded: wasBackgrounded,
    nextShowGreeting: currentShowGreeting,
  };
}
