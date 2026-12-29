# CLAUDE.md - n8n-nodes-onebill

## Project Overview

n8n community node for the OneBill billing and subscription management REST API. Published to npm as `@dszp/n8n-nodes-onebill`. Licensed MIT. Author: David Szpunar.

- **Type**: Programmatic n8n node (not declarative) — several operations read a record, change it, write it back and check the result
- **Node API Version**: 1 (stable)
- **Package manager**: npm
- **TypeScript target**: ES2019, strict mode enabled
- **Current version**: Check `package.json` for latest

## Repository Structure

```
credentials/
  OneBillApi.credentials.ts    # Base URL, Tenant ID, Client Secret, Username, Password, Scope
  oneBill.svg, oneBill.dark.svg
nodes/OneBill/
  OneBill.node.ts              # Main node entry (resource/operation routing)
  OneBill.node.json            # Codex metadata (`nodeVersion` stays `1.0`: it is the node type's version, not the package's)
  oneBill.svg, oneBill.dark.svg
  GenericFunctions.ts          # HTTP helper, in-band error check, pagination
  Safety.ts                    # Strips payment details, sellable plans, the validate body
  OrderRequests.ts             # What Create and Activate send
  QuoteUpdate.ts               # What a quote write sends, refuses and checks afterwards
  descriptions/                # One file per resource (10)
openapi/                       # API reference (not shipped in npm package)
  OneBill.OpenAPI3.0.json      # Also .yaml
docs/release-process.md        # How to release
TODO.md                        # Every operation, done and not done
```

## Key Commands

```bash
npm install          # Install dependencies
npm run build        # Compile TypeScript (n8n-node build)
npm run dev          # Launch n8n locally with this node loaded
npm run lint         # Run n8n node linter
npm run lint:fix     # Auto-fix lint issues
npm pack             # Build the .tgz a release attaches; see docs/release-process.md
```

## Architecture & Key Patterns

### Authentication (OAuth2 password grant, in the credential)
- `preAuthentication` in `OneBillApi.credentials.ts` sends `POST {baseUrl}/oauth/token` with query params `grant_type=password`, `client_id={tenantId}`, `client_secret`, `username`, `password={sha256hex}`, `scope`
- n8n stores the token in the hidden `accessToken` field, and after a 401 logs in again and retries once. The node keeps no token cache. n8n also keeps that token when the credential is edited, so it is stored with a hash of the login that got it, and `authenticate` does not send it for any other login.
- Only an `https://` Base URL is accepted

### Required Headers (every API request)
- `Authorization: Bearer {access_token}`
- `Content-Type: application/json`
- `Accept: application/json`
- `X-OB-Tenant-Identifier: {tenantId}` (mandatory since January 2025)

### Base URL
- Default: `https://app.onebillsoftware.com` (configurable in credentials)

### GenericFunctions.ts
- `oneBillApiRequest(method, endpoint, body, qs, skipErrorCheck)` — authenticated request through `httpRequestWithAuthentication`
- `assertNoApiError(response)` — OneBill reports most errors in the body of an HTTP 200, so every response goes through this unless the caller handles the error itself
- `oneBillApiRequestAllItems(method, endpoint, body, qs, dataKey, limit)` — GET pagination. It ends on a short page, because `totalCount` is missing on some endpoints

### Rules that came from measuring the API
- **No card or bank details leave the node.** `stripPaymentDetails` runs on every output item. Do not add an operation that returns `payInfo`.
- **Quote writes** (`QuoteUpdate.ts`): every line carries its `elementId` and term fields, what follows a term is sent as `followOnTerm` (OneBill returns it as `followOnTermDetails`), and the order is read back and compared. Cases that were not verified live are refused before anything is sent.
- `QuoteUpdate.ts` mirrors `src/quoteUpdate.ts` in `@dszp/onebill-lib`. **This node takes no runtime dependencies**, so copy a fix to both.
- The OpenAPI file is a converted Postman collection and is incomplete: it drops the saved examples and some working calls. Check https://dev.onebillsoftware.com/ as well.

### API Patterns
- **List endpoints use GET** with query params for pagination (`startCount`, `resultCount`, `countRequired`)
- **API path pattern**: `/rest/{ServiceName}/v1/{resource}`
- **Services**: ProductService, PromotionService, OrderService, SubscriberService, PartnerService, PaymentService, InvoiceService, BillingService, TicketManagementService, RuleService, UserService, UtilityService, CommonService

### Resources (10)
Subscriber, Lead, Order, Invoice, Payment, Product, Bundle, Ticket, Partner/Agent, Vendor. `TODO.md` lists the operations, known problems and what is not implemented (Promotions, Rules, User, Utility, Billing, Common).

### Node Features
- `usableAsTool: true` for AI agent compatibility
- `continueOnFail()` error handling on every item
- `constructExecutionMetaData` for proper item linking
- Delete, Close and Discard operations return `{ deleted: true }`
- `returnAll`/`limit` pattern on all list operations

## Code Style & Conventions

### Formatting (`.prettierrc.js`)
- Tabs (width 2), semicolons, single quotes, trailing commas (all)
- Print width: 100, LF line endings
- Arrow parens: always

### Linting
- ESLint flat config (`eslint.config.mjs`) with n8n node linter rules via `@n8n/node-cli`
- Must pass lint before publishing: `npm run lint`
- The package is `strict` in its `n8n` block: do not edit `eslint.config.mjs`

### TypeScript
- Strict mode with all checks enabled
- `useUnknownInCatchVariables: false` (exception)
- Incremental compilation, declaration files, source maps

## n8n Node Development Rules

Detailed n8n development standards are in `.claude/rules/` (auto-loaded when editing relevant files):

- @.claude/rules/n8n-ui-standards.md — UI text case, terminology, field layout, progressive disclosure
- @.claude/rules/n8n-code-standards.md — data handling, file structure, verification guidelines
- @.claude/rules/n8n-operations-naming.md — CRUD vocabulary, operation naming, error messages
- @.claude/rules/n8n-credentials.md — credential file structure, auth types
- @.claude/rules/n8n-http-helpers.md — HTTP request helpers, request options, body types

## CI/CD

- **No automated tests** — testing is manual via `npm run dev` against a OneBill tenant
- `ci.yml` runs lint and build on pull requests and on `main`
- `release-publish.yml` publishes to npm, with provenance, when a GitHub Release is published. npm can take a few minutes to list the version after the job succeeds.

## Key Documentation Links

- n8n Node Development: https://docs.n8n.io/integrations/creating-nodes/overview/
- OneBill Developer Guide: https://dev.onebillsoftware.com/
- OpenAPI spec: `openapi/OneBill.OpenAPI3.0.json` (in project, not shipped)

## Development Notes

- OneBill API version: 1.0.0. The OpenAPI file lists 182 operations across 13 services
- Complex nested structures (order elements, price plans) are exposed as JSON input fields
- Partner proxy header (`proxy_accountNumber`) support planned for future versions
- See `CHANGELOG.md` for version history
