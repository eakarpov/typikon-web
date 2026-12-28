import { getCanon } from "./canons";
import { foldIrmos, irmoi, placeLabel, type Irmos } from "./irmoi";
import { rules } from "./reader/native";
import { rulesDb } from "./rulesDb";

const minimum = 5;
type Song = (string | null)[];
type Profile = {
    id: string;
    label: string;
    tone: number | null;
    slot: string | null;
    opening?: string;
    songs: Map<number, Song>;
};
type Index = { profiles: Map<string, Profile>; postings: Map<string, Profile[]> };
const cache = new WeakMap<Map<string, Irmos>, Index>();

// The card id includes the language, ode number and unmodified text.
// A missing or abbreviated line invalidates the entire ode, including trailing gaps.
export function songKey(song?: Song) {
    return song?.length && song.every(Boolean) ? song.join("/") : null;
}

function index(): Index {
    const db = rulesDb();
    const profiles = new Map<string, Profile>(),
        postings = new Map<string, Profile[]>();
    if (!db) return { profiles, postings };
    const cards = irmoi();
    const cached = cache.get(cards);
    if (cached) return cached;
    const ids = new Map<number, string>();
    for (const card of cards.values()) {
        if (card.limited) continue;
        for (const p of card.places) {
            ids.set(p.itemId, card.id);
            if (!profiles.has(p.canon))
                profiles.set(p.canon, {
                    id: p.canon,
                    tone: p.tone,
                    slot: null,
                    label: placeLabel(p),
                    songs: new Map(),
                });
        }
    }
    const rows = db
        .prepare(
            `SELECT i.canon_id id,i.ode,i.item_id item,c.slot_key slot,i.language=c.language correct
    FROM content_items i JOIN canons c USING(canon_id)
    WHERE i.content_unit='irmos' AND i.ode BETWEEN 1 AND 9
    ORDER BY i.canon_id,i.ode,i.item_index,i.item_id`,
        )
        .iterate() as Iterable<{ id: string; ode: number; item: number; correct: number; slot: string | null }>;
    for (const r of rows) {
        const p = profiles.get(r.id);
        if (!p) continue;
        p.slot = r.slot;
        const lines = p.songs.get(r.ode) ?? [];
        lines.push(r.correct ? (ids.get(r.item) ?? null) : null);
        p.songs.set(r.ode, lines);
    }
    for (const p of profiles.values()) {
        const keys = [...p.songs.values()].map(songKey).filter((k): k is string => !!k);
        if (keys.length < minimum) continue;
        for (const k of keys) {
            const list = postings.get(k) ?? [];
            list.push(p);
            postings.set(k, list);
        }
    }
    const result = { profiles, postings };
    cache.set(cards, result);
    return result;
}

// A feast can reprint an entire canon on another day. Check the troparia
// only after the irmos threshold is reached. The cache follows the database index.
const bodies = new WeakMap<Profile, Set<string>>();
function troparia(profile: Profile) {
    const cached = bodies.get(profile);
    if (cached) return cached;
    const keys = new Set<string>();
    for (const ode of getCanon(profile.id)?.odesList ?? []) {
        for (const line of ode.troparia) {
            if (line.unit !== "troparion" || line.reference) continue;
            const key = foldIrmos(line.text);
            if (!key) continue;
            keys.add(ode.ode + "/" + key);
            profile.opening ??= line.text.length > 68 ? line.text.slice(0, 68).trimEnd() + "…" : line.text;
        }
    }
    bodies.set(profile, keys);
    return keys;
}
export function distinctBodies(a: Set<string>, b: Set<string>) {
    let shared = 0;
    for (const key of a) if (b.has(key)) shared++;
    return shared * 5 < Math.min(a.size, b.size) * 4;
}

export type Related = { id: string; label: string; shared: number[] };
export function relatedCanons(id: string): Related[] {
    const { profiles, postings } = index();
    const p = profiles.get(id);
    if (!p) return [];
    const peers = new Map<string, Related>();
    for (const [ode, lines] of p.songs) {
        const key = songKey(lines);
        if (!key) continue;
        for (const other of postings.get(key) ?? []) {
            if (
                other === p ||
                (p.slot && p.slot === other.slot) ||
                (p.tone && other.tone && p.tone !== other.tone)
            )
                continue;
            const match = peers.get(other.id) ?? { id: other.id, label: other.label, shared: [] as number[] };
            match.shared.push(ode);
            peers.set(other.id, match);
        }
    }
    const matches = [...peers.values()]
        .filter(
            (peer) =>
                peer.shared.length >= minimum && distinctBodies(troparia(p), troparia(profiles.get(peer.id)!)),
        )
        .sort(
            (a, b) =>
                b.shared.length - a.shared.length ||
                a.label.localeCompare(b.label, "ru") ||
                a.id.localeCompare(b.id),
        );
    const seen = new Set([p.label]),
        duplicates = new Set<string>();
    for (const m of matches) {
        if (seen.has(m.label)) duplicates.add(m.label);
        seen.add(m.label);
    }
    for (const m of matches) {
        if (duplicates.has(m.label)) m.label += " · " + profiles.get(m.id)!.opening;
    }
    return matches;
}

export function relatedHref(canon: string, to: string, context: URLSearchParams) {
    const q = new URLSearchParams(context);
    q.set("canon", canon);
    q.set("to", to);
    q.set("dataset", rules().datasetRevision);
    return "/library/compare/related?" + q;
}

export function compareRelated(id: string, to: string, dataset: string) {
    if (!dataset || !rulesDb() || dataset !== rules().datasetRevision) return null;
    const choices = relatedCanons(id);
    const match = choices.find((v) => v.id === to);
    if (!match) return null;
    const source = getCanon(id),
        target = getCanon(match.id);
    if (!source || !target || source.language !== target.language) return null;
    const { profiles } = index();
    const a = profiles.get(id)!,
        b = profiles.get(to)!;
    const numbers = new Set([...source.odesList, ...target.odesList].map((o) => o.ode));
    const odes = [...numbers]
        .sort((a, b) => a - b)
        .map((n) => {
            const left = source.odesList.find((o) => o.ode === n),
                right = target.odesList.find((o) => o.ode === n);
            const x = songKey(a.songs.get(n)),
                y = songKey(b.songs.get(n));
            const status: "absent" | "unknown" | "same" | "different" =
                !left || !right ? "absent" : !x || !y ? "unknown" : x === y ? "same" : "different";
            return { n, left, right, status };
        });
    return { source, target, sourceLabel: a.label, choices, match, odes };
}
