import MyTempleSelection from '@/app/components/MyTempleSelection';
import {getAcceptedTextingCount, getItem} from "@/app/profile/api";
import {cookies} from "next/headers";
import {readSessionPayload} from "@/lib/authorize/sessions";
import Link from "next/link";
import ProfileReadingSettingsLink from "./ProfileReadingSettingsLink";
import Content from "@/app/profile/Content";
import Logins from "@/app/profile/Logins";
import {isYandexConfigured} from "@/lib/authorize/yandex";
import {getAllUserNotes} from "@/app/api/user-notes/service";
import SidePanel from "@/app/profile/SidePanel";
import {listTokens} from "@/app/api/api-tokens/service";
import { capsOf, roleLabels } from "@/lib/rights";
import MyTemples from "@/app/profile/MyTemples";
import { countPersons } from "@/lib/pomyannik/service";
import { commemoratorOf } from "@/lib/pomyannik/commemorators";
import { countUnread } from "@/lib/pomyannik/zapiski";

const ProfilePage = async () => {
    const cookie = (await cookies()).get('session')?.value;
    const session = await readSessionPayload(cookie);

    if (!session) {
        return (
            <div>
                Ошибка
            </div>
        );
    }

    const [item] = await getItem(session!.userId as string);

    if (!item) {
        return (
            <div>
                Пользователь не найден
            </div>
        )
    }

    const [acceptedTextingCount] = await getAcceptedTextingCount(session!.userId as string);
    const pomyannikCount = await countPersons(session!.userId as string);
    const commemorator = await commemoratorOf(session!.userId as string);
    const unreadNotes = commemorator ? await countUnread(session!.userId as string) : 0;
    const userNotes = await getAllUserNotes(session!.userId as string);
    const apiTokens = await listTokens(session!.userId as string);

    // На широком экране — две колонки: слева свои данные, справа вкладки с длинными
    // перечнями. До lg колонки складываются в одну и порядок остаётся прежним.
    return (
        <div className="flex flex-col lg:flex-row lg:items-start gap-8 py-4">
            <div className="flex flex-col gap-2 lg:w-1/2">
                <p>
                    Пользователь {item.id}
                </p>
                <p>
                    Принято ваших отекстовок: {acceptedTextingCount}
                </p>
                <p>
                    <Link href="/texting">
                        Помочь с отекстовкой
                    </Link>
                </p>
                {/* ПОМЯННИК ССЫЛКОЙ ИЗ ПРОФИЛЯ, а не вкладкой в нём: в профиль
                    заходят раз в год за своими данными, а в помянник — между
                    службами, и жить он должен своей страницей. Отсюда о нём
                    узнают те, кто ещё не знает */}
                <p>
                    <Link href="/pomyannik">
                        Помянник{pomyannikCount > 0 ? ` (${pomyannikCount})` : ""}
                    </Link>
                </p>
                {/* Приём записок виден только тому, кому он открыт: заявку
                    подают со страницы приёма, а не отсюда */}
                {commemorator && (
                    <p>
                        <Link href="/pomyannik/prinyatye">
                            Поданные записки{unreadNotes > 0 ? ` (${unreadNotes})` : ""}
                        </Link>
                    </p>
                )}
                <Content item={item} />
                <ProfileReadingSettingsLink />
                {/* Входы отдельным блоком: их не набирают, их привязывают, и
                    каждая привязка — разговор с провайдером, а не поле формы */}
                <Logins
                    auth={item.auth}
                    googleApp={process.env.GOOGLE_APP!}
                    googleAppLegacy={process.env.GOOGLE_APP_OLD ?? process.env.GOOGLE_APP!}
                    telegramBot={process.env.TELEGRAM_BOT_NAME || "typikonBot"}
                    hasYandex={isYandexConfigured()}
                />
                {/* СВОИ ХРАМЫ. Ответственный входил на сайт и не видел, чем
                    ведает: до собственного расписания добирался через
                    указатель храмов, как посторонний */}
                <MyTempleSelection />
                <MyTemples userId={item.id} />
                {capsOf(item).size > 0 && (
                    <div>
                        <p>
                            Вы можете: {roleLabels(item.roles).join(", ") || "править содержимое"}. <Link href="/admin">Админка</Link>
                        </p>
                        <Link href="/admin/corrections">
                            <span>
                                Отчеты об ошибках
                            </span>
                        </Link>
                    </div>
                )}
            </div>
            <div className="lg:w-1/2">
                <SidePanel notes={userNotes as any} tokens={apiTokens} />
            </div>
        </div>
    );
};

export  default ProfilePage;
