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

final class A11yEngine_WordPress {
	const OPTION = 'a11yengine_connection';
	const CACHE_TTL = 300;
	const STALE_TTL = 86400;

	private static $preview = null;

	public static function register() {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		add_action( 'admin_post_a11yengine_connection', array( __CLASS__, 'save_connection' ) );
		add_action( 'admin_post_a11yengine_property', array( __CLASS__, 'save_property' ) );
		add_action( 'admin_post_a11yengine_refresh', array( __CLASS__, 'refresh' ) );
		add_action( 'admin_post_a11yengine_scan', array( __CLASS__, 'scan' ) );
		add_filter( 'manage_pages_columns', array( __CLASS__, 'page_columns' ) );
		add_action( 'manage_pages_custom_column', array( __CLASS__, 'page_column' ), 10, 2 );
		add_action( 'add_meta_boxes_page', array( __CLASS__, 'add_page_box' ) );
		add_action( 'template_redirect', array( __CLASS__, 'prepare_preview' ) );
	}

	public static function connection() {
		$value = get_option( self::OPTION, array() );
		return is_array( $value ) ? $value : array();
	}

	private static function configured( $property = false ) {
		$c = self::connection();
		if ( empty( $c['origin'] ) || empty( $c['key'] ) ) {
			return new WP_Error( 'configuration', 'Configure the a11yengine origin and API key first.' );
		}
		if ( $property && ( empty( $c['property_slug'] ) || empty( $c['property_id'] ) ) ) {
			return new WP_Error( 'property', 'Select a property first.' );
		}
		return $c;
	}

	/** Accept only an HTTPS origin, without credentials, path, query, or fragment. */
	public static function origin( $value ) {
		$value = trim( $value );
		$parts = wp_parse_url( $value );
		if ( ! is_array( $parts ) || empty( $parts['host'] ) || ! isset( $parts['scheme'] ) || strtolower( $parts['scheme'] ) !== 'https'
			|| isset( $parts['user'] ) || isset( $parts['pass'] ) || isset( $parts['query'] ) || isset( $parts['fragment'] )
			|| ( isset( $parts['path'] ) && $parts['path'] !== '' && $parts['path'] !== '/' )
			|| ! wp_http_validate_url( $value ) ) {
			return new WP_Error( 'origin', 'Enter a publicly reachable HTTPS origin without a path, credentials, query, or fragment.' );
		}
		return untrailingslashit( $value );
	}

	private static function cache_key( $resource, $c ) {
		return 'a11ye_' . md5( get_current_blog_id() . '|' . $c['origin'] . '|' . $c['key'] . '|' . ( isset( $c['property_id'] ) ? $c['property_id'] : '' ) . '|' . ( isset( $c['property_slug'] ) ? $c['property_slug'] : '' ) . '|' . $resource );
	}

	private static function backoff_key( $c ) {
		return 'a11ye_' . md5( get_current_blog_id() . '|' . $c['origin'] . '|' . $c['key'] . '|backoff' );
	}

	private static function endpoint( $resource, $c ) {
		$root = '/api/wordpress/properties';
		if ( $resource === 'properties' ) {
			return $root;
		}
		return $root . '/' . rawurlencode( $c['property_slug'] ) . '/' . $resource;
	}

	private static function error_for_status( $status, $retry = '' ) {
		switch ( $status ) {
			case 401:
				$message = 'Authentication failed. Check whether the API key is valid, expired, or revoked.';
				break;
			case 403:
				$message = 'Access denied. The API key must have the wordpress scope.';
				break;
			case 404:
				$message = 'Property not found for this API key. Check the property selection.';
				break;
			case 429:
				$message = 'The a11yengine request limit was reached. Try again later.';
				if ( $retry !== '' ) {
					$message .= ' Retry-After: ' . $retry . '.';
				}
				break;
			default:
				$message = 'a11yengine returned HTTP ' . (int) $status . '.';
		}
		return new WP_Error( 'remote_http', $message );
	}

