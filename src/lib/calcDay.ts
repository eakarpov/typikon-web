import {orthodoxEaster} from "date-easter";
import {getTriodicItem} from "@/pages/api/calc/getTriodion";
import {getCalendarItem} from "@/pages/api/calc/getCalenar";
import {TextType} from "@/utils/texts";
import clientPromise from "@/lib/mongodb";
import {addSeasonalMatins} from "@/lib/seasonalMatins";
import {resolveDayPericopes} from "@/lib/pericopes";
import {computeLectionaryYear} from "@/utils/lectionaryCycle";
import {getDayMemories, IDayMemories} from "@/lib/signs/dayMemories";
import {easterDateUtc, getWeekAndDay, typeForPenticostWeek} from "@/utils/movableCycle";
import {civilAt, civilDate, parseCivilDate} from "@/lib/menology";
import {jdnToJulian} from "@/utils/chronology";
import {calculateTipikonReadings, completeRegularReadings, tipikonRegularWeeks, TIPIKON_SCRIPTURE_SLOTS, tipikonWeek} from "@/lib/tipikonReadings";

export interface ICalcDayResult {
    day: any;
    date: Date;
    search: any;
    memories: IDayMemories;
}

// Единая точка расчета "дня" (мердж подвижной Триоди и неподвижного календаря) —
// используется и /api/calc (для Калькулятора и виджета "Сегодня" на главной), и
// SSR-страницей /calculator/[date].
export const getMovableDay = async (dateStr: string) => {
    const dateObj = new Date(dateStr);
    const easter = orthodoxEaster(dateObj.getUTCFullYear());
    const prevDateObj = new Date(dateStr);
    prevDateObj.setUTCFullYear(prevDateObj.getUTCFullYear() - 1);
    const prevEaster = orthodoxEaster(prevDateObj.getUTCFullYear());
    const easterDate = easterDateUtc(easter);
    const prevEasterDate = easterDateUtc(prevEaster);

    const searchTriodion = getWeekAndDay(dateObj, easterDate, prevEasterDate);
    const jdn = parseCivilDate(dateStr);
    const churchDate = jdn === null ? dateObj : new Date(civilDate(jdnToJulian(jdn)) + "T00:00:00Z");
    const foundTriodicDay = await getTriodicItem(searchTriodion);
    let triodicDay = foundTriodicDay;
    const cycle = searchTriodion.pentecostAnchorYear && computeLectionaryYear(searchTriodion.pentecostAnchorYear);
    const rows = jdn !== null && cycle ? tipikonRegularWeeks(jdn, searchTriodion.week, cycle) : null;

    // Седмицы с 34-й по счёту своего шаблона в базе не имеют: лекционарий кончается
    // 33-й, а дальше — крещенская отступка, то есть повтор уже читанных седмиц.
    // Прежде на такие дни подвижная часть пропадала вовсе. Теперь день целиком
    // берётся из той седмицы, которая по отступке читается, — и об этом сказано в
    // названии, чтобы «седмица 30-я» в конце января не выглядела ошибкой счёта.
    if (!triodicDay && rows && searchTriodion.week > 33) {
        const repeated = rows.apostle;
        if (repeated) {
            triodicDay = await getTriodicItem({
                week: repeated, day: searchTriodion.day, type: typeForPenticostWeek(repeated),
            });
            if (triodicDay?.name) {
                triodicDay.name = `${triodicDay.name} (по счёту седмица ${searchTriodion.week}-я: крещенская отступка)`;
            }
        }
    }

    // Отступка/преступка: зачало Евангелия/Апостола на Литургии может относиться
    // не к календарной позиции недели (searchTriodion.week), а к более ранней/поздней
    // канонической неделе — см. src/utils/lectionaryCycle.ts. Остальные поля дня
    // (кафизмы, тропари и т.п.) при этом продолжают браться из календарной позиции.
    if (jdn !== null && rows) {
        const {gospel: effectiveGospelWeek, apostle: effectiveApostleWeek} = rows;
        triodicDay = {...triodicDay};

        if (effectiveGospelWeek && effectiveGospelWeek !== searchTriodion.week) {
            const gospelSource = await getTriodicItem({
                week: effectiveGospelWeek, day: searchTriodion.day, type: typeForPenticostWeek(effectiveGospelWeek),
            });
            triodicDay.gospelLiturgy = gospelSource?.gospelLiturgy;
        }
        if (effectiveApostleWeek && effectiveApostleWeek !== searchTriodion.week) {
            const apostleSource = await getTriodicItem({
                week: effectiveApostleWeek, day: searchTriodion.day, type: typeForPenticostWeek(effectiveApostleWeek),
            });
            triodicDay.apostleLiturgy = apostleSource?.apostleLiturgy;
        }
        triodicDay = {...triodicDay, ...completeRegularReadings(triodicDay, jdn,
            effectiveGospelWeek, effectiveApostleWeek)};
    }
    return { triodicDay, churchDate, searchTriodion };
};

