# PR 11 release verification

## Account privacy

The Digitisation Studio waits for Firebase authentication and remounts when the account, work or edition changes. Local transcription, annotations and revision history use the authenticated UID or a separate guest namespace. An uploaded file is identified by its SHA-256 within that namespace. Files and OCR output stay in the browser.

The unscoped v1 key remains intact. Its records contain no owner ID and the application leaves them inaccessible pending reliable ownership evidence. Account isolation here is at the application level. A person with direct access to browser-profile files or developer tools can inspect browser storage.

## Copyright

The library resolves six separate permissions from server-managed, independently reviewed records bound to the work, edition, source URL and embed URL. A recorded grant requires a retained evidence link, evidence note and future expiry. Arbitrary URLs and query parameters produce an external reference. Private drafts and the canonical Gurbani data paths are independent. See the [45-candidate rights review](pr-11-catalogue-rights-review.md).

## Editorial permissions

Imports create pending metadata. A verified independent editor must approve publication. Only the authoritative Founder and current Sevadars specifically delegated by the Founder through the server's LIBRARY_RIGHTS_REVIEWER_UIDS setting can grant or revoke edition rights. Editorial updates use Firestore write preconditions. Publication and rights changes create audit entries atomically. Tests exercise stale role revocation, unverified and self-approval denial, grant expiry, grant revocation, and direct client access to both private collections.

## Media proxy

The library proxy accepts a server-approved edition and its exact approved folio. It verifies Firebase identity, limits requests to raster images, and retains DNS pinning, private-address filtering and redirect revalidation. The new limit is 6 MiB per response. Shared Firestore reservation limits are four per account per 15 minutes, eight globally per minute and 32 globally per UTC day, at most 192 MiB in daily reservations. Limiting chunked output and sharing the budget across independent Admin SDK instances are covered by tests. The short private cache varies by credentials. The app uses the existing Firestore and App Hosting infrastructure.

## OCR assets

