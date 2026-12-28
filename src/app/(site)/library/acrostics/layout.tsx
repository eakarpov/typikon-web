import { myFont, csFontVariables } from "@/utils/font";
import styles from "../irmoi/irmoi.module.css";
export default function Layout({ children }: { children: React.ReactNode }) {
    return (
        <section
            className={`${styles.index} ${myFont.variable} ${csFontVariables} font-serif mx-auto max-w-3xl py-4`}
        >
            {children}
        </section>
    );
}
