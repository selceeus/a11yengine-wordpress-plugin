<?php

defined( 'ABSPATH' ) || exit;

trait A11yEngine_Admin_Overview {
	private static $admin_screen_hooks = array();

	public static function menu() {
		self::$admin_screen_hooks[] = add_menu_page(
			'Accessibility',
			'A11yengine',
			'manage_options',
			'a11yengine',
			array( __CLASS__, 'overview' ),
			plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'favicon.svg'
		);
		$callbacks = array(
			'overview' => 'overview',
			'issues' => 'issues_screen',
			'clusters' => 'clusters_screen',
			'priorities' => 'priorities_screen',
			'content' => 'content_screen',
			'scans' => 'scans_screen',
			'settings' => 'settings_screen',
		);
		foreach ( self::screens() as $screen => $item ) {
			self::$admin_screen_hooks[] = add_submenu_page( 'a11yengine', $item[1], $item[1], 'manage_options', $item[0], array( __CLASS__, $callbacks[ $screen ] ) );
		}
	}

	public static function suppress_admin_notices(): void {
		$screen = get_current_screen();
		if ( ! $screen || ! current_user_can( 'manage_options' ) || ! in_array( $screen->id, self::$admin_screen_hooks, true ) ) {
			return;
		}
		remove_all_actions( 'admin_notices' );
		remove_all_actions( 'all_admin_notices' );
	}

	private static function take_notice() {
		$notice = get_transient( 'a11ye_notice_' . get_current_user_id() );
		delete_transient( 'a11ye_notice_' . get_current_user_id() );
		return is_array( $notice ) ? $notice : null;
	}

	public static function overview() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You are not allowed to access this page.', 'a11yengine-wordpress' ) );
		}
		self::render_screen( 'overview', self::overview_data( self::take_notice() ) );
	}

	public static function settings_screen() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You are not allowed to access this page.', 'a11yengine-wordpress' ) );
		}
		self::render_screen( 'settings', self::settings_data( self::take_notice() ) );
	}

	private static function form_data( $view, $notice, $form_query = array() ) {
		$c = self::connection();
		return array(
			'view' => $view,
			'postUrl' => admin_url( 'admin-post.php' ),
			'ajaxUrl' => admin_url( 'admin-ajax.php' ),
			'logoUrl' => plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'logo.svg',
			'forms' => array(
				'connection' => wp_create_nonce( 'a11yengine_connection' ),
				'property' => wp_create_nonce( 'a11yengine_property' ),
				'webmcp' => wp_create_nonce( 'a11yengine_webmcp' ),
				'placement' => wp_create_nonce( 'a11yengine_placement' ),
				'refresh' => wp_create_nonce( 'a11yengine_refresh' ),
				'scan' => wp_create_nonce( 'a11yengine_scan' ),
				'generate' => wp_create_nonce( 'a11yengine_generate' ),
				'status' => wp_create_nonce( 'a11yengine_status' ),
			),
			'connection' => array(
				'origin' => isset( $c['origin'] ) ? $c['origin'] : '',
				'hasKey' => ! empty( $c['key'] ),
				'propertyId' => isset( $c['property_id'] ) ? $c['property_id'] : '',
				'propertySlug' => isset( $c['property_slug'] ) ? $c['property_slug'] : '',
			),
			'siteUrl' => home_url( '/' ),
			'links' => self::screen_links(),
			'appUrl' => self::app_url(),
			'propertySelected' => self::property_selected(),
			'formQuery' => $form_query,
			'notice' => $notice,
		);
	}

	private static function overview_data( $notice = null ) {
		$data = array( 'risk' => null, 'scans' => null, 'priorities' => null, 'clusters' => null, 'content' => null, 'urlMismatch' => null );
		if ( self::property_selected() ) {
			$data['risk'] = self::ui_result( self::read( 'risk-summary' ) );
			// Skip the remaining requests when the app cannot be reached at all.
			if ( $data['risk']['data'] !== null ) {
				$data['scans'] = self::ui_result( self::read( 'scans' ) );
				$data['priorities'] = self::ui_result( self::linked_report( 'risk-priorities' ) );
				$data['clusters'] = self::ui_result( self::linked_report( 'issue-clusters' ) );
				$data['content'] = self::ui_result( self::linked_report( 'content-audit' ) );
				$data['urlMismatch'] = self::url_mismatch();
			}
		}
		return array_merge( self::form_data( 'overview', $notice ), $data );
	}

	private static function settings_data( $notice = null ) {
		$c = self::connection();
		$properties = ! empty( $c['origin'] ) && ! empty( $c['key'] ) ? self::ui_result( self::read( 'properties' ) ) : null;
		return array_merge( self::form_data( 'settings', $notice ), array(
			'properties' => $properties,
			'diagnostics' => self::diagnostics( $properties ),
			'webmcpEnabled' => self::webmcp_enabled(),
			'frontendPosition' => self::frontend_position(),
		) );
	}
}
