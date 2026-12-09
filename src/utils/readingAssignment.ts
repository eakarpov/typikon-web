import type { ReadingAssignment } from "@/lib/tipikonReadings";

export function readingAssignmentLabel(assignment?: ReadingAssignment) {
    if (!assignment) return null;
    const {kind, title, date, sundayGospel} = assignment;
    switch (kind) {
        case "regular": return assignment.underSameReading ? "Рядовое · под зачало" : "Рядовое";
        case "saint": return [
            "Святому", title, assignment.underSameReading ? "под зачало" : null,
        ].filter(Boolean).join(" · ");
        case "feast": return title ? `Празднику · ${title}` : "Праздничное";
        case "sunday": return sundayGospel ? `Воскресное утреннее · ${sundayGospel}-е из 11` : "Воскресное утреннее";
        case "transferred": return `Рядовое за ${date} · под зачало`;
    }
}
