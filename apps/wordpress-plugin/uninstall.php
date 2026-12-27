<?php
/**
 * Runs when the plugin is deleted: removes everything it saved.
 *
 * @package WebSeoFixPack
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

delete_option( 'wsfp_settings' );
delete_post_meta_by_key( '_wsfp_title' );
delete_post_meta_by_key( '_wsfp_description' );
