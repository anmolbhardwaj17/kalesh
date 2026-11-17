export const KEEPS_SENSE: readonly string[];
export function laneTwoWay(p: { oneway: boolean; kind: string; pattern?: string; cls: string; link?: boolean }): boolean;
export function noCarTwoWay(p: { oneway: boolean; car: boolean; others: boolean }): boolean;
export function classKind(cls: string, link: boolean): 'road' | 'lane';
export function bakedTwoWay(e: { oneway: boolean; cls: string; link: boolean }): boolean;
export function walkingPaceSense<E extends { oneway: boolean; road: { cls: string; link: boolean } }>(edges: readonly E[]): E[];
