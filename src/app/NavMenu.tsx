'use client';
import {restoreBrowserReadingSettings} from "@/lib/settings/reading";
import {clearPrivateStudy} from '@/lib/study/cache';
import {clearPrivateSnapshots} from '@/lib/companion/snapshots';
import StatusBadges from "@/app/admin/StatusBadges";
import Link from "next/link";
import {
    Cog6ToothIcon,
    EnvelopeIcon,
    InformationCircleIcon,
    MagnifyingGlassIcon,
    PencilSquareIcon,
    ArrowLeftOnRectangleIcon,
    ArrowRightOnRectangleIcon,
    GlobeAltIcon,
} from "@heroicons/react/20/solid";
import {usePathname} from "next/navigation";
import {useCallback, useState} from "react";
import {useAppDispatch, useAppSelector} from "@/lib/hooks";
import {AuthSlice} from "@/lib/store/auth";
import {WithRights} from "@/lib/admin/client";
import {enabled as topicsEnabled} from "@/lib/topics/model";
import NewsLink from "@/app/NewsLink";
import NavGroup from "@/app/NavGroup";
import NavPopover from "@/app/NavPopover";
import ProfileMenu from "./ProfileMenu";
import { useUi } from "@/lib/i18n/context";
import { UI_LANGUAGE_NAMES, UI_LOCALES, type UiLocale } from "@/lib/i18n/locale";

