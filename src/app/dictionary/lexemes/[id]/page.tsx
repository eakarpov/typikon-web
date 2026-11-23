import type { Metadata } from 'next';
import Link from 'next/link';
import { myFont } from '@/utils/font';
import { withDictionaryPublication } from '@/lib/csDictionary/database';
import { dictionaryError, sensesDictionaryVersion } from '@/lib/csDictionary/profile';
import { articleSenses } from '@/lib/csDictionary/senses';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
    title: 'Словарная статья — Уставные чтения',
    robots: { index: false, follow: true },
};

type Query = Record<string, string | string[] | undefined>;

const relationLabels: Record<string, string> = {
    equivalent: 'Соответствует значению',
    narrower: 'Более узкое толкование',
    broader: 'Более широкое толкование',
    partial: 'Частичное соответствие',
    contradicts: 'Противоречит значению',
};

function articlePath(id: string, version?: string | null, sense?: string) {
    const params = new URLSearchParams();
    if (sense) params.set('sense', sense);
    if (version) params.set('version', version);
    return '/dictionary/lexemes/' + id + (params.size ? '?' + params : '');
}

function exampleUrl(value: unknown, senseId: string): string | undefined {
    if (!value || typeof value !== 'object') return;
    const example = value as {
        senseId?: string; lexemeBindingId?: string; decisionId?: string;
        occurrenceId?: string;
        address?: { sourceId?: string; sourceRevision?: string; passportRevision?: string;
            selector?: { kind?: string; occurrenceId?: string } };
    };
    const address = example.address;
    if (example.senseId !== senseId || !example.decisionId || !example.lexemeBindingId ||
        !address?.sourceId || !address.sourceRevision || !address.passportRevision ||
        !example.occurrenceId || address.selector?.kind !== 'occurrence' ||
        address.selector.occurrenceId !== example.occurrenceId) return;
    const query = new URLSearchParams({
        revision: address.sourceRevision,
        passport: address.passportRevision,
        occurrence: example.occurrenceId,
    });
    return '/sources/id/' + encodeURIComponent(address.sourceId) + '?' + query;
}

function resolveArticle(id: string, query: Query) {
    if (!/^[a-f0-9]{24}$/.test(id)) return { status: 404 as const };
    const url = new URL('https://www.typikon.info' + articlePath(id));
    for (const key of ['sense', 'version']) {
        const value = query[key];
        if (Array.isArray(value)) return { status: 400 as const };
        if (value !== undefined) url.searchParams.set(key, value);
    }
    try {
        return withDictionaryPublication(sensesDictionaryVersion(url.searchParams.get('version')), (publication) => {
            const article = publication.article(id);
            if (!article) return { status: 404 as const };
            const { semantics, senseLookup } = articleSenses(publication, url, id);
            return {
                status: 200 as const,
                article,
                semantics,
                senseLookup,
                version: url.searchParams.get('version'),
                sourceVersions: new Map(article.sources.map((source) =>
                    [source.id, publication.source(source.id)?.version])),
                publicationVersion: publication.version,
            };
        });
    } catch (error) {
        const { status } = dictionaryError(error);
        return { status: status === 400 || status === 409 ? status : 503 };
    }
}

