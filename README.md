# A11yEngine for WordPress

Standalone WordPress admin integration using the dedicated WordPress REST routes in a11yengine. It also offers an optional experimental browser-side WebMCP integration.

## Installation

1. Copy the `a11yengine-wordpress` directory to `wp-content/plugins/`, or zip that directory and upload it through **Plugins > Add New > Upload Plugin**.
2. Activate **A11yEngine for WordPress**. WordPress 6.0+ and PHP 7.4+ are required.
3. In a11yengine, create an API key with the `wordpress` scope and save its one-time value.
4. As a WordPress administrator, open **a11yengine** in the main navigation, identified by the bundled A11yEngine favicon. Enter the public HTTPS origin of the a11yengine deployment (not the WordPress site URL) and the key. Outbound connections must be allowed by the host; WordPress's safe HTTP API validates the destination and TLS. Redirects are disabled.
5. Explicitly select and confirm the property whose base URL corresponds to the site's public URL. Review the selected property if site URLs or a11yengine properties change.

Only users with `manage_options` can configure the connection, open the **a11yengine** menu, request property scans, or generate AI analyses. Once a property is selected, users who can edit a post can see its results in the content list and editor and use **Preview locations**. **Rescan this page** also requires `edit_others_posts` (editors and administrators by default), because a completed scan can trigger paid AI processing. The API key is stored in a non-autoloaded WordPress database option, not in browser JavaScript or page markup; administrators with database access or backups can read it. Restrict database and backup access. Keys are agency-wide: selecting a property is not an authorization boundary. Rotate or revoke the key in a11yengine when appropriate. Enter a key explicitly when changing the deployment origin.

## Local development

For a WordPress test site running locally, explicitly opt in to one `.local` A11yEngine origin in the site's `wp-config.php`, before the line that loads `wp-settings.php`:

```php
define( 'WP_ENVIRONMENT_TYPE', 'local' );
define( 'A11YENGINE_LOCAL_ORIGIN', 'http://a11yengine.local' );
```

Replace the example with the exact local origin, including its scheme and any port. If `WP_ENVIRONMENT_TYPE` is already defined, set its existing value to `local` rather than defining it twice. Enter the same origin in **a11yengine** and use a test API key. Both HTTP and HTTPS are supported, but HTTP sends the API key without encryption: use it only on an isolated local test system and never with production credentials. HTTPS certificate verification remains enabled, so the certificate must be trusted by PHP on the WordPress host. The hostname must resolve from WordPress, and local API requests do not follow redirects.

The exception applies only to the configured origin while WordPress is in the `local` environment. Do not copy these settings to production.

For HTTPS using a locally issued or self-signed certificate, WordPress may not trust the certificate even when your browser does. Set an explicit certificate file in `wp-config.php` before WordPress loads. For Laragon:

```php
define( 'A11YENGINE_LOCAL_CA_FILE', 'C:\\laragon\\etc\\ssl\\laragon.crt' );
```

Use your local certificate authority's PEM certificate, or the server certificate if it is self-signed, never its private key. This trust file applies only to HTTPS requests to the explicitly configured local origin in the `local` environment. Certificate and hostname verification remain enabled, and production and other WordPress HTTP requests retain their normal trust settings. An unreadable file is reported as a configuration error.

## GitHub updates

The plugin includes Plugin Update Checker 6.0 and checks the public GitHub repository for version tags. WordPress administrators can install available updates through the usual Plugins or Updates screens. GitHub must be reachable from the WordPress server. The library checks periodically; use **Check for updates** on the Plugins screen to request an immediate check.

To publish an update, increase the `Version` header in `a11yengine-wordpress.php`, commit the change along with the bundled `vendor` directory and `composer.lock`, then create and push a matching tag such as `v1.0.1`. The tagged source archive must contain the entire plugin, including `vendor`. The header and tag must match, and the new version must be greater than the installed version. Do not create alpha, beta, or release-candidate version tags in this repository: tag detection can offer them to users. Normal pushes to `main` do not trigger updates.

Install this update-enabled plugin manually once on existing sites; older installations cannot discover updates until they have the checker. Creating a tag does not automatically install an update, and the updater does not change version numbers for you.

