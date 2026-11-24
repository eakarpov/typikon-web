"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_UI_LOCALE, type UiLocale } from "./locale";
import { russianUi, type UiMessages } from "./ru";

const russian = { locale: DEFAULT_UI_LOCALE, messages: russianUi };
const UiContext = createContext<{ locale: UiLocale; messages: UiMessages }>(russian);

export function UiProvider({ locale, messages, children }: {
    locale: UiLocale;
    messages?: UiMessages;
    children: ReactNode;
}) {
    return <UiContext.Provider value={messages ? { locale, messages } : russian}>{children}</UiContext.Provider>;
}

export const useUi = () => useContext(UiContext);
