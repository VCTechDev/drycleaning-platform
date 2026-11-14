import assert from 'node:assert';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Allow Node ESM tests to load Expo/Metro extensionless TypeScript service imports cleanly
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !specifier.endsWith('.ts') &&
      !specifier.endsWith('.tsx') &&
      !specifier.endsWith('.js') &&
      !specifier.endsWith('.mjs')
    ) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});

import {
  appendLoadedTasksStable,
  applyConfirmedAvailability,
  collectCompletedTasksAcrossPages,
  computeCombinedTasksSummary,
  countTasksCompletedOnDate,
  createDashboardSequencer,
  evaluateAppStateGreeting,
  formatTaskListHeading,
  isSameLocalDay,
  mergeSnapshotRespectingAvailabilityEpoch,
  mergeUniqueTasksById,
  parseNextPageNumber,
  selectCurrentTask,
  shouldRefreshDashboardAfterAvailabilityChange,
} from './src/services/dashboardState.ts';

const { createLogisticsClient } = await import('./src/services/logisticsClient.ts');

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function makeTask(id, status, completedAt = null) {
  return {
    id,
    order: {
      id: id + 100,
      order_number: `ORD-${1000 + id}`,
      order_status: status === 'completed' ? 'delivered' : 'ready',
      customer_name: 'Test Customer',
      customer_phone: '+919876543210',
      pickup_address_line: 'Main Road',
      pickup_city: 'Kozhikode',
      pickup_district: 'Kozhikode',
      pickup_state: 'Kerala',
      pickup_pincode: '673001',
      note: '',
      shop: {
        id: 1,
        shop_name: 'VeeCleen Hub',
        contact_number: '9876543200',
        address_line: '100 Market St',
        city: 'Kozhikode',
        district: 'Kozhikode',
        state: 'Kerala',
        pincode: '673001',
      },
    },
    order_number: `ORD-${1000 + id}`,
    shop: {
      id: 1,
      shop_name: 'VeeCleen Hub',
      contact_number: '9876543200',
      address_line: '100 Market St',
      city: 'Kozhikode',
      district: 'Kozhikode',
      state: 'Kerala',
      pincode: '673001',
    },
    task_type: 'delivery',
    status,
    failure_reason: '',
    scheduled_at: null,
    completed_at: completedAt,
    created_at: '2026-11-10T09:00:00Z',
    updated_at: '2026-11-10T09:00:00Z',
  };
}

function makeMockApiErrorClass() {
  return class MockApiError extends Error {
    constructor(message, status, code, resendCooldownSeconds, data) {
      super(message);
      this.name = 'MockApiError';
      this.status = status;
      this.code = code;
      this.resendCooldownSeconds = resendCooldownSeconds;
      this.data = data;
    }
  };
}

function extractMockError(data, status) {
  if (data && typeof data === 'object' && 'detail' in data && typeof data.detail === 'string') {
    return data.detail;
  }
  return `HTTP ${status}`;
}

console.log('--- STARTING VEECLEN DELIVERY AGENT DASHBOARD TEST SUITE ---');
console.log('=== SECTION A: BEHAVIORAL RUNTIME TESTS ===');

// A1. Completed Today across >5 pages when ordered by -created_at
console.log('Test A1: Completed Today walks all pages without arbitrary max-page truncation');
const refToday = new Date(2026, 10, 12, 14, 0, 0); // Nov 12, 2026 14:00 local
const todayIso = new Date(2026, 10, 12, 10, 30, 0).toISOString();
const yesterdayIso = new Date(2026, 10, 11, 18, 0, 0).toISOString();

