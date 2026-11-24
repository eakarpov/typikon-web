"use client";

import { ArrowSmallRightIcon } from "@heroicons/react/20/solid";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const cooperation = {
    pathname: "/contact",
    query: { subject: "Предложение о сотрудничестве" },
};

export default function HelpBanner() {
    const [showCooperation, setShowCooperation] = useState(false);
    const visited = useRef(false);

    useEffect(() => {
        if (visited.current) return;
        visited.current = true;
        try {
            const key = "typikon-home-help-banner";
            const show = sessionStorage.getItem(key) === "cooperation";
            setShowCooperation(show);
            sessionStorage.setItem(key, show ? "texting" : "cooperation");
        } catch {
            // The first banner remains available when storage is disabled.
        }
    }, []);

    return (
        <Link
            href={showCooperation ? cooperation : "/texting"}
            lang="ru"
            className="flex flex-row items-center justify-between gap-3 rounded border border-amber-300 bg-amber-50 px-4 py-3 font-serif hover:bg-amber-100"
        >
            <span>
                {showCooperation
                    ? "Присоединяйтесь к команде разработки."
                    : "Если у вас есть немного свободного времени — присоединяйтесь к отекстовке уставных чтений: ваша помощь будет неоценима!"}
            </span>
            <ArrowSmallRightIcon aria-hidden="true" className="w-6 h-6 shrink-0 text-amber-800" />
        </Link>
    );
}
