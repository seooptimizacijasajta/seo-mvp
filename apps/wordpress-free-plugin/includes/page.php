<?php
/**
 * The plugin's page in the dashboard.
 *
 * @package WebSeoSolutionsSiteCheck
 */

defined( 'ABSPATH' ) || exit;

function webseosc_url( $args = array() ) {
	return add_query_arg( array_merge( array( 'page' => 'webseosc' ), $args ), admin_url( 'admin.php' ) );
}

function webseosc_menu() {
	add_menu_page( __( 'Site Check', 'web-seo-solutions-site-check' ), __( 'Site Check', 'web-seo-solutions-site-check' ), 'manage_options', 'webseosc', 'webseosc_page', 'dashicons-chart-bar', 82 );
}
add_action( 'admin_menu', 'webseosc_menu' );

function webseosc_action_links( $links ) {
	array_unshift( $links, '<a href="' . esc_url( webseosc_url() ) . '">' . esc_html__( 'Check my site', 'web-seo-solutions-site-check' ) . '</a>' );
	return $links;
}
add_filter( 'plugin_action_links_' . plugin_basename( WEBSEOSC_FILE ), 'webseosc_action_links' );

function webseosc_assets( $hook ) {
	if ( 'toplevel_page_webseosc' !== $hook ) {
		return;
	}
	wp_enqueue_style( 'webseosc', plugins_url( 'assets/page.css', WEBSEOSC_FILE ), array(), WEBSEOSC_VERSION );
	wp_enqueue_script( 'webseosc', plugins_url( 'assets/page.js', WEBSEOSC_FILE ), array(), WEBSEOSC_VERSION, true );
	wp_localize_script(
		'webseosc',
		'webseosc',
		array(
			'url'   => admin_url( 'admin-ajax.php' ),
			'nonce' => wp_create_nonce( 'webseosc_run' ),
			'steps' => array(
				__( 'Opening your site...', 'web-seo-solutions-site-check' ),
				__( 'Reading up to 25 public pages...', 'web-seo-solutions-site-check' ),
				__( 'Checking titles, links, images and structured data...', 'web-seo-solutions-site-check' ),
				__( 'Still working. A slow site can take up to a minute. Please keep this page open.', 'web-seo-solutions-site-check' ),
			),
			'lost'  => __( 'No answer from your own server. Wait a minute and press the button again.', 'web-seo-solutions-site-check' ),
		)
	);
}
add_action( 'admin_enqueue_scripts', 'webseosc_assets' );

/** Saves the image texts. */
function webseosc_save_images() {
	if ( ! current_user_can( 'upload_files' ) || ! current_user_can( 'manage_options' ) ) {
		wp_die( esc_html__( 'You are not allowed to do this.', 'web-seo-solutions-site-check' ), '', array( 'response' => 403 ) );
	}
	check_admin_referer( 'webseosc_images' );
	$saved = 0;
	$texts = isset( $_POST['text'] ) && is_array( $_POST['text'] ) ? array_map( 'sanitize_text_field', wp_unslash( $_POST['text'] ) ) : array();
	foreach ( $texts as $id => $text ) {
		$id = (int) $id;
		if ( '' !== $text && wp_attachment_is_image( $id ) && current_user_can( 'edit_post', $id ) ) {
			update_post_meta( $id, '_wp_attachment_image_alt', wp_slash( $text ) );
			++$saved;
		}
	}
	if ( $saved ) {
		update_option( 'webseosc_image_texts', 1 );
	}
	wp_safe_redirect(
		webseosc_url(
			array(
				'tab'   => 'images',
				'saved' => $saved,
			)
		)
	);
	exit;
}
add_action( 'admin_post_webseosc_images', 'webseosc_save_images' );

