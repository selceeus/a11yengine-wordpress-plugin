<?php

defined( 'ABSPATH' ) || exit;

/** Scan history, freshness, page rescans and report generation. */
trait A11yEngine_Activity {
	private static function report_labels() {
		return array(
			'issue-clusters' => 'Issue Clusters',
			'risk-priorities' => 'Risk Priorities',
			'content-audit' => 'Content Audit',
		);
	}

	/** Cached reads are invalidated together after work is queued. */
	private static function invalidate_reads() {
		update_option( self::GENERATION, (int) get_option( self::GENERATION, 0 ) + 1, false );
	}

	/** Whether a scan covers the whole site or exactly this page. */
	private static function scan_includes( $scan, $url ) {
		return $scan['scope'] === 'site'
			|| ( $scan['scope'] === 'page' && $scan['target_url'] !== null && self::url_key( $scan['target_url'] ) === self::url_key( $url ) );
	}

	/**
	 * Describe how current the results are for one published post.
	 *
	 * @param array $scans Newest first.
	 * @return array{lastScanAt: string|null, edited: bool, active: bool}
	 */
	private static function freshness( $scans, $post_id, $url ) {
		$last = null;
		$active = false;
		foreach ( $scans as $scan ) {
			if ( ! self::scan_includes( $scan, $url ) ) {
				continue;
			}
			$active = $active || $scan['active'];
			if ( $last === null && $scan['status'] === 'completed' ) {
				$last = $scan;
			}
		}
		$edited = false;
		if ( $last !== null ) {
			// A scan reflects the page as it was when the scan started.
			$scanned = strtotime( (string) ( $last['started_at'] ? $last['started_at'] : $last['completed_at'] ) );
			$modified = strtotime( get_post_field( 'post_modified_gmt', $post_id ) . ' UTC' );
			$edited = $scanned && $modified && $modified > $scanned;
		}
		return array(
			'lastScanAt' => $last === null ? null : $last['completed_at'],
			'edited' => $edited,
			'active' => $active,
		);
	}

	private static function can_rescan( $post_id ) {
		return current_user_can( 'edit_post', $post_id ) && current_user_can( 'edit_others_posts' );
	}

	public static function page_scan() {
		$post_id = isset( $_POST['post_id'] ) && is_string( $_POST['post_id'] ) && ctype_digit( $_POST['post_id'] ) ? (int) $_POST['post_id'] : 0;
		$fail = static function ( $message, $status = 400 ) {
			wp_send_json_error( array( 'message' => $message ), $status );
		};
		if ( ! $post_id || ! self::can_rescan( $post_id ) ) {
			return $fail( 'You are not allowed to rescan this page.', 403 );
		}
		if ( ! check_ajax_referer( 'a11yengine_page_scan_' . $post_id, '_wpnonce', false ) ) {
			return $fail( 'Your session has expired. Reload the page before trying again.', 403 );
		}
		if ( ! in_array( get_post_type( $post_id ), self::post_types(), true ) || get_post_status( $post_id ) !== 'publish' ) {
			return $fail( 'Only published content can be scanned.' );
		}
		$c = self::configured( true );
		if ( is_wp_error( $c ) ) {
			return $fail( $c->get_error_message() );
		}
		if ( get_transient( self::backoff_key( $c ) ) ) {
			return $fail( 'Requests are temporarily paused after rate limiting. Try again later.', 429 );
		}
		$result = self::request( 'scans', 'POST', $c, array( 'target_url' => get_permalink( $post_id ) ) );
		if ( is_wp_error( $result ) ) {
			return $fail( 'Scan request failed: ' . $result->get_error_message() );
		}
		self::invalidate_reads();
		wp_send_json_success( array(
			'scanId' => (int) $result['scan_id'],
			'status' => $result['status'],
			'message' => ! empty( $result['duplicate'] )
				? 'A scan of this page is already queued or running (scan ' . $result['scan_id'] . ').'
				: 'Scan ' . $result['scan_id'] . ' queued. Existing results remain visible until it completes.',
		) );
	}

