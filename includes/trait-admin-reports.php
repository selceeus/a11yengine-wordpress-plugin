<?php

defined( 'ABSPATH' ) || exit;

/** Read-only Issues, Issue Clusters, Risk Priorities and Content Audit screens. */
trait A11yEngine_Admin_Reports {
	private static function screens() {
		return array(
			'overview' => array( 'a11yengine', 'Overview' ),
			'issues' => array( 'a11yengine-issues', 'Issues' ),
			'clusters' => array( 'a11yengine-clusters', 'Issue Clusters' ),
			'priorities' => array( 'a11yengine-priorities', 'Risk Priorities' ),
			'content' => array( 'a11yengine-content', 'Content Audit' ),
			'scans' => array( 'a11yengine-scans', 'Scans' ),
			'settings' => array( 'a11yengine-settings', 'Settings' ),
		);
	}

	private static function screen_url( $screen, $args = array() ) {
		$screens = self::screens();
		return admin_url( 'admin.php?' . http_build_query( array_merge( array( 'page' => $screens[ $screen ][0] ), $args ), '', '&', PHP_QUERY_RFC3986 ) );
	}

	private static function screen_links() {
		$links = array();
		foreach ( array_keys( self::screens() ) as $screen ) {
			$links[ $screen ] = self::screen_url( $screen );
		}
		return $links;
	}

	private static function property_selected() {
		$c = self::connection();
		return ! empty( $c['origin'] ) && ! empty( $c['key'] ) && ! empty( $c['property_slug'] ) && ! empty( $c['property_id'] );
	}