function webseosc_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	// phpcs:disable WordPress.Security.NonceVerification.Recommended -- these only choose what is shown.
	$images = isset( $_GET['tab'] ) && 'images' === sanitize_key( $_GET['tab'] );
	$saved  = isset( $_GET['saved'] ) ? absint( $_GET['saved'] ) : null;
	// phpcs:enable
	echo '<div class="wrap webseosc"><h1>' . esc_html__( 'Site Check', 'web-seo-solutions-site-check' ) . '</h1><nav class="nav-tab-wrapper">';
	printf( '<a class="nav-tab%s" href="%s">%s</a>', $images ? '' : ' nav-tab-active', esc_url( webseosc_url() ), esc_html__( 'Results', 'web-seo-solutions-site-check' ) );
	printf( '<a class="nav-tab%s" href="%s">%s</a></nav>', $images ? ' nav-tab-active' : '', esc_url( webseosc_url( array( 'tab' => 'images' ) ) ), esc_html__( 'Image texts', 'web-seo-solutions-site-check' ) );
	if ( $images ) {
		webseosc_images( $saved );
	} else {
		webseosc_results();
	}
	echo '</div>';
}

function webseosc_start( $report ) {
	$agreed = (bool) get_option( 'webseosc_agreed' );
	echo '<form id="webseosc-run">';
	if ( ! $agreed ) {
		echo '<p><label><input type="checkbox" name="agree" value="1" required> ';
		echo wp_kses(
			sprintf(
				/* translators: 1: terms link, 2: privacy link */
				__( 'Send the address of this site to the Web SEO Solutions service, which then reads up to 25 of its public pages. I accept the %1$s and the %2$s.', 'web-seo-solutions-site-check' ),
				'<a href="' . esc_url( WEBSEOSC_APP . 'terms' ) . '" target="_blank" rel="noopener">' . esc_html__( 'terms', 'web-seo-solutions-site-check' ) . '</a>',
				'<a href="' . esc_url( WEBSEOSC_APP . 'privacy' ) . '" target="_blank" rel="noopener">' . esc_html__( 'privacy policy', 'web-seo-solutions-site-check' ) . '</a>'
			),
			array(
				'a' => array(
					'href'   => array(),
					'target' => array(),
					'rel'    => array(),
				),
			)
		);
		echo '</label></p>';
	}
	printf( '<p><button class="button button-primary%s">%s</button></p><p id="webseosc-say" role="status"></p></form>', $report ? '' : ' button-hero', $report ? esc_html__( 'Check again', 'web-seo-solutions-site-check' ) : esc_html__( 'Check my site', 'web-seo-solutions-site-check' ) );
}

