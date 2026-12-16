import { NextResponse, type NextRequest } from "next/server";

/**
 * One home address. Every Vercel deploy also gets its own addresses (cozyhome-abc123-….vercel.app,
 * the branch alias…), and the browser keeps each address's data apart, so opening one of those looks
 * like an empty room. Production visits to any other address are sent to the main one.
 * Add ?stay=1 to open an old address anyway (to sign in there and sync what was saved on it).
 */
export function middleware(req: NextRequest) {
  const home = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (process.env.VERCEL_ENV !== "production" || !home) return;
  const host = req.headers.get("host");
  if (!host || host === home) return;
  const url = req.nextUrl;
  if (url.searchParams.has("stay") || req.cookies.has("stay")) {
    const res = NextResponse.next();
    res.cookies.set("stay", "1", { path: "/", maxAge: 60 * 60 * 24 * 30 });
    return res;
  }
  return NextResponse.redirect(`https://${home}${url.pathname}${url.search}`, 308);
}

export const config = {
  // pages only: not Next's files, the service worker, icons or data
  matcher: ["/((?!_next/|api/|sw\\.js|manifest\\.webmanifest|icons/|data/|fonts/|.*\\.(?:png|jpg|svg|ico|json|txt|xml|webp)$).*)"],
};
