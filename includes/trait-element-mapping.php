<?php

defined( 'ABSPATH' ) || exit;

/**
 * Identify which block or module produced an element. Blocks (including ACF blocks) are marked
 * with HTML comments in preview requests only; Divi and Elementor print their own identifiers.
 */
trait A11yEngine_Element_Mapping {
	private static $block_post = 0;
	private static $block_stack = array();
	private static $block_queue = array();
	private static $block_map = array();

	private static function annotate_blocks( $post_id ) {
		self::$block_post = (int) $post_id;
		add_filter( 'the_content', array( __CLASS__, 'start_block_marks' ), 8 );
		add_filter( 'the_content', array( __CLASS__, 'stop_block_marks' ), 10 );
		add_filter( 'render_block_data', array( __CLASS__, 'tag_block' ), 1 );
		add_filter( 'render_block', array( __CLASS__, 'mark_block' ), 999, 2 );
	}

	public static function start_block_marks( $content ) {
		$active = (int) get_the_ID() === self::$block_post;
		if ( $active ) {
			self::$block_queue = array();
			self::queue_blocks( parse_blocks( (string) get_post_field( 'post_content', self::$block_post ) ), '' );
		}
		self::$block_stack[] = $active;
		return $content;
	}

	public static function stop_block_marks( $content ) {
		array_pop( self::$block_stack );
		return $content;
	}

	/** Paths count blocks the way the editor does: whitespace between blocks is not a block. */
	private static function queue_blocks( $blocks, $prefix ) {
		$index = 0;
		foreach ( $blocks as $block ) {
			if ( $block['blockName'] === null && trim( $block['innerHTML'] ) === '' ) {
				continue;
			}
			$path = $prefix . $index++;
			if ( $block['blockName'] !== null ) {
				self::$block_queue[ md5( serialize_block( $block ) ) ][] = $path;
				self::queue_blocks( $block['innerBlocks'], $path . '.' );
			}
		}
	}

	public static function tag_block( $block ) {
		if ( ! end( self::$block_stack ) || empty( $block['blockName'] ) ) {
			return $block;
		}
		$hash = md5( serialize_block( $block ) );
		if ( ! empty( self::$block_queue[ $hash ] ) ) {
			// A top-level key, because changing attributes would change ACF block IDs.
			$block['a11yePath'] = array_shift( self::$block_queue[ $hash ] );
		}
		return $block;
	}

	public static function mark_block( $html, $block ) {
		if ( ! isset( $block['a11yePath'] ) || trim( $html ) === '' ) {
			return $html;
		}
		$name = $block['blockName'];
		$type = class_exists( 'WP_Block_Type_Registry' ) ? WP_Block_Type_Registry::get_instance()->get_registered( $name ) : null;
		self::$block_map[ $block['a11yePath'] ] = array(
			'name' => $name,
			'title' => $type && ! empty( $type->title ) ? $type->title : $name,
		);
		return '<!--a11ye-block:' . $block['a11yePath'] . '-->' . $html . '<!--/a11ye-block:' . $block['a11yePath'] . '-->';
	}

	/** Admin labels of Divi modules by shortcode name, in document order like Divi's order classes. */
	private static function divi_labels( $content ) {
		$labels = array();
		preg_match_all( '/\[(et_pb_[a-z0-9_]+)(?=[\s\]\/])([^\]]*)\]/', $content, $matches, PREG_SET_ORDER );
		foreach ( $matches as $match ) {
			$labels[ $match[1] ][] = preg_match( '/\sadmin_label="([^"]*)"/', $match[2], $label ) ? sanitize_text_field( $label[1] ) : null;
		}
		return $labels;
	}

	private static function element_context( $post_id ) {
		$edit = get_edit_post_link( $post_id, 'raw' );
		$content = (string) get_post_field( 'post_content', $post_id );
		return array(
			'blocks' => (object) self::$block_map,
			'blockEditUrl' => is_string( $edit ) ? $edit : null,
			'selectsBlocks' => function_exists( 'use_block_editor_for_post' ) && use_block_editor_for_post( $post_id ),
			'diviLabels' => (object) self::divi_labels( $content ),
			'visualBuilderUrl' => add_query_arg( array( 'et_fb' => '1' ), get_permalink( $post_id ) ),
			'themeBuilderUrl' => current_user_can( 'manage_options' ) ? admin_url( 'admin.php?page=et_theme_builder' ) : null,
			'postEditUrl' => admin_url( 'post.php' ),
		);
	}

	public static function enqueue_block_selector() {
		if ( isset( $_GET['a11ye_block'] ) ) {
			self::enqueue_selector( array( 'wp-data', 'wp-dom-ready' ) );
		}
	}

	public static function enqueue_elementor_selector() {
		if ( isset( $_GET['a11ye_element'] ) ) {
			self::enqueue_selector( array() );
		}
	}

	private static function enqueue_selector( $dependencies ) {
		wp_enqueue_script( 'a11yengine-editor-select', plugin_dir_url( A11YENGINE_WORDPRESS_FILE ) . 'js/editor-select.js', $dependencies, '1.0.0', true );
	}
}