	private static function request( $resource, $method, $c ) {
		$args = array(
			'method'      => $method,
			'timeout'     => 15,
			'redirection' => 0,
			'headers'     => array(
				'Accept'        => 'application/json',
				'Authorization' => 'Bearer ' . $c['key'],
			),
		);
		if ( $method === 'POST' ) {
			$args['headers']['Content-Type'] = 'application/json';
			$args['body'] = '{}';
		}
		$response = wp_safe_remote_request( $c['origin'] . self::endpoint( $resource, $c ), $args );
		if ( is_wp_error( $response ) ) {
			return new WP_Error( 'transport', 'Could not reach a11yengine. Check the connection and try again.' );
		}
		$status = wp_remote_retrieve_response_code( $response );
		if ( ( $method === 'GET' && $status !== 200 ) || ( $method === 'POST' && $status !== 201 ) ) {
			$retry = wp_remote_retrieve_header( $response, 'retry-after' );
			if ( $status === 429 ) {
				$seconds = is_numeric( $retry ) ? (int) $retry : ( strtotime( (string) $retry ) - time() );
				set_transient( self::backoff_key( $c ), true, max( 1, $seconds > 0 ? $seconds : 60 ) );
			}
			return self::error_for_status( $status, is_scalar( $retry ) ? (string) $retry : '' );
		}
		$body = json_decode( wp_remote_retrieve_body( $response ), true );
		if ( ! is_array( $body ) || ! self::valid_response( $resource, $body, $c ) ) {
			return new WP_Error( 'response', 'a11yengine returned an invalid or unexpected response.' );
		}
		return $body;
	}

	private static function valid_response( $resource, $body, $c ) {
		if ( $resource === 'properties' ) {
			if ( ! isset( $body['data'] ) || ! is_array( $body['data'] ) || ! isset( $body['generated_at'] ) || ! is_string( $body['generated_at'] ) ) {
				return false;
			}
			foreach ( $body['data'] as $property ) {
				if ( ! is_array( $property ) || empty( $property['id'] ) || ! is_scalar( $property['id'] ) || empty( $property['slug'] ) || ! is_string( $property['slug'] ) || ! isset( $property['name'], $property['base_url'] ) || ! is_string( $property['name'] ) || ! is_string( $property['base_url'] ) ) {
					return false;
				}
			}
			return true;
		}
		if ( ! isset( $body['property'] ) || ! is_array( $body['property'] ) || ! isset( $body['property']['id'], $body['property']['slug'] ) || ! is_scalar( $body['property']['id'] ) || (string) $body['property']['id'] !== (string) $c['property_id'] || $body['property']['slug'] !== $c['property_slug'] ) {
			return false;
		}
		if ( $resource === 'scans' ) {
			return isset( $body['scan_id'], $body['status'] ) && is_scalar( $body['scan_id'] ) && $body['status'] === 'pending';
		}
		if ( ! isset( $body['generated_at'] ) || ! is_string( $body['generated_at'] ) ) {
			return false;
		}
		if ( preg_match( '~^issues/([1-9][0-9]*)/findings$~D', $resource, $matches ) ) {
			if ( ! isset( $body['issue_id'], $body['page_url'], $body['data'], $body['truncated'] )
				|| (string) $body['issue_id'] !== $matches[1] || ! is_string( $body['page_url'] )
				|| ! is_array( $body['data'] ) || count( $body['data'] ) > 100 || ! is_bool( $body['truncated'] )
				|| ! array_key_exists( 'scan', $body ) ) {
				return false;
			}
			if ( $body['scan'] !== null && ( ! is_array( $body['scan'] ) || ! isset( $body['scan']['id'], $body['scan']['is_journey'] )
				|| ! is_scalar( $body['scan']['id'] ) || ! is_bool( $body['scan']['is_journey'] )
				|| ! array_key_exists( 'completed_at', $body['scan'] )
				|| ( $body['scan']['completed_at'] !== null && ! is_string( $body['scan']['completed_at'] ) ) ) ) {
				return false;
			}
			if ( $body['scan'] === null && count( $body['data'] ) ) {
				return false;
			}
			foreach ( $body['data'] as $finding ) {
				if ( ! is_array( $finding ) || ! isset( $finding['id'], $finding['message'] )
					|| ! is_scalar( $finding['id'] ) || ! is_string( $finding['message'] )
					|| ! array_key_exists( 'element_identifier', $finding )
					|| ( $finding['element_identifier'] !== null && ! is_string( $finding['element_identifier'] ) )
					|| ( array_key_exists( 'detected_at', $finding ) && $finding['detected_at'] !== null && ! is_string( $finding['detected_at'] ) )
					|| ( array_key_exists( 'journey_step_key', $finding ) && $finding['journey_step_key'] !== null && ! is_string( $finding['journey_step_key'] ) )
					|| ( array_key_exists( 'journey_step_label', $finding ) && $finding['journey_step_label'] !== null && ! is_string( $finding['journey_step_label'] ) ) ) {
					return false;
				}
			}
			return true;
		}
		if ( $resource === 'issues' ) {
			if ( ! isset( $body['data'] ) || ! is_array( $body['data'] ) || count( $body['data'] ) > 50 ) {
				return false;
			}
			foreach ( $body['data'] as $issue ) {
				if ( ! is_array( $issue ) || ! isset( $issue['id'], $issue['rule_key'], $issue['page_url'], $issue['severity'], $issue['status'] )
					|| ! is_scalar( $issue['id'] ) || ! is_string( $issue['rule_key'] ) || ! is_string( $issue['page_url'] ) || ! is_string( $issue['severity'] ) || ! is_string( $issue['status'] ) ) {
					return false;
				}
				foreach ( array( 'description', 'wcag_criteria', 'first_detected_at' ) as $field ) {
					if ( isset( $issue[ $field ] ) && ! is_string( $issue[ $field ] ) ) {
						return false;
					}
				}
			}
			return true;
		}
		if ( $resource === 'risk-summary' ) {
			if ( ! array_key_exists( 'risk_score', $body ) || ( $body['risk_score'] !== null && ! is_numeric( $body['risk_score'] ) )
				|| ! array_key_exists( 'snapshot_date', $body ) || ( $body['snapshot_date'] !== null && ! is_string( $body['snapshot_date'] ) )
				|| ! isset( $body['issue_counts'] ) || ! is_array( $body['issue_counts'] ) ) {
				return false;
			}
			foreach ( array( 'critical', 'high', 'medium', 'low', 'total' ) as $field ) {
				if ( ! isset( $body['issue_counts'][ $field ] ) || ! is_numeric( $body['issue_counts'][ $field ] ) || $body['issue_counts'][ $field ] < 0 ) {
					return false;
				}
			}
			return true;
		}
		return false;
	}

