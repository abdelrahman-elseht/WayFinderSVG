import { NextResponse, type NextRequest } from 'next/server';
import { adminBusy, adminDenied, adminSignIn } from './lib/admin-auth';

export async function proxy(request: NextRequest) {
  const signIn = await adminSignIn(request.headers);
  if (signIn !== 'ok') return signIn === 'busy' ? adminBusy() : adminDenied();
  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Content-Security-Policy', "frame-ancestors 'none'");
  return response;
}
export const config = { matcher: ['/admin/:path*', '/api/admin/:path*'] };
