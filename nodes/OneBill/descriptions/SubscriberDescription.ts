import type { INodeProperties } from 'n8n-workflow';

export const subscriberOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: {
				resource: ['subscriber'],
			},
		},
		options: [
			{
				name: 'Add Contact',
				value: 'addContact',
				description: 'Add a new contact to a subscriber',
				action: 'Add a contact to a subscriber',
			},
			{
				name: 'Close',
				value: 'close',
				description: 'Close a subscriber account permanently',
				action: 'Close a subscriber',
			},
			{
				name: 'Create',
				value: 'create',
				description: 'Create a new subscriber',
				action: 'Create a subscriber',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Retrieve a subscriber',
				action: 'Get a subscriber',
			},
			{
				name: 'Get Balance',
				value: 'getBalance',
				description: 'Retrieve the account balance for a subscriber',
				action: 'Get a subscriber balance',
			},
			{
				name: 'Get Contacts',
				value: 'getContacts',
				description: 'Retrieve all contacts for a subscriber',
				action: 'Get subscriber contacts',
			},
			{
				name: 'Get Documents',
				value: 'getDocuments',
				description: 'Retrieve the files uploaded against a subscriber',
				action: 'Get subscriber documents',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of subscribers',
				action: 'Get many subscribers',
			},
			{
				name: 'Get Payment Method Status',
				value: 'getPaymentMethodStatus',
				description: 'Whether the subscriber has a payment method on file, and its kind. No card or bank details are returned.',
				action: 'Get payment method status of a subscriber',
			},
			{
				name: 'Get Subscriptions',
				value: 'getSubscriptions',
				description: 'Retrieve all subscriptions for a subscriber',
				action: 'Get subscriber subscriptions',
			},
			{
				name: 'Remove Contact',
				value: 'removeContact',
				description: 'Remove a contact from a subscriber',
				action: 'Remove a contact from a subscriber',
			},
			{
				name: 'Reopen',
				value: 'reopen',
				description: 'Reopen a previously closed subscriber account',
				action: 'Reopen a subscriber',
			},
			{
				name: 'Resume',
				value: 'resume',
				description: 'Resume a suspended subscriber account',
				action: 'Resume a subscriber',
			},
			{
				name: 'Suspend',
				value: 'suspend',
				description: 'Suspend a subscriber account',
				action: 'Suspend a subscriber',
			},
			{
				name: 'Update',
				value: 'update',
				description: 'Update a subscriber',
				action: 'Update a subscriber',
			},
			{
				name: 'Update Contact',
				value: 'updateContact',
				description: 'Update a contact on a subscriber',
				action: 'Update a subscriber contact',
			},
		],
		default: 'getAll',
	},
];