const pages = {
  1: {
    count: 55,
    next: 'http://localhost:8000/api/delivery-agent/delivery-tasks/?page=2&status=completed',
    previous: null,
    results: [
      makeTask(1, 'completed', todayIso),
      makeTask(2, 'completed', todayIso),
      ...Array.from({ length: 8 }, (_, idx) => makeTask(3 + idx, 'completed', yesterdayIso)),
    ],
  },
  2: {
    count: 55,
    next: 'http://localhost:8000/api/delivery-agent/delivery-tasks/?page=3&status=completed',
    previous: null,
    results: Array.from({ length: 10 }, (_, idx) => makeTask(11 + idx, 'completed', yesterdayIso)),
  },
  3: {
    count: 55,
    next: 'http://localhost:8000/api/delivery-agent/delivery-tasks/?page=4&status=completed',
    previous: null,
    results: [
      makeTask(21, 'completed', todayIso),
      ...Array.from({ length: 9 }, (_, idx) => makeTask(22 + idx, 'completed', yesterdayIso)),
    ],
  },
  4: {
    count: 55,
    next: 'http://localhost:8000/api/delivery-agent/delivery-tasks/?page=5&status=completed',
    previous: null,
    results: Array.from({ length: 10 }, (_, idx) => makeTask(31 + idx, 'completed', yesterdayIso)),
  },
  5: {
    count: 55,
    next: 'http://localhost:8000/api/delivery-agent/delivery-tasks/?page=6&status=completed',
    previous: null,
    results: Array.from({ length: 10 }, (_, idx) => makeTask(41 + idx, 'completed', yesterdayIso)),
  },
  6: {
    count: 55,
    next: null,
    previous: null,
    results: [
      makeTask(51, 'completed', todayIso),
      makeTask(52, 'completed', todayIso),
      makeTask(53, 'completed', yesterdayIso),
      makeTask(54, 'completed', yesterdayIso),
      makeTask(55, 'completed', yesterdayIso),
    ],
  },
};

const visited = [];
const completedResult = await collectCompletedTasksAcrossPages(async (page) => {
  visited.push(page);
  return pages[page];
});
assert.deepStrictEqual(visited, [1, 2, 3, 4, 5, 6]);
assert.strictEqual(completedResult.items.length, 55);
assert.strictEqual(completedResult.totalCount, 55);
assert.strictEqual(completedResult.nextPage, null);
assert.strictEqual(countTasksCompletedOnDate(completedResult.items, refToday), 5);

// A2. Shifted duplicate pages continue safely, while infinite ascending duplicate loops terminate
console.log('Test A2: Completed pagination handles shifted duplicate pages and halts infinite duplicate loops');
const shiftedMiddlePages = {
  1: {
    count: 4,
    next: 'http://localhost:8000/api/delivery-agent/delivery-tasks/?page=2',
    previous: null,
    results: [makeTask(10, 'completed', todayIso), makeTask(11, 'completed', todayIso)],
  },
  2: {
    // Shifted offset page with zero brand-new IDs; must still continue to page 3
    count: 4,
    next: 'http://localhost:8000/api/delivery-agent/delivery-tasks/?page=3',
    previous: null,
    results: [makeTask(10, 'completed', todayIso), makeTask(11, 'completed', todayIso)],
  },
  3: {
    count: 4,
    next: null,
    previous: null,
    results: [makeTask(11, 'completed', todayIso), makeTask(12, 'completed', todayIso)],
  },
};
const visitedShifted = [];
const dedupedShifted = await collectCompletedTasksAcrossPages(async (p) => {
  visitedShifted.push(p);
  return shiftedMiddlePages[p];
});
assert.deepStrictEqual(visitedShifted, [1, 2, 3]);
assert.strictEqual(dedupedShifted.items.length, 3);
assert.strictEqual(countTasksCompletedOnDate(dedupedShifted.items, refToday), 3);

// Infinite ascending duplicate pages must stop after MAX_CONSECUTIVE_DUPLICATE_PAGES (3)
const visitedInfiniteDupes = [];
const dupeLoopResult = await collectCompletedTasksAcrossPages(async (p) => {
  visitedInfiniteDupes.push(p);
  return {
    count: 2,
    next: `http://localhost:8000/api/delivery-agent/delivery-tasks/?page=${p + 1}`,
    previous: null,
    results: [makeTask(1, 'completed', todayIso)],
  };
});
assert.deepStrictEqual(visitedInfiniteDupes, [1, 2, 3, 4]);
assert.strictEqual(dupeLoopResult.items.length, 1);

