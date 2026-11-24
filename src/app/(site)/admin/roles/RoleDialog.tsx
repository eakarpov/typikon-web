"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ROLES } from "@/lib/rights";
import type { UserRow } from "./api";

interface Props {
    user: UserRow;
    removeRole?: string;
    onClose: () => void;
    onSaved: (message: string) => void;
}

export default function RoleDialog({ user, removeRole, onClose, onSaved }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [selectedRole, setSelectedRole] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const role = ROLES[removeRole ?? selectedRole];

    useEffect(() => {
        dialog.current?.showModal();
    }, []);

    const save = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!role || saving) return;
        setSaving(true);
        setError("");
        try {
            const response = await fetch("/api/admin/roles", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ userId: user.id, role: role.key, remove: Boolean(removeRole) }),
            });
            if (!response.ok) {
                const body = await response.json().catch(() => null);
                throw new Error(body?.error ?? "Не удалось сохранить роль.");
            }
            onSaved(removeRole ? `Роль «${role.label}» снята.` : `Роль «${role.label}» назначена.`);
            dialog.current?.close();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Не удалось сохранить роль.");
            setSaving(false);
        }
    };

    return (
        <dialog ref={dialog} aria-labelledby="role-dialog-title" onClose={onClose}
                onCancel={event => { if (saving) event.preventDefault(); }}
                className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-900/40">
            <form onSubmit={save} className="space-y-4">
                <h2 id="role-dialog-title" className="text-lg font-semibold">
                    {removeRole ? `Снять роль «${role.label}»?` : "Назначить роль"}
                </h2>
                <div>
                    {user.name && <p className="font-medium">{user.name}</p>}
                    <p className="break-all text-sm text-slate-600">{user.email || user.id}</p>
                </div>
                {!removeRole && (
                    <label className="flex flex-col gap-1 text-sm">
                        Роль
                        <select value={selectedRole} onChange={event => setSelectedRole(event.target.value)}
                                disabled={saving} required autoFocus className="rounded border border-slate-300 bg-white px-3 py-2">
                            <option value="">Выберите роль</option>
                            {Object.values(ROLES).filter(option => !user.roles.includes(option.key)).map(option => (
                                <option key={option.key} value={option.key}>{option.label}</option>
                            ))}
                        </select>
                    </label>
                )}
                {role && <p className="text-sm text-slate-600">{role.note}</p>}
                {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
                <div className="flex flex-wrap justify-end gap-2 text-sm">
                    <button type="button" onClick={() => dialog.current?.close()} disabled={saving} autoFocus={Boolean(removeRole)}
                            className="rounded border border-slate-300 px-3 py-2 disabled:opacity-50">Отмена</button>
                    <button type="submit" disabled={!role || saving}
                            className={`rounded px-3 py-2 text-white disabled:opacity-50 ${removeRole ? "bg-red-800" : "bg-blue-800"}`}>
                        {saving ? "Сохранение…" : removeRole ? "Снять роль" : "Назначить роль"}
                    </button>
                </div>
            </form>
        </dialog>
    );
}
