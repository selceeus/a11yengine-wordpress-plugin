<?php

defined( 'ABSPATH' ) || exit;

trait A11yEngine_Api {
	public static function connection() {
		$value = get_option( self::OPTION, array() );
		return is_array( $value ) ? $value : array();
	}

	private static function configured( $property = false ) {
		$c = self::connection();
		if ( empty( $c['origin'] ) || empty( $c['key'] ) ) {
			return new WP_Error( 'configuration', 'Configure the a11yengine origin and API key first.' );
		}
		$parts = wp_parse_url( $c['origin'] );
		if ( ! is_array( $parts ) || empty( $parts['scheme'] ) || empty( $parts['host'] ) ) {
			return new WP_Error( 'configuration', 'The configured a11yengine origin is invalid.' );
		}
		if ( strtolower( $parts['scheme'] ) !== 'https' || substr( strtolower( $parts['host'] ), -6 ) === '.local' ) {
			$origin = self::origin( $c['origin'] );
			if ( is_wp_error( $origin ) ) {
				return $origin;
			}
		}
		if ( $property && ( empty( $c['property_slug'] ) || empty( $c['property_id'] ) ) ) {
			return new WP_Error( 'property', 'Select a property first.' );
		}
		return $c;
	}

	private static function local_development_origin( $value ) {
		if ( wp_get_environment_type() !== 'local' || ! defined( 'A11YENGINE_LOCAL_ORIGIN' ) || ! is_string( A11YENGINE_LOCAL_ORIGIN ) ) {
			return false;
		}
		$parts = wp_parse_url( $value );
		if ( ! is_array( $parts ) || empty( $parts['scheme'] ) || empty( $parts['host'] )
			|| ! in_array( strtolower( $parts['scheme'] ), array( 'http', 'https' ), true )
			|| ! preg_match( '/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+local$/iD', $parts['host'] )
			|| isset( $parts['user'] ) || isset( $parts['pass'] ) || isset( $parts['query'] ) || isset( $parts['fragment'] )
			|| ( isset( $parts['path'] ) && $parts['path'] !== '' && $parts['path'] !== '/' ) ) {
			return false;
		}
		return strtolower( untrailingslashit( $value ) ) === strtolower( untrailingslashit( A11YENGINE_LOCAL_ORIGIN ) );
	}

	private static function with_local_http_access( $url, $callback ) {
		$allow_host = function ( $allowed, $host, $candidate ) use ( $url ) {
			return $candidate === $url ? true : $allowed;
		};
		$allow_port = function ( $ports, $host, $candidate ) use ( $url ) {
			$parts = wp_parse_url( $url );
			if ( $candidate === $url && is_array( $ports ) && isset( $parts['port'] ) ) {
				$ports[] = $parts['port'];
			}
			return $ports;
		};
		add_filter( 'http_request_host_is_external', $allow_host, 10, 3 );
		add_filter( 'http_allowed_safe_ports', $allow_port, 10, 3 );
		try {
			return $callback();
		} finally {
			remove_filter( 'http_request_host_is_external', $allow_host, 10 );
			remove_filter( 'http_allowed_safe_ports', $allow_port, 10 );
		}
	}

	/** Accept a public HTTPS origin or an explicitly configured local development origin. */
	public static function origin( $value ) {
		$value = trim( $value );
		$parts = wp_parse_url( $value );
		$local = self::local_development_origin( $value );
		if ( ! is_array( $parts ) || empty( $parts['host'] ) || ! isset( $parts['scheme'] )
			|| ( ! $local && ( strtolower( $parts['scheme'] ) !== 'https' || substr( strtolower( $parts['host'] ), -6 ) === '.local' ) )
			|| isset( $parts['user'] ) || isset( $parts['pass'] ) || isset( $parts['query'] ) || isset( $parts['fragment'] )
			|| ( isset( $parts['path'] ) && $parts['path'] !== '' && $parts['path'] !== '/' ) ) {
			return new WP_Error( 'origin', 'Enter a public HTTPS origin without a path, credentials, query, or fragment. Local .local origins require local development configuration.' );
		}
		$valid = $local ? self::with_local_http_access( $value, function () use ( $value ) {
			return wp_http_validate_url( $value );
		} ) : wp_http_validate_url( $value );
		if ( ! $valid ) {
			return new WP_Error( 'origin', 'The a11yengine origin could not be validated. Check the hostname, port, and local development configuration.' );
		}
		return untrailingslashit( $value );
	}

