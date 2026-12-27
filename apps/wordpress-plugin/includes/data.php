<?php
/**
 * Settings, the report that came with the plugin, and small helpers.
 *
 * @package WebSeoFixPack
 */

defined( 'ABSPATH' ) || exit;

/** The report this copy was made from, or an empty one. */
function wsfp_report() {
	static $report = null;
	if ( null === $report ) {
		$file   = WSFP_DIR . 'report.php';
		$report = is_readable( $file ) ? json_decode( (string) include $file, true ) : null;
		$report = array_merge(
			array(
				'host'      => '',
				'checkedAt' => '',
				'score'     => null,
				'pagesRead' => 0,
				'problems'  => array(),
				'broken'    => array(),
				'business'  => array(),
			),
			is_array( $report ) ? $report : array()
		);
	}
	return $report;
}

/** Problem from the report by its id, or null. */
function wsfp_problem( $id ) {
	foreach ( wsfp_report()['problems'] as $p ) {
		if ( $p['id'] === $id ) {
			return $p;
		}
	}
	return null;
}

/**
 * Every fix the plugin can switch on.
 * checks: report checks it helps with. seo: belongs to an SEO plugin when one is active. ask: never part of "recommended".
 */
function wsfp_fixes() {
	return array(
		'description' => array(
			'name'   => 'Meta descriptions',
			'text'   => 'Uses the description you write on the Pages tab. For other pages it takes the excerpt or the first sentences.',
			'checks' => array( 'description' ),
			'seo'    => true,
		),
		'og'          => array(
			'name'   => 'Share previews',
			'text'   => 'Adds a title, text and picture for links shared on Facebook, LinkedIn, WhatsApp and similar.',
			'checks' => array( 'og' ),
			'seo'    => true,
		),
		'canonical'   => array(
			'name'   => 'Canonical addresses',
			'text'   => 'WordPress adds them to pages and posts. This adds them to the blog page, categories and other lists.',
			'checks' => array( 'canonical' ),
			'seo'    => true,
		),
		'schema'      => array(
			'name'   => 'Structured data for pages',
			'text'   => 'Describes the site, each page and its place in the menu in a form that search engines read.',
			'checks' => array( 'schema' ),
			'seo'    => true,
		),
		'business'    => array(
			'name'   => 'Business details',
			'text'   => 'Tells Google and AI tools who is behind the site. Fill in the Business tab first.',
			'checks' => array( 'identity', 'same-as', 'business-data', 'address', 'hours' ),
			'seo'    => false,
		),
		'sitemap'     => array(
			'name'   => 'Sitemap',
			'text'   => 'Turns the WordPress sitemap back on when a theme or plugin has switched it off.',
			'checks' => array( 'sitemap', 'sitemap-robots' ),
			'seo'    => true,
		),
		'alt'         => array(
			'name'   => 'Image texts',
			'text'   => 'Shows the text from the Images tab on pictures that were placed on a page without one.',
			'checks' => array( 'alt' ),
			'seo'    => false,
		),
		'nosniff'     => array(
			'name'   => 'Header: X-Content-Type-Options',
			'text'   => 'Browsers no longer guess the type of a file.',
			'checks' => array( 'nosniff' ),
			'seo'    => false,
		),
		'frame'       => array(
			'name'   => 'Header: X-Frame-Options',
			'text'   => 'Other sites cannot show your pages inside their own. Leave it off if a partner embeds them.',
			'checks' => array( 'frame' ),
			'seo'    => false,
		),
		'referrer'    => array(
			'name'   => 'Header: Referrer-Policy',
			'text'   => 'Other sites see only your domain, not the full address a visitor came from.',
			'checks' => array( 'referrer' ),
			'seo'    => false,
		),
		'version'     => array(
			'name'   => 'Hide software versions',
			'text'   => 'Removes the WordPress and PHP version from your pages, where the server allows it.',
			'checks' => array( 'version' ),
			'seo'    => false,
		),
		'hsts'        => array(
			'name'   => 'Header: Strict-Transport-Security',
			'text'   => 'Browsers open the site only over HTTPS and remember this for a year, even after you turn it off. Use it only when the whole site works over HTTPS.',
			'checks' => array( 'hsts' ),
			'seo'    => false,
			'ask'    => true,
		),
		'llms'        => array(
			'name'   => 'llms.txt',
			'text'   => 'An optional list of your pages for AI tools. Google does not require it.',
			'checks' => array( 'llms' ),
			'seo'    => false,
			'ask'    => true,
		),
	);
}