	private static function render_screen( $view, $data ) {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You are not allowed to access this page.', 'a11yengine-wordpress' ) );
		}
		echo '<div class="wrap">';
		self::render_ui( $view, $data, 'a11ye-' . $view );
		echo '</div>';
	}

	public static function issues_screen() {
		self::render_screen( 'issues', self::issues_screen_data( self::take_notice(), wp_unslash( $_GET ) ) );
	}

	private static function issues_data( $query ) {
		$text = static function ( $name, $limit ) use ( $query ) {
			$value = isset( $query[ $name ] ) && is_string( $query[ $name ] ) ? trim( sanitize_text_field( $query[ $name ] ) ) : '';
			return function_exists( 'mb_substr' ) ? mb_substr( $value, 0, $limit ) : substr( $value, 0, $limit );
		};
		$page_url = isset( $query['page_url'] ) && is_string( $query['page_url'] ) && strlen( $query['page_url'] ) <= 2048 && self::url_key( $query['page_url'] ) !== false ? $query['page_url'] : '';
		$filters = array(
			'search' => $text( 'a11ye_search', 100 ),
			'severity' => in_array( $text( 'severity', 10 ), array( 'critical', 'high', 'medium', 'low' ), true ) ? $text( 'severity', 10 ) : '',
			'status' => in_array( $text( 'status', 20 ), array( 'open', 'in_progress' ), true ) ? $text( 'status', 20 ) : '',
			'page_url' => $page_url,
		);
		$page = isset( $query['paged'] ) && is_string( $query['paged'] ) && ctype_digit( $query['paged'] ) ? max( 1, (int) $query['paged'] ) : 1;
		$form_query = array_filter( array(
			'a11ye_search' => $filters['search'],
			'severity' => $filters['severity'],
			'status' => $filters['status'],
			'page_url' => $filters['page_url'],
			'paged' => (string) $page,
		), 'strlen' );
		$result = null;
		$prev = null;
		$next = null;
		if ( self::property_selected() ) {
			$params = array_merge( array( 'page' => $page, 'per_page' => 20 ), array_filter( $filters, 'strlen' ) );
			$result = self::ui_result( self::read( 'issue-list?' . http_build_query( $params, '', '&', PHP_QUERY_RFC3986 ) ) );
			if ( $result['data'] !== null ) {
				$result['data']['data'] = array_map( array( __CLASS__, 'link_issue' ), $result['data']['data'] );
				$link_args = array_filter( array(
					'a11ye_search' => $filters['search'],
					'severity' => $filters['severity'],
					'status' => $filters['status'],
					'page_url' => $filters['page_url'],
				), 'strlen' );
				$meta = $result['data']['meta'];
				if ( $meta['page'] > 1 ) {
					$prev = self::screen_url( 'issues', array_merge( $link_args, array( 'paged' => min( $meta['page'] - 1, max( 1, $meta['last_page'] ) ) ) ) );
				}
				if ( $meta['page'] < $meta['last_page'] ) {
					$next = self::screen_url( 'issues', array_merge( $link_args, array( 'paged' => $meta['page'] + 1 ) ) );
				}
			}
		}
		return array(
			'configured' => self::property_selected(),
			'links' => self::screen_links(),
			'formAction' => admin_url( 'admin.php' ),
			'filters' => $filters,
			'formQuery' => $form_query,
			'prevUrl' => $prev,
			'nextUrl' => $next,
			'result' => $result,
		);
	}

	private static function issues_screen_data( $notice = null, $query = null ) {
		$data = self::issues_data( is_array( $query ) ? $query : array() );
		return array_merge( self::form_data( 'issues', $notice, $data['formQuery'] ), $data );
	}

	public static function clusters_screen() {
		self::render_screen( 'clusters', self::report_screen_data( 'clusters', 'issue-clusters' ) );
	}

	public static function priorities_screen() {
		self::render_screen( 'priorities', self::report_screen_data( 'priorities', 'risk-priorities' ) );
	}

	public static function content_screen() {
		self::render_screen( 'content', self::report_screen_data( 'content', 'content-audit' ) );
	}

	/** Read a report and add editor and preview links to its items. */
	private static function linked_report( $resource ) {
		$result = self::read( $resource );
		if ( is_wp_error( $result ) || empty( $result['data']['report'] ) ) {
			return $result;
		}
		$name = explode( '?', $resource )[0];
		$report_id = isset( $result['data']['report']['id'] ) ? (string) $result['data']['report']['id'] : '';
		$app_paths = array( 'issue-clusters' => '/issue-clusters/', 'risk-priorities' => '/risk-advisory/', 'content-audit' => '/content-audit/' );
		$result['data']['report']['appUrl'] = ctype_digit( $report_id ) ? self::app_url( $app_paths[ $name ] . $report_id ) : null;
		foreach ( $result['data']['report']['items'] as &$item ) {
			if ( $name === 'issue-clusters' ) {
				$item['issues'] = array_map( array( __CLASS__, 'link_issue' ), $item['issues'] );
				continue;
			}
			$item['issue'] = $item['issue'] === null ? null : self::link_issue( $item['issue'] );
			if ( $name === 'risk-priorities' ) {
				$item['pages'] = array_map( array( __CLASS__, 'page_link' ), $item['pages'] );
			} else {
				$item['page'] = $item['page_url'] === null ? null : self::page_link( $item['page_url'] );
			}
		}
		unset( $item );
		return $result;
	}

	private static function report_data( $resource ) {
		return array(
			'configured' => self::property_selected(),
			'links' => self::screen_links(),
			'result' => self::property_selected() ? self::ui_result( self::linked_report( $resource ) ) : null,
		);
	}

	private static function report_screen_data( $view, $resource, $notice = null ) {
		$data = array_merge( self::form_data( $view, $notice ), self::report_data( $resource ) );
		if ( $view === 'clusters' ) {
			$data['risk'] = ! empty( $data['result']['data']['report'] ) ? self::ui_result( self::read( 'risk-summary' ) ) : null;
		}
		return $data;
	}

	private static function admin_screen_data( $view, $notice = null ) {
		switch ( $view ) {
			case 'overview':
				return self::overview_data( $notice );
			case 'settings':
				return self::settings_data( $notice );
			case 'scans':
				return self::scans_data( $notice );
			case 'issues':
				return self::issues_screen_data( $notice, isset( $_POST ) ? wp_unslash( $_POST ) : array() );
			case 'clusters':
				return self::report_screen_data( 'clusters', 'issue-clusters', $notice );
			case 'priorities':
				return self::report_screen_data( 'priorities', 'risk-priorities', $notice );
			case 'content':
				return self::report_screen_data( 'content', 'content-audit', $notice );
		}
		throw new LogicException( 'Unsupported A11yEngine admin screen.' );
	}

	/** Link a remote URL to an editable, published WordPress page only on an exact match. */
	private static function page_link( $url ) {
		static $pages = array();
		if ( ! isset( $pages[ $url ] ) ) {
			$pages[ $url ] = self::page_for_issue( array( 'page_url' => $url ) );
		}
		$post_id = $pages[ $url ];
		$edit = $post_id && current_user_can( 'edit_post', $post_id ) ? get_edit_post_link( $post_id, 'raw' ) : null;
		return array(
			'url' => $url,
			'editUrl' => $edit ? $edit . '#a11yengine-page' : null,
			'postId' => $edit ? $post_id : 0,
		);
	}

	private static function link_issue( $issue ) {
		$link = self::page_link( $issue['page_url'] );
		$issue = self::ui_issues( array( $issue ), $link['postId'] )[0];
		$issue['editUrl'] = $link['editUrl'];
		return $issue;
	}
}