function webseosc_results() {
	$r = get_option( 'webseosc_report' );
	$r = is_array( $r ) && isset( $r['checks'], $r['groups'], $r['score'] ) ? $r : null;
	if ( '0' === (string) get_option( 'blog_public' ) ) {
		printf( '<div class="webseosc-card webseosc-stop"><h2>%s</h2><p>%s</p><p><a class="button" href="%s">%s</a></p></div>', esc_html__( 'Your whole site is hidden from search engines', 'web-seo-solutions-site-check' ), esc_html__( 'WordPress is set to ask search engines not to show this site. That is useful while a site is being built. If the site is ready, untick “Discourage search engines” under Settings, Reading.', 'web-seo-solutions-site-check' ), esc_url( admin_url( 'options-reading.php' ) ), esc_html__( 'Open the setting', 'web-seo-solutions-site-check' ) );
	}
	echo '<div class="webseosc-card webseosc-top">';
	if ( ! $r ) {
		printf( '<div><h2>%s</h2><p>%s</p>', esc_html__( 'See what search engines see', 'web-seo-solutions-site-check' ), esc_html__( 'The check runs 69 tests in six areas: technical SEO, content, links, structured data, business details and security. You get a score, every result, and the main problems explained. It is free and needs no account.', 'web-seo-solutions-site-check' ) );
		webseosc_start( null );
		echo '</div></div>';
		return;
	}
	/* translators: %d: score from 0 to 100 */
	printf( '<div class="webseosc-score"><strong>%d</strong><span>%s</span></div><div><h2>%s</h2><p>', (int) $r['score'], esc_html__( 'of 100', 'web-seo-solutions-site-check' ), esc_html( $r['host'] ) );
	/* translators: 1: date, 2: pages read, 3: pages found */
	printf( esc_html__( 'Checked on %1$s. %2$d of at least %3$d public pages were read. The score is our own summary, not a Google score.', 'web-seo-solutions-site-check' ), esc_html( wp_date( get_option( 'date_format' ) . ' ' . get_option( 'time_format' ), $r['time'] ) ), (int) $r['pagesRead'], (int) max( $r['pagesRead'], $r['pagesAll'] ) );
	echo '</p>';
	if ( isset( $r['before'] ) ) {
		/* translators: 1: earlier score, 2: date */
		printf( '<p><strong>' . esc_html__( 'Last time: %1$d, on %2$s.', 'web-seo-solutions-site-check' ) . '</strong></p>', (int) $r['before']['score'], esc_html( wp_date( get_option( 'date_format' ), $r['before']['time'] ) ) );
	}
	webseosc_start( $r );
	echo '</div></div>';

	$problems = array_filter(
		$r['checks'],
		static function ( $c ) {
			return in_array( $c['status'], array( 'fail', 'warn' ), true );
		}
	);
	$main     = array_filter(
		$problems,
		static function ( $c ) {
			return '' !== $c['fix'];
		}
	);
	if ( $main ) {
		echo '<h2>' . esc_html__( 'Start here', 'web-seo-solutions-site-check' ) . '</h2>';
		foreach ( $main as $c ) {
			printf( '<div class="webseosc-card"><h3>%s</h3><p>%s</p><p><strong>%s</strong> %s</p>', esc_html( $c['title'] ), esc_html( $c['detail'] ), esc_html__( 'What to do:', 'web-seo-solutions-site-check' ), esc_html( $c['fix'] ) );
			if ( $c['where'] ) {
				echo '<ul>';
				foreach ( $c['where'] as $w ) {
					echo '<li>' . esc_html( $w ) . '</li>';
				}
				if ( $c['total'] > count( $c['where'] ) ) {
					/* translators: %d: number of further places */
					echo '<li>' . esc_html( sprintf( _n( 'and %d more', 'and %d more', $c['total'] - count( $c['where'] ), 'web-seo-solutions-site-check' ), $c['total'] - count( $c['where'] ) ) ) . '</li>';
				}
				echo '</ul>';
			}
			echo '</div>';
		}
	} elseif ( ! $problems ) {
		echo '<div class="webseosc-card"><h2>' . esc_html__( 'No problems found on the pages that were read', 'web-seo-solutions-site-check' ) . '</h2></div>';
	}

	echo '<h2>' . esc_html__( 'All results', 'web-seo-solutions-site-check' ) . '</h2>';
	$names = array(
		'fail' => __( 'Problem', 'web-seo-solutions-site-check' ),
		'warn' => __( 'Can be better', 'web-seo-solutions-site-check' ),
		'pass' => __( 'Good', 'web-seo-solutions-site-check' ),
		'info' => __( 'Note', 'web-seo-solutions-site-check' ),
		'skip' => __( 'Not checked', 'web-seo-solutions-site-check' ),
	);
	$order = array_flip( array_keys( $names ) );
	foreach ( $r['groups'] as $g ) {
		$list = array_filter(
			$r['checks'],
			static function ( $c ) use ( $g, $names ) {
				return $c['group'] === $g['id'] && isset( $names[ $c['status'] ] );
			}
		);
		usort(
			$list,
			static function ( $a, $b ) use ( $order ) {
				return $order[ $a['status'] ] - $order[ $b['status'] ];
			}
		);
		if ( ! $list ) {
			continue;
		}
		printf( '<details class="webseosc-group"><summary><strong>%s</strong> <span>%s</span></summary><table class="widefat striped"><tbody>', esc_html( $g['name'] ), null === $g['score'] ? '' : (int) $g['score'] . ' / 100' );
		foreach ( $list as $c ) {
			printf( '<tr><td class="webseosc-is"><span class="is-%s">%s</span></td><td>%s%s</td></tr>', esc_attr( $c['status'] ), esc_html( $names[ $c['status'] ] ), esc_html( $c['title'] ), '' !== $c['detail'] ? '<br><span class="description">' . esc_html( $c['detail'] ) . '</span>' : '' );
		}
		echo '</tbody></table></details>';
	}

	if ( count( $problems ) > count( $main ) ) {
		$link = add_query_arg( 'site', rawurlencode( $r['host'] ), WEBSEOSC_APP );
		echo '<div class="webseosc-card webseosc-offer"><h2>' . esc_html__( 'Want help with the rest?', 'web-seo-solutions-site-check' ) . '</h2><p>';
		/* translators: %d: number of problems */
		echo esc_html( sprintf( _n( 'The check found %d problem.', 'The check found %d problems.', count( $problems ), 'web-seo-solutions-site-check' ), count( $problems ) ) . ' ' . __( 'The SEO Fix Pack is a separate, optional purchase on our website: a check of up to 200 pages, every problem explained with the pages concerned, a PDF report, an action plan and an add-on plugin made for your site. $29 once, no subscription, refund within 14 days.', 'web-seo-solutions-site-check' ) );
		printf( '</p><p><a class="button" href="%s" target="_blank" rel="noopener">%s</a></p></div>', esc_url( $link ), esc_html__( 'See the SEO Fix Pack', 'web-seo-solutions-site-check' ) );
	}
}

