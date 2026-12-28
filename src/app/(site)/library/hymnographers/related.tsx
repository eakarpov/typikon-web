import clientPromise from "@/lib/mongodb";
import { reportError } from "@/lib/reportError";
import { profiles } from "@/lib/hymnographerProfiles";
import { localLinks } from "@/lib/hymnographerLinks";

async function availableLinks(slug?: string, alias?: string): Promise<{ saint?: string; reading?: string }> {
    if (!slug && !alias) return {};
    try {
        const db = (await clientPromise).db("typikon");
        return await localLinks(db, slug, alias);
    } catch (error) {
        reportError(error, { where: "hymnographers/related" });
        return {};
    }
}

export default async function Related({ id }: { id: string }) {
    const profile = profiles[id];
    if (!profile) return null;
    const { source, bio } = profile;
    const { saint, reading } = await availableLinks(profile.saint, profile.prologue);
    return (
        <>
            <p className="mt-2">{bio}</p>
            {(saint || reading || source) && (
                <nav className="flex flex-wrap gap-x-5 gap-y-2 my-3" aria-label="О песнописце">
                    {reading && <a href={"/reading/" + reading}>Житие в Прологе →</a>}
                    {saint && <a href={"/saints/" + saint}>О святом →</a>}
                    {source && (
                        <a href={source.url} target="_blank" rel="noopener noreferrer">
                            {source.label} ↗
                        </a>
                    )}
                </nav>
            )}
        </>
    );
}