// Cyclic page=2 -> page=2 stops cleanly
const cyclicPages = {
  1: {
    count: 2,
    next: 'http://localhost:8000/api/delivery-agent/delivery-tasks/?page=2',
    previous: null,
    results: [makeTask(1, 'completed', todayIso)],
  },
  2: {
    count: 2,
    next: 'http://localhost:8000/api/delivery-agent/delivery-tasks/?page=2',
    previous: null,
    results: [makeTask(2, 'completed', todayIso)],
  },
};
const visitedCyclic = [];
const cyclicResult = await collectCompletedTasksAcrossPages(async (p) => {
  visitedCyclic.push(p);
  return cyclicPages[p];
});
assert.deepStrictEqual(visitedCyclic, [1, 2]);
assert.strictEqual(cyclicResult.items.length, 2);

// A3. Mid-pagination failure rejects instead of returning a partial count
console.log('Test A3: Mid-pagination error rejects cleanly without returning partial results');
await assert.rejects(
  async () =>
    await collectCompletedTasksAcrossPages(async (page) => {
      if (page === 1) {
        return {
          count: 20,
          next: 'http://localhost/api/tasks/?page=2',
          previous: null,
          results: [makeTask(1, 'completed', todayIso)],
        };
      }
      throw new Error('Network timeout on page 2');
    }),
  /Network timeout on page 2/
);

// A4. Same local calendar day boundary & invalid timestamp handling
console.log('Test A4: Local day check handles same-day, previous-day, null, and invalid dates');
assert.strictEqual(isSameLocalDay(todayIso, refToday), true);
assert.strictEqual(isSameLocalDay(yesterdayIso, refToday), false);
assert.strictEqual(isSameLocalDay(null, refToday), false);
assert.strictEqual(isSameLocalDay('not-a-timestamp', refToday), false);

// A5. Current task priority: in_progress > assigned > null
console.log('Test A5: Current task prioritizes in_progress over assigned over null');
const tInProgress = makeTask(1, 'in_progress');
const tAssigned = makeTask(2, 'assigned');
assert.strictEqual(selectCurrentTask([tInProgress], [tAssigned])?.id, 1);
assert.strictEqual(selectCurrentTask([], [tAssigned])?.id, 2);
assert.strictEqual(selectCurrentTask([], []), null);

// A6. Greeting state machine: fresh login, inactive->active ignored, background->active while offline triggers
console.log('Test A6: Greeting behavior only triggers on genuine background->active return while offline');
let gState = evaluateAppStateGreeting({
  nextAppState: 'inactive',
  wasBackgrounded: false,
  isOnline: false,
  currentShowGreeting: false,
});
assert.strictEqual(gState.nextWasBackgrounded, false);
assert.strictEqual(gState.nextShowGreeting, false);

gState = evaluateAppStateGreeting({
  nextAppState: 'active',
  wasBackgrounded: gState.nextWasBackgrounded,
  isOnline: false,
  currentShowGreeting: gState.nextShowGreeting,
});
assert.strictEqual(gState.nextShowGreeting, false);

gState = evaluateAppStateGreeting({
  nextAppState: 'background',
  wasBackgrounded: false,
  isOnline: false,
  currentShowGreeting: false,
});
assert.strictEqual(gState.nextWasBackgrounded, true);

gState = evaluateAppStateGreeting({
  nextAppState: 'active',
  wasBackgrounded: gState.nextWasBackgrounded,
  isOnline: false,
  currentShowGreeting: gState.nextShowGreeting,
});
assert.strictEqual(gState.nextWasBackgrounded, false);
assert.strictEqual(gState.nextShowGreeting, true);

