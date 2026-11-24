import { readerDeprecationHeaders } from '@/lib/reader/deprecation';
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { countV1Request, deprecationHeaders } from "@/lib/api/v1Deprecation";
import { legacyHostHeaders } from "@/lib/migration";
import { isLegacyHost } from "@/utils/site";
import { isForeignOrigin, isUnsafeMethod } from "@/lib/originCheck";
import { DEFAULT_UI_LOCALE, UI_LOCALE_COOKIE, UI_RENDER_PATH } from "@/lib/i18n/locale";
import { readUiSelection } from "@/lib/i18n/selection";

const uiVariantHeader = "x-typikon-render-localized";

const isSitePage = (path: string) =>
    !/^\/(?:\.well-known|_next|app|fonts|icons|images|dump|embed|sources|privacy)(?:\/|$)/.test(path)
    && !/^\/api\//.test(path)
    && !/\.(?:ics|xml|txt|json|webmanifest|js|css|ico|pdf|svg|png|jpe?g|gif|webp|woff2?|[ot]tf|md|html)$/i.test(path);

export async function middleware(request: NextRequest) {
    const path = request.nextUrl.pathname;
    if (path === UI_RENDER_PATH || path.startsWith(UI_RENDER_PATH + "/")) {
        return new NextResponse(null, { status: 404 });
    }

    if (request.headers.has(uiVariantHeader)) {
        return new NextResponse(null, { status: 400 });
    }

    // Изменяющий запрос с cookie сессии и чужим Origin — подделка с другого сайта.
    // Без cookie не трогаем: публичные ручки с ключом зовут с чужих страниц законно.
    if (
        request.nextUrl.pathname.startsWith("/api/")
        && isUnsafeMethod(request.method)
        && request.cookies.has("session")
        && isForeignOrigin(request.headers.get("origin"), request.headers.get("host"))
    ) {
        return new NextResponse(null, { status: 403 });
    }

    // ПЕРЕЕЗД (временно, до середины января). Чужая программа с ключом не
    // увидит ни новости, ни полосы на странице — ей говорят заголовками ответа.
    // Смотрим ХОСТ ЗАПРОСА, а не SITE_URL: приложение отвечает с обоих адресов,
    // и пришедшему на новый эти заголовки не нужны.
    const legacy = isLegacyHost(request.headers.get("host"));
    // Первая версия API объявлена устаревшей: помечаем ответы стандартными
    // заголовками и считаем, кто ещё ею пользуется. Отдельная ветка нужна потому,
    // что v1 — это 39 обработчиков в pages-роутере, и обвешивать каждый вручную
    // значило бы гарантированно про какой-нибудь забыть.
    if (request.nextUrl.pathname.startsWith("/api/v1")) {
        countV1Request(request.headers);

        const response = NextResponse.next();
        for (const [name, value] of Object.entries(deprecationHeaders())) {
            response.headers.set(name, value);
        }
        if (legacy) {
            for (const [name, value] of Object.entries(legacyHostHeaders())) {
                response.headers.set(name, value);
            }
        }
        return response;
    }

    const readerHeaders = readerDeprecationHeaders(request.nextUrl.pathname);
    if (Object.keys(readerHeaders).length) {
        const response=NextResponse.next();
        const annotations={...(legacy?legacyHostHeaders():{}),...readerHeaders};
        if(legacy)annotations.Link=[readerHeaders.Link,legacyHostHeaders().Link].join(", ");
        for(const [key,value] of Object.entries(annotations))response.headers.set(key,value);
        return response;
    }

    if (legacy && request.nextUrl.pathname.startsWith("/api/")) {
        const response = NextResponse.next();
        for (const [name, value] of Object.entries(legacyHostHeaders())) {
            response.headers.set(name, value);
        }
        return response;
    }

    // Cache metadata is public API, not a page. Do not copy request headers
    // into its response: Cache-Control: no-cache would overwrite no-store.
    if (request.nextUrl.pathname === "/api/cache-version") {
        return NextResponse.next();
    }

    if (!isSitePage(path)) return NextResponse.next();

    const sessionToken = request.cookies.get("session")?.value;
    const locale = await readUiSelection(request.cookies.get(UI_LOCALE_COOKIE)?.value, sessionToken);
    if (locale !== DEFAULT_UI_LOCALE) {
        const headers = new Headers(request.headers);
        headers.set("x-current-path", path);
        // A path-only rewrite in next.config works across the site's proxies
        // and when Next binds to 127.0.0.1 (NextURL normalizes it to localhost).
        headers.set(uiVariantHeader, "1");
        const response = NextResponse.next({ request: { headers } });
        response.headers.set("Cache-Control", "private, no-store");
        response.headers.set("X-Typikon-UI-Variant", "localized");
        return response;
    }

    // The public URL can select a different document after login. Keep the
    // Next Full Route Cache and keep authenticated documents off HTTP caches.
    const response = NextResponse.next();
    response.headers.set("Cache-Control", sessionToken ? "private, no-store" : "private, no-cache");
    return response;
}

export const config = {
    matcher: [
        // HTML-страницы используют вариант интерфейса из сессии.
        "/((?!api|_next/static|_next/image|favicon.ico).*)",
        // И отдельно API — ради заголовков устаревания у первой версии, учёта
        // её клиентов и, до середины января, заголовков о переезде на всех ручках.
        "/api/:path*",
    ],
};
