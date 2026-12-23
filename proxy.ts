import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { ADMIN_COOKIE, verifyAdminToken } from "@/lib/auth/session";

const ADMIN_AUTH_EXEMPT = new Set([
  "/api/admin/auth/login",
  "/api/admin/auth/me",
  "/api/admin/auth/logout",
  "/api/admin/auth/demo",
]);

function applySecurityHeaders(response: NextResponse) {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/admin") && !ADMIN_AUTH_EXEMPT.has(pathname)) {
    const token = request.cookies.get(ADMIN_COOKIE)?.value;
    const session = token ? await verifyAdminToken(token) : null;
    if (!session) {
      return applySecurityHeaders(
        NextResponse.json(
          { ok: false, error: "Admin authentication required." },
          { status: 401 },
        ),
      );
    }
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/api/:path*", "/admin/:path*", "/account/:path*"],
};
