<?php

defined( 'ABSPATH' ) || exit;

trait A11yEngine_Preview {
	public static function prepare_preview() {
		if ( ! isset( $_GET['a11ye_issue'] ) ) {
			return;
		}
		self::private_frontend_response();
		$post_id = get_queried_object_id();
		$issue = is_string( $_GET['a11ye_issue'] ) ? wp_unslash( $_GET['a11ye_issue'] ) : '';
		$nonce = isset( $_GET['a11ye_nonce'] ) && is_string( $_GET['a11ye_nonce'] ) ? wp_unslash( $_GET['a11ye_nonce'] ) : '';
		if ( ! is_singular( self::post_types() ) || get_post_status( $post_id ) !== 'publish'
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
		self::annotate_blocks( $post_id );
		add_action( 'wp_footer', array( __CLASS__, 'render_preview' ), 5 );
		wp_enqueue_style( 'a11yengine-preview', plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'css/preview.css', array(), (string) filemtime( dirname( A11YENGINE_WORDPRESS_FILE ) . '/css/preview.css' ) );
		self::enqueue_ui();
	}

	private static function private_frontend_response() {
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}
		if ( headers_sent() ) {
			wp_die( esc_html__( 'The accessibility view cannot be shown because private response headers could not be sent.', 'a11yengine-wordpress' ), '', array( 'response' => 500 ) );
		}
		nocache_headers();
		header( 'Cache-Control: private, no-store, max-age=0', true );
		header( 'Referrer-Policy: no-referrer', true );
		header( 'X-Robots-Tag: noindex, nofollow', true );
	}

	public static function frontend_issues_toolbar( $bar ) {
		$post_id = get_queried_object_id();
		if ( is_admin() || ! is_singular( self::post_types() ) || get_post_status( $post_id ) !== 'publish'
			|| ! current_user_can( 'edit_post', $post_id ) || ! self::shows_editorial_tools() ) {
			return;
		}
		$bar->add_node( array(
			'id' => 'a11yengine-page-issues',
			'title' => '<img class="a11ye-toolbar-icon" src="' . esc_url( plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'favicon.svg' ) . '" alt="" width="20" height="20" /> A11yengine',
			'href' => self::frontend_issues_url( $post_id, 1 ),
		) );
	}

	private static function frontend_position() {
		$position = get_option( self::FRONTEND_POSITION_OPTION, 'right' );
		if ( ! in_array( $position, array( 'left', 'center', 'right' ), true ) ) {
			error_log( 'A11yEngine: Invalid frontend launcher position; using bottom right.' );
			return 'right';
		}
		return $position;
	}

	public static function prepare_frontend_launcher() {
		$post_id = get_queried_object_id();
		if ( is_admin() || isset( $_GET['a11ye_issue'] )
			|| ! is_singular( self::post_types() ) || get_post_status( $post_id ) !== 'publish'
			|| ! current_user_can( 'edit_post', $post_id ) || ! self::shows_editorial_tools() ) {
			return;
		}
		add_action( 'wp_footer', array( __CLASS__, 'render_frontend_launcher' ), 5 );
		wp_enqueue_style( 'a11yengine-preview', plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'css/preview.css', array(), (string) filemtime( dirname( A11YENGINE_WORDPRESS_FILE ) . '/css/preview.css' ) );
		self::enqueue_ui();
	}

	public static function render_frontend_launcher() {
		$post_id = get_queried_object_id();
		self::render_ui( 'frontend-launcher', array(
			'postId' => (int) $post_id,
			'nonce' => wp_create_nonce( 'a11yengine_page_issues_' . $post_id ),
			'ajaxUrl' => admin_url( 'admin-ajax.php' ),
			'logoUrl' => plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'launcher-favicon.svg',
			'position' => self::frontend_position(),
			'initialIssues' => self::$frontend_issues,
		), 'a11ye-frontend-launcher' );
	}

