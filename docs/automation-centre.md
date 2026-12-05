# Automation Centre

In Admin Studio, verified Founders, Sevadars and Page & Content Editors can review submissions. The Founder alone manages credentials, approved publishers, collection and retention settings, and the agent intake switch. Agent intake starts disabled. Manual drafts, imports and approved organiser submissions continue to work while machine intake is paused.

## Connect an agent

1. In Admin Studio → Automation Centre, issue a credential with a label that identifies one automation. Copy it immediately into the agent's secret store and keep it out of reports, logs and command history.
2. Configure an HTTPS POST to /api/automation/drafts on the production host with the headers Authorization: Bearer <credential> and Content-Type: application/json.
3. Enable agent submissions in Admin Studio. Submit a test report and confirm it appears in the private queue before enabling unattended runs.

A credential is shown once, expires after 90 days and can only submit drafts. Nothing in the agent configuration needs Firebase credentials. Revoke the old credential after rotation. Rotating the application's existing ADMIN_SIGNING_SECRET also invalidates previously issued automation credentials.

### JSON report

    {
      "items": [{
        "kind": "news",
        "title": "Local Sangat opens a learning programme",
        "summary": "An original plain-text summary of the announcement.",
        "sourceUrl": "https://publisher.org/news/learning-programme",
        "attribution": "Publisher name",
        "sourcePublishedAt": "2026-12-05",
        "copyright": "link_only"
      }]
    }

Categories are news, event, flyer, research and history. Supply eventStartsAt for events and optionally eventEndsAt. Use timezone-qualified ISO timestamps for event times. Source publication dates also accept YYYY-MM-DD. Copyright defaults to unknown. A reviewer must change that to link_only, permission_granted or public_domain before publishing. Summaries should be original text. Flyer submissions link to the official flyer and do not upload or redistribute media.

The endpoint returns accepted and duplicates counts. HTTP 201 means at least one draft was accepted and 200 means all were duplicates. Retry transient failures with backoff. Dates used for quotas are UTC. The default limits are 10 items per report, 30 submitted items per credential or registered organisation, and 150 across all intake per day, including imports. The Founder can adjust those limits within the server caps. The payload cap is 64 KiB. Duplicate attempts count toward the quota.

## Approved publishers, RSS and Atom

Register an approved publisher in Admin Studio with its official domain and name. Record the reuse policy and link to documented permission for licensed or public-domain reuse. The directory restricts the claims that a bound submission can make. A reviewer still verifies the rights for each submission. A flyer stays a citation to its source and no source media is copied.

An Antigravity credential may be used for general intake or bound to a publisher. RSS and Atom credentials must be bound to an enabled publisher with a feed URL on its official domain. Channel and publisher identity come from the credential record, and the submitted direct item URL must match that publisher domain. The same draft JSON accepts entries mapped from a future RSS or Atom collector. The queue preserves the submitted attribution and URL in provenance and uses the directory's official name for public attribution.

### Collect feeds in Automation Centre

Use Approved publishers and collection limits to record the official domain, source type, feed URL, draft category, permission evidence URL, permissions contact and expiry (if applicable). Before opting the publisher in, confirm the publisher authorises the proposed polling, draft retention and use. A public feed or an official syndication URL does not by itself grant republication rights. No publisher is pre-enrolled.

Link-only discovery saves the direct publisher URL and publisher identity, plus publication and event dates only if the factual metadata permission is selected. It does not retain or fingerprint a feed headline, description or media. An editor opens the source, writes an original title and factual summary, fills any required event dates and completes the usual verification and approval.

Select headline, excerpt, photograph, flyer and full syndication grants individually. A text or media grant requires a reuse basis beyond link only. Photograph and flyer grants retain eligible same-publisher URLs for editorial review without downloading or embedding the files. Full syndication grants retain eligible complete plain text up to the safety limit for review. The public News & Events card continues to use approved title, summary and source link. It does not display the collected full text or media. Restricted imported text is withheld from the queue and public feed when the grant expires, is withdrawn or changes. For a pending item, an editor can replace the withheld material with independently written copy after a current permission is recorded.

Enable agent submissions and feed collection, then run **Fetch Now**. It uses the same collection engine and budget as scheduled runs. Both start with a combined cap of ten new drafts per UTC day, which the Founder can lower. The Founder can also set the number of sources per run and candidate entries per source. The collector checks the least recently checked eligible publishers first and uses official publisher type to break ties. It reads bounded RSS or Atom XML, maps entries to the shared draft format, skips expired events, and uses the existing cross-source duplicate checks. All resulting entries are unpublished and require editorial verification and a human publication decision.

The RSS and Atom collection panel shows the last run and per-source health, including errors, skipped entries and duplicate counts. URLs must be direct HTTPS resources. The fetcher pins the connection to a verified public IPv4 address and rejects redirects, unsupported encodings, oversized responses, and XML entity declarations. It reads no article pages or linked media. Some publishers use redirecting, IPv6-only, compressed-only, or non-UTF-8 feeds. Confirm a compatible official feed URL with the publisher or use manual intake.

