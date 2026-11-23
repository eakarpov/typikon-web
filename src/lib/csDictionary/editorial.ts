import { createHash } from 'node:crypto';
import { MongoServerError, ObjectId, type Db } from 'mongodb';
import { createDraft, EditorialError, verifyDraft, type Draft } from './editorialDraft';
export { EditorialError } from './editorialDraft';

type ReportReference = {
    direction?: 'cu-ru' | 'ru-cu';
    sourceId?: string;
    sourceVersion?: string;
    dictionaryVersion?: string;
    context?: { quote?: string; target?: import('@/lib/study/core').Target };
};
export type EditorialObservation = ReportReference & {
    reportId: string;
    schemaVersion: 1 | 2;
    reason: string;
    query: string | null;
    comment: string;
    lexemeId: string | null;
    createdAt: Date;
};
export type EditorialEvent = {
    revision: number;
    actor: string;
    at: Date;
    action: 'intake' | 'draft' | 'accept' | 'defer' | 'reject';
    reason?: string;
    draft?: Draft;
    decisionId?: string;
};
export type EditorialCase = {
    _id: string;
    observation: EditorialObservation;
    revision: number;
    state: 'new' | 'draft' | 'accepted' | 'deferred' | 'rejected';
    history: EditorialEvent[];
    draft?: Draft;
    decision?: { id: string; outcome: 'accepted' | 'deferred' | 'rejected'; actor: string; reason: string; at: Date };
};
type NativeReport = ReportReference & {
    _id: ObjectId;
    schemaVersion?: 2;
    reason: string;
    query?: string | null;
    comment: string;
    lexemeId?: string | null;
    createdAt: Date;
};

export async function editorialQueue(db: Db, offset = 0) {
    const reports = await db.collection<NativeReport>('dictionaryContentReports')
        .find({}, { projection: { query: 1, reason: 1, lexemeId: 1, createdAt: 1 } })
        .sort({ createdAt: -1, _id: -1 }).skip(offset).limit(100).toArray();
    const ids = reports.map((report) => 'DQ-REPORT-' + report._id.toHexString());
    const saved = ids.length ? await db.collection<EditorialCase>('dictionaryEditorialCases')
        .find({ _id: { $in: ids } }, { projection: { state: 1, revision: 1 } }).toArray() : [];
    const cases = new Map(saved.map((record) => [record._id, record]));
    return reports.map(({ _id, query, reason, lexemeId, createdAt }) => {
        const reportId = _id.toHexString();
        const state = cases.get('DQ-REPORT-' + reportId);
        return { reportId, query, reason, lexemeId, createdAt, state: state?.state ?? 'new', revision: state?.revision ?? 0 };
    });
}

export async function intakeEditorialReport(db: Db, reportId: string, actor: string): Promise<EditorialCase> {
    if (!/^[0-9a-f]{24}$/.test(reportId)) throw new EditorialError(400, 'bad_report', 'Проверьте ID заявки.');
    const report = await db.collection<NativeReport>('dictionaryContentReports').findOne({ _id: new ObjectId(reportId) });
    if (!report) throw new EditorialError(404, 'report_not_found', 'Заявка не найдена.');
    const _id = 'DQ-REPORT-' + reportId;
    const at = new Date();
    const observation: EditorialObservation = {
        reportId, schemaVersion: report.schemaVersion ?? 1, reason: report.reason,
        query: report.query ?? null, comment: report.comment ?? '',
        lexemeId: report.lexemeId ?? null, createdAt: report.createdAt,
        ...(report.direction && { direction: report.direction }),
        ...(report.sourceId && { sourceId: report.sourceId }),
        ...(report.sourceVersion && { sourceVersion: report.sourceVersion }),
        ...(report.dictionaryVersion && { dictionaryVersion: report.dictionaryVersion }),
        ...(report.context && { context: report.context }),
    };
    const cases = db.collection<EditorialCase>('dictionaryEditorialCases');
    let stored;
    try {
        stored = await cases.findOneAndUpdate({ _id }, {
            $setOnInsert: {
                _id, observation, revision: 1, state: 'new',
                history: [{ revision: 1, actor, at, action: 'intake' }],
            },
        }, { upsert: true, returnDocument: 'after' });
    } catch (error) {
        if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
        stored = await cases.findOne({ _id });
    }
    if (!stored) throw Error('Editorial intake has no receipt');
    return stored;
}

export async function updateEditorialCase(db: Db, reportId: string, revision: number, actor: string,
    action: 'draft' | 'accept' | 'defer' | 'reject', data: Record<string, unknown>): Promise<EditorialCase> {
    if (!/^[0-9a-f]{24}$/.test(reportId) || !Number.isSafeInteger(revision) || revision < 1) {
        throw new EditorialError(400, 'bad_case', 'Проверьте адрес и ревизию дела.');
    }
    const cases = db.collection<EditorialCase>('dictionaryEditorialCases');
    const _id = 'DQ-REPORT-' + reportId;
    const current = await cases.findOne({ _id });
    if (!current) throw new EditorialError(404, 'case_not_found', 'Откройте заявку перед подготовкой решения.');
    if (current.revision !== revision) throw new EditorialError(409, 'stale_case', 'Дело изменилось. Обновите карточку.');
    const next = revision + 1;
    const at = new Date();
    const state = action === 'draft' ? 'draft' : action === 'accept' ? 'accepted'
        : action === 'defer' ? 'deferred' : 'rejected';
    const draft = action === 'draft' ? await createDraft(data, current.draft) : current.draft;
    if (action === 'accept') {
        if (!draft) throw new EditorialError(400, 'no_draft', 'Сначала подготовьте правку со свидетельством.');
        await verifyDraft(draft);
    }
    const reason = typeof data.reason === 'string' ? data.reason.trim() : '';
    if (action !== 'draft' && (!reason || reason.length > 2000)) {
        throw new EditorialError(400, 'missing_reason', 'Укажите основание решения до 2000 знаков.');
    }
    const decision: EditorialCase['decision'] = state === 'draft' ? undefined : {
        id: createHash('sha256').update(JSON.stringify({ _id, next, state, actor, reason, draft })).digest('hex'),
        outcome: state, actor, reason, at,
    };
    const event: EditorialEvent = { revision: next, actor, at, action, ...(draft && { draft }),
        ...(decision && { decisionId: decision.id, reason }) };
    const saved = await cases.findOneAndUpdate({ _id, revision }, {
        $set: { revision: next, state, ...(draft && { draft }), ...(decision && { decision }) },
        ...(!decision && { $unset: { decision: '' as const } }), $push: { history: event },
    }, { returnDocument: 'after' });
    if (!saved) throw new EditorialError(409, 'stale_case', 'Дело изменилось. Обновите карточку.');
    return saved;
}

export async function acceptedEditorialChanges(db: Db, version: string) {
    const rows = await db.collection<EditorialCase>('dictionaryEditorialCases')
        .find({ state: 'accepted', 'draft.dictionaryVersion': version })
        .sort({ _id: 1 }).limit(2001).toArray();
    if (rows.length > 2000) throw new EditorialError(409, 'large_release', 'Разделите правки на несколько пакетов.');
    return Promise.all(rows.map(async (row) => {
        if (!row.draft || row.decision?.outcome !== 'accepted') throw Error('Incomplete editorial decision');
        await verifyDraft(row.draft);
        const { excerpt: _excerpt, ...evidence } = row.draft.evidence;
        return { caseId: row._id, revision: row.revision, decision: row.decision, draft: { ...row.draft, evidence } };
    }));
}
