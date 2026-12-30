<?php

defined( 'ABSPATH' ) || exit;

/** Explain why issues might not appear. Hosts are compared, never rewritten. */
trait A11yEngine_Diagnostics {
	private static function app_url( $path = '' ) {
		$c = self::connection();
		return empty( $c['origin'] ) ? null : rtrim( $c['origin'], '/' ) . $path;
	}

	private static function site_part( $url ) {
		$key = self::url_key( $url );
		$parts = $key === false ? false : wp_parse_url( $key );
		return $parts ? $parts['scheme'] . '://' . $parts['host'] . ':' . $parts['port'] : false;
	}

	/** Returns both URLs when the selected property can never match this site's permalinks. */
	private static function url_mismatch() {
		if ( ! self::property_selected() ) {
			return null;
		}
		$result = self::read( 'properties' );
		if ( is_wp_error( $result ) ) {
			return null;
		}
		$c = self::connection();
		foreach ( $result['data']['data'] as $property ) {
			if ( (string) $property['id'] !== $c['property_id'] ) {
				continue;
			}
			$remote = self::site_part( $property['base_url'] );
			return $remote !== false && $remote === self::site_part( home_url( '/' ) )
				? null
				: array( 'propertyUrl' => $property['base_url'], 'siteUrl' => home_url( '/' ) );
		}
		return null;
	}

	private static function diagnostics( $properties ) {
		$c = self::connection();
		$checks = array();
		$add = static function ( $label, $ok, $detail ) use ( &$checks ) {
			$checks[] = array( 'label' => $label, 'ok' => $ok, 'detail' => $detail );
		};
		$connected = ! empty( $c['origin'] ) && ! empty( $c['key'] ) && $properties && $properties['data'] !== null && $properties['error'] === null && $properties['staleError'] === null;
		$add( 'Connection', (bool) $connected, $connected ? 'The app responded and accepted the API key.' : 'Save a working origin and API key, then check the error shown above.' );
		$add( 'Property', self::property_selected(), self::property_selected() ? 'Selected: ' . $c['property_slug'] : 'No property is selected.' );
		if ( self::property_selected() ) {
			$mismatch = self::url_mismatch();
			$add( 'Site address', $mismatch === null, $mismatch === null
				? 'The property URL matches this site.'
				: 'The property URL (' . $mismatch['propertyUrl'] . ') differs from this site (' . $mismatch['siteUrl'] . '). Issues only match identical URLs.' );
		}
		$site = wp_parse_url( home_url( '/' ) );
		$app = empty( $c['origin'] ) ? array() : wp_parse_url( $c['origin'] );
		if ( isset( $site['host'], $app['host'] ) && preg_match( '/\.(local|test|localhost)$/i', $site['host'] ) && ! preg_match( '/\.(local|test|localhost)$/i', $app['host'] ) ) {
			$add( 'Scan reachability', false, 'This site uses a local address that a hosted app cannot scan.' );
		}
		$add( 'Your permissions', current_user_can( 'edit_others_posts' ), current_user_can( 'edit_others_posts' )
			? 'You can manage settings and request page rescans.'
			: 'You can manage settings, but page rescans also require permission to edit other people\'s posts.' );

		$unmatched = array();
		if ( $connected && self::property_selected() ) {
			$result = self::read( 'issue-list?per_page=20&page=1' );
			if ( ! is_wp_error( $result ) ) {
				$urls = array_column( $result['data']['data'], 'page_url' );
				$missing = array_filter( $urls, static function ( $url ) {
					return ! self::page_for_issue( array( 'page_url' => $url ) );
				} );
				if ( $urls ) {
					$add( 'Page matching', ! $missing, ( count( $urls ) - count( $missing ) ) . ' of the ' . count( $urls ) . ' highest-priority issues match a published page on this site.' );
				}
				$unmatched = array_values( array_slice( array_unique( $missing ), 0, 5 ) );
			}
		}
		return array( 'checks' => $checks, 'unmatched' => $unmatched );
	}
}
