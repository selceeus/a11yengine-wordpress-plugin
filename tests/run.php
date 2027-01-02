<?php

// Standalone contract tests using small WordPress API stubs.
define('ABSPATH', __DIR__);
if (($argv[2] ?? '') !== 'unconfigured') {
    define('A11YENGINE_LOCAL_ORIGIN', ($argv[1] ?? 'http').'://a11yengine.local:8000');
}
if (($argv[2] ?? '') === 'local-ca') {
    define('A11YENGINE_LOCAL_CA_FILE', __FILE__);
} elseif (($argv[2] ?? '') === 'missing-local-ca') {
    define('A11YENGINE_LOCAL_CA_FILE', __DIR__.'/missing-local-ca.crt');
}
$GLOBALS['options'] = [];
$GLOBALS['transients'] = [];
$GLOBALS['responses'] = [];
$GLOBALS['requests'] = [];
$GLOBALS['allowed'] = true;
$GLOBALS['edit_allowed'] = true;
$GLOBALS['nonce_ok'] = true;
$GLOBALS['doing_ajax'] = false;
$GLOBALS['hooks'] = [];
$GLOBALS['enqueued_styles'] = [];
$GLOBALS['enqueued_scripts'] = [];
$GLOBALS['menu_pages'] = [];
$GLOBALS['environment_type'] = 'production';
$GLOBALS['filters'] = [];
$GLOBALS['block_editor'] = false;
$GLOBALS['meta_boxes'] = [];

class WP_Error
{
    private $message;

    public function __construct($code, $message)
    {
        $this->message = $message;
    }

    public function get_error_message()
    {
        return $this->message;
    }
}
class Redirected extends Exception {}
class Denied extends Exception {}
class JsonResponse extends Exception
{
    public $data;
    public $status;

    public function __construct($data, $status)
    {
        $this->data = $data;
        $this->status = $status;
    }
}
function wp_doing_ajax()
{
    return $GLOBALS['doing_ajax'];
}
function check_ajax_referer($action, $field, $die)
{
    expect($field === '_wpnonce' && $die === false, 'AJAX authorization must validate the form nonce without an HTML failure.');
    return $GLOBALS['nonce_ok'] && ($_POST[$field] ?? '') === wp_create_nonce($action);
}
function wp_send_json($data, $status = 200)
{
    throw new JsonResponse($data, $status);
}
function wp_send_json_error($data, $status)
{
    wp_send_json(['success' => false, 'data' => $data], $status);
}
function is_wp_error($value)
{
    return $value instanceof WP_Error;
}
function add_action(...$args)
{
    $GLOBALS['hooks'][] = $args;
}
function remove_all_actions(string $hook): void
{
    $GLOBALS['hooks'] = array_values(array_filter($GLOBALS['hooks'], function ($registered) use ($hook) {
        return $registered[0] !== $hook;
    }));
}
function add_menu_page(...$args)
{
    $GLOBALS['menu_pages'][] = $args;
    return 'toplevel_page_'.$args[3];
}
function add_submenu_page(...$args)
{
    $GLOBALS['submenu_pages'][] = $args;
    return $args[0] === $args[4] ? 'toplevel_page_'.$args[4] : 'a11yengine_page_'.$args[4];
}
function add_filter(...$args)
{
    $GLOBALS['hooks'][] = $args;
    $GLOBALS['filters'][$args[0]][] = $args[1];
}
function remove_filter($hook, $callback, $priority = 10)
{
    $GLOBALS['filters'][$hook] = array_values(array_filter(
        $GLOBALS['filters'][$hook] ?? [],
        function ($registered) use ($callback) {
            return $registered !== $callback;
        }
    ));
}
function apply_test_filters($hook, $value, ...$args)
{
    foreach ($GLOBALS['filters'][$hook] ?? [] as $callback) {
        $value = $callback($value, ...$args);
    }

    return $value;
}
function wp_get_environment_type()
{
    return $GLOBALS['environment_type'];
}
function get_current_blog_id()
{
    return 1;
}
function get_current_user_id()
{
    return 1;
}
function get_option($key, $default = false)
{
    return $GLOBALS['options'][$key] ?? $default;
}
function update_option($key, $value, $autoload = null)
{
    $GLOBALS['options'][$key] = $value;
}
function add_option($key, $value, $deprecated = '', $autoload = null)
{
    if (array_key_exists($key, $GLOBALS['options'])) {
        return false;
    }
    $GLOBALS['options'][$key] = $value;

    return true;
}
function delete_option($key)
{
    unset($GLOBALS['options'][$key]);
}
function get_transient($key)
{
    return $GLOBALS['transients'][$key] ?? false;
}
function set_transient($key, $value, $expiration)
{
    $GLOBALS['transients'][$key] = $value;
}
function delete_transient($key)
{
    unset($GLOBALS['transients'][$key]);
}
function wp_parse_url($url)
{
    return parse_url($url);
}
function wp_http_validate_url($url)
{
    if (! filter_var($url, FILTER_VALIDATE_URL)) {
        return false;
    }
    $parts = parse_url($url);
    if (substr(strtolower($parts['host']), -6) === '.local'
        && ! apply_test_filters('http_request_host_is_external', false, $parts['host'], $url)) {
        return false;
    }
    if (isset($parts['port']) && ! in_array($parts['port'], apply_test_filters('http_allowed_safe_ports', [80, 443, 8080], $parts['host'], $url), true)) {
        return false;
    }

    return $url;
}
function untrailingslashit($url)
{
    return rtrim($url, '/');
}
function wp_safe_remote_request($url, $args)
{
    $GLOBALS['requests'][] = [$url, $args];
    if (! wp_http_validate_url($url)) {
        return new WP_Error('unsafe', 'Unsafe URL');
    }
    if (isset($GLOBALS['during_request'])) {
        ($GLOBALS['during_request'])($url);
    }
    if (! $GLOBALS['responses']) {
        throw new Exception('Unexpected outbound request: '.$url);
    }

    return array_shift($GLOBALS['responses']);
}
function wp_remote_retrieve_response_code($response)
{
    return $response['status'];
}
function wp_remote_retrieve_header($response, $name)
{
    return $response['headers'][$name] ?? '';
}
function wp_remote_retrieve_body($response)
{
    return $response['body'];
}
function current_user_can(...$args)
{
    return $GLOBALS['allowed'] && ! in_array($args[0], $GLOBALS['denied_caps'] ?? [], true)
        && ($args[0] !== 'edit_post' || $GLOBALS['edit_allowed']);
}
class WP_Post
{
    public $ID;

    public function __construct($id)
    {
        $this->ID = $id;
    }
}
function wp_send_json_success($data)
{
    wp_send_json(['success' => true, 'data' => $data]);
}
function get_post_types($args)
{
    return ['post' => 'post', 'page' => 'page', 'attachment' => 'attachment'];
}
function get_post_field($field, $id)
{
    return $GLOBALS[$field] ?? '2026-11-15 00:00:00';
}
function get_the_ID()
{
    return $GLOBALS['the_id'] ?? 42;
}
function parse_blocks($content)
{
    return json_decode($content, true);
}
function serialize_block($block)
{
    return json_encode([$block['blockName'], $block['innerHTML'], $block['innerBlocks']]);
}
function is_singular($types)
{
    return $GLOBALS['is_singular'] ?? true;
}
function is_admin()
{
    return $GLOBALS['is_admin'] ?? false;
}
function check_admin_referer($action)
{
    if (! $GLOBALS['nonce_ok']) {
        throw new Denied('nonce');
    }
}
function wp_die(...$args)
{
    throw new Denied('capability');
}
function esc_html__($text, $domain)
{
    return esc_html($text);
}
function esc_html($text)
{
    return htmlspecialchars((string) $text, ENT_QUOTES, 'UTF-8');
}
function esc_attr($text)
{
    return esc_html($text);
}
function esc_url($text)
{
    return esc_html($text);
}
function wp_unslash($text)
{
    return is_array($text) ? array_map('wp_unslash', $text) : stripslashes($text);
}
function sanitize_text_field($text)
{
    return trim(strip_tags($text));
}
function wp_date($format, $time)
{
    return gmdate($format, $time);
}
function admin_url($path)
{
    return 'https://wordpress.example/wp-admin/'.$path;
}
function wp_safe_redirect($url)
{
    throw new Redirected;
}
function get_post_status($id)
{
    return $GLOBALS['post_status'] ?? 'publish';
}
function get_post_type($id)
{
    return $GLOBALS['post_type'] ?? 'page';
}
function url_to_postid($url)
{
    return strtolower((string) parse_url($url, PHP_URL_PATH)) === '/about/' ? 42 : 0;
}
function get_permalink($id)
{
    return $id === 42 ? 'https://wordpress.example/about/' : 'https://wordpress.example/contact/';
}
function get_edit_post_link($id, $context = 'display')
{
    return 'https://wordpress.example/wp-admin/post.php?post='.$id.($context === 'raw' ? '&' : '&amp;').'action=edit';
}
function get_queried_object_id()
{
    return 42;
}
function is_page()
{
    return true;
}
function nocache_headers()
{
    $GLOBALS['no_cache'] = true;
}
function wp_create_nonce($action)
{
    return 'nonce-'.$action;
}
function wp_verify_nonce($nonce, $action)
{
    return $nonce === wp_create_nonce($action);
}
function add_query_arg($args, $url)
{
    return $url.'?'.http_build_query($args);
}
function wp_enqueue_style(...$args)
{
    $GLOBALS['enqueued_styles'][] = $args;
}
function wp_enqueue_script(...$args)
{
    $GLOBALS['enqueued_scripts'][] = $args;
}
function wp_json_encode($data, $flags = 0)
{
    return json_encode($data, $flags);
}
function home_url($path)
{
    return 'https://wordpress.example'.$path;
}
function get_current_screen()
{
    if (array_key_exists('current_screen', $GLOBALS)) {
        return $GLOBALS['current_screen'];
    }
    return new class {
        public $base = 'post';

        public function is_block_editor()
        {
            return $GLOBALS['block_editor'];
        }
    };
}
function add_meta_box(...$args)
{
    $GLOBALS['meta_boxes'][] = $args;
}
function wp_nonce_field($action) {}
function submit_button($text, $type = 'primary') {}
function plugin_dir_url($file)
{
    expect($file === dirname(__DIR__).DIRECTORY_SEPARATOR.'a11yengine-wordpress.php', 'Asset URLs must be based on the plugin entry point.');
    return 'https://wordpress.example/wp-content/plugins/a11yengine-wordpress/';
}

require dirname(__DIR__).DIRECTORY_SEPARATOR.'a11yengine-wordpress.php';

