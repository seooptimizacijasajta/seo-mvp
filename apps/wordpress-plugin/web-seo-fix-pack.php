<?php
/**
 * Plugin Name:       SEO Fix Pack
 * Plugin URI:        https://app.webseosolutions.net/
 * Description:       Fixes the SEO problems from your website report: titles, descriptions, share previews, structured data, image texts, redirects and security headers. Nothing changes until you turn a fix on.
 * Version:           1.0.0
 * Requires at least: 6.0
 * Requires PHP:      7.4
 * Author:            Web SEO Solutions
 * Author URI:        https://webseosolutions.net/
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 *
 * @package WebSeoFixPack
 */

defined( 'ABSPATH' ) || exit;

if ( defined( 'WSFP_VERSION' ) ) {
	return;
}

define( 'WSFP_VERSION', '1.0.0' );
define( 'WSFP_FILE', __FILE__ );
define( 'WSFP_DIR', plugin_dir_path( __FILE__ ) );

require_once WSFP_DIR . 'includes/data.php';
require_once WSFP_DIR . 'includes/front.php';
if ( is_admin() ) {
	require_once WSFP_DIR . 'includes/admin.php';
}

register_deactivation_hook( __FILE__, 'flush_rewrite_rules' );
