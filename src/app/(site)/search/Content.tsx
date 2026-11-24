import SearchForm from "@/app/components/search/Form";
import SearchCopy from "@/app/components/search/SearchCopy";
import type { searchData } from "./api";

export default async function Content({ itemsPromise }: { itemsPromise: ReturnType<typeof searchData> }) {
    const [items, error] = await itemsPromise;
    return (
        <div>
            <SearchCopy state={error ? "error" : "help"} />
            <SearchForm initial={Array.isArray(items) ? items : []} />
        </div>
    );
}
