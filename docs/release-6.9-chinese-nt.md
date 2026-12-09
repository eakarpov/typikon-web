# Печатные метки зачал китайского Нового Завета 1910 года

Пекин, Северное подворье Русской духовной миссии, перевод епископа Иннокентия (Фигуровского). Издание `zh-1910` содержит 26 книг, 238 глав и 7537 стихов. Книга рассчитана на чтение в церкви, Откровение в издание не входит. [Электронное издание и сканы](https://www.orthodox.cn/bible/1910nt/index.html).

Слой `src/data/bible/chinese-nt-markers.json` сохраняет 707 отдельных печатных меток в нумерации издания. Страница главы показывает их рядом с указателем зачал. Точное совпадение начала ведёт к соответствующему варианту справочного зачала и даёт обратную ссылку от зачала к китайскому стиху. По одной начальной метке конец чтения не вычисляется. Состав и порядок чтений в календаре остаются такими же, как в существующем указателе.

## Сверка 8 декабря 2026 года

- Все 707 адресов присутствуют среди стихов издания в локальной MongoDB. Номера совпадают с указателем по книге и номеру.
- 582 метки совпали с первым стихом одного из отрезков соответствующего зачала после приведения к эталонной нумерации. 125 расходятся по началу отрезка. Из них 89 находятся на расстоянии одного стиха от ближайшего начала в той же главе. Сопоставление само по себе не устанавливает причину расхождения. Таблица ниже сохраняет обе координаты для дальнейшей сверки.
- Две метки Мф. 83 видны на одном печатном листе, с. 54 (PDF 58). Первая стоит у Мф. 21:1, вторая у Мф. 21:12. Это начала вариантов 83А и 83Б в текущем указателе. Следующая часть 83А, Мф. 21:15, отдельной метки 83 не имеет. [Мф. 21, печатная страница](https://orthodox.cn/bible/1910nt/Book_01/1910ntbook01.pdf#page=58).
- На страницах 1–3 скана Евангелия от Иоанна видны метки 1–4, у стихов 1:1, 1:18, 1:29 и 1:35. Для метки 5 адрес 1:43 подтверждён по электронной копии (PDF 161). Верхнее поле страницы 4 печатного скана обрезано. На ней видно, что в 1:43 имя Иисуса набрано мелким кеглем рядом с основным столбцом. Электронный текст сохраняет имя как часть стиха. [Ин. 1, печатная страница 4](https://orthodox.cn/bible/1910nt/Book_04/1910ntbook04.pdf#page=4).

Пересборка слоя выполняется `python3 scripts/build-chinese-nt-markers.py`. Сверка с локальной MongoDB выполняется командой `MONGODB_URI=mongodb://127.0.0.1:27017 node --import tsx src/scripts/audit-chinese-nt-markers.ts`. Команда читает книги, стихи и указатель зачал.

## Расхождения по координате

| Книга | Зачало | В китайском издании | В указателе по эталонному счёту |
| --- | ---: | --- | --- |
| matfeya | 4 | [2:14](/bible/matfeya/2?v=zh-1910&base=zh-1910#v14) | Мф. 4 · 2:13 |
| matfeya | 5 | [3:3](/bible/matfeya/3?v=zh-1910&base=zh-1910#v3) | Мф. 5 · 3:1 |
| matfeya | 6 | [3:14](/bible/matfeya/3?v=zh-1910&base=zh-1910#v14) | Мф. 6 · 3:13 |
| matfeya | 7 | [4:3](/bible/matfeya/4?v=zh-1910&base=zh-1910#v3) | Мф. 7 · 4:1 |
| matfeya | 8 | [4:14](/bible/matfeya/4?v=zh-1910&base=zh-1910#v14) | Мф. 8 · 4:12 |
| matfeya | 21 | [7:14](/bible/matfeya/7?v=zh-1910&base=zh-1910#v14) | Мф. 21 · 7:12 |
| matfeya | 22 | [7:17](/bible/matfeya/7?v=zh-1910&base=zh-1910#v17) | Мф. 22 · 7:15 |
| matfeya | 23 | [7:23](/bible/matfeya/7?v=zh-1910&base=zh-1910#v23) | Мф. 23 · 7:21 |
| matfeya | 24 | [7:26](/bible/matfeya/7?v=zh-1910&base=zh-1910#v26) | Мф. 24 · 7:24 |
| matfeya | 25 | [8:7](/bible/matfeya/8?v=zh-1910&base=zh-1910#v7) | Мф. 25 · 8:5 |
| matfeya | 26 | [8:17](/bible/matfeya/8?v=zh-1910&base=zh-1910#v17) | Мф. 26 · 8:14 |
| matfeya | 27 | [8:25](/bible/matfeya/8?v=zh-1910&base=zh-1910#v25) | Мф. 27 · 8:23 |
| matfeya | 28 | [8:30](/bible/matfeya/8?v=zh-1910&base=zh-1910#v30) | Мф. 28 · 8:28 |
| matfeya | 29 | [9:3](/bible/matfeya/9?v=zh-1910&base=zh-1910#v3) | Мф. 29 · 9:1 |
| matfeya | 31 | [9:15](/bible/matfeya/9?v=zh-1910&base=zh-1910#v15) | Мф. 31 · 9:14 |
| matfeya | 32 | [9:19](/bible/matfeya/9?v=zh-1910&base=zh-1910#v19) | Мф. 32 · 9:18 |
| matfeya | 33 | [9:29](/bible/matfeya/9?v=zh-1910&base=zh-1910#v29) | Мф. 33 · 9:27 |
| matfeya | 34 | [9:38](/bible/matfeya/9?v=zh-1910&base=zh-1910#v38) | Мф. 34А · 9:36; Мф. 34Б · 10:1, 10:5 |
| matfeya | 35 | [10:12](/bible/matfeya/10?v=zh-1910&base=zh-1910#v12) | Мф. 35 · 10:9 |
| matfeya | 36 | [10:18](/bible/matfeya/10?v=zh-1910&base=zh-1910#v18) | Мф. 36 · 10:16 |
| matfeya | 37 | [10:24](/bible/matfeya/10?v=zh-1910&base=zh-1910#v24) | Мф. 37 · 10:23 |
| matfeya | 38 | [10:34](/bible/matfeya/10?v=zh-1910&base=zh-1910#v34) | Мф. 38А · 10:32, 10:37, 19:27; Мф. 38Б · 10:32, 11:1 |
| matfeya | 39 | [10:36](/bible/matfeya/10?v=zh-1910&base=zh-1910#v36) | Мф. 39 · 10:37 |
| matfeya | 41 | [11:15](/bible/matfeya/11?v=zh-1910&base=zh-1910#v15) | Мф. 41 · 11:16 |
| matfeya | 43 | [11:26](/bible/matfeya/11?v=zh-1910&base=zh-1910#v26) | Мф. 43 · 11:27 |
| matfeya | 47 | [12:32](/bible/matfeya/12?v=zh-1910&base=zh-1910#v32) | Мф. 47 · 12:30 |
| matfeya | 51 | [13:9](/bible/matfeya/13?v=zh-1910&base=zh-1910#v9) | Мф. 51 · 13:10 |
| matfeya | 63 | [15:28](/bible/matfeya/15?v=zh-1910&base=zh-1910#v28) | Мф. 63 · 15:29 |
| matfeya | 78 | [19:2](/bible/matfeya/19?v=zh-1910&base=zh-1910#v2) | Мф. 78 · 19:3 |
| matfeya | 79 | [19:15](/bible/matfeya/19?v=zh-1910&base=zh-1910#v15) | Мф. 79 · 19:16 |
| matfeya | 85 | [21:22](/bible/matfeya/21?v=zh-1910&base=zh-1910#v22) | Мф. 85 · 21:23 |
| matfeya | 90 | [22:14](/bible/matfeya/22?v=zh-1910&base=zh-1910#v14) | Мф. 90А · 22:15; Мф. 90Б · 22:15 |
| matfeya | 92 | [22:33](/bible/matfeya/22?v=zh-1910&base=zh-1910#v33) | Мф. 92 · 22:34 |
| matfeya | 100 | [24:25](/bible/matfeya/24?v=zh-1910&base=zh-1910#v25) | Мф. 100 · 24:27, 24:42 |
| matfeya | 101 | [24:33](/bible/matfeya/24?v=zh-1910&base=zh-1910#v33) | Мф. 101 · 24:34 |
| matfeya | 102 | [24:37](/bible/matfeya/24?v=zh-1910&base=zh-1910#v37) | Мф. 102 · 24:36 |
| matfeya | 103 | [24:43](/bible/matfeya/24?v=zh-1910&base=zh-1910#v43) | Мф. 103 · 24:42 |
| matfeya | 105 | [25:13](/bible/matfeya/25?v=zh-1910&base=zh-1910#v13) | Мф. 105 · 25:14 |
| matfeya | 111 | [27:2](/bible/matfeya/27?v=zh-1910&base=zh-1910#v2) | Мф. 111 · 27:3 |
| marka | 3 | [1:15](/bible/marka/1?v=zh-1910&base=zh-1910#v15) | Мк. 3 · 1:16 |
| marka | 8 | [2:12](/bible/marka/2?v=zh-1910&base=zh-1910#v12) | Мк. 8 · 2:13 |
| marka | 17 | [4:23](/bible/marka/4?v=zh-1910&base=zh-1910#v23) | Мк. 17 · 4:24 |
| marka | 26 | [6:42](/bible/marka/6?v=zh-1910&base=zh-1910#v42) | Мк. 26 · 6:45 |
| marka | 27 | [6:53](/bible/marka/6?v=zh-1910&base=zh-1910#v53) | Мк. 27 · 6:54 |
| marka | 31 | [7:30](/bible/marka/7?v=zh-1910&base=zh-1910#v30) | Мк. 31 · 7:31 |
| marka | 33 | [8:10](/bible/marka/8?v=zh-1910&base=zh-1910#v10) | Мк. 33 · 8:11 |
| marka | 34 | [8:21](/bible/marka/8?v=zh-1910&base=zh-1910#v21) | Мк. 34 · 8:22 |
| marka | 39 | [9:9](/bible/marka/9?v=zh-1910&base=zh-1910#v9) | Мк. 39 · 9:10 |
| marka | 40 | [9:16](/bible/marka/9?v=zh-1910&base=zh-1910#v16) | Мк. 40 · 9:17 |
| marka | 44 | [10:11](/bible/marka/10?v=zh-1910&base=zh-1910#v11) | Мк. 44 · 10:12 |
| marka | 45 | [10:16](/bible/marka/10?v=zh-1910&base=zh-1910#v16) | Мк. 45 · 10:17 |
| marka | 46 | [10:23](/bible/marka/10?v=zh-1910&base=zh-1910#v23) | Мк. 46 · 10:24 |
| marka | 61 | [13:23](/bible/marka/13?v=zh-1910&base=zh-1910#v23) | Мк. 61 · 13:24 |
| marka | 62 | [13:30](/bible/marka/13?v=zh-1910&base=zh-1910#v30) | Мк. 62 · 13:31 |
| marka | 65 | [14:42](/bible/marka/14?v=zh-1910&base=zh-1910#v42) | Мк. 65 · 14:43 |
| luki | 3 | [1:23](/bible/luki/1?v=zh-1910&base=zh-1910#v23) | Лк. 3А · 1:24; Лк. 3Б · 1:24, 1:57, 1:76, 1:80 |
| luki | 7 | [2:22](/bible/luki/2?v=zh-1910&base=zh-1910#v22) | Лк. 7 · 2:23 |
| luki | 15 | [4:29](/bible/luki/4?v=zh-1910&base=zh-1910#v29) | Лк. 15 · 4:31 |
| luki | 19 | [5:16](/bible/luki/5?v=zh-1910&base=zh-1910#v16) | Лк. 19 · 5:17 |
| luki | 21 | [5:34](/bible/luki/5?v=zh-1910&base=zh-1910#v34) | Лк. 21 · 5:33 |
| luki | 33 | [7:35](/bible/luki/7?v=zh-1910&base=zh-1910#v35) | Лк. 33 · 7:36 |
| luki | 42 | [9:13](/bible/luki/9?v=zh-1910&base=zh-1910#v13) | Лк. 42 · 9:12 |
| luki | 69 | [12:49](/bible/luki/12?v=zh-1910&base=zh-1910#v49) | Лк. 69 · 12:48 |
| luki | 86 | [17:19](/bible/luki/17?v=zh-1910&base=zh-1910#v19) | Лк. 86 · 17:20 |
| luki | 88 | [18:1](/bible/luki/18?v=zh-1910&base=zh-1910#v1) | Лк. 88 · 18:2 |
| luki | 97 | [19:36](/bible/luki/19?v=zh-1910&base=zh-1910#v36) | Лк. 97 · 19:37 |
| luki | 107 | [21:27](/bible/luki/21?v=zh-1910&base=zh-1910#v27) | Лк. 107 · 21:28 |
| luki | 111 | [23:31](/bible/luki/23?v=zh-1910&base=zh-1910#v31) | Лк. 111 · 23:32 |
| ioanna | 15 | [5:17](/bible/ioanna/5?v=zh-1910&base=zh-1910#v17) | Ин. 15 · 5:18 |
| ioanna | 18 | [6:4](/bible/ioanna/6?v=zh-1910&base=zh-1910#v4) | Ин. 18 · 6:5 |
| ioanna | 21 | [6:36](/bible/ioanna/6?v=zh-1910&base=zh-1910#v36) | Ин. 21 · 6:35 |
| ioanna | 26 | [7:13](/bible/ioanna/7?v=zh-1910&base=zh-1910#v13) | Ин. 26 · 7:14 |
| ioanna | 33 | [8:50](/bible/ioanna/8?v=zh-1910&base=zh-1910#v50) | Ин. 33 · 8:51 |
| ioanna | 35 | [9:38](/bible/ioanna/9?v=zh-1910&base=zh-1910#v38) | Ин. 35А · 9:39; Ин. 35Б · 10:1 |
| ioanna | 53 | [16:3](/bible/ioanna/16?v=zh-1910&base=zh-1910#v3) | Ин. 53 · 16:2 |
| ioanna | 55 | [16:24](/bible/ioanna/16?v=zh-1910&base=zh-1910#v24) | Ин. 55 · 16:23 |
| ioanna | 59 | [18:27](/bible/ioanna/18?v=zh-1910&base=zh-1910#v27) | Ин. 59А · 18:28; Ин. 59Б · 18:28 |
| ioanna | 60 | [19:7](/bible/ioanna/19?v=zh-1910&base=zh-1910#v7) | Ин. 60 · 19:6, 19:13, 19:25, 19:30 |
| ioanna | 64 | [20:10](/bible/ioanna/20?v=zh-1910&base=zh-1910#v10) | Ин. 64 · 20:11 |
| deyaniya | 5 | [2:21](/bible/deyaniya/2?v=zh-1910&base=zh-1910#v21) | Деян. 5 · 2:22 |
| deyaniya | 18 | [8:4](/bible/deyaniya/8?v=zh-1910&base=zh-1910#v4) | Деян. 18 · 8:5 |
| deyaniya | 22 | [9:18](/bible/deyaniya/9?v=zh-1910&base=zh-1910#v18) | Деян. 22 · 9:20 |
| deyaniya | 31 | [12:24](/bible/deyaniya/12?v=zh-1910&base=zh-1910#v24) | Деян. 31 · 12:25, 13:1 |
| deyaniya | 32 | [13:12](/bible/deyaniya/13?v=zh-1910&base=zh-1910#v12) | Деян. 32 · 13:13 |
| deyaniya | 34 | [14:6](/bible/deyaniya/14?v=zh-1910&base=zh-1910#v6) | Деян. 34 · 14:7 |
| deyaniya | 48 | [25:12](/bible/deyaniya/25?v=zh-1910&base=zh-1910#v12) | Деян. 48 · 25:14 |
| 1-petra | 59 | [2:21](/bible/1-petra/2?v=zh-1910&base=zh-1910#v21) | 1Пет. 59 · 2:22, 3:1 |
| 2-petra | 65 | [1:10](/bible/2-petra/1?v=zh-1910&base=zh-1910#v10) | 2Пет. 65 · 2:10 |
| 1-ioanna-posl | 72 | [3:10](/bible/1-ioanna-posl/3?v=zh-1910&base=zh-1910#v10) | 1Ин. 72 · 3:11 |
| 3-ioanna-posl | 76 | [1:3](/bible/3-ioanna-posl/1?v=zh-1910&base=zh-1910#v3) | 3Ин. 76 · 1:1 |
| rimlyanam | 84 | [3:19](/bible/rimlyanam/3?v=zh-1910&base=zh-1910#v19) | Рим. 84 · 2:19 |
| rimlyanam | 91 | [6:1](/bible/rimlyanam/6?v=zh-1910&base=zh-1910#v1) | Рим. 91 · 6:3 |
| rimlyanam | 112 | [13:10](/bible/rimlyanam/13?v=zh-1910&base=zh-1910#v10) | Рим. 112 · 13:12, 14:1 |
| 1-korinfyanam | 127 | [2:10](/bible/1-korinfyanam/2?v=zh-1910&base=zh-1910#v10) | 1Кор. 127 · 2:9, 3:1 |
| 1-korinfyanam | 137 | [7:13](/bible/1-korinfyanam/7?v=zh-1910&base=zh-1910#v13) | 1Кор. 137 · 7:12 |
| 1-korinfyanam | 138 | [7:23](/bible/1-korinfyanam/7?v=zh-1910&base=zh-1910#v23) | 1Кор. 138 · 7:24 |
| 1-korinfyanam | 141 | [9:3](/bible/1-korinfyanam/9?v=zh-1910&base=zh-1910#v3) | 1Кор. 141 · 9:2 |
| 1-korinfyanam | 142 | [9:12](/bible/1-korinfyanam/9?v=zh-1910&base=zh-1910#v12) | 1Кор. 142 · 9:13 |
| 1-korinfyanam | 151 | [12:4](/bible/1-korinfyanam/12?v=zh-1910&base=zh-1910#v4) | 1Кор. 151 · 11:7 |
| 1-korinfyanam | 152 | [12:12](/bible/1-korinfyanam/12?v=zh-1910&base=zh-1910#v12) | 1Кор. 152 · 11:12 |
| 1-korinfyanam | 153 | [12:27](/bible/1-korinfyanam/12?v=zh-1910&base=zh-1910#v27) | 1Кор. 153 · 11:27, 12:1 |
| 1-korinfyanam | 154 | [13:4](/bible/1-korinfyanam/13?v=zh-1910&base=zh-1910#v4) | 1Кор. 154А · 12:4, 13:1; 1Кор. 154Б · 13:11, 14:1 |
| 1-korinfyanam | 159 | [15:11](/bible/1-korinfyanam/15?v=zh-1910&base=zh-1910#v11) | 1Кор. 159 · 15:12 |
| 2-korinfyanam | 170 | [1:20](/bible/2-korinfyanam/1?v=zh-1910&base=zh-1910#v20) | 2Кор. 170 · 1:21, 2:1 |
| 2-korinfyanam | 172 | [2:13](/bible/2-korinfyanam/2?v=zh-1910&base=zh-1910#v13) | 2Кор. 172 · 2:14, 3:1 |
| 2-korinfyanam | 194 | [11:30](/bible/2-korinfyanam/11?v=zh-1910&base=zh-1910#v30) | 2Кор. 194 · 11:31, 12:1 |
| galatam | 199 | [1:4](/bible/galatam/1?v=zh-1910&base=zh-1910#v4) | Гал. 199 · 1:3 |
| galatam | 201 | [2:5](/bible/galatam/2?v=zh-1910&base=zh-1910#v5) | Гал. 201 · 2:6 |
| galatam | 206 | [3:13](/bible/galatam/3?v=zh-1910&base=zh-1910#v13) | Гал. 206 · 3:12 |
| efesyanam | 217 | [1:6](/bible/efesyanam/1?v=zh-1910&base=zh-1910#v6) | Еф. 217 · 1:7 |
| efesyanam | 222 | [2:18](/bible/efesyanam/2?v=zh-1910&base=zh-1910#v18) | Еф. 222 · 2:19, 3:1 |
| filippiytsam | 235 | [1:2](/bible/filippiytsam/1?v=zh-1910&base=zh-1910#v2) | Флп. 235 · 1:1 |
| filippiytsam | 241 | [2:11](/bible/filippiytsam/2?v=zh-1910&base=zh-1910#v11) | Флп. 241 · 2:12 |
| filippiytsam | 243 | [2:23](/bible/filippiytsam/2?v=zh-1910&base=zh-1910#v23) | Флп. 243 · 2:24 |
| filippiytsam | 245 | [3:9](/bible/filippiytsam/3?v=zh-1910&base=zh-1910#v9) | Флп. 245 · 3:8 |
| kolossyanam | 251 | [1:17](/bible/kolossyanam/1?v=zh-1910&base=zh-1910#v17) | Кол. 251 · 1:18 |
| kolossyanam | 254 | [2:8](/bible/kolossyanam/2?v=zh-1910&base=zh-1910#v8) | Кол. 254 · 2:2 |
| 1-fessaloniyitsam | 273 | [5:13](/bible/1-fessaloniyitsam/5?v=zh-1910&base=zh-1910#v13) | 1Фес. 273 · 5:14 |
| 1-timofeyu | 282 | [2:1](/bible/1-timofeyu/2?v=zh-1910&base=zh-1910#v1) | 1Тим. 282 · 3:1 |
| titu | 301 | [1:14](/bible/titu/1?v=zh-1910&base=zh-1910#v14) | Тит. 301 · 2:15, 3:1 |
| evreyam | 305 | [2:1](/bible/evreyam/2?v=zh-1910&base=zh-1910#v1) | Евр. 305 · 2:2 |
| evreyam | 308 | [3:4](/bible/evreyam/3?v=zh-1910&base=zh-1910#v4) | Евр. 308 · 3:5, 3:17 |
| evreyam | 327 | [11:7](/bible/evreyam/11?v=zh-1910&base=zh-1910#v7) | Евр. 327 · 11:8, 11:11 |
| evreyam | 332 | [12:12](/bible/evreyam/12?v=zh-1910&base=zh-1910#v12) | Евр. 332 · 12:14 |
| evreyam | 335 | [13:16](/bible/evreyam/13?v=zh-1910&base=zh-1910#v16) | Евр. 335 · 13:17 |
