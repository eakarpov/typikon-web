# Выкладка службы сборки последования (проект typikon-rules).
#
# Скрипт живёт здесь, а не в typikon-rules, по той же причине, что и остальные
# release-*: тут лежат доступы к серверу (.env.release.<ключ>) и весь порядок выкладки.
#
# Едут src/, rules/ и spec/registry/ — код сборки, правила устава и словари
# адресов, которые сборка читает на ходу. Опубликованные файлы читалок
# из Git также читаются на сервере. Сырые выгрузки и промежуточный разбор
# обрабатываются при подготовке корпуса для release:rules-db.
#
# Порядок: сперва корпус (npm run release:rules-db), потом эта служба.
#
# Цель — ключом (release-target.sh):
#     npm run release:ordo
#     npm run release:ordo -- --target test

set -e
. "$(dirname "$0")/release-target.sh"

RULES_SRC=${RULES_SRC:-../typikon-rules}
# Рядом с сайтом и корпусом, а не в домашнем каталоге: служба системная, и
# принадлежать одному человеку ей незачем. Рядом, а не внутри typikon-web —
# там своё рабочее дерево git со своей сборкой. Задаётся в файле цели
# (ORDO_REMOTE), по умолчанию выводится из каталога сайта.
REMOTE_DIR=$ORDO_REMOTE

if [ ! -f "$RULES_SRC/src/ordo_service.py" ]; then
    echo "нет $RULES_SRC/src/ordo_service.py — не найден проект typikon-rules"
    exit 1
fi

# Окружение — вместе со службой: сайт узнаёт адрес службы из ORDO_SERVICE_URL,
# и без него раздел последования скажет, что сборка недоступна, хотя она уже
# поднята.
put_env

# Снимок Псалтири едет вместе со службой, хотя raw/ вообще-то не ездит.
#
# Причина: Псалтирь мы не разбирали своим парсером и берём готовой — из Монги
# либо из этого снимка. На сервере Монга есть, но драйвера к ней нет (pymongo
# не установлен, и ставить его ради одного файла незачем), поэтому остаётся
# снимок. Без него галочка «тексты псалмов» молча даёт пустые места.
#
# Снимка может не быть и локально — тогда просто не поедет: службу это не
# ломает, псалмы останутся пустыми ровно как сейчас.
# Список — МАССИВОМ, а не строкой. Строку из нескольких путей bash разбил бы
# по пробелам, zsh не разбил бы вовсе, и в одном из шеллов всё уехало бы одним
# аргументом с переводом строки внутри: zip такого файла не найдёт и промолчит,
# а на сервере это выглядело бы как «псалмы почему-то пустые».
PSALTER=()
for f in "$RULES_SRC"/raw/psaltir-*.json; do
    [ -e "$f" ] && PSALTER+=("raw/$(basename "$f")")
done

if [ ${#PSALTER[@]} -gt 0 ]; then
    echo "  Псалтирь: ${PSALTER[*]}"
else
    echo "  Псалтири нет в raw/ — «тексты псалмов» на сервере останутся пустыми"
fi

# Файлы выпущенных читалок явно добавлены в Git. Локальные черновики,
# старые сборки и исходные PDF в этот список не попадают.
LIBRARY_FILES=()
while IFS= read -r -d '' file; do
    LIBRARY_FILES+=("$file")
done < <(git -C "$RULES_SRC" ls-files -z -- parsed/library)

rm -f ordo.zip
# spec/registry — словари адресов (координаты книг, роли, места): их читает
# сборка на ходу (src/address.py, formula.py, memory_address.py), и без них
# службы с памятями падали на сервере FileNotFoundError. Остальной spec/ —
# текст спецификации, службе он не нужен.
# VERSION — номер версии: служба читает его один раз на старте и отдаёт
# в /health и заголовке X-Ordo-Version. Без файла она смиренно называется
# 0.0.0, и контроль не отличит свежую выкладку от прежней.
(cd "$RULES_SRC" && zip -rX - src rules spec/registry VERSION "${PSALTER[@]}" "${LIBRARY_FILES[@]}" \
    --exclude 'src/__pycache__/*' 'src/data.db' 'src/viewer/*') > ordo.zip
echo "поехало: $(du -h ordo.zip | cut -f1)"

scp_put ordo.zip "ordo.zip"
scp_put "$RULES_SRC/typikon-ordo.service" "typikon-ordo.service"

ssh_run "REMOTE_DIR='$REMOTE_DIR' bash -s" < "$RELEASE_DIR/ordo-remote.sh"

# КЭШ ОТВЕТОВ УСТАВА СБРАСЫВАЕТСЯ ЗДЕСЬ. Сайт держит ответ движка на дату час
# (тег `ordo`: трапеза, а дальше и всё, что встанет на движок). Правила устава
# только что переехали — и без этого сброса сайт до часа отвечал бы прежними,
# причём именно в тот час, когда правку и пришли посмотреть.
#
# Токен берётся из файла окружения ЦЕЛИ, а не из оболочки: в оболочке его нет,
# и раньше заголовок уходил пустым. Ручка на пустой токен отвечает 404 — и
# отвечает успешно с точки зрения curl, так что скрипт печатал её отказ и шёл
# дальше как ни в чём не бывало. Сброс кэша не работал ни разу.
echo "сбрасываю кэш ответов устава…"
ORDO_TOKEN=$(env_value REVALIDATE_TOKEN)
if [ -z "$ORDO_TOKEN" ]; then
    echo "  в $ENV_FILE нет REVALIDATE_TOKEN — кэш не сброшен, сайт отдаст прежнее не дольше часа"
else
    ORDO_CODE=$(curl -sS -o /tmp/ordo-revalidate.$$ -w '%{http_code}' \
        -X POST "${REVALIDATE_URL:-$SITE_URL}/api/revalidate" \
        -H 'Content-Type: application/json' \
        -H "x-revalidate-token: $ORDO_TOKEN" \
        -d '{"tags":["ordo"]}') || ORDO_CODE=нет
    if [ "$ORDO_CODE" = 200 ]; then
        echo "  кэш сброшен"
    else
        echo "  кэш сбросить не удалось (ответ $ORDO_CODE) — сайт отдаст прежнее не дольше часа"
        cat /tmp/ordo-revalidate.$$ 2>/dev/null && echo
    fi
    rm -f /tmp/ordo-revalidate.$$
fi
