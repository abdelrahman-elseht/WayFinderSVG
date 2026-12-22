// The route a big screen handed over (feature 3, T305). A page, not a redirect: link previews that only read it change nothing.
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { AppPage } from '../../components/AppPage';
import { phoneLanguage, routeEntry } from '../../lib/phone-entry';
import { readRouteLink } from '../../lib/route-link';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false } };

export default async function RoutePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams; const language = phoneLanguage((await headers()).get('accept-language'));
  return <AppPage params={{ floor: params.floor }} entryFor={data => routeEntry(readRouteLink(params), data, language)} />;
}
