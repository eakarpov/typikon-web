import {Suspense} from 'react';
import { pageMetadata } from "@/lib/seo/metadata";
import Client from './Client';

export const metadata = pageMetadata({
    title: "Спутник богослужения",
    description: "Порядок православного богослужения на выбранную дату. Читайте тексты и пояснения к частям службы, ищите услышанные фразы и сохраняйте место чтения.",
    path: "/companion",
});
export default function Page(){return <Suspense fallback={<p>Открываю Спутник…</p>}><Client/></Suspense>;}
