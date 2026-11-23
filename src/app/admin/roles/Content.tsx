"use client";

import { useState, type FormEvent } from "react";
import { ROLES } from "@/lib/rights";
import type { UserRow, UsersFilters, UsersPage } from "./api";
import RoleDialog from "./RoleDialog";

const fieldClass = "rounded border border-slate-300 bg-white px-3 py-2 text-slate-900";
const buttonClass = "rounded border border-slate-300 bg-white px-3 py-2 text-slate-800 hover:bg-slate-100 disabled:opacity-50";
const cellClass = "px-3 py-2 sm:px-4 sm:py-3";
const roleOptions = Object.values(ROLES);
const emptyFilters: UsersFilters = { q: "", role: "", status: "" };

const Content = ({ initialResult }: { initialResult: UsersPage }) => {
    const [result, setResult] = useState(initialResult);
    const [filters, setFilters] = useState(emptyFilters);
    const [pending, setPending] = useState(false);
    const [failed, setFailed] = useState<{ filters: UsersFilters; page: number; error: string } | null>(null);
    const [action, setAction] = useState<{ user: UserRow; removeRole?: string } | null>(null);
    const [message, setMessage] = useState("");
    const { rows, total, page, pages } = result;

    const load = async (nextFilters: UsersFilters, nextPage = 1) => {
        setPending(true);
        setFailed(null);
        try {
            const response = await fetch("/api/admin/roles/users", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...nextFilters, page: nextPage }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok || !data) {
                throw new Error(data?.error ?? "Не удалось загрузить пользователей.");
            }
            setFilters(data.filters);
            setResult(data.result);
        } catch (error) {
            setFailed({
                filters: nextFilters,
                page: nextPage,
                error: error instanceof Error ? error.message : "Не удалось загрузить пользователей.",
            });
        } finally {
            setPending(false);
        }
    };

    const search = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const status = data.get("status");
        setMessage("");
        void load({
            q: String(data.get("q") ?? "").trim(),
            role: String(data.get("role") ?? ""),
            status: status === "priest" || status === "lay" ? status : "",
        });
    };

    return (
        <section className="mx-auto flex max-w-6xl flex-col gap-4 py-6 sm:px-4">
            <h1 className="text-2xl font-semibold">Пользователи</h1>
            <form key={JSON.stringify(filters)} onSubmit={search} className="flex flex-wrap items-end gap-3 text-sm" role="search">
                <label className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
                    Поиск
                    <input name="q" type="search" maxLength={254} defaultValue={filters.q}
                           disabled={pending} className={fieldClass} placeholder="Имя, фамилия, почта или ID" />
                </label>
                <label className="flex min-w-0 flex-col gap-1">
                    Роль
                    <select name="role" defaultValue={filters.role} disabled={pending} className={fieldClass}>
                        <option value="">Все роли</option>
                        {roleOptions.map(role => <option key={role.key} value={role.key}>{role.label}</option>)}
                    </select>
                </label>
                <label className="flex flex-col gap-1">
                    Статус
                    <select name="status" defaultValue={filters.status} disabled={pending} className={fieldClass}>
                        <option value="">Все статусы</option>
                        <option value="priest">Иерей</option>
                        <option value="lay">Не иерей</option>
                    </select>
                </label>
                <button type="submit" className={buttonClass} disabled={pending}>Найти</button>
                {(filters.q || filters.role || filters.status) && (
                    <button type="button" className={buttonClass} disabled={pending} onClick={() => {
                        setMessage("");
                        void load(emptyFilters);
                    }}>Сбросить</button>
                )}
            </form>

            <div className="space-y-3" aria-busy={pending}>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    <span>Найдено пользователей: {total}</span>
                    <span role="status">{message}</span>
                </div>
                {failed && (
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                        <p role="alert">{failed.error}</p>
                        <button type="button" className={buttonClass}
                                onClick={() => void load(failed.filters, failed.page)}>Повторить</button>
                    </div>
                )}
                {rows.length > 0 ? (
                    <div className="overflow-x-auto rounded border border-slate-200 bg-white text-slate-900">
                        <table role="table" aria-label="Пользователи" className="block w-full text-left text-sm sm:table">
                            <thead role="rowgroup" className="sr-only bg-slate-100 sm:not-sr-only sm:table-header-group">
                                <tr role="row">
                                    <th role="columnheader" scope="col" className={cellClass}>Пользователь</th>
                                    <th role="columnheader" scope="col" className={cellClass}>Статус</th>
                                    <th role="columnheader" scope="col" className={cellClass}>Роли</th>
                                    <th role="columnheader" scope="col" className={cellClass}>Действия</th>
                                </tr>
                            </thead>
                            <tbody role="rowgroup" className="block divide-y divide-slate-200 sm:table-row-group">
                                {rows.map(user => (
                                    <tr key={user.id} role="row" className="grid grid-cols-[minmax(0,1fr)_auto] sm:table-row">
                                        <th role="rowheader" scope="row" className={`${cellClass} font-normal`}>
                                            <div className="font-medium">{user.name || "Имя не указано"}</div>
                                            <div className="break-all text-slate-600">{user.email || user.id}</div>
                                        </th>
                                        <td role="cell" className={`${cellClass} whitespace-nowrap`}>{user.priest ? "Иерей" : "Не иерей"}</td>
                                        <td role="cell" className={`${cellClass} col-span-2`}>
                                            {user.roles.length ? (
                                                <ul className="flex flex-wrap gap-1.5">
                                                    {user.roles.map(key => {
                                                        const role = Object.hasOwn(ROLES, key) ? ROLES[key] : null;
                                                        const label = role?.label ?? key;
                                                        return (
                                                            <li key={key} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-800">
                                                                <span title={role?.note}>
                                                                    {label}{key === "admin" && user.legacyAdmin && " (прежний маркер)"}
                                                                </span>
                                                                {role && (
                                                                    <button type="button" disabled={pending}
                                                                            className="rounded-full px-1 text-base leading-none text-red-800 hover:bg-red-100 disabled:opacity-50"
                                                                            aria-label={`Снять роль «${label}» у ${user.name || user.email || user.id}`}
                                                                            onClick={() => setAction({ user, removeRole: key })}>×</button>
                                                                )}
                                                            </li>
                                                        );
                                                    })}
                                                </ul>
                                            ) : <span className="text-slate-500">Без ролей</span>}
                                        </td>
                                        <td role="cell" className={`${cellClass} col-span-2`}>
                                            <button type="button" className={`${buttonClass} whitespace-nowrap`}
                                                    disabled={pending || roleOptions.every(role => user.roles.includes(role.key))}
                                                    onClick={() => setAction({ user })}>
                                                Добавить роль
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : <p>Пользователи не найдены.</p>}
                {pages > 1 && (
                    <nav aria-label="Страницы пользователей" className="flex flex-wrap items-center gap-3 text-sm">
                        <button type="button" className={buttonClass} disabled={pending || page <= 1}
                                onClick={() => void load(filters, page - 1)}>Назад</button>
                        <span>Страница {page} из {pages}</span>
                        <button type="button" className={buttonClass} disabled={pending || page >= pages}
                                onClick={() => void load(filters, page + 1)}>Далее</button>
                    </nav>
                )}
            </div>

            {action && (
                <RoleDialog user={action.user} removeRole={action.removeRole} onClose={() => setAction(null)}
                            onSaved={text => {
                                setMessage(text);
                                void load(filters, page);
                            }} />
            )}
        </section>
    );
};

export default Content;
