// Owns: the room list per floor that the settings store validates curation against, and the CMS panel shows (server side only: reads the
// verified floor data). Does not own: the data itself (data/buildings/B03) or the curation rules (low-reach-curation.ts).
import gf from '../../../data/buildings/B03/GF.json';
import first from '../../../data/buildings/B03/01.json';
import second from '../../../data/buildings/B03/02.json';
import type { Room } from '@wayfinding/map-engine';
import type { CurationFloor } from './low-reach-curation';

export type CurationRoomInfo = { id: string; code: string; category: string; name: { en: string; ar: string }; /** Only when the drawing data marks the room unavailable. */ availability?: Room['availability'] };
type Source = { rooms: { id: string; code: string; category: string; name: { en: string; ar: string }; public: boolean; availability?: Room['availability'] }[] };
const toInfo = (data: Source): CurationRoomInfo[] => data.rooms.filter(room => room.public).map(({ id, code, category, name, availability }) => ({ id, code, category, name: { en: name.en, ar: name.ar }, ...(availability && { availability }) }));

export const CURATION_ROOMS: Record<CurationFloor, CurationRoomInfo[]> = { GF: toInfo(gf as Source), '01': toInfo(first as Source), '02': toInfo(second as Source) };
export const CURATION_ROOM_IDS: Record<CurationFloor, string[]> = { GF: CURATION_ROOMS.GF.map(room => room.id), '01': CURATION_ROOMS['01'].map(room => room.id), '02': CURATION_ROOMS['02'].map(room => room.id) };
