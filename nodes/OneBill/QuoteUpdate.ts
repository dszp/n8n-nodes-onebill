import type { IDataObject } from 'n8n-workflow';

/**
 * Updating a quote, and turning one into an order, are the same request: a PUT of the order with a target state.
 *
 * Every line must carry its `elementId`. OneBill then matches it to the existing line; without it, the line sent is ADDED as
 * a second one and the total doubles, still answering `OK`. A body with no lines is refused. What follows a term is READ as
 * `followOnTermDetails` and WRITTEN as `followOnTerm`; under the first name OneBill ignores it. Verified live 2026-12 on
 * quotes in state 1034 with terms, discounts, an open-ended line, an overridden price and provisioning details. Cases not
 * verified are refused here before anything is sent.
 *
 * Mirrors `quoteUpdate.ts` in `@dszp/onebill-lib`. This node takes no dependencies, so keep the two in step.
 */

/** A custom field on an order, by the name it has in the user's OneBill settings. */
export interface OrderAttribute {
	parameter: string;
	value: string;
}

export interface QuoteChanges {
	orderName?: string;
	orderAttribute?: OrderAttribute[];
}

/** Pending Billing: an order that has been placed and not activated. */
export const PENDING_BILLING = 1005;

/** Quote Created. The only state these writes were verified from. */
export const QUOTE_CREATED = 1034;

const LINE_FIELDS = [
	'type',
	'referenceId',
	'actionType',
	'subscriptionIdentifier',
	'elementId',
] as const;

/** Sent for every recurring line, and any other with a term. Left out, OneBill resets the term to the plan's default. */
const TERM_FIELDS = [
	'term',
	'termMode',
	'alignToCycle',
	'termAction',
	'termForever',
] as const;

/** What must read back unchanged on every line. Discounts are never sent; OneBill keeps them. */
const KEPT = [
	'term',
	'termMode',
	'alignToCycle',
	'termAction',
	'termForever',
	'overridenVariableDiscount',
	'discountCycle',
	'flexibleDiscountCycle',
	'orderDiscountExpiry',
] as const;

const lines = (o: IDataObject): IDataObject[] =>
	Array.isArray(o.orderElement) ? (o.orderElement as IDataObject[]) : [];
const attributes = (o: IDataObject): IDataObject[] =>
	Array.isArray(o.orderAttribute) ? (o.orderAttribute as IDataObject[]) : [];
const detail = (e: IDataObject): IDataObject => (e.chargeDetail ?? {}) as IDataObject;
const stateOf = (o: IDataObject): number => Number(o.orderState);
const nonZero = (v: unknown): boolean =>
	v !== undefined && v !== null && v !== '' && Number(v) !== 0;

const recurring = (e: IDataObject): boolean =>
	((e.chargeLevelDetails ?? []) as IDataObject[]).some((c) => c.eventType !== 'ONE_TIME');
const followOnTerm = (e: IDataObject): IDataObject => (e.followOnTermDetails ?? {}) as IDataObject;
/** What follows the term. Nothing renews on a one-time line, so only a recurring one is checked. */
const followOn = (e: IDataObject): unknown =>
	recurring(e) ? followOnTerm(e).termType : undefined;

/** A line's term fields as OneBill reads them, or nothing for a one-time line without a term. */
const termOf = (e: IDataObject): IDataObject => {
	if (!recurring(e) && !nonZero(e.term)) return {};
	const out: IDataObject = Object.fromEntries(
		TERM_FIELDS.filter((f) => e[f] !== undefined).map((f) => [f, e[f]]),
	);
	if (nonZero(e.term) && e.followOnTermDetails) out.followOnTerm = e.followOnTermDetails;
	return out;
};

/** A line's provisioning details in one comparable string. OneBill does not promise their order. */
const details = (e: IDataObject): string =>
	JSON.stringify(
		((e.orderElementAttribute ?? []) as IDataObject[])
			.map((a) =>
				[String(a.featureName), String(a.aggregator ?? ''), String(a.value ?? '')].join('\n'),
			)
			.sort(),
	);

/** Whether every custom field is one name with one plain value, which is all that this write sends back. */
function simpleAttributes(o: IDataObject): boolean {
	const all = attributes(o);
	return (
		new Set(all.map((a) => String(a.parameter))).size === all.length &&
		all.every((a) => Object.values(a).every((v) => typeof v !== 'object' || v === null))
	);
}

/** Why this quote must not be written, or `undefined` when it may be. */
export function quoteWriteProblem(order: IDataObject): string | undefined {
	if (stateOf(order) !== QUOTE_CREATED)
		return `it is ${String(order.orderStatus ?? 'in an unknown state')}, not Quote Created`;
	if (lines(order).length === 0) return 'it has no lines';
	if (order.orderLevelDiscount === true) return 'it has an order-level discount';
	if (!simpleAttributes(order)) return 'a custom field has several values or is a group';
	for (const e of lines(order)) {
		if (LINE_FIELDS.some((f) => e[f] === undefined || e[f] === null || e[f] === ''))
			return 'a line is missing a field the update needs';
		if (nonZero(followOnTerm(e).term)) return 'a line is followed by another term';
		if (Array.isArray(e.addOnElements) && e.addOnElements.length > 0) return 'a line has add-ons';
	}
	return undefined;
}

