<?php
/**
 * Plugin Name:       Web SEO Solutions Site Check
 * Plugin URI:        https://app.webseosolutions.net/
 * Description:       Runs 69 SEO checks on your site, shows a score and every result in the dashboard, explains the main problems and helps you add missing image texts.
 * Version:           1.0.0
 * Requires at least: 6.2
 * Requires PHP:      7.4
 * Author:            Web SEO Solutions
 * Author URI:        https://webseosolutions.net/
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       web-seo-solutions-site-check
 *
 * @package WebSeoSolutionsSiteCheck
 */

defined( 'ABSPATH' ) || exit;

define( 'WEBSEOSC_VERSION', '1.0.0' );
define( 'WEBSEOSC_FILE', __FILE__ );
define( 'WEBSEOSC_DIR', plugin_dir_path( __FILE__ ) );
define( 'WEBSEOSC_API', 'https://webseosolutions-api.vercel.app/audit/site' );
define( 'WEBSEOSC_APP', 'https://app.webseosolutions.net/' );

require_once WEBSEOSC_DIR . 'includes/images.php';
if ( is_admin() ) {
	require_once WEBSEOSC_DIR . 'includes/check.php';
	require_once WEBSEOSC_DIR . 'includes/page.php';
}
