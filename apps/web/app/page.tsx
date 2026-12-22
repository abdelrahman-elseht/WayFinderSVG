import { AppPage } from '../components/AppPage';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }: { searchParams: Promise<{ floor?: string; screen?: string | string[] }> }) {
  return <AppPage params={await searchParams} />;
}