gState = evaluateAppStateGreeting({
  nextAppState: 'background',
  wasBackgrounded: false,
  isOnline: true,
  currentShowGreeting: false,
});
gState = evaluateAppStateGreeting({
  nextAppState: 'active',
  wasBackgrounded: gState.nextWasBackgrounded,
  isOnline: true,
  currentShowGreeting: gState.nextShowGreeting,
});
assert.strictEqual(gState.nextShowGreeting, false);

// A7. Pagination URL parsing rejects malformed values & Tasks combined summary/stable append
console.log('Test A7: Pagination URL validation, combined summary overlap subtraction, and stable list append');
assert.strictEqual(
  parseNextPageNumber('http://localhost:8000/api/delivery-agent/delivery-tasks/?page=2&status=assigned'),
  2
);
assert.strictEqual(parseNextPageNumber('/api/delivery-agent/delivery-tasks/?status=assigned&page=4'), 4);
assert.strictEqual(parseNextPageNumber('/api/tasks/?page=3#section'), 3);
assert.strictEqual(parseNextPageNumber(null), null);
assert.strictEqual(parseNextPageNumber('http://localhost/foo'), null);
assert.strictEqual(parseNextPageNumber('http://localhost/api/tasks/?page=2abc'), null);
assert.strictEqual(parseNextPageNumber('http://localhost/api/tasks/?page=2.5&status=assigned'), null);
assert.strictEqual(parseNextPageNumber('http://localhost/api/tasks/?page=-1'), null);
assert.strictEqual(parseNextPageNumber('http://localhost/api/tasks/?page=0'), null);

const mergedTasks = mergeUniqueTasksById(
  [makeTask(1, 'assigned'), makeTask(2, 'assigned')],
  [makeTask(2, 'assigned'), makeTask(3, 'assigned')]
);
assert.deepStrictEqual(
  mergedTasks.map((t) => t.id),
  [1, 2, 3]
);
assert.strictEqual(
  formatTaskListHeading('Assigned & Active Tasks', 10, 24),
  'Assigned & Active Tasks (Showing 10 of 24)'
);
assert.strictEqual(
  formatTaskListHeading('Assigned & Active Tasks', 24, 24),
  'Assigned & Active Tasks (24)'
);

// Overlap subtraction during partial pagination & exact items.length when fully loaded
const partialSummary = computeCombinedTasksSummary(
  { items: [makeTask(1, 'in_progress'), makeTask(2, 'in_progress')], totalCount: 3, nextPage: 2 },
  { items: [makeTask(2, 'assigned'), makeTask(3, 'assigned')], totalCount: 4, nextPage: null }
);
assert.strictEqual(partialSummary.hasMore, true);
assert.strictEqual(partialSummary.totalCount, 6); // 3 + 4 - 1 overlapping id=2

const completedSummary = computeCombinedTasksSummary(
  { items: [makeTask(1, 'in_progress'), makeTask(2, 'in_progress')], totalCount: 2, nextPage: null },
  { items: [makeTask(2, 'assigned'), makeTask(3, 'assigned')], totalCount: 2, nextPage: null }
);
assert.strictEqual(completedSummary.hasMore, false);
assert.strictEqual(completedSummary.items.length, 3);
assert.strictEqual(completedSummary.totalCount, 3);

// Stable append keeps existing visible order and appends new items (even in_progress) at the bottom
const stableFeed = appendLoadedTasksStable(
  [makeTask(1, 'in_progress'), makeTask(2, 'assigned')],
  [makeTask(99, 'in_progress'), makeTask(3, 'assigned')]
);
assert.deepStrictEqual(
  stableFeed.map((t) => t.id),
  [1, 2, 99, 3]
);

// A8. Sequencer race prevention, epoch merge, availability toggle guard & offline skip
console.log('Test A8: Multi-channel sequencer prevents stale snapshot/pagination races and rapid toggle double-taps');
const sequencer = createDashboardSequencer();

// Case 1: Overlapping snapshots (seq 1 resolves/errors late after seq 2)
const snap1 = sequencer.beginSnapshot();
const snap2 = sequencer.beginSnapshot();
assert.strictEqual(sequencer.isLatestSnapshot(snap1), false);
assert.strictEqual(sequencer.isLatestSnapshot(snap2), true);