## Using the integration

The integration requires an a11yengine deployment that provides the `issue-list`, `page-counts`, `issue-clusters`, `risk-priorities`, `content-audit` and `scans` WordPress API routes, including report generation and `page_url` filtering. Update the app before the plugin.

The **a11yengine** menu contains:

Every admin screen has a shared header with navigation, **Refresh Data** for the current screen, and **Queue Scan**. Queueing a property scan requires confirming the whole-property scan in a dialog.

**Command** offers typed commands and links to the existing admin screens. In supported browsers, speech recognition is optional and starts only after agreeing to the privacy notice and selecting **Start listening**. The browser may send audio to its speech recognition provider; check the provider's privacy terms before using it. Recognized speech is placed in the command field for review and is not run automatically. Closing the panel stops listening. Voice is unavailable in unsupported browsers, but typing and links remain available. A scan command opens the existing confirmation; it does not queue a scan by itself.

| Screen | Contents |
|---|---|
| Overview | Scan status, active issue counts by severity, the next fixes, the largest issue clusters and content tasks. |
| Issues | All active issues for the property, 20 per page, with search, severity and status filters. |
| Issue Clusters | The latest AI cluster report: suspected shared component, recommended fix and linked issues. |
| Risk Priorities | The latest AI risk advisory in ranked order, with effort, impact and affected pages. Numeric risk scores are not displayed. |
| Content Audit | The latest AI content audit by category, with suggested text to copy and reading metrics. |
| Scans | The 20 most recent scans, and **Generate** or **Regenerate** for each AI analysis. |
| Settings | Connection, property selection and diagnostics. |

WordPress admin notices from other plugins are suppressed only on A11yEngine's registered admin screens. Notices on other WordPress pages, including the Plugins list and post editors, remain unchanged. A11yEngine's own view notices, errors and warnings remain visible.

Issues, reports and scans link to the matching a11yengine screen. The issue list shows first-detected dates without times and latest page rescan outcomes without scan numbers. The editor panel summarizes those results above its issue cards.

For this latest-scan result, findings with the same rule and normalized page URL count as detected even if they belong to separate issue records. This does not merge those records.

Administrators can change an issue's status (open, in progress, resolved, ignored or false positive) in the issue tables and on Risk Priorities: choose a status, then **Save**. Nothing is saved on selection alone. The change applies in a11yengine immediately and is logged against the API key, not the WordPress user. Resolved, ignored and false-positive issues drop off the active lists on the next page load; reopen them in a11yengine. This needs an app with the issue status route, and it lets any `wordpress`-scope key write statuses, so keep keys private.

The agency activity log identifies the API key for these status changes. The individual issue's activity history does not identify the WordPress user, and an unknown actor there should not be assumed to be a particular person or integration. WordPress capability checks apply to actions made through the plugin, not to requests made directly with the agency-wide API key.

Nothing in your site's content is changed automatically. Cluster, priority and content reports are historical snapshots, so check each report date. A previous report stays available until a new one completes. Reports show at most 50 entries and say when more exist. AI suggestions need human review before use.

Reading-level charts count only included metrics with recognized grade values, not all analyzed pages. Missing or unrecognized levels are excluded, and the API can omit or limit metrics independently of the suggestions truncation indicator. Individual bars compare recognized grades with the highest listed grade. Cluster-share bars compare current linked active issues with the current property-wide active total from the existing risk-summary endpoint, never the historical analysis total. Bars are unavailable when either result is stale, totals are missing, or counts are inconsistent. The featured cluster is selected from the listed clusters by severity, then priority, then active issue count; it is not a numeric risk score.

Routine fetched, API-generated and report-generated metadata is omitted from non-Overview views. Overview's existing presentation is unchanged. Scan completion dates and AI analysis dates remain in their dedicated content sections, and refresh and generation failures remain visible. Overview's **Scans and reports** keeps report dates and shows explicit status pills, including queued, failed, stale and unavailable states.

While a scan or analysis is queued or running, the Scans screen checks for updates every 15 seconds in visible tabs. Automatic updates can be paused, and they stop after an error.

