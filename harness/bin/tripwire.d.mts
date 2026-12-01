// Types of tripwire.mjs (P2-481) for the TypeScript tests (tools/module_size.test.ts).
export const LOG_ENV: string;
export const REPORT_REL: string;
export const NAMES: string[];
export interface TripwireEntry { name: string; item: string; source: string }
export function tripwire(name: string, breaches: ReadonlyArray<string | null | undefined> | null | undefined, opts?: { env?: Record<string, string | undefined>; warn?: (line: string) => void; source?: string }): string[];
export function readLog(file: string): TripwireEntry[];
export function summaryLines(entries: TripwireEntry[]): string[];
export function writeReport(root: string, entries: TripwireEntry[], opts?: { at?: string }): string;
export function finishRun(logFile: string, root: string, opts?: { log?: (line: string) => void; at?: string }): TripwireEntry[];
