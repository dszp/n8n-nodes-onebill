import type {
	IExecuteFunctions,
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchResult,
	INode,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import {
	isPlanSellable,
	isProductSellable,
	paymentMethodStatus,
	stripPaymentDetails,
	validateOrderBody,
	validationProblems,
} from './Safety';

/**
 * Parse a JSON string from a node parameter, providing a user-friendly error
 * message that names the field on invalid input.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseJsonField(node: INode, value: string, fieldName: string): any {
	try {
		return JSON.parse(value);
	} catch {
		throw new NodeOperationError(node, `Invalid JSON in '${fieldName}'`, {
			description: 'Check the JSON syntax and try again',
		});
	}
}

import {
	assertNoApiError,
	isMissingQuoteDocument,
	oneBillApiRequest,
	oneBillApiRequestAllItems,
} from './GenericFunctions';

import { activationLines, customFieldNames, customFieldRows, hasOffset, ORDER_STATE_NUMBERS, orderAttributeList } from './OrderRequests';
import {
	type OrderAttribute,
	PENDING_BILLING,
	QUOTE_CREATED,
	quoteWriteBody,
	quoteWriteDifferences,
	quoteWriteProblem,
	type QuoteChanges,
	DISCARDED,
	discardProblem,
	notInState,
} from './QuoteUpdate';
import { subscriberOperations, subscriberFields } from './descriptions/SubscriberDescription';
import { orderOperations, orderFields } from './descriptions/OrderDescription';
import { invoiceOperations, invoiceFields } from './descriptions/InvoiceDescription';
import { paymentOperations, paymentFields } from './descriptions/PaymentDescription';
import { productOperations, productFields } from './descriptions/ProductDescription';
import { ticketOperations, ticketFields } from './descriptions/TicketDescription';
import { leadOperations, leadFields } from './descriptions/LeadDescription';
import { bundleOperations, bundleFields } from './descriptions/BundleDescription';
import { partnerOperations, partnerFields } from './descriptions/PartnerDescription';
import { vendorOperations, vendorFields } from './descriptions/VendorDescription';

/**
 * The state code used to fetch the quote set.
 *
 * 1002 and 1034 are interchangeable as filter codes — both return every quote — but the rows
 * come back carrying one or the other, so a row's own state is not "which filter found it".
 */
const QUOTE_STATE_FILTER = '1034';

/**
 * Marks a handler result that carries binary data, so the execute loop attaches it rather than
 * flattening the item into JSON.  A plain object cannot express this: the file has to reach the
 * item's `binary` key, and base64 in a JSON field is technically a result and useless downstream.
 */
class BinaryItems {
	constructor(readonly items: INodeExecutionData[]) {}
}

/**
 * OneBill reports a document's `contentType` as a bare format name ("PDF"), not a MIME type.
 * Every document observed on a live tenant was a PDF, but map defensively.
 */
const DOCUMENT_MIME_TYPES: Record<string, string> = {
	PDF: 'application/pdf',
	CSV: 'text/csv',
	DOC: 'application/msword',
	DOCX: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
	JPEG: 'image/jpeg',
	JPG: 'image/jpeg',
	PNG: 'image/png',
	TXT: 'text/plain',
	XLS: 'application/vnd.ms-excel',
	XLSX: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

function documentMimeType(document: IDataObject): string {
	const contentType = (document.contentType as string) || '';
	return DOCUMENT_MIME_TYPES[contentType.toUpperCase()] ?? 'application/octet-stream';
}

function documentFileName(document: IDataObject): string {
	const name = ((document.name as string) || (document.id as string) || 'document').trim();
	const contentType = (document.contentType as string) || '';
	// Only add an extension when the stored name has none — these are user-uploaded names.
	if (name.includes('.') || contentType === '') {
		return name;
	}
	return `${name}.${contentType.toLowerCase()}`;
}

/**
 * Decode a base64 document into an n8n binary item.
 */
async function toBinaryItem(
	this: IExecuteFunctions,
	base64: string,
	fileName: string,
	mimeType: string,
	json: IDataObject,
	fieldName: string,
): Promise<INodeExecutionData> {
	const binaryData = await this.helpers.prepareBinaryData(
		Buffer.from(base64, 'base64'),
		fileName,
		mimeType,
	);
	return { json, binary: { [fieldName]: binaryData } };
}

export class OneBill implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'OneBill',
		name: 'oneBill',
		icon: { light: 'file:oneBill.svg', dark: 'file:oneBill.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Interact with the OneBill billing and subscription management API',
		defaults: {
			name: 'OneBill',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: 'oneBillApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Bundle',
						value: 'bundle',
					},
					{
						name: 'Invoice',
						value: 'invoice',
					},
					{
						name: 'Lead',
						value: 'lead',
					},
					{
						name: 'Order',
						value: 'order',
					},
					{
						name: 'Partner/Agent',
						value: 'partner',
					},
					{
						name: 'Payment',
						value: 'payment',
					},
					{
						name: 'Product',
						value: 'product',
					},
					{
						name: 'Subscriber',
						value: 'subscriber',
					},
					{
						name: 'Ticket',
						value: 'ticket',
					},
					{
						name: 'Vendor',
						value: 'vendor',
					},
				],
				default: 'subscriber',
			},
			...bundleOperations,
			...bundleFields,
			...invoiceOperations,
			...invoiceFields,
			...leadOperations,
			...leadFields,
			...orderOperations,
			...orderFields,
			...partnerOperations,
			...partnerFields,
			...paymentOperations,
			...paymentFields,
			...productOperations,
			...productFields,
			...subscriberOperations,
			...subscriberFields,
			...ticketOperations,
			...ticketFields,
			...vendorOperations,
			...vendorFields,
		],
	};

	methods = {
		listSearch: {
			async searchOrderCustomFields(this: ILoadOptionsFunctions, filter?: string): Promise<INodeListSearchResult> {
				const recent = async (qs: IDataObject): Promise<IDataObject[]> => {
					const response = await oneBillApiRequest.call(this, 'GET', '/rest/OrderService/v1/orders', {}, { startCount: 0, ...qs });
					return ((response.order ?? []) as IDataObject[]).slice(0, qs.resultCount as number);
				};
				// The order search leaves quotes out, so they are searched for by state. Both come newest first.
				const found = await Promise.all([
					recent({ resultCount: 15, searchBy: 'state', searchString: String(QUOTE_CREATED) }),
					recent({ resultCount: 10 }),
				]);
				const orders = await Promise.all(
					found.flat().map(async (row) => {
						try {
							return await oneBillApiRequest.call(this, 'GET', `/rest/OrderService/v1/orders/${encodeURIComponent(String(row.orderNumber))}`);
						} catch {
							// One unreadable order should not empty the list.
							return {};
						}
					}),
				);
				return { results: customFieldNames(orders, filter).map((name) => ({ name, value: name })) };
			},
		},
		loadOptions: {
			async getCustomFieldGroups(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const attributes = await loadDeclaredAttributes.call(this);
				const keys = [...new Set(attributes.map((attribute) => attribute.key as string))];
				return keys.sort().map((key) => ({ name: key, value: key }));
			},

			async getCustomFieldNames(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const group = this.getCurrentNodeParameter('group') as string;
				if (!group) {
					return [];
				}

				const attributes = await loadDeclaredAttributes.call(this);
				const keys = new Set<string>();
				for (const attribute of attributes) {
					if (attribute.key !== group) {
						continue;
					}
					const children = attribute.childAttribute;
					if (Array.isArray(children)) {
						for (const child of children as IDataObject[]) {
							keys.add(child.key as string);
						}
					}
				}

				// A non-group attribute has no children — it is its own field.
				if (keys.size === 0) {
					return [{ name: group, value: group }];
				}
				return [...keys].sort().map((key) => ({ name: key, value: key }));
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const resource = this.getNodeParameter('resource', 0) as string;
		const operation = this.getNodeParameter('operation', 0) as string;

		for (let i = 0; i < items.length; i++) {
			try {
				let responseData: IDataObject | IDataObject[] | BinaryItems;

				if (resource === 'subscriber') {
					responseData = await handleSubscriber.call(this, operation, i);
				} else if (resource === 'order') {
					responseData = await handleOrder.call(this, operation, i);
				} else if (resource === 'invoice') {
					responseData = await handleInvoice.call(this, operation, i);
				} else if (resource === 'payment') {
					responseData = await handlePayment.call(this, operation, i);
				} else if (resource === 'product') {
					responseData = await handleProduct.call(this, operation, i);
				} else if (resource === 'ticket') {
					responseData = await handleTicket.call(this, operation, i);
				} else if (resource === 'lead') {
					responseData = await handleLead.call(this, operation, i);
				} else if (resource === 'bundle') {
					responseData = await handleBundle.call(this, operation, i);
				} else if (resource === 'partner') {
					responseData = await handlePartner.call(this, operation, i);
				} else if (resource === 'vendor') {
					responseData = await handleVendor.call(this, operation, i);
				} else {
					throw new NodeApiError(this.getNode(), { message: `Unknown resource: ${resource}` } as JsonObject);
				}

				// No card or bank detail leaves this node, from any operation. See Safety.ts.
				if (responseData instanceof BinaryItems) {
					for (const item of responseData.items) stripPaymentDetails(item.json);
				} else {
					stripPaymentDetails(responseData);
				}

				if (responseData instanceof BinaryItems) {
					// Binary items carry a `binary` key that returnJsonArray would discard.
					for (const item of responseData.items) {
						returnData.push({ ...item, pairedItem: { item: i } });
					}
				} else {
					const executionData = this.helpers.constructExecutionMetaData(
						this.helpers.returnJsonArray(responseData),
						{ itemData: { item: i } },
					);
					returnData.push(...executionData);
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				// Both constructors hand back an error of their own class unchanged, so an API error keeps its HTTP
				// status and description; anything else becomes an operation error on this item.
				if (error instanceof NodeApiError) {
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject, { itemIndex: i });
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [returnData];
	}
}

/**
 * Strip password hashes from contact userDetail/userDetails objects in-place.
 */
function stripPasswordsFromContacts(contacts: IDataObject[]): void {
	for (const contact of contacts) {
		for (const key of ['userDetail', 'userDetails'] as const) {
			if (contact[key] && typeof contact[key] === 'object') {
				delete (contact[key] as IDataObject).password;
			}
		}
	}
}

/**
 * Reject a search string that has no field to search on.
 *
 * OneBill's list endpoints choose the field to match with `searchBy` and the value with
 * `searchString`.  A search string on its own is ignored and the endpoint returns
 * everything, so the filter reads as applied when it was not.
 */
function assertSearchable(
	node: INode,
	qs: IDataObject,
	itemIndex: number,
	hasAccountShortcut = false,
): void {
	if (!qs.searchString || qs.searchBy) {
		return;
	}

	const shortcut = hasAccountShortcut
		? " Or use the 'Account Number' filter to search on an account number."
		: '';

	throw new NodeOperationError(node, "Filter 'Search String' needs 'Search By' set as well", {
		itemIndex,
		description: `Add the 'Search By' filter to choose which field to search on.${shortcut}`,
	});
}

/**
 * Build a full-record PUT body from a record that was just read back from the API.
 *
 * OneBill treats a PUT as a whole-record replace: a body carrying only the changed
 * keys returns 200 and applies the change, but silently clears unrelated fields on
 * the record.  Every update must therefore be a read-modify-write of the complete
 * record.  `status` is a response artefact and must not be echoed back.
 */
function buildFullUpdateBody(record: IDataObject, changes: IDataObject): IDataObject {
	const body: IDataObject = { ...record, ...changes };
	delete body.status;

	if (Array.isArray(body.accountAttribute)) {
		body.accountAttribute = stripBlankAttributeGroups(body.accountAttribute as IDataObject[]);
	}

	return body;
}

/**
 * True when a custom-field row carries no value at all.  A blank placeholder child omits
 * the `value` key entirely rather than sending an empty string.
 */
function hasAttributeValue(attribute: IDataObject): boolean {
	return typeof attribute.value === 'string' && attribute.value !== '';
}

/**
 * Drop custom-field group instances that hold no values.
 *
 * OneBill materialises a blank instance of every declared group onto every record, so a
 * record read back for a write is full of placeholders.  Echoing them returns meaningless
 * rows, and if any field in the group is marked Mandatory the whole write is rejected.
 * Partially filled instances are kept — a blank optional field beside a populated one is
 * meaningful.
 */
function stripBlankAttributeGroups(attributes: IDataObject[]): IDataObject[] {
	return attributes.filter((attribute) => {
		const children = attribute.childAttribute;
		if (Array.isArray(children)) {
			return (children as IDataObject[]).some(hasAttributeValue);
		}
		return hasAttributeValue(attribute);
	});
}

/**
 * Read the tenant's declared custom-field schema off a live record.
 *
 * There is no API that lists custom-field definitions — declaring one is a UI action.  But
 * OneBill returns a blank instance of every declared group on every record, so any single
 * record carries the full schema.  The search rows do not include `accountAttribute`, so
 * this has to be a single-record GET.
 */
async function loadDeclaredAttributes(this: ILoadOptionsFunctions): Promise<IDataObject[]> {
	const resource = (this.getCurrentNodeParameter('resource') as string) ?? 'subscriber';
	const isLead = resource === 'lead';
	const collection = isLead ? 'leads' : 'subscribers';

	let accountNumber = this.getCurrentNodeParameter('accountNumber') as string | undefined;

	if (!accountNumber) {
		// Creating a record: any existing one exposes the same declared schema.
		const first = await oneBillApiRequestAllItems.call(
			this,
			'GET',
			`/rest/SubscriberService/v1/${collection}`,
			{},
			{},
			'subscriber',
			1,
		);
		accountNumber = first[0]?.accountNumber as string | undefined;
	}

	if (!accountNumber) {
		return [];
	}

	const record = await oneBillApiRequest.call(
		this,
		'GET',
		`/rest/SubscriberService/v1/${collection}/${encodeURIComponent(accountNumber)}`,
	);

	const attributes = record.accountAttribute;
	return Array.isArray(attributes) ? (attributes as IDataObject[]) : [];
}

interface CustomFieldEntry {
	group: string;
	fieldKey: string;
	value: string;
	instance: number;
}

/**
 * Read the Custom Fields fixedCollection into a plain list, dropping rows with no group set.
 */
function readCustomFieldEntries(parameter: IDataObject): CustomFieldEntry[] {
	const rows = (parameter?.field as IDataObject[]) ?? [];
	return rows
		.filter((row) => row.group)
		.map((row) => ({
			group: row.group as string,
			fieldKey: (row.fieldKey as string) || (row.group as string),
			value: (row.value as string) ?? '',
			instance: Math.max(1, (row.instance as number) || 1),
		}));
}

/**
 * Merge Custom Fields rows into the record's `accountAttribute` array.
 *
 * The UI numbers group instances positionally from 1; OneBill identifies them by
 * `aggregator`, which the caller must assign — omitting it on a second instance fails with
 * `10CV00014 Duplicate key`.  Instance N therefore maps onto the Nth existing instance of
 * that group, and anything beyond that is created with `max(aggregator) + 1` for that group
 * key.  Numbering is per key: blank placeholders of different groups all carry 0 at once.
 *
 * Children are merged, not replaced — OneBill leaves unnamed children of a group untouched,
 * so only the rows the user listed are sent.
 */
function applyCustomFields(existing: IDataObject[], entries: CustomFieldEntry[]): IDataObject[] {
	const result: IDataObject[] = existing.map((group) => ({
		...group,
		childAttribute: Array.isArray(group.childAttribute)
			? (group.childAttribute as IDataObject[]).map((child) => ({ ...child }))
			: group.childAttribute,
	}));

	for (const entry of entries) {
		const instances = result.filter(
			(group) => group.key === entry.group && Number(group.aggregator) >= 1,
		);

		let target: IDataObject | undefined = instances[entry.instance - 1];
		if (!target) {
			const highest = result
				.filter((group) => group.key === entry.group)
				.reduce((max, group) => Math.max(max, Number(group.aggregator) || 0), 0);
			target = { key: entry.group, aggregator: highest + 1 };
			// A flat (non-group) attribute holds its value directly; a group holds children.
			if (entry.fieldKey !== entry.group) {
				target.childAttribute = [];
			}
			result.push(target);
		}

		if (entry.fieldKey === entry.group) {
			target.value = entry.value;
			continue;
		}

		const children = (target.childAttribute as IDataObject[]) ?? [];
		const child = children.find((candidate) => candidate.key === entry.fieldKey);
		if (child) {
			child.value = entry.value;
		} else {
			children.push({ key: entry.fieldKey, value: entry.value });
		}
		target.childAttribute = children;
	}

	return result;
}

/**
 * Build a communicationPoint array from individual contact fields
 * (emailAddress, contactPhone, cellPhone, alternatePhone) and remove
 * those fields from the source object so they are not sent as-is.
 */
function buildCommunicationPoints(fields: IDataObject): IDataObject[] {
	const fieldMap: Array<{ field: string; type: string }> = [
		{ field: 'emailAddress', type: 'EMAIL' },
		{ field: 'contactPhone', type: 'PHONE' },
		{ field: 'cellPhone', type: 'CPHONE' },
		{ field: 'alternatePhone', type: 'APHONE' },
	];
	const points: IDataObject[] = [];
	for (const { field, type } of fieldMap) {
		if (fields[field] !== undefined) {
			const value = fields[field] as string;
			points.push(value ? { type, value } : { type });
			delete fields[field];
		}
	}
	return points;
}

/**
 * Extract userDetail fields (username, userRoleName, is2faEnabled) from flat
 * contact fields into a nested userDetail object.  Removes the extracted keys
 * from the source object.  Returns undefined when no userDetail fields are set.
 */
function buildUserDetail(fields: IDataObject): IDataObject | undefined {
	const userDetailKeys = ['username', 'userRoleName', 'is2faEnabled'] as const;
	const detail: IDataObject = {};
	let hasAny = false;
	for (const key of userDetailKeys) {
		if (fields[key] !== undefined) {
			detail[key] = fields[key];
			delete fields[key];
			hasAny = true;
		}
	}
	return hasAny ? detail : undefined;
}

async function handleSubscriber(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[] | BinaryItems> {
	if (operation === 'create') {
		const body: IDataObject = {
			accountName: this.getNodeParameter('accountName', i) as string,
			firstName: this.getNodeParameter('firstName', i) as string,
			lastName: this.getNodeParameter('lastName', i) as string,
			email: this.getNodeParameter('email', i) as string,
		};
		const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
		if (additionalFields.accountAttribute && typeof additionalFields.accountAttribute === 'string') {
			additionalFields.accountAttribute = parseJsonField(this.getNode(), additionalFields.accountAttribute as string, 'Account Attributes');
		}
		Object.assign(body, additionalFields);

		const customFields = readCustomFieldEntries(
			this.getNodeParameter('customFieldValues', i, {}) as IDataObject,
		);
		if (customFields.length > 0) {
			body.accountAttribute = applyCustomFields(
				(body.accountAttribute as IDataObject[]) ?? [],
				customFields,
			);
		}

		return await oneBillApiRequest.call(this, 'POST', '/rest/SubscriberService/v1/subscriber', body);
	}

	if (operation === 'get') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		const response = await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}`,
		);
		delete response.status;
		const includeHashes = this.getNodeParameter('includePasswordHashes', i, false) as boolean;
		if (!includeHashes && response.contact) {
			stripPasswordsFromContacts(response.contact as IDataObject[]);
		}
		return response;
	}

	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', i) as boolean;
		const filters = this.getNodeParameter('filters', i) as IDataObject;
		const statuses = this.getNodeParameter('status', i, []) as string[];
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', i) as number);

		// OneBill accepts one status per search and has no "all" value, so covering several
		// means a pass each, merged.  With none selected the endpoint applies its own default,
		// which is active accounts only.
		assertSearchable(this.getNode(), filters, i);

		const passes: Array<string | undefined> = statuses.length > 0 ? statuses : [undefined];
		const seen = new Set<string>();
		const merged: IDataObject[] = [];

		for (const status of passes) {
			const qs: IDataObject = { ...filters };
			if (status) {
				qs.status = status;
			}

			const page = await oneBillApiRequestAllItems.call(
				this,
				'GET',
				'/rest/SubscriberService/v1/subscribers',
				{},
				qs,
				'subscriber',
				limit,
			);

			// An account can only hold one status, but merge defensively — a duplicate would
			// otherwise be reported twice with no indication.
			for (const subscriber of page) {
				const accountNumber = subscriber.accountNumber as string | undefined;
				if (accountNumber !== undefined) {
					if (seen.has(accountNumber)) {
						continue;
					}
					seen.add(accountNumber);
				}
				merged.push(subscriber);
			}

			if (limit && merged.length >= limit) {
				break;
			}
		}

		return limit ? merged.slice(0, limit) : merged;
	}

	if (operation === 'update') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		const updateFields = this.getNodeParameter('updateFields', i) as IDataObject;
		if (updateFields.accountAttribute && typeof updateFields.accountAttribute === 'string') {
			updateFields.accountAttribute = parseJsonField(this.getNode(), updateFields.accountAttribute as string, 'Account Attributes');
		}

		// Read the whole record first — see buildFullUpdateBody.  Deliberately a raw GET:
		// contact password hashes must survive the round-trip, so nothing is stripped here.
		const subscriber = await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}`,
		);

		const body = buildFullUpdateBody(subscriber, updateFields);
		const customFields = readCustomFieldEntries(
			this.getNodeParameter('customFieldValues', i, {}) as IDataObject,
		);
		if (customFields.length > 0) {
			body.accountAttribute = applyCustomFields(
				(body.accountAttribute as IDataObject[]) ?? [],
				customFields,
			);
		}

		return await oneBillApiRequest.call(
			this,
			'PUT',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}`,
			body,
		);
	}

	if (operation === 'close') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		await oneBillApiRequest.call(
			this,
			'DELETE',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}`,
		);
		return { deleted: true };
	}

	if (operation === 'suspend') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		return await oneBillApiRequest.call(
			this,
			'PUT',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}/suspend`,
		);
	}

	if (operation === 'resume') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		return await oneBillApiRequest.call(
			this,
			'PUT',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}/resume`,
		);
	}

	if (operation === 'reopen') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		return await oneBillApiRequest.call(
			this,
			'POST',
			`/rest/SubscriberService/v1/subscribers/reopen/${encodeURIComponent(accountNumber)}`,
		);
	}

	if (operation === 'getPaymentMethodStatus') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		const response = await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}`,
		);
		return { accountNumber, ...paymentMethodStatus(response) };
	}

	if (operation === 'getBalance') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		const response = await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}/balance`,
		);
		delete response.status;
		return response;
	}

	if (operation === 'getSubscriptions') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		const response = await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}/subscriptions`,
		);
		return (response.subscriptions as IDataObject[]) || [response];
	}

	if (operation === 'getDocuments') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		const options = this.getNodeParameter('options', i, {}) as IDataObject;
		const metadataOnly = options.metadataOnly === true;

		const response = await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}/documents`,
		);

		const documents = Array.isArray(response.documents)
			? (response.documents as IDataObject[])
			: [];

		// These are manually uploaded attachments — signed contracts and the like. Nothing
		// generated lives here, not even invoices, so this is not where rendered quotes are.
		if (metadataOnly) {
			return documents.map((document) => {
				const metadata: IDataObject = { ...document, accountNumber };
				delete metadata.content;
				return metadata;
			});
		}

		const fieldName = this.getNodeParameter('binaryPropertyName', i) as string;
		const items: INodeExecutionData[] = [];

		for (const document of documents) {
			const { content, ...metadata } = document;
			const json: IDataObject = { ...metadata, accountNumber };

			if (typeof content !== 'string' || content === '') {
				items.push({ json: { ...json, hasContent: false } });
				continue;
			}

			items.push(
				await toBinaryItem.call(
					this,
					content,
					documentFileName(document),
					documentMimeType(document),
					json,
					fieldName,
				),
			);
		}

		return new BinaryItems(items);
	}

	if (operation === 'getContacts') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		const response = await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}`,
		);
		const contacts = (response.contact as IDataObject[]) || [];
		const includeHashes = this.getNodeParameter('includePasswordHashes', i, false) as boolean;
		if (!includeHashes) {
			stripPasswordsFromContacts(contacts);
		}
		return contacts.map((contact, index) => ({ _contactIndex: index, ...contact }));
	}

	if (operation === 'addContact') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		const contactFields = this.getNodeParameter('contactFields', i) as IDataObject;

		// Email is a required standalone field for addContact
		contactFields.emailAddress = this.getNodeParameter('emailAddress', i) as string;

		// Build communicationPoint array from individual fields
		contactFields.communicationPoint = buildCommunicationPoints(contactFields);

		// Build nested userDetail from flat fields
		const userDetail = buildUserDetail(contactFields);
		if (userDetail) {
			contactFields.userDetail = userDetail;
		}

		// Get existing subscriber to read current contacts
		const subscriber = await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}`,
		);
		const contacts = (subscriber.contact as IDataObject[]) || [];
		contacts.push(contactFields);

		// Write the whole record back, not just the contact array — see buildFullUpdateBody
		const response = await oneBillApiRequest.call(
			this,
			'PUT',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}`,
			buildFullUpdateBody(subscriber, { contact: contacts }),
		);
		return response;
	}

	if (operation === 'updateContact') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		const contactIndex = this.getNodeParameter('contactIndex', i) as number;
		const updateContactFields = this.getNodeParameter('updateContactFields', i) as IDataObject;

		// Build communicationPoint array from individual fields
		const commPoints = buildCommunicationPoints(updateContactFields);
		if (commPoints.length > 0) {
			updateContactFields.communicationPoint = commPoints;
		}

		// Build nested userDetail from flat fields, merging with existing
		const userDetail = buildUserDetail(updateContactFields);
		if (userDetail) {
			updateContactFields.userDetail = userDetail;
		}

		// Get existing subscriber
		const subscriber = await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}`,
		);
		const contacts = (subscriber.contact as IDataObject[]) || [];

		if (contactIndex < 0 || contactIndex >= contacts.length) {
			throw new NodeOperationError(
				this.getNode(),
				`Contact index ${contactIndex} is out of bounds. The subscriber has ${contacts.length} contact(s) (indices 0–${contacts.length - 1}).`,
				{ itemIndex: i },
			);
		}

		// Merge update fields into the existing contact
		Object.assign(contacts[contactIndex], updateContactFields);

		// Write the whole record back, not just the contact array — see buildFullUpdateBody
		const response = await oneBillApiRequest.call(
			this,
			'PUT',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}`,
			buildFullUpdateBody(subscriber, { contact: contacts }),
		);
		return response;
	}

	if (operation === 'removeContact') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		const contactIndex = this.getNodeParameter('contactIndex', i) as number;

		// Get existing subscriber
		const subscriber = await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}`,
		);
		const contacts = (subscriber.contact as IDataObject[]) || [];

		if (contactIndex < 0 || contactIndex >= contacts.length) {
			throw new NodeOperationError(
				this.getNode(),
				`Contact index ${contactIndex} is out of bounds. The subscriber has ${contacts.length} contact(s) (indices 0–${contacts.length - 1}).`,
				{ itemIndex: i },
			);
		}

		contacts.splice(contactIndex, 1);

		// Write the whole record back, not just the contact array — see buildFullUpdateBody
		await oneBillApiRequest.call(
			this,
			'PUT',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}`,
			buildFullUpdateBody(subscriber, { contact: contacts }),
		);
		return { deleted: true };
	}

	throw new NodeOperationError(this.getNode(), `Unknown subscriber operation: ${operation}`);
}

/** Write a quote, then read it back: OneBill can answer OK and add a line, or refuse and still change the order. */
async function writeQuote(
	this: IExecuteFunctions,
	i: number,
	state: number,
	changes: QuoteChanges,
): Promise<IDataObject> {
	const orderNumber = this.getNodeParameter('orderNumber', i) as string;
	const endpoint = `/rest/OrderService/v1/orders/${encodeURIComponent(orderNumber)}`;
	const before = await oneBillApiRequest.call(this, 'GET', endpoint);
	const problem = quoteWriteProblem(before);
	if (problem) {
		throw new NodeOperationError(this.getNode(), `Quote '${orderNumber}' was not changed: ${problem}`, {
			itemIndex: i,
			description: 'This operation accepts quotes in the Quote Created state with no order-level discount, no add-ons, no custom field with several values or a group, and no line whose term is followed by another term. Make this change in OneBill instead.',
		});
	}

	const response = await oneBillApiRequest.call(this, 'PUT', endpoint, quoteWriteBody(before, state, changes), {}, true);
	const after = await oneBillApiRequest.call(this, 'GET', endpoint);
	if (response.status !== 'OK' && quoteWriteDifferences(before, after, Number(before.orderState)).length === 0) {
		assertNoApiError.call(this, response);
		throw new NodeApiError(this.getNode(), response as unknown as JsonObject, {
			message: `OneBill did not confirm the change to '${orderNumber}'`,
			itemIndex: i,
		});
	}
	const wrong = quoteWriteDifferences(before, after, state, changes);
	if (response.status !== 'OK' || wrong.length > 0) {
		throw new NodeOperationError(this.getNode(), `Order '${orderNumber}' was written, but the result is not what was asked for`, {
			itemIndex: i,
			description: `${wrong.join('; ') || 'OneBill refused the request and still changed the order'}. Check the order in OneBill before you run this again.`,
		});
	}
	return after;
}

/** Discard a quote or an order that is not active yet, then read it back. The address is not in OneBill's guide. */
async function discardOrder(this: IExecuteFunctions, i: number): Promise<IDataObject> {
	const orderNumber = this.getNodeParameter('orderNumber', i) as string;
	const endpoint = `/rest/OrderService/v1/orders/${encodeURIComponent(orderNumber)}`;
	const before = await oneBillApiRequest.call(this, 'GET', endpoint);
	const problem = discardProblem(before);
	if (problem) {
		throw new NodeOperationError(this.getNode(), `Order '${orderNumber}' was not discarded: ${problem}`, {
			itemIndex: i,
			description: 'This operation accepts new quotes in the Quote Created state and new orders that are pending billing. Cancel an active order in OneBill instead.',
		});
	}

	const state = Number(before.orderState);
	const response = await oneBillApiRequest.call(this, 'PUT', `${endpoint}/deleteOrder`, {}, { orderState: String(state) }, true);
	const after = await oneBillApiRequest.call(this, 'GET', endpoint);
	if (response.status !== 'OK' && notInState(after, state).length === 0) {
		assertNoApiError.call(this, response);
		throw new NodeApiError(this.getNode(), response as unknown as JsonObject, {
			message: `OneBill did not confirm that '${orderNumber}' was discarded`,
			itemIndex: i,
		});
	}
	const wrong = notInState(after, DISCARDED);
	if (response.status !== 'OK' || wrong.length > 0) {
		throw new NodeOperationError(this.getNode(), `Order '${orderNumber}' was not fully discarded`, {
			itemIndex: i,
			description: `${wrong.join('; ') || 'OneBill refused the request and still changed the order'}. Check the order in OneBill before you run this again.`,
		});
	}
	return { deleted: true };
}

/** A OneBill timestamp. Without an offset, OneBill's own time zone could move it to the day before. */
function dateWithOffset(this: IExecuteFunctions, i: number, value: string, field: string): string {
	const text = String(value).trim();
	if (!hasOffset(text)) {
		throw new NodeOperationError(this.getNode(), `'${field}' needs a date, a time and a UTC offset`, {
			itemIndex: i,
			description: 'For example 2027-01-04T00:00:00-08:00. Use the offset that OneBill shows on its own dates.',
		});
	}
	return text;
}

/** The Custom Fields rows, each with a name. */
function orderCustomFields(this: IExecuteFunctions, i: number, input: unknown): OrderAttribute[] {
	const rows = customFieldRows(input);
	if (rows.some((row) => row.parameter === '')) {
		throw new NodeOperationError(this.getNode(), "Every row in 'Custom Fields' needs a 'Name'", { itemIndex: i });
	}
	return rows;
}

async function handleOrder(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[] | BinaryItems> {
	if (operation === 'validate') {
		const body = validateOrderBody(
			this.getNodeParameter('accountNumber', i) as string,
			parseJsonField(this.getNode(), this.getNodeParameter('orderElements', i) as string, 'Order Elements'),
		);
		// A refusal is an answer about the order, not a failed call, so it is output rather than
		// thrown: inspect the in-band error ourselves and raise only what is not a refusal.
		const response = await oneBillApiRequest.call(
			this,
			'POST',
			'/rest/OrderService/v1/order/validate',
			body,
			{},
			true,
		);
		const problems = validationProblems(response);
		if (problems.length > 0) {
			return { ok: false, problems };
		}
		assertNoApiError.call(this, response);
		return { ok: true, ...response };
	}

	if (operation === 'create' || operation === 'createQuote') {
		const body: IDataObject = {
			accountNumber: this.getNodeParameter('accountNumber', i) as string,
			orderElement: parseJsonField(this.getNode(), this.getNodeParameter('orderElements', i) as string, 'Order Elements'),
		};
		const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
		const { orderAttributes, customFields, orderState, expiryDate, note, ...rest } = additionalFields;
		Object.assign(body, rest);
		let attributes = orderCustomFields.call(this, i, customFields);
		if (orderAttributes) {
			const list = orderAttributeList(parseJsonField(this.getNode(), orderAttributes as string, 'Order Attributes'));
			if (!list) {
				throw new NodeOperationError(this.getNode(), "'Order Attributes' must be a JSON object of names and values", {
					itemIndex: i,
					description: 'For example {"Project Code": "P-100"}. For several values or groups, use an array of objects with "parameter" and "value".',
				});
			}
			const named = new Set(attributes.map((a) => a.parameter));
			attributes = [...list.filter((a) => !named.has(a.parameter)), ...attributes];
		}
		if (attributes.length > 0) body.orderAttribute = attributes;
		const state = operation === 'createQuote' ? 'QUOTE' : (orderState as string | undefined);
		if (state) body.orderState = ORDER_STATE_NUMBERS[state] ?? state;
		if (note) body.note = note;
		if (expiryDate) body.expiryDate = dateWithOffset.call(this, i, expiryDate as string, 'Expiry Date');
		return await oneBillApiRequest.call(this, 'POST', '/rest/OrderService/v1/order', body);
	}

	if (operation === 'get') {
		const orderNumber = this.getNodeParameter('orderNumber', i) as string;
		return await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/OrderService/v1/orders/${encodeURIComponent(orderNumber)}`,
		);
	}

	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', i) as boolean;
		const filters = this.getNodeParameter('filters', i) as IDataObject;
		const includeQuotes = this.getNodeParameter('includeQuotes', i, false) as boolean;
		const qs: IDataObject = { ...filters };
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', i) as number);

		const state = qs.state as string | undefined;
		delete qs.state;

		// Only one search pair is honoured per request, so the two shortcuts cannot both apply.
		// Silently dropping one would return a plausible list filtered by the wrong thing.
		if (qs.accountNumber && state) {
			throw new NodeOperationError(
				this.getNode(),
				"Filters 'Account Number' and 'State' cannot be combined",
				{
					itemIndex: i,
					description:
						'The orders search matches one field per request. Filter on one of them and narrow the results afterwards.',
				},
			);
		}

		// The orders search selects a field with searchBy and matches it with searchString,
		// the same shape the subscriber search uses.  A bare `accountNumber` query parameter
		// is ignored, and the result is every account's orders rather than an empty list.
		if (qs.accountNumber) {
			qs.searchBy = 'accountNumber';
			qs.searchString = qs.accountNumber;
			delete qs.accountNumber;
		} else if (state) {
			qs.searchBy = 'state';
			qs.searchString = state;
		}

		assertSearchable(this.getNode(), qs, i, true);

		// With no state filter the endpoint returns every order EXCEPT quotes, and reports a
		// totalCount for that narrowed set — so nothing in the response reveals the omission.
		// A tenant's full order history is the default set plus the quote set, which means a
		// second pass.  It cannot be combined with another search: the quote pass has to spend
		// the one available search pair on `state`, so an account filter would be lost.
		if (includeQuotes) {
			if (qs.searchBy || qs.searchString) {
				throw new NodeOperationError(
					this.getNode(),
					"'Include Quotes' cannot be combined with another filter",
					{
						itemIndex: i,
						description:
							"Quotes are fetched by searching on state, and the orders search matches one field per request. Turn off 'Include Quotes', or filter the merged results afterwards.",
					},
				);
			}

			const seen = new Set<string>();
			const merged: IDataObject[] = [];

			for (const pass of [{}, { searchBy: 'state', searchString: QUOTE_STATE_FILTER }]) {
				const page = await oneBillApiRequestAllItems.call(
					this,
					'GET',
					'/rest/OrderService/v1/orders',
					{},
					{ ...qs, ...pass },
					'order',
					limit,
				);

				// The two passes are disjoint on a healthy tenant, but merge defensively — a
				// duplicate would otherwise be reported twice with no indication.
				for (const order of page) {
					const orderNumber = order.orderNumber as string | undefined;
					if (orderNumber !== undefined) {
						if (seen.has(orderNumber)) {
							continue;
						}
						seen.add(orderNumber);
					}
					merged.push(order);
				}

				if (limit && merged.length >= limit) {
					break;
				}
			}

			return limit ? merged.slice(0, limit) : merged;
		}

		return await oneBillApiRequestAllItems.call(
			this,
			'GET',
			'/rest/OrderService/v1/orders',
			{},
			qs,
			'order',
			limit,
		);
	}

	if (operation === 'getQuoteDocument') {
		const orderNumber = this.getNodeParameter('orderNumber', i) as string;
		const fieldName = this.getNodeParameter('binaryPropertyName', i) as string;
		const options = this.getNodeParameter('options', i, {}) as IDataObject;

		const qs: IDataObject = {};
		// `version` is the only parameter this endpoint reads.  quoteVersion, docVersion,
		// revision and quoteDocName are each accepted and silently ignored, returning the
		// CURRENT document — a wrong-named parameter hands over the wrong file and looks fine.
		if (options.version) {
			qs.version = options.version;
		}

		const response = await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/OrderService/v1/orders/${encodeURIComponent(orderNumber)}/quoteDocument`,
			{},
			qs,
			true,
		);

		if (isMissingQuoteDocument(response)) {
			if (options.ignoreIfMissing) {
				return { orderNumber, hasQuoteDocument: false };
			}
			throw new NodeOperationError(
				this.getNode(),
				`Order '${orderNumber}' has no quote document`,
				{
					itemIndex: i,
					description:
						"Most orders never had a quote, so this is a normal outcome. Turn on 'Ignore If Missing' to return a flag instead, or check the order number.",
				},
			);
		}

		// Anything else that came back in-band is a genuine rejection.
		assertNoApiError.call(this, response);

		const quotePdf = response.quotePdf as string | undefined;
		if (!quotePdf) {
			throw new NodeApiError(this.getNode(), response as unknown as JsonObject, {
				message: `Order '${orderNumber}' returned no quote document content`,
				description: 'The request succeeded but carried no document. Check the order number.',
			});
		}

		const quoteDocName = (response.quoteDocName as string) || orderNumber;
		const item = await toBinaryItem.call(
			this,
			quotePdf,
			`${quoteDocName}.pdf`,
			'application/pdf',
			{
				orderNumber,
				quoteDocName,
				hasQuoteDocument: true,
				...(options.version ? { version: options.version } : {}),
			},
			fieldName,
		);
		return new BinaryItems([item]);
	}

	if (operation === 'activate') {
		const orderNumber = this.getNodeParameter('orderNumber', i) as string;
		const date = this.getNodeParameter('activationDate', i, '') as string;
		const fulfilledDate = date ? dateWithOffset.call(this, i, date, 'Activation Date') : undefined;
		const endpoint = `/rest/OrderService/v1/orders/${encodeURIComponent(orderNumber)}`;
		const order = await oneBillApiRequest.call(this, 'GET', endpoint);
		const orderElement = activationLines(order, fulfilledDate);
		if (orderElement.length === 0) {
			throw new NodeOperationError(this.getNode(), `Order '${orderNumber}' has no lines that are pending billing`, {
				itemIndex: i,
				description: 'Only lines that are pending billing can be activated. To turn a quote into an order first, use Convert Quote to Order.',
			});
		}
		return await oneBillApiRequest.call(this, 'PUT', `${endpoint}/activate`, { accountNumber: order.accountNumber, orderElement });
	}

	if (operation === 'convertQuote') {
		return await writeQuote.call(this, i, PENDING_BILLING, {});
	}

	if (operation === 'discard') {
		return await discardOrder.call(this, i);
	}

	if (operation === 'updateQuoteFields') {
		const fields = this.getNodeParameter('quoteFields', i, {}) as IDataObject;
		const orderAttribute = orderCustomFields.call(this, i, fields.customFields);
		const changes: QuoteChanges = {
			...(fields.orderName ? { orderName: fields.orderName as string } : {}),
			orderAttribute,
		};
		if (!changes.orderName && orderAttribute.length === 0) {
			throw new NodeOperationError(this.getNode(), "Add an 'Order Name' or 'Custom Fields' to change", { itemIndex: i });
		}
		return await writeQuote.call(this, i, QUOTE_CREATED, changes);
	}

	if (operation === 'updateQuote') {
		const orderNumber = this.getNodeParameter('orderNumber', i) as string;
		const body = parseJsonField(this.getNode(), this.getNodeParameter('updateBody', i) as string, 'Update Body') as IDataObject;
		return await oneBillApiRequest.call(
			this,
			'PUT',
			`/rest/OrderService/v1/orders/${encodeURIComponent(orderNumber)}`,
			body,
		);
	}

	throw new NodeOperationError(this.getNode(), `Unknown order operation: ${operation}`);
}

async function handleInvoice(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'get') {
		const invoiceNumber = this.getNodeParameter('invoiceNumber', i) as string;
		return await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/InvoiceService/v1/invoices/${encodeURIComponent(invoiceNumber)}`,
		);
	}

	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', i) as boolean;
		const filters = this.getNodeParameter('filters', i) as IDataObject;
		const qs: IDataObject = { ...filters };
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', i) as number);

		// Verified live: this endpoint takes named parameters (accountNumber, invoiceNumber,
		// status) directly.  Unlike orders it has no searchBy/searchString pair — passing one
		// is ignored and every invoice comes back.

		return await oneBillApiRequestAllItems.call(
			this,
			'GET',
			'/rest/InvoiceService/v1/invoices',
			{},
			qs,
			'invoice',
			limit,
		);
	}

	if (operation === 'modify') {
		const invoiceNumber = this.getNodeParameter('invoiceNumber', i) as string;
		const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
		return await oneBillApiRequest.call(
			this,
			'PUT',
			`/rest/InvoiceService/v1/invoices/${encodeURIComponent(invoiceNumber)}/modify`,
			additionalFields,
		);
	}

	throw new NodeOperationError(this.getNode(), `Unknown invoice operation: ${operation}`);
}

