# n8n-nodes-onebill

This is an n8n community node for the [OneBill](https://www.onebillsoftware.com/) billing and subscription management API.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/reference/license/) workflow automation platform.

[Installation](#installation) |
[Operations](#operations) |
[Credentials](#credentials) |
[API Coverage](#api-coverage) |
[Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation.

## Operations

> **Quotes and orders are the same object.** A quote is an order in a quote state, so both are
> read through the Order resource. `Get Many` returns every order **except** quotes and reports a
> total for that narrowed set, so the omission is invisible — turn on **Include Quotes** for the
> full history, or pick a quote state in the **State** filter. The search matches one field per
> request, so Include Quotes cannot be combined with another filter.

> **Reading an order reports its state differently from listing one.** In a list the field is
> `state` (a number) and the status keeps its spaces; a single read renames it to `orderState`
> (a string), removes the spaces (`Pending Billing` becomes `PendingBilling`), and reports an
> expired quote as `1007` rather than `1034`. An expression comparing a status literal works
> while iterating a list and stops working after a Get.
>
> | Number | Meaning |
> |---|---|
> | `1035` | Quote Draft: saved, not created yet |
> | `1034` | Quote Created (in a list, also an expired quote) |
> | `1002` | Quote Sent to the subscriber (in a list, sometimes an expired quote) |
> | `1020` | Quote Verified: signed through OneBill's own e-signature step |
> | `1007` | Quote Expired, on a single read only |
> | `1009` | Quote Deleted: a discarded quote or order. No search lists it; Get still returns it |
> | `1005` | Pending Billing: an order that is placed and not activated |
> | `1006` | Billing Active |

> **`netAmount` includes tax** — the opposite of the usual convention. Use `subtotal` for the
> pre-tax figure. `currency` is a symbol (`$`), not an ISO code.

> **No card or bank details leave this node.** OneBill's subscriber record carries every stored
> payment method: the numbers are masked, but the cardholder's name, the expiry, the bank's name
> and the billing address are not. The node removes `payInfo` from every output item, whatever the
> operation. **Get Payment Method Status** returns only `onFile` and the kind of the default method
> (`card`, `bank` or `other`). An expired card still counts as on file, because the payment
> processor may update it automatically.

> **Validate prices an order without saving it**, with tax. It sends only the per-element fields
> listed in the node, so it cannot carry an order-level flag. A refusal, such as a price below a
> charge's floor (`10ORD3113`), is returned as output with `ok: false` and a `problems` list.
> `referenceId` is the price plan's ID, not its code.

> **A plan's status does not say whether it can be sold.** A plan past its end date still reads
> `ACTIVE`. Product > Get Many > **Sellable Only** reads each product in full and keeps only plans
> that are active, started and not ended.


> ⚠️ **Turn off OneBill's DocuSign integration before you create quotes with this node.** With it on, a
> quote created through the API got a DocuSign envelope that nothing in OneBill's response showed, and
> DocuSign emailed a "Voided" notice when the quote was discarded. With it off, neither happened.

> **Changing, converting and discarding a quote.** **Update Quote Fields** and **Convert Quote to
> Order** read the quote, send every line back, then read it again and fail if anything else changed.
> They accept only a quote in Quote Created with no order-level discount, no add-ons, no custom field
> with several values or a group, and no line whose term is followed by another term. Update Quote Fields creates a new quote version. Convert leaves the
> order pending billing; activating it is a separate step. **Discard** is permanent, and accepts only new
> quotes in Quote Created and new orders in Pending Billing. **Update Quote** sends the JSON you write
> with none of these checks: each existing line needs its `elementId` and its term fields, or OneBill
> adds a second copy of the line or resets its term, and still answers `OK`.

> **Creating a quote.** Run **Create Quote**. **Create** places an order, unless you set its **Order State** field
> to Quote. **Custom Fields** sets your order custom fields. Its list shows the fields
> found on your most recent quotes and orders, because OneBill does not list them. For any other field,
> choose **By Name**. For fields with several values or groups, use **Order Attributes (JSON)**. Each
> line looks like this:
>
> ```json
> {
>   "type": "2",
>   "referenceId": "10001",
>   "actionType": "New",
>   "quantity": "1",
>   "fulfilledDate": "2027-01-04T00:00:00-08:00",
>   "term": 24,
>   "termMode": "M",
>   "termAction": 1,
>   "alignToCycle": true,
>   "followOnTerm": { "termAligned": false, "termType": 1 },
>   "overridenVariableDiscount": "10",
>   "discountCycle": 3
> }
> ```
>
> `referenceId` is the price plan's ID, not its code. The last two fields take 10% off for three
> cycles; leave them out for no discount. The spelling `overridenVariableDiscount` is OneBill's. Run
> **Validate** first to see the price before discounts. The quote PDF names your API login
> as the contact, so give that login a name and email address your customers can use.

### Subscriber
- Create, Get, Get Many, Update, Close, Suspend, Resume, Reopen
- Get Balance, Get Payment Method Status, Get Subscriptions, Get Documents
- Get Contacts, Add Contact, Update Contact, Remove Contact

### Lead
- Create, Get, Get Many, Update, Convert to Subscriber

### Order
- Create, Create Quote, Get, Get Many, Validate, Activate, Update Quote, Update Quote Fields, Convert Quote to Order, Discard, Get Quote Document

### Invoice
- Get, Get Many, Modify

### Payment
- Create, Get Many, Get for Subscriber

### Product
- Create, Get, Get Many, Update, Delete

### Bundle
- Create, Get, Get Many, Update

### Ticket
- Create, Get, Update, Get History

### Partner/Agent
- Create, Get, Update, Delete, Delete Contacts, Suspend, Resume

### Vendor
- Create, Get, Update

## Credentials

To use this node, you need the following credentials from your OneBill account:

| Field | Description |
|-------|-------------|
| **Base URL** | Your OneBill instance URL (default: `https://app.onebillsoftware.com`) |
| **Tenant ID** | Found in Config > Settings > Business Profile > Tenant ID |
| **Client Secret** | Found in the Business Profile section |
| **Username** | Your OneBill account username |
| **Password** | Your OneBill account password (SHA256-hashed automatically) |
| **Scope** | OAuth scope (default: `trust`) |

## API Coverage

This node has 61 operations across 10 resources, for the most common billing and subscription management tasks. They call 7 of the 13 services in OneBill's API. Two of the calls, Get Quote Document and Discard, work but are not in OneBill's developer guide.

### Implemented Endpoints

| Resource | Service | Operations |
|----------|---------|------------|
| **Subscriber** | SubscriberService | Create, Get, Get Many, Update, Close, Suspend, Resume, Reopen, Get Balance, Get Payment Method Status, Get Subscriptions, Get Documents, Get Contacts, Add Contact, Update Contact, Remove Contact |
| **Lead** | SubscriberService | Create, Get, Get Many, Update, Convert to Subscriber |
| **Order** | OrderService | Create, Create Quote, Get, Get Many, Validate, Activate, Update Quote, Update Quote Fields, Convert Quote to Order, Discard, Get Quote Document |
| **Invoice** | InvoiceService | Get, Get Many, Modify |
| **Payment** | PaymentService | Create, Get Many, Get for Subscriber |
| **Product** | ProductService | Create, Get, Get Many, Update, Delete |
| **Bundle** | ProductService | Create, Get, Get Many, Update |
| **Ticket** | TicketManagementService | Create, Get, Update, Get History |
| **Partner** | PartnerService | Create, Get, Update, Delete, Delete Contacts, Suspend, Resume |
| **Vendor** | PartnerService | Create, Get, Update |

### Not Yet Implemented

| Service | Calls in OneBill's guide | Description |
|---------|-----------|-------------|
| **PromotionService** | 22 | Coupon, Discount, Grant, Trial, Counter CRUD |
| **RuleService** | 61 | Rules for billing, collections, late fees, order validation, etc. |
| **UserService** | 6 | User CRUD and roles listing |
| **UtilityService** | 3 | Transaction and usage exports |
| **BillingService** | 1 | Transaction-level bill now |
| **CommonService** | 1 | Custom lists, such as ticket incident types |

Additional missing operations on implemented services:

| Service | Missing Operations |
|---------|-------------------|
| **SubscriberService** | Bill, Delete Bill Transactions, Upload Document, Swap/Modify Provisioning Attributes |
| **OrderService** | Re-rate |
| **PaymentService** | Delete Payment Profile |
| **ProductService** | Delete Price Plan, Resell Templates, Resell |
| **TicketManagementService** | Bulk Update, Edit Comment, Templates, Classifications, Response Templates, Departments, Incident Types, Tags |

## Resources

- [OneBill Developer Guide](https://dev.onebillsoftware.com/)
- [n8n Community Nodes Documentation](https://docs.n8n.io/integrations/community-nodes/)

## License

[MIT](LICENSE)
