# Print Job Manager

Static Astro + React order/job tracker backed by Firebase Authentication and Cloud Firestore. Designed for GitHub Pages.

## Included

- Authorized-user-only access (Firebase Email/Password Auth + `authorizedUsers/{uid}` allowlist)
- Sequential order numbers using a Firestore transaction counter
- Orders with billing/shipping, references, shipping, tracking, due date, FOB, notes, internal shop notes, tax, markup, discount
- Print/manufacturing, fulfillment, and service line items
- Editable production configuration: presses, print modes, qualities, cutters, substrates, laminates, finishing tags
- Press compatibility for print modes and print qualities
- Square-inch/time estimator with global shop labor rate
- Customer address book / autofill
- Order filtering/sorting
- Printable group invoices and CSV downloads for a customer's shipped orders
- Edit, duplicate, and delete line items and orders
- Print-ready one-job-per-page job tickets plus packing slip/signature box
- Firestore security rules
- GitHub Pages Actions deployment workflow

## Group invoices

Open **Group Invoice** from the sidebar or a customer profile. All shipped orders linked to that customer start checked. Uncheck any orders to leave them for later. The preview and CSV calculate tax, markup, discount and shipping separately for each order.

Use **Print invoice** to print or save a PDF, or **Download CSV** for itemized rows, order totals and the invoice total. After invoicing, choose **Mark selected as closed** and confirm. If any selected order has changed since loading, the entire close action stops. Refresh orders and review the selection again.

The completed invoice remains available on the page until you refresh, change customers or leave. Save a copy for your records. Only the order status changes are stored in Firestore.

## Firebase setup

1. Create a Firebase project and a Firestore database.
2. Enable **Authentication > Sign-in method > Email/Password**.
3. Create each allowed user in **Authentication > Users**. Do not provide public signup.
4. For every allowed user, manually create a Firestore document:
   - Collection: `authorizedUsers`
   - Document ID: the user's Firebase Auth UID
   - Field: `active` = `true`
5. Deploy `firestore.rules` with Firebase CLI or paste them into the Firestore Rules screen.
6. Copy `.env.example` to `.env` and fill in the Firebase web app config.

Firebase web configuration values are identifiers, not server secrets. Security is enforced by Authentication + Firestore Security Rules.

## Seed production options

Use the Production Setup screen after logging in. Suggested initial entries:

- Press: Canon Arizona, Canon Colorado
- Print Mode: 4/0, 4/0+WHT, 4/4, 4/4+WHT
- Print Quality: High Quality, Production, High Quality Gloss, High Quality Matte
- Cutter: Colex, Graphtec, Laser
- Substrate: GL 304 Vinyl, GL 208 Vinyl
- Laminate: Soft Touch Premium, Gloss Dry Erase
- Finishing Tags: grommets

Associate Print Modes and Print Qualities with compatible presses using their checkboxes.

## Estimator formula

For print/manufacturing items:

```
areaEach = (width + 2*bleed) * (height + 2*bleed)
totalArea = areaEach * quantity
machineMaterialCost = Σ(option.costPerSquareInch * totalArea)
totalMinutes = Σ(option.timePerSquareInch * totalArea)
laborCost = totalMinutes / 60 * shopLaborRatePerHour
estimatedTotal = machineMaterialCost + laborCost
costPer = estimatedTotal / quantity
```

The resulting `costPer` and `totalCost` are editable after estimating.

## Local development

```bash
npm install
npm run dev
```

## GitHub Pages

Astro GitHub Pages project sites normally need `site` and `base` in `astro.config.mjs`.

Example:

```js
export default defineConfig({
  output: 'static',
  integrations: [react()],
  site: 'https://YOUR_GITHUB_USERNAME.github.io',
  base: '/YOUR_REPOSITORY_NAME',
});
```

In GitHub repository settings:

1. Pages > Source: **GitHub Actions**.
2. Add the six Firebase values from `.env.example` as repository **Variables** under Settings > Secrets and variables > Actions > Variables.
3. Push `main`.

## Important design notes

- Orders are documents in `orders`; line items are stored in `orders/{orderId}/lineItems` subcollections to avoid Firestore's 1 MiB document-size limit.
- Cached `lineItemCount`, `subtotal`, and `grandTotal` values live on the order document for a fast dashboard.
- GitHub Pages has no server-side runtime, so edit/print screens use query-string IDs such as `orders/edit/?id=...`.
- The current rules treat every allowlisted account as a fully trusted employee. If you need admin/operator/read-only roles, extend `authorizedUsers` with a role field and enforce it in the rules.
