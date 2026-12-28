// Reviewed by person_id, never by display name. Prologue aliases refer to the
// subject of a Life, not the author of another reading commemorated that day.
type Profile = {
    bio: string;
    saint?: string;
    prologue?: string;
    source?: { label: string; url: string };
    aliases?: string[];
};
const encyclopedia = (page: number) => ({
    label: "Православная энциклопедия",
    url: "https://www.pravenc.ru/text/" + page + ".html",
});
const life = (slug: string) => ({ label: "Житие на «Азбуке веры»", url: "https://azbyka.ru/days/sv-" + slug });

export const profiles: Record<string, Profile | undefined> = {
    "ioann-damaskin": {
        saint: "ioann-damaskin",
        prologue: "prolog-12-04-ioann",
        bio: "Родился в Дамаске. Монах и священник, защищал почитание икон. В Прологе рассказывается, как его сочинения расходились по разным странам.",
    },
    "iosif-pesnopisets": {
        saint: "iosif-pesnopisec",
        prologue: "prolog-04-04-iosif",
        bio: "Родился на Сицилии. После разорения родной земли покинул остров и принял монашество. В Прологе его называют творцом канонов.",
    },
    "andrey-kritsky": {
        saint: "andrei-kritskii",
        prologue: "prolog-07-04-andrej-kritsky",
        bio: "Уроженец Дамаска, впоследствии архиепископ Крита. Среди его сочинений Пролог особо выделяет Великий покаянный канон.",
    },
    "kosma-mayumsky": {
        saint: "kosma-maiumskii",
        prologue: "prolog-10-12-kozma",
        aliases: ["Косма Маиумский"],
        bio: "По житию, воспитывался в доме отца Иоанна Дамаскина. Позднее стал епископом Маюмы. Известен канонами к церковным праздникам.",
    },
    "feofan-nachertanny": {
        saint: "feofan-pisannyi",
        prologue: "prolog-11-10-theofan",
        aliases: ["Феофан Писанный", "Феофан Никейский"],
        bio: "Вместе с братом Феодором пострадал за почитание икон. Братьев прозвали Начертанными из-за стихов, которые по приказу императора начертали на их лицах. Позднее Феофан возглавил Никейскую кафедру.",
    },
    "feodor-studit": {
        saint: "feodor-studiiskii",
        prologue: "prolog-11-11-theodor-studit",
        aliases: ["Феодор Студийский"],
        bio: "Игумен Студийского монастыря в Константинополе, защитник иконопочитания. С его именем связаны трипеснцы Постной Триоди.",
    },
    "sofroniy-ierusalimsky": {
        saint: "sofronii-premudryi",
        aliases: ["Софроний Премудрый"],
        prologue: "prolog-11-03-sofronie",
        bio: "Уроженец Дамаска, монах, впоследствии патриарх Иерусалимский. В Минее его имя стоит над последованием часов накануне Рождества Христова.",
    },
    "german-konstantinopolsky": {
        prologue: "prolog-12-05-german",
        bio: "Патриарх Константинополя в начале иконоборческих споров. Пролог рассказывает, как Герман оставил патриарший престол, отказавшись уступить императору в вопросе о почитании икон.",
    },
    "afanasy-kovrovsky": {
        saint: "afanasii-kovrovskii",
        source: life("afanasij-saharov"),
        bio: "Епископ Ковровский, знаток богослужебного устава. Работал над службой Всем святым, в земле Русской просиявшим. В каноне он предложил расположить святых по областям.",
    },
    "dimitry-rostovsky": {
        saint: "dimitrii-rostovskii",
        source: life("dimitrij-rostovskij"),
        bio: "Митрополит Ростовский. Более двадцати лет собирал и обрабатывал жития святых для Четьих-Миней, расположив их по дням церковного года.",
    },
    kassia: {
        source: life("kassija-pesnopisica"),
        aliases: ["Кассиана", "Кассия Константинопольская"],
        bio: "Византийская поэтесса, основательница женского монастыря в Константинополе. В службе Великой среды её имя стоит над стихирой о женщине, принёсшей Христу миро.",
    },
    "ioann-mavropod": {
        source: life("ioann-mavropod-evhaitskij"),
        bio: "Византийский поэт и преподаватель, советник императора Константина IX Мономаха. Уже в зрелом возрасте стал митрополитом Евхаитским. Писал церковные гимны, речи и письма.",
    },
    "georgiy-nikomidiysky": {
        source: encyclopedia(162173),
        bio: "Служил диаконом в константинопольском храме Святой Софии, где ведал церковными документами. Позднее стал епископом Никомидии. Известен проповедями и песнопениями.",
    },
    "stefan-savvait": {
        source: encyclopedia(2897231),
        aliases: ["Стефан Савваит Младший", "Стефан Песнописец"],
        bio: "Стефан Савваит Младший, монах лавры Саввы Освященного, писал каноны и житийные повествования. Его часто смешивают со Стефаном Савваитом Старшим, умершим в 794 году.",
    },
    "epifaniy-slavinetsky": {
        source: encyclopedia(190087),
        bio: "Иеромонах, переводчик и филолог. В Москве участвовал в исправлении богослужебных книг по греческим образцам. Его имя встречается в службе московскому святителю Алексию.",
    },
    "ioann-evgenik": {
        source: encyclopedia(471171),
        bio: "Византийский писатель, младший брат и соратник Марка Эфесского. В службе самому Марку Иоанн назван номофилаксом, хранителем законов.",
    },
    "efrem-kariysky": {
        source: { label: "Православная энциклопедия", url: "https://pravenc.ru/text/Ефрему%20Карийский.html" },
        bio: "О жизни византийского песнописца сохранилось мало сведений. Исследователи расходятся в датировке его трудов. В греческой Минее его имя стоит над стихирой Собору двенадцати апостолов.",
    },
    "filofey-kokkin": {
        source: { label: "Биография на «Азбуке веры»", url: "https://azbyka.ru/otechnik/Filofej_Kokkin/" },
        bio: "Афонский монах, дважды занимал Константинопольский патриарший престол. Поддерживал Григория Паламу и участвовал в установлении его церковной памяти. Писал жития и песнопения.",
    },
    "lev-premudry": {
        aliases: ["Лев Мудрый"],
        source: {
            label: "Христианские писатели Византии",
            url: "https://azbyka.ru/otechnik/Istorija_Tserkvi/hristianskie-pisateli-2-15-vv-vizantija-i-zapad/478",
        },
        bio: "Византийский император и писатель рубежа IX и X веков. С его именем связывают одиннадцать утренних стихир, посвящённых воскресным евангельским чтениям.",
    },
    "mitrofan-smirnsky": {
        source: {
            label: "Н. Флоринский об истории песнопений",
            url: "https://azbyka.ru/otechnik/Nikolaj_Florinskij/istorija-bogosluzhebnyh-pesnopenij-pravoslavnoj-kafolicheskoj-vostochnoj-tserkvi/",
        },
        bio: "Митрополит Смирны, сторонник Константинопольского патриарха Игнатия. В Октоихе над канонами Пресвятой Троице встречается надписание «Митрофаново».",
    },
    "nikolay-malaks": {
        source: {
            label: "Архивная библиотека Арголиды · греч.",
            url: "https://argolikivivliothiki.gr/2008/12/05/μαλαξός-νικόλαος-1500ci–1594/",
        },
        bio: "Родился в семье священника в Нафплионе и стал протопресвитером родного города. Служил также в греческой общине Венеции. Составлял молитвы и последования.",
    },
    "pavel-amoreysky": {
        aliases: ["Павел Аморийский", "Павел Аморрейский"],
        source: {
            label: "С. Петридис о песнописце · франц.",
            url: "https://www.persee.fr/doc/rebyz_1146-9447_1905_num_8_55_3640",
        },
        bio: "Известен также как Павел Аморийский. В славянском Октоихе его богородичные стихиры предназначены для субботней вечерни. Их можно петь, когда под рукой нет Минеи.",
    },
    "sergiy-stragorodsky": {
        aliases: ["Иван Николаевич Страгородский"],
        source: {
            label: "Биография на сайте Патриархии",
            url: "https://foto.patriarchia.ru/patriarch/svyateyshiy-patriarkh-moskovskiy-i-vseya-rusi-sergiy/biografiya-svyateyshego-patriarkha-moskovskogo-i-vseya-rusi-sergiya/",
        },
        bio: "В миру Иван Николаевич Страгородский. Родился в Арзамасе в семье священника. В 1943 году избран Патриархом Московским и всея Руси.",
    },
};
