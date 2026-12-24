import JsonLd from "@/app/components/JsonLd";
import {SITE_NAME, SITE_DESCRIPTION} from "@/lib/seo/metadata";
import {SITE_URL} from "@/utils/site";
import {DevicePhoneMobileIcon, ArrowSmallRightIcon} from "@heroicons/react/20/solid";
import {getCount, getLastItems} from "@/app/api";
import Content from "@/app/Content";
import {Suspense} from "react";
import {csFontVariables, myFont} from "@/utils/font";
import ContentMeta from "@/app/ContentMeta";
import {setMeta} from "@/lib/meta";
import ContentRandom from "@/app/ContentRandom";
import SearchForm from "@/app/components/search/Form";
import ContentMoreThan from "@/app/ContentMoreThan";
import ContentToday from "@/app/ContentToday";
import Image from "next/image";
import Link from "next/link";
import {getTodayDate} from "@/utils/dates";
import HelpBanner from "./HelpBanner";
import PatristicBooks from "./PatristicBooks";
import LiturgicalBooks from "./LiturgicalBooks";
import RuStoreApp from "./RuStoreApp";

// Главная показывает дату церковного дня и последние обновлённые тексты —
// поэтому кэш на 5 минут, а не на час.
export const revalidate = 300;

export default function Home() {
    const today = getTodayDate();
    const itemsData = getLastItems();
    const textCount = getCount();
    setMeta();

    return (
      <div>
          <JsonLd data={{ "@context": "https://schema.org", "@type": "WebSite", "@id": `${SITE_URL}/#website`, url: SITE_URL, name: SITE_NAME, description: SITE_DESCRIPTION, inLanguage: "ru" }} />
          <div className="flex flex-col pt-2 md:flex-row md:gap-5">
              <div className="md:w-60 md:shrink-0 lg:w-64">
                <div className={myFont.variable}>
                  <ul className="space-y-2 border border-slate-300 rounded p-1 mb-4">
                      <li>
                          <a href="#goal" className="underline underline-offset-4 font-serif">
                              Цель и обоснование проекта
                          </a>
                      </li>
                      <li>
                          <a href="#subject" className="underline underline-offset-4 font-serif">
                              Что такое уставные чтения?
                          </a>
                      </li>
                      <li>
                          <a href="#about" className="underline underline-offset-4 font-serif">
                              О предмете уставных чтений
                          </a>
                      </li>
                      <li>
                          <Link href="/resources" className="underline underline-offset-4 font-serif">
                              Полезные ресурсы
                          </Link>
                      </li>
                      <li>
                          <Link href="/utilities" className="underline underline-offset-4 font-serif">
                              Полезные утилиты
                          </Link>
                      </li>
                      <li>
                          <Link href="/opyty" className="underline underline-offset-4 font-serif">
                              Опыты
                          </Link>
                      </li>
                      <li
                          className="border-t border-slate-300 pt-4"
                      >
                          <span className="font-serif">
                              Уставные чтения на платформах:
                          </span>
                      </li>
                      <li>
                          <a
                              className="flex flex-row items-center cursor-pointer font-bold font-serif"
                              href="https://t.me/blagoslovie"
                              target="_blank"
                              rel="noreferrer"
                          >
                              <ArrowSmallRightIcon className="w-4 h-4" />
                              Telegram
                          </a>

                          <a
                              className="flex flex-row items-center cursor-pointer font-bold font-serif"
                              href="https://dzen.ru/typikon"
                              target="_blank"
                              rel="noreferrer"
                          >
                              <ArrowSmallRightIcon className="w-4 h-4" />
                              Dzen
                          </a>
                          <a
                              className="flex flex-row items-center cursor-pointer font-bold font-serif"
                              href="https://vk.com/im/channels/-236747456"
                              target="_blank"
                              rel="noreferrer"
                          >
                              <ArrowSmallRightIcon className="w-4 h-4" />
                              VK
                          </a>
                      </li>
                      <li>
                          <a className="flex flex-row items-center cursor-pointer font-serif" href="/app/app.apk">
                              <ArrowSmallRightIcon className="w-4 h-4" />
                              <span className="font-bold">
                              Приложение на android
                          </span>
                              <DevicePhoneMobileIcon className="w-4 h-4" />
                          </a>
                      </li>
                      <li>
                          <RuStoreApp
                              name="Уставные чтения"
                              packageName="su.typikon.typikon"
                              icon="/icons/icon-192.png"
                          />
                      </li>
                      <li className="space-y-2 border-t border-slate-300 pt-4">
                          <h2 className="font-serif font-bold">Церковнославянский язык и словарь</h2>
                          <RuStoreApp
                              name="Церковнославянский язык и словарь"
                              packageName="info.typikon.cs"
                              icon="/icons/cs-dictionary.png"
                          />
                      </li>
                      <li
                          className="border-t border-slate-300 pt-4"
                      >
                          <Suspense fallback={<div>Loading...</div>}>
                              <ContentMoreThan itemsPromise={textCount} />
                          </Suspense>
                      </li>
                      <li>
                          <Suspense>
                              <SearchForm />
                          </Suspense>
                      </li>
                      <li>
                          <div className="flex flex-col">
                              <Image
                                  width={100}
                                  height={100}
                                  src="/images/cloudtips.png"
                                  alt="Помочь проекту"
                              />
                              <span className="font-serif">
                              Помочь проекту по QR-коду выше<br/>
                              или по <a
                                  className="cursor-pointer font-bold underline underline-offset-4"
                                  href="https://pay.cloudtips.ru/p/59144dcc"
                                  target="_blank"
                                  rel="noreferrer"
                              >этой ссылке</a>
                          </span>
                              <span className="font-serif">
                              Также помочь проекту можно через <br/>
                              <a
                                  className="cursor-pointer font-bold underline underline-offset-4"
                                  href="https://messenger.online.sberbank.ru/sl/8xVnkqtrmfkJzj8yO"
                                  target="_blank"
                                  rel="noreferrer"
                              >сбор (только Сбер)</a>
                          </span>
                          </div>
                      </li>
                      <li>
                          <ContentMeta />
                      </li>
                  </ul>
                </div>
              </div>
              <div className="flex min-w-0 flex-1 flex-col space-y-4">
                  <div className={myFont.variable}>
                      <HelpBanner />
                  </div>
                  <div className={myFont.variable}>
                      <Suspense fallback={<div>Loading...</div>}>
                          <Content itemsPromise={itemsData} />
                      </Suspense>
                  </div>
                  <div className={myFont.variable}>
                      <ContentToday today={today} />
                  </div>
                  <div className={myFont.variable}>
                      <LiturgicalBooks />
                  </div>
                  <div className={myFont.variable}>
                      <PatristicBooks />
                  </div>
                  <div className={`${myFont.variable} ${csFontVariables}`}>
                      <ContentRandom />
                  </div>
                  <div className={myFont.variable}>
                      <section className="space-y-2 font-serif" id="goal">
                          <h1 className="text-2xl font-bold">
                              Цель и обоснование проекта
                          </h1>
                          <p>
                              Цель проекта заключается в собрании церковнославянского корпуса текстов уставных чтений и создании его последования, основываясь на Типиконе.
                          </p>
                          <p>
                              Большая часть текстов отекстована в русском переводе и доступна для поиска. Тем не менее, даже в русскоязычном варианте не дается представления о том, что предлагает Типикон для чтения верующих в тот или иной день церковного года. В рамках данного проекта производится работа по отекстовке корпуса уставных чтений, соотнесение их с чтением в определенный день церковного года и сопоставление с корпусом русских текстов уставных чтений.
                          </p>
                      </section>
                      <section className="space-y-2 font-serif" id="subject">
                          <h2 className="text-2xl font-bold">
                              Что такое уставные чтения?
                          </h2>
                          <p>
                              Уставные чтения — сборники нравоучительно-повествовательного характера, состоящие в основном из произведений дидактического и тор жественного красноречия, агиографических сочинений, а также полемических слов, толкований, кратких нравоучительных сентенций.
                          </p>
                      </section>
                      <section className="space-y-2 font-serif" id="about">
                          <h2 className="text-2xl font-bold">
                              О предмете уставных чтений
                          </h2>
                          <h3 className="text-1xl font-bold">
                              протопресвитер Василий Виноградов
                          </h3>
                          <p>
                              В богатом содержанием современном Церковном Уставе скромно затерялось одно совершенно неприметное, по своей внешней бесцветности и нехарактерности, выражение, в отношении которого даже самый добросовестный рядовой читатель считает вполне для себя дозволительным не останавливать своего внимания, как на подробности слишком мелкой и слишком малозначительной.
                          </p>
                          <p>
                              Это выражение состоит из одного слова, скромно вплетающегося в непрерывную цепь уставных указаний при помощи соединительного союза «и»: «и чтение». Но лаконически краткое и маловыразительное, оно неотступно преследует внимательного читателя «Устава» страница за страницей, встречает его глаз непременно в одних и тех же местах церковно-богослужебного последования: на утрене – после каждой кафизмы, на полиелее, после 3-ей и 6-ой песен канона, по отпуске пред первым часом, – и на всенощном бдении по окончании вечерни пред началом утрени.
                          </p>
                          <p>
                              «Чтение... чтение... чтение»…
                          </p>
                          <p>
                              Что это за «чтение?» Большинство читателей Устава, читателей «ех officio», успокаивается на мысли, что здесь, разумеется, вообще какое-то, обычно непрактикуемое теперь, дополнительное чтение, в роде чтения псалтири или седальнов. Но при более внимательном ознакомлении с Уставом замечается, что лаконическое указание «чтение» по временам принимает более конкретный и определенный характер: «и чтение... чтется от слова иже во святых отца нашего... чтется от жития святого... от словес торжественных... слово Златоуста... слово Богослова... чтется от шестодневника Св. Василия Великого, чтется от толкований на Евангелие, на послание Павла апостола, оглашение преп. отца нашего Феодора Студита» и т. д. Отсюда для внимательного читателя «Устава» естественно следует приблизительно правильное общее представление о церковно-богослужебном факте, кроющемся под уставным термином «чтение»; это есть теперь уже обычно непрактикующееся чтение в определенные моменты богослужения церковно-учительных произведений, преимущественно житий святых и святоотеческих творений.
                          </p>
                          <p>
                              Обычно думают, что Уставные Чтения это – одно из таких же мало выдающихся явлений исторической жизни Руси, как чтение псалтири или канонов за богослужением, как исследование об Уставных Чтениях понимается, как исследование одного узкоспециального археологически-литургического интереса с исследованиями о порядке чтения псалтири или канонов в русском богослужении давно минувшего времени. Иначе говоря, думают, что Уставные Чтения могут представлять интерес только со стороны своего литургического положения, как мелкий литургический факт, не допуская и мысли, чтобы это мог быть факт более высокой научной ценности и более широкого значения.
                          </p>
                          <p>
                              А между тем Уставные Чтения – чрезвычайно важный факт в исторической жизни древней Руси.
                          </p>
                          <p>
                              Об этом говорит уже простое сопоставление установленных наукой общих положений о характере идейной жизни древней Руси с указанным сейчас общим понятием об Уставных Чтениях как чтениях из церковно-учительных произведений, производившихся в древней Руси за богослужением.
                          </p>
                          <p>
                              А. «В наше время, – писал проф. Иконников в 1869 г., – книга получила могущественное влияние и не редко заменяет школу, но в доброе старое время школа давала умственное направление обществу, и только отдельные умы, создавая новое, разрывали заветные связи со школою, из которой они вышли. Но в древней Руси школьное обучение имело узкий объем, ограничиваясь научением чтению по часослову и псалтири и письму, единственной же школой, где русское общество могло получать идейное поучение, была церковь – храм: а среди всех средств, которыми храм поучал общество, самым непосредственным и понятным средством, конечно, были Уставные Чтения. Отсюда вытекает вопрос о значении Уставных Чтений, как первостепенной силы, дававшей направление идейной жизни общества.
                          </p>
                          <p>
                              Б. «В строгом смысле слова, до XVII века у нас не было науки. Наша литературная деятельность до того времени верно характеризуется названием книжности. Она стояла в самом тесном отношении к религии и была ее результатом; книжность должна была удовлетворять только религиозным потребностям». Но если древнерусская литературная деятельность стояла в самом тесном отношении к религии, как ее результат, то, конечно, она не могла не стоять в таком же отношении и к тем письменным произведениям, которые, выражая сущность этой религии, читались вслух всего церковного общества и при том в самом сердце религиозной жизни, в учреждении самого высшего религиозного авторитета, – в храме. А отсюда вытекает новый вопрос: об Уставных Чтениях как важнейшем источнике и вместе продукте древнерусской литературной деятельности.
                          </p>
                          <p>
                              «Книжность в России распространялась главным образом чрез монастыри, и потому русская образованность древней эпохи может быть вполне названа монастырской». Но так как в монастырях вся жизнедеятельность имела сосредоточие в храме, в богослужении, то естественно, чтобы и образованность монастырская по своему характеру и идейному содержанию стояла в самой тесной зависимости от идейного содержания тех поучительных произведений, которые читались за богослужением в руководство всей братии, т. е. с Уставными Чтениями.
                          </p>
                      </section>
                  </div>
              </div>
          </div>
          <div className="border-t w-full border-slate-300 mt-4 p-2">
              <div className={myFont.variable}>
                  <span className="text-right font-serif">
                      (с) 2023-{new Date().getFullYear()}, Уставные чтения
                  </span>
              </div>
          </div>
      </div>
  );
}
