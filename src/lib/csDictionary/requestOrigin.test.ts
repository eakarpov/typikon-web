import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSameOrigin } from './requestOrigin';
const forwarded = (origin: string, extra: Record<string, string> = {}) => new Request('https://127.0.0.1:3000/api/admin/cs-dictionary', {
    headers: { origin, host: 'www.typikon.info', 'x-forwarded-proto': 'https', ...extra },
});
test('legitimate editor POST survives the production reverse proxy and internal Next URL', () => {
    const request = forwarded('https://www.typikon.info');
    assert.notEqual(request.headers.get('origin'), new URL(request.url).origin);
    assert.equal(isSameOrigin(request), true);
    assert.equal(isSameOrigin(forwarded('https://typikon.info', { host: 'typikon.info' })), true);
});
test('cross-site, missing, malformed origins and spoofed forwarded host remain rejected', () => {
    for (const origin of ['https://attacker.example', 'http://www.typikon.info', 'null', 'https://www.typikon.info/path', 'https://user@www.typikon.info']) assert.equal(isSameOrigin(forwarded(origin)), false, origin);
    assert.equal(isSameOrigin(new Request('https://www.typikon.info/api')), false);
    assert.equal(isSameOrigin(forwarded('https://attacker.example', { 'x-forwarded-host': 'attacker.example' })), false);
    assert.equal(isSameOrigin(forwarded('https://www.typikon.info', { 'x-forwarded-proto': 'https,http' })), false);
    assert.equal(isSameOrigin(forwarded('https://www.typikon.info', { host: 'www.typikon.info/ignored' })), false);
});
test('direct local requests and nonstandard ports still require the exact origin', () => {
    assert.equal(isSameOrigin(new Request('http://localhost:3000/api', { headers: { origin: 'http://localhost:3000' } })), true);
    assert.equal(isSameOrigin(forwarded('https://www.typikon.info:8443', { host: 'www.typikon.info:8443' })), true);
    assert.equal(isSameOrigin(forwarded('https://www.typikon.info', { host: 'www.typikon.info:8443' })), false);
});
