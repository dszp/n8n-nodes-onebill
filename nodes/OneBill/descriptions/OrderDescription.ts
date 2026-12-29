import type { INodeProperties } from 'n8n-workflow';

export const orderOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: {
				resource: ['order'],
			},
		},
		options: [
			{
				name: 'Activate',
				value: 'activate',
				description: 'Start billing for the lines of an order that are pending billing',
				action: 'Activate an order',
			},
			{
				name: 'Convert Quote to Order',
				value: 'convertQuote',
				description: 'Turn a quote into an order that is pending billing, without activating it',
				action: 'Convert quote to order',
			},
			{
				name: 'Create',
				value: 'create',
				description: 'Place an order that is pending billing',
				action: 'Create an order',
			},
			{
				name: 'Create Quote',
				value: 'createQuote',
				description: 'Create a quote, without placing an order',
				action: 'Create a quote',
			},
			{
				name: 'Discard',
				value: 'discard',
				description: 'Permanently discard a quote, or an order that is pending billing',
				action: 'Discard an order',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Retrieve an order',
				action: 'Get an order',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of orders',
				action: 'Get many orders',
			},
			{
				name: 'Get Quote Document',
				value: 'getQuoteDocument',
				description: 'Download the rendered quote PDF for an order',
				action: 'Get quote document for order',
			},
			{
				name: 'Update Quote',
				value: 'updateQuote',
				description: 'Send your own JSON to update a quote',
				action: 'Update a quote',
			},
			{
				name: 'Update Quote Fields',
				value: 'updateQuoteFields',
				description: 'Change the name or custom fields of a quote',
				action: 'Update quote fields',
			},
			{
				name: 'Validate',
				value: 'validate',
				description: 'Price an order, with tax, without placing it. Nothing is saved.',
				action: 'Validate an order',
			},
		],
		default: 'getAll',
	},
];

// OneBill has no list of the declared order custom fields, so the list holds names found on recent orders and quotes.
const orderCustomFieldName: INodeProperties = {
	displayName: 'Name',
	name: 'name',
	type: 'resourceLocator',
	required: true,
	default: { mode: 'list', value: '' },
	description:
		'The list shows the fields found on your most recent quotes and orders. For a field that none of them has, choose By Name.',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			typeOptions: { searchListMethod: 'searchOrderCustomFields', searchable: true },
		},
		{
			displayName: 'By Name',
			name: 'name',
			type: 'string',
			placeholder: 'e.g. Project Code',
			hint: 'The label of the field, exactly as it appears in OneBill',
		},
	],
};

// Shared by Create and Create Quote.
const customFieldsOption: INodeProperties = {
	displayName: 'Custom Fields',
	name: 'customFields',
	type: 'fixedCollection',
	typeOptions: { multipleValues: true },
	placeholder: 'Add Custom Field',
	default: {},
	description: 'Order custom fields declared in your OneBill account under Settings > Custom Fields',
	options: [
		{
			displayName: 'Field',
			name: 'field',
			values: [
				orderCustomFieldName,
				{
					displayName: 'Value',
					name: 'value',
					type: 'string',
					default: '',
				},
			],
		},
	],
};

const expiryDateOption: INodeProperties = {
	displayName: 'Expiry Date',
	name: 'expiryDate',
	type: 'string',
	default: '',
	placeholder: 'e.g. 2027-01-31T00:00:00-08:00',
	description:
		'When a quote stops being valid. Include the UTC offset that OneBill shows on its own dates. Defaults to the period set in OneBill.',
};

const noteOption: INodeProperties = {
	displayName: 'Note',
	name: 'note',
	type: 'string',
	typeOptions: { rows: 3 },
	default: '',
	description: 'A note printed on the quote. Line breaks are kept.',
};

const orderAttributesOption: INodeProperties = {
	displayName: 'Order Attributes (JSON)',
	name: 'orderAttributes',
	type: 'json',
	default: '{}',
	placeholder: 'e.g. {"Project Code": "P-100"}',
	description:
		'The same values as Custom Fields, as a JSON object of names and values. For fields with several values or groups, use a JSON array of objects with "parameter" and "value": each object is sent to OneBill as you write it. If a name is in both, Custom Fields is used.',
};

