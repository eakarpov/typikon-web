import { Suspense } from "react";
import Content from "./Content";
import { searchData } from "./api";
import SearchForm from "@/app/components/search/Form";
import SearchCopy from "@/app/components/search/SearchCopy";
import { myFont } from "@/utils/font";

export default function Search({ searchParams }: { searchParams: { query?: string } }) {
    const query = searchParams.query;
    return (
        <div className={myFont.variable}>
            <Suspense fallback={<SearchCopy state="loading" />}>
                {typeof query === "string" && query ? (
                    <Content itemsPromise={searchData(query)} />
                ) : (
                    <>
                        <SearchCopy state="empty" />
                        <SearchForm />
                    </>
                )}
            </Suspense>
        </div>
    );
}