export const subscriberFields: INodeProperties[] = [
	{
		displayName: 'Custom Fields',
		name: 'customFieldValues',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Custom Field',
		default: {},
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['create', 'update'],
			},
		},
		description:
			'Values for the custom fields declared in OneBill under Settings > Custom Fields. Existing values you do not list here are left as they are. Marking a custom field Mandatory in OneBill makes every update to an account that has no value for it fail, so avoid Mandatory on fields this node writes.',
		options: [
			{
				displayName: 'Field',
				name: 'field',
				values: [
					{
						displayName: 'Group Name or ID',
						name: 'group',
						type: 'options',
						typeOptions: { loadOptionsMethod: 'getCustomFieldGroups' },
						default: '',
						description: 'Choose a group from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
					},
					{
						displayName: 'Field Name or ID',
						name: 'fieldKey',
						type: 'options',
						typeOptions: {
							loadOptionsMethod: 'getCustomFieldNames',
							loadOptionsDependsOn: ['group'],
						},
						default: '',
						description: 'Choose a field from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
					},
					{
						displayName: 'Value',
						name: 'value',
						type: 'string',
						default: '',
						description: 'The value to store. OneBill returns every custom field value as a string.',
					},
					{
						displayName: 'Instance',
						name: 'instance',
						type: 'number',
						typeOptions: { minValue: 1 },
						default: 1,
						description:
							'Which repeat of the group this value belongs to, counting from 1. Rows sharing a number fill the same instance. A number beyond the instances already on the record creates a new one.',
					},
				],
			},
		],
	},
	// ----------------------------------
	//         subscriber: create
	// ----------------------------------
	{
		displayName: 'Account Name',
		name: 'accountName',
		type: 'string',
		required: true,
		default: '',
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['create'],
			},
		},
		description: 'The name of the subscriber account',
	},
	{
		displayName: 'First Name',
		name: 'firstName',
		type: 'string',
		required: true,
		default: '',
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['create'],
			},
		},
		description: 'The first name of the primary contact',
	},
	{
		displayName: 'Last Name',
		name: 'lastName',
		type: 'string',
		required: true,
		default: '',
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['create'],
			},
		},
		description: 'The last name of the primary contact',
	},
	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		placeholder: 'e.g. nathan@example.com',
		required: true,
		default: '',
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['create'],
			},
		},
		description: 'The email address of the primary contact',
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['create'],
			},
		},
		options: [
			{
				displayName: 'Account Attributes (JSON)',
				name: 'accountAttribute',
				type: 'json',
				default: '[]',
				description: 'Custom field values, as a JSON array in the shape the API returns them under \'accountAttribute\'. The fields must already be declared in OneBill under Settings > Custom Fields. Read a record first to see the exact keys and nesting.',
			},
			{
				displayName: 'Account Type',
				name: 'accountType',
				type: 'string',
				default: '',
				description: 'The type of account (e.g. Residential, Business)',
			},
			{
				displayName: 'Address Line 1',
				name: 'addressLine1',
				type: 'string',
				default: '',
				description: 'The first line of the billing address',
			},
			{
				displayName: 'Address Line 2',
				name: 'addressLine2',
				type: 'string',
				default: '',
				description: 'The second line of the billing address',
			},
			{
				displayName: 'Billing Day of Month',
				name: 'billingDayOfMonth',
				type: 'number',
				default: 1,
				description: 'The day of the month when billing occurs',
			},
			{
				displayName: 'Billing Frequency',
				name: 'billingFrequency',
				type: 'string',
				default: '',
				description: 'The billing frequency (e.g. Monthly, Quarterly, Annually)',
			},
			{
				displayName: 'City',
				name: 'city',
				type: 'string',
				default: '',
				description: 'The city of the billing address',
			},
			{
				displayName: 'Company',
				name: 'company',
				type: 'string',
				default: '',
				description: 'The company name',
			},
			{
				displayName: 'Country',
				name: 'country',
				type: 'string',
				default: '',
				description: 'The country of the billing address',
			},
			{
				displayName: 'Currency',
				name: 'currency',
				type: 'string',
				default: '',
				description: 'The currency code (e.g. USD, EUR)',
			},
			{
				displayName: 'External ID',
				name: 'externalId',
				type: 'string',
				default: '',
				description: 'An identifier for this account in an external system. Maximum 64 characters — OneBill rejects the whole update if the value is longer, leaving the previous value in place.',
			},
			{
				displayName: 'Invoice Delivery Preference',
				name: 'invoiceDeliveryPreference',
				type: 'string',
				default: '',
				description: 'How invoices should be delivered (e.g. Email, Print)',
			},
			{
				displayName: 'Invoice Format',
				name: 'invoiceFormat',
				type: 'string',
				default: '',
				description: 'The format of invoices (e.g. Summary, Detailed)',
			},
			{
				displayName: 'Phone',
				name: 'phone',
				type: 'string',
				default: '',
				description: 'The phone number of the primary contact',
			},
			{
				displayName: 'State',
				name: 'state',
				type: 'string',
				default: '',
				description: 'The state or province of the billing address',
			},
			{
				displayName: 'ZIP Code',
				name: 'zipCode',
				type: 'string',
				default: '',
				description: 'The postal or ZIP code of the billing address',
			},
		],
	},

	// ----------------------------------
	//         subscriber: get
	// ----------------------------------
	{
		displayName: 'Account Number',
		name: 'accountNumber',
		type: 'string',
		required: true,
		default: '',
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['get', 'update', 'close', 'suspend', 'resume', 'reopen', 'getBalance', 'getPaymentMethodStatus', 'getSubscriptions', 'getContacts', 'getDocuments', 'addContact', 'updateContact', 'removeContact'],
			},
		},
		description: 'The account number of the subscriber',
	},
	{
		displayName: 'Include Password Hashes',
		name: 'includePasswordHashes',
		type: 'boolean',
		default: false,
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['get', 'getContacts'],
			},
		},
		description:
			'Whether to include password hashes in contact user details. Disabled by default for security.',
	},

	// ----------------------------------
	//         subscriber: getAll
	// ----------------------------------
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		displayOptions: {
			show: {
				resource: ['subscriber'],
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
				resource: ['subscriber'],
				operation: ['getAll'],
				returnAll: [false],
			},
		},
		description: 'Max number of results to return',
	},
	{
		displayName: 'Status',
		name: 'status',
		type: 'multiOptions',
		options: [
			{ name: 'Active', value: 'Active' },
			{ name: 'Closed', value: 'Closed' },
			{ name: 'Inactive', value: 'Inactive' },
		],
		default: ['Active'],
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['getAll'],
			},
		},
		description:
			'Which account statuses to return. OneBill returns active accounts only and does not say so, which is why this defaults to Active rather than to everything. There is no "all" value in the API and only one status can be asked for at a time, so selecting several runs one search per status and merges the results. These three are the only values accepted — Delinquent, Suspended and the other statuses shown in the OneBill interface are rejected by the API.',
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['getAll'],
			},
		},
		options: [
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
					{ name: 'Company Name', value: 'companyName' },
					{ name: 'External ID', value: 'externalId' },
				],
				default: 'accountNumber',
				description:
					'Which field to search on. Switch to an expression to search on a field not listed here. Matching is by prefix and is not case sensitive.',
			},
			{
				displayName: 'Search String',
				name: 'searchString',
				type: 'string',
				default: '',
				description: 'The value to search for',
			},
			{
				displayName: 'Sort Ascending',
				name: 'ascending',
				type: 'boolean',
				default: true,
				description: 'Whether to sort results in ascending order',
			},
		],
	},

	// ----------------------------------
	//         subscriber: update
	// ----------------------------------
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['update'],
			},
		},
		options: [
			{
				displayName: 'Account Attributes (JSON)',
				name: 'accountAttribute',
				type: 'json',
				default: '[]',
				description: 'Custom field values, as a JSON array in the shape the API returns them under \'accountAttribute\'. The fields must already be declared in OneBill under Settings > Custom Fields. Read a record first to see the exact keys and nesting.',
			},
			{
				displayName: 'Account Name',
				name: 'accountName',
				type: 'string',
				default: '',
				description: 'The name of the subscriber account',
			},
			{
				displayName: 'Address Line 1',
				name: 'addressLine1',
				type: 'string',
				default: '',
				description: 'The first line of the billing address',
			},
			{
				displayName: 'Address Line 2',
				name: 'addressLine2',
				type: 'string',
				default: '',
				description: 'The second line of the billing address',
			},
			{
				displayName: 'City',
				name: 'city',
				type: 'string',
				default: '',
				description: 'The city of the billing address',
			},
			{
				displayName: 'Company',
				name: 'company',
				type: 'string',
				default: '',
				description: 'The company name',
			},
			{
				displayName: 'Country',
				name: 'country',
				type: 'string',
				default: '',
				description: 'The country of the billing address',
			},
			{
				displayName: 'Email',
				name: 'email',
				type: 'string',
				placeholder: 'name@email.com',
				default: '',
				description: 'The email address of the primary contact',
			},
			{
				displayName: 'External ID',
				name: 'externalId',
				type: 'string',
				default: '',
				description: 'An identifier for this account in an external system. Maximum 64 characters — OneBill rejects the whole update if the value is longer, leaving the previous value in place.',
			},
			{
				displayName: 'First Name',
				name: 'firstName',
				type: 'string',
				default: '',
				description: 'The first name of the primary contact',
			},
			{
				displayName: 'Last Name',
				name: 'lastName',
				type: 'string',
				default: '',
				description: 'The last name of the primary contact',
			},
			{
				displayName: 'Phone',
				name: 'phone',
				type: 'string',
				default: '',
				description: 'The phone number of the primary contact',
			},
			{
				displayName: 'State',
				name: 'state',
				type: 'string',
				default: '',
				description: 'The state or province of the billing address',
			},
			{
				displayName: 'ZIP Code',
				name: 'zipCode',
				type: 'string',
				default: '',
				description: 'The postal or ZIP code of the billing address',
			},
		],
	},

	// ----------------------------------
	//         subscriber: addContact
	// ----------------------------------
	{
		displayName: 'Email Address',
		name: 'emailAddress',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. nathan@example.com',
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['addContact'],
			},
		},
		description: 'The email address of the contact',
	},
	{
		displayName: 'Contact Fields',
		name: 'contactFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {
			firstName: '',
			lastName: '',
			primaryContact: false,
			billingContact: false,
			contactPhone: '',
			locale: 'en_US',
			userRoleName: 'ROLE_SUBSCRIBER',
		},
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['addContact'],
			},
		},
		options: [
			{
				displayName: 'Alternate Phone',
				name: 'alternatePhone',
				type: 'string',
				default: '',
				placeholder: 'e.g. 5551234567',
				description: 'The alternate phone number of the contact',
			},
			{
				displayName: 'Billing Contact',
				name: 'billingContact',
				type: 'boolean',
				default: false,
				description: 'Whether this contact is the billing contact',
			},
			{
				displayName: 'Cell Phone',
				name: 'cellPhone',
				type: 'string',
				default: '',
				placeholder: 'e.g. 5559876543',
				description: 'The cell phone number of the contact',
			},
			{
				displayName: 'Contact Phone',
				name: 'contactPhone',
				type: 'string',
				default: '',
				placeholder: 'e.g. 5551234567',
				description: 'The primary phone number of the contact',
			},
			{
				displayName: 'Contact Type',
				name: 'contactType',
				type: 'options',
				options: [
					{ name: 'Primary', value: 0 },
					{ name: 'Other', value: 1 },
					{ name: 'System', value: 2 },
				],
				default: 0,
				description: 'The type of contact. Use an expression to set other numeric values.',
			},
			{
				displayName: 'Enable Two-Step Verification',
				name: 'is2faEnabled',
				type: 'boolean',
				default: false,
				description: 'Whether two-step verification is enabled for this contact',
			},
			{
				displayName: 'First Name',
				name: 'firstName',
				type: 'string',
				default: '',
				description: 'The first name of the contact',
			},
			{
				displayName: 'Last Name',
				name: 'lastName',
				type: 'string',
				default: '',
				description: 'The last name of the contact',
			},
			{
				displayName: 'Locale',
				name: 'locale',
				type: 'string',
				default: 'en_US',
				description: 'The locale of the contact. Defaults to en_US.',
			},
			{
				displayName: 'Middle Name',
				name: 'middleName',
				type: 'string',
				default: '',
				description: 'The middle name of the contact',
			},
			{
				displayName: 'Primary Contact',
				name: 'primaryContact',
				type: 'boolean',
				default: false,
				description: 'Whether this contact is the primary contact',
			},
			{
				displayName: 'Salutation',
				name: 'salutation',
				type: 'string',
				default: '',
				description: 'The salutation for the contact',
			},
			{
				displayName: 'Title (Designation)',
				name: 'designation',
				type: 'string',
				default: '',
				description: 'The title or designation of the contact',
			},
			{
				displayName: 'User Role Name',
				name: 'userRoleName',
				type: 'string',
				default: 'ROLE_SUBSCRIBER',
				description: 'The role assigned to this contact. Defaults to ROLE_SUBSCRIBER.',
			},
			{
				displayName: 'Username',
				name: 'username',
				type: 'string',
				default: '',
				placeholder: 'e.g. nathan@example.com',
				description: 'The login username for this contact (typically an email address)',
			},
		],
	},

	// ----------------------------------
	//         subscriber: updateContact / removeContact
	// ----------------------------------
	{
		displayName: 'Contact Index',
		name: 'contactIndex',
		type: 'number',
		required: true,
		default: 0,
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['updateContact', 'removeContact'],
			},
		},
		description:
			"The zero-based index of the contact in the subscriber's contact array. Use 'Get Contacts' first to find the index.",
	},

	// ----------------------------------
	//         subscriber: updateContact
	// ----------------------------------
	{
		displayName: 'Update Fields',
		name: 'updateContactFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {
			firstName: '',
			lastName: '',
			primaryContact: false,
			billingContact: false,
			contactPhone: '',
			locale: 'en_US',
			userRoleName: 'ROLE_SUBSCRIBER',
		},
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['updateContact'],
			},
		},
		options: [
			{
				displayName: 'Alternate Phone',
				name: 'alternatePhone',
				type: 'string',
				default: '',
				placeholder: 'e.g. 5551234567',
				description: 'The alternate phone number of the contact',
			},
			{
				displayName: 'Billing Contact',
				name: 'billingContact',
				type: 'boolean',
				default: false,
				description: 'Whether this contact is the billing contact',
			},
			{
				displayName: 'Cell Phone',
				name: 'cellPhone',
				type: 'string',
				default: '',
				placeholder: 'e.g. 5559876543',
				description: 'The cell phone number of the contact',
			},
			{
				displayName: 'Contact Phone',
				name: 'contactPhone',
				type: 'string',
				default: '',
				placeholder: 'e.g. 5551234567',
				description: 'The primary phone number of the contact',
			},
			{
				displayName: 'Contact Type',
				name: 'contactType',
				type: 'options',
				options: [
					{ name: 'Primary', value: 0 },
					{ name: 'Other', value: 1 },
					{ name: 'System', value: 2 },
				],
				default: 0,
				description: 'The type of contact. Use an expression to set other numeric values.',
			},
			{
				displayName: 'Email Address',
				name: 'emailAddress',
				type: 'string',
				default: '',
				placeholder: 'e.g. nathan@example.com',
				description: 'The email address of the contact',
			},
			{
				displayName: 'Enable Two-Step Verification',
				name: 'is2faEnabled',
				type: 'boolean',
				default: false,
				description: 'Whether two-step verification is enabled for this contact',
			},
			{
				displayName: 'First Name',
				name: 'firstName',
				type: 'string',
				default: '',
				description: 'The first name of the contact',
			},
			{
				displayName: 'Last Name',
				name: 'lastName',
				type: 'string',
				default: '',
				description: 'The last name of the contact',
			},
			{
				displayName: 'Locale',
				name: 'locale',
				type: 'string',
				default: 'en_US',
				description: 'The locale of the contact. Defaults to en_US.',
			},
			{
				displayName: 'Middle Name',
				name: 'middleName',
				type: 'string',
				default: '',
				description: 'The middle name of the contact',
			},
			{
				displayName: 'Primary Contact',
				name: 'primaryContact',
				type: 'boolean',
				default: false,
				description: 'Whether this contact is the primary contact',
			},
			{
				displayName: 'Salutation',
				name: 'salutation',
				type: 'string',
				default: '',
				description: 'The salutation for the contact',
			},
			{
				displayName: 'Title (Designation)',
				name: 'designation',
				type: 'string',
				default: '',
				description: 'The title or designation of the contact',
			},
			{
				displayName: 'User Role Name',
				name: 'userRoleName',
				type: 'string',
				default: 'ROLE_SUBSCRIBER',
				description: 'The role assigned to this contact. Defaults to ROLE_SUBSCRIBER.',
			},
			{
				displayName: 'Username',
				name: 'username',
				type: 'string',
				default: '',
				placeholder: 'e.g. nathan@example.com',
				description: 'The login username for this contact (typically an email address)',
			},
		],
	},

	// ----------------------------------
	//         subscriber: getDocuments
	// ----------------------------------
	{
		displayName: 'Output Data Field Name',
		name: 'binaryPropertyName',
		type: 'string',
		required: true,
		default: 'data',
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['getDocuments'],
			},
		},
		description:
			'The name of the output field to put each file in. Not used when \'Metadata Only\' is on.',
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: {
			show: {
				resource: ['subscriber'],
				operation: ['getDocuments'],
			},
		},
		options: [
			{
				displayName: 'Metadata Only',
				name: 'metadataOnly',
				type: 'boolean',
				default: false,
				description:
					'Whether to return only the document details and leave out the files themselves, which are sent inline and make the response large. Defaults to false.',
			},
		],
	},
];
