import { viewer } from '@/lib/rights-server';
import EditorialDesk from './EditorialDesk';

export const dynamic = 'force-dynamic';

export default async function Page() {
    if (!process.env.SHOW_ADMIN) return null;
    const { userId, caps } = await viewer();
    const canReview = caps.has('dictionary.review');
    const canRelease = caps.has('dictionary.release');
    if (!userId) return <p>Войдите, чтобы открыть словарный кабинет.</p>;
    if (!canReview && !canRelease) return <p>Нет доступа к словарному кабинету.</p>;
    return <EditorialDesk canReview={canReview} canRelease={canRelease} />;
}
