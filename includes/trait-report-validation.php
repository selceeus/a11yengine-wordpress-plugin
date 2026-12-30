<?php

defined( 'ABSPATH' ) || exit;

/** Strict shape checks for remote list and report responses. */
trait A11yEngine_Report_Validation {
	private static $link_shape = array( 'id' => 'scalar', 'rule_key' => 'string', 'page_url' => 'string', 'severity' => 'string', 'status' => 'string' );

	/** Every field must exist; a leading "?" permits null. */
	private static function has_shape( $value, $shape ) {
		if ( ! is_array( $value ) ) {
			return false;
		}
		foreach ( $shape as $field => $type ) {
			if ( ! array_key_exists( $field, $value ) ) {
				return false;
			}
			$item = $value[ $field ];
			if ( $type[0] === '?' ) {
				if ( $item === null ) {
					continue;
				}
				$type = substr( $type, 1 );
			}
			if ( ( $type === 'string' && ! is_string( $item ) )
				|| ( $type === 'int' && ( ! is_int( $item ) || $item < 0 ) )
				|| ( $type === 'bool' && ! is_bool( $item ) )
				|| ( $type === 'array' && ! is_array( $item ) )
				|| ( $type === 'scalar' && ! is_scalar( $item ) ) ) {
				return false;
			}
		}
		return true;
	}

	private static function all_have_shape( $items, $shape, $limit ) {
		if ( ! is_array( $items ) || count( $items ) > $limit ) {
			return false;
		}
		foreach ( $items as $item ) {
			if ( ! self::has_shape( $item, $shape ) ) {
				return false;
			}
		}
		return true;
	}

	private static function all_strings( $items, $limit ) {
		return is_array( $items ) && count( $items ) <= $limit && count( array_filter( $items, 'is_string' ) ) === count( $items );
	}

	private static function valid_issue_list( $body ) {
		return isset( $body['data'], $body['meta'] )
			&& self::all_have_shape( $body['data'], array_merge( self::$link_shape, array( 'description' => '?string', 'wcag_criteria' => '?string', 'first_detected_at' => '?string' ) ), 50 )
			&& self::has_shape( $body['meta'], array( 'page' => 'int', 'per_page' => 'int', 'total' => 'int', 'last_page' => 'int' ) );
	}

	private static function valid_scans( $scans ) {
		return self::all_have_shape( $scans, array(
			'id' => 'scalar', 'status' => 'string', 'active' => 'bool', 'stalled' => 'bool', 'scope' => 'string', 'target_url' => '?string',
			'pages_scanned' => '?int', 'pages_discovered' => '?int', 'total_violations' => '?int',
			'created_at' => 'string', 'started_at' => '?string', 'completed_at' => '?string',
		), 20 );
	}

	private static function valid_page_counts( $body, $urls ) {
		if ( ! isset( $body['data'] ) || ! is_array( $body['data'] ) || count( $body['data'] ) !== count( $urls ) ) {
			return false;
		}
		foreach ( $body['data'] as $item ) {
			if ( ! self::has_shape( $item, array( 'url' => 'string', 'counts' => 'array' ) ) || ! in_array( $item['url'], $urls, true )
				|| ! self::has_shape( $item['counts'], array( 'total' => 'int', 'critical' => 'int', 'high' => 'int', 'medium' => 'int', 'low' => 'int' ) ) ) {
				return false;
			}
		}
		return true;
	}

	private static function valid_report( $resource, $body ) {
		if ( ! array_key_exists( 'attempt', $body ) || ! array_key_exists( 'report', $body )
			|| ( $body['attempt'] !== null && ! self::has_shape( $body['attempt'], array( 'status' => 'string', 'requested_at' => '?string' ) ) ) ) {
			return false;
		}
		$report = $body['report'];
		if ( $report === null ) {
			return true;
		}
		if ( ! self::has_shape( $report, array( 'generated_at' => '?string', 'items' => 'array', 'truncated' => 'bool' ) ) || count( $report['items'] ) > 50 ) {
			return false;
		}
		if ( $resource === 'content-audit' ) {
			$text = array_fill_keys( array( 'page_url', 'issue_type', 'severity', 'wcag_criteria', 'current_text', 'problem', 'suggestion', 'suggested_alt_text', 'element_html', 'writer_note', 'developer_note' ), '?string' );
			return self::has_shape( $report, array( 'pages_analyzed' => 'int', 'avg_reading_level' => '?string', 'avg_reading_time_seconds' => '?scalar', 'reading_metrics' => 'array' ) )
				&& self::all_have_shape( $report['items'], array_merge( $text, array( 'category' => 'string', 'issue' => '?array' ) ), 50 )
				&& self::valid_links( array_column( $report['items'], 'issue' ) )
				&& self::all_have_shape( $report['reading_metrics'], array( 'page_url' => 'string', 'reading_level' => '?string', 'reading_time' => '?string', 'word_count' => '?int' ), 50 );
		}
		if ( ! self::has_shape( $report, array( 'issues_analyzed' => 'int' ) ) ) {
			return false;
		}
		if ( $resource === 'issue-clusters' ) {
			$shape = array(
				'name' => 'string', 'suspected_component' => '?string', 'recommended_fix' => '?string', 'severity' => '?string', 'priority' => '?string',
				'wcag_criteria' => 'array', 'notes' => '?string', 'active_issue_count' => 'int', 'resolved_issue_count' => 'int',
				'missing_issue_count' => 'int', 'active_page_count' => 'int', 'issues' => 'array', 'issues_truncated' => 'bool',
			);
			if ( ! self::all_have_shape( $report['items'], $shape, 50 ) ) {
				return false;
			}
			foreach ( $report['items'] as $item ) {
				if ( ! self::all_strings( $item['wcag_criteria'], 20 ) || ! self::all_have_shape( $item['issues'], self::$link_shape, 25 ) ) {
					return false;
				}
			}
			return true;
		}
		$shape = array(
			'rank' => 'int', 'title' => 'string', 'rule_key' => '?string', 'severity' => '?string', 'effort' => '?string', 'quick_win' => 'bool',
			'user_impact' => '?string', 'compliance_importance' => '?string', 'rationale' => '?string', 'issue' => '?array',
			'active_page_count' => 'int', 'pages' => 'array',
		);
		if ( ! self::all_have_shape( $report['items'], $shape, 50 ) || ! self::valid_links( array_column( $report['items'], 'issue' ) ) ) {
			return false;
		}
		foreach ( $report['items'] as $item ) {
			if ( ! self::all_strings( $item['pages'], 10 ) ) {
				return false;
			}
		}
		return true;
	}

	private static function valid_links( $links ) {
		return self::all_have_shape( array_values( array_filter( $links, 'is_array' ) ), self::$link_shape, 50 );
	}
}
