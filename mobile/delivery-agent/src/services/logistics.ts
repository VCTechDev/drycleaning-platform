import { ApiError, authenticatedFetch, extractErrorMessage } from './api';
import {
  countTasksCompletedOnDate,
  isSameLocalDay,
  mergeUniqueTasksById,
  parseNextPageNumber,
  selectCurrentTask,
} from './dashboardState';
import {
  createLogisticsClient,
  type DashboardSnapshot,
  type FetchDeliveryTasksParams,
} from './logisticsClient';
import type { DeliveryTask, DeliveryTaskStatus, DeliveryTaskType } from '../types/logistics';

export {
  countTasksCompletedOnDate,
  createLogisticsClient,
  isSameLocalDay,
  mergeUniqueTasksById,
  parseNextPageNumber,
  selectCurrentTask,
  type DashboardSnapshot,
  type FetchDeliveryTasksParams,
};

const defaultClient = createLogisticsClient({
  requestFn: authenticatedFetch,
  extractErrorMessage,
  ApiErrorClass: ApiError,
});

export const fetchDeliveryAgentAvailability = defaultClient.fetchDeliveryAgentAvailability;
export const updateDeliveryAgentAvailability = defaultClient.updateDeliveryAgentAvailability;
export const fetchDeliveryAgentTasks = defaultClient.fetchDeliveryAgentTasks;
export const fetchDashboardSnapshot = defaultClient.fetchDashboardSnapshot;

export function formatTaskLocation(task: DeliveryTask): string {
  const primaryCity = task.order?.pickup_city?.trim() || task.shop?.city?.trim() || '';
  const addressLine = task.order?.pickup_address_line?.trim() || task.shop?.address_line?.trim() || '';
  const district = task.order?.pickup_district?.trim() || task.shop?.district?.trim() || '';

  const parts: string[] = [];
  if (addressLine) parts.push(addressLine);
  if (primaryCity && primaryCity.toLowerCase() !== addressLine.toLowerCase()) {
    parts.push(primaryCity);
  } else if (!addressLine && district) {
    parts.push(district);
  }

  return parts.join(', ') || 'Location unavailable';
}

export function getTaskTitle(taskType: DeliveryTaskType): string {
  return taskType === 'delivery' ? 'Delivery to Customer' : 'Pickup from Customer';
}

export function getTaskStatusLabel(status: DeliveryTaskStatus): string {
  switch (status) {
    case 'in_progress':
      return 'In Progress';
    case 'assigned':
      return 'Assigned';
    case 'completed':
      return 'Completed';
    case 'failed':
      return 'Failed';
    case 'cancelled':
      return 'Cancelled';
    default:
      return 'Unassigned';
  }
}
