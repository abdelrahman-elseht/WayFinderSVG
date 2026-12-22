// A fixed "You are here" code (feature 3, T305). An unknown or retired id still opens the map, with a short notice.
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { AppPage } from '../../../components/AppPage';
import { phoneLanguage, pointEntry } from '../../../lib/phone-entry';
import { readPointId } from '../../../lib/route-link';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false } };

export default async function PointPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ floor?: string | string[] }> }) {
  const { id } = await params; const language = phoneLanguage((await headers()).get('accept-language'));
  return <AppPage params={{ floor: (await searchParams).floor }} entryFor={({ venue }) => pointEntry(readPointId(id), venue, language)} />;
}
