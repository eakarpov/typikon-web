import type { Metadata, Viewport } from "next";
import { SITE_URL } from "@/utils/site";
import { SITE_NAME, SITE_DESCRIPTION, SOCIAL_IMAGE } from "@/lib/seo/metadata";

export const viewport: Viewport = {
    initialScale: 1,
    width: 'device-width',
    // Цвет строки состояния в установленном приложении — фон иконки приложения.
    themeColor: '#880015',
}

export const metadata: Metadata = {
    // Канонический адрес сайта — с www: голый домен отдаёт 301 туда же. Без этой
    // пары строк тега canonical на страницах не было вовсе, и обходчик сам решал,
    // какой из двух адресов считать настоящим.
    //
    // "./" разрешается относительно текущего маршрута, то есть каждая страница
    // получает свой canonical, а не общий на весь сайт. Страницы, задающие свою
    // metadata, это наследуют. Если страница задаёт alternates (например, RSS),
    // canonical нужно повторить: Next заменяет вложенный объект целиком.
    metadataBase: new URL(SITE_URL),
    alternates: { canonical: "./" },
    title: "Уставные чтения",
    description: SITE_DESCRIPTION,
    keywords: "уставные чтения, устав, типикон, богослужебные указания, триодь, минея, пролог, златоуст, торжественник, учительное евангелие, толковый апостол",
    twitter: { card: "summary", title: SITE_NAME, description: SITE_DESCRIPTION, images: [SOCIAL_IMAGE.url] },
    // iOS манифест не читает — иконку домашнего экрана берёт отсюда.
    appleWebApp: {
        capable: true,
        title: "Чтения",
        statusBarStyle: "default",
    },
    icons: {
        apple: "/icons/icon-180.png",
    },
    openGraph: {
        title: 'Уставные чтения',
        description: SITE_DESCRIPTION,
        images: [SOCIAL_IMAGE],
        type: "website",
        locale: "ru_RU",
        siteName: SITE_NAME
    },
}
