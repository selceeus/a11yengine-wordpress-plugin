<?php

defined( 'ABSPATH' ) || exit;

trait A11yEngine_Admin_Overview {
	public static function menu() {
		add_menu_page( 'Accessibility', 'Accessibility', 'manage_options', 'a11yengine', array( __CLASS__, 'overview' ), 'dashicons-universal-access-alt' );
	}

	private static function display_result_status( $result ) {
		if ( is_wp_error( $result ) ) {
			echo '<p class="notice notice-error inline">' . esc_html( $result->get_error_message() ) . '</p>';
			return false;
		}
		if ( $result['error'] ) {
			echo '<p class="notice notice-error inline">' . esc_html( 'Refresh failed: ' . $result['error']->get_error_message() . ' Showing stale cached data.' ) . '</p>';
		}
		echo '<p>' . esc_html( 'Fetched: ' . wp_date( 'Y-m-d H:i:s T', $result['fetched_at'] ) . ' | API generated: ' . $result['data']['generated_at'] ) . '</p>';
		return true;
	}

	private static function form_open( $action, $nonce ) {
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		echo '<input type="hidden" name="action" value="' . esc_attr( $action ) . '">';
		wp_nonce_field( $nonce );
	}

	public static function overview() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You are not allowed to access this page.', 'a11yengine-wordpress' ) );
		}
		$c = self::connection();
		$notice = get_transient( 'a11ye_notice_' . get_current_user_id() );
		delete_transient( 'a11ye_notice_' . get_current_user_id() );
		echo '<div class="wrap"><h1>Accessibility</h1>';
		if ( is_array( $notice ) ) {
			echo '<div role="status" class="notice ' . ( $notice['error'] ? 'notice-error' : 'notice-success' ) . '"><p>' . esc_html( $notice['message'] ) . '</p></div>';
		}
		echo '<h2>Connection</h2><p>The API key is stored on the WordPress server and grants agency-wide access. Use a key with the wordpress scope.</p>';
		self::form_open( 'a11yengine_connection', 'a11yengine_connection' );
		echo '<p><label for="a11ye-origin">a11yengine origin</label><br><input class="regular-text" type="url" required id="a11ye-origin" name="origin" aria-describedby="a11ye-origin-help" value="' . esc_attr( isset( $c['origin'] ) ? $c['origin'] : '' ) . '" placeholder="https://a11yengine.example"><br><span id="a11ye-origin-help">Use a public HTTPS origin. Local .local origins require local development configuration.</span></p>';
		echo '<p><label for="a11ye-key">API key</label><br><input class="regular-text" type="password" id="a11ye-key" name="api_key" autocomplete="new-password"';
		if ( empty( $c['key'] ) ) {
			echo ' required';
		}
		echo '><br><span>Leave blank to keep the existing key. It is never displayed.</span></p>';
		submit_button( 'Save connection' );
		echo '</form>';
		if ( empty( $c['origin'] ) || empty( $c['key'] ) ) {
			echo '</div>';
			return;
		}
		$properties = self::read( 'properties' );
		echo '<h2>Property selection</h2><p>Select the property whose base URL matches this site: <code>' . esc_html( home_url( '/' ) ) . '</code>. Selecting a property is not an API-key access boundary.</p>';
		if ( self::display_result_status( $properties ) ) {
			self::form_open( 'a11yengine_property', 'a11yengine_property' );
			echo '<label for="a11ye-property">Property and base URL</label> <select required id="a11ye-property" name="property_id"><option value="">Select a property</option>';
			foreach ( $properties['data']['data'] as $property ) {
				echo '<option value="' . esc_attr( $property['id'] ) . '"' . selected( isset( $c['property_id'] ) ? $c['property_id'] : '', (string) $property['id'], false ) . '>' . esc_html( $property['name'] . ' (' . $property['base_url'] . ')' ) . '</option>';
			}
			echo '</select>';
			submit_button( 'Confirm property' );
			echo '</form>';
		}
		if ( empty( $c['property_slug'] ) || empty( $c['property_id'] ) ) {
			echo '</div>';
			return;
		}
		echo '<p>Selected property: <strong>' . esc_html( $c['property_slug'] ) . '</strong> (ID ' . esc_html( $c['property_id'] ) . ')</p>';
		self::form_open( 'a11yengine_refresh', 'a11yengine_refresh' );
		submit_button( 'Refresh data', 'secondary' );
		echo '</form>';
		self::form_open( 'a11yengine_scan', 'a11yengine_scan' );
		echo '<p><label><input type="checkbox" name="confirm_scan" value="1" required> I understand this queues a scan of the entire property using its default configuration.</label></p>';
		submit_button( 'Queue property scan', 'secondary' );
		echo '</form><p>Scan requests are queued, not completed. Check a11yengine for progress before requesting another scan.</p>';
		$risk = self::read( 'risk-summary' );
		echo '<h2>Property-wide risk</h2>';
		if ( self::display_result_status( $risk ) ) {
			$data = $risk['data'];
			echo '<p>' . esc_html( $data['risk_score'] === null ? 'No risk snapshot' : 'Risk score: ' . $data['risk_score'] ) . ' | ' . esc_html( $data['snapshot_date'] === null ? 'No snapshot date' : 'Snapshot date: ' . $data['snapshot_date'] ) . '</p><ul>';
			foreach ( $data['issue_counts'] as $severity => $count ) {
				if ( in_array( $severity, array( 'critical', 'high', 'medium', 'low', 'total' ), true ) ) {
					echo '<li>' . esc_html( ucfirst( $severity ) . ': ' . $count ) . '</li>';
				}
			}
			echo '</ul><p>Counts are current when generated; the risk score is from the latest snapshot and may be from a different time.</p>';
		}
		$issues = self::read( 'issues' );
		echo '<h2>Priority issues</h2><p>This list contains at most the top 50 active issues for the entire property. It is not a complete page-level issue count or proof of scan coverage.</p>';
		if ( self::display_result_status( $issues ) ) {
			echo '<p>' . esc_html( count( $issues['data']['data'] ) . ' issues in the fetched priority list.' ) . '</p><h3>Unmatched URLs</h3>';
			$unmatched = array_filter( $issues['data']['data'], function ( $issue ) {
				return ! self::page_for_issue( $issue );
			} );
			if ( ! $unmatched ) {
				echo '<p>No unmatched issues in the fetched list. Coverage remains unknown.</p>';
			} else {
				self::issue_table( $unmatched );
			}
		}
		echo '</div>';
	}
}
