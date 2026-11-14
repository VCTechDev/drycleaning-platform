import {
  collectCompletedTasksAcrossPages,
  computeCombinedTasksSummary,
  countTasksCompletedOnDate,
  mergeUniqueTasksById,
  parseNextPageNumber,
  selectCurrentTask,
} from './dashboardState';
import type {
  AvailabilityUpdateResponse,
  DashboardMetrics,
  DeliveryAgentAvailability,
  DeliveryTask,
  DeliveryTaskStatus,
  DeliveryTaskType,
  PaginatedResponse,
  PaginatedTaskListState,
} from '../types/logistics';

export interface FetchDeliveryTasksParams {
  status?: DeliveryTaskStatus;
  taskType?: DeliveryTaskType;
  scheduledDate?: string;
  page?: number;
}

export interface DashboardSnapshot {
  availability: DeliveryAgentAvailability;
  metrics: DashboardMetrics;
  currentTask: DeliveryTask | null;
  inProgress: PaginatedTaskListState;
  assigned: PaginatedTaskListState;
  tasksFeedItems: DeliveryTask[];
  completed: PaginatedTaskListState;
}

export type AuthenticatedRequestFn = (path: string, options?: RequestInit) => Promise<Response>;
export type ExtractErrorFn = (data: unknown, status: number) => string;
export type ApiErrorConstructor = new (
  message: string,
  status: number,
  code?: string,
  resendCooldownSeconds?: number,
  data?: unknown
) => Error;

export interface LogisticsClientDeps {
  requestFn: AuthenticatedRequestFn;
  extractErrorMessage: ExtractErrorFn;
  ApiErrorClass: ApiErrorConstructor;
}

export function createLogisticsClient({
  requestFn,
  extractErrorMessage,
  ApiErrorClass,
}: LogisticsClientDeps) {
  async function parseAuthenticatedJson<T>(path: string, options?: RequestInit): Promise<T> {
    const response = await requestFn(path, options);
    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const message = extractErrorMessage(data, response.status);
      const code =
        data && typeof data === 'object' && 'code' in data && typeof data.code === 'string'
          ? data.code
          : undefined;
      throw new ApiErrorClass(message, response.status, code, undefined, data);
    }

    return data as T;
  }

  async function fetchDeliveryAgentAvailability(): Promise<DeliveryAgentAvailability> {
    return await parseAuthenticatedJson<DeliveryAgentAvailability>('/delivery-agent/availability/');
  }

  async function updateDeliveryAgentAvailability(
    isOnline: boolean
  ): Promise<AvailabilityUpdateResponse> {
    return await parseAuthenticatedJson<AvailabilityUpdateResponse>(
      '/delivery-agent/availability/',
      {
        method: 'PATCH',
        body: JSON.stringify({ is_online: isOnline }),
      }
    );
  }

  async function fetchDeliveryAgentTasks(
    params: FetchDeliveryTasksParams = {}
  ): Promise<PaginatedResponse<DeliveryTask>> {
    const query = new URLSearchParams();
    if (params.status) query.set('status', params.status);
    if (params.taskType) query.set('task_type', params.taskType);
    if (params.scheduledDate) query.set('scheduled_date', params.scheduledDate);
    if (params.page && params.page > 1) query.set('page', String(params.page));

    const queryString = query.toString();
    const path = queryString
      ? `/delivery-agent/delivery-tasks/?${queryString}`
      : '/delivery-agent/delivery-tasks/';

    return await parseAuthenticatedJson<PaginatedResponse<DeliveryTask>>(path);
  }

  async function fetchDashboardSnapshot(referenceDate = new Date()): Promise<DashboardSnapshot> {
    const [availability, inProgressPage1, assignedPage1, completedState] = await Promise.all([
      fetchDeliveryAgentAvailability(),
      fetchDeliveryAgentTasks({ status: 'in_progress' }),
      fetchDeliveryAgentTasks({ status: 'assigned' }),
      collectCompletedTasksAcrossPages((page) =>
        fetchDeliveryAgentTasks({ status: 'completed', page })
      ),
    ]);

    const inProgressState: PaginatedTaskListState = {
      items: mergeUniqueTasksById([], inProgressPage1.results),
      totalCount: inProgressPage1.count,
      nextPage: parseNextPageNumber(inProgressPage1.next),
    };
    const assignedState: PaginatedTaskListState = {
      items: mergeUniqueTasksById([], assignedPage1.results),
      totalCount: assignedPage1.count,
      nextPage: parseNextPageNumber(assignedPage1.next),
    };
    const tasksSummary = computeCombinedTasksSummary(inProgressState, assignedState);
    const completedTodayCount = countTasksCompletedOnDate(completedState.items, referenceDate);

    return {
      availability,
      metrics: {
        assigned: assignedPage1.count,
        inProgress: inProgressPage1.count,
        completedToday: completedTodayCount,
        pendingOffers: null,
      },
      currentTask: selectCurrentTask(inProgressState.items, assignedState.items),
      inProgress: inProgressState,
      assigned: assignedState,
      tasksFeedItems: tasksSummary.items,
      completed: completedState,
    };
  }

  return {
    fetchDeliveryAgentAvailability,
    updateDeliveryAgentAvailability,
    fetchDeliveryAgentTasks,
    fetchDashboardSnapshot,
  };
}