Public post types that have an admin screen (except media) get an **Accessibility** list column and editor panel, matched by the published item's public permalink. In the block editor, open the A11yEngine sidebar from its logo in the top toolbar; in the classic editor, use the **A11yEngine accessibility** side box. The list column counts all matching issues. The editor panel shows page-wide severity totals, lists up to 50 issues and filters only those shown. Totals and issue lists are fetched separately and can differ; after a rescan, reload the editor to refresh the severity totals. It also shows priorities, clusters and content suggestions for that URL and says when the content was edited after the last scan. Administrators also get a link to the full filtered list. **Rescan this page** checks the published permalink, not unsaved changes. The panel tracks the scan while open and refreshes the issue list on completion, retaining previous results if the scan or refresh fails. Automatic updates can be paused; status and refresh failures can be checked again without queuing a new scan. Tracking stops if the editor is reloaded or closed. A scan does not regenerate the existing reports, and a finding not detected does not confirm a fix or accessibility. Deploy the A11yEngine app with the single-scan status endpoint before updating this plugin.

On a published page, an authorized editor can open **A11yengine** in the WordPress toolbar or use the floating A11yengine button to see issue counts and paginated details in an overlay. Existing private page-issues links also open the overlay. Each issue links to its location preview when available. Close the overlay with either launcher, its close button or Escape. An administrator can set the floating button to the bottom left, center or right in **A11yengine > Settings > Frontend launcher**; the default is bottom right. The toolbar entry is available when the user's toolbar is enabled. On ordinary pages, issues are loaded privately when the overlay opens; private page-issues links load their results with the page. WordPress checks the editor's page permission on every request. Page caches must not serve private logged-in responses to other visitors.

Matching normalizes scheme and host casing, default ports and fragments only; it preserves path case, encoding, query strings and trailing slashes. Other hosts, aliases, redirects and multilingual variants are not automatically mapped, so a staging or local site will not match issues scanned on a production host. Zero matches do not prove a page was scanned or is accessible. The generated time is not a scan completion time.

For a published page, choose **Preview locations** beside an issue to open an authenticated, non-cached view of findings from the latest completed scan in which that issue was detected. Select a finding to highlight a unique visible match, or choose among multiple visible matches. Check the finding details and scan date: selectors can become stale, and a matching element is not guaranteed to be the original one. Journey findings cannot be highlighted because their required page state may differ. The preview shows at most 100 findings and reports when more exist; it does not establish current scan coverage. Authorized editors may request a page rescan; reopen the preview after it completes to see newer findings. Page and asset caches must respect logged-in requests and the `DONOTCACHEPAGE` constant.

### Where to edit a finding

When a highlighted element maps to a single location, the preview also names the editor element that produced it:

| Builder | Identified by | Link |
|---|---|---|
| Gutenberg and ACF Blocks | Temporary HTML comments added only to the preview request. Block attributes and ACF block IDs are unchanged. | Block editor with the block selected (or **Edit page** when the block editor is off). |
| Divi | Divi's module classes and `admin_label`. The label is shown only when the rendered and saved module counts agree. | Divi Visual Builder, or the Theme Builder for header, body and footer layouts. |
| Elementor | Elementor's `data-id` attributes. | Elementor with the element selected. |

Classic editor content, theme templates and widgets are not identified. Position is inferred from the current page, so verify it before editing. Links never change content.

**Settings** shows a diagnostics list, and pages with no matched issues warn when the selected property's address differs from the site's. Hosts are never rewritten.

### Experimental WebMCP

WebMCP is off by default. An administrator can enable it under **a11yengine > Settings > Experimental WebMCP**. Reload open editor tabs after enabling or disabling it. Disabling it immediately blocks further requests, including from already-open tabs.

On a published page's editor screen, a supported browser assistant can read up to 50 matching active issues and up to 100 recorded findings per issue. WordPress checks the current user's permission to edit that page and requires a page-specific nonce on every request. Findings are limited to the exact normalized published permalink; the assistant cannot modify content through these tools. The server keeps the API key private. Issue descriptions, URLs and finding locations are shared with the assistant, which may send them to its provider.

