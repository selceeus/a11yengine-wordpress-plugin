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
		if ( ! is_page() || get_post_status( $post_id ) !== 'publish' || ! current_user_can( 'manage_options' )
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
		add_action( 'wp_footer', array( __CLASS__, 'render_preview' ), 5 );
		wp_enqueue_style( 'a11yengine-preview', plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'css/preview.css', array(), '1.0.0' );
		wp_enqueue_script( 'a11yengine-preview', plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'js/preview.js', array(), '1.0.0', true );
	}

	public static function render_preview() {
		$post_id = get_queried_object_id();
		$editor_url = get_edit_post_link( $post_id, 'raw' );
		if ( ! is_string( $editor_url ) ) {
			$editor_url = get_permalink( $post_id );
		} else {
			$editor_url .= '#a11yengine-page';
		}
		echo '<aside id="a11ye-preview" aria-labelledby="a11ye-preview-heading" tabindex="-1"><h2 id="a11ye-preview-heading">Accessibility finding preview</h2>';
		echo '<p><a href="' . esc_url( $editor_url ) . '">Close preview and return to page editor</a></p>';
		if ( is_wp_error( self::$preview ) ) {
			echo '<p>' . esc_html( self::$preview->get_error_message() ) . '</p></aside>';
			return;
		}
		$preview = self::$preview;
		if ( $preview['scan'] === null ) {
			echo '<p>No completed scan findings are available for this issue.</p></aside>';
			return;
		}
		echo '<p>' . esc_html( 'Findings from scan ' . $preview['scan']['id'] . ', completed ' . ( $preview['scan']['completed_at'] ?: 'at an unknown time' ) . '. A matching selector is only a possible location; verify it against the current page.' ) . '</p>';
		if ( $preview['scan']['is_journey'] ) {
			echo '<p>These findings were recorded during a journey. The required page state may differ, so highlighting is unavailable.</p>';
		}
		if ( $preview['truncated'] ) {
			echo '<p>Only the first 100 locations from this scan are shown.</p>';
		}
		if ( ! $preview['data'] ) {
			echo '<p>No finding locations are available for this scan.</p></aside>';
			return;
		}
		echo '<p id="a11ye-preview-status" role="status"></p><ol>';
		foreach ( $preview['data'] as $finding ) {
			echo '<li><p>' . esc_html( $finding['message'] !== '' ? $finding['message'] : 'No additional finding details are available.' ) . '</p>';
			if ( is_string( $finding['element_identifier'] ) && $finding['element_identifier'] !== '' ) {
				echo '<p>Selector: <code>' . esc_html( $finding['element_identifier'] ) . '</code></p>';
				if ( ! $preview['scan']['is_journey'] ) {
					echo '<button type="button" class="a11ye-highlight" data-selector="' . esc_attr( $finding['element_identifier'] ) . '" data-finding="' . esc_attr( $finding['id'] ) . '">' . esc_html( 'Highlight possible location for finding ' . $finding['id'] ) . '</button>';
				}
			} else {
				echo '<p>No element location is available for this finding.</p>';
			}
			echo '</li>';
		}
		echo '</ol></aside>';
	}
}
