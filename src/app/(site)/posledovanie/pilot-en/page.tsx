import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Metadata } from "next";
import Markdown from "react-markdown";

export const metadata: Metadata = {
    title: "Great Vespers for Sunday, 6 September 2026",
    robots: { index: false },
};

export default async function EnglishVespersPilot() {
    const manuscript = await readFile(join(process.cwd(), "docs/content/release-6.9/english-vespers-pilot.md"), "utf8");
    return (
        <main lang="en" className="mx-auto max-w-3xl px-4 py-8 font-serif">
            <Markdown components={{
                h1: props => <h1 className="mb-4 text-3xl font-semibold" {...props} />,
                h2: props => <h2 className="mb-3 mt-8 text-2xl font-semibold" {...props} />,
                h3: props => <h3 className="mb-2 mt-5 text-lg font-semibold" {...props} />,
                p: props => <p className="mb-3 leading-relaxed" {...props} />,
                ol: props => <ol className="mb-4 ml-7 list-decimal space-y-3" {...props} />,
                ul: props => <ul className="mb-4 ml-7 list-disc space-y-2" {...props} />,
                a: props => <a className="underline underline-offset-2" {...props} />,
            }}>{manuscript}</Markdown>
        </main>
    );
}