The optional loader and worker come from tesseract.js 5.1.1, the LSTM wrapper and WASM from tesseract.js-core 5.1.0, and Punjabi data from the 4.0.0_best_int asset in @tesseract.js-data/pan 1.0.0. The vendored files are matched against registry tarball integrity and checked against a SHA-384 manifest on each production build. The verifier also hashes the WASM embedded in its upstream wrapper. The loader uses browser subresource integrity. The client fetches all assets from the app origin only after consent and labels resulting text unverified. Included licence files carry Apache-2.0 notices for the runtime and [language data](https://github.com/naptha/tessdata).

## PDF performance

PDF.js requests 256 KiB ranges, with streaming and speculative autofetch disabled. A successful HEAD check with a large content length and no exposed byte ranges opens the external-source fallback before downloading the PDF. The official embed is available only if separately granted. If a host skips HEAD or hides content length, PDF.js handles the request normally and offers the original source on an error.

In the 390 × 844 throttled browser fixture, page 590 of a 600-page, 115,423,974-byte document became readable in 868 ms after retrying a simulated HTTP 503. Before that paint, the fixture server sent 68,423 initial response bytes and 342,758 range response bytes in two range requests. Total was 411,181 bytes, about 0.36 percent of the file. The range-disabled fixture fell back with zero PDF GETs. These are local controlled measurements. Actual host and document performance can vary.

## Verification and rollback

The local candidate uses demo Auth and Firestore emulators. Run the production build with the normal Firebase public variables set to the demo project and NEXT_PUBLIC_USE_FIREBASE_EMULATORS=1. Use Firebase emulators:exec with Auth and Firestore and run tests/run-library-release.cjs. To include browser tests, set LIBRARY_BROWSER_TEST=tests/library-browser.cjs and provide the path to an existing Playwright Core installation in LIBRARY_PLAYWRIGHT_PATH. Run tests/library-large-pdf.cjs separately against the same build. The GitHub gate runs fresh dependency installation, TypeScript, production build with asset verification and the static security regression check.

The candidate's Firestore and Storage rules match the captured live snapshots. No rules or index rollout is needed. Before an explicitly approved merge, recheck the exact PR head and the live backend revision and record the existing rollback target. Use the current Firebase App Hosting backend and existing production pipeline. If acceptance fails, restore the previous App Hosting build, then verify application health and Kirtan playback. At initial review the rollback target was build-2026-12-07-002 from commit aa4e4953afe1c3e531b51fb49889614e81591f56. No backup service, schema migration or production write is required for this PR review.

## Nitnem integration and follow-up

The integration includes the requested Nitnem change 0cab2b7 and its related citation and source-management correction 6c08c85. The merge has 26180c9 as its first parent. The library copyright, manuscript and account isolation, media quota, OCR, Firestore and Storage rules paths match that parent. All 45 reviewed candidates remain unpublished and external-reference-only.

The five Nitnem sections work with inline scripture disabled. Legacy guest collections still load in the guest context and retired presets resolve to the neutral view. Signed-in preferences use a token for the current account. Approved-source creation and removal require an authenticated, verified, unrestricted Founder. Source candidates and existing public results are checked for institutional domains. The application retains historical Ang references and links to the original reading portals. BaniDB returned the correct composition identity for all 12 entries.

For the audio check, the production build consumed read-only snapshots from the public catalogues and real public media. The browser loaded Asa Di Vaar Part 01 from the Drive-backed stream through Nitnem Extended and Keeyo Singaar Milan Ke Taaee from Firebase Storage through Granths & Kirtan. Each representative origin returned 1,024 audio bytes with HTTP 206. Ordinary Nitnem entries with no corresponding recording direct listeners to the Kirtan Library and do not present unrelated tracks as matches.

React #418 reproduced with the browser's reduced-motion setting enabled. An instrumented local production bundle located the mismatch in the header brand. The server rendered an ornamental span that the client's reduced-motion branch skipped. The span now has identical markup on both sides and CSS hides it for reduced motion. The browser regressions assert zero hydration errors across Nitnem and Granths in desktop and mobile layouts.

The same emulator runner accepts LIBRARY_STUDY_CIRCLES_TEST=1 for the Study Circles suite and LIBRARY_NITNEM_BROWSER_TEST=1 for the public-stream test. These checks assume an existing Playwright Core installation and use no additional service.

## App Hosting OCR recovery

The failed rollout was build-2026-12-07-003 at main commit 102ecee3089e89382fc270694c5eabc0e56e247a. Its Cloud Run image digest was sha256:855b8f145bd7369ee3ab5c636624fc0549ac9a9c15280afd0e0ab403b62eafd7. The image's App Hosting bundle identified adapter-nextjs 14.0.21 and the runtime command node .next/standalone/server.js. Its server file selection only included .next/standalone.

The image contained .next/standalone/public/audio and its two tracked placeholders, which the local-audio API's file access brings into Next.js file tracing. It omitted all of public/ocr/v1 and pdf.worker.min.mjs. The deployed adapter's copyResources checks whether the top-level destination already exists and skips it when present. The partial traced public directory therefore suppressed the copy of the rest of public. All four OCR assets were tracked at the approved commit, with exact case and matching paths, and there was no applicable repository ignore rule or middleware route. Their original build check hashed the source tree. The local next start run used that source public directory. Neither check exercised the standalone runtime's public directory. See [Firebase's adapter fix](https://github.com/firebase/apphosting-adapters/pull/683).

The hotfix merges the public directory and Next.js static chunks into .next/standalone after compiling. Firebase can package the populated standalone directory directly. CI starts its server and checks the four HTTP responses against the SHA-384 manifest and expected content types. It also checks the Premium Reader PDF worker is served. The original source integrity check still validates the embedded WASM. The browser retains locally served assets, explicit consent, lazy loading and the unverified OCR label. A failed loader is removed so manual transcription and an OCR retry remain available.

The standalone artifact is the isolated candidate environment. The Firebase project has only its production backend. No preview service or cloud rollout was created for this hotfix. After explicit approval, confirm the four paths on the existing production hostname and complete acceptance before restoring automatic rollouts. Keep build-2026-12-07-002 available as the rollback target.
