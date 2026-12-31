<?php
/**
 * Asks the Web SEO Solutions service for a check of this site and keeps the answer.
 *
 * @package WebSeoSolutionsSiteCheck
 */

defined( 'ABSPATH' ) || exit;

/**
 * Keeps only the parts of the answer that the page shows, as plain text and numbers.
 *
 * @param array $r The report from the service.
 * @return array|null
 */
function webseosc_clean( $r ) {
	if ( ! is_array( $r ) || ! isset( $r['score'], $r['checks'], $r['groups'] ) || ! is_array( $r['checks'] ) || ! is_array( $r['groups'] ) ) {
		return null;
	}
	$text = static function ( $a, $key, $max = 600 ) {
		return isset( $a[ $key ] ) && is_scalar( $a[ $key ] ) ? mb_substr( sanitize_text_field( (string) $a[ $key ] ), 0, $max ) : '';
	};
	$when = strtotime( $text( $r, 'checkedAt', 40 ) );
	$out  = array(
		'score'     => max( 0, min( 100, (int) $r['score'] ) ),
		'host'      => $text( $r, 'host' ),
		'pagesRead' => isset( $r['pagesRead'] ) ? (int) $r['pagesRead'] : 0,
		'pagesAll'  => isset( $r['pagesFound'] ) ? (int) $r['pagesFound'] : 0,
		'time'      => $when && $when <= time() ? $when : time(),
		'groups'    => array(),
		'checks'    => array(),
	);
	foreach ( array_slice( $r['groups'], 0, 12 ) as $g ) {
		if ( is_array( $g ) ) {
			$out['groups'][] = array(
				'id'    => sanitize_key( $text( $g, 'id' ) ),
				'name'  => $text( $g, 'name', 80 ),
				'score' => isset( $g['score'] ) && is_numeric( $g['score'] ) ? (int) $g['score'] : null,
			);
		}
	}
	foreach ( array_slice( $r['checks'], 0, 150 ) as $c ) {
		if ( ! is_array( $c ) ) {
			continue;
		}
		$where = array();
		foreach ( isset( $c['where'] ) && is_array( $c['where'] ) ? array_slice( $c['where'], 0, 3 ) : array() as $w ) {
			if ( is_string( $w ) ) {
				$where[] = mb_substr( sanitize_text_field( $w ), 0, 300 );
			}
		}
		$out['checks'][] = array(
			'group'  => sanitize_key( $text( $c, 'group' ) ),
			'title'  => $text( $c, 'title', 160 ),
			'status' => sanitize_key( $text( $c, 'status' ) ),
			'detail' => $text( $c, 'detail' ),
			'fix'    => $text( $c, 'fix', 1200 ),
			'where'  => $where,
			'total'  => isset( $c['whereTotal'] ) ? (int) $c['whereTotal'] : 0,
		);
	}
	return $out;
}

/** Can the service reach this site at all? */
function webseosc_is_public() {
	$host = (string) wp_parse_url( home_url(), PHP_URL_HOST );
	return strpos( $host, '.' ) !== false && ! preg_match( '/^[\d.:\[\]]+$|\.(local|localhost|test|invalid|example|internal)$/i', $host );
}

/** Starts a check. Called by the button on the plugin's page, never by itself. */
function webseosc_run() {
	check_ajax_referer( 'webseosc_run' );
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_send_json_error( __( 'You are not allowed to do this.', 'web-seo-solutions-site-check' ), 403 );
	}
	if ( ! empty( $_POST['agree'] ) ) {
		update_option( 'webseosc_agreed', time(), false );
	}
	if ( ! get_option( 'webseosc_agreed' ) ) {
		wp_send_json_error( __( 'Please tick the box first, so that we may read your public pages.', 'web-seo-solutions-site-check' ), 400 );
	}
	if ( ! webseosc_is_public() ) {
		wp_send_json_error( __( 'This site is on a private or local address, so the service cannot open it. Use the plugin on the live site.', 'web-seo-solutions-site-check' ), 400 );
	}
	$answer = wp_remote_post(
		WEBSEOSC_API,
		array(
			'timeout' => 55, // phpcs:ignore WordPressVIPMinimum.Performance.RemoteRequestTimeout -- the service reads up to 25 pages.
			'headers' => array( 'Content-Type' => 'application/json' ),
			'body'    => wp_json_encode( array( 'url' => home_url( '/' ) ) ),
		)
	);
	if ( is_wp_error( $answer ) ) {
		wp_send_json_error( __( 'The check takes longer than usual, or the service cannot be reached. Wait a minute and press the button again.', 'web-seo-solutions-site-check' ), 504 );
	}
	$data = json_decode( wp_remote_retrieve_body( $answer ), true );
	$new  = is_array( $data ) && isset( $data['report'] ) ? webseosc_clean( $data['report'] ) : null;
	if ( 200 !== wp_remote_retrieve_response_code( $answer ) || ! $new ) {
		$message = is_array( $data ) && isset( $data['message'] ) && is_string( $data['message'] ) ? sanitize_text_field( $data['message'] ) : __( 'The service could not check the site. Please try again in a few minutes.', 'web-seo-solutions-site-check' );
		wp_send_json_error( $message, 502 );
	}
	$old = get_option( 'webseosc_report' );
	if ( is_array( $old ) && isset( $old['score'], $old['time'] ) ) {
		$new['before'] = array(
			'score' => (int) $old['score'],
			'time'  => (int) $old['time'],
		);
	}
	update_option( 'webseosc_report', $new, false );
	wp_send_json_success();
}
add_action( 'wp_ajax_webseosc_run', 'webseosc_run' );