async function handlePayment(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const body: IDataObject = {
			paymentMethod: this.getNodeParameter('paymentMethod', i) as string,
			paymentAmount: this.getNodeParameter('paymentAmount', i) as number,
			accountNumber: this.getNodeParameter('accountNumber', i) as string,
		};
		const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
		Object.assign(body, additionalFields);
		return await oneBillApiRequest.call(this, 'POST', '/rest/PaymentService/v1/payment', body);
	}

	if (operation === 'getAll') {
		const qs: IDataObject = {};
		const rangeFrom = this.getNodeParameter('rangeFrom', i) as string;
		const rangeTo = this.getNodeParameter('rangeTo', i) as string;
		if (rangeFrom) {
			qs.rangeFrom = rangeFrom;
		}
		if (rangeTo) {
			qs.rangeTo = rangeTo;
		}
		// Payment endpoint does not support pagination;
		// it returns all results matching the date range in a single response
		const response = await oneBillApiRequest.call(
			this,
			'GET',
			'/rest/PaymentService/v1/payments',
			{},
			qs,
		);
		return (response.payment as IDataObject[]) || [];
	}

	if (operation === 'getForSubscriber') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		const response = await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/PaymentService/v1/payments/${encodeURIComponent(accountNumber)}`,
		);
		// API returns an array with one wrapper object; extract the payment array so each payment is a separate item
		const responseArray = (Array.isArray(response) ? response : [response]) as IDataObject[];
		const first = (responseArray[0] || {}) as IDataObject;
		return (first.payment as IDataObject[]) || [];
	}

	throw new NodeOperationError(this.getNode(), `Unknown payment operation: ${operation}`);
}

async function handleProduct(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const body: IDataObject = {
			name: this.getNodeParameter('name', i) as string,
			code: this.getNodeParameter('code', i) as string,
			type: this.getNodeParameter('type', i) as string,
		};
		const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
		if (additionalFields.pricePlanInfos) {
			additionalFields.pricePlanInfos = parseJsonField(this.getNode(), additionalFields.pricePlanInfos as string, 'Price Plan Infos');
		}
		Object.assign(body, additionalFields);
		return await oneBillApiRequest.call(this, 'POST', '/rest/ProductService/v1/product', body);
	}

	if (operation === 'get') {
		const productCode = this.getNodeParameter('productCode', i) as string;
		return await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/ProductService/v1/products/${encodeURIComponent(productCode)}`,
		);
	}

	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', i) as boolean;
		const filters = this.getNodeParameter('filters', i) as IDataObject;
		const qs: IDataObject = { ...filters };
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', i) as number);
		assertSearchable(this.getNode(), qs, i);
		const options = this.getNodeParameter('options', i, {}) as IDataObject;

		if (!options.sellableOnly) {
			return await oneBillApiRequestAllItems.call(
				this,
				'GET',
				'/rest/ProductService/v1/products',
				{},
				qs,
				'product',
				limit,
			);
		}

		// The list carries no price plans, so read each product in full and keep only what can be
		// sold today. The limit applies to products returned, after filtering.
		const summaries = await oneBillApiRequestAllItems.call(
			this,
			'GET',
			'/rest/ProductService/v1/products',
			{},
			qs,
			'product',
		);
		const now = Date.now();
		const sellable: IDataObject[] = [];
		for (const summary of summaries) {
			if (!isProductSellable(summary, now) || !summary.code) continue;
			const product = await oneBillApiRequest.call(
				this,
				'GET',
				`/rest/ProductService/v1/products/${encodeURIComponent(summary.code as string)}`,
			);
			if (!isProductSellable(product, now)) continue;
			const plans = ((product.pricePlanInfos as IDataObject[]) ?? []).filter((p) => isPlanSellable(p, now));
			if (plans.length === 0) continue;
			delete product.status;
			sellable.push({ ...product, pricePlanInfos: plans });
			if (limit && sellable.length >= limit) break;
		}
		return sellable;
	}

	if (operation === 'update') {
		const body = parseJsonField(this.getNode(), this.getNodeParameter('updateBody', i) as string, 'Update Body') as IDataObject;
		return await oneBillApiRequest.call(this, 'PUT', '/rest/ProductService/v1/product', body);
	}

	if (operation === 'delete') {
		const productCode = this.getNodeParameter('productCode', i) as string;
		await oneBillApiRequest.call(
			this,
			'DELETE',
			`/rest/ProductService/v1/products/${encodeURIComponent(productCode)}`,
		);
		return { deleted: true };
	}

	throw new NodeOperationError(this.getNode(), `Unknown product operation: ${operation}`);
}

