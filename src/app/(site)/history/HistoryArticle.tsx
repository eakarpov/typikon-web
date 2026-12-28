import { myFont } from "@/utils/font";

export default function HistoryArticle({ children }: { children: React.ReactNode }) {
    return (
        <article
            className={`${myFont.variable} mx-auto w-full min-w-0 max-w-2xl py-4 font-serif leading-relaxed break-words
        [&_a]:text-red-900 hover:[&_a]:underline [&_h1]:text-2xl [&_h1]:mb-2 [&_h1]:mt-4
        [&_h2]:text-xl [&_h2]:mt-6 [&_h2]:mb-2 [&_h2]:border-b [&_h2]:pb-1
        [&_li]:py-2 [&_blockquote]:border-l-2 [&_blockquote]:border-red-200 [&_blockquote]:pl-3 [&_blockquote]:my-2`}
        >
            {children}
        </article>
    );
}
