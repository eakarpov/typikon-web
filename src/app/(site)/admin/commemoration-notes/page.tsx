import { requires } from "@/lib/admin";
import Content from "./Content";

export default requires("commemoration.notes", function AdminCommemorationNotes() {
    return <Content />;
});