	/** Return data with its fetch time and any refresh error; never cache failures as data. */
	public static function read( $resource, $force = false ) {
		static $results = array();
		if ( ! in_array( $resource, array( 'properties', 'issues', 'risk-summary' ), true ) ) {
			return new WP_Error( 'resource', 'Unsupported resource.' );
		}
		$c = self::configured( $resource !== 'properties' );
		if ( is_wp_error( $c ) ) {
			return $c;
		}
		$key = self::cache_key( $resource, $c );
		if ( ! $force && isset( $results[ $key ] ) ) {
			return $results[ $key ];
		}
		$cached = get_transient( $key );
		if ( ! $force && is_array( $cached ) && isset( $cached['fetched_at'], $cached['data'] ) && empty( $cached['refresh_failed'] ) && time() - $cached['fetched_at'] < self::CACHE_TTL ) {
			return $results[ $key ] = array( 'data' => $cached['data'], 'fetched_at' => $cached['fetched_at'], 'error' => null );
		}
		if ( get_transient( self::backoff_key( $c ) ) ) {
			$result = new WP_Error( 'backoff', 'Requests are temporarily paused after rate limiting. Try again later.' );
		} else {
			$result = self::request( $resource, 'GET', $c );
		}
		if ( is_wp_error( $result ) ) {
			if ( is_array( $cached ) && isset( $cached['data'], $cached['fetched_at'] ) ) {
				$cached['refresh_failed'] = true;
				set_transient( $key, $cached, max( 1, self::STALE_TTL - ( time() - $cached['fetched_at'] ) ) );
				return $results[ $key ] = array( 'data' => $cached['data'], 'fetched_at' => $cached['fetched_at'], 'error' => $result );
			}
			return $results[ $key ] = $result;
		}
		$cached = array( 'data' => $result, 'fetched_at' => time() );
		set_transient( $key, $cached, self::STALE_TTL );
		return $results[ $key ] = array( 'data' => $result, 'fetched_at' => $cached['fetched_at'], 'error' => null );
	}