Ordinary anchor, image and layout markup in RSS descriptions is reduced to inert plain text when an excerpt grant is present. Active or unsupported markup, unsafe text, embedded URLs and unsafe item links are still rejected. This handles the sampled descriptions from Sikh Press Association, Sikh Coalition and both Sikh Siyasat editions. For SikhNet, FeedBurner may be used only when the exact feed is registered and the publisher’s own site documents its use. The hosting exception is limited to feeds.feedburner.com and does not allow off-domain article, photo or flyer links. FeedBurner delivery evidence is separate from reuse evidence.

### Enable the daily schedule after deployment approval

The GitHub workflow runs daily at 08:23 UTC when enabled. It starts disabled. After approving and deploying this release, the Founder can enable scheduled runs in Automation Centre, issue a scheduler credential, store it in the repository secret named LEARNSIKHI_FEED_SCHEDULER_TOKEN, and set the repository variable LEARNSIKHI_FEED_COLLECTION_ENABLED to true. GitHub Actions needs no Firebase credentials, source-code access, or publication permissions. Use workflow dispatch to check the scheduled trigger after setup. Each UTC day admits one scheduled run. Fetch Now can retry after the cooldown, with the same daily cap. Leave scheduled publishing off if the site should only use immediate human approval.

Disable agent intake or feed collection to stop new collection runs. To stop the scheduled trigger independently, disable the scheduled setting, unset the GitHub variable, or revoke its credential. The scheduler returns counts only. GitHub scheduled runs may start late. No AI model or new paid service is used.

## Verified organisations and Gurdwaras

Link an approved publisher to the Firebase UID of its existing verified organiser account. The role and verified email are rechecked for every request. A Firebase ID token can submit via POST /api/automation/publisher using this JSON envelope:

    {"action":"submit","publisherId":"<directory ID>","report":{"items":[...]}}

The endpoint returns created draft IDs and a duplicate count. Requests using a different publisher, a disabled registration, or a revoked organiser role are denied. Editors can also use Create a draft in Admin Studio for an individual manual submission.

### Manual Markdown import

Paste JSON or use the following Markdown format. Repeat the level-two section for each item. Optional metadata uses the same names as JSON. The summary is treated as plain text. Existing reports with a different Markdown structure need conversion to this template.

    ## Local Sangat opens a learning programme
    - kind: news
    - sourceUrl: https://publisher.org/news/learning-programme
    - attribution: Publisher name
    - sourcePublishedAt: 2026-12-05
    - copyright: link_only

    An original plain-text summary of the announcement.

## Editorial review

Open the submitted source and verify that its final HTTPS URL leads directly to the original material. Check the publisher, publication and event dates, attribution and copyright status. Save any corrections before confirming verification. The application never fetches or follows incoming source links and never runs submitted text as instructions or through an AI model. It rejects unexpected fields, embedded links and markup, common instruction patterns and several unsafe URL forms. Human review remains necessary for misleading claims, phishing and novel injection wording.

Approve and publish immediately, or schedule once the Founder enables scheduled publishing. Intake and scheduled publishing independently default to off. While scheduled publishing is off, the feed omits scheduled items. When enabled, approved scheduled items surface when due, typically within 30 seconds depending on cache timing. The queue flags expired events, and the feed excludes items once their end time has passed, or their start time if no end is supplied. A scheduled publication can be cancelled before its due time. The emergency switch stops future agent intake and leaves previous editorial decisions intact. Recent activity records credential and switch changes, accepted reports and editorial decisions. Raw credential secrets are excluded from logs.

Duplicate matching uses a normalized source URL or normalized category/title and, where supplied, event date. Rejected submissions stay in duplicate history. This matching does not infer that two differently titled articles cover the same story.

## Corrections, removals and retention

An editor can file a source request in Studio, including one received from a publisher offline. The linked verified organiser can file a request for their own publisher's submission through the same publisher endpoint:

    {"action":"request_source_change","id":"<draft ID>","kind":"correction","reason":"Confirm the revised event description."}

Use removal for a takedown request. The request appears in the queue's Source requests view and cannot publish or delete anything by itself. An editor can withdraw and reopen the item for correction, remove it from publication, or dismiss the request. Reopened items require another source verification. Changes to the public feed can take up to 30 seconds to appear.

The Founder can configure how soon newly rejected drafts and activity records become eligible for retention cleanup. The system records an eligibility timestamp. It does not schedule deletion, enable Firestore TTL, or remove duplicate fingerprints. Previously recorded dates are preserved when a policy changes.

## Release and verification

Deploy the Firestore indexes in the PR before rolling out the application. They support the pending review and source request views. Deploy the matching Firestore rules with the normal release process. Automation records remain protected by the existing default-deny rule. The feature adds no Storage paths, background jobs or paid services.

For isolated testing, install the app's existing dependencies and use Firebase CLI with Java available. From the repository root run:

    firebase emulators:exec --project demo-learnsikhi-kirtan --only auth,firestore "node tests/run-automation-centre.cjs"

The launcher requires local emulators on ports 9099 and 8080 and starts the development app on port 3195 with test-only configuration.
