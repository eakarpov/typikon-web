"use client";
import { useState } from "react";
import styles from "../compare.module.css";

export default function Controls({
    children,
    back,
    label,
}: {
    children: React.ReactNode;
    back: string;
    label: string;
}) {
    const [size, setSize] = useState(0);
    return (
        <div style={{ "--canon-size": size + "px" } as React.CSSProperties}>
            <div className={styles.top}>
                <a href={back}>← {label}</a>
                <div>
                    <button
                        aria-label="Уменьшить шрифт"
                        disabled={size <= -4}
                        onClick={() => setSize((s) => s - 2)}
                    >
                        А−
                    </button>
                    <button
                        aria-label="Увеличить шрифт"
                        disabled={size >= 10}
                        onClick={() => setSize((s) => s + 2)}
                    >
                        А+
                    </button>
                </div>
            </div>
            {children}
        </div>
    );
}

export function Picker({ value, children }: { value: string; children: React.ReactNode }) {
    return (
        <select
            aria-label="С чем сравнить"
            value={value}
            onChange={(e) => {
                const url = new URL(location.href);
                url.searchParams.set("to", e.target.value);
                location.assign(url.href);
            }}
        >
            {children}
        </select>
    );
}