// Case 2: Confirmed availability mutation while snapshot token is in flight preserves confirmed availability
const preToggleSnap = sequencer.beginSnapshot();
assert.strictEqual(sequencer.beginAvailabilityToggle(), true);
assert.strictEqual(sequencer.beginAvailabilityToggle(), false); // Double-tap rejected synchronously
sequencer.confirmAvailabilityMutation();
sequencer.finishAvailabilityToggle();
assert.strictEqual(sequencer.beginAvailabilityToggle(), true); // Re-enabled after finish
sequencer.finishAvailabilityToggle();

assert.strictEqual(sequencer.wasAvailabilityConfirmedAfter(preToggleSnap), true);
const prevConfirmedOffline = {
  availability: {
    agent_id: 1,
    public_agent_id: 'VC-AGT-00001',
    is_active: true,
    is_online: false,
    shift_starts_at: '09:00:00',
    shift_ends_at: '18:00:00',
  },
  inProgress: { items: [], totalCount: 0, nextPage: null },
};
const incomingStaleOnline = {
  availability: {
    agent_id: 1,
    public_agent_id: 'VC-AGT-00001',
    is_active: true,
    is_online: true,
    shift_starts_at: '09:00:00',
    shift_ends_at: '18:00:00',
  },
  inProgress: { items: [makeTask(50, 'in_progress')], totalCount: 1, nextPage: null },
};
const mergedEpochResult = mergeSnapshotRespectingAvailabilityEpoch(
  prevConfirmedOffline,
  incomingStaleOnline,
  sequencer.wasAvailabilityConfirmedAfter(preToggleSnap)
);
assert.strictEqual(mergedEpochResult.availability.is_online, false); // Preserved confirmed Offline
assert.strictEqual(mergedEpochResult.inProgress.totalCount, 1); // Newer task data still accepted

// Case 3: Going Online triggers refresh; going Offline preserves cached tasks without refresh
assert.strictEqual(shouldRefreshDashboardAfterAvailabilityChange(true), true);
assert.strictEqual(shouldRefreshDashboardAfterAvailabilityChange(false), false);

// Case 4: Pagination token invalidated if snapshot refresh commits while page fetch is in flight
const pageToken = sequencer.beginTasksLoadMore();
assert.ok(pageToken !== null);
assert.strictEqual(sequencer.beginTasksLoadMore(), null); // Concurrent Load More blocked
sequencer.markSnapshotCommitted();
assert.strictEqual(sequencer.isLatestTasksLoadMore(pageToken), false); // Stale page fetch ignored
const freshPageToken = sequencer.beginTasksLoadMore();
assert.ok(freshPageToken !== null);
assert.strictEqual(sequencer.isLatestTasksLoadMore(freshPageToken), true);
sequencer.finishTasksLoadMore();

// Availability update preserves shift schedule
const updatedSnapshot = applyConfirmedAvailability(prevConfirmedOffline, {
  agent_id: 1,
  public_agent_id: 'VC-AGT-00001',
  is_active: true,
  is_online: true,
});
assert.strictEqual(updatedSnapshot?.availability.is_online, true);
assert.strictEqual(updatedSnapshot?.availability.shift_starts_at, '09:00:00');
assert.strictEqual(updatedSnapshot?.availability.shift_ends_at, '18:00:00');

// A9. Logistics API client runtime behavior (paths, query encoding, error extraction, snapshot assembly)
console.log('Test A9: createLogisticsClient runtime behavior for paths, errors, and snapshot assembly');
const MockApiError = makeMockApiErrorClass();
const recordedCalls = [];

