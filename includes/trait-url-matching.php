<?php

defined( 'ABSPATH' ) || exit;

trait A11yEngine_Url_Matching {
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
}