export const calcDay = async (dateStr: string, lang: string): Promise<ICalcDayResult | null> => {
    const requested = new Date(dateStr);
    if (!Number.isFinite(+requested)) return null;
    const isoDate = requested.toISOString().slice(0, 10);
    const jdn = parseCivilDate(isoDate);
    if (jdn === null) return null;
    const {month, day: dayOfMonth} = jdnToJulian(jdn);
    const { triodicDay, churchDate, searchTriodion } = await getMovableDay(isoDate);
    const [calendarDay, memories] = await Promise.all([
        getCalendarItem(month, dayOfMonth),
        getDayMemories(month, dayOfMonth),
    ]);
    const client = await clientPromise;
    const db = client.db("typikon");
    const rankDates = [...new Set([jdn, ...tipikonWeek(jdn)])];
    const signs = await db.collection<{month:number; date:number; sign:string}>("signs").find({
        isDefault: true, signConditional: {$ne: true},
        $or: rankDates.map((day) => {
            const julian = jdnToJulian(day);
            return {month: julian.month, date: julian.day};
        }),
    }, {projection: {_id: 0, month: 1, date: 1, sign: 1}, sort: {order: 1}}).toArray();
    const ranks = new Map(rankDates.flatMap((day) => {
        const julian = jdnToJulian(day);
        const sign = signs.find(row => row.month === julian.month && row.date === julian.day);
        return sign ? [[day, sign] as const] : [];
    }));
    const scripture = await calculateTipikonReadings({
        jdn, movable: triodicDay, fixed: calendarDay, ranks,
        loadRegular: async day => (await getMovableDay(civilAt(day))).triodicDay,
    });
    const finish = async (day: any) => {
        const merged = {...day};
        for (const slot of TIPIKON_SCRIPTURE_SLOTS) delete merged[slot];
        Object.assign(merged, scripture);
        return {
            day: await resolveDayPericopes(db, await addSeasonalMatins(
                db, isoDate, merged,
                memories.default?.order === 0 ? memories.default.sign : undefined,
            ), lang),
            date: churchDate,
            search: searchTriodion,
            memories,
        };
    };

    if (!calendarDay && !triodicDay) {
        const result = await finish({});
        return Object.keys(result.day).length > 0 ? result : null;
    }
    if (!calendarDay || !triodicDay) return finish(triodicDay ?? calendarDay);
    const day = {...triodicDay};

    Object.values(TextType).map((tType) => {
        if (TIPIKON_SCRIPTURE_SLOTS.some(slot => slot === tType)) return;
        if (tType === TextType.SONG_6) {
            // after 6-th song Prologue is read, that's it can be added to triodic readings or not
            if (day.song6) {
                day.song6.items = [
                    ...(calendarDay.song6?.items || []),
                    ...day.song6.items,
                ]
            } else if (calendarDay.song6) {
                day.song6 = {...calendarDay.song6};
            }
        } else {
            // if polyeleos - 3-d song and polyeleos readings are replaced by readings of saint
            // in holidays - all triodic parts are replaced by holiday readings
            // P.S. are there some other cases?
            if (calendarDay[tType]?.items) {
                day[tType] = calendarDay[tType];
            }
        }
    });

    return finish(day);
};
