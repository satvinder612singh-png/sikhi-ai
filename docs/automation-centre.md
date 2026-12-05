# Automation Centre

In Admin Studio, verified Founders, Sevadars and Page & Content Editors can review submissions. The Founder alone can issue or revoke credentials and switch agent intake on or off. Agent intake starts disabled. Manual imports continue to work while agent intake is paused.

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

The endpoint returns accepted and duplicates counts. HTTP 201 means at least one draft was accepted and 200 means all were duplicates. Retry transient failures with backoff. Dates used for quotas are UTC. A report can contain 1–10 items and use at most 64 KiB. The daily limits are 30 submitted items per credential and 150 across all intake, including imports. Duplicate attempts by a valid credential count toward the quota.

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

Approve and publish immediately or set a future publication time. Scheduled items surface on the existing News & Events feed when due, typically within 30 seconds depending on cache timing. The queue flags expired events, and the feed excludes items once their end time has passed, or their start time if no end is supplied. A scheduled publication can be cancelled before its due time. The emergency switch stops future agent intake and leaves previous editorial decisions intact. Recent activity records credential and switch changes, accepted reports and editorial decisions. Raw credential secrets are excluded from logs.

Duplicate matching uses a normalized source URL or normalized category/title and, where supplied, event date. Rejected submissions stay in duplicate history. This matching does not infer that two differently titled articles cover the same story.

## Release and verification

Deploy the Firestore index in the PR before rolling out the application. The index supports the pending review queue. Deploy the matching Firestore rules with the normal release process. Automation records remain protected by the existing default-deny rule. The feature adds no Storage paths, background jobs or paid services.

For isolated testing, install the app's existing dependencies and use Firebase CLI with Java available. From the repository root run:

    firebase emulators:exec --project demo-learnsikhi-kirtan --only auth,firestore "node tests/run-automation-centre.cjs"

The launcher requires local emulators on ports 9099 and 8080 and starts the development app on port 3195 with test-only configuration.
