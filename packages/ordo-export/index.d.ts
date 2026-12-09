export interface ConvertOptions {
    view?: string;
    languages?: string[];
    services?: string[];
    online?: boolean;
    apiKey?: string;
    fetch?: typeof globalThis.fetch;
}
export interface ConvertResult {
    rtf: string;
    fonts: string[];
    diagnostics: string[];
}
export function convertOrdo(bytes: Uint8Array, options?: ConvertOptions): Promise<ConvertResult>;
