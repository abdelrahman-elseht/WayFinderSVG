'use client';
// Owns: the list of offers a visitor can touch (T903): the directory's third tab, the Low reach section, the phone's sheet, and the CMS preview (without `onChoose` nothing can be pressed).
// It is mounted only while its tab is open, so no picture is asked for before that; one further down waits until it is scrolled to.
// Does not own: which offers show (lib/live-offers.ts) or the route (WayfindingApp.tsx).
import { ArrowUpRight, Tag } from 'lucide-react';
import type { Language, Room } from '@wayfinding/map-engine';
import { offerText } from '../../lib/live-offers';
import type { VenueOffer } from '../../lib/venue';
import { SignLabel } from '../a11y/AltText';
import { PlaceLogo } from '../PlaceLogo';
import './offers.css';

export interface ShownOffer { offer: Pick<VenueOffer, 'id' | 'title' | 'details' | 'image'>; room: Pick<Room, 'id' | 'place'>; shop: string; /** Code and floor. */ where: string }

export function OfferList({ language, label, items, onChoose }: { language: Language; label: string; items: readonly ShownOffer[]; onChoose?: (roomId: string) => void }) {
  return <ul className="offer-list" aria-label={label} data-testid="offer-list">{items.map(item => {
    const { offer, room } = item; const details = offerText(offer.details, language);
    const card = <>
      {offer.image && <img className="offer-picture" src={offer.image} alt="" loading="lazy" decoding="async" />}
      <span className="offer-text">
        <strong dir="auto"><SignLabel text={offerText(offer.title, language)} language={language} /></strong>
        {details && <span className="offer-details" dir="auto">{details}</span>}
        <span className="offer-shop"><PlaceLogo room={room} className="offer-logo" fallback={<Tag aria-hidden="true" />} /><span><b dir="auto">{item.shop}</b><small>{item.where}</small></span>{onChoose && <ArrowUpRight className="offer-go" aria-hidden="true" />}</span>
      </span>
    </>;
    return <li key={offer.id}>{onChoose ? <button type="button" className="offer-card" data-testid="offer" data-room-id={room.id} onClick={() => onChoose(room.id)}>{card}</button> : <div className="offer-card">{card}</div>}</li>;
  })}</ul>;
}
