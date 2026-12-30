# Print Job Manager

Static Astro + React order/job tracker backed by Firebase Authentication and Cloud Firestore. Designed for GitHub Pages.

## Included

- Authorized-user-only access (Firebase Email/Password Auth + `authorizedUsers/{uid}` allowlist)
- Sequential order numbers using a Firestore transaction counter
- Orders with billing and shipping addresses, job name, client reference, shipping method, tracking, due date, FOB, notes, internal shop notes, tax, markup, discount
- Print/manufacturing, fulfillment, and service line items
- Editable production configuration: presses, print modes, qualities, cutters, substrates, laminates, finishing tags
- Press compatibility for print modes and print qualities
- Square-inch/time estimator with global shop labor rate
- Customer address book / autofill
- Order filtering/sorting
- Printable group invoices and CSV downloads for a customer's shipped orders
- Edit, duplicate, and delete line items and orders
- Full and condensed job tickets with an order cover sheet, numbered line-item table, production details and thumbnails. The separate packing slip excludes internal instructions and approver details.
- Firestore security rules
- GitHub Pages Actions deployment workflow

## Order Calendar

**Created to due date** shows the full order range by default. **Due date only** places each order on its deadline and lists orders without a due date below the calendar. The calendar remembers your last selection for your signed-in account in this browser. A link with a specific view opens that view without changing your preference.

Red highlights indicate overdue orders and yellow highlights indicate orders due today. Shipped, closed and cancelled orders are exempt. On small screens, colored marks below a day's count indicate which highlights are present. Select the day to see the individual orders.

## Command menu

Press **Ctrl+K** on Windows or **⌘K** on Mac, or select **Commands** in the sidebar. Type to search pages and actions, use the arrow keys to move, press Enter to select and Esc to close.

On **Orders**, choose an action, then find an order by number, customer, job name or client reference. The picker respects your current filters. Use **Back** or Backspace in an empty search to return to the main menu. Inside a saved order, the menu acts on that order directly. You can add a line item, duplicate the order, open either ticket layout, import a CSV or save changes.

## Customers and contacts

Choose **New Customer** in Billing or Shipping on a new or existing order. The form starts with the address already entered, including unsaved changes in the address editor. **Save & Use** creates the customer immediately and fills that address. Click **Save Order** to keep the change on the order.

In **Fill from customer…**, search by company, contact name, email or phone. Choose the company to fill its primary contact, or choose **Company - Contact** to fill that person's saved address and contact details. Use the arrow keys and Enter or click a result.

Billing and shipping can use different customers or different contacts at the same customer. Billing determines order history and group invoicing. If you only select a shipping customer, the order links to that customer until you choose a billing customer.

Open a customer under **Customers** to view the directory. Use **Add Contact** or **Edit Contact** to maintain each person's job title, email, phone, address and notes. Select **Make Primary** and save to change who autofills. To remove the current primary, first make another contact primary. Changes to contacts leave saved order addresses alone. Contact notes and job titles stay in the directory.

Existing customer records work without a migration. The directory is stored on the customer document, with the primary contact first. Saving also updates the original contact and address fields used by invoices and imports.

## HF Importer

Open **HF Importer** and choose a Shopify CSV. Review the grouped orders, uncheck any you want to skip, then select **Create Orders**. Each order and its items are saved together. Uploading the same HF order again links to the existing order and preserves any edits.

- **Order** becomes the Job Name. Rows with the same Order form one job, with one line item per row. Distinct **Flags** (or **Flag**) values become order notes.
- **Item Name**, **Item Type**, **Quantity** and **Thumbnail URL** supply the line name, description, quantity and image. Standard prints are 24 × 24 inches. Jumbo prints are 30 × 30 inches. Thumbnail links must use HTTPS and can be left blank.
- Billing uses the primary contact of **Royal Prints HF**. Production Setup must have a matching **CANON Arizona** press, compatible **CMYK Arizona** mode and **Production Matte A** quality, **Laser** cutter and **Acrylic White 3/16** substrate.

Standard items are $24 each and Jumbo items are $30 each. The importer multiplies these prices by quantity and ignores CSV prices and totals. Shipping and due dates stay blank.

## Cositas packing slips

Upload Shopify packing slip PDFs in **Cositas Import**. Review the item images alongside the names and quantities before creating orders. The importer matches embedded pictures to the left of their product rows and saves the thumbnails with the line items. Missing or ambiguous images stay blank. You can add or replace a thumbnail in the line item editor. Uploading a slip again leaves existing orders unchanged.

## Infigo storefront sync

Run the sync from a team member's computer with internet access. GitHub Pages and the existing Firebase rules stay in place. The site never needs an Infigo key. The script runs once per invocation.

### First run

1. Use Node.js 22.12+ and run `npm ci` if dependencies are missing. Set up the project's normal Firebase `.env` as described below.
2. From the project folder in PowerShell, create any missing local files.

   ```powershell
   if (!(Test-Path .env.infigo)) { Copy-Item .env.infigo.example .env.infigo }
   if (!(Test-Path infigo.local.json)) { Copy-Item infigo.example.json infigo.local.json }
   ```

