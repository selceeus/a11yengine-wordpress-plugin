<?php

define('ABSPATH', dirname(__DIR__));
define('WP_PLUGIN_DIR', dirname(__DIR__));
define('WPMU_PLUGIN_DIR', dirname(__DIR__).DIRECTORY_SEPARATOR.'mu-plugins');
define('WP_DEBUG', false);

$GLOBALS['actions'] = [];
$GLOBALS['filters'] = [];
$GLOBALS['requests'] = [];
$GLOBALS['site_options'] = [];
$GLOBALS['tag_response'] = [
    ['name' => 'v1.1.0', 'zipball_url' => 'https://api.github.com/repos/selceeus/a11yengine-wordpress-plugin/zipball/v1.1.0'],
    ['name' => 'v1.2.0', 'zipball_url' => 'https://api.github.com/repos/selceeus/a11yengine-wordpress-plugin/zipball/v1.2.0'],
];

class WP_Error
{
    public function __construct(...$args) {}
}
function add_action($name, $callback, ...$args) { $GLOBALS['actions'][$name][] = $callback; }
function add_filter($name, $callback, ...$args) { $GLOBALS['filters'][$name][] = $callback; }
function remove_action($name, $callback, ...$args)
{
    $GLOBALS['actions'][$name] = array_filter($GLOBALS['actions'][$name] ?? [], function ($registered) use ($callback) {
        return $registered !== $callback;
    });
}
function apply_filters($name, $value, ...$args)
{
    foreach ($GLOBALS['filters'][$name] ?? [] as $callback) {
        $value = $callback($value, ...$args);
    }

    return $value;
}
function do_action($name, ...$args)
{
    foreach ($GLOBALS['actions'][$name] ?? [] as $callback) {
        $callback(...$args);
    }
}
function did_action($name) { return 0; }
function plugin_basename($file) { return 'a11yengine-wordpress/'.basename($file); }
function register_deactivation_hook(...$args) {}
function get_site_option($key, $default = false) { return $GLOBALS['site_options'][$key] ?? $default; }
function update_site_option($key, $value) { $GLOBALS['site_options'][$key] = $value; }
function wp_next_scheduled($hook) { return true; }
function wp_parse_url($url, $component = -1) { return parse_url($url, $component); }
function wp_doing_cron() { return false; }
function get_available_languages() { return []; }
function is_wp_error($value) { return $value instanceof WP_Error; }
function wp_remote_retrieve_response_code($response) { return $response['status']; }
function wp_remote_retrieve_body($response) { return $response['body']; }
function add_query_arg($args, $url) { return $url.'?'.http_build_query($args); }
function _cleanup_header_comment($value) { return trim($value); }
function __($value, ...$args) { return $value; }
function get_plugin_data($file, ...$args)
{
    preg_match('/^\s*\*\s*Version:\s*(.+)$/m', file_get_contents($file), $matches);

    return ['Name' => 'A11yEngine for WordPress', 'Version' => trim($matches[1])];
}
function wp_remote_get($url, $options)
{
    $GLOBALS['requests'][] = $url;
    if (str_ends_with_compat($url, '/tags')) {
        return ['status' => $GLOBALS['tag_status'] ?? 200, 'body' => json_encode($GLOBALS['tag_response'])];
    }
    if (strpos($url, '/contents/a11yengine-wordpress.php?ref=') !== false) {
        $version = $GLOBALS['remote_version'] ?? '1.2.0';

        return ['status' => 200, 'body' => json_encode([
            'encoding' => 'base64',
            'content' => base64_encode("<?php\n/*\nPlugin Name: A11yEngine for WordPress\nVersion: ".$version."\n*/"),
        ])];
    }
    if (strpos($url, '/commits?') !== false) {
        return ['status' => 200, 'body' => json_encode([['commit' => ['author' => ['date' => '2026-01-01T00:00:00Z']]]])];
    }

    throw new Exception('Unexpected update request: '.$url);
}
function str_ends_with_compat($value, $suffix)
{
    return substr($value, -strlen($suffix)) === $suffix;
}
function expect($condition, $message)
{
    if (! $condition) {
        throw new Exception($message);
    }
}

require dirname(__DIR__).DIRECTORY_SEPARATOR.'a11yengine-wordpress.php';
expect(isset($GLOBALS['actions']['plugins_loaded']), 'Update checker must initialize on plugins_loaded.');
do_action('plugins_loaded');

$registration = $GLOBALS['filters']['puc_is_slug_in_use-a11yengine-wordpress'][0] ?? null;
expect(is_array($registration) && is_object($registration[0]), 'The real update checker must register with the plugin slug.');
$checker = $registration[0];
expect($checker->getInstalledVersion() === '1.0.0', 'Installed plugin version must be read from its header.');

$update = $checker->checkForUpdates();
expect($update !== null && $update->version === '1.2.0', 'The highest version tag must provide the update version.');
expect($update->download_url === 'https://api.github.com/repos/selceeus/a11yengine-wordpress-plugin/zipball/v1.2.0', 'The update must download the selected tag archive.');
expect(count(array_filter($GLOBALS['requests'], function ($url) {
    return strpos($url, '/releases') !== false || strpos($url, '/branches') !== false;
})) === 0, 'Releases and branches must not override tag updates.');

$GLOBALS['tag_response'] = [
    ['name' => 'v1.0.0', 'zipball_url' => 'https://api.github.com/repos/selceeus/a11yengine-wordpress-plugin/zipball/v1.0.0'],
];
$GLOBALS['remote_version'] = '1.0.0';
expect($checker->checkForUpdates() === null, 'A version already installed must not be offered as an update.');

$GLOBALS['requests'] = [];
$GLOBALS['tag_response'] = [];
expect($checker->requestUpdate() === null, 'No tags must not fall back to a branch.');
expect(count($GLOBALS['requests']) === 1, 'No tags must only request the tag list.');

$GLOBALS['requests'] = [];
$GLOBALS['tag_status'] = 503;
expect($checker->requestUpdate() === null, 'A GitHub failure must not produce an update or fall back to a branch.');
expect(count($GLOBALS['requests']) === 1, 'A GitHub failure must not trigger other update sources.');

echo "Update checker tests passed.\n";
