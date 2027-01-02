<?php

defined( 'ABSPATH' ) || exit;

trait A11yEngine_Page_Integration {
	private static $column_posts = array();

	public static function register_post_columns() {
		foreach ( self::post_types() as $type ) {
			add_filter( 'manage_' . $type . '_posts_columns', array( __CLASS__, 'page_columns' ) );
			add_action( 'manage_' . $type . '_posts_custom_column', array( __CLASS__, 'page_column' ), 10, 2 );
		}
	}

	/** Editors see results once an administrator has connected a property. */
	private static function shows_editorial_tools() {
		return current_user_can( 'manage_options' ) || self::property_selected();
	}

	public static function page_columns( $columns ) {
		if ( self::shows_editorial_tools() ) {
			$columns['a11yengine'] = 'Accessibility';
		}
		return $columns;
	}

	/** Rows are collected and counted in one batched request when the page finishes rendering. */
	public static function page_column( $column, $post_id ) {
		if ( $column !== 'a11yengine' || ! self::shows_editorial_tools() || ! current_user_can( 'edit_post', $post_id ) ) {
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
		$unmatched = array_filter( $counts, static function ( $count ) {
			return $count['total'] === 0;
		} );
		$mismatch = $unmatched ? self::url_mismatch() : null;
		$history = $counts ? self::read( 'scans' ) : null;
		$scans = $history === null || is_wp_error( $history ) ? array() : $history['data']['data'];
		foreach ( $urls as $post_id => $url ) {
			$message = isset( $errors[ $url ] ) ? $errors[ $url ] : '';
			$total = isset( $counts[ $url ] ) ? $counts[ $url ]['total'] : null;
			$editor_url = null;
			if ( $total === 0 ) {
				$message .= ' No active issues matched this URL; coverage unknown.';
				if ( $mismatch ) {
					$message .= ' The A11yEngine property address differs from this site, so issues cannot be matched.';
				}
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
			if ( $total !== null && $scans && self::freshness( $scans, $post_id, $url )['edited'] ) {
				$message .= ' Edited since the last scan; results may be outdated.';
			}
			$payloads[ $post_id ] = array( 'message' => trim( $message ), 'total' => $total, 'editorUrl' => $editor_url );
		}
		return $payloads;
	}

	public static function add_page_box( $post_type, $post ) {
		if ( ! $post instanceof WP_Post || ! in_array( $post_type, self::post_types(), true )
			|| ! self::shows_editorial_tools() || ! current_user_can( 'edit_post', $post->ID ) ) {
			return;
		}
		$screen = get_current_screen();
		if ( $screen && $screen->is_block_editor() ) {
			return;
		}
		add_meta_box( 'a11yengine-page', 'A11yEngine accessibility', array( __CLASS__, 'page_box' ), $post_type, 'side' );
		self::enqueue_ui();
	}

	public static function page_box( $post ) {
		self::render_page_panel( $post, 'classic' );
	}

	private static function sidebar_post() {
		global $post;
		$screen = get_current_screen();
		if ( ! $screen || $screen->base !== 'post' || ! $screen->is_block_editor() || ! $post instanceof WP_Post
			|| ! in_array( get_post_type( $post->ID ), self::post_types(), true )
			|| ! self::shows_editorial_tools() || ! current_user_can( 'edit_post', $post->ID ) ) {
			return null;
		}
		return $post;
	}

	public static function enqueue_page_sidebar() {
		if ( ! self::sidebar_post() ) {
			return;
		}
		self::enqueue_ui();
		$path = dirname( A11YENGINE_WORDPRESS_FILE ) . '/js/editor-sidebar.js';
		if ( ! is_file( $path ) ) {
			wp_die( esc_html__( 'The accessibility editor sidebar is missing. Reinstall the complete plugin package.', 'a11yengine-wordpress' ) );
		}
		wp_enqueue_script( 'a11yengine-editor-sidebar', plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'js/editor-sidebar.js', array( 'a11yengine-ui', 'wp-plugins', 'wp-edit-post', 'wp-element', 'wp-data', 'wp-dom-ready' ), (string) filemtime( $path ), true );
	}

	public static function render_page_sidebar() {
		$post = self::sidebar_post();
		if ( ! $post ) {
			return;
		}
		echo '<div hidden id="a11ye-sidebar-storage">';
		self::render_page_panel( $post, 'block' );
		echo '</div>';
	}

	private static function render_page_panel( $post, $editor ) {
		if ( ! self::shows_editorial_tools() || ! current_user_can( 'edit_post', $post->ID ) ) {
			return;
		}
		$published = get_post_status( $post->ID ) === 'publish';
		$data = array(
			'published' => $published,
			'postId' => (int) $post->ID,
			'editor' => $editor,
			'logoUrl' => plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'favicon.svg',
			'result' => null,
			'counts' => null,
			'allUrl' => null,
			'priorities' => null,
			'clusters' => null,
			'content' => null,
			'freshness' => null,
			'rescan' => null,
			'urlMismatch' => null,
			'webmcp' => null,
		);
		if ( $published && self::property_selected() ) {
			if ( self::webmcp_enabled() ) {
				$data['webmcp'] = array(
					'ajaxUrl' => admin_url( 'admin-ajax.php' ),
					'nonce' => wp_create_nonce( 'a11yengine_webmcp_read_' . $post->ID ),
				);
			}
			$permalink = get_permalink( $post->ID );
			$query = static function ( $args ) {
				return http_build_query( $args, '', '&', PHP_QUERY_RFC3986 );
			};
			$data['result'] = self::ui_result( self::read( 'issue-list?' . $query( array( 'per_page' => 50, 'page_url' => $permalink ) ) ) );
			$data['allUrl'] = current_user_can( 'manage_options' ) ? self::screen_url( 'issues', array( 'page_url' => $permalink ) ) : null;
			// Skip the remaining requests when the app cannot be reached at all.
			if ( $data['result']['data'] !== null ) {
				$data['result']['data']['data'] = self::ui_issues( $data['result']['data']['data'], $post->ID );
				$filter = '?' . $query( array( 'page_url' => $permalink ) );
				$data['priorities'] = self::ui_result( self::linked_report( 'risk-priorities' . $filter ) );
				$data['clusters'] = self::ui_result( self::linked_report( 'issue-clusters' . $filter ) );
				$data['content'] = self::ui_result( self::linked_report( 'content-audit' . $filter ) );
				$data['urlMismatch'] = $data['result']['data']['data'] ? null : self::url_mismatch();
				$history = self::read( 'scans' );
				if ( ! is_wp_error( $history ) ) {
					$data['freshness'] = self::freshness( $history['data']['data'], $post->ID, $permalink );
				}
				$data['counts'] = self::ui_result( self::read( 'page-counts', false, array( 'urls' => array( $permalink ) ) ) );
			}
			if ( self::can_rescan( $post->ID ) ) {
				$data['rescan'] = array(
					'ajaxUrl' => admin_url( 'admin-ajax.php' ),
					'nonce' => wp_create_nonce( 'a11yengine_page_scan_' . $post->ID ),
				);
			}
		}
		self::render_ui( 'page', $data, 'a11ye-page-' . $post->ID );
	}
}
