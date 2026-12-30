# A11yEngine for WordPress

Standalone WordPress admin integration using the dedicated WordPress REST routes in a11yengine. It does not use MCP.

## Installation

1. Copy the `a11yengine-wordpress` directory to `wp-content/plugins/`, or zip that directory and upload it through **Plugins > Add New > Upload Plugin**.
2. Activate **A11yEngine for WordPress**. WordPress 6.0+ and PHP 7.4+ are required.
3. In a11yengine, create an API key with the `wordpress` scope and save its one-time value.
4. As a WordPress administrator, open **a11yengine** in the main navigation, identified by the bundled A11yEngine favicon. Enter the public HTTPS origin of the a11yengine deployment (not the WordPress site URL) and the key. Outbound connections must be allowed by the host; WordPress's safe HTTP API validates the destination and TLS. Redirects are disabled.
5. Explicitly select and confirm the property whose base URL corresponds to the site's public URL. Review the selected property if site URLs or a11yengine properties change.

Only users with `manage_options` can configure the connection, view the integration, or queue scans. Page details additionally require permission to edit that page. The API key is stored in a non-autoloaded WordPress database option, not in browser JavaScript or page markup; administrators with database access or backups can read it. Restrict database and backup access. Keys are agency-wide: selecting a property is not an authorization boundary. Rotate or revoke the key in a11yengine when appropriate. Enter a key explicitly when changing the deployment origin.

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

The integration requires an a11yengine deployment that provides the `issue-list`, `page-counts`, `issue-clusters`, `risk-priorities` and `content-audit` WordPress API routes. Update the app before the plugin.

The **a11yengine** menu contains:

| Screen | Contents |
|---|---|
| Overview | Active issue counts by severity, **Refresh data** and **Queue property scan**. |
| Issues | All active issues for the property, 20 per page, with search, severity and status filters. |
| Issue Clusters | The latest AI cluster report: suspected shared component, recommended fix and linked issues. |
| Risk Priorities | The latest AI risk advisory in ranked order, with effort, impact and affected pages. Numeric risk scores are not displayed. |
| Content Audit | The latest AI content audit by category, with suggested text to copy and reading metrics. |
| Settings | Connection and property selection. |

These screens are read-only: nothing on the site is changed automatically. Cluster, priority and content reports are generated in a11yengine and are historical snapshots, so check each report date. Reports show at most 50 entries and say when more exist. AI suggestions need human review before use.

**Pages > All Pages** and the page editor show active issues matched to a published page's public permalink. The page list counts all matching issues; the editor panel lists up to 50 and links to the full filtered list. Matching normalizes scheme and host casing, default ports and fragments only; it preserves path case, encoding, query strings and trailing slashes. Other hosts, aliases, redirects, multilingual variants and non-page URLs are not automatically mapped, so a staging or local site will not match issues scanned on a production host. Zero matches do not prove a page was scanned or is accessible. The generated time is not a scan completion time.

For a published page, choose **Preview locations** beside an issue to open an authenticated, non-cached view of findings from the latest completed scan in which that issue was detected. Select a finding to highlight a possible matching element. Check the finding details and scan date: selectors can become stale, and a matching element is not guaranteed to be the original one. Journey findings cannot be highlighted because their required page state may differ. The preview shows at most 100 findings and reports when more exist; it does not establish current scan coverage. Page and asset caches must respect logged-in requests and the `DONOTCACHEPAGE` constant.

Read responses are cached for five minutes. If a refresh fails, available cached data (retained for up to one day) is explicitly labeled stale with the error. A 429 pauses requests according to `Retry-After`, or for 60 seconds when no usable header is supplied. Cache identity includes the site, deployment, key and property. The **Refresh data** button requests fresh data.

**Queue property scan** requires explicit confirmation and queues the whole property using its default configuration. A pending response is not a completed scan. There is no WordPress REST scan-status endpoint. Ambiguous failures may still have queued a scan; check a11yengine before retrying. Rapid duplicate requests are blocked for 30 seconds; this is not a server-side idempotency guarantee.

## Tests

From the plugin directory, run `php tests/run.php` and `php tests/update-checker.php`. The focused PHP tests use WordPress API stubs rather than a live WordPress installation or a11yengine server.

## UI development

The admin screens, page-editor panel, page-list column and finding preview use bundled React and shadcn components. Each view renders in an open shadow root so Tailwind and the plugin's design tokens do not restyle WordPress admin or the site's theme. The neutral palette and square corners match the Laravel application. The preview is non-modal and can be collapsed; it automatically collapses when focus returns to the underlying page.

Use `css/admin.css` for plugin-specific WordPress admin styling outside the React shadow roots, such as the A11yEngine menu icon. It loads on admin screens for users with `manage_options`, since the plugin menu appears throughout admin. Keep selectors scoped to A11yEngine elements. This file is loaded directly and versioned by its modification time: save it and refresh the admin page; no rebuild is needed. `css/preview.css` handles frontend finding highlights, while `src/style.css` styles the React views and requires `npm run build`.

PHP still enforces permissions, validates nonces and performs all A11yEngine API requests. Only view data and WordPress form nonces are sent to React; the stored API key is never included. Connection, property selection, refresh and scan actions submit asynchronously through authenticated WordPress AJAX handlers and update the mounted overview without reloading the admin page. Issue filters and pagination use ordinary page loads. Pending actions prevent duplicate submissions, results are announced and focused, and failed requests retain form entries. Requests are never automatically retried; a failed scan response may still mean a scan was queued. The original admin POST handlers remain available as a server-side fallback. Navigating to other WordPress screens or the page preview still uses normal navigation. JavaScript is required to use the views.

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
