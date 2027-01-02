<?php

defined( 'ABSPATH' ) || exit;

trait A11yEngine_Admin_Actions {
	private static $screen = 'overview';

	private static function authorize( $nonce ) {
		self::$screen = in_array( $nonce, array( 'a11yengine_connection', 'a11yengine_property', 'a11yengine_webmcp', 'a11yengine_placement' ), true ) ? 'settings' : 'overview';
		if ( $nonce === 'a11yengine_generate' || ( self::$screen === 'overview' && isset( $_POST['screen'] ) && $_POST['screen'] === 'scans' ) ) {
			self::$screen = 'scans';
		}
		if ( in_array( $nonce, array( 'a11yengine_refresh', 'a11yengine_scan' ), true ) ) {
			$requested_screen = isset( $_POST['screen'] ) && is_string( $_POST['screen'] ) ? wp_unslash( $_POST['screen'] ) : '';
			if ( in_array( $requested_screen, array_keys( self::screens() ), true ) ) {
				self::$screen = $requested_screen;
			}
		}
		if ( ! current_user_can( 'manage_options' ) ) {
			if ( wp_doing_ajax() ) {
				wp_send_json_error( array( 'message' => 'You are not allowed to perform this action.' ), 403 );
			}
			wp_die( esc_html__( 'You are not allowed to perform this action.', 'a11yengine-wordpress' ), '', array( 'response' => 403 ) );
		}
		if ( wp_doing_ajax() ) {
			if ( ! check_ajax_referer( $nonce, '_wpnonce', false ) ) {
				wp_send_json_error( array( 'message' => 'Your session has expired. Reload the page before trying again.' ), 403 );
			}
			return;
		}
		check_admin_referer( $nonce );
	}

	public static function save_frontend_position() {
		self::authorize( 'a11yengine_placement' );
		$position = isset( $_POST['position'] ) && is_string( $_POST['position'] ) ? wp_unslash( $_POST['position'] ) : '';
		if ( ! in_array( $position, array( 'left', 'center', 'right' ), true ) ) {
			self::notice_and_redirect( 'Choose a valid launcher position.', true );
		}
		update_option( self::FRONTEND_POSITION_OPTION, $position, false );
		self::notice_and_redirect( 'Launcher position saved.' );
	}

	private static function notice_and_redirect( $message, $error = false ) {
		if ( wp_doing_ajax() ) {
			$notice = array( 'message' => $message, 'error' => $error );
			wp_send_json( array(
				'success' => ! $error,
				'data' => self::admin_screen_data( self::$screen, $notice ),
			), $error ? 400 : 200 );
		}
		set_transient( 'a11ye_notice_' . get_current_user_id(), array( 'message' => $message, 'error' => $error ), 60 );
		wp_safe_redirect( self::screen_url( self::$screen ) );
		exit;
	}

	public static function save_connection() {
		self::authorize( 'a11yengine_connection' );
		$origin = self::origin( isset( $_POST['origin'] ) && is_string( $_POST['origin'] ) ? wp_unslash( $_POST['origin'] ) : '' );
		$key = isset( $_POST['api_key'] ) && is_string( $_POST['api_key'] ) ? trim( wp_unslash( $_POST['api_key'] ) ) : '';
		if ( is_wp_error( $origin ) ) {
			self::notice_and_redirect( $origin->get_error_message(), true );
		}
		$old = self::connection();
		if ( $key === '' && isset( $old['key'] ) ) {
			if ( ! isset( $old['origin'] ) || $old['origin'] !== $origin ) {
				self::notice_and_redirect( 'Enter the API key explicitly when changing the a11yengine origin.', true );
			}
			$key = $old['key'];
		}
		if ( $key === '' || preg_match( '/[\x00-\x20\x7f]/', $key ) ) {
			self::notice_and_redirect( 'Enter a valid API key without whitespace or control characters.', true );
		}
		$changed = ! isset( $old['origin'], $old['key'] ) || $old['origin'] !== $origin || $old['key'] !== $key;
		$new = $changed ? array() : $old;
		$new['origin'] = $origin;
		$new['key'] = $key;
		update_option( self::OPTION, $new, false );
		self::notice_and_redirect( $changed ? 'Connection saved. Select and confirm a property.' : 'Connection saved.' );
	}

	public static function save_property() {
		self::authorize( 'a11yengine_property' );
		$result = self::read( 'properties' );
		if ( is_wp_error( $result ) || $result['error'] ) {
			$error = is_wp_error( $result ) ? $result : $result['error'];
			self::notice_and_redirect( 'Property selection failed: ' . $error->get_error_message(), true );
		}
		$id = isset( $_POST['property_id'] ) && is_string( $_POST['property_id'] ) ? sanitize_text_field( wp_unslash( $_POST['property_id'] ) ) : '';
		foreach ( $result['data']['data'] as $property ) {
			if ( (string) $property['id'] === $id ) {
				$c = self::connection();
				$c['property_id'] = (string) $property['id'];
				$c['property_slug'] = $property['slug'];
				update_option( self::OPTION, $c, false );
				self::notice_and_redirect( 'Property selected. Confirm its base URL matches this WordPress site.' );
			}
		}
		self::notice_and_redirect( 'Select a property from the available list.', true );
	}

	public static function refresh() {
		self::authorize( 'a11yengine_refresh' );
		update_option( self::GENERATION, (int) get_option( self::GENERATION, 0 ) + 1, false );
		$errors = array();
		foreach ( array( 'properties', 'risk-summary' ) as $resource ) {
			$result = self::read( $resource, true );
			if ( is_wp_error( $result ) ) {
				$errors[] = $resource . ': ' . $result->get_error_message();
			} elseif ( $result['error'] ) {
				$errors[] = $resource . ': ' . $result['error']->get_error_message();
			}
		}
		self::notice_and_redirect( $errors ? implode( ' ', $errors ) : 'Data refreshed.', (bool) $errors );
	}

	public static function scan() {
		self::authorize( 'a11yengine_scan' );
		if ( empty( $_POST['confirm_scan'] ) ) {
			self::notice_and_redirect( 'Confirm that you want to queue a property scan.', true );
		}
		$c = self::configured( true );
		if ( is_wp_error( $c ) ) {
			self::notice_and_redirect( $c->get_error_message(), true );
		}
		if ( get_transient( self::backoff_key( $c ) ) ) {
			self::notice_and_redirect( 'Requests are temporarily paused after rate limiting. Try again later.', true );
		}
		$lock = 'a11ye_scan_' . md5( $c['origin'] . '|' . $c['property_id'] );
		$existing = get_option( $lock );
		if ( $existing && (int) $existing < time() - 30 ) {
			delete_option( $lock );
		}
		if ( ! add_option( $lock, time(), '', false ) ) {
			self::notice_and_redirect( 'A scan was recently requested. Wait before requesting another; check a11yengine for its status.', true );
		}
		$result = self::request( 'scans', 'POST', $c );
		if ( is_wp_error( $result ) ) {
			self::notice_and_redirect( 'Scan request failed: ' . $result->get_error_message() . ' The scan may nevertheless have been queued; check a11yengine before trying again.', true );
		}
		self::invalidate_reads();
		if ( ! empty( $result['duplicate'] ) ) {
			self::notice_and_redirect( 'Scan ' . $result['scan_id'] . ' is already queued or running. No new scan was requested.' );
		}
		self::notice_and_redirect( 'Scan ' . $result['scan_id'] . ' queued (pending). Completion and page coverage are not yet known.' );
	}
}
