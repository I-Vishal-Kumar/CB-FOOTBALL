import { NextResponse } from "next/server";
import { jwtVerify } from "jose";
const secretKey = process.env.NEXT_PUBLIC_JWT_SECRET;

const ADMIN_PREFIX = "/sdkfjslkdf";

// Served to unauthenticated admin requests. Intentionally a bare inline script rather
// than a React page so the admin bundle and its data are never sent to the client
// before the password is accepted.
const ADMIN_GATE_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>Restricted</title></head><body><script>
(async function () {
  for (;;) {
    var p = prompt("Admin password:");
    if (p === null) { document.body.textContent = "Access denied."; return; }
    var d = {};
    try {
      var r = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: p })
      });
      d = await r.json();
    } catch (e) { d = { message: "Network error" }; }
    if (d.status === 200) { location.reload(); return; }
    alert(d.message || "Wrong password");
  }
})();
</script></body></html>`;

export async function middleware(NextRequest) {

    const { pathname } = NextRequest.nextUrl;

    if (pathname.startsWith(ADMIN_PREFIX)) {
        const adminToken = NextRequest?.cookies?.get("admin_token")?.value || "";
        if (adminToken) {
            const verified = await verifyToken(adminToken);
            // require the admin claim so a regular user's token can't be replayed here
            if (verified?.success && verified?.decoded?.admin === true)
                return NextResponse.next();
        }
        return new NextResponse(ADMIN_GATE_HTML, {
            status: 401,
            headers: {
                "content-type": "text/html; charset=utf-8",
                "cache-control": "no-store",
            },
        });
    }

    const isPublic =
        pathname.startsWith("/access") ||
        pathname.startsWith("/api/admin") ||
        pathname.startsWith("/api");
    if (isPublic) return NextResponse.next();

    const token = NextRequest?.cookies?.get("token")?.value || "";
    if (!token || token === "")
        return NextResponse.redirect(
            new URL("/access/signup", NextRequest.nextUrl)
        );
    const isValidToken = await verifyToken(token);
    if (!isPublic && !isValidToken?.success) {
        return NextResponse.redirect(
            new URL("/access/login", NextRequest.nextUrl)
        );
    }

    // const response = NextResponse.next();
    // return response;
}

export const config = {
    matcher: [
        "/",
        "/profile/:path*",
        "/stake/:path*",
        "/recharge/:path*",
        "/sdkfjslkdf",
        "/sdkfjslkdf/:path*",
    ],
};

async function verifyToken(token) {
    try {
        const decoded = await jwtVerify(
            token,
            new TextEncoder().encode(secretKey)
        );
        // const decoded = await jwtVerify(token, `${secretKey}`);
        return { success: true, decoded: decoded?.payload || "" };
    } catch (error) {
        console.log(error);
        return { success: false, error: "Invalid token" };
    }
}