	public static function page_scan_status() {
		$post_id = isset( $_POST['post_id'] ) && is_string( $_POST['post_id'] ) && ctype_digit( $_POST['post_id'] ) ? (int) $_POST['post_id'] : 0;
		$scan_id = isset( $_POST['scan_id'] ) && is_string( $_POST['scan_id'] ) && preg_match( '/^[1-9][0-9]*$/D', $_POST['scan_id'] ) ? $_POST['scan_id'] : '';
		$fail = static function ( $message, $status = 400 ) {
			wp_send_json_error( array( 'message' => $message ), $status );
		};
		if ( ! $post_id || ! self::can_rescan( $post_id ) ) {
			return $fail( 'You are not allowed to check this page scan.', 403 );
		}
		if ( ! check_ajax_referer( 'a11yengine_page_scan_' . $post_id, '_wpnonce', false ) ) {
			return $fail( 'Your session has expired. Reload the page before trying again.', 403 );
		}
		if ( ! $scan_id || ! in_array( get_post_type( $post_id ), self::post_types(), true ) || get_post_status( $post_id ) !== 'publish' ) {
			return $fail( 'Choose a valid scan for published content.' );
		}
		$url = get_permalink( $post_id );
		if ( ! is_string( $url ) || self::url_key( $url ) === false ) {
			return $fail( 'This page does not have a valid public permalink.' );
		}
		$c = self::configured( true );
		if ( is_wp_error( $c ) ) {
			return $fail( $c->get_error_message() );
		}
		if ( get_transient( self::backoff_key( $c ) ) ) {
			return $fail( 'Requests are temporarily paused after rate limiting. Try again later.', 429 );
		}
		$response = self::request( 'scans/' . $scan_id, 'GET', $c );
		if ( is_wp_error( $response ) ) {
			return $fail( 'Scan status could not be checked: ' . $response->get_error_message() );
		}
		$scan = $response['data'];
		if ( $scan['scope'] !== 'page' || $scan['target_url'] === null || self::url_key( $scan['target_url'] ) !== self::url_key( $url ) ) {
			return $fail( 'The scan does not match this page.', 403 );
		}
		$data = array(
			'scanId' => (int) $scan['id'],
			'status' => $scan['status'],
			'stalled' => $scan['stalled'],
			'result' => null,
			'freshness' => null,
			'refreshError' => null,
		);
		if ( $scan['status'] === 'completed' ) {
			$query = http_build_query( array( 'per_page' => 50, 'page_url' => $url ), '', '&', PHP_QUERY_RFC3986 );
			$resource = 'issue-list?' . $query;
			$result = self::read( $resource, true );
			if ( is_wp_error( $result ) || $result['error'] ) {
				$error = is_wp_error( $result ) ? $result : $result['error'];
				$data['refreshError'] = $error->get_error_message();
			} else {
				$matches = true;
				foreach ( $result['data']['data'] as $issue ) {
					if ( self::url_key( $issue['page_url'] ) !== self::url_key( $url ) ) {
						$matches = false;
						break;
					}
				}
				if ( ! $matches ) {
					delete_transient( self::cache_key( $resource, $c ) );
					$data['refreshError'] = 'The refreshed issues do not match this page.';
				} else {
					$data['result'] = self::ui_result( $result );
					$data['result']['data']['data'] = self::ui_issues( $data['result']['data']['data'], $post_id );
					$data['freshness'] = self::freshness( array( $scan ), $post_id, $url );
				}
			}
		}
		wp_send_json_success( $data );
	}

	private static function issue_statuses() {
		return array(
			'open'           => 'Open',
			'in_progress'    => 'In progress',
			'resolved'       => 'Resolved',
			'ignored'        => 'Ignored',
			'false_positive' => 'False positive',
		);
	}

