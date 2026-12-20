import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import {
  ADMIN_COOKIE,
  CUSTOMER_COOKIE,
  GUEST_CART_COOKIE,
  OAUTH_STATE_COOKIE,
  cookieOptions,
  signAdminToken,
  signCustomerToken,
} from "@/lib/auth/session";
import {
  exchangeCodeForProfile,
  isSupportedOAuthProvider,
  resolveSiteOrigin,
  verifyOAuthStateCookie,
} from "@/lib/auth/oauth";
import { mergeGuestCartAndWishlist } from "@/lib/services/cart";
import { recordAdminAudit } from "@/lib/services/audit";

function buildErrorRedirect(origin: string, scope: "customer" | "admin", errorCode: string) {
  const basePath = scope === "admin" ? "/admin" : "/account";
  const url = new URL(basePath, origin);
  url.searchParams.set("error", errorCode);
  const res = NextResponse.redirect(url);
  res.cookies.set(OAUTH_STATE_COOKIE, "", cookieOptions(0));
  return res;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const origin = resolveSiteOrigin(request);
  const { provider } = await context.params;
  if (!isSupportedOAuthProvider(provider)) {
    return buildErrorRedirect(origin, "customer", "unsupported_provider");
  }

  const cookieStore = await cookies();
  const rawStateCookie = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
  const savedState = rawStateCookie ? await verifyOAuthStateCookie(rawStateCookie) : null;
  const scope = savedState?.scope ?? "customer";

  const { searchParams } = new URL(request.url);
  const oauthError = searchParams.get("error");
  const code = searchParams.get("code");
  const returnedState = searchParams.get("state");

  if (oauthError) {
    return buildErrorRedirect(origin, scope, "oauth_cancelled");
  }

  if (!savedState || savedState.provider !== provider || !code || returnedState !== savedState.state) {
    return buildErrorRedirect(origin, scope, "invalid_oauth_state");
  }

  if (!isDatabaseConfigured()) {
    return buildErrorRedirect(origin, scope, "database_unavailable");
  }

  try {
    const redirectUri = `${origin}/api/auth/oauth/${provider}/callback`;
    const profile = await exchangeCodeForProfile({
      provider,
      code,
      redirectUri,
      codeVerifier: savedState.codeVerifier,
    });

    if (!profile.emailVerified) {
      return buildErrorRedirect(origin, scope, "email_not_verified");
    }

    if (scope === "admin") {
      const admin = await prisma.adminUser.findUnique({
        where: { email: profile.email },
      });

      if (!admin || !admin.isActive) {
        return buildErrorRedirect(origin, "admin", "admin_not_authorized");
      }

      const existingLink = await prisma.oAuthAccount.findUnique({
        where: {
          provider_providerAccountId: {
            provider: profile.provider,
            providerAccountId: profile.providerAccountId,
          },
        },
      });

      if (existingLink && existingLink.adminUserId && existingLink.adminUserId !== admin.id) {
        return buildErrorRedirect(origin, "admin", "oauth_account_conflict");
      }

      await prisma.oAuthAccount.upsert({
        where: {
          provider_providerAccountId: {
            provider: profile.provider,
            providerAccountId: profile.providerAccountId,
          },
        },
        update: {
          email: profile.email,
          adminUserId: admin.id,
        },
        create: {
          provider: profile.provider,
          providerAccountId: profile.providerAccountId,
          email: profile.email,
          adminUserId: admin.id,
        },
      });

      const updatedAdmin = await prisma.adminUser.update({
        where: { id: admin.id },
        data: {
          name: admin.name || profile.name,
          avatarUrl: profile.avatarUrl,
          lastLoginAt: new Date(),
        },
      });

      await recordAdminAudit({
        admin: {
          sub: updatedAdmin.id,
          email: updatedAdmin.email,
          role: updatedAdmin.role,
        },
        action: "ADMIN_OAUTH_LOGIN",
        entityType: "AdminUser",
        entityId: updatedAdmin.id,
        summary: `Admin signed in via ${provider} OAuth`,
        metadata: { provider },
        request,
      });

      const token = await signAdminToken({
        sub: updatedAdmin.id,
        email: updatedAdmin.email,
        name: updatedAdmin.name,
        role: updatedAdmin.role,
      });

      const res = NextResponse.redirect(new URL(savedState.next || "/admin", origin));
      res.cookies.set(ADMIN_COOKIE, token, cookieOptions(60 * 60 * 12));
      res.cookies.set(OAUTH_STATE_COOKIE, "", cookieOptions(0));
      return res;
    }

    // Customer OAuth flow
    let user = await prisma.user.findUnique({
      where: { email: profile.email },
    });

    if (user && !user.isActive) {
      return buildErrorRedirect(origin, "customer", "account_disabled");
    }

    if (!user) {
      user = await prisma.user.create({
        data: {
          name: profile.name,
          email: profile.email,
          avatarUrl: profile.avatarUrl,
          isActive: true,
          isEmailVerified: true,
        },
      });
    } else {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          name: user.name || profile.name,
          avatarUrl: profile.avatarUrl ?? user.avatarUrl,
          isEmailVerified: true,
        },
      });
    }

    await prisma.oAuthAccount.upsert({
      where: {
        provider_providerAccountId: {
          provider: profile.provider,
          providerAccountId: profile.providerAccountId,
        },
      },
      update: {
        email: profile.email,
        userId: user.id,
      },
      create: {
        provider: profile.provider,
        providerAccountId: profile.providerAccountId,
        email: profile.email,
        userId: user.id,
      },
    });

    const guestId = cookieStore.get(GUEST_CART_COOKIE)?.value;
    await mergeGuestCartAndWishlist(user.id, guestId);

    const token = await signCustomerToken({
      sub: user.id,
      email: user.email,
      name: user.name,
    });

    const res = NextResponse.redirect(new URL(savedState.next || "/account", origin));
    res.cookies.set(CUSTOMER_COOKIE, token, cookieOptions(60 * 60 * 24 * 14));
    res.cookies.set(OAUTH_STATE_COOKIE, "", cookieOptions(0));
    return res;
  } catch (err) {
    console.error("OAuth callback error:", err);
    return buildErrorRedirect(origin, scope, "oauth_exchange_failed");
  }
}