The feature requires a secure browser context and a browser with the experimental WebMCP API enabled. Support and setup may change as the API evolves; unsupported browsers keep the normal editor experience. Issue data can be stale and an empty result does not establish scan coverage. Results report truncation and, for cached issues, refresh errors.

Read responses are cached for five minutes. If a refresh fails, available cached data (retained for up to one day) is explicitly labeled stale with the error. A 429 pauses requests according to `Retry-After`, or for 60 seconds when no usable header is supplied. Cache identity includes the site, deployment, key and property. The **Refresh data** button requests fresh data.

**Queue Scan** requires explicit confirmation and queues the whole property using its default configuration. It is available from the shared header on every admin screen when a property is selected. A pending response is not a completed scan; follow it on the Scans screen. Ambiguous failures may still have queued a scan, so check the Scans screen before retrying. Rapid duplicate property-scan requests are blocked for 30 seconds; the app also reports an already queued or running scan instead of starting another. **Refresh Data** invalidates shared cached reads and returns fresh data for the screen currently open, retaining issue filters and pagination.

## Tests

From the plugin directory, run `php tests/run.php` and `php tests/update-checker.php`. The focused PHP tests use WordPress API stubs rather than a live WordPress installation or a11yengine server.

## UI development

The admin screens, page-editor panel, page-list column and finding preview use bundled React and shadcn components. Each view renders in an open shadow root so Tailwind and the plugin's design tokens do not restyle WordPress admin or the site's theme. The page-list column retains its existing visual design. The preview is non-modal and can be collapsed; it automatically collapses when focus returns to the underlying page.

Use `css/admin.css` for plugin-specific WordPress admin styling outside the React shadow roots, such as the A11yEngine menu icon. It loads on admin screens for users with `manage_options`, since the plugin menu appears throughout admin. Keep selectors scoped to A11yEngine elements. This file is loaded directly and versioned by its modification time: save it and refresh the admin page; no rebuild is needed. `css/preview.css` handles frontend finding highlights, while `src/style.css` styles the React views and requires `npm run build`.

PHP still enforces permissions, validates nonces and performs all A11yEngine API requests. Only view data and WordPress form nonces are sent to React; the stored API key is never included. Connection, property selection, refresh, scan, rescan and analysis actions submit asynchronously through authenticated WordPress AJAX handlers and update the view without reloading the admin page. Pending actions prevent duplicate submissions, and failed requests retain form entries. Scan status is announced without moving focus. Scan requests are never automatically retried; a failed scan response may still mean a scan was queued. The original admin POST handlers remain available as a server-side fallback. JavaScript is required to use the views.

Navigation between A11yEngine admin screens, issue filters and issue pagination loads the requested WordPress screen privately in the background and updates only the plugin view, without a full page reload. The URL, browser history, document title and current submenu item stay synchronized; focus moves to the new screen heading. Back and Forward load fresh screen data. Failed navigation keeps the previous view and offers a normal page-load link. Modified clicks and links to other WordPress screens, the A11yEngine application or page previews retain normal browser navigation.

To develop the UI:

```bash
npm ci
npm run build
npx playwright install chromium
npm test
```

`npm run build` type-checks the source and generates `js/ui.js`, including React and the shadow-scoped stylesheet. Include that built file in every installation and version tag, along with the updater's `vendor` directory. WordPress installations do not need Node.js or a running Vite server. Do not include `node_modules` in the plugin ZIP.

Shadcn Studio blocks use the `@ss-blocks` registry configured in `components.json`. Install a block with `npx shadcn@latest add @ss-blocks/dashboard-header-13` (use `npx.cmd` in Windows PowerShell). Licensed blocks require the `EMAIL` and `LICENSE_KEY` environment variables for your Shadcn Studio account, not your A11yEngine API key. Prefer process environment variables rather than credential files inside the WordPress web root; never commit credentials or include environment files in the plugin ZIP. Installing a block does not render it automatically: integrate it into the appropriate React view and rebuild with `npm run build`.

Browser tests cover all views, keyboard highlighting, form contracts, CSS isolation, narrow layouts and automated accessibility checks. Verify the complete integration and caching behavior on a staging site.
