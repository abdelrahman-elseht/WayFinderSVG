// The CMS preview (D169): the visitor app drawn from the drafts, for signed-in staff only. components/admin/preview/VisitorPreview.tsx frames it.
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AppPage, type AppSource } from '../../../components/AppPage';
import { PreviewApp } from '../../../components/admin/preview/PreviewApp';
import { PreviewFailed } from '../../../components/admin/preview/PreviewFailed';
import { adminSignIn } from '../../../lib/admin-auth';
import { previewData } from '../../../lib/preview-data';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

const source: AppSource = { load: () => previewData(), Shell: PreviewApp };

export default async function PreviewPage({ searchParams }: { searchParams: Promise<{ floor?: string }> }) {
  // proxy.ts does not cover /cms, as for app/cms/page.tsx.
  if (await adminSignIn(await headers()) !== 'ok') redirect('/admin');
  const params = await searchParams;
  try { return await AppPage({ params: { floor: params.floor }, source }); } catch (error) {
    console.error(`CMS preview failed: ${error}`);
    return <PreviewFailed />;
  }
}