3. In `.env.infigo`, enter your allowlisted Firebase email and password and the raw Pangaea API key. Quote values containing spaces or `#`. The script uses the key as the Basic username with an empty password. Both local files are ignored by Git. Keep secrets out of `PUBLIC_` variables, example files and GitHub Pages.
4. Check the production names in `infigo.local.json` against **Production Setup**. To add storefronts, add entries to `sites` with a unique lowercase `id`, the HTTPS `origin` without a path, and a `keyEnv` such as `INFIGO_SECOND_KEY` that you set in `.env.infigo`. Use the same stable IDs on every computer. Register each storefront only once.
5. Run `npm run infigo` to preview. Check the Firebase project, order numbers and review warnings before applying changes.

| Command | Effect |
| --- | --- |
| `npm run infigo` | Preview both directions without Firestore writes or Infigo POSTs |
| `npm run infigo -- import --apply` | Add new open orders to the main list |
| `npm run infigo -- complete --apply` | Send eligible local shipments to Infigo |
| `npm run infigo -- --apply` | Import and send shipments in one run |

Omit `--apply` to preview either direction. On Windows, use `npm.cmd` if PowerShell blocks the npm script.

### What gets imported

The script reads status 20 orders and fetches every line before writing. Each order, its active print lines, the normal order number and a receipt in `settings/infigo-<site>-<orderId>` are saved in one transaction. Each site and order ID pair imports once, even if two people run the script or someone deletes the local order. Reruns preserve local edits. Use **Job Name** to find the original order. Manual copies have no storefront link.

The importer copies billing and shipping details without creating address book entries. It uses DispatchBy for the due date, falling back to DeliverBy, and links the first HTTPS thumbnail. The image must be accessible to the browser. Cancelled lines are excluded. Orders with no active lines, more than 497 source lines or a non-USD currency are reported and skipped.

The importer uses pre-tax line subtotals and shipping when available and converts order-level discounts and tax to effective percentages. Any remaining difference from Infigo's order total appears as an editable fixed adjustment and a shop note. Review it before invoicing.

### Production rules

Edit the ordered `rules` array in `infigo.local.json`. Combine `skuSuffix`, `skuContains` and `attribute` conditions and optionally limit a rule to one `site` ID. All conditions on a rule must match. SKU and attribute matches ignore case and surrounding spaces. Attribute matching checks the named attribute's entire `Values` list for matching `Content`. Later rules override only the fields they set.

For example, `-basi` sets GT Vinyl, 2.5 × 3.5 inches and Canon Colorado. The Repositionable Vinyl option changes the substrate. Soft Touch Estate Label sets the Soft Touch laminate. Width and height default to `Catfish_ME_Width` and `Catfish_ME_Height` in inches. The script leaves missing or ambiguous production selections blank and flags them in the preview and shop notes. Rule changes affect new imports. Correct existing lines in the order editor.

To assign a cutter, print mode or print quality, add their **Production Setup** names to an existing rule's `set` object or add a separate rule like this one.

```json
{
  "skuSuffix": "-basi",
  "set": { "cutter": "Graphtec", "printMode": "4/0", "printQuality": "High Quality" }
}
```

All three fields are optional. The importer checks print modes and qualities against the final press after all matching rules have run. An incompatible selection stays blank and triggers a warning. Run `npm run infigo -- import` to preview the selections for new orders.

### Completing orders

Save the tracking number and set the order to **shipped** or **closed**. Run the completion command or the full sync. The script verifies the remote order GUID and existing tracking, then posts tracking, shipped (30) and complete (40) in sequence. The local status stays unchanged. Refresh the editor to see the result. Further local changes to a completed order stay local.

On a failed step, the script stops that order, continues with the others and exits with a nonzero status. Resolve any tracking conflicts before retrying. Reruns read the current remote state, including orders already shipped and absent from the open list. If a process was interrupted, its claim expires after five minutes.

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

For **Substrates** and **Laminates**, select **Roll** or **Sheet** in the rate converter. Enter the length and width in inches or feet, then the price and total minutes for one roll or sheet. **Use Converted Rates** fills in the cost and minutes per square inch. Leave either total blank to keep its existing rate. **Save** stores the rates only.

## Quoting a print item

Open **Estimator** in the sidebar. Enter the dimensions, bleed and quantity, then choose production options. The base cost uses the same calculation and shop labor rate as **Estimate Price** in the line item editor. Enter **Markup %** to see the markup amount and updated total, unit price and price per square foot. A blank percentage means 0%. Prices exclude discounts, tax and shipping.

Estimates stay on the page until you reset or leave. **Create Order** saves the base cost on the line item and the markup percentage on the order, then opens it for customer and delivery details. The item name defaults to the print dimensions if you leave it blank.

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

## Updating order status by phone

Scan the QR code on a full or condensed ticket cover sheet. Sign in with an authorized shop account. The page shows the order number, job, customer, due date and current status. Tap **Open**, **Pending**, **Out on proof**, **Prepress**, **Production** or **Shipped** to save immediately. **Edit order** opens the full editor, including the other statuses.

The QR code links to `orders/status/?id=...` under the app's base path. It uses the host where you print the ticket. When printing from localhost, it uses the deployed site configured in `astro.config.mjs` so the phone can reach it.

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
