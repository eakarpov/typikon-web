"""Export reading references (without Bible text) from the Synodal corpus."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
import sqlite3
import sys
import unicodedata


def memory_title(title):
    plain = "".join(c for c in unicodedata.normalize("NFD", title)
                    if not unicodedata.combining(c) or c == "\u0306")
    return tuple(re.findall(r"\w+", unicodedata.normalize("NFC", plain).lower()))


# Гл. 48: заголовки Соборника и Минеи могут различаться редакцией или
# сокращаться в Евангелии. Здесь указаны только явно опознанные службы.
MEMORY_TITLES = {
    "01-02": {"2": ["Прп Серафима Саровскаго", "Преподобнаго Серафима Саровскаго"]},
    "01-04": {"1-2": ["Собор святых 70-ти Апостол"]},
    "01-09": {"2": ["Иже во святых отца нашего Филиппа митрополита Московскаго"]},
    "01-11": {"1": ["Прп и богоноснаго отца нашего Феодосиа", "Преподобнаго и богоноснаго отца нашего Феодосиа"]},
    "01-16": {"1": ["Поклонение честных вериг"]},
    "01-17": {"1": ["Прп и богоноснаго отца нашего Антониа", "Преподобнаго и богоноснаго отца нашего Антониа"]},
    "01-20": {"1": ["Прп и богоноснаго отца нашего Евфимиа", "Преподобнаго и богоноснаго отца нашего Евфимиа"]},
    "01-24": {"4": ["Святей блаженней во Христе Ксении"]},
    "01-25": {"2": ["Иже во святых отца нашего Григориа Богослова"]},
    "01-27": {"1": ["Пренесение честных мощей во святых отца нашего Иоанна Златоустаго"]},
    "01-06": {"1": ["Святое Богоявление"]},
    "01-07": {"1": ["Собор честнаго и славнаго пророка", "Собор святаго славнаго пророка Предтечи"]},
    "01-30": {"1": ["Иже во святых отец наших триех святителей"]},
    "02-02": {"1": ["Сретение Господа Бога"]},
    "02-24": {"1": ["Первое и второе обретение честныя главы"]},
    "03-09": {"1": ["Святых великомученик четыредесяти"]},
    "03-25": {"1": ["Благовещение Пресвятыя Владычицы нашея"]},
    "04-23": {"1": ["Святаго славнаго великомученика"]},
    "05-02": {"4": ["Пренесение мощей святых мученик Бориса и Глеба"]},
    "05-03": {"2": ["Преставление преподобнаго отца нашего Феодосиа", "Преставление прп отца нашего Феодосиа"]},
    "05-07": {"1": ["Воспоминание на небеси явльшагося знамения"]},
    "05-08": {"1": ["Святаго Апостола и Евангелиста",
                    "Святаго славнаго и всехвальнаго Апостола и Евангелиста Иоанна Богослова"]},
    "05-09": {"1": ["Пренесение честных мощей иже во святых отца нашего Николаа"]},
    "05-11": {"1": ["Иже во святых отец наших равноапостольных Мефодиа и Кирилла"]},
    "05-12": {"3": ["Иже во святых отца нашего Ермогена патриарха Московскаго"]},
    "05-15": {"3": ["Убиение благовернаго царевича князя Димитриа"]},
    "05-19": {"7": ["Святаго великаго благовернаго князя Димитрия Донскаго"]},
    "05-20": {"1": ["Обретение честных мощей во святых отца нашего Алексиа",
                    "Обретение честных мощей иже во святых отца нашего Алексиа"]},
    "05-23": {"1": ["Обретение честных мощей иже во святых отца нашего Леонтиа"]},
    "05-25": {"1": ["Третие обретение честныя главы"]},
    "06-10": {"1": ["Иже во святых отца нашего Иоанна митрополита Тобольскаго"]},
    "06-11": {"2": ["Святых апостол Варфоломеа и Варнавы"]},
    "06-14": {"1": ["Святаго пророка Елиссеа"]},
    "06-15": {"2": ["Иже во святых отца нашего Ионы митрополита Московскаго"]},
    "06-23": {"1": ["В сий день празднуем сретение Пресвятыя Богородицы чудотворныя иконы Владимирския"]},
    "06-24": {"1": ["Рождество честнаго славнаго пророка Предтечи и Крестителя Иоанна"]},
    "06-25": {"2": ["Святых чудотворцев Муромских благовернаго князя Петра"]},
    "06-26": {"1": ["Явление иконы Пресвятыя Владычицы нашея Богородицы и Приснодевы Марии Тихфинския"]},
    "06-29": {"1": ["Святых славных и всехвальных первоверховных апостол Петра и Павла"]},
    "06-30": {"1": ["Собор святых славных и всехвальных апостол двоюнадесяти"]},
    "07-01": {"1": ["Святых и чудотворцев безсребреников Космы и Дамиана в Риме"]},
    "07-02": {"1": ["Положение честныя ризы Пресвятыя Владычицы нашея Богородицы"]},
    "07-03": {"1": ["Пренесение мощей во святых отца нашего Филиппа митрополита Московскаго"]},
    "07-15": {"1": ["Святаго равноапостола великаго князя Владимира"]},
    "07-22": {"1": ["Святыя мироносицы и равноапостольныя Марии Магдалины"]},
    "07-24": {"1": ["Сятых мученик Бориса и Глеба"]},
    "07-30": {"2": ["Святаго мученика Иоанна Воина"]},
    "08-02": {"1": ["Пренесение мощей святаго первомученика"]},
    "08-06": {"1": ["Преображение Господа Бога", "Святое Преображение"]},
    "08-15": {"1": ["Успение Пресвятыя Владычицы"]},
    "08-29": {"1": ["Усекновение честныя главы"]},
    "09-05": {"1": ["Святаго пророка Захарии отца Предтечева"]},
    "09-06": {"1": ["Воспоминание бывшаго в Колоссаех еже есть в Хонех"]},
    "09-08": {"1": ["Рождество Пресвятыя Владычицы нашея"]},
    "09-14": {"1": ["Всемирное Воздвижение"]},
    "09-26": {"1": ["Преставление св Ап и Евангелиста Иоанна Богослова",
                    "Преставление святаго Апостола и Евангелиста"]},
    "09-28": {"1": ["Прп отца нашего и исповедника Харитона"]},
    "10-03": {"1": ["Святаго священномученика Дионисиа Ареопагита"]},
    "10-09": {"1": ["Святаго Апостола Иакова Алфеова"]},
    "10-28": {"3": ["Иже во святых отца нашего Димитриа митрополита Ростовскаго"]},
    "10-29": {"2": ["Преподобнаго отца нашего Аврамиа архимандрита Ростовскаго", "Прп отца нашего Аврамиа архимандрита Ростовскаго"]},
    "11-01": {"1": ["Святых и чудотворцев безсребреников Космы и Дамиана иже от Асии"]},
    "11-05": {"1": ["Преставление иже во святых"]},
    "11-06": {"1": ["Преподобнаго и богоноснаго отца нашего Варлаама Новгородскаго",
                    "Прп и богоноснаго отца нашего Варлаама Новогородскаго"]},
    "11-16": {"1": ["Святаго Апостола и Евангелиста Матфеа"]},
    "11-21": {"1": ["Вход во храм Пресвятыя Богородицы"]},
    "11-30": {"1": ["Святаго Апостола Андреа Первозваннаго"]},
    "12-03": {"1": ["Преподобнаго отца нашего Саввы Сторожевскаго", "Прп отца нашего Саввы Сторожевскаго"]},
    "12-05": {"1": ["Преподонаго и богоноснаго отца нашего Саввы Освященнаго"]},
    "12-06": {"1": ["Иже во святых отца нашего Николаа", "Иже во святых отца нашего"]},
    "12-09": {"1": ["Зачатие святыя Анны егда зачат Святую Богородицу"]},
    "12-10": {"1": ["Святых мученик Мины Ермогена и Евграфа"]},
    "12-12": {"1": ["Преподобнаго отца нашего Спиридона чудотворца", "Прп отца нашего Спиридона чудотворца"]},
    "12-13": {"1": ["Святых великомученик Евстратиа Авксентиа Евгениа Мардариа и Ореста", "Святых великомученик"]},
    "12-21": {"2": ["Преставление во святых отца нашего Петра митрополита",
                    "Преставление иже во святых отца нашего Петра митрополита"]},
    "12-22": {"1-2": ["Святыя великомученицы Анастасии Узорешительницы"]},
    "12-25": {"1": ["Еже по плоти Рождество"]},
    "12-26": {"1": ["Собор Пресвятыя Богородицы"]},
    "12-28": {"1": ["Святых мученик дву тму в Никомидии сожженных"]},
    "12-29": {"1": ["Святых младенец 14 тысящ"]},
}

# В Соборнике чтения разных памятей могут наследовать один заголовок.
# Разделение по номерам здесь сверено по рубрикам главы 48 и заголовкам
# перед каждой группой в Соборнике. Ключ — слот и напечатанный номер.
READING_MEMORIES = {
    "01-01": {"1": {"apostleLiturgy": [254], "gospelLiturgy": [6]}, "2": {"gospelMatins": [36]}},
    "01-10": {"3": {"apostleLiturgy": [318], "gospelLiturgy": [36], "gospelMatins": [35]},
              "1": {"apostleLiturgy": [151], "gospelLiturgy": [34]}},
    "01-14": {"1-2": {"apostleLiturgy": [131], "gospelLiturgy": [104], "gospelMatins": [34]}},
    "02-12": {"1": {"apostleLiturgy": [240], "gospelLiturgy": [54], "gospelMatins": [4]},
              "3": {"gospelLiturgy": [24]}},
    "05-21": {"3": {"apostleLiturgy": [200], "gospelLiturgy": [35], "gospelMatins": [36]},
              "1": {"apostleLiturgy": [240], "gospelLiturgy": [54], "gospelMatins": [4]}},
    "06-09": {"1": {"apostleLiturgy": [334], "gospelLiturgy": [11]},
              "2": {"apostleLiturgy": [213], "gospelLiturgy": [24]}},
    "06-18": {"1": {"apostleLiturgy": [240], "gospelLiturgy": [54], "gospelMatins": [4]},
              "2": {"gospelLiturgy": [52]}},
    "06-19": {"1": {"apostleLiturgy": [77], "gospelLiturgy": [48], "gospelMatins": [67]},
              "2": {"apostleLiturgy": [318], "gospelLiturgy": [36], "gospelMatins": [35]}},
    "06-28": {"1": {"apostleLiturgy": [240], "gospelLiturgy": [54], "gospelMatins": [4]},
              "3": {"apostleLiturgy": [213], "gospelLiturgy": [24], "gospelMatins": [43]}},
    "07-04": {"4": {"apostleLiturgy": [99], "gospelLiturgy": [52], "gospelMatins": [36]},
              "5": {"apostleLiturgy": [334], "gospelLiturgy": [24], "gospelMatins": [43]}},
    "08-01": {"1": {"gospelLiturgy": [60]}, "1-2": {"gospelLiturgy": [38]}},
    "09-01": {"1": {"apostleLiturgy": [282], "gospelLiturgy": [13]},
              "1-2": {"apostleLiturgy": [258], "gospelLiturgy": [43]}},
    "10-01": {"1": {"apostleLiturgy": [320], "gospelLiturgy": [54], "gospelMatins": [4]},
              "2": {"gospelLiturgy": [51]}},
    "11-25": {"2": {"apostleLiturgy": [320], "gospelLiturgy": [54]},
              "1": {"apostleLiturgy": [246], "gospelLiturgy": [11]}},
    "11-27": {"1": {"apostleLiturgy": [320], "gospelLiturgy": [54], "gospelMatins": [4]},
              "2": {"gospelLiturgy": [50]}},
}

REVIEW = Path(__file__).with_name("tipikon-memory-review.json")


def tipikon_day_source(month, day):
    month_in_book = (month - 9) % 12 + 1
    return f"https://azbyka.ru/otechnik/Pravoslavnoe_Bogosluzhenie/tipikon/48#48_{month_in_book}_{day}"


def memory_review(fixed, labels, dates):
    reviewed = json.loads(REVIEW.read_text(encoding="utf-8"))
    for key, entry in reviewed.items():
        month, day = map(int, key.split("-"))
        matched = set()
        for decision in entry["readings"]:
            slot = decision["slot"]
            rows = fixed[key][slot]
            row = next((r for r in rows if id(r) not in matched
                        and all(r[field] == decision[field] for field in ("address", "number"))
                        and r["letter"] == decision.get("letter")
                        and r["half"] == decision.get("half", False)), None)
            if row is None:
                raise ValueError(f"No matching Sobornik row: {key}: {decision}")
            matched.add(id(row))
            memories = decision.get("memories", [])
            if any(dates.get(memory) != (month, day) for memory in memories):
                raise ValueError(f"Memory is outside its date: {key}: {decision}")
            if decision.get("status") == "otherService":
                rows.remove(row)
                continue
            if not memories:
                row.pop("memoryId", None)
                continue
            if len(memories) == 1:
                row["memoryId"] = memories[0]
                row["title"] = labels[memories[0]]
            else:
                row.pop("memoryId", None)
                row["memories"] = [{"id": memory, "title": labels[memory]} for memory in memories]
            if "title" in decision:
                row["title"] = decision["title"]
            if entry["basis"] == "typikon":
                row["source"] = tipikon_day_source(month, day)
            if entry.get("source"):
                row["source"] = entry["source"]
            if entry.get("requiresSelection"):
                row["requiresSelection"] = True
            if variant := decision.get("variant"):
                if variant not in {"theophanyEve", "nativityEveWeekday", "meetingLeaveTaking"}:
                    raise ValueError(f"Unknown reading variant: {variant}")
                row["variant"] = variant
                if variant == "theophanyEve":
                    row.update(address="bible:1-korinfyanam.9.19-27", half=False)


def build(db, rules_source):
    sys.path.insert(0, str(rules_source.resolve()))
    import sobor
    index = sobor.zachala_index(db)
    known = sobor.scriptures_of(db)
    positions = dict(sobor.SLOT_OF)
    unresolved = []

    def reading(book, scripture, number, letter, half, end, title, source, address=None):
        if not number:
            return None
        found = sobor.resolve_zachalo(db, book, scripture, number, letter,
                                      index, known, ot_polu=bool(half), ref=address)
        if not found or not (ref := sobor.address_of_ref(found[1])) or (end and end != number):
            unresolved.append([book, scripture, number, letter, title, source, end])
            return None
        return dict(address=ref, number=number, letter=letter, half=bool(half), title=title, source=source)

    fixed, movable = {}, {}
    sql = """SELECT d.month,d.day,d.title,d.source_url,d.book,i.kind,i.service,
                    i.scripture_book,i.zachalo,i.zachalo_letter,i.ot_polu,i.zachalo_end,i.context,d.zri,d.movable
              FROM sobor_days d JOIN sobor_items i USING(day_id)
              WHERE i.alt=0 AND i.kind IN ('apostol','evangelie')
              ORDER BY d.month,d.day,d.seq,i.seq"""
    for month, day, title, source, book, kind, service, scripture, number, letter, half, end, context, zri, moving in db.execute(sql):
        movable_rule = sobor.MOVABLE_RULES.get(sobor._norm(title)) if day is None else None
        if not movable_rule and (month is None or day is None or zri or moving):
            continue
        if service == "На утрени и литургии":
            service = "На утрени и на литургии"
        slots = [positions[p] for p, spec in sobor.POSITION_OF.items()
                 if (book, kind) == spec[:2] and service in spec[2]]
        if not slots:
            continue
        if (month, day, book, scripture, number) == (5, 2, "apostol", "к римляном", 49):
            number, source = 99, "https://azbyka.ru/otechnik/Pravoslavnoe_Bogosluzhenie/prokimny-i-alliluarii/"
        if (month, day, book, scripture, number) == (5, 8, "apostol", "в Деяниих", 68):
            scripture, source = "от Иоаннова соборнаго послания", "https://predanie.ru/book/101747-tipikon/?chapter=chapter_57"
        row = reading(book, scripture, number, letter, half, end, context or title, source)
        if row:
            if movable_rule:
                day_slots = movable.setdefault(title, dict(rule=movable_rule, slots={}))["slots"]
            else:
                day_slots = fixed.setdefault(f"{month:02}-{day:02}", {})
            for slot in slots:
                day_slots.setdefault(slot, []).append(dict(row))

    memory_candidates, memory_labels, memory_dates = {}, {}, {}
    for memory, month, day, title, variant in db.execute("""SELECT memory_id,month,day,label,variant_of FROM memories
          WHERE book='menaion' AND label IS NOT NULL ORDER BY memory_id"""):
        memory_labels[memory] = title
        memory_dates[memory] = (month, day)
        if memory.startswith("mineya-") and not memory.endswith("-cycle") and variant is None:
            memory_candidates.setdefault(f"{month:02}-{day:02}", {})[memory] = memory_title(title)

    for key, slots in fixed.items():
        candidates = memory_candidates.get(key, {})
        aliases = {memory_title(label): f"mineya-{key}-{suffix}"
                   for suffix, labels in MEMORY_TITLES.get(key, {}).items() for label in labels}
        by_reading = {(slot, number): f"mineya-{key}-{suffix}"
                      for suffix, groups in READING_MEMORIES.get(key, {}).items()
                      for slot, numbers in groups.items() for number in numbers}
        assert (set(aliases.values()) | set(by_reading.values())) <= set(candidates), key
        for slot, refs in slots.items():
            groups = Counter(memory_title(ref["title"]) for ref in refs)
            for ref in refs:
                words = memory_title(ref["title"])
                if memory := by_reading.get((slot, ref["number"])):
                    ref.update(memoryId=memory, title=memory_labels[memory])
                    continue
                if groups[words] > 1:
                    continue
                explicit = {memory for title, memory in aliases.items() if words[:len(title)] == title}
                matches = explicit or {memory for memory, title in candidates.items()
                                       if words == title or (len(words) >= 5 and title[:len(words)] == words)}
                if len(matches) == 1:
                    ref["memoryId"] = matches.pop()

    memory_review(fixed, memory_labels, memory_dates)
    # 5 января, вечерня с литургией. Зачало дано Типиконом прямо.
    eve = fixed["01-05"].setdefault("gospelLiturgy", [])
    if not any(row["number"] == 9 for row in eve):
        memory = "mineya-01-05-1"
        row = reading("evangelie", "Луки", 9, None, False, None,
                      memory_labels[memory], tipikon_day_source(1, 5))
        if not row:
            raise ValueError("Luke 9 did not resolve")
        eve.append(dict(row, memoryId=memory, variant="theophanyEve"))
    # Воскресная рубрика отдания Сретения указывает оба чтения праздника.
    # Рядовая запись Евангелия под 9 февраля оставляет только «дне».
    meeting = next(ref for ref in fixed["02-02"]["gospelLiturgy"] if ref["number"] == 7)
    memory = "mineya-02-09-cycle"
    fixed["02-09"].setdefault("gospelLiturgy", []).append(dict(
        meeting, memoryId=memory, title=memory_labels[memory],
        source=tipikon_day_source(2, 9), variant="meetingLeaveTaking"))
    # Лк. 62 стоит под тем же общим заголовком Даниила и отроков, что Евр. 330.
    daniel = fixed["12-17"]
    common = next(ref for ref in daniel["apostleLiturgy"] if ref["number"] == 330)
    gospel = next(ref for ref in daniel["gospelLiturgy"] if ref["number"] == 62)
    gospel.pop("memoryId", None)
    gospel["memories"] = common["memories"]
    # Под 26 октября второе зачало стоит в той же строке Апостола,
    # после зачала трясения. Разбор собрал из этой строки только первое.
    october = fixed["10-26"]["apostleLiturgy"]
    if not any(row["number"] == 292 for row in october):
        memory = "mineya-10-26-1"
        row = reading("apostol", "к Тимофею", 292, None, False, None,
                      memory_labels[memory], tipikon_day_source(10, 26))
        if not row:
            raise ValueError("2 Timothy 292 did not resolve")
        october.append(dict(row, memoryId=memory))

    # Зачала, которые Соборник опустил в статьях с несколькими памятями.
    # Число, начало и адрес сверены по соответствующему дню главы 48.
    for memory, slot, scripture, number, half, address in (
        ("mineya-02-12-3", "apostleLiturgy", "ко евреем", 335, False, "bible:evreyam.13.17-21"),
        ("mineya-06-18-2", "apostleLiturgy", "Деяний", 29, False, "bible:deyaniya.12.1-11"),
        ("mineya-08-01-1-2", "apostleLiturgy", "ко евреем", 330, False, "bible:evreyam.11.33-12.2"),
        ("mineya-10-01-2", "apostleLiturgy", "Деяний", 21, True, "bible:deyaniya.9.10-19"),
        ("mineya-11-27-2", "apostleLiturgy", "ко ефесеем", 233, False, "bible:efesyanam.6.10-17"),
        ("mineya-11-28-1", "gospelLiturgy", "Матфея", 37, False, "bible:matfeya.10.23-31"),
        ("mineya-12-20-1-2", "gospelLiturgy", "Марка", 41, False, "bible:marka.9.33-41"),
    ):
        month, day = memory_dates[memory]
        key = f"{month:02}-{day:02}"
        assert memory.startswith(f"mineya-{key}-"), memory
        book = "apostol" if slot == "apostleLiturgy" else "evangelie"
        row = reading(book, scripture, number, None, half, None,
                      memory_labels[memory], tipikon_day_source(month, day), address)
        if not row or row["address"] != address:
            raise ValueError(f"{key}: {book} {scripture} {number} did not resolve to {address}")
        refs = fixed[key].setdefault(slot, [])
        if not any(r["address"] == address and r.get("memoryId") == memory for r in refs):
            refs.append(dict(row, memoryId=memory))

    # Субботнее навечерие: Соборник ставит Гал. 207 и Мф. 53 на
    # литургию, а главная рубрика Типикона оставляет ту же пару на вечерне.
    memory = "mineya-12-24-1"
    for slot, book, scripture, number, address in (
        ("apostleLiturgy", "apostol", "к галатом", 207, "bible:galatam.3.15-22"),
        ("gospelLiturgy", "evangelie", "Матфея", 53, "bible:matfeya.13.31-36"),
    ):
        source = "https://liturgikon.com/bu/2024-01-06"
        row = reading(book, scripture, number, None, False, None, memory_labels[memory], source, address)
        assert row and row["address"] == address
        fixed["12-24"][slot].append(dict(row, memoryId=memory, variant="nativityEveSaturday"))

    # Гл. 48, 18 декабря: Гал. 205 вместе с Лк. 72.
    nativity_saturday = next(entry for entry in movable.values() if tuple(entry["rule"]) == ("subbota_pred", 12, 25))
    row = reading("apostol", "к галатом", 205, None, False, None,
                  "Суббота пред Рождеством Христовым", tipikon_day_source(12, 18), "bible:galatam.3.8-12")
    assert row and row["address"] == "bible:galatam.3.8-12"
    nativity_saturday["slots"].setdefault("apostleLiturgy", [row])

    # Это дополнение к Соборнику, отсутствующее в историческом тексте главы 48.
    # Дата по определению 2013 года, зачала по утверждённому последованию.
    martyrs = movable["Неделя от 23-го месяца сего,"]
    martyrs["rule"] = ("sunday_near", 1, 25)
    title = "Собор новомучеников и исповедников Церкви Русской"
    source = "https://patriarchia.ru/bu/2025-02-09"
    row = reading("apostol", "к римляном", 99, None, False, None,
                  title, source, "bible:rimlyanam.8.28-39")
    assert row and row["address"] == "bible:rimlyanam.8.28-39"
    martyrs["slots"]["apostleLiturgy"] = [row]
    gospel, = martyrs["slots"]["gospelLiturgy"]
    gospel.update(title=title, source=source, numberEnd=106, address="bible:luki.21.8-19")

    unlinked = {
        key: sorted(titles) for key, slots in fixed.items()
        if (titles := {ref["title"] for refs in slots.values() for ref in refs
                       if not (ref.get("memoryId") or ref.get("memories"))})
    }

    services = {}
    for memory, month, day, title, data in db.execute("""SELECT m.memory_id,m.month,m.day,m.label,w.data_json
               FROM memories m JOIN weekday_book_views w USING(memory_id)
               WHERE m.book='menaion' ORDER BY m.month,m.day,m.memory_id"""):
        data = json.loads(data)
        for position, refs in data.get("readings", {}).items():
            if position not in positions:
                continue
            for ref in refs:
                row = reading(ref["book"], ref.get("scripture"), ref.get("zachalo"),
                              ref.get("letter"), ref.get("ot_polu"), ref.get("zachalo_end"),
                              title, data.get("url"), ref.get("ref"))
                if row:
                    row["memoryId"] = memory
                    service = services.setdefault(memory, dict(month=month, day=day, title=title, slots={}))
                    service["slots"].setdefault(positions[position], []).append(row)

    # В Минее прямое «Апостол Деяний» без предлога пропущено в снимке SQLite.
    stephen = services["mineya-11-11-4"]
    row = reading("apostol", "Деяний", 29, None, False, None, stephen["title"],
                  "https://azbyka.ru/otechnik/Pravoslavnoe_Bogosluzhenie/mineja-nojabr/11_4",
                  "bible:deyaniya.12.1-11")
    assert row and row["address"] == "bible:deyaniya.12.1-11"
    stephen["slots"].setdefault("apostleLiturgy", [dict(row, memoryId="mineya-11-11-4")])

    regular = {}
    for week, weekday, book, scripture, number, letter, half, end, source in db.execute("""
        SELECT d.week,d.weekday,d.book,i.scripture_book,i.zachalo,i.zachalo_letter,
               i.ot_polu,i.zachalo_end,d.source_url
          FROM skazanie_days d JOIN skazanie_items i USING(day_id)
         WHERE d.period='po-pyatidesyatnitse'
           AND ((i.kind='apostol' AND d.book='apostol') OR (i.kind='evangelie' AND d.book='evangelie'))
           AND (i.service IS NULL OR i.service LIKE 'На литургии%')
         ORDER BY d.week,d.weekday,i.seq"""):
        row = reading(book, scripture, number, letter, half, end, "", source)
        if row:
            slot = "apostleLiturgy" if book == "apostol" else "gospelLiturgy"
            regular.setdefault(f"{week}:{weekday}", {}).setdefault(slot, []).append(row)

    beginnings = [list(row) for row in db.execute("""SELECT z.pascha_month,z.pascha_day,
                 s.stolp,s.starts_month,s.starts_day,s.leap_month,s.leap_day
                 FROM tipikon_zryachaya z JOIN tipikon_zryachaya_stolpy s USING(klyuch)
                 ORDER BY z.pascha_month,z.pascha_day,s.stolp""")]
    stolpy = [list(row) for row in db.execute("SELECT stolp,tone,evangelie FROM tipikon_stolpy ORDER BY stolp,tone")]
    assert len(beginnings) == 210 and len(stolpy) == 48
    return dict(fixed=fixed, movable=movable, services=services, regular=regular,
                unlinkedMemories=unlinked,
                beginnings=beginnings, stolpy=stolpy, unresolved=unresolved)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, required=True)
    parser.add_argument("--rules-source", type=Path, default=Path("../typikon-rules/src"))
    parser.add_argument("--output", type=Path, default=Path("src/data/bible/tipikon-readings.json"))
    args = parser.parse_args()
    with sqlite3.connect(args.db.resolve().as_uri() + "?mode=ro", uri=True) as db:
        data = build(db, args.rules_source)
    args.output.parent.mkdir(exist_ok=True, parents=True)
    # One line per date or book record keeps changes to one appointment local in a diff.
    sections = []
    for key, value in data.items():
        if isinstance(value, dict):
            lines = [f"    {json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}"
                     for k, v in value.items()]
            sections.append(f'  "{key}": {{\n' + ",\n".join(lines) + "\n  }")
        else:
            sections.append(f'  "{key}": ' + json.dumps(value, ensure_ascii=False))
    args.output.write_text("{\n" + ",\n".join(sections) + "\n}\n", encoding="utf-8")
    print(f"{len(data['fixed'])} dates, {len(data['services'])} individually addressed services, {len(data['unresolved'])} unresolved references")
