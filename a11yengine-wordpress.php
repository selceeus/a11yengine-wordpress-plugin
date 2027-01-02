<?php
/**
 * Plugin Name: A11yEngine for WordPress
 * Description: View property accessibility risk and priority issues, and queue property scans.
 * Version: 1.0.0
 * Requires at least: 6.0
 * Requires PHP: 7.4
 * Text Domain: a11yengine-wordpress
 */

defined( 'ABSPATH' ) || exit;

define( 'A11YENGINE_WORDPRESS_FILE', __FILE__ );

require_once __DIR__ . '/includes/trait-report-validation.php';
require_once __DIR__ . '/includes/trait-api.php';
require_once __DIR__ . '/includes/trait-ui.php';
require_once __DIR__ . '/includes/trait-url-matching.php';
require_once __DIR__ . '/includes/trait-admin-actions.php';
require_once __DIR__ . '/includes/trait-admin-overview.php';
require_once __DIR__ . '/includes/trait-admin-reports.php';
require_once __DIR__ . '/includes/trait-page-integration.php';
require_once __DIR__ . '/includes/trait-element-mapping.php';
require_once __DIR__ . '/includes/trait-diagnostics.php';
require_once __DIR__ . '/includes/trait-preview.php';
require_once __DIR__ . '/includes/trait-activity.php';
require_once __DIR__ . '/includes/trait-webmcp.php';

final class A11yEngine_WordPress {
	use A11yEngine_Report_Validation;
	use A11yEngine_Api;
	use A11yEngine_Ui;
	use A11yEngine_Url_Matching;
	use A11yEngine_Admin_Actions;
	use A11yEngine_Admin_Overview;
	use A11yEngine_Admin_Reports;
	use A11yEngine_Page_Integration;
	use A11yEngine_Element_Mapping;
	use A11yEngine_Diagnostics;
	use A11yEngine_Preview;
	use A11yEngine_Activity;
	use A11yEngine_WebMcp;

	const OPTION = 'a11yengine_connection';
	const GENERATION = 'a11yengine_generation';
	const WEBMCP_OPTION = 'a11yengine_webmcp_enabled';
	const FRONTEND_POSITION_OPTION = 'a11yengine_frontend_position';
	const CACHE_TTL = 300;
	const STALE_TTL = 86400;

	private static $preview = null;
	private static $frontend_issues = null;

	public static function register() {
		add_action( 'plugins_loaded', array( __CLASS__, 'init_updates' ) );
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue_admin_styles' ) );
		add_action( 'in_admin_header', array( __CLASS__, 'suppress_admin_notices' ), PHP_INT_MAX );
		add_action( 'admin_post_a11yengine_connection', array( __CLASS__, 'save_connection' ) );
		add_action( 'admin_post_a11yengine_property', array( __CLASS__, 'save_property' ) );
		add_action( 'admin_post_a11yengine_refresh', array( __CLASS__, 'refresh' ) );
		add_action( 'admin_post_a11yengine_scan', array( __CLASS__, 'scan' ) );
		add_action( 'wp_ajax_a11yengine_connection', array( __CLASS__, 'save_connection' ) );
		add_action( 'wp_ajax_a11yengine_property', array( __CLASS__, 'save_property' ) );
		add_action( 'wp_ajax_a11yengine_refresh', array( __CLASS__, 'refresh' ) );
		add_action( 'wp_ajax_a11yengine_scan', array( __CLASS__, 'scan' ) );
		add_action( 'wp_ajax_a11yengine_page_scan', array( __CLASS__, 'page_scan' ) );
		add_action( 'wp_ajax_a11yengine_page_scan_status', array( __CLASS__, 'page_scan_status' ) );
		add_action( 'wp_ajax_a11yengine_issue_status', array( __CLASS__, 'issue_status' ) );
		add_action( 'admin_post_a11yengine_webmcp', array( __CLASS__, 'save_webmcp' ) );
		add_action( 'wp_ajax_a11yengine_webmcp', array( __CLASS__, 'save_webmcp' ) );
		add_action( 'wp_ajax_a11yengine_webmcp_read', array( __CLASS__, 'webmcp_read' ) );
		add_action( 'admin_post_a11yengine_placement', array( __CLASS__, 'save_frontend_position' ) );
		add_action( 'wp_ajax_a11yengine_placement', array( __CLASS__, 'save_frontend_position' ) );
		add_action( 'wp_ajax_a11yengine_frontend_issues', array( __CLASS__, 'frontend_issues_ajax' ) );
		add_action( 'admin_post_a11yengine_generate', array( __CLASS__, 'generate_report' ) );
		add_action( 'wp_ajax_a11yengine_generate', array( __CLASS__, 'generate_report' ) );
		add_action( 'wp_ajax_a11yengine_status', array( __CLASS__, 'scan_status' ) );
		add_action( 'admin_init', array( __CLASS__, 'register_post_columns' ) );
		add_action( 'admin_footer', array( __CLASS__, 'render_column_data' ) );
		add_action( 'admin_footer', array( __CLASS__, 'render_page_sidebar' ) );
		add_action( 'add_meta_boxes', array( __CLASS__, 'add_page_box' ), 10, 2 );
		add_action( 'template_redirect', array( __CLASS__, 'prepare_preview' ) );
		add_action( 'template_redirect', array( __CLASS__, 'prepare_frontend_issues' ) );
		add_action( 'template_redirect', array( __CLASS__, 'prepare_frontend_launcher' ) );
		add_action( 'admin_bar_menu', array( __CLASS__, 'frontend_issues_toolbar' ), 100 );
		add_action( 'enqueue_block_editor_assets', array( __CLASS__, 'enqueue_block_selector' ) );
		add_action( 'enqueue_block_editor_assets', array( __CLASS__, 'enqueue_page_sidebar' ) );
		add_action( 'elementor/editor/after_enqueue_scripts', array( __CLASS__, 'enqueue_elementor_selector' ) );
	}

	public static function init_updates() {
		require_once __DIR__ . '/vendor/yahnis-elsts/plugin-update-checker/plugin-update-checker.php';

		$checker = \YahnisElsts\PluginUpdateChecker\v6\PucFactory::buildUpdateChecker(
			'https://github.com/selceeus/a11yengine-wordpress-plugin',
			A11YENGINE_WORDPRESS_FILE,
			'a11yengine-wordpress'
		);

		add_filter(
			$checker->getUniqueName( 'vcs_update_detection_strategies' ),
			static function ( $strategies ) {
				return array_intersect_key( $strategies, array( 'latest_tag' => true ) );
			}
		);
	}
}

A11yEngine_WordPress::register();