function expect($condition, $message)
{
    if (! $condition) {
        throw new Exception($message);
    }
}
function response($status, $body, $headers = [])
{
    return ['status' => $status, 'body' => is_string($body) ? $body : json_encode($body), 'headers' => $headers];
}
function redirected($callback)
{
    try {
        $callback();
    } catch (Redirected $e) {
        return;
    }
    throw new Exception('Expected redirect');
}
function notice()
{
    return $GLOBALS['transients']['a11ye_notice_1'];
}
function ajax_response($callback)
{
    $GLOBALS['doing_ajax'] = true;
    try {
        $callback();
    } catch (JsonResponse $response) {
        return $response;
    } finally {
        $GLOBALS['doing_ajax'] = false;
    }
    throw new Exception('Expected JSON response');
}
function issue($url, $description = 'Example')
{
    return ['id' => 101, 'rule_key' => 'image-alt', 'page_url' => $url, 'severity' => 'high', 'wcag_criteria' => '1.1.1 A', 'description' => $description, 'status' => 'open', 'first_detected_at' => null];
}
function payload($issues)
{
    return ['property' => ['id' => 7, 'slug' => 'example'], 'data' => $issues, 'meta' => ['page' => 1, 'per_page' => 50, 'total' => count($issues), 'last_page' => 1], 'generated_at' => '2026-11-14T16:00:00Z'];
}
function report_payload($report)
{
    return ['property' => ['id' => 7, 'slug' => 'example'], 'attempt' => ['status' => 'completed', 'requested_at' => null], 'report' => $report, 'generated_at' => 'now'];
}
function count_item($url, $high = 0)
{
    return ['url' => $url, 'counts' => ['total' => $high, 'critical' => 0, 'high' => $high, 'medium' => 0, 'low' => 0]];
}
function scan_item($overrides = [])
{
    return array_merge(['id' => 5, 'status' => 'completed', 'active' => false, 'stalled' => false, 'scope' => 'site', 'target_url' => null, 'pages_scanned' => 3, 'pages_discovered' => 3, 'total_violations' => 2, 'created_at' => '2026-11-14T15:00:00Z', 'started_at' => '2026-11-14T15:00:00Z', 'completed_at' => '2026-11-14T16:00:00Z'], $overrides);
}
function scans_payload($scans)
{
    return ['property' => ['id' => 7, 'slug' => 'example'], 'data' => $scans, 'generated_at' => 'now'];
}
function screen_html($callback)
{
    ob_start();
    $callback();

    return ob_get_clean();
}
function view_data($html, $id)
{
    preg_match('/<script type="application\/json" id="'.preg_quote($id, '/').'-data">(.*?)<\/script>/s', $html, $matches);
    expect(isset($matches[1]), 'The React view must have an encoded payload.');
    return json_decode($matches[1], true, 512, JSON_THROW_ON_ERROR);
}

foreach (['admin_menu', 'admin_post_a11yengine_connection', 'admin_post_a11yengine_property', 'admin_post_a11yengine_refresh', 'admin_post_a11yengine_scan', 'admin_post_a11yengine_generate', 'wp_ajax_a11yengine_connection', 'wp_ajax_a11yengine_property', 'wp_ajax_a11yengine_refresh', 'wp_ajax_a11yengine_scan', 'wp_ajax_a11yengine_generate', 'wp_ajax_a11yengine_status', 'wp_ajax_a11yengine_page_scan', 'wp_ajax_a11yengine_page_scan_status', 'wp_ajax_a11yengine_issue_status', 'admin_post_a11yengine_webmcp', 'wp_ajax_a11yengine_webmcp', 'wp_ajax_a11yengine_webmcp_read', 'admin_post_a11yengine_placement', 'wp_ajax_a11yengine_placement', 'wp_ajax_a11yengine_frontend_issues', 'admin_init', 'admin_footer', 'add_meta_boxes', 'template_redirect'] as $hook) {
    expect((bool) array_filter($GLOBALS['hooks'], function ($registered) use ($hook) {
        return $registered[0] === $hook && is_callable($registered[1]);
    }), 'Plugin hook must be registered with a callable callback: '.$hook);
}
A11yEngine_WordPress::menu();
$adminHook = array_values(array_filter($GLOBALS['hooks'], function ($registered) {
    return $registered[0] === 'admin_enqueue_scripts';
}));
expect(count($adminHook) === 1 && is_callable($adminHook[0][1]), 'Admin styles must load through the WordPress admin asset hook.');
call_user_func($adminHook[0][1]);
$adminStyle = end($GLOBALS['enqueued_styles']);
expect($adminStyle[0] === 'a11yengine-admin' && $adminStyle[1] === plugin_dir_url(A11YENGINE_WORDPRESS_FILE).'css/admin.css', 'The admin stylesheet must load directly from the plugin CSS directory.');
expect($adminStyle[3] === (string) filemtime(dirname(A11YENGINE_WORDPRESS_FILE).'/css/admin.css'), 'Admin CSS must use its modification time for cache invalidation without a rebuild.');
$styleCount = count($GLOBALS['enqueued_styles']);
$GLOBALS['allowed'] = false;
call_user_func($adminHook[0][1]);
$GLOBALS['allowed'] = true;
expect(count($GLOBALS['enqueued_styles']) === $styleCount, 'Users without the plugin menu must not load its admin styles.');
$menu = end($GLOBALS['menu_pages']);
expect($menu[1] === 'A11yengine' && $menu[2] === 'manage_options' && $menu[3] === 'a11yengine' && is_callable($menu[4]), 'The branded menu must retain its capability, slug and overview callback.');
expect($menu[5] === plugin_dir_url(A11YENGINE_WORDPRESS_FILE).'favicon.svg', 'The navigation icon must use the bundled favicon rather than a Dashicon.');
expect(array_column($GLOBALS['submenu_pages'], 4) === ['a11yengine', 'a11yengine-issues', 'a11yengine-clusters', 'a11yengine-priorities', 'a11yengine-content', 'a11yengine-scans', 'a11yengine-settings'], 'Each remediation view must be a submenu of the plugin.');
foreach ($GLOBALS['submenu_pages'] as $page) {
    expect($page[3] === 'manage_options' && is_callable($page[5]), 'Every submenu must require administrator permission.');
}
$noticeHook = array_values(array_filter($GLOBALS['hooks'], function ($registered) {
    return $registered[0] === 'in_admin_header';
}));
expect(count($noticeHook) === 1 && is_callable($noticeHook[0][1]) && $noticeHook[0][2] === PHP_INT_MAX, 'Notice isolation must run after other header callbacks and before WordPress prints notices.');
$registeredHooks = $GLOBALS['hooks'];
$renderNotices = function () {
    return screen_html(function () {
        foreach ($GLOBALS['hooks'] as $registered) {
            if (in_array($registered[0], ['admin_notices', 'all_admin_notices'], true)) {
                call_user_func($registered[1]);
            }
        }
    });
};
$externalNotice = function () {
    echo '<div class="notice notice-warning">Another plugin warning.</div>';
};
$screenIds = ['toplevel_page_a11yengine'];
foreach (array_slice($GLOBALS['submenu_pages'], 1) as $submenu) {
    $screenIds[] = 'a11yengine_page_'.$submenu[4];
}
foreach ($screenIds as $screenId) {
    $GLOBALS['hooks'] = $registeredHooks;
    $GLOBALS['current_screen'] = (object) ['id' => $screenId];
    add_action('admin_notices', $externalNotice, PHP_INT_MAX);
    add_action('all_admin_notices', $externalNotice, PHP_INT_MAX);
    expect(substr_count($renderNotices(), 'Another plugin warning.') === 2, 'Both WordPress notice hooks must initially render the external warning.');
    call_user_func($noticeHook[0][1]);
    expect($renderNotices() === '', 'External notices must not render on the A11yEngine screen: '.$screenId);
    expect($GLOBALS['hooks'] === $registeredHooks, 'Notice isolation must preserve all other WordPress hooks.');
}
foreach (['dashboard', 'plugins', 'post', 'a11yengine_page_other-plugin', null] as $screenId) {
    $GLOBALS['hooks'] = $registeredHooks;
    $GLOBALS['current_screen'] = $screenId === null ? null : (object) ['id' => $screenId];
    add_action('admin_notices', $externalNotice);
    add_action('all_admin_notices', $externalNotice);
    call_user_func($noticeHook[0][1]);
    expect(substr_count($renderNotices(), 'Another plugin warning.') === 2, 'Other WordPress screens and missing screen context must retain external notices.');
}
$GLOBALS['hooks'] = $registeredHooks;
$GLOBALS['current_screen'] = (object) ['id' => 'toplevel_page_a11yengine'];
$GLOBALS['allowed'] = false;
add_action('admin_notices', $externalNotice);
call_user_func($noticeHook[0][1]);
expect(substr_count($renderNotices(), 'Another plugin warning.') === 1, 'Users without A11yEngine admin access must not change WordPress notice hooks.');
$GLOBALS['allowed'] = true;
$GLOBALS['hooks'] = $registeredHooks;
unset($GLOBALS['current_screen']);
$favicon = dirname(A11YENGINE_WORDPRESS_FILE).'/favicon.svg';
expect(is_file($favicon), 'The navigation favicon must be included in the plugin package.');
$svg = new DOMDocument;
expect($svg->load($favicon) && $svg->documentElement->localName === 'svg', 'The bundled navigation icon must be a valid SVG.');
expect($svg->documentElement->hasAttribute('viewBox'), 'The navigation favicon must have a viewBox for scaling.');

A11yEngine_WordPress::add_page_box('page', new WP_Post(42));
expect(end($GLOBALS['enqueued_scripts'])[1] === 'https://wordpress.example/wp-content/plugins/a11yengine-wordpress/js/ui.js', 'Editor must enqueue the bundled React UI.');
expect(end($GLOBALS['meta_boxes'])[4] === 'side', 'The classic editor must show accessibility in its side column.');
$GLOBALS['block_editor'] = true;
$post = new WP_Post(42);
$boxCount = count($GLOBALS['meta_boxes']);
A11yEngine_WordPress::add_page_box('page', $post);
expect(count($GLOBALS['meta_boxes']) === $boxCount, 'The block editor must not receive the classic editor meta box.');
A11yEngine_WordPress::enqueue_page_sidebar();
$sidebarScript = end($GLOBALS['enqueued_scripts']);
expect($sidebarScript[0] === 'a11yengine-editor-sidebar' && in_array('wp-edit-post', $sidebarScript[2], true), 'The block editor must register the WordPress sidebar integration.');
$GLOBALS['edit_allowed'] = false;
$scriptCount = count($GLOBALS['enqueued_scripts']);
A11yEngine_WordPress::enqueue_page_sidebar();
expect(count($GLOBALS['enqueued_scripts']) === $scriptCount && screen_html(['A11yEngine_WordPress', 'render_page_sidebar']) === '', 'Users without post-edit permission must not receive the sidebar or its data.');
$GLOBALS['edit_allowed'] = true;
$GLOBALS['block_editor'] = false;
unset($post);
ob_start();
A11yEngine_WordPress::overview();
$overview = ob_get_clean();
$overviewData = view_data($overview, 'a11ye-overview');
expect($overviewData['view'] === 'overview' && $overviewData['connection']['hasKey'] === false && $overviewData['forms']['connection'] === wp_create_nonce('a11yengine_connection'), 'Overview must send the React view and server-generated action nonce.');
expect($overviewData['logoUrl'] === plugin_dir_url(A11YENGINE_WORDPRESS_FILE).'logo.svg' && ! $overviewData['propertySelected'], 'Every admin screen must receive the bundled logo and the server-selected property state.');

