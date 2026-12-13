export const ADMIN_NOTES_PAGE_SIZE = 50;
export const ADMIN_NOTES_FILTERS = {
    pending: "К прочтению",
    read: "Прочитанные",
    expired: "Непрочитанные без имён",
    all: "Все",
} as const;
export type AdminNotesFilter = keyof typeof ADMIN_NOTES_FILTERS;
export const NOTE_PHASE_LABELS = { living: "О здравии", departed: "Об упокоении" };
export const adminNoteDate = new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "short", timeStyle: "short", timeZone: "Europe/Moscow",
});
