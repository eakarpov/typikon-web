import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { middleware } from "./middleware";

test("cache version middleware leaves no-store policy to route, never echoes request cache headers", async () => {
    const response = await middleware(new NextRequest("https://www.typikon.info/api/cache-version", {
        headers: { "cache-control": "no-cache", "x-typikon-app": "2.3.2+12" },
    }));
    assert.equal(response.headers.get("x-middleware-next"), "1");
    assert.equal(response.headers.get("cache-control"), null);
    assert.equal(response.headers.get("x-typikon-app"), null);
});

test("only a valid session-bound language selection rewrites a site page", async t => {
    const originalSecret = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = "test-only-ui-locale-secret";
    t.after(() => {
        if (originalSecret === undefined) delete process.env.SESSION_SECRET;
        else process.env.SESSION_SECRET = originalSecret;
    });
    const { signUiSelection } = await import("./lib/i18n/selection");
    const selection = await signUiSelection("en", "session-a", new Date(Date.now() + 60_000));
    const expired = await signUiSelection("en", "session-a", new Date(Date.now() - 60_000));
    const cookie = `session=session-a; typikon-ui-locale=${selection}`;
    const request = (path: string, cookies: string) => new NextRequest(`https://www.typikon.info${path}`, {
        headers: { cookie: cookies },
    });

    for (const cookies of ["", "session=session-a", cookie.replace("session-a", "session-b"), cookie.replace(selection, expired)]) {
        const response = await middleware(request("/reading/example?accents=1", cookies));
        assert.equal(response.headers.get("x-middleware-request-x-typikon-render-localized"), null);
        assert.equal(response.headers.get("cache-control"), cookies ? "private, no-store" : "private, no-cache");
    }

    const translated = await middleware(request("/reading/example?accents=1", cookie));
    assert.equal(translated.headers.get("x-middleware-request-x-typikon-render-localized"), "1");
    assert.equal(translated.headers.get("x-middleware-request-x-current-path"), "/reading/example");
    assert.equal(translated.headers.get("cache-control"), "private, no-store");
    assert.equal(translated.headers.get("x-typikon-ui-variant"), "localized");

    for (const path of ["/api/session", "/manifest.webmanifest", "/parish/example/schedule.ics", "/images/logo.png"]) {
        const response = await middleware(request(path, cookie));
        assert.equal(response.headers.get("x-middleware-request-x-typikon-render-localized"), null, path);
    }

    const forged = await middleware(new NextRequest("https://www.typikon.info/search", {
        headers: { "x-typikon-render-localized": "1" },
    }));
    assert.equal(forged.status, 400);

    const direct = await middleware(request("/ui-render/reading/example", cookie));
    assert.equal(direct.status, 404);
});
