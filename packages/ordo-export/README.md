# Ordo → RTF

Node.js 22 или новее. Пакет опубликован в реестре организации `znamenica` на Codeberg.

```sh
npm install -g @znamenica/ordo-export@1.0.0 --registry https://codeberg.org/api/packages/znamenica/npm/
ordo-export service.ordo --view role:prayers --lang cu -o priest.rtf
ordo-export day.ordo --service matins --view role:sung --lang ka,cu --online -o choir.rtf
ordo-export service.ordo --view ukazaniya -o directions.rtf
```

Без `--service` экспортируются все службы. Ключ можно повторить. Без `--view`
используется подача из манифеста или `full`. Помимо тетрадей, доступны `schema`,
`positions` и `ukazaniya`. Первый язык в `--lang` предпочтительный, последующие
идут параллельно. Для чтения RTF установите шрифты, перечисленные командой.

В офлайн-режиме адреса и причины пропусков остаются в RTF. Режим `--online`
использует публичный резолвер Typikon. Ключ профиля передаётся через
`TYPIKON_API_KEY`. Провайдер выдаёт тексты доступных изданий в пределах квоты.
Команда пишет диагностику в stderr. При частичном результате сохраняет RTF.
При неверном вводе завершается с кодом 2. Существующий выходной файл сохраняется.

Для программного вызова импортируйте `convertOrdo` из `@znamenica/ordo-export`.
Функция принимает `Uint8Array` и параметры `view`, `languages`, `services`,
`online`, `apiKey` и возвращает `{ rtf, fonts, diagnostics }`.
