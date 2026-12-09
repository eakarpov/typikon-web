import Link from "next/link";
import type { getItems } from "./api";

const Content = async ({ itemsPromise }: { itemsPromise: ReturnType<typeof getItems> }) => {
    const items = await itemsPromise;
    if (items === null) {
        return <p role="alert" className="mt-2">Не удалось загрузить список книг из MongoDB.</p>;
    }
    if (!items.length) {
        return <p className="mt-2">В каталоге пока нет книг.</p>;
    }

    return (
        <div className="mt-2">
            {items.map(book => (
                <div className="flex flex-row mb-4" key={book._id.toString()}>
                    <p className="text-slate-400 w-36">
                        Книга {book.name}
                    </p>
                    <p className="text-slate-400 w-36">
                        {book.description}
                    </p>
                    <div className="flex flex-col space-y-1">
                        <Link
                            href={`/admin/books/${book._id.toString()}`}
                            className="cursor-pointer"
                        >
                            {book._id.toString()}
                        </Link>
                    </div>
                </div>
            ))}
        </div>
    );
};

export default Content;
