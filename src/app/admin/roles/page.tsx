import { defaultFilters, directoryAccess, getUsersPage } from "./api";
import Content from "./Content";

export const dynamic = "force-dynamic";

const Roles = async () => {
    const access = await directoryAccess();
    if (access === "disabled") return null;
    if (access === "anonymous") return <p>Войдите</p>;
    if (access === "forbidden") return <p>Нет доступа</p>;

    return <Content initialResult={await getUsersPage(defaultFilters, 1)} />;
};

export default Roles;
