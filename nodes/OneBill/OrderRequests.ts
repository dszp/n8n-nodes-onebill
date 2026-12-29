import type { IDataObject } from 'n8n-workflow';

import type { OrderAttribute } from './QuoteUpdate';

/** What the Order requests send, kept free of n8n so it can be checked on its own. */

/** The Create options as OneBill's numbers. 1005 is Pending Billing, 1034 is Quote Created (created live 2026-12-28). */
export const ORDER_STATE_NUMBERS: Record<string, string> = { ACTIVE: '1005', QUOTE: '1034' };

/** Order custom fields as OneBill's list, from `{ name: value }` or the list itself. `undefined` when it is neither. */
export function orderAttributeList(input: unknown): OrderAttribute[] | undefined {
	if (Array.isArray(input)) {
		const valid = input.every((a) => typeof a === 'object' && a !== null && typeof (a as IDataObject).parameter === 'string');
		return valid ? (input as OrderAttribute[]) : undefined;
	}
	if (typeof input !== 'object' || input === null) return undefined;
	if (Object.values(input).some((v) => typeof v === 'object' && v !== null)) return undefined;
	return Object.entries(input).map(([parameter, value]) => ({ parameter, value: String(value ?? '') }));
}

/** Order custom fields from the Custom Fields rows in the editor. The name is text in workflows saved before 0.6.2. */
export function customFieldRows(input: unknown): OrderAttribute[] {
	const rows = ((input as IDataObject | undefined)?.field ?? []) as IDataObject[];
	return rows.map(({ name, value }) => {
		const parameter = typeof name === 'object' && name !== null ? (name as IDataObject).value : name;
		return { parameter: String(parameter ?? '').trim(), value: String(value ?? '') };
	});
}

/** The custom field names found on these orders, sorted, optionally only those containing `filter`. */
export function customFieldNames(orders: IDataObject[], filter = ''): string[] {
	const names = orders.flatMap((o) => ((o.orderAttribute ?? []) as IDataObject[]).map((a) => String(a.parameter ?? '')));
	const wanted = filter.toLowerCase();
	return [...new Set(names)]
		.filter((n) => n !== '' && n.toLowerCase().includes(wanted))
		.sort((a, b) => a.localeCompare(b));
}

/** Whether a timestamp names a date, a time and a UTC offset. */
export function hasOffset(value: string): boolean {
	return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(value) && !Number.isNaN(Date.parse(value));
}

/** The lines still pending billing, each with its activation date: the one given, or the line's own. */
export function activationLines(order: IDataObject, fulfilledDate?: string): IDataObject[] {
	return ((order.orderElement ?? []) as IDataObject[])
		.filter((e) => Number(e.orderElementState) === 1005)
		.map((e) => ({ elementId: e.elementId, fulfilledDate: fulfilledDate ?? e.fulfilledDate, actionType: e.actionType }));
}