function wsfp_settings() {
	$saved = get_option( 'wsfp_settings', array() );
	return array_merge(
		array(
			'on'               => array(),
			'business'         => null,
			'redirects'        => array(),
			'home_title'       => '',
			'home_description' => '',
			'image'            => 0,
		),
		is_array( $saved ) ? $saved : array()
	);
}

function wsfp_save( $changes ) {
	update_option( 'wsfp_settings', array_merge( wsfp_settings(), $changes ) );
	wsfp_clear_caches();
}

/** Saved pages of common caching plugins would hide the change. */
function wsfp_clear_caches() {
	foreach ( array( 'rocket_clean_domain', 'w3tc_flush_all', 'wp_cache_clear_cache', 'sg_cachepress_purge_cache' ) as $fn ) {
		if ( function_exists( $fn ) ) {
			call_user_func( $fn );
		}
	}
	do_action( 'litespeed_purge_all' );
}

/** Business details: what the owner saved, or a draft from the report. */
function wsfp_business() {
	$empty = array_fill_keys( array( 'type', 'name', 'phone', 'email', 'street', 'city', 'region', 'postcode', 'country', 'hours', 'profiles' ), '' );
	$saved = wsfp_settings()['business'];
	if ( is_array( $saved ) ) {
		return array_merge( $empty, $saved );
	}
	$draft = array_filter( wsfp_report()['business'], 'is_string' );
	return array_merge( $empty, array( 'name' => get_bloginfo( 'name' ) ), array_filter( array_intersect_key( $draft, $empty ) ) );
}

/** Name of an active SEO plugin that already prints titles and descriptions, or an empty string. */
function wsfp_seo_plugin() {
	$known = array(
		'WPSEO_VERSION'             => 'Yoast SEO',
		'RANK_MATH_VERSION'         => 'Rank Math',
		'AIOSEO_VERSION'            => 'All in One SEO',
		'SEOPRESS_VERSION'          => 'SEOPress',
		'THE_SEO_FRAMEWORK_VERSION' => 'The SEO Framework',
		'SLIM_SEO_VER'              => 'Slim SEO',
		'SQUIRRLY_VERSION'          => 'Squirrly SEO',
	);
	foreach ( $known as $const => $name ) {
		if ( defined( $const ) ) {
			return $name;
		}
	}
	return '';
}

/** Is this fix on, and is it ours to do? */
function wsfp_on( $id ) {
	$fixes = wsfp_fixes();
	if ( ! isset( $fixes[ $id ] ) || ( $fixes[ $id ]['seo'] && wsfp_seo_plugin() ) ) {
		return false;
	}
	return ! empty( wsfp_settings()['on'][ $id ] );
}

/** Fixes that match a problem in the report, are ours to do and are not on yet. */
function wsfp_recommended() {
	$out = array();
	foreach ( wsfp_fixes() as $id => $fix ) {
		if ( ! empty( $fix['ask'] ) || wsfp_on( $id ) || ( $fix['seo'] && wsfp_seo_plugin() ) ) {
			continue;
		}
		foreach ( $fix['checks'] as $check ) {
			if ( wsfp_problem( $check ) ) {
				$out[] = $id;
				break;
			}
		}
	}
	return $out;
}

/** Plain text of one paragraph, cut at a word near the limit. */
function wsfp_shorten( $text, $max ) {
	$text = trim( preg_replace( '/\s+/u', ' ', html_entity_decode( wp_strip_all_tags( (string) $text ), ENT_QUOTES, 'UTF-8' ) ) );
	if ( mb_strlen( $text ) <= $max ) {
		return $text;
	}
	$cut = mb_substr( $text, 0, $max );
	if ( preg_match( '/^(.{70,}[.!?])\s/us', $cut . ' ', $m ) ) {
		return $m[1];
	}
	return rtrim( preg_replace( '/\s+\S*$/u', '', $cut ), ' ,;:-' ) . '…';
}

/** Path of an address for comparison: decoded, without the slash at the end. */
function wsfp_path( $url ) {
	$path = rawurldecode( (string) wp_parse_url( trim( $url ), PHP_URL_PATH ) );
	return '/' . trim( $path, '/' );
}

/** Full address for a path that starts with a slash, on this domain. */
function wsfp_full_url( $to ) {
	if ( '/' !== substr( $to, 0, 1 ) ) {
		return $to;
	}
	$home = wp_parse_url( home_url() );
	return $home['scheme'] . '://' . $home['host'] . ( isset( $home['port'] ) ? ':' . $home['port'] : '' ) . $to;
}
