import Content from "@/app/admin/books/Content";
import {Suspense} from "react";
import {getItems} from "@/app/admin/books/api";
import {hasAdminRights} from "@/lib/admin";

const AdminBooks = () => {
    const itemsData = getItems();

    return (
        <div className="flex flex-col">
            <p>
                Для добавления/удаления используем базу
            </p>
            <Suspense fallback={<p role="status">Загрузка списка книг…</p>}>
                <Content itemsPromise={itemsData} />
            </Suspense>
        </div>
    );
};

export default hasAdminRights(AdminBooks);