export default function LexemePage({ params: { id }, searchParams }:
    { params: { id: string }, searchParams: Query }) {
    const view = resolveArticle(id, searchParams);
    if (!('article' in view) || !view.article) {
        const messages: Record<number, string> = {
            400: 'Проверьте адрес словарной статьи или значения.',
            404: 'Словарная статья по этому адресу отсутствует.',
            409: 'Закреплённая версия словаря недоступна.',
            503: 'Словарь временно недоступен.',
        };
        return <main className="mx-auto max-w-3xl p-6">
            <h1 className="text-xl font-semibold">{messages[view.status]}</h1>
            {view.status === 409 && <Link className="underline" href={articlePath(id)}>Открыть текущую статью</Link>}
        </main>;
    }

    const { article, semantics, senseLookup, sourceVersions, version, publicationVersion } = view;
    const byReading = new Map(semantics.readings.map((reading) => [reading.id, reading]));
    const bySource = new Map(article.sources.map((source) => [source.id, source]));
    const senseId = senseLookup?.state === 'active' ? senseLookup.senseId : undefined;
    const appPath = articlePath(id, version, typeof searchParams.sense === 'string' ? searchParams.sense : undefined);
    const app = 'cslexicon://dictionary' + appPath.slice('/dictionary'.length);
    const sourceLink = (sourceId: string) => {
        const query = new URLSearchParams({ schema: '2', version: publicationVersion });
        const sourceVersion = sourceVersions.get(sourceId);
        if (sourceVersion) query.set('sourceVersion', sourceVersion);
        return '/api/v2/cs/source-entries/' + encodeURIComponent(sourceId) + '?' + query;
    };

    return <main className={myFont.variable + ' mx-auto max-w-3xl space-y-6 p-6 font-serif'}>
        <header className="space-y-2">
            <h1 className="font-sans-serif text-3xl">{article.name}</h1>
            {article.properties.length > 0 && <p>{article.properties.join(' · ')}</p>}
            <p className="flex flex-wrap gap-4">
                <a className="underline" href={app}>Открыть в приложении</a>
                <Link className="underline" href={'/dictionary/' + article.id}>Грамматические формы</Link>
            </p>
            {version && <p className="text-sm">Закреплённая версия словаря: <code className="break-all">{version}</code></p>}
        </header>
        {senseLookup?.state === 'unknown' && <p>Значение по этой ссылке отсутствует в данной версии.</p>}
        {senseLookup?.state === 'retired' && <p>Значение выведено из словаря. Статья доступна ниже.</p>}
        {senseLookup?.state === 'replaced' && <section className="space-y-2">
            <h2 className="font-semibold">Значение было заменено. Выберите новое значение.</h2>
            <ul className="list-disc pl-6">{semantics.senses.filter((sense) => senseLookup.candidateIds?.includes(sense.id)).map((sense) =>
                <li key={sense.id}><Link className="underline" href={articlePath(id, version, sense.id)}>{sense.definition}</Link></li>)}</ul>
        </section>}
        {semantics.state === 'partial' && <p>Размечена часть значений. Статьи источников доступны ниже.</p>}
        {semantics.senses.length > 0 && <section className="space-y-3">
            <h2 className="text-xl font-semibold">Значения</h2>
            {semantics.senses.map((sense) => {
                const examples = semantics.examples.flatMap((example) => exampleUrl(example, sense.id) ?? []);
                return <details key={sense.id} open={senseId === sense.id} className="rounded border p-3">
                    <summary className="cursor-pointer font-semibold">{sense.definition}</summary>
                    <p className="my-2"><Link className="underline" href={articlePath(id, version, sense.id)}>Ссылка на значение</Link></p>
                    <ul className="list-disc space-y-1 pl-6">
                        {semantics.correspondences.filter((mapping) => mapping.senseId === sense.id).map((mapping) => {
                            const reading = byReading.get(mapping.readingId);
                            if (!reading) return null;
                            return <li key={reading.id}>
                                <a className="underline" href={sourceLink(reading.sourceId)}>
                                    {bySource.get(reading.sourceId)?.title ?? 'Статья источника'}
                                </a>{' · '}{relationLabels[mapping.relation] ?? 'Связь требует уточнения'}
                            </li>;
                        })}
                    </ul>
                    {examples.length ? <ul className="mt-2 list-disc pl-6">{examples.map((item, index) =>
                        <li key={item}><Link className="underline" href={item}>
                            {examples.length > 1 ? 'Подтверждённый корпусный пример ' + (index + 1) : 'Подтверждённый корпусный пример'}
                        </Link></li>)}</ul> : <p className="mt-2">Корпусные примеры пока не подготовлены.</p>}
                </details>;
            })}
        </section>}
        <section className="space-y-2">
            <h2 className="text-xl font-semibold">Статьи источников</h2>
            {article.sources.length === 0 && <p>Источники для этой статьи пока не добавлены.</p>}
            {article.sources.map((source) => <article className="rounded border p-3" key={source.id}>
                <h3 className="font-semibold">{source.title}</h3>
                {source.preview && <p>{source.preview}</p>}
                <a className="underline" href={sourceLink(source.id)}>Открыть статью источника</a>
            </article>)}
        </section>
    </main>;
}
