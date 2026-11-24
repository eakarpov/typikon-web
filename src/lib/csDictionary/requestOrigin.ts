/** Compare browser Origin with the public Host preserved by the trusted reverse proxy.
 * Next's request.url may instead contain its internal listening address.
 */
export function isSameOrigin(request: Request): boolean {
    const origin = request.headers.get('origin');
    if (!origin) return false;
    try {
        const supplied = new URL(origin);
        if (origin !== supplied.origin || !['http:', 'https:'].includes(supplied.protocol)) return false;
        const internal = new URL(request.url);
        const protocol = request.headers.get('x-forwarded-proto') ?? internal.protocol.slice(0, -1);
        if (protocol !== 'http' && protocol !== 'https') return false;
        const host = request.headers.get('host') ?? internal.host;
        const publicURL = new URL(`${protocol}://${host}`);
        if (publicURL.username || publicURL.password || publicURL.pathname !== '/' || publicURL.search || publicURL.hash) return false;
        return supplied.origin === publicURL.origin;
    } catch { return false; }
}