	public static function frontend_issues_ajax() {
		nocache_headers();
		header( 'Cache-Control: private, no-store, max-age=0', true );
		$post_id = isset( $_POST['post_id'] ) && is_string( $_POST['post_id'] ) && ctype_digit( $_POST['post_id'] ) ? (int) $_POST['post_id'] : 0;
		$page = isset( $_POST['page'] ) && is_string( $_POST['page'] ) ? wp_unslash( $_POST['page'] ) : '';
		if ( ! $post_id || ! current_user_can( 'edit_post', $post_id ) || ! self::shows_editorial_tools() ) {
			wp_send_json_error( array( 'message' => 'You are not allowed to view issues for this page.' ), 403 );
		}
		if ( ! check_ajax_referer( 'a11yengine_page_issues_' . $post_id, '_wpnonce', false ) ) {
			wp_send_json_error( array( 'message' => 'Your session has expired. Reload the page before trying again.' ), 403 );
		}
		if ( ! in_array( get_post_type( $post_id ), self::post_types(), true ) || get_post_status( $post_id ) !== 'publish'
			|| ! preg_match( '/^[1-9][0-9]{0,5}$/D', $page ) ) {
			wp_send_json_error( array( 'message' => 'Choose a valid results page for published content.' ), 400 );
		}
		$url = get_permalink( $post_id );
		if ( ! is_string( $url ) || self::url_key( $url ) === false ) {
			wp_send_json_error( array( 'message' => 'This page does not have a valid public permalink.' ), 400 );
		}
		wp_send_json_success( self::frontend_issues_data( $post_id, $page ) );
	}

	private static function frontend_issues_url( $post_id, $page ) {
		return add_query_arg( array(
			'a11ye_page_issues' => wp_create_nonce( 'a11yengine_page_issues_' . $post_id ),
			'a11ye_issue_page' => $page,
		), get_permalink( $post_id ) );
	}

	public static function prepare_frontend_issues() {
		if ( ! isset( $_GET['a11ye_page_issues'] ) ) {
			return;
		}
		self::private_frontend_response();
		$post_id = get_queried_object_id();
		$nonce = is_string( $_GET['a11ye_page_issues'] ) ? wp_unslash( $_GET['a11ye_page_issues'] ) : '';
		$page = isset( $_GET['a11ye_issue_page'] ) && is_string( $_GET['a11ye_issue_page'] ) ? wp_unslash( $_GET['a11ye_issue_page'] ) : '1';
		if ( isset( $_GET['a11ye_issue'] ) || ! is_singular( self::post_types() ) || get_post_status( $post_id ) !== 'publish'
			|| ! current_user_can( 'edit_post', $post_id ) || ! wp_verify_nonce( $nonce, 'a11yengine_page_issues_' . $post_id )
			|| ! preg_match( '/^[1-9][0-9]{0,5}$/D', $page ) ) {
			wp_die( esc_html__( 'You are not allowed to view these page issues.', 'a11yengine-wordpress' ), '', array( 'response' => 403 ) );
		}

		self::$frontend_issues = self::frontend_issues_data( $post_id, $page );
	}

	private static function frontend_issues_data( $post_id, $page ) {
		$url = get_permalink( $post_id );
		$query = http_build_query( array( 'page' => (int) $page, 'per_page' => 50, 'page_url' => $url ), '', '&', PHP_QUERY_RFC3986 );
		$issues = self::ui_result( self::read( 'issue-list?' . $query ) );
		$counts = self::ui_result( self::read( 'page-counts', false, array( 'urls' => array( $url ) ) ) );
		$editor_url = get_edit_post_link( $post_id, 'raw' );
		$previous = null;
		$next = null;
		if ( $issues['data'] !== null ) {
			$issues['data']['data'] = self::ui_issues( $issues['data']['data'], $post_id );
			$meta = $issues['data']['meta'];
			$previous = $meta['page'] > 1 ? self::frontend_issues_url( $post_id, $meta['page'] - 1 ) : null;
			$next = $meta['page'] < $meta['last_page'] ? self::frontend_issues_url( $post_id, $meta['page'] + 1 ) : null;
		}
		return array(
			'issues' => $issues,
			'counts' => $counts,
			'previousUrl' => $previous,
			'nextUrl' => $next,
			'closeUrl' => $url,
			'editorUrl' => is_string( $editor_url ) ? $editor_url . '#a11yengine-page' : null,
		);
	}

	public static function render_preview() {
		$post_id = get_queried_object_id();
		$editor_url = get_edit_post_link( $post_id, 'raw' );
		if ( ! is_string( $editor_url ) ) {
			$editor_url = get_permalink( $post_id );
		} else {
			$editor_url .= '#a11yengine-page';
		}
		self::render_ui( 'preview', array(
			'issueId' => (int) wp_unslash( $_GET['a11ye_issue'] ),
			'postId' => (int) $post_id,
			'editorUrl' => $editor_url,
			'error' => is_wp_error( self::$preview ) ? self::$preview->get_error_message() : null,
			'preview' => is_wp_error( self::$preview ) ? null : self::$preview,
			'elements' => self::element_context( $post_id ),
			'rescan' => self::can_rescan( $post_id ) ? array(
				'ajaxUrl' => admin_url( 'admin-ajax.php' ),
				'nonce' => wp_create_nonce( 'a11yengine_page_scan_' . $post_id ),
			) : null,
		), 'a11ye-preview' );
	}
}
