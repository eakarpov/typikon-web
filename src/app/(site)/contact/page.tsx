import Content from "@/app/contact/Content";
import {setMeta} from "@/lib/meta";
import {Metadata} from "next";
import { SITE_URL } from "@/utils/site";

export const metadata: Metadata = {
    title: "Обратная связь",
    description: 'Уставные чтения, обратная связь с пользователями.',
    openGraph: {
        title: 'Обратная связь',
        description: 'Уставные чтения, обратная связь с пользователями.',
        url: `${SITE_URL}/contact/`
    },
}

const Contact = ({ searchParams }: { searchParams: { subject?: string | string[] } }) => {
    setMeta();
    const rawSubject = searchParams.subject;
    const subject = typeof rawSubject === "string" && !/[\r\n]/.test(rawSubject)
        ? rawSubject.trim().slice(0, 300)
        : "";
    return (
        <div className="pt-2">
            <h1>
                Обратная связь
            </h1>
            <p>
                На данный момент можно оставить замечание/пожелание или связаться с командой проекта через данную форму обратной связи.
            </p>
            <Content key={subject} initialSubject={subject} />
        </div>
    );
};

export default Contact;
