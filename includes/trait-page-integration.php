<?php

defined( 'ABSPATH' ) || exit;

trait A11yEngine_Page_Integration {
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
		$editor_url = null;
		if ( get_post_status( $post_id ) !== 'publish' ) {
			$message = 'No public permalink; coverage unknown.';
		} else {
			$result = self::read( 'issues' );
			if ( is_wp_error( $result ) ) {
				$message = 'Issues unavailable: ' . $result->get_error_message();
			} else {
				$matched = self::issues_for_url( $result['data']['data'], get_permalink( $post_id ) );
				$message = $result['error'] ? 'Stale data; refresh failed: ' . $result['error']->get_error_message() . ' ' : '';
				if ( ! $matched ) {
					$message .= 'No issues in the fetched top-50 list; coverage unknown.';
				} else {
					$counts = array_count_values( array_column( $matched, 'severity' ) );
					$parts = array();
					foreach ( $counts as $severity => $count ) {
						$parts[] = $count . ' ' . $severity;
					}
					$message .= count( $matched ) . ' issues in the fetched top-50 list: ' . implode( ', ', $parts ) . '. Coverage unknown.';
					$editor_url = get_edit_post_link( $post_id ) . '#a11yengine-page';
				}
			}
		}
		self::render_ui( 'column', array( 'message' => $message, 'editorUrl' => $editor_url ), 'a11ye-column-' . $post_id );
	}

	public static function add_page_box( $post ) {
		if ( current_user_can( 'manage_options' ) && current_user_can( 'edit_post', $post->ID ) ) {
			add_meta_box( 'a11yengine-page', 'Accessibility priority issues', array( __CLASS__, 'page_box' ), 'page', 'normal' );
			self::enqueue_ui();
		}
	}

	public static function page_box( $post ) {
		if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_post', $post->ID ) ) {
			return;
		}
		$published = get_post_status( $post->ID ) === 'publish';
		$result = $published ? self::ui_result( self::read( 'issues' ) ) : null;
		if ( $result !== null && $result['data'] !== null ) {
			$result['data']['data'] = self::ui_issues(
				self::issues_for_url( $result['data']['data'], get_permalink( $post->ID ) ),
				$post->ID
			);
		}
		self::render_ui( 'page', array( 'published' => $published, 'result' => $result ), 'a11ye-page-' . $post->ID );
	}
}
