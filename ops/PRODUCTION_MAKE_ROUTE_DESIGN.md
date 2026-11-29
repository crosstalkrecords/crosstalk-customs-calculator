# Production Make intake route — build specification

**State:** review design only. Candidate scenario `8839226` is still inactive and consists solely of protected webhook `4191375` followed by HTTP 503. Live Customer Intake `4762364` and invoice `6745352` are untouched. This specification does not authorize activation.

## Incoming contract and trust

The separate Railway gateway validates the form, computes the price, persists a UUID and request fingerprint, and posts through its protected Make key. Its production intake is still disabled. Make should accept only that gateway's fields and never trust an arbitrary browser price. Sequential processing and confidential execution logging stay enabled. A default `200 Accepted` only acknowledges queueing; an authenticated outcome callback establishes the finished order. The candidate must retain explicit 503 until this route and its failure path are ready.

## Proposed exact sequence

| Step | Module or rule | Durable result and failure action |
| --- | --- | --- |
| 1 | Protected `gateway:CustomWebHook`, separate from live hook `2620320` | No customer side effect. Reject malformed/missing UUID/fingerprint and unexpected source fields before claiming. Gateway stays fail closed when disabled. |
| 2 | `datastore:AddRecord` in production ledger `275655`, key = Submission ID, `overwrite:false` | Record fingerprint, `claimed`, timestamp and no customer payload. Duplicate-key error must stop normal processing, never create another Airtable row. Alert staff with ID and review reason; no automatic replay. First/second claim behavior was proved with one synthetic record, then that record was permanently removed with approval. |
| 3 | Airtable v3 `makeApiCall` GET on live base `appl11OwFu8xwGCpU` / table `tbly1iXdcMvFuqCcY`, `filterByFormula={Submission ID} = "<UUID>"`, `maxRecords=2` | The result has one bundle even with zero matches. Zero permits create; one requires careful recovery against the ledger and actual row; two stops in staff review. Do not use `ActionSearchRecords` for the zero branch. Test base proved 0/1/2 array shapes; the confidential live connection ran successfully with a synthetic absent ID, without readable output. |
| 4 | Zero branch: `airtable:ActionCreateRecord` with existing field IDs plus Submission ID and server-derived Designer Cover/Labels | Preserve Job Number formula, Status `New Submissions`, invoice button, price/contact fields. Quantity uses `parseNumber`. Price uses the proven `if(blank; erase; parseNumber)` pattern, so 3–4 LP staff quotes stay blank. On uncertain create, do an exact lookup before any new attempt. |
| 5 | One branch: read actual row, compare stable order fields and ledger fingerprint; otherwise staff review | Never assume an existing row belongs to the same payload merely because its ID matches. Until fingerprint reconciliation has been demonstrated, the safe behavior is manual review with no new row. |
| 6 | Get actual Airtable record and Job Number; checkpoint record ID and job number | No guessed Job Number or constructed folder path. If read fails, leave the unique claim and alert for reconciliation. |
| 7 | Production-authorized Dropbox create order folder in unchanged `/Crosstalk Customs/Orders`; create Uploads from returned `path_display` | Checkpoint exact provider paths. On timeout/409, inspect actual provider path before any retry. Do not move existing customer folders. |
| 8 | Create native Dropbox file request for Uploads, then separate staff edit link; checkpoint each provider ID/URL | Customer gets only `/request/...`; staff gets `/scl/fo/...`. A request/link may exist even if Make times out; inspect before repeating. No blanket permissions on the live root. |
| 9 | Update same Airtable row with distinct customer request and staff editor URLs; checkpoint update | Verify actual row IDs and URLs. A failed update is an explicit review state, not a reason to recreate links. |
| 10 | Send customer receipt, then staff notice through Outlook; checkpoint after each successful send | Staff subject includes real JOB number; retain live layout, Rush, Tracklist and high importance. Check mail before replay; sent mail cannot be unsent. Resolve the observed Gmail `winmail.dat` and clipping before release. |
| 11 | Authenticated `POST /internal/production-outcome` with ID, fingerprint, Airtable record, Job Number, folder and native upload URL | Only the gateway's confirmed callback changes browser state to complete and queues bound artwork export. No callback after a partial or uncertain side effect. |

The exact Airtable create/update mappers have validated against live connection `5686504`, but no candidate module has been saved and no live order row has been created. JOSH TEST independently proved the conditional price representation and the native request versus staff editor link split. The existing invoice scenario uses `Final Price (cents)` without a visible blank-price guard; staff must set and verify a final price before clicking Send Invoice on a quote-only order.

## Recovery invariant

A failed Make run may have already created a provider side effect. Therefore **never auto-replay an unknown submission**. Keep the gateway's UUID in `unknown` or `manual_review` until a staff member checks the exact ledger key, Airtable row, Dropbox path/request/link IDs and mail evidence. Each checkpoint must record a provider result before the next side effect. A separate stale-stage monitor must alert staff using IDs and stages without exposing customer payload in Make logs. The authenticated callback is idempotent and rejects a conflicting row/folder/link.

The preferred active route omits a mid-flow Webhook Response so Make's default queue response remains `200 Accepted`; this must be tested with the protected key, post-claim failure, slow provider and staff alert before removing the terminal 503. Make's confidential mode remains on. The test lookup If-else/Merge ran a zero-match read-only flow in JOSH TEST, but one/two-match routing and the complete chain remain unproved.

## Before activation

1. Obtain a separate production-capable Dropbox authorization for the unchanged Orders root and configure the restricted Railway Make webhook key, endpoint and callback binding. No secrets go in this repo.
2. Save the complete inactive route, inspect every module connection and mapping, then exercise isolated orders for priced/quote, artwork/no artwork, shipping/artist variants, duplicate and partial failure. Independently read back Airtable, Dropbox, mail and ZIP delivery.
3. Deploy the reviewed gateway code with intake/delivery still disabled and run its full suite. Publish the separate candidate Pages file while the old `calculator.html` remains byte-identical, test hosted desktop/mobile and rehearse safe-page iframe switching and reversal using the actual candidate URL.
4. Capture release manifest and rollback operator steps. Obtain a specific live approval before enabling acceptance or changing the Common Ground iframe. Primary rollback is publishing the unchanged old iframe URL; the Pages repair script is secondary and cannot reverse sent mail, accepted orders or invoices.

## Credential check

Make's connection requirements readback confirms the existing live Dropbox connection `5779014` has the folder and sharing scopes but **lacks `file_requests.write`** for the native `dropbox:createFileRequest` module. The JOSH TEST connections `13265327`/`13265654` satisfy that module but are explicitly test-labelled. Therefore the live connection cannot simply be reused for the native customer request path; a separate production-capable OAuth authorization with `file_requests.write`, `files.metadata.read`, `files.content.write`, `sharing.write` and `sharing.read` is a real prerequisite. Do not silently attach the JOSH TEST connection to production or mutate the current live connection. Airtable `5686504` satisfies the create module, and Outlook `5899040` satisfies send scope. This capability check says nothing about Dropbox root visibility or the email formatting issue; those still need runtime verification.

The Make credentials UI displays the current live Dropbox connection as `delousedcomatorium@gmail.com` and both JOSH TEST Dropbox connections as `custom@crosstalkrecords.com`. The new connection form was prepared with exactly Create a File Request, Create a Folder and Create a Share Link selected; no OAuth grant or connection creation has occurred. Account choice and scope grant are pending action-time confirmation. The production path must be verified under the chosen account before any order side effect.
