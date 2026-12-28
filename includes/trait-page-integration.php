<?php

defined( 'ABSPATH' ) || exit;

trait A11yEngine_Page_Integration {
	private static function issue_table( $issues, $post_id = 0 ) {
		echo '<table class="widefat striped"><caption>' . esc_html( $post_id ? 'Priority issues for this page' : 'Unmatched priority issues' ) . '</caption><thead><tr><th scope="col">Issue ID</th><th scope="col">Page URL</th><th scope="col">Rule</th><th scope="col">Severity</th><th scope="col">WCAG</th><th scope="col">Status</th><th scope="col">Description</th><th scope="col">First detected</th>';
		if ( $post_id ) {
			echo '<th scope="col">Location</th>';
		}
		echo '</tr></thead><tbody>';
		foreach ( $issues as $issue ) {
			echo '<tr>';
			foreach ( array( 'id', 'page_url', 'rule_key', 'severity', 'wcag_criteria', 'status', 'description', 'first_detected_at' ) as $field ) {
				echo '<td>' . esc_html( isset( $issue[ $field ] ) ? $issue[ $field ] : 'Not available' ) . '</td>';
			}
			if ( $post_id ) {
				echo '<td>';
				if ( ctype_digit( (string) $issue['id'] ) && (int) $issue['id'] > 0 ) {
					$url = add_query_arg(
						array(
							'a11ye_issue' => (string) $issue['id'],
							'a11ye_nonce' => wp_create_nonce( 'a11yengine_preview_' . $post_id . '_' . $issue['id'] ),
						),
						get_permalink( $post_id )
					);
					echo '<a href="' . esc_url( $url ) . '">' . esc_html( 'Preview locations for issue ' . $issue['id'] ) . '</a>';
				} else {
					echo esc_html( 'Location unavailable.' );
				}
				echo '</td>';
			}
			echo '</tr>';
		}
		echo '</tbody></table>';
	}

	public static function page_columns( $columns ) {
		if ( current_user_can( 'manage_options' ) ) {
			$columns['a11yengine'] = 'Accessibility';
		}
		return $columns;
	}

	public static function page_column( $column, $post_id ) {
		if ( $column !== 'a11yengine' || ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}
		if ( get_post_status( $post_id ) !== 'publish' ) {
			echo esc_html( 'No public permalink; coverage unknown.' );
			return;
		}
		$result = self::read( 'issues' );
		if ( is_wp_error( $result ) ) {
			echo esc_html( 'Issues unavailable: ' . $result->get_error_message() );
			return;
		}
		if ( $result['error'] ) {
			echo esc_html( 'Stale data; refresh failed: ' . $result['error']->get_error_message() ) . '<br>';
		}
		$matched = self::issues_for_url( $result['data']['data'], get_permalink( $post_id ) );
		if ( ! $matched ) {
			echo esc_html( 'No issues in the fetched top-50 list; coverage unknown.' );
			return;
		}
		$counts = array_count_values( array_column( $matched, 'severity' ) );
		$parts = array();
		foreach ( $counts as $severity => $count ) {
			$parts[] = $count . ' ' . $severity;
		}
		echo esc_html( count( $matched ) . ' issues in the fetched top-50 list: ' . implode( ', ', $parts ) . '. Coverage unknown.' );
		echo ' <a href="' . esc_url( get_edit_post_link( $post_id ) . '#a11yengine-page' ) . '">' . esc_html__( 'View accessibility details for this page', 'a11yengine-wordpress' ) . '</a>';
	}

	public static function add_page_box( $post ) {
		if ( current_user_can( 'manage_options' ) && current_user_can( 'edit_post', $post->ID ) ) {
			add_meta_box( 'a11yengine-page', 'Accessibility priority issues', array( __CLASS__, 'page_box' ), 'page', 'normal' );
			wp_enqueue_script( 'a11yengine-page-editor', plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'js/preview.js', array(), '1.0.0', true );
		}
	}

	public static function page_box( $post ) {
		if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_post', $post->ID ) ) {
			return;
		}
		echo '<p>At most the top 50 active issues for the property are fetched; page completeness and scan coverage are unknown.</p>';
		if ( get_post_status( $post->ID ) !== 'publish' ) {
			echo '<p>No public permalink; coverage unknown.</p>';
			return;
		}
		$result = self::read( 'issues' );
		if ( ! self::display_result_status( $result ) ) {
			return;
		}
		$issues = self::issues_for_url( $result['data']['data'], get_permalink( $post->ID ) );
		if ( ! $issues ) {
			echo '<p>No issues in the fetched priority list; coverage unknown.</p>';
		} else {
			echo '<p>' . esc_html( count( $issues ) . ' issues in the fetched priority list.' ) . '</p>';
			self::issue_table( $issues, $post->ID );
		}
	}
}