$GLOBALS['options'][A11yEngine_WordPress::OPTION] = ['origin' => 'https://api.example', 'key' => 'secret', 'property_id' => '7', 'property_slug' => 'example'];
$issues = [
    issue('https://WORDPRESS.example:443/about/#section', '<script>alert(1)</script>'),
    issue('https://wordpress.example/about/'),
    issue('https://wordpress.example/about/?lang=fr'),
    issue('https://evil.example/about/'),
    issue('https://wordpress.example/About/'),
];
$about = A11yEngine_WordPress::url_key('https://wordpress.example/about/');
expect(count(array_filter($issues, function ($issue) use ($about) {
    return A11yEngine_WordPress::url_key($issue['page_url']) === $about;
})) === 2, 'Exact public permalinks must match, without equating hosts, path case or query variants.');
expect(A11yEngine_WordPress::url_key('https://wordpress.example/about') !== A11yEngine_WordPress::url_key('https://wordpress.example/about/'), 'Trailing slashes must remain distinct.');
expect(A11yEngine_WordPress::url_key('https://wordpress.example/%61bout/') !== A11yEngine_WordPress::url_key('https://wordpress.example/about/'), 'Encoded paths must remain distinct.');
expect(A11yEngine_WordPress::url_key('https://user@wordpress.example/about/') === false, 'Credentials in URLs must be rejected.');
$url_key_contract = [
    ['https://SITE.test:443/About/?a=1#section', 'https://site.test:443/About/?a=1'],
    ['http://SITE.test:80', 'http://site.test:80/'],
    ['https://site.test/About/', 'https://site.test:443/About/'],
    ['https://site.test/about/', 'https://site.test:443/about/'],
    ['https://site.test/about', 'https://site.test:443/about'],
    ['https://site.test/%61bout/', 'https://site.test:443/%61bout/'],
    ['https://site.test/about/?lang=fr', 'https://site.test:443/about/?lang=fr'],
    ['https://other.test/about/', 'https://other.test:443/about/'],
    ['https://user@site.test/about/', false],
    ['ftp://site.test/about/', false],
];
foreach ($url_key_contract as [$url, $expected]) {
    expect(A11yEngine_WordPress::url_key($url) === $expected, 'URL normalization must match the app contract: '.$url);
}
expect(is_wp_error(A11yEngine_WordPress::origin('http://api.example')), 'HTTP origin must be rejected.');
expect(is_wp_error(A11yEngine_WordPress::origin('https://api.example/path')), 'Origin paths must be rejected.');

$GLOBALS['responses'][] = response(200, payload($issues));
$result = A11yEngine_WordPress::read('issue-list?per_page=50');
expect(! is_wp_error($result) && count($result['data']['data']) === 5, 'Valid issues should be read.');
expect($GLOBALS['requests'][0][0] === 'https://api.example/api/wordpress/properties/example/issue-list?per_page=50', 'Only documented issue endpoint should be used.');
expect(is_wp_error(A11yEngine_WordPress::read('issue-list?x=1/../scans')) && is_wp_error(A11yEngine_WordPress::read('scans/1')), 'Only allowlisted read resources may be requested.');
expect($GLOBALS['requests'][0][1]['headers']['Authorization'] === 'Bearer secret' && $GLOBALS['requests'][0][1]['redirection'] === 0, 'Credentials must go only in the authorization header, without redirects.');
expect(! isset($GLOBALS['requests'][0][1]['sslcertificates']), 'Public API requests must retain WordPress certificate trust even when a local CA file is configured.');
A11yEngine_WordPress::read('issue-list?per_page=50');
expect(count($GLOBALS['requests']) === 1, 'Cached reads must not refetch per page.');

$savedConnection = $GLOBALS['options'][A11yEngine_WordPress::OPTION];
$GLOBALS['options'][A11yEngine_WordPress::OPTION]['key'] = 'overview-fixture-key';
$GLOBALS['responses'][] = new WP_Error('timeout', 'Risk request unavailable');
$overview = screen_html(['A11yEngine_WordPress', 'overview']);
$overviewData = view_data($overview, 'a11ye-overview');
expect($overviewData['connection']['hasKey'] && strpos($overview, 'overview-fixture-key') === false, 'Configured overview must describe the stored key without revealing it.');
expect($overviewData['risk']['error'] !== null && $overviewData['links']['issues'] === admin_url('admin.php?page=a11yengine-issues'), 'Overview must surface summary errors and link to the remediation views.');
$GLOBALS['responses'][] = new WP_Error('timeout', 'Property request unavailable');
$settings = screen_html(['A11yEngine_WordPress', 'settings_screen']);
expect(view_data($settings, 'a11ye-settings')['properties']['error'] !== null && strpos($settings, 'overview-fixture-key') === false, 'Settings must surface property errors without revealing the key.');
foreach (['connection', 'property', 'refresh', 'scan'] as $action) {
    expect($overviewData['forms'][$action] === wp_create_nonce('a11yengine_'.$action), 'Every React overview action must retain its own WordPress nonce.');
}
$GLOBALS['options'][A11yEngine_WordPress::OPTION] = $savedConnection;

$GLOBALS['responses'][] = response(200, payload([$issues[0], $issues[1]]));
for ($i = 0; $i < 3; $i++) {
    $GLOBALS['responses'][] = response(200, report_payload(null));
}
$GLOBALS['responses'][] = response(200, scans_payload([scan_item()]));
$GLOBALS['responses'][] = response(200, ['property' => ['id' => 7, 'slug' => 'example'], 'data' => [count_item('https://wordpress.example/about/', 2)], 'generated_at' => 'now']);
$before = count($GLOBALS['requests']);
$html = screen_html(function () {
    A11yEngine_WordPress::page_box(new WP_Post(42));
});
$permalinkQuery = '?page_url=https%3A%2F%2Fwordpress.example%2Fabout%2F';
expect(strpos($GLOBALS['requests'][$before][0], '/issue-list?per_page=50&page_url=https%3A%2F%2Fwordpress.example%2Fabout%2F') !== false, 'The editor box must ask the server for this permalink only.');
foreach (['risk-priorities', 'issue-clusters', 'content-audit'] as $offset => $resource) {
    expect(strpos($GLOBALS['requests'][$before + $offset + 1][0], '/'.$resource.$permalinkQuery) !== false, 'Editor insights must be filtered to this permalink: '.$resource);
}
expect(strpos($html, '<script>alert') === false && strpos($html, '\\u003Cscript\\u003E') !== false, 'Remote HTML must be safely encoded.');
$pageData = view_data($html, 'a11ye-page-42');
expect(count($pageData['result']['data']['data']) === 2 && $pageData['published'] && strpos($html, 'secret') === false, 'Page details must send the page issues without the API key.');
expect($pageData['editor'] === 'classic' && $pageData['counts']['data']['data'][0]['counts']['high'] === 2, 'The editor receives page-wide severity totals from the existing counts endpoint.');
$GLOBALS['block_editor'] = true;
$post = new WP_Post(42);
$blockHtml = screen_html(['A11yEngine_WordPress', 'render_page_sidebar']);
expect(view_data($blockHtml, 'a11ye-page-42')['editor'] === 'block' && strpos($blockHtml, 'secret') === false, 'The block sidebar uses the same private page data without exposing the API key.');
$GLOBALS['block_editor'] = false;
unset($post);
expect(strpos($html, 'a11ye_issue=101') !== false && strpos($html, 'a11ye_nonce=') !== false, 'Page issues must offer a nonce-protected preview link.');
expect($pageData['freshness'] === ['lastScanAt' => '2026-11-14T16:00:00Z', 'edited' => true, 'active' => false], 'Content edited after the last covering scan must be flagged.');
expect($pageData['rescan']['nonce'] === wp_create_nonce('a11yengine_page_scan_42') && $pageData['allUrl'] !== null, 'Administrators can rescan the page and open its issue list.');
expect($pageData['webmcp'] === null, 'WebMCP must be off by default.');

$_POST = ['post_id' => '42', '_wpnonce' => wp_create_nonce('a11yengine_webmcp_read_42'), 'kind' => 'issues'];
expect(ajax_response(['A11yEngine_WordPress', 'webmcp_read'])->status === 403, 'Disabled WebMCP must reject requests.');
$GLOBALS['options'][A11yEngine_WordPress::WEBMCP_OPTION] = '1';
$GLOBALS['edit_allowed'] = false;
expect(ajax_response(['A11yEngine_WordPress', 'webmcp_read'])->status === 403, 'WebMCP requires permission to edit the page.');
$GLOBALS['edit_allowed'] = true;
$_POST['_wpnonce'] = wp_create_nonce('a11yengine_webmcp_read_43');
expect(ajax_response(['A11yEngine_WordPress', 'webmcp_read'])->status === 403, 'WebMCP nonces are bound to a page.');
$_POST['_wpnonce'] = wp_create_nonce('a11yengine_webmcp_read_42');
$GLOBALS['post_status'] = 'draft';
expect(ajax_response(['A11yEngine_WordPress', 'webmcp_read'])->status === 400, 'WebMCP must reject unpublished content.');
unset($GLOBALS['post_status']);
$webIssues = ajax_response(['A11yEngine_WordPress', 'webmcp_read']);
expect($webIssues->data['success'] && count($webIssues->data['data']['issues']) === 2 && $webIssues->data['data']['coverage'] === 'unknown', 'WebMCP lists only the current page and identifies unknown coverage.');
expect(strpos(json_encode($webIssues->data), 'secret') === false, 'WebMCP results must never expose the API key.');
$enabledPage = view_data(screen_html(function () {
    A11yEngine_WordPress::page_box(new WP_Post(42));
}), 'a11ye-page-42');
expect($enabledPage['webmcp']['nonce'] === wp_create_nonce('a11yengine_webmcp_read_42'), 'Enabled WebMCP provides a page-bound nonce.');
unset($GLOBALS['options'][A11yEngine_WordPress::WEBMCP_OPTION]);
expect(ajax_response(['A11yEngine_WordPress', 'webmcp_read'])->status === 403, 'Disabling WebMCP immediately blocks an existing page nonce.');

