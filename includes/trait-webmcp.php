<?php

defined( 'ABSPATH' ) || exit;

trait A11yEngine_WebMcp {
	private static function webmcp_enabled() {
		return get_option( self::WEBMCP_OPTION, '0' ) === '1';
	}

	public static function save_webmcp() {
		self::authorize( 'a11yengine_webmcp' );
		$enabled = isset( $_POST['enabled'] ) && $_POST['enabled'] === '1';
		update_option( self::WEBMCP_OPTION, $enabled ? '1' : '0', false );
		self::notice_and_redirect( $enabled ? 'WebMCP enabled.' : 'WebMCP disabled.' );
	}

	public static function webmcp_read() {
		$post_id = isset( $_POST['post_id'] ) && is_string( $_POST['post_id'] ) && ctype_digit( $_POST['post_id'] ) ? (int) $_POST['post_id'] : 0;
		$fail = static function ( $message, $status = 400 ) {
			wp_send_json_error( array( 'message' => $message ), $status );
		};
		if ( ! self::webmcp_enabled() || ! $post_id || ! current_user_can( 'edit_post', $post_id ) ) {
			return $fail( 'You are not allowed to use these tools for this page.', 403 );
		}
		if ( ! check_ajax_referer( 'a11yengine_webmcp_read_' . $post_id, '_wpnonce', false ) ) {
			return $fail( 'Your session has expired. Reload the page before trying again.', 403 );
		}
		if ( ! in_array( get_post_type( $post_id ), self::post_types(), true ) || get_post_status( $post_id ) !== 'publish' ) {
			return $fail( 'Only published content can be inspected.' );
		}
		$url = get_permalink( $post_id );
		if ( ! is_string( $url ) || self::url_key( $url ) === false ) {
			return $fail( 'This page does not have a valid public permalink.' );
		}
		$kind = isset( $_POST['kind'] ) && is_string( $_POST['kind'] ) ? $_POST['kind'] : '';
		if ( $kind === 'issues' ) {
			$query = http_build_query( array( 'per_page' => 50, 'page_url' => $url ), '', '&', PHP_QUERY_RFC3986 );
			$result = self::read( 'issue-list?' . $query );
			if ( is_wp_error( $result ) ) {
				return $fail( $result->get_error_message() );
			}
			$issues = array();
			foreach ( $result['data']['data'] as $issue ) {
				if ( self::url_key( $issue['page_url'] ) === self::url_key( $url ) ) {
					$issues[] = array_intersect_key( $issue, array_flip( array( 'id', 'rule_key', 'page_url', 'severity', 'status', 'wcag_criteria', 'description' ) ) );
				}
			}
			wp_send_json_success( array(
				'page_url' => $url,
				'issues' => $issues,
				'total' => $result['data']['meta']['total'],
				'truncated' => $result['data']['meta']['total'] > count( $issues ),
				'generated_at' => $result['data']['generated_at'],
				'fetched_at' => $result['fetched_at'],
				'stale_error' => $result['error'] ? $result['error']->get_error_message() : null,
				'coverage' => 'unknown',
			) );
		}
		$issue = isset( $_POST['issue_id'] ) && is_string( $_POST['issue_id'] ) ? $_POST['issue_id'] : '';
		if ( $kind !== 'findings' || ! preg_match( '/^[1-9][0-9]*$/D', $issue ) ) {
			return $fail( 'Choose a valid issue.' );
		}
		$c = self::configured( true );
		if ( is_wp_error( $c ) ) {
			return $fail( $c->get_error_message() );
		}
		if ( get_transient( self::backoff_key( $c ) ) ) {
			return $fail( 'Requests are temporarily paused after rate limiting. Try again later.', 429 );
		}
		$result = self::request( 'issues/' . $issue . '/findings', 'GET', $c );
		if ( is_wp_error( $result ) ) {
			return $fail( $result->get_error_message() );
		}
		if ( self::url_key( $result['page_url'] ) !== self::url_key( $url ) ) {
			return $fail( 'The issue does not match this page.', 403 );
		}
		$scan = $result['scan'] === null ? null : array_intersect_key( $result['scan'], array_flip( array( 'id', 'completed_at', 'is_journey' ) ) );
		$findings = array_map( static function ( $finding ) {
			return array_intersect_key( $finding, array_flip( array( 'id', 'element_identifier', 'message', 'detected_at', 'journey_step_key', 'journey_step_label' ) ) );
		}, $result['data'] );
		wp_send_json_success( array(
			'issue_id' => $result['issue_id'],
			'page_url' => $result['page_url'],
			'scan' => $scan,
			'data' => $findings,
			'truncated' => $result['truncated'],
			'generated_at' => $result['generated_at'],
		) );
	}
}