export const orderFields: INodeProperties[] = [
	{
		displayName:
			'Every existing line you send must include its elementId and its term fields. OneBill adds a line sent without an elementId as a new line, and resets a term you leave out. A body with no orderElement is refused. Get the order first to read the IDs.',
		name: 'orderUpdateQuoteNotice',
		type: 'notice',
		default: '',
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['updateQuote'],
			},
		},
	},
	// ----------------------------------
	//         order: create / validate
	// ----------------------------------
	{
		displayName: 'Account Number',
		name: 'accountNumber',
		type: 'string',
		required: true,
		default: '',
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['create', 'createQuote', 'validate'],
			},
		},
		description: 'The subscriber account number the order or quote is for',
	},
	{
		displayName: 'Order Elements (JSON)',
		name: 'orderElements',
		type: 'json',
		required: true,
		default: '[]',
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['create', 'createQuote', 'validate'],
			},
		},
		description:
			'The order lines as a JSON array. Each line needs type ("2" for a price plan), referenceId (the price plan ID, not its code), actionType, quantity and fulfilledDate. Send what follows a term as followOnTerm, not followOnTermDetails.',
	},
	{
		displayName:
			'Validate sends only these fields per element: type, referenceId (the price plan ID, not its code), actionType, quantity, fulfilledDate, term, termMode, shipAddId and overrideCharge. A refusal, such as a price below the floor, is returned as output with ok set to false.',
		name: 'validateNotice',
		type: 'notice',
		default: '',
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['validate'],
			},
		},
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['create'],
			},
		},
		options: [
			{
				displayName: 'Bill This Order',
				name: 'billThisOrder',
				type: 'boolean',
				default: false,
				description: 'Whether to bill this order immediately',
			},
			{
				displayName: 'Coupon Code',
				name: 'couponCode',
				type: 'string',
				default: '',
				description: 'A coupon code to apply to the order',
			},
			customFieldsOption,
			expiryDateOption,
			{
				displayName: 'Generate Invoice Immediately',
				name: 'generateInvoiceImmediately',
				type: 'boolean',
				default: false,
				description: 'Whether to generate an invoice immediately after the order is placed',
			},
			noteOption,
			orderAttributesOption,
			{
				displayName: 'Order Name',
				name: 'orderName',
				type: 'string',
				default: '',
				description: 'A descriptive name for the order',
			},
			{
				displayName: 'Order State',
				name: 'orderState',
				type: 'options',
				options: [
					{ name: 'Order', value: 'ACTIVE' },
					{ name: 'Quote', value: 'QUOTE' },
				],
				default: 'ACTIVE',
				description:
					'Order places an order that is pending billing, which is also what happens without this field. Quote creates a quote, as the Create Quote operation does.',
			},
		],
	},

	// ----------------------------------
	//         order: createQuote
	// ----------------------------------
	{
		displayName:
			"Turn off OneBill's DocuSign integration before you use this. With it on, the quote gets a DocuSign envelope.",
		name: 'createQuoteNotice',
		type: 'notice',
		default: '',
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['createQuote'],
			},
		},
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['createQuote'],
			},
		},
		options: [
			customFieldsOption,
			expiryDateOption,
			noteOption,
			orderAttributesOption,
			{
				displayName: 'Order Name',
				name: 'orderName',
				type: 'string',
				default: '',
				description: 'The name of the quote. Defaults to its number.',
			},
		],
	},

	// ----------------------------------
	//         order: get / activate / updateQuote
	// ----------------------------------
	{
		displayName: 'Order Number',
		name: 'orderNumber',
		type: 'string',
		required: true,
		default: '',
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['get', 'activate', 'convertQuote', 'discard', 'updateQuote', 'updateQuoteFields', 'getQuoteDocument'],
			},
		},
	},

	// ----------------------------------
	//         order: activate
	// ----------------------------------
	{
		displayName: 'Activation Date',
		name: 'activationDate',
		type: 'string',
		default: '',
		placeholder: 'e.g. 2027-01-04T00:00:00-08:00',
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['activate'],
			},
		},
		description:
			"The date billing starts, in the past or the future. Include the UTC offset that OneBill shows on the order's own dates. Leave empty to use the date on each line.",
	},

	// ----------------------------------
	//         order: updateQuote
	// ----------------------------------
	{
		displayName: 'Update Fields (JSON)',
		name: 'updateBody',
		type: 'json',
		required: true,
		default: '{}',
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['updateQuote'],
			},
		},
		description: 'The fields to update on the quote as a JSON object',
	},

	// ----------------------------------
	//         order: convertQuote / updateQuoteFields
	// ----------------------------------
	{
		displayName:
			'Works on quotes in the Quote Created state with no order-level discount, no add-ons, no custom field with several values or a group, and no line whose term is followed by another term. Other quotes are left unchanged and the item fails.',
		name: 'quoteWriteNotice',
		type: 'notice',
		default: '',
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['convertQuote', 'updateQuoteFields'],
			},
		},
	},
	{
		displayName: 'Fields to Change',
		name: 'quoteFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['updateQuoteFields'],
			},
		},
		description: 'Saving creates a new version of the quote',
		options: [
			{
				displayName: 'Custom Fields',
				name: 'customFields',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				placeholder: 'Add Custom Field',
				default: {},
				description:
					'Order custom fields declared in your OneBill account under Settings > Custom Fields. Fields you do not list keep their values.',
				options: [
					{
						displayName: 'Field',
						name: 'field',
						values: [
							orderCustomFieldName,
							{
								displayName: 'Value',
								name: 'value',
								type: 'string',
								default: '',
							},
						],
					},
				],
			},
			{
				displayName: 'Order Name',
				name: 'orderName',
				type: 'string',
				default: '',
				description: 'The new name of the quote',
			},
		],
	},

	// ----------------------------------
	//         order: getAll
	// ----------------------------------
	{
		displayName:
			'This search returns every order EXCEPT quotes, and the reported total counts only what it returned — nothing in the response shows the omission. Turn on \'Include Quotes\' for the full history, or filter on a quote state.',
		name: 'orderGetAllQuoteNotice',
		type: 'notice',
		default: '',
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['getAll'],
			},
		},
	},
	{
		displayName: 'Include Quotes',
		name: 'includeQuotes',
		type: 'boolean',
		default: false,
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['getAll'],
			},
		},
		description:
			'Whether to also return quotes, which this search otherwise omits. Runs a second search and merges the results on order number. Cannot be combined with the other filters, because the search matches one field per request. Defaults to false.',
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['getAll'],
			},
		},
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		default: 50,
		typeOptions: {
			minValue: 1,
		},
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['getAll'],
				returnAll: [false],
			},
		},
		description: 'Max number of results to return',
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['getAll'],
			},
		},
		options: [
			{
				displayName: 'Account Number',
				name: 'accountNumber',
				type: 'string',
				default: '',
				description:
					'Return only this subscriber\'s orders. This is a shortcut for setting \'Search By\' to accountNumber and \'Search String\' to this value, and it takes precedence if you set those as well.',
			},
			{
				displayName: 'Order By',
				name: 'orderBy',
				type: 'string',
				default: '',
				description: 'The field to sort results by',
			},
			{
				displayName: 'Search By',
				name: 'searchBy',
				type: 'options',
				options: [
					{ name: 'Account Number', value: 'accountNumber' },
					{ name: 'Order Number', value: 'orderNumber' },
				],
				default: 'accountNumber',
				description:
					'Which field to search on. Switch to an expression to search on a field not listed here. \'Account Number\' above is a shortcut for this, and takes precedence if you set both.',
			},
			{
				displayName: 'Search String',
				name: 'searchString',
				type: 'string',
				default: '',
				description: 'The value to look for in the field chosen above. Add \'Search By\' as well, or this is ignored.',
			},
			{
				displayName: 'State',
				name: 'state',
				type: 'options',
				options: [
					{ name: 'Billing Active', value: '1006' },
					{ name: 'Cancelled', value: '1030' },
					{ name: 'Partially Fulfilled', value: '1016' },
					{ name: 'Pending Billing', value: '1005' },
					{ name: 'Quote', value: '1034' },
					{ name: 'Quote Expired', value: '1002' },
				],
				default: '1034',
				description:
					'Return only orders in this state. This is a shortcut for setting \'Search By\' to state, and cannot be combined with \'Account Number\'. A single read of an order reports its state differently: the name loses its spaces, and an expired quote reports 1007 rather than 1034.',
			},
		],
	},

	// ----------------------------------
	//         order: getQuoteDocument
	// ----------------------------------
	{
		displayName: 'Output Data Field Name',
		name: 'binaryPropertyName',
		type: 'string',
		required: true,
		default: 'data',
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['getQuoteDocument'],
			},
		},
		description: 'The name of the output field to put the PDF file in',
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: {
			show: {
				resource: ['order'],
				operation: ['getQuoteDocument'],
			},
		},
		options: [
			{
				displayName: 'Ignore If Missing',
				name: 'ignoreIfMissing',
				type: 'boolean',
				default: false,
				description:
					'Whether to return a flag instead of stopping when an order has no quote document. Most orders never had a quote, so absence is common. Defaults to false.',
			},
			{
				displayName: 'Version',
				name: 'version',
				type: 'number',
				default: 0,
				typeOptions: {
					minValue: 0,
				},
				description:
					'Which revision of the document to retrieve. Leave at 0 for the current one. Revisions are numbered from 1, and only the newest can be ordered against.',
			},
		],
	},
];
