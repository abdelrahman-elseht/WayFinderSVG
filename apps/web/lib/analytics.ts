// Owns: the event types of the anonymous usage counts (feature 6, D120), shared by the page, the endpoint and the CMS. Client safe, types and small constants only.
// A count is (UTC hour, type, item, source): never a person, address, device id, typed text or cookie.

export const EVENT_TYPES = ['place-from-search', 'route-start', 'qr-scan', 'handoff', 'facility', 'session'] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export const EVENT_SOURCES = ['screen', 'phone'] as const;
export type EventSource = (typeof EVENT_SOURCES)[number];
/** `item` is a published room or point id, a facility type, or '' for a session. */
export type UsageEvent = { type: EventType; item: string; source: EventSource };
export const MAX_BATCH = 20;
export const RANGE_DAYS = [7, 30, 90] as const;
export type RangeDays = (typeof RANGE_DAYS)[number];