	public static function issue_status() {
		$fail = static function ( $message, $status = 400 ) {
			wp_send_json_error( array( 'message' => $message ), $status );
		};
		if ( ! current_user_can( 'manage_options' ) ) {
			return $fail( 'You are not allowed to change issue statuses.', 403 );
		}
		if ( ! check_ajax_referer( 'a11yengine_issue_status', '_wpnonce', false ) ) {
			return $fail( 'Your session has expired. Reload the page before trying again.', 403 );
		}
		$issue_id = isset( $_POST['issue_id'] ) && is_string( $_POST['issue_id'] ) && ctype_digit( $_POST['issue_id'] ) ? (int) $_POST['issue_id'] : 0;
		$status = isset( $_POST['status'] ) && is_string( $_POST['status'] ) ? wp_unslash( $_POST['status'] ) : '';
		$statuses = self::issue_statuses();
		if ( $issue_id < 1 || ! isset( $statuses[ $status ] ) ) {
			return $fail( 'Choose a valid issue and status.' );
		}
		$c = self::configured( true );
		if ( is_wp_error( $c ) ) {
			return $fail( $c->get_error_message() );
		}
		if ( get_transient( self::backoff_key( $c ) ) ) {
			return $fail( 'Requests are temporarily paused after rate limiting. Try again later.', 429 );
		}
		$result = self::request( 'issues/' . $issue_id . '/status', 'POST', $c, array( 'status' => $status ) );
		if ( is_wp_error( $result ) ) {
			return $fail( 'Status was not confirmed: ' . $result->get_error_message() );
		}
		self::invalidate_reads();
		delete_transient( self::cache_key( 'risk-summary', $c ) );
		wp_send_json_success( array( 'message' => 'Issue ' . $issue_id . ' saved as ' . $statuses[ $status ] . '.' ) );
	}

	public static function generate_report() {
		self::authorize( 'a11yengine_generate' );
		$resource = isset( $_POST['report'] ) && is_string( $_POST['report'] ) ? wp_unslash( $_POST['report'] ) : '';
		$labels = self::report_labels();
		if ( ! isset( $labels[ $resource ] ) ) {
			self::notice_and_redirect( 'Choose an analysis to generate.', true );
		}
		$c = self::configured( true );
		if ( is_wp_error( $c ) ) {
			self::notice_and_redirect( $c->get_error_message(), true );
		}
		if ( get_transient( self::backoff_key( $c ) ) ) {
			self::notice_and_redirect( 'Requests are temporarily paused after rate limiting. Try again later.', true );
		}
		$result = self::request( $resource . '/generate', 'POST', $c );
		if ( is_wp_error( $result ) ) {
			self::notice_and_redirect( $labels[ $resource ] . ' was not requested: ' . $result->get_error_message() . ' Any previous report is unchanged.', true );
		}
		self::invalidate_reads();
		self::notice_and_redirect( $result['duplicate']
			? $labels[ $resource ] . ' is already being generated.'
			: $labels[ $resource ] . ' generation queued. The previous report remains until the new one completes.' );
	}

	private static function scans_data( $notice = null ) {
		$scans = null;
		$reports = array();
		if ( self::property_selected() ) {
			$scans = self::ui_result( self::read( 'scans', true ) );
			foreach ( self::report_labels() as $resource => $label ) {
				$result = $scans['data'] === null ? null : self::ui_result( self::read( $resource, true ) );
				$data = $result === null ? null : $result['data'];
				$reports[] = array(
					'resource' => $resource,
					'label' => $label,
					'attempt' => $data === null ? null : $data['attempt'],
					'generatedAt' => $data === null || $data['report'] === null ? null : $data['report']['generated_at'],
					'hasReport' => $data !== null && $data['report'] !== null,
					'error' => $result === null ? $scans['error'] : ( $result['error'] ? $result['error'] : $result['staleError'] ),
				);
			}
		}
		return array_merge( self::form_data( 'scans', $notice ), array( 'scans' => $scans, 'reports' => $reports ) );
	}

	public static function scans_screen() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You are not allowed to access this page.', 'a11yengine-wordpress' ) );
		}
		self::render_screen( 'scans', self::scans_data( self::take_notice() ) );
	}

	/** Polled by the Scans screen only while work is queued or running. */
	public static function scan_status() {
		self::authorize( 'a11yengine_status' );
		wp_send_json( array( 'success' => true, 'data' => self::scans_data() ) );
	}
}