$GLOBALS['denied_caps'] = ['manage_options', 'edit_others_posts'];
$columns = A11yEngine_WordPress::page_columns([]);
$before = count($GLOBALS['requests']);
$editorData = view_data(screen_html(function () {
    A11yEngine_WordPress::page_box(new WP_Post(42));
}), 'a11ye-page-42');
expect(isset($columns['a11yengine']) && $editorData['result']['data'] !== null && $editorData['rescan'] === null && $editorData['allUrl'] === null, 'Authors see results for their own content without rescan or administrator links.');
$GLOBALS['block_editor'] = true;
$post = new WP_Post(42);
$editorSidebar = view_data(screen_html(['A11yEngine_WordPress', 'render_page_sidebar']), 'a11ye-page-42');
expect($editorSidebar['result']['data'] !== null && $editorSidebar['rescan'] === null && $editorSidebar['allUrl'] === null && ! isset($editorSidebar['statusAction']), 'Authors can use the sidebar without receiving administrator or rescan permissions.');
$GLOBALS['block_editor'] = false;
unset($post);
$_POST = ['post_id' => '42', '_wpnonce' => wp_create_nonce('a11yengine_page_scan_42')];
$denied = ajax_response(['A11yEngine_WordPress', 'page_scan']);
expect($denied->status === 403 && count($GLOBALS['requests']) === $before, 'Rescans require permission to edit others\' content.');
$GLOBALS['denied_caps'] = ['manage_options'];
$generation = get_option(A11yEngine_WordPress::GENERATION, 0);
$GLOBALS['responses'][] = response(200, ['scan_id' => 6, 'property' => ['id' => 7, 'slug' => 'example'], 'status' => 'running', 'duplicate' => true]);
$rescanned = ajax_response(['A11yEngine_WordPress', 'page_scan']);
$last = end($GLOBALS['requests']);
expect($rescanned->data['success'] && $rescanned->data['data']['scanId'] === 6 && $rescanned->data['data']['status'] === 'running' && strpos($rescanned->data['data']['message'], 'already queued or running') !== false && json_decode($last[1]['body'], true) === ['target_url' => 'https://wordpress.example/about/'], 'Rescans must target only this permalink and return the existing scan ID.');
$_POST['scan_id'] = '6';
$GLOBALS['denied_caps'] = ['manage_options', 'edit_others_posts'];
$before = count($GLOBALS['requests']);
expect(ajax_response(['A11yEngine_WordPress', 'page_scan_status'])->status === 403 && count($GLOBALS['requests']) === $before, 'Page scan status requires rescan permission.');
$GLOBALS['denied_caps'] = ['manage_options'];
$_POST['_wpnonce'] = wp_create_nonce('a11yengine_page_scan_43');
expect(ajax_response(['A11yEngine_WordPress', 'page_scan_status'])->status === 403 && count($GLOBALS['requests']) === $before, 'Page scan status requires the matching page nonce.');
$_POST['_wpnonce'] = wp_create_nonce('a11yengine_page_scan_42');
$_POST['scan_id'] = '../6';
expect(ajax_response(['A11yEngine_WordPress', 'page_scan_status'])->status === 400 && count($GLOBALS['requests']) === $before, 'Invalid scan IDs must never reach the API.');
$_POST['scan_id'] = '6';
$GLOBALS['post_status'] = 'draft';
expect(ajax_response(['A11yEngine_WordPress', 'page_scan_status'])->status === 400, 'Page scan status requires published content.');
unset($GLOBALS['post_status']);
$singleScan = ['property' => ['id' => 7, 'slug' => 'example'], 'data' => scan_item(['id' => 6, 'scope' => 'page', 'target_url' => 'https://WORDPRESS.example:443/about/#section']), 'generated_at' => 'now'];
foreach ([
    array_merge($singleScan, ['property' => ['id' => 8, 'slug' => 'example']]),
    array_merge($singleScan, ['data' => scan_item(['id' => 7, 'scope' => 'page', 'target_url' => 'https://wordpress.example/about/'])]),
    array_merge($singleScan, ['data' => scan_item(['id' => 6, 'status' => 'unexpected', 'scope' => 'page', 'target_url' => 'https://wordpress.example/about/'])]),
] as $invalidScan) {
    $GLOBALS['responses'][] = response(200, $invalidScan);
    expect(! ajax_response(['A11yEngine_WordPress', 'page_scan_status'])->data['success'], 'Scan responses must match the property, requested ID and known status.');
}
foreach ([
    scan_item(['id' => 6, 'scope' => 'site']),
    scan_item(['id' => 6, 'scope' => 'page', 'target_url' => 'https://wordpress.example/other/']),
] as $wrongPage) {
    $GLOBALS['responses'][] = response(200, array_merge($singleScan, ['data' => $wrongPage]));
    expect(ajax_response(['A11yEngine_WordPress', 'page_scan_status'])->status === 403, 'A scan for another page or scope must not be exposed.');
}
$GLOBALS['responses'][] = response(200, array_merge($singleScan, ['data' => scan_item(['id' => 6, 'status' => 'running', 'active' => true, 'scope' => 'page', 'target_url' => 'https://wordpress.example/about/'])]));
$running = ajax_response(['A11yEngine_WordPress', 'page_scan_status']);
expect($running->data['success'] && $running->data['data']['status'] === 'running' && $running->data['data']['result'] === null, 'Running scans must not replace the previous results.');
$GLOBALS['responses'][] = response(200, $singleScan);
$GLOBALS['responses'][] = response(200, payload([$issues[0]]));
$completed = ajax_response(['A11yEngine_WordPress', 'page_scan_status']);
expect($completed->data['success'] && $completed->data['data']['status'] === 'completed' && count($completed->data['data']['result']['data']['data']) === 1 && strpos($completed->data['data']['result']['data']['data'][0]['previewUrl'], 'a11ye_nonce=') !== false, 'Completed scans must refresh page issues and decorate preview links.');
expect(strpos(json_encode($completed->data), 'secret') === false, 'Page scan results must not expose the API key.');
$GLOBALS['responses'][] = response(200, $singleScan);
$GLOBALS['responses'][] = new WP_Error('timeout', 'private transport details');
$stale = ajax_response(['A11yEngine_WordPress', 'page_scan_status']);
expect($stale->data['success'] && $stale->data['data']['result'] === null && $stale->data['data']['refreshError'] !== null && strpos(json_encode($stale->data), 'private transport details') === false, 'A failed forced refresh must not present cached issues as fresh or leak transport details.');
$GLOBALS['responses'][] = response(200, $singleScan);
$GLOBALS['responses'][] = response(200, payload([$issues[3]]));
$mismatchedRefresh = ajax_response(['A11yEngine_WordPress', 'page_scan_status']);
expect($mismatchedRefresh->data['success'] && $mismatchedRefresh->data['data']['status'] === 'completed' && $mismatchedRefresh->data['data']['result'] === null && $mismatchedRefresh->data['data']['refreshError'] !== null, 'A completed scan must report a mismatched issue response as a refresh failure without exposing it.');
$before = count($GLOBALS['requests']);
$_POST['_wpnonce'] = wp_create_nonce('a11yengine_page_scan_43');
expect(ajax_response(['A11yEngine_WordPress', 'page_scan'])->status === 403 && count($GLOBALS['requests']) === $before, 'A rescan nonce is bound to one page.');
expect($pageData['statusAction']['nonce'] === wp_create_nonce('a11yengine_issue_status') && ! isset($editorData['statusAction']), 'Only administrators receive the status action.');
$_POST = ['issue_id' => '101', 'status' => 'resolved', '_wpnonce' => wp_create_nonce('a11yengine_issue_status')];
$GLOBALS['denied_caps'] = ['manage_options'];
expect(ajax_response(['A11yEngine_WordPress', 'issue_status'])->status === 403 && count($GLOBALS['requests']) === $before, 'Status changes require administrator access.');
$GLOBALS['denied_caps'] = [];
$_POST['status'] = 'deleted';
expect(ajax_response(['A11yEngine_WordPress', 'issue_status'])->status === 400 && count($GLOBALS['requests']) === $before, 'Unknown statuses never reach the API.');
$_POST['status'] = 'resolved';
$statusBody = ['property' => ['id' => 7, 'slug' => 'example'], 'issue' => ['id' => 101, 'status' => 'resolved'], 'generated_at' => 'now'];
$GLOBALS['responses'][] = response(200, $statusBody);
$beforeChange = get_option(A11yEngine_WordPress::GENERATION);
$changed = ajax_response(['A11yEngine_WordPress', 'issue_status']);
$last = end($GLOBALS['requests']);
expect($changed->data['success'] && substr($last[0], -strlen('/example/issues/101/status')) === '/example/issues/101/status' && json_decode($last[1]['body'], true) === ['status' => 'resolved'], 'Status changes must post only the new status for that issue.');
expect(get_option(A11yEngine_WordPress::GENERATION) === $beforeChange + 1, 'A status change must invalidate cached issue lists.');
$GLOBALS['responses'][] = response(200, array_merge($statusBody, ['issue' => ['id' => 101, 'status' => 'open']]));
expect(! ajax_response(['A11yEngine_WordPress', 'issue_status'])->data['success'], 'An unconfirmed status must not be reported as saved.');
$before = count($GLOBALS['requests']);
$GLOBALS['denied_caps'] = [];
$_POST = [];
// Later checks rely on reads cached before the rescan invalidated them.
$GLOBALS['options'][A11yEngine_WordPress::GENERATION] = $generation;
$before = count($GLOBALS['requests']);
$hosts = screen_html(function () {
    A11yEngine_WordPress::page_column('a11yengine', 42);
    A11yEngine_WordPress::page_column('a11yengine', 43);
});
expect(count($GLOBALS['requests']) === $before && strpos($hosts, 'id="a11ye-column-43"') !== false, 'Column rows must wait for one batched count request.');
$GLOBALS['responses'][] = response(200, ['property' => ['id' => 7, 'slug' => 'example'], 'data' => [count_item('https://wordpress.example/about/', 2), count_item('https://wordpress.example/contact/')], 'generated_at' => 'now']);
$GLOBALS['responses'][] = response(200, ['data' => [['id' => 7, 'name' => 'Example', 'slug' => 'example', 'base_url' => 'https://production.example'], ['id' => 8, 'name' => 'Another', 'slug' => 'another', 'base_url' => 'https://wordpress.example/']], 'generated_at' => 'now']);
$html = screen_html(['A11yEngine_WordPress', 'render_column_data']);
$counted = $GLOBALS['requests'][$before];
expect($counted[1]['method'] === 'POST' && json_decode($counted[1]['body'], true)['urls'] === ['https://wordpress.example/about/', 'https://wordpress.example/contact/'], 'All rows must share one permalink count request.');
$matched = view_data($html, 'a11ye-column-42');
expect($matched['total'] === 2 && strpos($matched['message'], '2 active issues: 2 high') !== false && strpos($matched['message'], 'Edited since the last scan') !== false && $matched['editorUrl'] === get_edit_post_link(42, 'raw').'#a11yengine-page', 'Matched pages must show counts, staleness and an unencoded editor link.');
$unmatched = view_data($html, 'a11ye-column-43');
expect($unmatched['total'] === 0 && strpos($unmatched['message'], 'coverage unknown') !== false && stripos($html, 'passed') === false, 'An unmatched page must not be reported as passed.');
expect(strpos($unmatched['message'], 'property address differs') !== false, 'A property for another host must be explained rather than silently showing no issues.');

$link = ['id' => 101, 'rule_key' => 'image-alt', 'page_url' => 'https://wordpress.example/about/', 'severity' => 'high', 'status' => 'open'];
$priority = ['rank' => 1, 'title' => 'Add names', 'rule_key' => null, 'severity' => null, 'effort' => null, 'quick_win' => true, 'user_impact' => null, 'compliance_importance' => null, 'rationale' => null, 'issue' => $link, 'active_page_count' => 2, 'pages' => ['https://wordpress.example/about/', 'https://evil.example/about/']];
$GLOBALS['responses'][] = response(200, report_payload(['generated_at' => null, 'issues_analyzed' => 1, 'items' => [$priority], 'truncated' => false]));
$prioritiesData = view_data(screen_html(['A11yEngine_WordPress', 'priorities_screen']), 'a11ye-priorities');
$priorities = $prioritiesData['result']['data']['report']['items'][0];
expect($prioritiesData['forms']['refresh'] === wp_create_nonce('a11yengine_refresh') && $prioritiesData['propertySelected'], 'Report screens must receive the shared header action data.');
expect($priorities['issue']['editUrl'] === $matched['editorUrl'] && $priorities['pages'][0]['editUrl'] === $matched['editorUrl'] && $priorities['pages'][1]['editUrl'] === null, 'Only exact WordPress URLs may receive editor links.');
unset($priority['quick_win']);
$GLOBALS['responses'][] = response(200, report_payload(['generated_at' => null, 'issues_analyzed' => 1, 'items' => [$priority], 'truncated' => false]));
expect(is_wp_error(A11yEngine_WordPress::read('risk-priorities', true)['error']), 'Malformed report items must be rejected.');
$GLOBALS['responses'][] = response(200, report_payload(null));
$_clusters = view_data(screen_html(['A11yEngine_WordPress', 'clusters_screen']), 'a11ye-clusters');
expect($_clusters['result']['data']['report'] === null && isset($_clusters['forms']['scan'], $_clusters['logoUrl']), 'Cluster screens must preserve honest empty states and receive shared header action data.');

