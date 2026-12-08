import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv, hasSupabaseEnv } from "@/lib/env";
import { PROTECTED_PREFIXES } from "@/lib/auth/roles";
import type { Database } from "@/types/database";

/**
 * Runs before every page request (see src/proxy.ts):
 *   1. Refreshes the Supabase session cookie so users stay signed in.
 *   2. Sends signed out visitors on protected pages to /login.
 *   3. Sends signed in users away from /login and /signup.
 *
 * Role checks (is this user a rider?) happen on the server in
 * src/lib/auth/dal.ts, close to the data.
 */
export async function updateSession(request: NextRequest) {
  // Not connected to Supabase yet: show the setup notice instead of crashing.
  if (!hasSupabaseEnv()) {
    const { pathname } = request.nextUrl;
    const needsDatabase =
      pathname === "/login" ||
      pathname === "/signup" ||
      pathname.startsWith("/auth/") ||
      PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
    if (needsDatabase) {
      const url = request.nextUrl.clone();
      url.pathname = "/setup-required";
      url.search = "";
      return NextResponse.rewrite(url);
    }
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const { url, key } = getSupabaseEnv();

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([header, value]) => response.headers.set(header, value));
      },
    },
  });

  // Do not run code between createServerClient and getClaims():
  // getClaims() validates the token and refreshes it when needed.
  const { data } = await supabase.auth.getClaims();
  const isSignedIn = Boolean(data?.claims?.sub);

  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  const isAuthPage = pathname === "/login" || pathname === "/signup";

  if (!isSignedIn && isProtected) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = `?next=${encodeURIComponent(pathname + search)}`;
    return redirectWithCookies(loginUrl, response);
  }

  if (isSignedIn && isAuthPage) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    dashboardUrl.search = "";
    return redirectWithCookies(dashboardUrl, response);
  }

  return response;
}

/** Redirect while keeping any refreshed session cookies. */
function redirectWithCookies(url: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(url);
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}