	/** Normalize only origin casing/default port and fragments; preserve path and query. */
	public static function url_key( $url ) {
		$p = wp_parse_url( $url );
		if ( ! is_array( $p ) || empty( $p['scheme'] ) || empty( $p['host'] ) || isset( $p['user'] ) || isset( $p['pass'] ) ) {
			return false;
		}
		$scheme = strtolower( $p['scheme'] );
		if ( ! in_array( $scheme, array( 'http', 'https' ), true ) ) {
			return false;
		}
		$port = isset( $p['port'] ) ? (int) $p['port'] : ( $scheme === 'https' ? 443 : 80 );
		return $scheme . '://' . strtolower( $p['host'] ) . ':' . $port . ( isset( $p['path'] ) && $p['path'] !== '' ? $p['path'] : '/' ) . ( isset( $p['query'] ) ? '?' . $p['query'] : '' );
	}

	public static function issues_for_url( $issues, $url ) {
		$target = self::url_key( $url );
		if ( $target === false ) {
			return array();
		}
		return array_values( array_filter( $issues, function ( $issue ) use ( $target ) {
			return self::url_key( $issue['page_url'] ) === $target;
		} ) );
	}

	private static function page_for_issue( $issue ) {
		$id = url_to_postid( $issue['page_url'] );
		if ( ! $id || get_post_type( $id ) !== 'page' || get_post_status( $id ) !== 'publish' ) {
			return 0;
		}
		$permalink = get_permalink( $id );
		return $permalink && self::url_key( $issue['page_url'] ) !== false && self::url_key( $issue['page_url'] ) === self::url_key( $permalink ) ? $id : 0;
	}