$savedTransients = $GLOBALS['transients'];
$savedConnection = $GLOBALS['options'][A11yEngine_WordPress::OPTION];
$GLOBALS['options'][A11yEngine_WordPress::OPTION]['key'] = 'cluster-chart-fixture-key';
$GLOBALS['transients'] = [];
$cluster = ['name' => 'Shared gallery', 'suspected_component' => null, 'recommended_fix' => null, 'severity' => 'critical', 'priority' => 'high', 'wcag_criteria' => [], 'notes' => null, 'active_issue_count' => 2, 'resolved_issue_count' => 0, 'missing_issue_count' => 0, 'active_page_count' => 1, 'issues' => [], 'issues_truncated' => true];
$GLOBALS['responses'][] = response(200, report_payload(['generated_at' => null, 'issues_analyzed' => 999, 'items' => [$cluster], 'truncated' => false]));
$GLOBALS['responses'][] = response(200, ['property' => ['id' => 7, 'slug' => 'example'], 'risk_score' => null, 'snapshot_date' => null, 'issue_counts' => ['critical' => 2, 'high' => 8, 'medium' => 0, 'low' => 0, 'total' => 10], 'generated_at' => 'now']);
$before = count($GLOBALS['requests']);
$clusterHtml = screen_html(['A11yEngine_WordPress', 'clusters_screen']);
$clusterData = view_data($clusterHtml, 'a11ye-clusters');
expect($clusterData['risk']['data']['issue_counts']['total'] === 10 && $clusterData['result']['data']['report']['issues_analyzed'] === 999, 'Cluster charts receive the current property total separately from the historical analysis total.');
expect(strpos($GLOBALS['requests'][$before + 1][0], '/risk-summary') !== false && strpos($clusterHtml, 'cluster-chart-fixture-key') === false, 'Cluster totals use the existing private risk-summary read without exposing the key.');
$GLOBALS['transients'] = $savedTransients;
$GLOBALS['options'][A11yEngine_WordPress::OPTION] = $savedConnection;

$_GET = ['a11ye_search' => 'alt text', 'severity' => 'high', 'status' => 'nope', 'paged' => '2'];
$listed = payload([$issues[1]]);
$listed['meta'] = ['page' => 2, 'per_page' => 20, 'total' => 45, 'last_page' => 3];
$GLOBALS['responses'][] = response(200, $listed);
$issuesData = view_data(screen_html(['A11yEngine_WordPress', 'issues_screen']), 'a11ye-issues');
expect(strpos(end($GLOBALS['requests'])[0], '/issue-list?page=2&per_page=20&search=alt%20text&severity=high') !== false && strpos(end($GLOBALS['requests'])[0], 'status=') === false, 'Issue filters must be validated and sent to the server.');
expect(strpos($issuesData['prevUrl'], 'paged=1') !== false && strpos($issuesData['nextUrl'], 'a11ye_search=alt%20text&severity=high&paged=3') !== false, 'Pagination links must preserve filters.');
expect($issuesData['forms']['refresh'] === wp_create_nonce('a11yengine_refresh') && $issuesData['formQuery'] === ['a11ye_search' => 'alt text', 'severity' => 'high', 'paged' => '2'], 'Issue refresh must receive normalized filters and pagination without invalid values.');
$_GET = [];

class TestAdminBar
{
    public $nodes = [];

    public function add_node($node)
    {
        $this->nodes[] = $node;
    }
}
$bar = new TestAdminBar;
A11yEngine_WordPress::frontend_issues_toolbar($bar);
expect(count($bar->nodes) === 1 && strpos($bar->nodes[0]['href'], 'a11ye_page_issues=') !== false, 'Editors need a nonce-protected frontend toolbar link.');
expect(strpos($bar->nodes[0]['title'], 'A11yengine') !== false && strpos($bar->nodes[0]['title'], 'favicon.svg') !== false, 'The toolbar uses the plugin name and navigation icon.');
$GLOBALS['edit_allowed'] = false;
$bar = new TestAdminBar;
A11yEngine_WordPress::frontend_issues_toolbar($bar);
expect(count($bar->nodes) === 0, 'Users unable to edit the page must not see the toolbar link.');
$GLOBALS['edit_allowed'] = true;
$GLOBALS['post_status'] = 'draft';
A11yEngine_WordPress::frontend_issues_toolbar($bar);
expect(count($bar->nodes) === 0, 'Unpublished pages must not expose the toolbar link.');
unset($GLOBALS['post_status']);
$GLOBALS['is_admin'] = true;
A11yEngine_WordPress::frontend_issues_toolbar($bar);
expect(count($bar->nodes) === 0, 'The frontend toolbar link must not appear in the admin.');
unset($GLOBALS['is_admin']);

$before = count($GLOBALS['requests']);
A11yEngine_WordPress::prepare_frontend_launcher();
$launcher = screen_html(['A11yEngine_WordPress', 'render_frontend_launcher']);
$launcherData = view_data($launcher, 'a11ye-frontend-launcher');
expect($launcherData['position'] === 'right' && $launcherData['nonce'] === wp_create_nonce('a11yengine_page_issues_42'), 'The launcher defaults to bottom right and uses a page-bound nonce.');
expect($launcherData['logoUrl'] === plugin_dir_url(A11YENGINE_WORDPRESS_FILE).'launcher-favicon.svg' && is_file(dirname(A11YENGINE_WORDPRESS_FILE).'/launcher-favicon.svg'), 'The launcher must use the bundled application favicon.');
expect(! isset($launcherData['issues']) && ! isset($launcherData['counts']) && ! isset($launcherData['statusAction']) && strpos($launcher, 'secret') === false && count($GLOBALS['requests']) === $before, 'The ordinary page bootstrap must not fetch or expose private issue data.');
$hookCount = count($GLOBALS['hooks']);
$GLOBALS['edit_allowed'] = false;
A11yEngine_WordPress::prepare_frontend_launcher();
expect(count($GLOBALS['hooks']) === $hookCount, 'Users unable to edit the page must not receive the floating launcher.');
$GLOBALS['edit_allowed'] = true;

$_GET = ['a11ye_page_issues' => wp_create_nonce('a11yengine_page_issues_42'), 'a11ye_issue_page' => '2'];
$before = count($GLOBALS['requests']);
$GLOBALS['edit_allowed'] = false;
try {
    A11yEngine_WordPress::prepare_frontend_issues();
    throw new Exception('Missing frontend page capability check');
} catch (Denied $e) {
    expect(count($GLOBALS['requests']) === $before, 'Unauthorized frontend requests must not fetch issues.');
}
$GLOBALS['edit_allowed'] = true;
$_GET['a11ye_page_issues'] = 'wrong';
try {
    A11yEngine_WordPress::prepare_frontend_issues();
    throw new Exception('Missing frontend page nonce check');
} catch (Denied $e) {
    expect(count($GLOBALS['requests']) === $before, 'Invalid frontend nonces must not fetch issues.');
}
$_GET['a11ye_page_issues'] = wp_create_nonce('a11yengine_page_issues_42');
$_GET['a11ye_issue_page'] = '0';
try {
    A11yEngine_WordPress::prepare_frontend_issues();
    throw new Exception('Missing frontend page number check');
} catch (Denied $e) {
    expect(count($GLOBALS['requests']) === $before, 'Invalid page numbers must not fetch issues.');
}
$_GET['a11ye_issue_page'] = '2';
$GLOBALS['post_status'] = 'draft';
try {
    A11yEngine_WordPress::prepare_frontend_issues();
    throw new Exception('Missing frontend published page check');
} catch (Denied $e) {
    expect(count($GLOBALS['requests']) === $before, 'Unpublished pages must not fetch issues.');
}
unset($GLOBALS['post_status']);
$generationBeforeFrontend = get_option(A11yEngine_WordPress::GENERATION, 0);
update_option(A11yEngine_WordPress::GENERATION, $generationBeforeFrontend + 1);
$pageIssues = payload([$issues[0]]);
$pageIssues['meta'] = ['page' => 2, 'per_page' => 50, 'total' => 101, 'last_page' => 3];
$GLOBALS['responses'][] = response(200, $pageIssues);
$GLOBALS['responses'][] = response(200, ['property' => ['id' => 7, 'slug' => 'example'], 'data' => [count_item('https://wordpress.example/about/', 101)], 'generated_at' => 'now']);
A11yEngine_WordPress::prepare_frontend_issues();
expect(strpos($GLOBALS['requests'][$before][0], 'issue-list?page=2&per_page=50&page_url=https%3A%2F%2Fwordpress.example%2Fabout%2F') !== false, 'Frontend issues must be scoped and paginated by permalink.');
expect(strpos($GLOBALS['requests'][$before + 1][0], '/page-counts') !== false, 'Frontend totals must include all matching issues.');
$hookCount = count($GLOBALS['hooks']);
A11yEngine_WordPress::prepare_frontend_launcher();
expect(count($GLOBALS['hooks']) === $hookCount + 1, 'The private fallback URL must also register the floating launcher.');
$frontend = screen_html(['A11yEngine_WordPress', 'render_frontend_launcher']);
$frontendData = view_data($frontend, 'a11ye-frontend-launcher')['initialIssues'];
expect($frontendData['counts']['data']['data'][0]['counts']['high'] === 101 && strpos($frontendData['nextUrl'], 'a11ye_issue_page=3') !== false && strpos($frontendData['previousUrl'], 'a11ye_issue_page=1') !== false, 'Frontend must include severity counts and both pagination links.');
expect(strpos($frontend, 'secret') === false && ! isset($frontendData['statusAction']) && ! empty($GLOBALS['no_cache']), 'Frontend issue data must remain private and read-only.');
$_GET = [];

$_POST = ['post_id' => '42', '_wpnonce' => wp_create_nonce('a11yengine_page_issues_42'), 'page' => '2'];
$before = count($GLOBALS['requests']);
$GLOBALS['edit_allowed'] = false;
expect(ajax_response(['A11yEngine_WordPress', 'frontend_issues_ajax'])->status === 403, 'Frontend AJAX requires page edit permission.');
$GLOBALS['edit_allowed'] = true;
$_POST['_wpnonce'] = wp_create_nonce('a11yengine_page_issues_43');
expect(ajax_response(['A11yEngine_WordPress', 'frontend_issues_ajax'])->status === 403, 'Frontend AJAX requires a nonce bound to this page.');
$_POST['_wpnonce'] = wp_create_nonce('a11yengine_page_issues_42');
$GLOBALS['post_status'] = 'draft';
expect(ajax_response(['A11yEngine_WordPress', 'frontend_issues_ajax'])->status === 400, 'Frontend AJAX rejects unpublished pages.');
unset($GLOBALS['post_status']);
$GLOBALS['post_type'] = 'attachment';
expect(ajax_response(['A11yEngine_WordPress', 'frontend_issues_ajax'])->status === 400, 'Frontend AJAX rejects unsupported post types.');
unset($GLOBALS['post_type']);
$_POST['page'] = '0';
expect(ajax_response(['A11yEngine_WordPress', 'frontend_issues_ajax'])->status === 400, 'Frontend AJAX rejects invalid pagination.');
expect(count($GLOBALS['requests']) === $before, 'Rejected frontend AJAX requests must not fetch private data.');
$_POST['page'] = '2';
$ajaxIssues = ajax_response(['A11yEngine_WordPress', 'frontend_issues_ajax']);
expect($ajaxIssues->data['success'] && $ajaxIssues->data['data']['issues']['data']['meta']['page'] === 2 && ! empty($GLOBALS['no_cache']), 'Authorized frontend AJAX returns private page-scoped issues.');
expect($ajaxIssues->data['data']['counts']['data']['data'][0]['counts']['high'] === 101, 'Frontend AJAX returns the page severity totals.');
update_option(A11yEngine_WordPress::GENERATION, $generationBeforeFrontend);