async function handleTicket(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const body: IDataObject = {
			subject: this.getNodeParameter('subject', i) as string,
			accountNumber: this.getNodeParameter('accountNumber', i) as string,
			priority: this.getNodeParameter('priority', i) as string,
		};
		const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
		Object.assign(body, additionalFields);
		return await oneBillApiRequest.call(
			this,
			'POST',
			'/rest/TicketManagementService/v1/ticket',
			body,
		);
	}

	if (operation === 'get') {
		const ticketNumber = this.getNodeParameter('ticketNumber', i) as string;
		return await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/TicketManagementService/v1/tickets/${encodeURIComponent(ticketNumber)}`,
		);
	}

	if (operation === 'update') {
		const ticketNumber = this.getNodeParameter('ticketNumber', i) as string;
		const updateFields = this.getNodeParameter('updateFields', i) as IDataObject;
		if (updateFields.conversation) {
			updateFields.conversation = parseJsonField(this.getNode(), updateFields.conversation as string, 'Conversation');
		}
		return await oneBillApiRequest.call(
			this,
			'PUT',
			`/rest/TicketManagementService/v1/tickets/${encodeURIComponent(ticketNumber)}`,
			updateFields,
		);
	}

	if (operation === 'getHistory') {
		const returnAll = this.getNodeParameter('returnAll', i) as boolean;
		const filters = this.getNodeParameter('filters', i) as IDataObject;
		const qs: IDataObject = { ...filters };
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', i) as number);
		return await oneBillApiRequestAllItems.call(
			this,
			'GET',
			'/rest/TicketManagementService/v1/searchTicketHistory',
			{},
			qs,
			'historyInfoList',
			limit,
		);
	}

	throw new NodeOperationError(this.getNode(), `Unknown ticket operation: ${operation}`);
}

async function handleLead(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const body: IDataObject = {
			accountName: this.getNodeParameter('accountName', i) as string,
		};
		const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
		if (additionalFields.contact && typeof additionalFields.contact === 'string') {
			additionalFields.contact = parseJsonField(this.getNode(), additionalFields.contact as string, 'Contact');
		}
		if (additionalFields.accountAttribute && typeof additionalFields.accountAttribute === 'string') {
			additionalFields.accountAttribute = parseJsonField(this.getNode(), additionalFields.accountAttribute as string, 'Account Attributes');
		}
		Object.assign(body, additionalFields);

		const customFields = readCustomFieldEntries(
			this.getNodeParameter('customFieldValues', i, {}) as IDataObject,
		);
		if (customFields.length > 0) {
			body.accountAttribute = applyCustomFields(
				(body.accountAttribute as IDataObject[]) ?? [],
				customFields,
			);
		}

		return await oneBillApiRequest.call(this, 'POST', '/rest/SubscriberService/v1/lead', body);
	}

	if (operation === 'get') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		return await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/SubscriberService/v1/leads/${encodeURIComponent(accountNumber)}`,
		);
	}

	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', i) as boolean;
		const filters = this.getNodeParameter('filters', i) as IDataObject;
		const qs: IDataObject = { ...filters };
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', i) as number);
		assertSearchable(this.getNode(), qs, i);

		return await oneBillApiRequestAllItems.call(
			this,
			'GET',
			'/rest/SubscriberService/v1/leads',
			{},
			qs,
			'subscriber',
			limit,
		);
	}

	if (operation === 'update') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		const updateFields = this.getNodeParameter('updateFields', i) as IDataObject;
		if (updateFields.contact && typeof updateFields.contact === 'string') {
			updateFields.contact = parseJsonField(this.getNode(), updateFields.contact as string, 'Contact');
		}
		if (updateFields.accountAttribute && typeof updateFields.accountAttribute === 'string') {
			updateFields.accountAttribute = parseJsonField(this.getNode(), updateFields.accountAttribute as string, 'Account Attributes');
		}

		// Read the whole record first — see buildFullUpdateBody.  Raw GET on purpose, as above.
		const lead = await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/SubscriberService/v1/leads/${encodeURIComponent(accountNumber)}`,
		);

		const body = buildFullUpdateBody(lead, updateFields);
		const customFields = readCustomFieldEntries(
			this.getNodeParameter('customFieldValues', i, {}) as IDataObject,
		);
		if (customFields.length > 0) {
			body.accountAttribute = applyCustomFields(
				(body.accountAttribute as IDataObject[]) ?? [],
				customFields,
			);
		}

		return await oneBillApiRequest.call(
			this,
			'PUT',
			`/rest/SubscriberService/v1/leads/${encodeURIComponent(accountNumber)}`,
			body,
		);
	}

	if (operation === 'convertToSubscriber') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		return await oneBillApiRequest.call(
			this,
			'POST',
			`/rest/SubscriberService/v1/subscribers/${encodeURIComponent(accountNumber)}/leadToSubscriber`,
		);
	}

	throw new NodeOperationError(this.getNode(), `Unknown lead operation: ${operation}`);
}

async function handleBundle(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const body: IDataObject = {
			bundleCode: this.getNodeParameter('bundleCode', i) as string,
			name: this.getNodeParameter('name', i) as string,
		};
		const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
		if (additionalFields.bundleProduct && typeof additionalFields.bundleProduct === 'string') {
			additionalFields.bundleProduct = parseJsonField(this.getNode(), additionalFields.bundleProduct as string, 'Bundle Product');
		}
		Object.assign(body, additionalFields);
		return await oneBillApiRequest.call(
			this,
			'POST',
			'/rest/ProductService/v1/products/bundle',
			body,
		);
	}

	if (operation === 'get') {
		const bundleCode = this.getNodeParameter('bundleCode', i) as string;
		return await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/ProductService/v1/bundles/${encodeURIComponent(bundleCode)}`,
		);
	}

	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', i) as boolean;
		const filters = this.getNodeParameter('filters', i) as IDataObject;
		const qs: IDataObject = { ...filters };
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', i) as number);
		assertSearchable(this.getNode(), qs, i);

		return await oneBillApiRequestAllItems.call(
			this,
			'GET',
			'/rest/ProductService/v1/bundles',
			{},
			qs,
			'bundle',
			limit,
		);
	}

	if (operation === 'update') {
		const body = parseJsonField(this.getNode(), this.getNodeParameter('updateBody', i) as string, 'Update Body') as IDataObject;
		return await oneBillApiRequest.call(
			this,
			'PUT',
			'/rest/ProductService/v1/products/bundle',
			body,
		);
	}

	throw new NodeOperationError(this.getNode(), `Unknown bundle operation: ${operation}`);
}

