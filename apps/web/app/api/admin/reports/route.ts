// Owns: GET /api/admin/reports?days=7|30|90[&format=csv], the numbers of the CMS Reports tab (T604). Signed-in staff only.
// Does not own: the counts (lib/analytics-store.ts) or how they add up (lib/analytics-report.ts).
import { adminAuthorized, adminDenied } from '../../../../lib/admin-auth';
import { adminJson } from '../../../../lib/admin-request';
import { RANGE_DAYS, type RangeDays } from '../../../../lib/analytics';
import { buildReport, reportCsv, reportMonths, type ReportName } from '../../../../lib/analytics-report';
import { analyticsEnabled, readMonth } from '../../../../lib/analytics-store';
import { CURATION_ROOMS } from '../../../../lib/low-reach-room-ids';
import { publishedVenue } from '../../../../lib/venue-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!adminAuthorized(request.headers)) return adminDenied();
  const query = new URL(request.url).searchParams;
  const days = Number(query.get('days') ?? 7) as RangeDays;
  if (!RANGE_DAYS.includes(days)) return adminJson({ error: 'days must be 7, 30 or 90' }, 400);
  const { venue } = await publishedVenue(); const now = new Date();
  // The names visitors see now: a shop on a block replaces the room's own name.
  const names = new Map<string, ReportName>(Object.values(CURATION_ROOMS).flat().map(room => [room.id, room.name]));
  for (const place of venue.places) if (place.name.en || place.name.ar) names.set(place.roomId, place.name);
  for (const point of venue.points) names.set(point.id, point.name);
  const { report, counts } = buildReport(reportMonths(days, now).map(readMonth), { days, now, timeZone: venue.settings.timeZone, names, enabled: analyticsEnabled() });
  if (query.get('format') !== 'csv') return adminJson(report);
  return new Response(reportCsv(counts, report.demo), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="usage-${report.from}-to-${report.to}${report.demo ? '-DEMO' : ''}.csv"`, 'Cache-Control': 'no-store' } });
}
