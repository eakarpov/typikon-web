import { test } from "node:test";
import assert from "node:assert/strict";
import { parseOrdoDay, parseOrdoDownload, parseOrdoPackage, parseOrdoServices } from "@/lib/api/v2/ordoParams";

// Разбор параметров ручек /api/v2/ordo/*. Ошибка здесь — либо отказ честному
// клиенту, либо пропуск мусора в службу устава, которая читает файлы правил
// по имени из запроса, поэтому пределы проверяются тестами отдельно от ручек.

const url = (path: string) => new URL(path, "https://typikon.info");

test("указания: публичные службы и пакет принимают отдельный язык", () => {
    for (const parse of [parseOrdoServices, parseOrdoPackage]) {
        const base = "/?date=2026-03-01&service=matins&lang=grc";
        const chosen = parse(url(base + "&rubric_lang=ru"));
        assert.ok(chosen.ok && chosen.value.lang === "grc" && chosen.value.rubricLang === "ru");
        assert.equal(parse(url(base + "&rubric_lang=")).ok, false);
        assert.equal(parse(url(base + "&rubric_lang=ru&rubric_lang=el")).ok, false);
    }
});

test("день: дата обязательна и строга", () => {
    assert.equal(parseOrdoDay(url("/api/v2/ordo/day")).ok, false);
    assert.equal(parseOrdoDay(url("/api/v2/ordo/day?date=")).ok, false);
    assert.equal(parseOrdoDay(url("/api/v2/ordo/day?date=2026-9-26")).ok, false);
    assert.equal(parseOrdoDay(url("/api/v2/ordo/day?date=26.09.2026")).ok, false);
    // Формат верный, но календаря такого нет.
    assert.equal(parseOrdoDay(url("/api/v2/ordo/day?date=2026-02-30")).ok, false);
    assert.equal(parseOrdoDay(url("/api/v2/ordo/day?date=2026-09-26")).ok, true);
});

test("день: устав опционален и не длиннее слага", () => {
    const bare = parseOrdoDay(url("/api/v2/ordo/day?date=2026-09-26"));
    assert.ok(bare.ok && bare.value.ustav === null);

    const named = parseOrdoDay(url("/api/v2/ordo/day?date=2026-09-26&ustav=pre-nikonian/old-rite"));
    assert.ok(named.ok && named.value.ustav === "pre-nikonian/old-rite");

    const junk = parseOrdoDay(url(`/api/v2/ordo/day?date=2026-09-26&ustav=${"x".repeat(200)}`));
    assert.ok(junk.ok && junk.value.ustav === null);
});

test("службы: service повторяемый, с пределом", () => {
    const one = parseOrdoServices(url("/api/v2/ordo/services?date=2026-09-26&service=vespers"));
    assert.ok(one.ok && one.value.services.length === 1 && one.value.services[0] === "vespers");

    const two = parseOrdoServices(url("/api/v2/ordo/services?date=2026-09-26&service=vespers&service=liturgy"));
    assert.ok(two.ok && two.value.services.length === 2);

    const none = parseOrdoServices(url("/api/v2/ordo/services?date=2026-09-26"));
    assert.ok(none.ok && none.value.services.length === 0);

    const tooMany = parseOrdoServices(
        url(`/api/v2/ordo/services?date=2026-09-26&${Array.from({ length: 17 }, (_, i) => `service=s${i}`).join("&")}`),
    );
    assert.equal(tooMany.ok, false);
});

test("службы: вариант и язык — короткие слова", () => {
    const parsed = parseOrdoServices(
        url("/api/v2/ordo/services?date=2026-09-26&variant=polyeleos&service=liturgy&lang=cs"),
    );
    assert.ok(parsed.ok);
    if (parsed.ok) {
        assert.equal(parsed.value.variant, "polyeleos");
        assert.equal(parsed.value.lang, "cs");
    }
});

test("службы: psalms — флаг 0/1, прочий мусор отказ", () => {
    const absent = parseOrdoServices(url("/api/v2/ordo/services?date=2026-09-26"));
    assert.ok(absent.ok && absent.value.psalms === null);

    const on = parseOrdoServices(url("/api/v2/ordo/services?date=2026-09-26&psalms=1"));
    assert.ok(on.ok && on.value.psalms === "1");

    const off = parseOrdoServices(url("/api/v2/ordo/services?date=2026-09-26&psalms=0"));
    assert.ok(off.ok && off.value.psalms === "0");

    assert.equal(parseOrdoServices(url("/api/v2/ordo/services?date=2026-09-26&psalms=yes")).ok, false);
    assert.equal(parseOrdoServices(url("/api/v2/ordo/services?date=2026-09-26&psalms=")).ok, false);
});

test("пакет: служба обязательна — формат однослужбный", () => {
    assert.equal(parseOrdoPackage(url("/api/v2/ordo/package")).ok, false);
    assert.equal(parseOrdoPackage(url("/api/v2/ordo/package?date=2026-09-26")).ok, false);
    assert.equal(parseOrdoPackage(url("/api/v2/ordo/package?date=2026-09-26&service=")).ok, false);
    assert.equal(parseOrdoPackage(url("/api/v2/ordo/package?date=2026-02-30&service=liturgy")).ok, false);

    const parsed = parseOrdoPackage(
        url("/api/v2/ordo/package?date=2026-09-26&service=liturgy&variant=ustavny&ustav=pre-nikonian/old-rite"),
    );
    assert.ok(parsed.ok);
    if (parsed.ok) {
        assert.equal(parsed.value.service, "liturgy");
        assert.equal(parsed.value.variant, "ustavny");
        assert.equal(parsed.value.ustav, "pre-nikonian/old-rite");
    }
});

test("скачивание: служба опциональна, дата строга, bdenie читается", () => {
    assert.equal(parseOrdoDownload(url("/api/ordo/package")).ok, false);
    assert.equal(parseOrdoDownload(url("/api/ordo/package?date=2026-02-30")).ok, false);

    const day = parseOrdoDownload(url("/api/ordo/package?date=2026-09-26"));
    assert.ok(day.ok);
    if (day.ok) {
        assert.equal(day.value.service, null);
        assert.equal(day.value.razdelno, false);
        assert.equal(day.value.rubricLang, null);
    }

    const razdelno = parseOrdoDownload(
        url("/api/ordo/package?date=2026-09-26&service=liturgy&bdenie=0&ustav=pre-nikonian/old-rite&lang=grc&rubric_lang=el&parallel=cu_gr,cu"),
    );
    assert.ok(razdelno.ok);
    if (razdelno.ok) {
        assert.equal(razdelno.value.service, "liturgy");
        assert.equal(razdelno.value.razdelno, true);
        assert.equal(razdelno.value.ustav, "pre-nikonian/old-rite");
        assert.equal(razdelno.value.lang, "grc");
        assert.equal(razdelno.value.rubricLang, "el");
        assert.equal(razdelno.value.parallel, "cu_gr,cu");
    }

    for (const value of ["", "grc", "el&rubric_lang=ru"]) {
        assert.equal(parseOrdoDownload(url(`/api/ordo/package?date=2026-09-26&rubric_lang=${value}`)).ok, false);
    }

    // служебный мусор в service не проходит
    const junk = parseOrdoDownload(url(`/api/ordo/package?date=2026-09-26&service=${"x".repeat(200)}`));
    assert.ok(junk.ok && junk.value.service === null);
});
