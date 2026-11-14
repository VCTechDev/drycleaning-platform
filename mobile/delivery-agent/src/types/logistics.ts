export type DeliveryTaskStatus =
  | 'unassigned'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type DeliveryTaskType = 'pickup' | 'delivery';

export interface DeliveryAgentAvailability {
  agent_id: number;
  public_agent_id: string;
  is_active: boolean;
  is_online: boolean;
  shift_starts_at: string;
  shift_ends_at: string;
}

export interface AvailabilityUpdateResponse {
  agent_id: number;
  public_agent_id: string;
  is_active: boolean;
  is_online: boolean;
}

export interface DeliveryTaskShop {
  id: number;
  shop_name: string;
  contact_number: string;
  address_line: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
}

export interface DeliveryTaskOrder {
  id: number;
  order_number: string;
  order_status: string;
  customer_name: string;
  customer_phone: string | null;
  pickup_address_line: string;
  pickup_city: string;
  pickup_district: string;
  pickup_state: string;
  pickup_pincode: string;
  note: string;
  shop: DeliveryTaskShop;
}

export interface DeliveryTask {
  id: number;
  order: DeliveryTaskOrder;
  order_number: string;
  shop: DeliveryTaskShop;
  task_type: DeliveryTaskType;
  status: DeliveryTaskStatus;
  failure_reason: string;
  scheduled_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface PendingOfferItem {
  id: number | string;
  taskType: DeliveryTaskType;
  orderNumber: string;
  locationLabel: string;
  distanceLabel?: string;
  expiresInLabel?: string;
}

export interface DashboardMetrics {
  assigned: number;
  inProgress: number;
  completedToday: number;
  pendingOffers: number | null;
}

export interface PaginatedTaskListState {
  items: DeliveryTask[];
  totalCount: number;
  nextPage: number | null;
}

export type DashboardTab = 'home' | 'tasks' | 'history' | 'profile';