$_GET = ['a11ye_issue' => '101', 'a11ye_nonce' => wp_create_nonce('a11yengine_preview_42_101')];
$GLOBALS['allowed'] = false;
$before = count($GLOBALS['requests']);
try {
    A11yEngine_WordPress::prepare_preview();
    throw new Exception('Missing preview capability check');
} catch (Denied $e) {
    expect($e->getMessage() === 'capability', 'Preview capability must be checked.');
}
expect(count($GLOBALS['requests']) === $before, 'Unauthorized previews must not fetch findings.');
$GLOBALS['allowed'] = true;
$GLOBALS['edit_allowed'] = false;
try {
    A11yEngine_WordPress::prepare_preview();
    throw new Exception('Missing post capability check');
} catch (Denied $e) {
    expect($e->getMessage() === 'capability', 'Preview requires permission to edit the page.');
}
expect(count($GLOBALS['requests']) === $before, 'Users unable to edit the page must not fetch findings.');
$GLOBALS['edit_allowed'] = true;
$_GET['a11ye_nonce'] = 'wrong';
try {
    A11yEngine_WordPress::prepare_preview();
    throw new Exception('Missing preview nonce check');
} catch (Denied $e) {
    expect($e->getMessage() === 'capability', 'Preview nonce must be checked.');
}
expect(count($GLOBALS['requests']) === $before, 'Invalid nonces must not fetch findings.');
$_GET['a11ye_nonce'] = wp_create_nonce('a11yengine_preview_42_101');
$finding_payload = [
    'property' => ['id' => 7, 'slug' => 'example'],
    'issue_id' => 101,
    'page_url' => 'https://wordpress.example/about/',
    'scan' => ['id' => 12, 'completed_at' => '2026-11-14T16:00:00Z', 'is_journey' => false],
    'data' => [['id' => 33, 'element_identifier' => '#example', 'message' => '<script>alert(1)</script>', 'detected_at' => '2026-11-14T15:59:00Z', 'journey_step_key' => null, 'journey_step_label' => null]],
    'truncated' => false,
    'generated_at' => '2026-11-14T16:00:00Z',
];
$GLOBALS['options'][A11yEngine_WordPress::WEBMCP_OPTION] = '1';
$_POST = ['post_id' => '42', '_wpnonce' => wp_create_nonce('a11yengine_webmcp_read_42'), 'kind' => 'findings', 'issue_id' => '101'];
$extraFields = $finding_payload;
$extraFields['scan']['extra'] = 'private';
$extraFields['data'][0]['extra'] = 'private';
$GLOBALS['responses'][] = response(200, $extraFields);
$webFindings = ajax_response(['A11yEngine_WordPress', 'webmcp_read']);
expect($webFindings->data['success'] && $webFindings->data['data']['data'][0]['element_identifier'] === '#example', 'WebMCP returns recorded finding locations for this page.');
expect(strpos(json_encode($webFindings->data), 'private') === false, 'WebMCP excludes unexpected finding and scan fields.');
$GLOBALS['responses'][] = response(200, ['unexpected' => 'data']);
expect(ajax_response(['A11yEngine_WordPress', 'webmcp_read'])->status === 400, 'Malformed findings must produce an error.');
$wrongPage = $finding_payload;
$wrongPage['page_url'] = 'https://other.example/about/';
$GLOBALS['responses'][] = response(200, $wrongPage);
expect(ajax_response(['A11yEngine_WordPress', 'webmcp_read'])->status === 403, 'WebMCP rejects findings for other pages.');
unset($GLOBALS['options'][A11yEngine_WordPress::WEBMCP_OPTION]);
$GLOBALS['responses'][] = response(200, $finding_payload);
A11yEngine_WordPress::prepare_preview();
$last = end($GLOBALS['requests']);
expect($last[0] === 'https://api.example/api/wordpress/properties/example/issues/101/findings', 'Preview must use the scoped findings endpoint.');
expect(end($GLOBALS['enqueued_styles'])[1] === 'https://wordpress.example/wp-content/plugins/a11yengine-wordpress/css/preview.css', 'Preview must enqueue the relocated stylesheet.');
expect(end($GLOBALS['enqueued_scripts'])[1] === 'https://wordpress.example/wp-content/plugins/a11yengine-wordpress/js/ui.js', 'Preview must enqueue the React bundle.');
expect(! empty($GLOBALS['no_cache']) && defined('DONOTCACHEPAGE') && DONOTCACHEPAGE, 'Preview must request private, non-cached delivery.');
ob_start();
A11yEngine_WordPress::render_preview();
$preview = ob_get_clean();
expect(strpos($preview, '<script>alert') === false && strpos($preview, '\\u003Cscript\\u003E') !== false, 'Finding messages must be safely encoded.');
$previewData = view_data($preview, 'a11ye-preview');
expect($previewData['preview']['data'][0]['element_identifier'] === '#example' && strpos($preview, 'secret') === false, 'Preview must provide a selector without exposing the API key.');
expect($previewData['issueId'] === 101 && $previewData['postId'] === 42 && $previewData['rescan']['nonce'] === wp_create_nonce('a11yengine_page_scan_42'), 'Preview supplies the existing page-scoped rescan nonce to authorized editors.');
$GLOBALS['denied_caps'] = ['edit_others_posts'];
ob_start();
A11yEngine_WordPress::render_preview();
$restrictedPreview = view_data(ob_get_clean(), 'a11ye-preview');
expect($restrictedPreview['rescan'] === null, 'Preview must not offer a rescan to users without permission to edit others\' posts.');
$GLOBALS['denied_caps'] = [];
$finding_payload['page_url'] = 'https://other.example/about/';
$GLOBALS['responses'][] = response(200, $finding_payload);
A11yEngine_WordPress::prepare_preview();
ob_start();
A11yEngine_WordPress::render_preview();
$preview = ob_get_clean();
expect(strpos($preview, 'does not match this page') !== false && strpos($preview, 'data-selector') === false, 'Findings from another page must not be highlighted.');
$finding_payload['page_url'] = 'https://wordpress.example/about/';
$finding_payload['scan']['is_journey'] = true;
$GLOBALS['responses'][] = response(200, $finding_payload);
A11yEngine_WordPress::prepare_preview();
ob_start();
A11yEngine_WordPress::render_preview();
$preview = ob_get_clean();
expect(view_data($preview, 'a11ye-preview')['preview']['scan']['is_journey'] === true, 'Journey findings must be marked for the React view to disable highlighting.');
$finding_payload['scan']['is_journey'] = false;
$finding_payload['issue_id'] = 999;
$GLOBALS['responses'][] = response(200, $finding_payload);
A11yEngine_WordPress::prepare_preview();
ob_start();
A11yEngine_WordPress::render_preview();
$preview = ob_get_clean();
expect(strpos($preview, 'invalid or unexpected response') !== false && strpos($preview, 'data-selector') === false, 'Mismatched issue responses must be rejected.');
$finding_payload['issue_id'] = 101;
$finding_payload['data'][0]['detected_at'] = ['invalid'];
$GLOBALS['responses'][] = response(200, $finding_payload);
A11yEngine_WordPress::prepare_preview();
ob_start();
A11yEngine_WordPress::render_preview();
$preview = ob_get_clean();
expect(strpos($preview, 'invalid or unexpected response') !== false && strpos($preview, 'data-selector') === false, 'Malformed finding metadata must be rejected.');
$_GET = [];

$GLOBALS['responses'][] = response(401, []);
$stale = A11yEngine_WordPress::read('issue-list?per_page=50', true);
expect(! is_wp_error($stale) && is_wp_error($stale['error']) && count($stale['data']['data']) === 5, 'Authentication errors must retain and label stale cached data.');
expect((bool) array_filter($GLOBALS['transients'], function ($value) {
    return is_array($value) && ! empty($value['refresh_failed']);
}), 'A failed forced refresh must persist the stale marker across redirects.');
$GLOBALS['responses'][] = response(200, '{bad json');
$malformed = A11yEngine_WordPress::read('issue-list?per_page=50', true);
expect(is_wp_error($malformed['error']), 'Invalid JSON must be an explicit error.');
$GLOBALS['responses'][] = response(200, ['property' => 'invalid', 'data' => [], 'generated_at' => 'now']);
$malformed = A11yEngine_WordPress::read('issue-list?per_page=50', true);
expect(is_wp_error($malformed['error']), 'Invalid response shape must be an explicit error.');
$GLOBALS['responses'][] = response(200, payload(array_fill(0, 51, issue('https://wordpress.example/about/'))));
expect(is_wp_error(A11yEngine_WordPress::read('issue-list?per_page=50', true)['error']), 'A response exceeding the documented cap must be rejected.');
foreach ([403, 404, 500] as $status) {
    $GLOBALS['responses'][] = response($status, []);
    expect(is_wp_error(A11yEngine_WordPress::read('issue-list?per_page=50', true)['error']), 'HTTP '.$status.' must be surfaced, not replaced with an empty list.');
}
$GLOBALS['responses'][] = new WP_Error('timeout', 'secret transport details');
$timeout = A11yEngine_WordPress::read('issue-list?per_page=50', true);
expect(is_wp_error($timeout['error']) && strpos($timeout['error']->get_error_message(), 'secret') === false, 'A timeout must be explicit without leaking transport details.');

$GLOBALS['responses'][] = response(200, ['property' => ['id' => 7, 'slug' => 'example'], 'risk_score' => null, 'snapshot_date' => null, 'issue_counts' => ['critical' => 0, 'high' => 0, 'medium' => 0, 'low' => 0, 'total' => 0], 'generated_at' => 'now']);
$risk = A11yEngine_WordPress::read('risk-summary');
expect($risk['data']['risk_score'] === null, 'A missing snapshot must not become zero risk.');
$GLOBALS['responses'][] = response(429, [], ['retry-after' => '120']);
A11yEngine_WordPress::read('risk-summary', true);
$before = count($GLOBALS['requests']);
$backoff = A11yEngine_WordPress::read('issue-list?per_page=50', true);
expect(count($GLOBALS['requests']) === $before && is_wp_error($backoff['error']), '429 must back off across resources.');

// Remove the simulated backoff before testing an explicitly requested scan.
foreach ($GLOBALS['transients'] as $key => $value) {
    if ($value === true) {
        unset($GLOBALS['transients'][$key]);
    }
}
$_POST = ['confirm_scan' => '1'];
$GLOBALS['allowed'] = false;
try {
    A11yEngine_WordPress::scan();
    throw new Exception('Missing capability check');
} catch (Denied $e) {
    expect($e->getMessage() === 'capability', 'Capability must be checked.');
}
$GLOBALS['allowed'] = true;
$GLOBALS['nonce_ok'] = false;
try {
    A11yEngine_WordPress::scan();
    throw new Exception('Missing nonce check');
} catch (Denied $e) {
    expect($e->getMessage() === 'nonce', 'Nonce must be checked.');
}
$GLOBALS['nonce_ok'] = true;
$GLOBALS['responses'][] = response(201, ['scan_id' => 99, 'property' => ['id' => 7, 'slug' => 'example'], 'status' => 'pending']);
redirected(['A11yEngine_WordPress', 'scan']);
$last = end($GLOBALS['requests']);
expect($last[0] === 'https://api.example/api/wordpress/properties/example/scans' && $last[1]['method'] === 'POST' && $last[1]['body'] === '{}', 'Scan must use the documented endpoint and empty JSON body.');
expect(strpos(notice()['message'], 'queued (pending)') !== false && strpos(notice()['message'], 'Completion') !== false, 'Scan acceptance must be described as queued, not completed.');
$before = count($GLOBALS['requests']);
redirected(['A11yEngine_WordPress', 'scan']);
expect(count($GLOBALS['requests']) === $before && notice()['error'], 'Rapid repeated scan requests must not send another POST.');
foreach (array_keys($GLOBALS['options']) as $key) {
    if (strpos($key, 'a11ye_scan_') === 0) {
        unset($GLOBALS['options'][$key]);
    }
}
$GLOBALS['responses'][] = new WP_Error('timeout', 'timeout');
$before = count($GLOBALS['requests']);
redirected(['A11yEngine_WordPress', 'scan']);
expect(count($GLOBALS['requests']) === $before + 1 && notice()['error'] && strpos(notice()['message'], 'may nevertheless have been queued') !== false, 'An ambiguous scan failure must not retry or claim it was not queued.');