async function handlePartner(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const body: IDataObject = {
			accountName: this.getNodeParameter('accountName', i) as string,
		};
		const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
		if (additionalFields.contacts && typeof additionalFields.contacts === 'string') {
			additionalFields.contacts = parseJsonField(this.getNode(), additionalFields.contacts as string, 'Contacts');
		}
		Object.assign(body, additionalFields);
		return await oneBillApiRequest.call(
			this,
			'POST',
			'/rest/PartnerService/v1/partners',
			body,
		);
	}

	if (operation === 'get') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		const response = await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/PartnerService/v1/partners/${encodeURIComponent(accountNumber)}`,
		);
		delete response.status;

		// Flatten primary address to top-level fields
		const addresses = response.address as IDataObject[] | undefined;
		if (addresses && addresses.length > 0) {
			const primary =
				addresses.find((a) => a.defaultBilling) || addresses[0];
			response._addressLine1 = primary.addLine1 || '';
			response._addressLine2 = primary.addLine2 || '';
			response._city = primary.city || '';
			response._state = primary.state || '';
			response._country = primary.country || '';
			response._zip = primary.zip || '';
		}

		// Flatten primary contact to top-level fields and optionally strip passwords
		const includeHashes = this.getNodeParameter('includePasswordHashes', i, false) as boolean;
		const contacts = response.contact as IDataObject[] | undefined;
		if (contacts && contacts.length > 0) {
			if (!includeHashes) {
				stripPasswordsFromContacts(contacts);
			}
			const primary =
				contacts.find((c) => c.primaryContact) || contacts[0];
			response._contactFirstName = primary.firstName || '';
			response._contactLastName = primary.lastName || '';
			const comPoints = primary.communicationPoint as IDataObject[] | undefined;
			if (comPoints) {
				for (const cp of comPoints) {
					if (cp.type === 'EMAIL' && cp.value) response._contactEmail = cp.value;
					if (cp.type === 'PHONE' && cp.value) response._contactPhone = cp.value;
					if (cp.type === 'CPHONE' && cp.value) response._contactCellPhone = cp.value;
					if (cp.type === 'APHONE' && cp.value) response._contactAltPhone = cp.value;
				}
			}
		}
		return response;
	}

	if (operation === 'delete') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		await oneBillApiRequest.call(
			this,
			'DELETE',
			`/rest/PartnerService/v1/partners/${encodeURIComponent(accountNumber)}`,
		);
		return { deleted: true };
	}

	if (operation === 'deleteContacts') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		const contactIds = parseJsonField(this.getNode(), this.getNodeParameter('contactIds', i) as string, 'Contact IDs') as string[];
		return await oneBillApiRequest.call(
			this,
			'PUT',
			`/rest/PartnerService/v1/channel/deleteContacts/${encodeURIComponent(accountNumber)}`,
			{ contactIds },
		);
	}

	if (operation === 'suspend') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		return await oneBillApiRequest.call(
			this,
			'PUT',
			`/rest/PartnerService/v1/partners/${encodeURIComponent(accountNumber)}/suspend`,
		);
	}

	if (operation === 'resume') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		return await oneBillApiRequest.call(
			this,
			'PUT',
			`/rest/PartnerService/v1/partners/${encodeURIComponent(accountNumber)}/resume`,
		);
	}

	if (operation === 'update') {
		const body = parseJsonField(this.getNode(), this.getNodeParameter('updateBody', i) as string, 'Update Body') as IDataObject;
		return await oneBillApiRequest.call(
			this,
			'PUT',
			'/rest/PartnerService/v1/partners',
			body,
		);
	}

	throw new NodeOperationError(this.getNode(), `Unknown partner operation: ${operation}`);
}

async function handleVendor(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'create') {
		const body: IDataObject = {
			accountName: this.getNodeParameter('accountName', i) as string,
		};
		const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
		if (additionalFields.contacts && typeof additionalFields.contacts === 'string') {
			additionalFields.contacts = parseJsonField(this.getNode(), additionalFields.contacts as string, 'Contacts');
		}
		Object.assign(body, additionalFields);
		return await oneBillApiRequest.call(
			this,
			'POST',
			'/rest/PartnerService/v1/vendor',
			body,
		);
	}

	if (operation === 'get') {
		const accountNumber = this.getNodeParameter('accountNumber', i) as string;
		return await oneBillApiRequest.call(
			this,
			'GET',
			`/rest/PartnerService/v1/vendor/${encodeURIComponent(accountNumber)}`,
		);
	}

	if (operation === 'update') {
		const body = parseJsonField(this.getNode(), this.getNodeParameter('updateBody', i) as string, 'Update Body') as IDataObject;
		return await oneBillApiRequest.call(
			this,
			'PUT',
			'/rest/PartnerService/v1/vendor',
			body,
		);
	}

	throw new NodeOperationError(this.getNode(), `Unknown vendor operation: ${operation}`);
}
