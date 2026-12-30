<?php

defined( 'ABSPATH' ) || exit;

trait A11yEngine_Preview {
	public static function prepare_preview() {
		if ( ! isset( $_GET['a11ye_issue'] ) ) {
			return;
		}
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}
		if ( headers_sent() ) {
			wp_die( esc_html__( 'The preview cannot be shown because private response headers could not be sent.', 'a11yengine-wordpress' ), '', array( 'response' => 500 ) );
		}
		nocache_headers();
		header( 'Cache-Control: private, no-store, max-age=0', true );
		header( 'Referrer-Policy: no-referrer', true );
		header( 'X-Robots-Tag: noindex, nofollow', true );
		$post_id = get_queried_object_id();
		$issue = is_string( $_GET['a11ye_issue'] ) ? wp_unslash( $_GET['a11ye_issue'] ) : '';
		$nonce = isset( $_GET['a11ye_nonce'] ) && is_string( $_GET['a11ye_nonce'] ) ? wp_unslash( $_GET['a11ye_nonce'] ) : '';
		if ( ! is_singular( self::post_types() ) || get_post_status( $post_id ) !== 'publish'
			|| ! current_user_can( 'edit_post', $post_id ) || ! preg_match( '/^[1-9][0-9]*$/D', $issue )
			|| ! wp_verify_nonce( $nonce, 'a11yengine_preview_' . $post_id . '_' . $issue ) ) {
			wp_die( esc_html__( 'You are not allowed to view this preview.', 'a11yengine-wordpress' ), '', array( 'response' => 403 ) );
		}
		$c = self::configured( true );
		if ( is_wp_error( $c ) ) {
			self::$preview = $c;
		} elseif ( get_transient( self::backoff_key( $c ) ) ) {
			self::$preview = new WP_Error( 'backoff', 'Requests are temporarily paused after rate limiting. Try again later.' );
		} else {
			self::$preview = self::request( 'issues/' . $issue . '/findings', 'GET', $c );
			if ( ! is_wp_error( self::$preview ) && self::url_key( self::$preview['page_url'] ) !== self::url_key( get_permalink( $post_id ) ) ) {
				self::$preview = new WP_Error( 'page_mismatch', 'The issue does not match this page. Refresh the issue list and try again.' );
			}
		}
		self::annotate_blocks( $post_id );
		add_action( 'wp_footer', array( __CLASS__, 'render_preview' ), 5 );
		wp_enqueue_style( 'a11yengine-preview', plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'css/preview.css', array(), '1.0.0' );
		self::enqueue_ui();
	}

	public static function render_preview() {
		$post_id = get_queried_object_id();
		$editor_url = get_edit_post_link( $post_id, 'raw' );
		if ( ! is_string( $editor_url ) ) {
			$editor_url = get_permalink( $post_id );
		} else {
			$editor_url .= '#a11yengine-page';
		}
		self::render_ui( 'preview', array(
			'editorUrl' => $editor_url,
			'error' => is_wp_error( self::$preview ) ? self::$preview->get_error_message() : null,
			'preview' => is_wp_error( self::$preview ) ? null : self::$preview,
			'elements' => self::element_context( $post_id ),
		), 'a11ye-preview' );
	}
}