$_POST = ['origin' => 'https://other.example', 'api_key' => ''];
redirected(['A11yEngine_WordPress', 'save_connection']);
expect(notice()['error'] && $GLOBALS['options'][A11yEngine_WordPress::OPTION]['origin'] === 'https://api.example', 'Changing deployment must not silently forward the old key.');

$_POST = ['property_id' => '999'];
redirected(['A11yEngine_WordPress', 'save_property']);
expect(notice()['error'] && $GLOBALS['options'][A11yEngine_WordPress::OPTION]['property_id'] === '7', 'An unlisted property cannot be selected.');
$_POST = ['property_id' => '8'];
redirected(['A11yEngine_WordPress', 'save_property']);
expect(! notice()['error'] && $GLOBALS['options'][A11yEngine_WordPress::OPTION]['property_slug'] === 'another', 'Explicit selection must persist both the listed ID and slug.');
$GLOBALS['responses'][] = response(404, []);
$missing = A11yEngine_WordPress::read('issue-list?per_page=50');
expect(is_wp_error($missing) && strpos($missing->get_error_message(), 'not available') !== false, 'A missing property without cache must not become an empty list.');

foreach (['save_connection' => 'connection', 'save_property' => 'property', 'refresh' => 'refresh', 'scan' => 'scan', 'save_webmcp' => 'webmcp', 'save_frontend_position' => 'placement'] as $method => $action) {
    $_POST = ['_wpnonce' => wp_create_nonce('a11yengine_'.$action)];
    $before = count($GLOBALS['requests']);
    $original = $GLOBALS['options'];
    $GLOBALS['allowed'] = false;
    $denied = ajax_response(['A11yEngine_WordPress', $method]);
    $GLOBALS['allowed'] = true;
    expect($denied->status === 403 && ! $denied->data['success'], 'AJAX actions require administrator permission.');
    $_POST['_wpnonce'] = wp_create_nonce('a11yengine_other');
    $expired = ajax_response(['A11yEngine_WordPress', $method]);
    expect($expired->status === 403 && strpos($expired->data['data']['message'], 'session has expired') !== false, 'AJAX actions require their own valid nonce.');
    expect($GLOBALS['options'] === $original && count($GLOBALS['requests']) === $before, 'Rejected AJAX actions must not change configuration or call the API.');
}

$GLOBALS['options'][A11yEngine_WordPress::OPTION] = [];
$_POST = ['enabled' => '1', '_wpnonce' => wp_create_nonce('a11yengine_webmcp')];
$enabled = ajax_response(['A11yEngine_WordPress', 'save_webmcp']);
expect($enabled->data['success'] && $enabled->data['data']['webmcpEnabled'] === true, 'An administrator can enable WebMCP independently of the connection.');
$_POST = ['_wpnonce' => wp_create_nonce('a11yengine_webmcp')];
$disabled = ajax_response(['A11yEngine_WordPress', 'save_webmcp']);
expect($disabled->data['success'] && $disabled->data['data']['webmcpEnabled'] === false, 'An administrator can disable WebMCP.');

foreach (['left', 'center', 'right'] as $position) {
    $_POST = ['position' => $position, '_wpnonce' => wp_create_nonce('a11yengine_placement')];
    $saved = ajax_response(['A11yEngine_WordPress', 'save_frontend_position']);
    expect($saved->data['success'] && $saved->data['data']['frontendPosition'] === $position && $GLOBALS['options'][A11yEngine_WordPress::FRONTEND_POSITION_OPTION] === $position, 'Administrators can save each supported launcher position.');
}
$_POST['position'] = 'top';
$invalid = ajax_response(['A11yEngine_WordPress', 'save_frontend_position']);
expect($invalid->status === 400 && $GLOBALS['options'][A11yEngine_WordPress::FRONTEND_POSITION_OPTION] === 'right', 'Invalid positions must be rejected without changing the saved option.');
unset($GLOBALS['options'][A11yEngine_WordPress::FRONTEND_POSITION_OPTION]);

$GLOBALS['options'][A11yEngine_WordPress::OPTION] = [];
foreach (array_keys($GLOBALS['options']) as $key) {
    if (strpos($key, 'a11ye_scan_') === 0) {
        unset($GLOBALS['options'][$key]);
    }
}
$_POST = ['origin' => 'https://api.example', 'api_key' => 'ajax-test-key', '_wpnonce' => wp_create_nonce('a11yengine_connection')];
$GLOBALS['responses'][] = response(200, ['data' => [['id' => 7, 'slug' => 'example', 'name' => 'Example', 'base_url' => 'https://wordpress.example/']], 'generated_at' => 'now']);
$saved = ajax_response(['A11yEngine_WordPress', 'save_connection']);
expect($saved->status === 200 && $saved->data['success'] && $saved->data['data']['connection']['hasKey'], 'AJAX must save a connection and return updated React data without redirecting.');
expect(strpos(json_encode($saved->data), 'ajax-test-key') === false && ! isset($saved->data['data']['connection']['key']), 'AJAX must never return the stored API key.');
expect($saved->data['data']['ajaxUrl'] === admin_url('admin-ajax.php') && $saved->data['data']['forms']['scan'] === wp_create_nonce('a11yengine_scan'), 'AJAX must return the WordPress endpoint and current action nonces.');

$_POST = ['property_id' => '7', '_wpnonce' => wp_create_nonce('a11yengine_property')];
$GLOBALS['responses'][] = response(200, ['data' => [['id' => 7, 'slug' => 'example', 'name' => 'Example', 'base_url' => 'https://wordpress.example/']], 'generated_at' => 'now']);
$GLOBALS['responses'][] = response(200, payload([]));
$selected = ajax_response(['A11yEngine_WordPress', 'save_property']);
expect($selected->data['success'] && $selected->data['data']['view'] === 'settings' && $selected->data['data']['connection']['propertyId'] === '7', 'AJAX property selection must return updated Settings data.');

$_POST = ['_wpnonce' => wp_create_nonce('a11yengine_refresh')];
$generation = (int) get_option(A11yEngine_WordPress::GENERATION, 0);
$GLOBALS['responses'][] = response(200, ['data' => [['id' => 7, 'slug' => 'example', 'name' => 'Example', 'base_url' => 'https://wordpress.example/']], 'generated_at' => 'now']);
$GLOBALS['responses'][] = response(200, ['property' => ['id' => 7, 'slug' => 'example'], 'risk_score' => 10, 'snapshot_date' => 'now', 'issue_counts' => ['critical' => 0, 'high' => 0, 'medium' => 0, 'low' => 0, 'total' => 0], 'generated_at' => 'now']);
$GLOBALS['responses'][] = response(200, scans_payload([]));
for ($i = 0; $i < 3; $i++) {
    $GLOBALS['responses'][] = response(200, report_payload(null));
}
$refreshed = ajax_response(['A11yEngine_WordPress', 'refresh']);
expect($refreshed->data['success'] && $refreshed->data['data']['view'] === 'overview' && $refreshed->data['data']['risk']['data']['risk_score'] === 10, 'AJAX refresh must return the fresh Overview data.');
expect(get_option(A11yEngine_WordPress::GENERATION) === $generation + 1, 'Refresh must invalidate cached lists and reports.');

$_POST = [
    '_wpnonce' => wp_create_nonce('a11yengine_refresh'),
    'screen' => 'issues',
    'a11ye_search' => 'alt text',
    'severity' => 'high',
    'status' => '',
    'page_url' => '',
    'paged' => '2',
];
$GLOBALS['responses'][] = response(200, ['data' => [['id' => 7, 'slug' => 'example', 'name' => 'Example', 'base_url' => 'https://wordpress.example/']], 'generated_at' => 'now']);
$GLOBALS['responses'][] = response(200, ['property' => ['id' => 7, 'slug' => 'example'], 'risk_score' => 10, 'snapshot_date' => 'now', 'issue_counts' => ['critical' => 0, 'high' => 1, 'medium' => 0, 'low' => 0, 'total' => 1], 'generated_at' => 'now']);
$filteredIssues = payload([$issues[1]]);
$filteredIssues['meta'] = ['page' => 2, 'per_page' => 20, 'total' => 21, 'last_page' => 2];
$GLOBALS['responses'][] = response(200, $filteredIssues);
$issueRefresh = ajax_response(['A11yEngine_WordPress', 'refresh']);
expect($issueRefresh->data['success'] && $issueRefresh->data['data']['view'] === 'issues', 'Refresh must rebuild the screen named by the authorized request.');
expect($issueRefresh->data['data']['formQuery'] === ['a11ye_search' => 'alt text', 'severity' => 'high', 'paged' => '2'] && strpos(end($GLOBALS['requests'])[0], '/issue-list?page=2&per_page=20&search=alt%20text&severity=high') !== false, 'Refreshing Issues must retain the validated search, severity and page.');

$_POST = ['_wpnonce' => wp_create_nonce('a11yengine_generate'), 'report' => 'risk-summary', 'screen' => 'scans'];
$idle = function () {
    $GLOBALS['responses'][] = response(200, scans_payload([scan_item(['status' => 'pending', 'active' => true, 'scope' => 'page', 'target_url' => 'https://wordpress.example/about/', 'completed_at' => null])]));
    foreach (['pending', 'completed', 'completed'] as $status) {
        $GLOBALS['responses'][] = response(200, array_merge(report_payload(null), ['attempt' => ['status' => $status, 'requested_at' => null]]));
    }
};
$idle();
$before = count($GLOBALS['requests']);
$invalid = ajax_response(['A11yEngine_WordPress', 'generate_report']);
expect($invalid->status === 400 && count($GLOBALS['requests']) === $before + 4, 'Only the three analyses can be generated.');
$_POST['report'] = 'risk-priorities';
$GLOBALS['responses'][] = response(202, ['id' => 3, 'status' => 'pending', 'duplicate' => false, 'message' => 'queued']);
$idle();
$before = count($GLOBALS['requests']);
$requested = ajax_response(['A11yEngine_WordPress', 'generate_report']);
expect($requested->data['success'] && strpos($GLOBALS['requests'][$before][0], '/risk-priorities/generate') !== false && strpos($requested->data['data']['notice']['message'], 'previous report remains') !== false, 'Generation must be reported as queued.');
expect($requested->data['data']['view'] === 'scans' && $requested->data['data']['reports'][1]['attempt']['status'] === 'completed' && $requested->data['data']['scans']['data']['data'][0]['active'], 'Scans actions must return the current Scans data.');
$_POST = ['_wpnonce' => wp_create_nonce('a11yengine_status')];
$idle();
$status = ajax_response(['A11yEngine_WordPress', 'scan_status']);
expect($status->data['success'] && $status->data['data']['reports'][0]['attempt']['status'] === 'pending', 'Status polling must return fresh progress.');
$GLOBALS['responses'][] = response(200, scans_payload([scan_item(['active' => 'yes'])]));
for ($i = 0; $i < 3; $i++) {
    $GLOBALS['responses'][] = response(200, report_payload(null));
}
expect(ajax_response(['A11yEngine_WordPress', 'scan_status'])->data['data']['scans']['staleError'] !== null, 'Malformed scan history must not replace good data silently.');

