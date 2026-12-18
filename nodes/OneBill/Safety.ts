import type { IDataObject } from 'n8n-workflow';

/**
 * Payment details never leave this node.
 *
 * The subscriber read carries `payInfo[]`: every stored card and bank account. Card and account
 * numbers arrive masked, but the cardholder's name, the expiry, the bank's name and a billing
 * address do not. {@link stripPaymentDetails} removes those keys from every item this node
 * outputs, whatever the operation, and {@link paymentMethodStatus} is the only thing the node
 * says about them: whether a method is on file, and the kind of the default one.
 */
const PAYMENT_KEYS = new Set(['payInfo', 'creditCardInfo', 'echeckInfo']);

/** Remove every payment-detail key, at any depth, in place. Returns the same value. */
export function stripPaymentDetails<T>(value: T): T {
	if (Array.isArray(value)) {
		for (const v of value) stripPaymentDetails(v);
	} else if (value !== null && typeof value === 'object') {
		const obj = value as Record<string, unknown>;
		for (const key of Object.keys(obj)) {
			if (PAYMENT_KEYS.has(key)) delete obj[key];
			else stripPaymentDetails(obj[key]);
		}
	}
	return value;
}

/**
 * Whether a subscriber read has a payment method on file, and the kind of its default.
 *
 * An expired card still counts: a payment processor may update it automatically, so expiry says
 * nothing certain about whether a charge will succeed. Leads carry no `payInfo` and always read
 * `onFile: false`. The API exposes no autopay switch; the default method is the likely one charged.
 */
export function paymentMethodStatus(subscriber: IDataObject): IDataObject {
	const raw = subscriber.payInfo;
	const methods = (Array.isArray(raw) ? raw : []) as IDataObject[];
	const out: IDataObject = { onFile: methods.length > 0 };
	const def = methods.find((m) => m && m.isDefault === true);
	if (def) {
		out.defaultKind =
			def.paymentMethod === 'CC' ? 'card' : def.paymentMethod === 'ECHECK' ? 'bank' : 'other';
	}
	return out;
}

/**
 * Whether a price plan can be sold at `nowMs`: status ACTIVE (or absent), `availableFrom`
 * reached, and `availableTo` absent or still ahead. Status alone is not enough: a plan past its
 * end date still reads ACTIVE, and so does one that has not started.
 */
export function isPlanSellable(plan: IDataObject, nowMs: number): boolean {
	return windowOpen(plan.priceplanStatus, plan.availableFrom, plan.availableTo, nowMs, false);
}

/** As {@link isPlanSellable}, for a product's own status and dates. A product summary reads `OK`. */
export function isProductSellable(product: IDataObject, nowMs: number): boolean {
	return windowOpen(product.productStatus ?? product.status, product.availableFrom, product.availableTo, nowMs, true);
}

function windowOpen(status: unknown, from: unknown, to: unknown, nowMs: number, okIsActive: boolean): boolean {
	const s = typeof status === 'string' ? status.trim().toUpperCase() : status;
	if (!(s === undefined || s === null || s === '' || s === 'ACTIVE' || (okIsActive && s === 'OK'))) return false;
	if (from !== undefined && from !== null && from !== '') {
		const f = typeof from === 'string' ? Date.parse(from) : NaN;
		if (!Number.isFinite(f) || f > nowMs) return false;
	}
	const t = typeof to === 'string' && to.trim() !== '' ? Date.parse(to) : NaN;
	return !Number.isFinite(t) || t > nowMs;
}

const ELEMENT_FIELDS = ['type', 'referenceId', 'actionType', 'quantity', 'fulfilledDate', 'term', 'termMode', 'shipAddId'];

/**
 * The body for `order/validate`, from known fields only. Validate saves nothing; dropping every
 * other field means an order-level flag such as `orderState` or `billThisOrder` can never reach
 * it, so Validate cannot be turned into Create by what is typed into the elements.
 */
export function validateOrderBody(accountNumber: string, elements: unknown): IDataObject {
	const list = (Array.isArray(elements) ? elements : [elements]) as IDataObject[];
	return {
		accountNumber,
		orderElement: list.map((e) => {
			const out: IDataObject = {};
			for (const k of ELEMENT_FIELDS) if (e?.[k] !== undefined) out[k] = e[k];
			if (Array.isArray(e?.overrideCharge)) {
				out.overrideCharge = (e.overrideCharge as IDataObject[]).map((c) => ({
					chargeId: c.chargeId,
					chargeType: c.chargeType,
					amount: c.amount,
				}));
			}
			return out;
		}),
	};
}

/** The refusals in an in-band validation response, or `[]` when there are none. */
export function validationProblems(response: IDataObject): IDataObject[] {
	const info = (response.validationResponse as IDataObject | undefined)?.validationErrorInfo;
	if (!Array.isArray(info)) return [];
	return (info as IDataObject[]).map((x) => ({
		code: String(x?.code ?? ''),
		message: String(x?.message ?? ''),
		values: Array.isArray(x?.value) ? (x.value as unknown[]).map(String) : [],
	}));
}
