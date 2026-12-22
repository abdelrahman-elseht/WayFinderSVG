import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { adminSignIn } from '../../lib/admin-auth';
import { contentRevision, isCmsFloorId, readContentState } from '../../lib/content-store';
import type { Floor, Room } from '@wayfinding/map-engine';
import floor from '@data/buildings/B03/GF.json';
import firstFloor from '@data/buildings/B03/01.json';
import CmsEditor from '../../components/admin/CmsEditor';
import { isCmsTab } from '../../components/admin/cms-tab-ids';
import { CURATION_ROOMS } from '../../lib/low-reach-room-ids';
import { venueAdminState } from '../../lib/venue-admin';
import { readSettingsState, settingsRevision } from '../../lib/kiosk-settings-store';

export const dynamic = 'force-dynamic';

export default async function CmsPage({ searchParams }: { searchParams: Promise<{ floorId?: string; tab?: string }> }) {
  // proxy.ts does not cover /cms, so the wait after wrong attempts happens here too.
  if (await adminSignIn(await headers()) !== 'ok') redirect('/admin');
  const params = await searchParams;
  const requested = params.floorId ?? 'GF';
  const initialTab = isCmsTab(params.tab) ? params.tab : 'rooms';
  const floorId = isCmsFloorId(requested) ? requested : 'GF';
  const data = floorId === 'GF' ? floor : firstFloor;
  const state = await readContentState(floorId);
  const settings = await readSettingsState();
  // A damaged venue file must not close the whole studio: the room tabs still open, and /api/admin/venue names the fault.
  const venue = await venueAdminState().catch(error => { console.error(`Venue tabs hidden: ${error}`); return null; });
  return <CmsEditor floorId={floorId} rooms={data.rooms as Room[]} floor={data.floor as Floor} contents={state.draft} published={state.published} colorGroups={state.draftColorGroups} revision={contentRevision(state, floorId)} initialTab={initialTab} kiosk={{ initial: settings, revision: settingsRevision(settings), curationRooms: CURATION_ROOMS }} venue={venue ? { initial: venue, rooms: CURATION_ROOMS } : undefined} />;
}
