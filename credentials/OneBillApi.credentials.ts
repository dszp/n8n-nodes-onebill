import { createHash } from 'crypto';
import type {
	IAuthenticateGeneric,
	ICredentialDataDecryptedObject,
	ICredentialTestRequest,
	ICredentialType,
	IDataObject,
	IHttpRequestHelper,
	INodeProperties,
	Icon,
} from 'n8n-workflow';

/** The base URL without a trailing slash. Only HTTPS is accepted: the token request carries the password hash and client secret. */
export function oneBillBaseUrl(raw: unknown): string {
	const baseUrl = String(raw ?? '').trim().replace(/\/+$/, '');
	if (!baseUrl.startsWith('https://')) {
		throw new Error(`The OneBill Base URL must start with https:// (got '${baseUrl}'). Update the OneBill API credential.`);
	}
	return baseUrl;
}

export class OneBillApi implements ICredentialType {
	name = 'oneBillApi';
	displayName = 'OneBill API';
	documentationUrl = 'https://dev.onebillsoftware.com/';
	icon: Icon = { light: 'file:oneBill.svg', dark: 'file:oneBill.dark.svg' };

	properties: INodeProperties[] = [
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://app.onebillsoftware.com',
			placeholder: 'e.g. https://app.onebillsoftware.com',
			description: 'The base URL of your OneBill instance. Do not include a trailing slash.',
		},
		{
			displayName: 'Tenant ID',
			name: 'tenantId',
			type: 'string',
			default: '',
			description:
				'Your OneBill Tenant ID. Found in Config > Settings > Business Profile > Tenant ID. Also used as the OAuth client_id.',
		},
		{
			displayName: 'Client Secret',
			name: 'clientSecret',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description:
				'The OAuth client secret. Found in the Business Profile section of the application.',
		},
		{
			displayName: 'Username',
			name: 'username',
			type: 'string',
			default: '',
			description: 'The username for your OneBill account',
		},
		{
			displayName: 'Password',
			name: 'password',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description:
				'The password for your OneBill account. It will be SHA256-hashed automatically before authenticating.',
		},
		{
			displayName: 'Access Token',
			name: 'accessToken',
			type: 'hidden',
			typeOptions: { expirable: true, password: true },
			default: '',
		},
		{
			displayName: 'Scope',
			name: 'scope',
			type: 'string',
			default: 'trust',
			description: 'OAuth scope. Defaults to "trust" and rarely needs to be changed.',
		},
	];

	/**
	 * Exchanges the stored login for an access token. n8n calls this when the token is empty, and
	 * again after a request answers 401, then stores the token in `accessToken`.
	 *
	 * OneBill takes the credentials in the query string, client secret included, and the password as
	 * its SHA-256 hex digest.
	 */
	async preAuthentication(this: IHttpRequestHelper, credentials: ICredentialDataDecryptedObject) {
		const response = (await this.helpers.httpRequest({
			method: 'POST',
			url: `${oneBillBaseUrl(credentials.baseUrl)}/oauth/token`,
			qs: {
				grant_type: 'password',
				client_id: credentials.tenantId,
				client_secret: credentials.clientSecret,
				username: credentials.username,
				password: createHash('sha256').update(String(credentials.password ?? '')).digest('hex'),
				scope: (credentials.scope as string) || 'trust',
			},
			json: true,
		})) as IDataObject;
		if (typeof response.access_token !== 'string' || response.access_token === '') {
			throw new Error('OneBill returned no access token. Check the Tenant ID, Client Secret, Username and Password.');
		}
		return { accessToken: response.access_token };
	}

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.accessToken}}',
				'X-OB-Tenant-Identifier': '={{$credentials.tenantId}}',
			},
		},
	};

	/** One subscriber, which any working login can read. */
	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
			url: '/rest/SubscriberService/v1/subscribers',
			qs: { startCount: 0, resultCount: 1 },
		},
	};
}