function webseosc_images( $saved ) {
	if ( $saved ) {
		/* translators: %d: number of images */
		printf( '<div class="notice notice-success"><p>%s</p></div>', esc_html( sprintf( _n( '%d text saved.', '%d texts saved.', $saved, 'web-seo-solutions-site-check' ), $saved ) ) );
	}
	$query = new WP_Query(
		array(
			'post_type'      => 'attachment',
			'post_status'    => 'inherit',
			'post_mime_type' => 'image',
			'posts_per_page' => 24,
			'meta_query'     => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- one admin page, 24 rows.
				'relation' => 'OR',
				array(
					'key'     => '_wp_attachment_image_alt',
					'compare' => 'NOT EXISTS',
				),
				array(
					'key'   => '_wp_attachment_image_alt',
					'value' => '',
				),
			),
		)
	);
	if ( ! $query->posts ) {
		echo '<div class="webseosc-card"><h2>' . esc_html__( 'Every picture in the media library has a text', 'web-seo-solutions-site-check' ) . '</h2></div>';
		return;
	}
	/* translators: %d: number of images */
	echo '<p>' . esc_html( sprintf( _n( '%d picture has no text.', '%d pictures have no text.', $query->found_posts, 'web-seo-solutions-site-check' ), $query->found_posts ) . ' ' . __( 'Say in a few words what is in the picture. Search engines and people who cannot see it rely on this text. Leave the field empty for decoration. Texts you save here also appear on pages where the picture was placed without one.', 'web-seo-solutions-site-check' ) ) . '</p>';
	printf( '<form method="post" action="%s"><input type="hidden" name="action" value="webseosc_images">', esc_url( admin_url( 'admin-post.php' ) ) );
	wp_nonce_field( 'webseosc_images' );
	echo '<div class="webseosc-images">';
	foreach ( $query->posts as $p ) {
		echo '<label>' . wp_get_attachment_image( $p->ID, 'thumbnail', true, array( 'alt' => '' ) );
		printf( '<span>%s</span><input type="text" name="text[%d]" value=""></label>', esc_html( wp_basename( (string) get_attached_file( $p->ID ) ) ), (int) $p->ID );
	}
	echo '</div><p><button class="button button-primary">' . esc_html__( 'Save', 'web-seo-solutions-site-check' ) . '</button></p></form>';
}