/** The request body: every line by its id, the merged custom fields, and the target state. */
export function quoteWriteBody(
	order: IDataObject,
	state: number,
	changes: QuoteChanges = {},
): IDataObject {
	const merged = new Map<string, string>(
		attributes(order).map((a) => [String(a.parameter), String(a.value ?? '')]),
	);
	for (const a of changes.orderAttribute ?? []) merged.set(a.parameter, a.value);
	return {
		accountNumber: order.accountNumber,
		orderState: String(state),
		orderName: changes.orderName ?? order.orderName,
		orderElement: lines(order).map((e) => ({
			quantity: String(Number(e.quantity)),
			...Object.fromEntries(LINE_FIELDS.map((f) => [f, e[f]])),
			...termOf(e),
		})),
		...(merged.size > 0
			? { orderAttribute: [...merged].map(([parameter, value]) => ({ parameter, value })) }
			: {}),
	};
}

/** Everything in `after` that is not what the write asked for. Empty means the write did exactly that. */
export function quoteWriteDifferences(
	before: IDataObject,
	after: IDataObject,
	state: number,
	changes: QuoteChanges = {},
): string[] {
	const out: string[] = [];
	if (stateOf(after) !== state) out.push(`the order is in state ${stateOf(after)}, not ${state}`);
	const ids = (o: IDataObject) =>
		lines(o)
			.map((e) => String(e.elementId))
			.sort()
			.join(',');
	if (ids(before) !== ids(after))
		out.push(
			`its lines changed: it had ${lines(before).length} and now has ${lines(after).length}`,
		);
	for (const e of lines(after)) {
		if (e.orderElementState !== undefined && Number(e.orderElementState) !== state)
			out.push(`line ${e.elementId} is in state ${e.orderElementState}`);
		const was = lines(before).find((b) => b.elementId === e.elementId);
		if (was && Number(was.quantity) !== Number(e.quantity))
			out.push(`line ${e.elementId} changed quantity`);
		if (
			was &&
			(KEPT.some((f) => String(was[f] ?? '') !== String(e[f] ?? '')) ||
				followOn(was) !== followOn(e))
		)
			out.push(`line ${e.elementId} changed its term or discount`);
		if (was && details(was) !== details(e))
			out.push(`line ${e.elementId} changed its provisioning details`);
		if (was && Number(detail(was).netAmount) !== Number(detail(e).netAmount) && was.chargeDetail)
			out.push(`line ${e.elementId} changed price`);
	}
	if (before.orderAmount !== after.orderAmount)
		out.push(`the total went from ${before.orderAmount} to ${after.orderAmount}`);
	const name = changes.orderName ?? before.orderName;
	if (after.orderName !== name) out.push('the order name was not stored');
	const stored = new Map(
		attributes(after).map((a) => [String(a.parameter), String(a.value ?? '')]),
	);
	for (const a of (quoteWriteBody(before, state, changes).orderAttribute ??
		[]) as unknown as OrderAttribute[]) {
		if ((stored.get(a.parameter) ?? '') !== a.value)
			out.push(
				`custom field ${JSON.stringify(a.parameter)} was not stored; check that it is declared for orders in OneBill`,
			);
	}
	return out;
}

/** Quote Deleted, which a discarded order also becomes. */
export const DISCARDED = 1009;

/**
 * Why this quote or order must not be discarded, or `undefined` when it may be. Verified live 2026-12-28 from Quote Created
 * and Pending Billing. A cancellation can sit in Pending Billing too, and discarding one would undo it.
 */
export function discardProblem(order: IDataObject): string | undefined {
	const state = stateOf(order);
	if (state !== QUOTE_CREATED && state !== PENDING_BILLING)
		return `it is ${String(order.orderStatus ?? 'in an unknown state')}, not Quote Created or Pending Billing`;
	if (lines(order).length === 0) return 'it has no lines';
	if (lines(order).some((e) => e.actionType !== 'New'))
		return 'it changes or cancels something the customer already has';
	if (lines(order).some((e) => Number(e.orderElementState) !== state))
		return 'its lines are not all in the same state as the order';
	return undefined;
}

/** What is not in `state` after a discard. Empty means the order and every line are. */
export function notInState(order: IDataObject, state: number): string[] {
	return [
		...(stateOf(order) === state
			? []
			: [`the order is in state ${stateOf(order)}, not ${state}`]),
		...lines(order)
			.filter((e) => Number(e.orderElementState) !== state)
			.map((e) => `line ${e.elementId} is in state ${e.orderElementState}`),
	];
}