$_POST = ['_wpnonce' => wp_create_nonce('a11yengine_scan')];
$before = count($GLOBALS['requests']);
$unconfirmed = ajax_response(['A11yEngine_WordPress', 'scan']);
expect($unconfirmed->status === 400 && ! $unconfirmed->data['success'] && count($GLOBALS['requests']) === $before, 'AJAX scans still require explicit confirmation.');
$_POST['confirm_scan'] = '1';
$GLOBALS['responses'][] = response(201, ['scan_id' => 102, 'property' => ['id' => 7, 'slug' => 'example'], 'status' => 'pending']);
$GLOBALS['responses'][] = response(200, scans_payload([]));
for ($i = 0; $i < 3; $i++) {
    $GLOBALS['responses'][] = response(200, report_payload(null));
}
$queued = ajax_response(['A11yEngine_WordPress', 'scan']);
expect($queued->data['success'] && strpos($queued->data['data']['notice']['message'], '102 queued (pending)') !== false, 'AJAX scans must return queued feedback, not completion.');
$before = count($GLOBALS['requests']);
$duplicate = ajax_response(['A11yEngine_WordPress', 'scan']);
expect($duplicate->status === 400 && ! $duplicate->data['success'] && count($GLOBALS['requests']) === $before, 'AJAX duplicate scans must not submit another API request.');

$localOrigin = ($argv[1] ?? 'http').'://a11yengine.local:8000';
expect(is_wp_error(A11yEngine_WordPress::origin($localOrigin)), 'Local origins must be rejected outside the local environment.');
$GLOBALS['environment_type'] = 'local';
if (! defined('A11YENGINE_LOCAL_ORIGIN')) {
    expect(is_wp_error(A11yEngine_WordPress::origin($localOrigin)), 'Local origins must require an explicit configuration constant.');
    $GLOBALS['options'][A11yEngine_WordPress::OPTION] = ['origin' => $localOrigin, 'key' => 'local-test-key', 'property_id' => '7', 'property_slug' => 'example'];
    $before = count($GLOBALS['requests']);
    expect(is_wp_error(A11yEngine_WordPress::read('issue-list?per_page=50', true)) && count($GLOBALS['requests']) === $before, 'Unconfigured local origins must never reach the HTTP client.');
    echo "All focused contract tests passed.\n";
    return;
}
// Block paths match the editor: whitespace is skipped, inner blocks are nested, other posts and templates are ignored.
$block = function ($name, $html = '<p>Text</p>', $inner = []) {
    return ['blockName' => $name, 'innerHTML' => $html, 'innerBlocks' => $inner, 'attrs' => []];
};
$paragraph = $block('core/paragraph');
$hero = $block('acf/hero', '<div></div>');
$group = $block('core/group', '<div></div>', [$paragraph, $hero]);
$GLOBALS['post_content'] = json_encode([$paragraph, $block(null, "\n\n"), $group]);
A11yEngine_WordPress::start_block_marks('');
$tagged = [A11yEngine_WordPress::tag_block($paragraph), A11yEngine_WordPress::tag_block($group), A11yEngine_WordPress::tag_block($paragraph), A11yEngine_WordPress::tag_block($hero)];
expect(array_column($tagged, 'a11yePath') === ['0', '1', '1.0', '1.1'], 'Repeated and nested blocks must receive editor positions.');
expect(A11yEngine_WordPress::mark_block('<div>Hero</div>', $tagged[3]) === '<!--a11ye-block:1.1--><div>Hero</div><!--/a11ye-block:1.1-->' && $tagged[3]['attrs'] === [], 'Rendered blocks are marked without changing their attributes.');
$GLOBALS['the_id'] = 43;
A11yEngine_WordPress::start_block_marks('');
expect(! isset(A11yEngine_WordPress::tag_block($paragraph)['a11yePath']), 'Content of other posts must not be marked.');
A11yEngine_WordPress::stop_block_marks('');
A11yEngine_WordPress::stop_block_marks('');
expect(! isset(A11yEngine_WordPress::tag_block($paragraph)['a11yePath']), 'Blocks outside the page content must not be marked.');
unset($GLOBALS['post_content'], $GLOBALS['the_id']);

$private = function ($method, $value) {
    $reflection = new ReflectionMethod('A11yEngine_WordPress', $method);
    $reflection->setAccessible(true);

    return $reflection->invoke(null, $value);
};
expect($private('divi_labels', '[et_pb_section admin_label="Hero"][et_pb_row][et_pb_text admin_label="Intro"]Hi[/et_pb_text][et_pb_text]More[/et_pb_text][/et_pb_row][/et_pb_section]') === ['et_pb_section' => ['Hero'], 'et_pb_row' => [null], 'et_pb_text' => ['Intro', null]], 'Divi labels must follow module order.');

$GLOBALS['options'][A11yEngine_WordPress::OPTION] = ['origin' => 'https://api.example', 'key' => 'diagnostics-key', 'property_id' => '7', 'property_slug' => 'example'];
expect($private('app_url', '/issues/101') === 'https://api.example/issues/101', 'App links must use the configured origin.');
$GLOBALS['responses'][] = response(200, ['data' => [['id' => 7, 'name' => 'Example', 'slug' => 'example', 'base_url' => 'https://production.example']], 'generated_at' => 'now']);
$GLOBALS['responses'][] = response(200, payload([issue('https://production.example/about/'), issue('https://wordpress.example/about/')]));
$diagnostics = view_data(screen_html(['A11yEngine_WordPress', 'settings_screen']), 'a11ye-settings')['diagnostics'];
$checks = array_column($diagnostics['checks'], 'ok', 'label');
expect($checks['Connection'] && ! $checks['Site address'] && ! $checks['Page matching'] && $diagnostics['unmatched'] === ['https://production.example/about/'], 'Diagnostics must explain unmatched URLs without rewriting hosts.');

expect(A11yEngine_WordPress::origin($localOrigin.'/') === $localOrigin, 'The explicitly configured local origin must be accepted.');
foreach ([
    'http://other.local:8000',
    'https://other.local:8000',
    'http://a11yengine.local:8001',
    (($argv[1] ?? 'http') === 'https' ? 'http' : 'https').'://a11yengine.local:8000',
    $localOrigin.'/path',
    $localOrigin.'?q=1',
    $localOrigin.'#fragment',
    str_replace('://', '://user:pass@', $localOrigin),
    'http://example.com',
    'http://127.0.0.1:8000',
] as $invalid) {
    expect(is_wp_error(A11yEngine_WordPress::origin($invalid)), 'Unapproved or malformed local origin must be rejected: '.$invalid);
}
expect(empty($GLOBALS['filters']['http_request_host_is_external']) && empty($GLOBALS['filters']['http_allowed_safe_ports']), 'Local validation must remove its scoped HTTP filters.');

$_POST = ['origin' => $localOrigin, 'api_key' => 'local-test-key'];
redirected(['A11yEngine_WordPress', 'save_connection']);
expect(! notice()['error'] && $GLOBALS['options'][A11yEngine_WordPress::OPTION]['origin'] === $localOrigin, 'Saving an approved local connection must succeed.');

$GLOBALS['options'][A11yEngine_WordPress::OPTION] = [
    'origin' => $localOrigin,
    'key' => 'local-test-key',
    'property_id' => '7',
    'property_slug' => 'example',
];
if (($argv[2] ?? '') === 'missing-local-ca') {
    $before = count($GLOBALS['requests']);
    $invalidCertificate = A11yEngine_WordPress::read('issue-list?per_page=50', true);
    expect(is_wp_error($invalidCertificate) && strpos($invalidCertificate->get_error_message(), 'local CA certificate') !== false && count($GLOBALS['requests']) === $before, 'An unreadable local certificate must fail explicitly before sending any request.');
    echo "All focused contract tests passed.\n";
    return;
}
$GLOBALS['during_request'] = function ($url) {
    expect(! wp_http_validate_url(A11YENGINE_LOCAL_ORIGIN.'/other'), 'Local HTTP exceptions must apply only to the exact API request.');
    expect(! wp_http_validate_url('http://other.local:8000/api/wordpress/properties'), 'Local HTTP exceptions must not apply to other hosts.');
};
$GLOBALS['responses'][] = response(200, payload([issue('https://wordpress.example/about/')]));
$localResult = A11yEngine_WordPress::read('issue-list?per_page=50', true);
unset($GLOBALS['during_request']);
expect(! is_wp_error($localResult) && ! $localResult['error'], 'Approved local origin must complete safe API requests.');
$last = end($GLOBALS['requests']);
expect($last[0] === $localOrigin.'/api/wordpress/properties/example/issue-list?per_page=50', 'Local request must use the configured origin.');
expect($last[1]['headers']['Authorization'] === 'Bearer local-test-key' && $last[1]['redirection'] === 0 && ! isset($last[1]['sslverify']), 'Local requests must keep redirects disabled and HTTPS verification enabled.');
if (defined('A11YENGINE_LOCAL_CA_FILE') && ($argv[1] ?? 'http') === 'https') {
    expect($last[1]['sslcertificates'] === A11YENGINE_LOCAL_CA_FILE, 'Only approved local HTTPS requests must use the configured certificate trust file.');
} else {
    expect(! isset($last[1]['sslcertificates']), 'Default HTTPS and local HTTP requests must not override WordPress certificate trust.');
}
expect(empty($GLOBALS['filters']['http_request_host_is_external']) && empty($GLOBALS['filters']['http_allowed_safe_ports']), 'Local requests must remove their scoped HTTP filters.');
expect(! wp_http_validate_url($localOrigin.'/other'), 'Local HTTP exceptions must not leak to other requests.');
$GLOBALS['during_request'] = function () {
    throw new Exception('Simulated request failure');
};
try {
    A11yEngine_WordPress::read('risk-summary', true);
    throw new Exception('Expected request failure');
} catch (Exception $error) {
    expect($error->getMessage() === 'Simulated request failure', 'Request exceptions must propagate.');
}
unset($GLOBALS['during_request']);
expect(empty($GLOBALS['filters']['http_request_host_is_external']) && empty($GLOBALS['filters']['http_allowed_safe_ports']), 'Local HTTP exceptions must be removed after request exceptions.');
$GLOBALS['options'][A11yEngine_WordPress::OPTION]['origin'] = 'http://other.local:8000';
$before = count($GLOBALS['requests']);
expect(is_wp_error(A11yEngine_WordPress::read('issue-list?per_page=50', true)) && count($GLOBALS['requests']) === $before, 'An unapproved stored local origin must not reach the HTTP client.');
$GLOBALS['options'][A11yEngine_WordPress::OPTION]['origin'] = $localOrigin;
$GLOBALS['environment_type'] = 'production';
$before = count($GLOBALS['requests']);
expect(is_wp_error(A11yEngine_WordPress::read('issue-list?per_page=50', true)) && count($GLOBALS['requests']) === $before, 'Stored local settings must not bypass production protections.');

echo "All focused contract tests passed.\n";