const NavMenu = ({ showButton, showAdmin, isDevelopment }: {
    showAdmin?: string;
    showButton?: string;
    isDevelopment?: boolean;
}) => {
    const { locale, messages } = useUi();
    const pathname = usePathname();
    const dispatch = useAppDispatch();

    const isAuth = useAppSelector(state => state.auth.isAuthorized);
    const isSessionResolved = useAppSelector(state => state.auth.isResolved);
    const userStore =  useAppSelector(state => state.auth.user);

    const [savingLocale, setSavingLocale] = useState(false);
    const [localeError, setLocaleError] = useState(false);
    const onLogout = useCallback(async () => {
        try {
            const response=await fetch("/api/logout", {method:"POST"});
            if(!response.ok)throw Error();
        } catch {window.alert(messages.signOutFailed);return;}
        await clearPrivateSnapshots().catch(()=>undefined);
        await clearPrivateStudy().catch(()=>undefined);
        for (const key of Object.keys(localStorage)) {
            if (key.startsWith('prayer-circle:user:') && key.includes(':preview:')) localStorage.removeItem(key);
        }
        for(const key of Object.keys(localStorage))if(key.startsWith('companion:user:'))localStorage.removeItem(key);
        localStorage.removeItem('companion:owner');
        window.dispatchEvent(new Event('companion-owner-changed'));
        sessionStorage.removeItem('prayer-circle-owner');
        localStorage.removeItem('prayer-circle-offline-owner');
        window.dispatchEvent(new Event('prayer-circle-owner-changed'));
        restoreBrowserReadingSettings();
        dispatch(AuthSlice.actions.Logout());
        window.location.assign("/");
    }, [dispatch, messages.signOutFailed]);

    const onChangeUiLocale = async (value: UiLocale, close: () => void) => {
        if (savingLocale || value === locale) {
            if (value === locale) close();
            return;
        }
        setLocaleError(false);
        setSavingLocale(true);
        try {
            const response = await fetch("/api/ui-locale", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ locale: value }),
            });
            if (!response.ok) throw new Error();
            window.location.reload();
        } catch {
            setLocaleError(true);
            setSavingLocale(false);
        }
    };

    return (
        <div className="container mx-auto px-4 flex flex-row items-baseline">
            <Link href="/" className={`text-lg mr-3 font-bold min-w-fit font-serif ${pathname === `/` && `text-red-900`}`}>
                {messages.site}
            </Link>
            {/* Шапка делится надвое: слева разделы, ради которых сюда приходят,
                справа служебное — значками и прижатое к краю (ml-auto ниже).
                Так длина шапки перестаёт расти от каждого нового инструмента:
                разделов немного и они называются словами, инструменты же
                узнаются по значку и места почти не занимают. */}
            {/* gap-4, а не space-x-4: последний задаёт детям margin-left более
                частным селектором и перебивает ml-auto у служебной половины —
                та переставала прижиматься вправо, причём молча. */}
            <div className="flex flex-row gap-4 grow">
                <NavGroup
                    title={messages.typikonReadings}
                    items={[
                        { href: "/penticostarion", label: messages.penticostarion },
                        { href: "/triodion", label: messages.triodion },
                        { href: "/rest-readings", label: messages.restReadings },
                        { href: "/calendar", label: messages.calendarReadings, match: ["/calendar", "/months"] },
                    ]}
                />
                <Link
                    href="/posledovanie"
                    className={`cursor-pointer min-w-fit font-serif ${(pathname?.includes(`/posledovanie`) || pathname?.includes(`/ustav`)) && `text-red-600`}`}
                >
                    {messages.orderOfService}
                </Link>
                <Link
                    href="/calculator"
                    className={`cursor-pointer min-w-fit font-serif ${pathname === `/calculator` && `text-red-600`}`}
                >
                    {messages.dailyReadings}
                </Link>
                {topicsEnabled && <Link href="/topics" className={`min-w-fit font-serif ${pathname === "/topics" ? "text-red-600" : ""}`}>Тематический указатель</Link>}
                <NavGroup
                    title={messages.collections}
                    items={[
                        { href: "/library", label: messages.library },
                        // Библия стоит здесь, а не в библиотеке: у неё своя навигация
                        // по канону и параллельное чтение изданий, которых у обычной
                        // книги собрания нет.
                        { href: "/bible", label: messages.bible },
                        { href: "/mesyatseslov", label: messages.menologion },
                        { href: "/pericopes", label: messages.pericopes },
                        { href: "/chants", label: messages.chants },
                        // Каноны и акафисты — не то же, что «Песнопения», и стоят
                        // отдельно намеренно. Там единица выдачи — одна строка
                        // книги на своём месте службы, здесь — целое произведение
                        // со всеми песнями или строфами.
                        { href: "/canons", label: messages.canons },
                        { href: "/akathists", label: messages.akathists },
                        { href: "/prayers", label: messages.prayers },
                        { href: "/prayer-circle", label: messages.prayerCircle },
                        { href: "/companion", label: messages.companion },
                        // Указатели, а не собрания: они ничего не содержат сами, а
                        // ведут в «Песнопения» — и потому стоят последними в
                        // группе, к книгам которой отсылают. Зачин — вход по
                        // первым словам, подобен — по тому, чем поётся.
                        { href: "/incipits", label: messages.incipits },
                        { href: "/podobny", label: messages.podobny },
                    ]}
                />
                {/* Вспомогательное при чтении. Сюда же со временем переедет
                    родословная — она пока в «Опытах». */}
                <NavGroup
                    title={messages.resources}
                    items={[
                        // Словарь и ударения стоят рядом не случайно: оба про то, как
                        // прочесть слово, и оба стоят на одном собрании форм.
                        { href: "/dictionary", label: messages.dictionary },
                        { href: "/accents", label: messages.accents },
                        // Разбор набранного — для того, кто набирает: рядом с
                        // ударениями, потому что вместе они и составляют
                        // рабочее место наборщика.
                        { href: "/razbor", label: messages.textAnalysis },
                        // Инструменты набора — одной ссылкой на указатель, а не
                        // группой: их четыре, и каждый новый распирал бы шапку.
                        // Собирает их страница раздела, а не меню.
                        { href: "/nabor", label: messages.typesetting },
                        { href: "/azbuki", label: messages.alphabets },
                        { href: "/kruczie", label: messages.kruczie },
                        { href: "/tunes", label: messages.tunes },
                        { href: "/otzvuki", label: messages.scriptureEchoes },
                        // Храмы — пособие, а не собрание: читают в них не их,
                        // а по ним узнают свой престол, от которого зависит
                        // служба.
                        { href: "/temples", label: messages.churches },
                        { href: "/dedications", label: messages.dedications },
                        // Места — того же рода, что храмы: указатель с картой, по
                        // которому узнают, где было названное в Писании и чтениях.
                        { href: "/places", label: messages.places },
                        // «Что рядом» и поездка стоят на тех же храмах и местах:
                        // по ним узнают, кто почитается вокруг и что читать в пути.
                        { href: "/ryadom", label: messages.nearby },
                        { href: "/palomnichestvo", label: messages.pilgrimage },
                        // Трапеза — пособие, а не раздел чтений: по ней узнают,
                        // что положено вкушать в день, а не что читать.
                        { href: "/trapeza", label: messages.meals },
                        // Именины — пособие того же рода: по святцам узнают не
                        // службу, а свой день.
                        { href: "/imeniny", label: messages.nameDays },
                        // Не для читателя, а для того, кто держит источник с датой
                        // «в лето такое-то, индикта третьяго»: числа года в обе
                        // стороны и разбор датировки перебором.
                        { href: "/chronology", label: messages.chronology },
                    ]}
                />
                <Link
                    href="/saints"
                    className={`cursor-pointer min-w-fit font-serif ${pathname?.includes(`/saints`) && `text-red-600`}`}
                >
                    {messages.saints}
                </Link>
                <WithRights
                    session={isAuth}
                    user={userStore}
                    isDevelopment={isDevelopment}
                    showButton={showAdmin === Boolean(true).toString()}
                    Component={() => (
                        <span className="inline-flex items-center gap-2">
                        <Link
                            href="/admin"
                            className={`cursor-pointer min-w-fit font-serif ${pathname?.includes(`/admin`) && `text-red-600`}`}
                        >
                            {messages.admin}
                        </Link>
                        <StatusBadges />
                        </span>
                    )}
                />
                {/* Отсюда начинается служебная половина: она прижата вправо,
                    и всё в ней — значками. */}
                <Link
                    href="/texting"
                    title={messages.transcription}
                    aria-label={messages.transcription}
                    className={`ml-auto cursor-pointer min-w-fit flex items-center ${pathname?.includes(`/texting`) && `text-red-600`}`}
                >
                    <PencilSquareIcon className="w-4 h-4" />
                </Link>
                <NewsLink icon />
                <Link
                    href="/search"
                    title={messages.search}
                    aria-label={messages.search}
                    className={`cursor-pointer min-w-fit flex items-center ${pathname === `/search` && `text-red-600`}`}
                >
                    <MagnifyingGlassIcon
                        className="w-4 h-4"
                    />
                </Link>
                <Link
                    href="/contact"
                    title={messages.feedback}
                    aria-label={messages.feedback}
                    className={`cursor-pointer min-w-fit flex items-center ${pathname === `/contact` && `text-red-600`}`}
                >
                    <EnvelopeIcon className="w-4 h-4" />
                </Link>
                <Link
                    href="/about"
                    title={messages.about}
                    aria-label={messages.about}
                    className={`cursor-pointer min-w-fit flex items-center ${pathname === `/about` && `text-red-600`}`}
                >
                    <InformationCircleIcon className="w-4 h-4" />
                </Link>
                {isAuth && (
                    <>
                        <NavPopover
                            title={messages.interfaceLanguage}
                            className="cursor-pointer min-w-fit flex items-center gap-0.5 font-serif text-sm"
                            trigger={<><GlobeAltIcon aria-hidden="true" className="w-4 h-4" />{locale.toUpperCase()}</>}
                        >
                            {(close) => UI_LOCALES.map(value => (
                                <button key={value} type="button" lang={value}
                                    aria-pressed={value === locale} disabled={savingLocale}
                                    onClick={() => void onChangeUiLocale(value, close)}
                                    className={`font-serif px-3 py-1 text-left hover:bg-amber-50 ${value === locale ? "text-red-600" : ""}`}
                                >
                                    {UI_LANGUAGE_NAMES[value]}
                                </button>
                            ))}
                        </NavPopover>
                        {localeError && <span role="alert" className="text-sm text-red-700">{messages.languageSaveFailed}</span>}
                    </>
                )}
                <Link
                    title={messages.settings}
                    aria-label={messages.settings}
                    href="/settings"
                    className={`cursor-pointer min-w-fit flex items-center ${pathname === `/settings` && `text-red-600`}`}
                >
                    <Cog6ToothIcon className="w-4 h-4" />
                </Link>
                {isAuth && <ProfileMenu />}
                {showButton === Boolean(true).toString() && isSessionResolved && (!isAuth ? (
                    <Link
                        href="/login"
                        title={messages.signIn}
                        aria-label={messages.signIn}
                        className={`cursor-pointer min-w-fit flex items-center ${pathname === `/login` && `text-red-600`}`}
                    >
                        <ArrowLeftOnRectangleIcon className="w-4 h-4" />
                    </Link>
                ) : (
                    <Link
                        href={"#"}
                        title={messages.signOut}
                        aria-label={messages.signOut}
                        onClick={onLogout}
                        className={`cursor-pointer min-w-fit flex items-center ${pathname === `/login` && `text-red-600`}`}
                    >
                        <ArrowRightOnRectangleIcon className="w-4 h-4" />
                    </Link>
                ))}
            </div>
        </div>
    )
};

export default NavMenu;