const happyClient = createLogisticsClient({
  ApiErrorClass: MockApiError,
  extractErrorMessage: extractMockError,
  requestFn: async (reqPath, options) => {
    recordedCalls.push({ reqPath, options });
    if (reqPath === '/delivery-agent/availability/' && !options?.method) {
      return new Response(
        JSON.stringify({
          agent_id: 7,
          public_agent_id: 'VC-AGT-00007',
          is_active: true,
          is_online: true,
          shift_starts_at: '09:00:00',
          shift_ends_at: '18:00:00',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (reqPath === '/delivery-agent/availability/' && options?.method === 'PATCH') {
      return new Response(
        JSON.stringify({
          agent_id: 7,
          public_agent_id: 'VC-AGT-00007',
          is_active: true,
          is_online: false,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (reqPath === '/delivery-agent/delivery-tasks/?status=in_progress') {
      return new Response(
        JSON.stringify({
          count: 1,
          next: null,
          previous: null,
          results: [makeTask(101, 'in_progress')],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (reqPath === '/delivery-agent/delivery-tasks/?status=assigned') {
      return new Response(
        JSON.stringify({
          count: 2,
          next: 'http://localhost/api/delivery-agent/delivery-tasks/?status=assigned&page=2',
          previous: null,
          results: [makeTask(102, 'assigned')],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (reqPath === '/delivery-agent/delivery-tasks/?status=completed') {
      return new Response(
        JSON.stringify({
          count: 2,
          next: 'http://localhost/api/delivery-agent/delivery-tasks/?status=completed&page=2',
          previous: null,
          results: [makeTask(201, 'completed', todayIso)],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (reqPath === '/delivery-agent/delivery-tasks/?status=completed&page=2') {
      return new Response(
        JSON.stringify({
          count: 2,
          next: null,
          previous: null,
          results: [makeTask(202, 'completed', yesterdayIso)],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (reqPath.startsWith('/delivery-agent/delivery-tasks/?status=assigned&task_type=pickup')) {
      return new Response(
        JSON.stringify({ count: 0, next: null, previous: null, results: [] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
  },
});

const patchRes = await happyClient.updateDeliveryAgentAvailability(false);
assert.strictEqual(patchRes.is_online, false);
assert.strictEqual(recordedCalls[0].options.body, JSON.stringify({ is_online: false }));

await happyClient.fetchDeliveryAgentTasks({
  status: 'assigned',
  taskType: 'pickup',
  scheduledDate: '2026-11-12',
  page: 2,
});
assert.strictEqual(
  recordedCalls[1].reqPath,
  '/delivery-agent/delivery-tasks/?status=assigned&task_type=pickup&scheduled_date=2026-11-12&page=2'
);

const snapshotRes = await happyClient.fetchDashboardSnapshot(refToday);
assert.strictEqual(snapshotRes.availability.public_agent_id, 'VC-AGT-00007');
assert.strictEqual(snapshotRes.metrics.inProgress, 1);
assert.strictEqual(snapshotRes.metrics.assigned, 2);
assert.strictEqual(snapshotRes.metrics.completedToday, 1);
assert.strictEqual(snapshotRes.metrics.pendingOffers, null);
assert.strictEqual(snapshotRes.currentTask?.id, 101);
assert.deepStrictEqual(
  snapshotRes.tasksFeedItems.map((t) => t.id),
  [101, 102]
);
assert.strictEqual(snapshotRes.assigned.nextPage, 2);
assert.strictEqual(snapshotRes.completed.items.length, 2);
assert.strictEqual(snapshotRes.completed.nextPage, null);

// Error handling: 403 error extraction, malformed JSON on 500, and mid-pagination rejection
const errorClient = createLogisticsClient({
  ApiErrorClass: MockApiError,
  extractErrorMessage: extractMockError,
  requestFn: async (reqPath) => {
    if (reqPath === '/delivery-agent/availability/') {
      return new Response(
        JSON.stringify({ detail: 'Account deactivated.', code: 'AGENT_INACTIVE' }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (reqPath === '/delivery-agent/delivery-tasks/?status=assigned') {
      return new Response('<html>502 Bad Gateway</html>', { status: 502 });
    }
    throw new MockApiError('Network error', 0);
  },
});

await assert.rejects(
  async () => await errorClient.updateDeliveryAgentAvailability(true),
  (err) =>
    err instanceof MockApiError &&
    err.status === 403 &&
    err.code === 'AGENT_INACTIVE' &&
    err.message === 'Account deactivated.'
);

await assert.rejects(
  async () => await errorClient.fetchDeliveryAgentTasks({ status: 'assigned' }),
  (err) => err instanceof MockApiError && err.status === 502 && err.message === 'HTTP 502'
);

console.log('=== SECTION B: SOURCE-TEXT CONTRACT CHECKS ===');

console.log('Check B1: CurrentTaskCard empty copy contract');
const currentTaskSrc = fs.readFileSync(
  path.join(__dirname, 'src/components/dashboard/CurrentTaskCard.tsx'),
  'utf8'
);
assert.ok(currentTaskSrc.includes('No active tasks right now.'));
assert.ok(
  !currentTaskSrc.includes('No Assigned Tasks') &&
    !currentTaskSrc.includes("You don't have any assigned tasks.")
);

console.log('Check B2: DashboardHeader non-interactive bell contract');
const headerSrc = fs.readFileSync(
  path.join(__dirname, 'src/components/dashboard/DashboardHeader.tsx'),
  'utf8'
);
assert.ok(
  headerSrc.includes('onPressNotifications ? (') && headerSrc.includes('<View style={styles.bellButton}')
);

console.log('Check B3: MetricCardsGrid unavailable placeholder contract');
const metricsSrc = fs.readFileSync(
  path.join(__dirname, 'src/components/dashboard/MetricCardsGrid.tsx'),
  'utf8'
);
assert.ok(metricsSrc.includes('value: number | null') && metricsSrc.includes("isUnavailable ? '—' : value"));

console.log('Check B4: PowerIcon uses transparent top border without #2563EB mask');
const iconsSrc = fs.readFileSync(
  path.join(__dirname, 'src/components/dashboard/DashboardIcons.tsx'),
  'utf8'
);
assert.ok(iconsSrc.includes("borderTopColor: 'transparent'"));
assert.ok(!iconsSrc.includes('powerStemMask'));

console.log('Check B5: HistoryTabView removes dead pagination footer & ProfileTabView accepts refreshErrorBanner');
const tabsSrc = fs.readFileSync(
  path.join(__dirname, 'src/components/dashboard/DashboardTabsContent.tsx'),
  'utf8'
);
assert.ok(tabsSrc.includes('export function HistoryTabView'));
assert.ok(!tabsSrc.includes('handleLoadMoreHistory'));
assert.ok(
  tabsSrc.includes('refreshErrorBanner?: ReactNode') &&
    tabsSrc.indexOf('export function ProfileTabView') !== -1
);

console.log('Check B6: DashboardScreen integrates sequencer, offline skip, error recovery, and profile banner');
const dashboardSrc = fs.readFileSync(path.join(__dirname, 'src/app/dashboard.tsx'), 'utf8');
assert.ok(dashboardSrc.includes('createDashboardSequencer'));
assert.ok(dashboardSrc.includes('mergeSnapshotRespectingAvailabilityEpoch'));
assert.ok(dashboardSrc.includes('shouldRefreshDashboardAfterAvailabilityChange'));
assert.ok(dashboardSrc.includes('computeCombinedTasksSummary'));
assert.ok(dashboardSrc.includes('appendLoadedTasksStable'));
assert.ok(dashboardSrc.includes('useState<boolean>(false)'));
assert.ok(dashboardSrc.includes('offlineBannerContainer'));
assert.ok(dashboardSrc.includes('refreshErrorBanner={refreshBanner}'));
assert.ok(dashboardSrc.includes('isOfferFeedAvailable={false}'));
assert.ok(!dashboardSrc.includes('handleLoadMoreHistory'));

console.log('======================================================');
console.log('ALL BEHAVIORAL TESTS (9) & SOURCE CHECKS (6) PASSED!');
console.log('======================================================');
