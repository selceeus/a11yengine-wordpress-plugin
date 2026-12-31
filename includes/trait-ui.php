<?php

defined( 'ABSPATH' ) || exit;

trait A11yEngine_Ui {
	public static function enqueue_admin_styles() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$path = dirname( A11YENGINE_WORDPRESS_FILE ) . '/css/admin.css';
		if ( ! is_file( $path ) ) {
			wp_die( esc_html__( 'The accessibility admin stylesheet is missing. Reinstall the complete plugin package.', 'a11yengine-wordpress' ) );
		}
		wp_enqueue_style( 'a11yengine-admin', plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'css/admin.css', array(), (string) filemtime( $path ) );
	}

	private static function render_ui( $view, $data, $id ) {
		self::enqueue_ui();
		echo '<div id="' . esc_attr( $id ) . '" data-a11ye-view="' . esc_attr( $view ) . '"><noscript><p>Enable JavaScript to use the Accessibility integration.</p></noscript></div>';
		self::render_data( $view, $data, $id );
	}

	private static function render_data( $view, $data, $id ) {
		if ( ! in_array( $view, array( 'column', 'preview', 'frontend-issues', 'frontend-launcher' ), true ) && current_user_can( 'manage_options' ) ) {
			$data['statusAction'] = array(
				'ajaxUrl' => admin_url( 'admin-ajax.php' ),
				'nonce'   => wp_create_nonce( 'a11yengine_issue_status' ),
			);
		}
		$payload = wp_json_encode(
			array_merge( $data, array( 'view' => $view ) ),
			JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
		);
		if ( $payload === false ) {
			wp_die( esc_html__( 'The accessibility view could not be loaded because its data could not be encoded.', 'a11yengine-wordpress' ) );
		}
		echo '<script type="application/json" id="' . esc_attr( $id . '-data' ) . '">' . $payload . '</script>';
	}

	private static function enqueue_ui() {
		$path = dirname( A11YENGINE_WORDPRESS_FILE ) . '/js/ui.js';
		if ( ! is_file( $path ) ) {
			wp_die( esc_html__( 'The accessibility UI bundle is missing. Build the plugin assets before installing it.', 'a11yengine-wordpress' ) );
		}
		wp_enqueue_script( 'a11yengine-ui', plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'js/ui.js', array(), (string) filemtime( $path ), true );
	}

	private static function ui_result( $result ) {
		if ( is_wp_error( $result ) ) {
			return array( 'data' => null, 'error' => $result->get_error_message(), 'staleError' => null, 'fetchedAt' => null );
		}
		return array(
			'data' => $result['data'],
			'error' => null,
			'staleError' => $result['error'] ? $result['error']->get_error_message() : null,
			'fetchedAt' => $result['fetched_at'],
		);
	}

	private static function ui_issues( $issues, $post_id = 0 ) {
		return array_values( array_map( static function ( $issue ) use ( $post_id ) {
			$issue['previewUrl'] = null;
			$issue['appUrl'] = ctype_digit( (string) $issue['id'] ) ? self::app_url( '/issues/' . $issue['id'] ) : null;
			if ( $post_id && ctype_digit( (string) $issue['id'] ) && (int) $issue['id'] > 0 ) {
				$issue['previewUrl'] = add_query_arg(
					array(
						'a11ye_issue' => (string) $issue['id'],
						'a11ye_nonce' => wp_create_nonce( 'a11yengine_preview_' . $post_id . '_' . $issue['id'] ),
					),
					get_permalink( $post_id )
				);
			}
			return $issue;
		}, $issues ) );
	}
}