	private static function authorize( $nonce ) {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You are not allowed to perform this action.', 'a11yengine-wordpress' ), '', array( 'response' => 403 ) );
		}
		check_admin_referer( $nonce );
	}

	private static function notice_and_redirect( $message, $error = false ) {
		set_transient( 'a11ye_notice_' . get_current_user_id(), array( 'message' => $message, 'error' => $error ), 60 );
		wp_safe_redirect( admin_url( 'admin.php?page=a11yengine' ) );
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
		$errors = array();
		foreach ( array( 'properties', 'issues', 'risk-summary' ) as $resource ) {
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
		self::notice_and_redirect( 'Scan ' . $result['scan_id'] . ' queued (pending). Completion and page coverage are not yet known.' );
	}

	public static function menu() {
		add_menu_page( 'Accessibility', 'Accessibility', 'manage_options', 'a11yengine', array( __CLASS__, 'overview' ), 'dashicons-universal-access-alt' );
	}

	private static function display_result_status( $result ) {
		if ( is_wp_error( $result ) ) {
			echo '<p class="notice notice-error inline">' . esc_html( $result->get_error_message() ) . '</p>';
			return false;
		}
		if ( $result['error'] ) {
			echo '<p class="notice notice-error inline">' . esc_html( 'Refresh failed: ' . $result['error']->get_error_message() . ' Showing stale cached data.' ) . '</p>';
		}
		echo '<p>' . esc_html( 'Fetched: ' . wp_date( 'Y-m-d H:i:s T', $result['fetched_at'] ) . ' | API generated: ' . $result['data']['generated_at'] ) . '</p>';
		return true;
	}

	private static function form_open( $action, $nonce ) {
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		echo '<input type="hidden" name="action" value="' . esc_attr( $action ) . '">';
		wp_nonce_field( $nonce );
	}

	public static function overview() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You are not allowed to access this page.', 'a11yengine-wordpress' ) );
		}
		$c = self::connection();
		$notice = get_transient( 'a11ye_notice_' . get_current_user_id() );
		delete_transient( 'a11ye_notice_' . get_current_user_id() );
		echo '<div class="wrap"><h1>Accessibility</h1>';
		if ( is_array( $notice ) ) {
			echo '<div role="status" class="notice ' . ( $notice['error'] ? 'notice-error' : 'notice-success' ) . '"><p>' . esc_html( $notice['message'] ) . '</p></div>';
		}
		echo '<h2>Connection</h2><p>The API key is stored on the WordPress server and grants agency-wide access. Use a key with the wordpress scope.</p>';
		self::form_open( 'a11yengine_connection', 'a11yengine_connection' );
		echo '<p><label for="a11ye-origin">a11yengine HTTPS origin</label><br><input class="regular-text" type="url" required id="a11ye-origin" name="origin" value="' . esc_attr( isset( $c['origin'] ) ? $c['origin'] : '' ) . '" placeholder="https://a11yengine.example"></p>';
		echo '<p><label for="a11ye-key">API key</label><br><input class="regular-text" type="password" id="a11ye-key" name="api_key" autocomplete="new-password"';
		if ( empty( $c['key'] ) ) {
			echo ' required';
		}
		echo '><br><span>Leave blank to keep the existing key. It is never displayed.</span></p>';
		submit_button( 'Save connection' );
		echo '</form>';
		if ( empty( $c['origin'] ) || empty( $c['key'] ) ) {
			echo '</div>';
			return;
		}
		$properties = self::read( 'properties' );
		echo '<h2>Property selection</h2><p>Select the property whose base URL matches this site: <code>' . esc_html( home_url( '/' ) ) . '</code>. Selecting a property is not an API-key access boundary.</p>';
		if ( self::display_result_status( $properties ) ) {
			self::form_open( 'a11yengine_property', 'a11yengine_property' );
			echo '<label for="a11ye-property">Property and base URL</label> <select required id="a11ye-property" name="property_id"><option value="">Select a property</option>';
			foreach ( $properties['data']['data'] as $property ) {
				echo '<option value="' . esc_attr( $property['id'] ) . '"' . selected( isset( $c['property_id'] ) ? $c['property_id'] : '', (string) $property['id'], false ) . '>' . esc_html( $property['name'] . ' (' . $property['base_url'] . ')' ) . '</option>';
			}
			echo '</select>';
			submit_button( 'Confirm property' );
			echo '</form>';
		}
		if ( empty( $c['property_slug'] ) || empty( $c['property_id'] ) ) {
			echo '</div>';
			return;
		}
		echo '<p>Selected property: <strong>' . esc_html( $c['property_slug'] ) . '</strong> (ID ' . esc_html( $c['property_id'] ) . ')</p>';
		self::form_open( 'a11yengine_refresh', 'a11yengine_refresh' );
		submit_button( 'Refresh data', 'secondary' );
		echo '</form>';
		self::form_open( 'a11yengine_scan', 'a11yengine_scan' );
		echo '<p><label><input type="checkbox" name="confirm_scan" value="1" required> I understand this queues a scan of the entire property using its default configuration.</label></p>';
		submit_button( 'Queue property scan', 'secondary' );
		echo '</form><p>Scan requests are queued, not completed. Check a11yengine for progress before requesting another scan.</p>';
		$risk = self::read( 'risk-summary' );
		echo '<h2>Property-wide risk</h2>';
		if ( self::display_result_status( $risk ) ) {
			$data = $risk['data'];
			echo '<p>' . esc_html( $data['risk_score'] === null ? 'No risk snapshot' : 'Risk score: ' . $data['risk_score'] ) . ' | ' . esc_html( $data['snapshot_date'] === null ? 'No snapshot date' : 'Snapshot date: ' . $data['snapshot_date'] ) . '</p><ul>';
			foreach ( $data['issue_counts'] as $severity => $count ) {
				if ( in_array( $severity, array( 'critical', 'high', 'medium', 'low', 'total' ), true ) ) {
					echo '<li>' . esc_html( ucfirst( $severity ) . ': ' . $count ) . '</li>';
				}
			}
			echo '</ul><p>Counts are current when generated; the risk score is from the latest snapshot and may be from a different time.</p>';
		}
		$issues = self::read( 'issues' );
		echo '<h2>Priority issues</h2><p>This list contains at most the top 50 active issues for the entire property. It is not a complete page-level issue count or proof of scan coverage.</p>';
		if ( self::display_result_status( $issues ) ) {
			echo '<p>' . esc_html( count( $issues['data']['data'] ) . ' issues in the fetched priority list.' ) . '</p><h3>Unmatched URLs</h3>';
			$unmatched = array_filter( $issues['data']['data'], function ( $issue ) {
				return ! self::page_for_issue( $issue );
			} );
			if ( ! $unmatched ) {
				echo '<p>No unmatched issues in the fetched list. Coverage remains unknown.</p>';
			} else {
				self::issue_table( $unmatched );
			}
		}
		echo '</div>';
	}

	private static function issue_table( $issues, $post_id = 0 ) {
		echo '<table class="widefat striped"><caption>' . esc_html( $post_id ? 'Priority issues for this page' : 'Unmatched priority issues' ) . '</caption><thead><tr><th scope="col">Issue ID</th><th scope="col">Page URL</th><th scope="col">Rule</th><th scope="col">Severity</th><th scope="col">WCAG</th><th scope="col">Status</th><th scope="col">Description</th><th scope="col">First detected</th>';
		if ( $post_id ) {
			echo '<th scope="col">Location</th>';
		}
		echo '</tr></thead><tbody>';
		foreach ( $issues as $issue ) {
			echo '<tr>';
			foreach ( array( 'id', 'page_url', 'rule_key', 'severity', 'wcag_criteria', 'status', 'description', 'first_detected_at' ) as $field ) {
				echo '<td>' . esc_html( isset( $issue[ $field ] ) ? $issue[ $field ] : 'Not available' ) . '</td>';
			}
			if ( $post_id ) {
				echo '<td>';
				if ( ctype_digit( (string) $issue['id'] ) && (int) $issue['id'] > 0 ) {
					$url = add_query_arg(
						array(
							'a11ye_issue' => (string) $issue['id'],
							'a11ye_nonce' => wp_create_nonce( 'a11yengine_preview_' . $post_id . '_' . $issue['id'] ),
						),
						get_permalink( $post_id )
					);
					echo '<a href="' . esc_url( $url ) . '">' . esc_html( 'Preview locations for issue ' . $issue['id'] ) . '</a>';
				} else {
					echo esc_html( 'Location unavailable.' );
				}
				echo '</td>';
			}
			echo '</tr>';
		}
		echo '</tbody></table>';
	}

	public static function page_columns( $columns ) {
		if ( current_user_can( 'manage_options' ) ) {
			$columns['a11yengine'] = 'Accessibility';
		}
		return $columns;
	}

	public static function page_column( $column, $post_id ) {
		if ( $column !== 'a11yengine' || ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}
		if ( get_post_status( $post_id ) !== 'publish' ) {
			echo esc_html( 'No public permalink; coverage unknown.' );
			return;
		}
		$result = self::read( 'issues' );
		if ( is_wp_error( $result ) ) {
			echo esc_html( 'Issues unavailable: ' . $result->get_error_message() );
			return;
		}
		if ( $result['error'] ) {
			echo esc_html( 'Stale data; refresh failed: ' . $result['error']->get_error_message() ) . '<br>';
		}
		$matched = self::issues_for_url( $result['data']['data'], get_permalink( $post_id ) );
		if ( ! $matched ) {
			echo esc_html( 'No issues in the fetched top-50 list; coverage unknown.' );
			return;
		}
		$counts = array_count_values( array_column( $matched, 'severity' ) );
		$parts = array();
		foreach ( $counts as $severity => $count ) {
			$parts[] = $count . ' ' . $severity;
		}
		echo esc_html( count( $matched ) . ' issues in the fetched top-50 list: ' . implode( ', ', $parts ) . '. Coverage unknown.' );
		echo ' <a href="' . esc_url( get_edit_post_link( $post_id ) . '#a11yengine-page' ) . '">' . esc_html__( 'View accessibility details for this page', 'a11yengine-wordpress' ) . '</a>';
	}

	public static function add_page_box( $post ) {
		if ( current_user_can( 'manage_options' ) && current_user_can( 'edit_post', $post->ID ) ) {
			add_meta_box( 'a11yengine-page', 'Accessibility priority issues', array( __CLASS__, 'page_box' ), 'page', 'normal' );
			wp_enqueue_script( 'a11yengine-page-editor', plugin_dir_url( __FILE__ ) . 'preview.js', array(), '1.0.0', true );
		}
	}

	public static function page_box( $post ) {
		if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_post', $post->ID ) ) {
			return;
		}
		echo '<p>At most the top 50 active issues for the property are fetched; page completeness and scan coverage are unknown.</p>';
		if ( get_post_status( $post->ID ) !== 'publish' ) {
			echo '<p>No public permalink; coverage unknown.</p>';
			return;
		}
		$result = self::read( 'issues' );
		if ( ! self::display_result_status( $result ) ) {
			return;
		}
		$issues = self::issues_for_url( $result['data']['data'], get_permalink( $post->ID ) );
		if ( ! $issues ) {
			echo '<p>No issues in the fetched priority list; coverage unknown.</p>';
		} else {
			echo '<p>' . esc_html( count( $issues ) . ' issues in the fetched priority list.' ) . '</p>';
			self::issue_table( $issues, $post->ID );
		}
	}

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
		wp_enqueue_style( 'a11yengine-preview', plugin_dir_url( __FILE__ ) . 'preview.css', array(), '1.0.0' );
		wp_enqueue_script( 'a11yengine-preview', plugin_dir_url( __FILE__ ) . 'preview.js', array(), '1.0.0', true );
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

A11yEngine_WordPress::register();
