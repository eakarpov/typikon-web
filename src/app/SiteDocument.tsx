import DictionaryLookup from "@/app/components/DictionaryLookup";
import MyTempleProvider from '@/app/components/MyTempleProvider';
import NetworkStatus from '@/app/components/NetworkStatus';
import '@/styles/globals.css';
import React from "react";
import CountMeta from "@/app/meta/CountMeta";
import {settingsBootScript} from "@/lib/settings/reading";
import CommonMeta from "@/app/components/CommonMeta";
import {myFont, csFontVariables} from "@/utils/font";
import NavMenu from "@/app/NavMenu";
import StoreProvider from "@/app/StoreProvider";
import AuthorizeChecker from "@/app/AuthorizeChecker";
import SessionLoader from "@/app/SessionLoader";
import ServiceWorkerRegistrar from "@/app/ServiceWorkerRegistrar";
import MigrationNotice from "@/app/MigrationNotice";
import { UiProvider } from "@/lib/i18n/context";
import type { UiLocale } from "@/lib/i18n/locale";
import { russianUi, type UiMessages } from "@/lib/i18n/ru";

// Layout сознательно не читает cookies и не ходит в базу: любое обращение к
// сессии здесь делает динамическим рендер всех страниц сайта. Сессию забирает
// SessionLoader отдельным запросом уже на клиенте.
function SiteDocument({ children, locale, messages }: {
    children: React.ReactNode;
    locale: UiLocale;
    messages?: UiMessages;
}) {
    // Семейства церковнославянских шрифтов объявляются на самом <html>, и это не
    // мелочь: выбор читателя приезжает переменной --cs-font, которую настройки
    // ставят тоже на <html>. Объяви мы семейства ниже, на теле, ссылка
    // var(--font-ponomar) внутри --cs-font разрешалась бы там, где этих
    // переменных ещё нет, и выбор молча оставался бы без действия. Объявление
    // само по себе ничего не стоит: браузер скачивает лишь то семейство,
    // которым что-то набрано.
    return (
    <html lang="ru" className={csFontVariables} suppressHydrationWarning>
      <head>
          {/*
            * Настройки чтения раскладываются по CSS-переменным до первой отрисовки.
            * Раньше это делал useEffect уже после гидратации, и выбравший тёмный фон
            * на каждой полной загрузке видел светлую вспышку. beforeInteractive здесь
            * не годится: Next выносит такой Script в конец <head> уже после стилей,
            * но выполняет его сам — обычный тег надёжнее и короче.
            */}
          <script dangerouslySetInnerHTML={{ __html: settingsBootScript }} />
      </head>
      <body>
          <UiProvider locale={locale} messages={messages}>
          <CommonMeta />
          <NetworkStatus />
          <DictionaryLookup />
          <noscript>
              <div>
                  <img src="https://mc.yandex.ru/watch/92252601" style={{ position: "absolute", left: "-9999px" }} alt="" />
              </div>
          </noscript>
          <CountMeta />
          <ServiceWorkerRegistrar />
          <StoreProvider>
              <MyTempleProvider>
              <>
                  <SessionLoader />
                  <AuthorizeChecker />
                  {/* ПЕРЕЕЗД, временно: полоса для пришедших на старый адрес.
                      Клиентская — чтобы не тянуть заголовки в корневой макет и
                      не делать динамическим весь сайт ради трёх месяцев. */}
                  <MigrationNotice />
                  {/* На печать шапка не идёт: правило в globals.css снимает
                      её со всякого листа — на бумаге нужна записка, а не
                      строка разделов сайта */}
                  <nav data-site-nav lang={locale} aria-label={(messages ?? russianUi).mainNavigation} className="border-b-2 w-full overflow-scroll">
                      <div className={myFont.variable}>
                          <NavMenu
                              showButton={process.env.SHOW_LOGIN_BUTTON}
                              showAdmin={process.env.SHOW_ADMIN}
                              isDevelopment={process.env.NODE_ENV === "development"}
                          />
                      </div>
                  </nav>
                  <div className="container mx-auto px-4">
                      {children}
                  </div>
              </>
              </MyTempleProvider>
          </StoreProvider>
          </UiProvider>
      </body>
    </html>
  )
}

export default SiteDocument;