	private static function cache_key( $resource, $c, $body = null ) {
		// Filtered and batched reads have many keys, so Refresh invalidates them together.
		$generation = in_array( $resource, array( 'properties', 'risk-summary' ), true ) ? '' : '|' . (int) get_option( self::GENERATION, 0 );
		return 'a11ye_' . md5( get_current_blog_id() . '|' . $c['origin'] . '|' . $c['key'] . '|' . ( isset( $c['property_id'] ) ? $c['property_id'] : '' ) . '|' . ( isset( $c['property_slug'] ) ? $c['property_slug'] : '' ) . '|' . $resource . $generation . ( $body === null ? '' : '|' . wp_json_encode( $body ) ) );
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

	private static function error_for_status( $status, $retry = '', $resource = '' ) {
		if ( $status === 404 && preg_match( '~^(issue-list|page-counts|issue-clusters|risk-priorities|content-audit|scans)\b~', $resource ) ) {
			return new WP_Error( 'remote_http', 'This data is not available. Update the a11yengine app, then check the property selection.' );
		}
		if ( $status === 404 && preg_match( '~^issues/[0-9]+/status$~D', $resource ) ) {
			return new WP_Error( 'remote_http', 'The issue was not found. Update the a11yengine app, then check the property selection.' );
		}
		if ( $status === 422 && $resource === 'scans' ) {
			return new WP_Error( 'remote_http', 'a11yengine rejected the page URL. Its host must match the property base URL in a11yengine.' );
		}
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

	private static function request( $resource, $method, $c, $body = null ) {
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
			$args['body'] = $body === null ? '{}' : wp_json_encode( $body );
		}
		$url = $c['origin'] . self::endpoint( $resource, $c );
		if ( self::local_development_origin( $c['origin'] ) ) {
			$parts = wp_parse_url( $c['origin'] );
			if ( strtolower( $parts['scheme'] ) === 'https' && defined( 'A11YENGINE_LOCAL_CA_FILE' ) ) {
				if ( ! is_string( A11YENGINE_LOCAL_CA_FILE ) || ! is_file( A11YENGINE_LOCAL_CA_FILE ) || ! is_readable( A11YENGINE_LOCAL_CA_FILE ) ) {
					return new WP_Error( 'local_certificate', 'The configured local CA certificate file is not readable. Check A11YENGINE_LOCAL_CA_FILE in wp-config.php.' );
				}
				$args['sslcertificates'] = A11YENGINE_LOCAL_CA_FILE;
			}
			$response = self::with_local_http_access( $url, function () use ( $url, $args ) {
				return wp_safe_remote_request( $url, $args );
			} );
		} else {
			$response = wp_safe_remote_request( $url, $args );
		}
		if ( is_wp_error( $response ) ) {
			return new WP_Error( 'transport', 'Could not reach a11yengine. Check the connection and try again.' );
		}
		$status = wp_remote_retrieve_response_code( $response );
		$expected = array( 200 );
		if ( $method === 'POST' && $resource === 'scans' ) {
			$expected = array( 200, 201 );
		} elseif ( $method === 'POST' && preg_match( '~/generate$~D', $resource ) ) {
			$expected = array( 200, 202 );
		}
		if ( ! in_array( $status, $expected, true ) ) {
			$retry = wp_remote_retrieve_header( $response, 'retry-after' );
			if ( $status === 429 ) {
				$seconds = is_numeric( $retry ) ? (int) $retry : ( strtotime( (string) $retry ) - time() );
				set_transient( self::backoff_key( $c ), true, max( 1, $seconds > 0 ? $seconds : 60 ) );
			}
			return self::error_for_status( $status, is_scalar( $retry ) ? (string) $retry : '', $resource );
		}
		$data = json_decode( wp_remote_retrieve_body( $response ), true );
		if ( ! is_array( $data ) || ! self::valid_response( $resource, $data, $c, $body, $method ) ) {
			return new WP_Error( 'response', 'a11yengine returned an invalid or unexpected response.' );
		}
		return $data;
	}

	private static function valid_response( $resource, $body, $c, $sent = null, $method = 'GET' ) {
		if ( preg_match( '~/generate$~D', $resource ) ) {
			return isset( $body['id'], $body['status'], $body['duplicate'] ) && is_scalar( $body['id'] )
				&& in_array( $body['status'], array( 'pending', 'processing' ), true ) && is_bool( $body['duplicate'] );
		}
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
		if ( $resource === 'scans' && $method === 'POST' ) {
			return isset( $body['scan_id'], $body['status'] ) && is_scalar( $body['scan_id'] ) && preg_match( '/^[1-9][0-9]*$/D', (string) $body['scan_id'] )
				&& in_array( $body['status'], array( 'pending', 'running' ), true ) && ( ! isset( $body['duplicate'] ) || is_bool( $body['duplicate'] ) );
		}
		if ( ! isset( $body['generated_at'] ) || ! is_string( $body['generated_at'] ) ) {
			return false;
		}
		if ( $resource === 'scans' ) {
			return isset( $body['data'] ) && self::valid_scans( $body['data'] );
		}
		if ( $method === 'GET' && preg_match( '~^scans/([1-9][0-9]*)$~D', $resource, $matches ) ) {
			return isset( $body['data'] ) && self::valid_scans( array( $body['data'] ) )
				&& (string) $body['data']['id'] === $matches[1]
				&& in_array( $body['data']['status'], array( 'pending', 'running', 'completed', 'failed' ), true );
		}
		if ( preg_match( '~^issues/([1-9][0-9]*)/status$~D', $resource, $matches ) ) {
			return isset( $body['issue']['id'], $body['issue']['status'] ) && (string) $body['issue']['id'] === $matches[1]
				&& $body['issue']['status'] === $sent['status'];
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
		if ( preg_match( '/^issue-list\?/', $resource ) ) {
			return self::valid_issue_list( $body );
		}
		if ( $resource === 'page-counts' ) {
			return self::valid_page_counts( $body, $sent['urls'] );
		}
		if ( preg_match( '~^(issue-clusters|risk-priorities|content-audit)(\?|$)~D', $resource, $matches ) ) {
			return self::valid_report( $matches[1], $body );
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
	public static function read( $resource, $force = false, $body = null ) {
		static $results = array();
		if ( ! in_array( $resource, array( 'properties', 'risk-summary', 'issue-clusters', 'risk-priorities', 'content-audit', 'scans' ), true )
			&& ! preg_match( '/^(issue-list|issue-clusters|risk-priorities|content-audit)\?[A-Za-z0-9_.~%&=-]*$/D', $resource )
			&& ! ( $resource === 'page-counts' && ! empty( $body['urls'] ) ) ) {
			return new WP_Error( 'resource', 'Unsupported resource.' );
		}
		$c = self::configured( $resource !== 'properties' );
		if ( is_wp_error( $c ) ) {
			return $c;
		}
		$key = self::cache_key( $resource, $c, $body );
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
			$result = self::request( $resource, $body === null ? 'GET' : 'POST', $c, $body );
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
}
