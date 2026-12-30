<?php

defined( 'ABSPATH' ) || exit;

trait A11yEngine_Page_Integration {
	private static $column_posts = array();

	public static function page_columns( $columns ) {
		if ( current_user_can( 'manage_options' ) ) {
			$columns['a11yengine'] = 'Accessibility';
		}
		return $columns;
	}

	/** Rows are collected and counted in one batched request when the page finishes rendering. */
	public static function page_column( $column, $post_id ) {
		if ( $column !== 'a11yengine' || ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}
		self::enqueue_ui();
		echo '<div id="' . esc_attr( 'a11ye-column-' . $post_id ) . '" data-a11ye-view="column"><noscript><p>Enable JavaScript to use the Accessibility integration.</p></noscript></div>';
		self::$column_posts[] = (int) $post_id;
		if ( wp_doing_ajax() ) {
			self::render_column_data();
		}
	}

	public static function render_column_data() {
		$post_ids = array_unique( self::$column_posts );
		self::$column_posts = array();
		if ( ! $post_ids ) {
			return;
		}
		foreach ( self::column_payloads( $post_ids ) as $post_id => $payload ) {
			self::render_data( 'column', $payload, 'a11ye-column-' . $post_id );
		}
	}

	private static function column_payloads( $post_ids ) {
		$payloads = array();
		$urls = array();
		foreach ( $post_ids as $post_id ) {
			if ( get_post_status( $post_id ) !== 'publish' ) {
				$payloads[ $post_id ] = array( 'message' => 'No public permalink; coverage unknown.', 'total' => null, 'editorUrl' => null );
			} else {
				$urls[ $post_id ] = get_permalink( $post_id );
			}
		}
		$unique = array_values( array_unique( $urls ) );
		sort( $unique );
		$counts = array();
		$errors = array();
		foreach ( array_chunk( $unique, 100 ) as $chunk ) {
			$result = self::read( 'page-counts', false, array( 'urls' => $chunk ) );
			foreach ( $chunk as $url ) {
				if ( is_wp_error( $result ) ) {
					$errors[ $url ] = 'Issues unavailable: ' . $result->get_error_message();
				} elseif ( $result['error'] ) {
					$errors[ $url ] = 'Stale data; refresh failed: ' . $result['error']->get_error_message();
				}
			}
			if ( ! is_wp_error( $result ) ) {
				foreach ( $result['data']['data'] as $item ) {
					$counts[ $item['url'] ] = $item['counts'];
				}
			}
		}
		foreach ( $urls as $post_id => $url ) {
			$message = isset( $errors[ $url ] ) ? $errors[ $url ] : '';
			$total = isset( $counts[ $url ] ) ? $counts[ $url ]['total'] : null;
			$editor_url = null;
			if ( $total === 0 ) {
				$message .= ' No active issues matched this URL; coverage unknown.';
			} elseif ( $total !== null ) {
				$parts = array();
				foreach ( array( 'critical', 'high', 'medium', 'low' ) as $severity ) {
					if ( $counts[ $url ][ $severity ] ) {
						$parts[] = $counts[ $url ][ $severity ] . ' ' . $severity;
					}
				}
				$message .= ' ' . $total . ( $total === 1 ? ' active issue: ' : ' active issues: ' ) . implode( ', ', $parts ) . '. Coverage unknown.';
				$editor_url = get_edit_post_link( $post_id, 'raw' ) . '#a11yengine-page';
			}
			$payloads[ $post_id ] = array( 'message' => trim( $message ), 'total' => $total, 'editorUrl' => $editor_url );
		}
		return $payloads;
	}

	public static function add_page_box( $post ) {
		if ( current_user_can( 'manage_options' ) && current_user_can( 'edit_post', $post->ID ) ) {
			add_meta_box( 'a11yengine-page', 'Accessibility issues', array( __CLASS__, 'page_box' ), 'page', 'normal' );
			self::enqueue_ui();
		}
	}

	public static function page_box( $post ) {
		if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_post', $post->ID ) ) {
			return;
		}
		$published = get_post_status( $post->ID ) === 'publish';
		$result = null;
		$all_url = null;
		if ( $published && self::property_selected() ) {
			$permalink = get_permalink( $post->ID );
			$result = self::ui_result( self::read( 'issue-list?' . http_build_query( array( 'per_page' => 50, 'page_url' => $permalink ), '', '&', PHP_QUERY_RFC3986 ) ) );
			if ( $result['data'] !== null ) {
				$result['data']['data'] = self::ui_issues( $result['data']['data'], $post->ID );
			}
			$all_url = self::screen_url( 'issues', array( 'page_url' => $permalink ) );
		}
		self::render_ui( 'page', array( 'published' => $published, 'result' => $result, 'allUrl' => $all_url ), 'a11ye-page-' . $post->ID );
	}
}
