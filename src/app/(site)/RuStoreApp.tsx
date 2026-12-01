import Image from "next/image";

type Props = {
    name: string;
    packageName: string;
    icon: string;
};

export default function RuStoreApp({ name, packageName, icon }: Props) {
    return (
        <a
            href={`https://www.rustore.ru/catalog/app/${packageName}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`Скачать «${name}» в RuStore`}
            className="flex w-fit max-w-full items-center gap-2"
        >
            <Image src={icon} width={52} height={52} alt="" className="shrink-0 rounded-lg" />
            <Image src="/images/rustore-badge.svg" width={156} height={52} alt="Скачайте в RuStore" className="min-w-0 h-auto" />
        </a>
    );
}
