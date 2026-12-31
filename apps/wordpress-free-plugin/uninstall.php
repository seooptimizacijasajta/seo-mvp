<?php
/**
 * Runs when the plugin is deleted. Image texts stay, because they belong to the media library.
 *
 * @package WebSeoSolutionsSiteCheck
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

delete_option( 'webseosc_report' );
delete_option( 'webseosc_agreed' );
delete_option( 'webseosc_image_texts' );
