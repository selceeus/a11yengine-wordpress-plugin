<?php

defined( 'ABSPATH' ) || exit;

trait A11yEngine_Admin_Overview {
	public static function menu() {
		add_menu_page( 'Accessibility', 'a11yengine', 'manage_options', 'a11yengine', array( __CLASS__, 'overview' ), plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'favicon.svg' );
	}

	public static function overview() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You are not allowed to access this page.', 'a11yengine-wordpress' ) );
		}
		$c = self::connection();
		$notice = get_transient( 'a11ye_notice_' . get_current_user_id() );
		delete_transient( 'a11ye_notice_' . get_current_user_id() );
		$properties = null;
		$risk = null;
		$issues = null;
		if ( ! empty( $c['origin'] ) && ! empty( $c['key'] ) ) {
			$properties = self::ui_result( self::read( 'properties' ) );
			if ( ! empty( $c['property_slug'] ) && ! empty( $c['property_id'] ) ) {
				$risk = self::ui_result( self::read( 'risk-summary' ) );
				$issues = self::ui_result( self::read( 'issues' ) );
				if ( $issues['data'] !== null ) {
					$unmatched = array_filter( $issues['data']['data'], static function ( $issue ) {
						return ! self::page_for_issue( $issue );
					} );
					$issues['data']['priorityCount'] = count( $issues['data']['data'] );
					$issues['data']['data'] = self::ui_issues( $unmatched );
				}
			}
		}
		echo '<div class="wrap">';
		self::render_ui( 'overview', array(
			'postUrl' => admin_url( 'admin-post.php' ),
			'forms' => array(
				'connection' => wp_create_nonce( 'a11yengine_connection' ),
				'property' => wp_create_nonce( 'a11yengine_property' ),
				'refresh' => wp_create_nonce( 'a11yengine_refresh' ),
				'scan' => wp_create_nonce( 'a11yengine_scan' ),
			),
			'connection' => array(
				'origin' => isset( $c['origin'] ) ? $c['origin'] : '',
				'hasKey' => ! empty( $c['key'] ),
				'propertyId' => isset( $c['property_id'] ) ? $c['property_id'] : '',
				'propertySlug' => isset( $c['property_slug'] ) ? $c['property_slug'] : '',
			),
			'siteUrl' => home_url( '/' ),
			'notice' => is_array( $notice ) ? $notice : null,
			'properties' => $properties,
			'risk' => $risk,
			'issues' => $issues,
		), 'a11ye-overview' );
		echo '</div>';
	}
}
