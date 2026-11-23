/** Proposed interpretations only; these types confer no editorial approval. */
export const hypothesisKinds = {
    'lexical-candidate': 'Лексический кандидат', 'known-form': 'Форма известного слова',
    'known-variant': 'Возможный вариант', name: 'Имя или название',
    segmentation: 'Границы слов', abbreviation: 'Сокращение', 'reading-review': 'Требуется разбор чтения',
} as const;
export type HypothesisKind = keyof typeof hypothesisKinds;
export type CorpusHypothesis = {
    lemma: string | null; pos: string | null; grammar: string | null; definition: string | null;
    evidenceWitnessIds: string[]; uncertainty: string;
    confidence?: 'high' | 'medium' | 'low'; classification?: HypothesisKind;
};
export type HypothesisOutput = {
    candidates: CorpusHypothesis[]; note: string;
    references?: { title: string; url: string }[];
};
export type CorpusAnalysisView = {
    _id: string; model: string; state: string; createdAt: string; reviewStatus: 'proposed';
    output?: HypothesisOutput; promptHash?: string; inputHash?: string;
};
export type CorpusHypothesisSummary = {
    lemma: string | null; definition: string | null; candidateCount: number;
    confidence?: CorpusHypothesis['confidence']; classification?: HypothesisKind;
};
