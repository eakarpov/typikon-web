export enum TextingProposalStatus {
    PENDING = "pending",
    APPROVED = "approved",
    REJECTED = "rejected",
}

export const printTextingProposalStatus = (status: TextingProposalStatus) => {
    switch (status) {
        case TextingProposalStatus.PENDING:
            return "На рассмотрении";
        case TextingProposalStatus.APPROVED:
            return "Принято";
        case TextingProposalStatus.REJECTED:
            return "Отклонено";
        default:
            return "Неизвестный статус";
    }
};

export const PAUSED_TEXTING_BOOK_IDS: readonly string[] = [
    "63e0a18f61c39059532d1f2e", // Толковый апостол
    "6797627444236fa4ab11574c", // Беседы на Евангелие от Матфея
];

export const isTextingPaused = (bookId: unknown): boolean =>
    PAUSED_TEXTING_BOOK_IDS.includes(String(bookId));

export const TEXTING_PAUSED_MESSAGE = "Для этой книги приём предложений по отекстовке закрыт.";
