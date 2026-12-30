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

	/** Public content with an editing screen: posts, pages and public custom post types. */
	private static function post_types() {
		return array_values( array_diff( get_post_types( array( 'public' => true, 'show_ui' => true ) ), array( 'attachment' ) ) );
	}

	private static function page_for_issue( $issue ) {
		$id = url_to_postid( $issue['page_url'] );
		if ( ! $id || ! in_array( get_post_type( $id ), self::post_types(), true ) || get_post_status( $id ) !== 'publish' ) {
			return 0;
		}
		$permalink = get_permalink( $id );
		return $permalink && self::url_key( $issue['page_url'] ) !== false && self::url_key( $issue['page_url'] ) === self::url_key( $permalink ) ? $id : 0;
	}
}
