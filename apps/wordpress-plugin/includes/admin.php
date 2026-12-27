<?php
/**
 * The plugin's page in the dashboard.
 *
 * @package WebSeoFixPack
 */

defined( 'ABSPATH' ) || exit;

function wsfp_tabs() {
	return array(
		'overview'  => 'Fixes',
		'pages'     => 'Pages',
		'images'    => 'Images',
		'business'  => 'Business',
		'redirects' => 'Redirects',
	);
}

function wsfp_url( $tab = 'overview', $args = array() ) {
	return add_query_arg( array_merge( array( 'page' => 'wsfp' ), 'overview' === $tab ? array() : array( 'tab' => $tab ), $args ), admin_url( 'admin.php' ) );
}

add_action(
	'admin_menu',
	static function () {
		add_menu_page( 'SEO Fix Pack', 'SEO Fix Pack', 'manage_options', 'wsfp', 'wsfp_page', 'dashicons-yes-alt', 81 );
	}
);

add_filter(
	'plugin_action_links_' . plugin_basename( WSFP_FILE ),
	static function ( $links ) {
		array_unshift( $links, '<a href="' . esc_url( wsfp_url() ) . '">Open</a>' );
		return $links;
	}
);

/* Saving. Every form goes through here: permission, nonce, clean values, back to the same tab. */
add_action( 'admin_post_wsfp', 'wsfp_handle' );
function wsfp_handle() {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( 'You are not allowed to do this.', '', array( 'response' => 403 ) );
	}
	check_admin_referer( 'wsfp' );
	$in   = wp_unslash( $_POST ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput -- each value is cleaned below.
	$do   = isset( $in['do'] ) ? sanitize_key( $in['do'] ) : '';
	$tab  = 'overview';
	$back = array( 'done' => 'saved' );
	$on   = wsfp_settings()['on'];

	if ( 'recommended' === $do ) {
		foreach ( wsfp_recommended() as $id ) {
			$on[ $id ] = 1;
		}
		wsfp_save( array( 'on' => $on ) );
		flush_rewrite_rules( false );
		$back['done'] = 'recommended';
	} elseif ( 'fixes' === $do ) {
		$want = isset( $in['on'] ) && is_array( $in['on'] ) ? $in['on'] : array();
		foreach ( wsfp_fixes() as $id => $fix ) {
			if ( $fix['seo'] && wsfp_seo_plugin() ) {
				continue;
			}
			unset( $on[ $id ] );
			if ( ! empty( $want[ $id ] ) ) {
				$on[ $id ] = 1;
			}
		}
		wsfp_save( array( 'on' => $on ) );
		flush_rewrite_rules( false );
	} elseif ( 'visible' === $do ) {
		update_option( 'blog_public', '1' );
		flush_rewrite_rules( false );
		wsfp_clear_caches();
		$back['done'] = 'visible';
	} elseif ( 'pages' === $do ) {
		$tab = 'pages';
		foreach ( isset( $in['p'] ) && is_array( $in['p'] ) ? $in['p'] : array() as $id => $row ) {
			$id = (int) $id;
			if ( ! is_array( $row ) || ! current_user_can( 'edit_post', $id ) ) {
				continue;
			}
			foreach ( array( 'title', 'description' ) as $key ) {
				$value = isset( $row[ $key ] ) && is_string( $row[ $key ] ) ? sanitize_text_field( $row[ $key ] ) : '';
				if ( '' === $value ) {
					delete_post_meta( $id, '_wsfp_' . $key );
				} else {
					update_post_meta( $id, '_wsfp_' . $key, wp_slash( $value ) );
				}
			}
		}
		$save = array();
		foreach ( array( 'home_title', 'home_description' ) as $key ) {
			if ( isset( $in[ $key ] ) && is_string( $in[ $key ] ) ) {
				$save[ $key ] = sanitize_text_field( $in[ $key ] );
			}
		}
		// A description that was written by hand should also be shown.
		if ( ! wsfp_seo_plugin() ) {
			$on['description'] = 1;
			$save['on']        = $on;
		}
		wsfp_save( $save );
		$back['paged'] = isset( $in['paged'] ) ? max( 1, (int) $in['paged'] ) : 1;
	} elseif ( 'images' === $do ) {
		$tab = 'images';
		foreach ( isset( $in['alt'] ) && is_array( $in['alt'] ) ? $in['alt'] : array() as $id => $value ) {
			$value = is_string( $value ) ? sanitize_text_field( $value ) : '';
			if ( '' !== $value && 'attachment' === get_post_type( (int) $id ) && current_user_can( 'edit_post', (int) $id ) ) {
				update_post_meta( (int) $id, '_wp_attachment_image_alt', wp_slash( $value ) );
				$on['alt'] = 1;
			}
		}
		$image = isset( $in['image'] ) ? (int) $in['image'] : 0;
		wsfp_save(
			array(
				'on'    => $on,
				'image' => $image && wp_attachment_is_image( $image ) ? $image : 0,
			)
		);
	} elseif ( 'business' === $do ) {
		$tab = 'business';
		$b   = array();
		foreach ( array_keys( wsfp_business() ) as $key ) {
			$value     = isset( $in['b'][ $key ] ) && is_string( $in['b'][ $key ] ) ? $in['b'][ $key ] : '';
			$b[ $key ] = in_array( $key, array( 'hours', 'profiles' ), true ) ? sanitize_textarea_field( $value ) : sanitize_text_field( $value );
		}
		$b['type']     = preg_replace( '/[^A-Za-z]/', '', $b['type'] );
		$b['email']    = sanitize_email( $b['email'] );
		$b['profiles'] = implode( "\n", array_filter( array_map( 'esc_url_raw', array_map( 'trim', explode( "\n", $b['profiles'] ) ) ) ) );
		$bad           = array_filter(
			array_map( 'trim', explode( "\n", $b['hours'] ) ),
			static function ( $l ) {
				return '' !== $l && ! preg_match( '/^(Mo|Tu|We|Th|Fr|Sa|Su)([-,](Mo|Tu|We|Th|Fr|Sa|Su))* ([01]\d|2[0-4]):[0-5]\d-([01]\d|2[0-4]):[0-5]\d$/', $l );
			}
		);
		if ( $bad ) {
			$back['done'] = 'hours';
		}
		$b['hours'] = implode( "\n", array_diff( array_filter( array_map( 'trim', explode( "\n", $b['hours'] ) ) ), $bad ) );
		if ( empty( $in['show'] ) ) {
			unset( $on['business'] );
		} else {
			$on['business'] = 1;
		}
		wsfp_save(
			array(
				'business' => $b,
				'on'       => $on,
			)
		);
	} elseif ( 'redirects' === $do ) {
		$tab  = 'redirects';
		$list = array();
		foreach ( isset( $in['r'] ) && is_array( $in['r'] ) ? $in['r'] : array() as $r ) {
			$from = isset( $r['from'] ) && is_string( $r['from'] ) ? trim( $r['from'] ) : '';
			$to   = isset( $r['to'] ) && is_string( $r['to'] ) ? trim( $r['to'] ) : '';
			if ( '' === $from || '' === $to || '/' === wsfp_path( $from ) ) {
				continue;
			}
			if ( ! preg_match( '#^(https?://|/)#i', $to ) ) {
				$to = '/' . $to;
			}
			$list[ wsfp_path( $from ) ] = array(
				'from' => sanitize_text_field( wsfp_path( $from ) ),
				'to'   => esc_url_raw( $to ),
			);
		}
		wsfp_save( array( 'redirects' => array_values( array_slice( $list, 0, 500 ) ) ) );
	}
	wp_safe_redirect( wsfp_url( $tab, $back ) );
	exit;
}

function wsfp_form( $do ) {
	echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '"><input type="hidden" name="action" value="wsfp"><input type="hidden" name="do" value="' . esc_attr( $do ) . '">';
	wp_nonce_field( 'wsfp' );
}

function wsfp_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$tabs = wsfp_tabs();
	$tab  = isset( $_GET['tab'] ) ? sanitize_key( $_GET['tab'] ) : 'overview'; // phpcs:ignore WordPress.Security.NonceVerification -- only chooses what to show.
	$tab  = isset( $tabs[ $tab ] ) ? $tab : 'overview';
	$done = isset( $_GET['done'] ) ? sanitize_key( $_GET['done'] ) : ''; // phpcs:ignore WordPress.Security.NonceVerification
	$say  = array(
		'saved'       => array( 'success', 'Saved.' ),
		'recommended' => array( 'success', 'The recommended fixes are on. Open your site and look around, then check it again at app.webseosolutions.net.' ),
		'visible'     => array( 'success', 'Search engines may now show your site. It can take days before pages appear.' ),
		'hours'       => array( 'warning', 'Saved, but one or more lines with opening hours were left out. Write them like this: Mo-Fr 09:00-17:00' ),
	);
	wsfp_style();
	echo '<div class="wrap wsfp"><h1>SEO Fix Pack</h1>';
	if ( isset( $say[ $done ] ) ) {
		printf( '<div class="notice notice-%s is-dismissible"><p>%s</p></div>', esc_attr( $say[ $done ][0] ), esc_html( $say[ $done ][1] ) );
	}
	$host = preg_replace( '/^www\./', '', (string) wp_parse_url( home_url(), PHP_URL_HOST ) );
	$for  = wsfp_report()['host'];
	if ( $for && $for !== $host ) {
		printf( '<div class="notice notice-warning"><p>The report in this copy is about <strong>%s</strong>, but this site is <strong>%s</strong>. The fixes still work, but the recommendations may not fit.</p></div>', esc_html( $for ), esc_html( $host ) );
	}
	echo '<nav class="nav-tab-wrapper">';
	foreach ( $tabs as $id => $name ) {
		printf( '<a href="%s" class="nav-tab%s"%s>%s</a>', esc_url( wsfp_url( $id ) ), $id === $tab ? ' nav-tab-active' : '', $id === $tab ? ' aria-current="page"' : '', esc_html( $name ) );
	}
	echo '</nav>';
	call_user_func( 'wsfp_tab_' . $tab );
	echo '</div>';
}

function wsfp_tab_overview() {
	$r   = wsfp_report();
	$seo = wsfp_seo_plugin();
	if ( '0' === (string) get_option( 'blog_public' ) ) {
		echo '<div class="wsfp-card wsfp-stop"><h2>Your whole site is hidden from Google</h2><p>WordPress is set to ask search engines not to show this site. This is useful while a site is being built. If the site is ready, make it visible.</p>';
		wsfp_form( 'visible' );
		echo '<button class="button button-primary">Make the site visible</button></form></div>';
	}
	echo '<div class="wsfp-card wsfp-top">';
	if ( null !== $r['score'] ) {
		printf( '<div class="wsfp-score"><strong>%d</strong><span>of 100</span></div>', (int) $r['score'] );
		$time = strtotime( $r['checkedAt'] );
		printf( '<div><h2>%s</h2><p>Checked%s. %d pages were read and %d problems were found. The score is our own summary, not a Google score.</p>', esc_html( $r['host'] ), $time ? ' on ' . esc_html( date_i18n( get_option( 'date_format' ), $time ) ) : '', (int) $r['pagesRead'], count( $r['problems'] ) );
	} else {
		echo '<div><h2>No report in this copy</h2><p>You can still use every fix below.</p>';
	}
	$rec = wsfp_recommended();
	if ( $rec ) {
		wsfp_form( 'recommended' );
		printf( '<p><button class="button button-primary button-hero">Turn on %d recommended %s</button></p><p class="description">These match problems in your report. You can turn each one off again below.</p></form>', count( $rec ), 1 === count( $rec ) ? 'fix' : 'fixes' );
	} elseif ( null !== $r['score'] ) {
		echo '<p><strong>All recommended fixes are on.</strong> Next: ' . ( $seo ? 'fill in the Images and Business tabs.' : 'write titles and descriptions on the Pages tab, then fill in the Images and Business tabs.' ) . '</p>';
	}
	echo '<p><a href="https://app.webseosolutions.net/" target="_blank" rel="noopener">Check the site again</a> in the browser you bought the Fix Pack with, and see the old and new score.</p></div></div>';

	if ( $seo ) {
		printf( '<div class="notice notice-info inline"><p><strong>%s</strong> is active, so it stays in charge of titles, descriptions, share previews, structured data for pages and the sitemap. Two plugins doing the same would give Google two answers. The other fixes work next to it.</p></div>', esc_html( $seo ) );
	}

	echo '<h2>Fixes</h2>';
	wsfp_form( 'fixes' );
	echo '<div class="wsfp-list">';
	$state = wsfp_settings()['on'];
	foreach ( wsfp_fixes() as $id => $fix ) {
		$theirs = $fix['seo'] && $seo;
		$found  = array_filter( array_map( 'wsfp_problem', $fix['checks'] ) );
		printf(
			'<label class="wsfp-row%s"><input type="checkbox" name="on[%s]" value="1"%s%s><span><strong>%s</strong>%s<br><span class="description">%s</span></span></label>',
			$theirs ? ' is-off' : '',
			esc_attr( $id ),
			checked( ! $theirs && ! empty( $state[ $id ] ), true, false ),
			disabled( $theirs, true, false ),
			esc_html( $fix['name'] ),
			$theirs ? ' <em>handled by ' . esc_html( $seo ) . '</em>' : ( $found ? ' <em class="wsfp-found">in your report</em>' : '' ),
			esc_html( $fix['text'] )
		);
	}
	echo '</div><p><button class="button button-primary">Save</button></p></form>';

	$covered = array();
	foreach ( wsfp_fixes() as $fix ) {
		if ( ! ( $fix['seo'] && $seo ) ) {
			$covered = array_merge( $covered, $fix['checks'] );
		}
	}
	$elsewhere = array(
		'title'              => 'pages',
		'title-length'       => 'pages',
		'title-unique'       => 'pages',
		'description-length' => 'pages',
		'description-unique' => 'pages',
		'broken-internal'    => 'redirects',
		'server-errors'      => 'redirects',
	);
	$left = array_filter(
		$r['problems'],
		static function ( $p ) use ( $covered ) {
			return ! in_array( $p['id'], $covered, true );
		}
	);
	if ( $left ) {
		echo '<h2>Work that needs you</h2><p>A plugin cannot do these for you, because they depend on your text, theme or server.</p><div class="wsfp-list">';
		foreach ( $left as $p ) {
			printf( '<details class="wsfp-row"><summary><strong>%s</strong> <span class="description">%s</span></summary><p>%s</p><p>%s</p>', esc_html( $p['title'] ), esc_html( $p['detail'] ), esc_html( $p['fix'] ), isset( $elsewhere[ $p['id'] ] ) && ! ( $seo && 'pages' === $elsewhere[ $p['id'] ] ) ? '<a href="' . esc_url( wsfp_url( $elsewhere[ $p['id'] ] ) ) . '">Open the ' . esc_html( wsfp_tabs()[ $elsewhere[ $p['id'] ] ] ) . ' tab</a>' : '' );
			if ( ! empty( $p['where'] ) ) {
				echo '<ul>';
				foreach ( $p['where'] as $w ) {
					echo '<li>' . esc_html( $w ) . '</li>';
				}
				echo '</ul>';
			}
			echo '</details>';
		}
		echo '</div>';
	}
}

/** Notes from the report about one address. */
function wsfp_notes( $url ) {
	$out  = array();
	$text = array(
		'title'              => 'no title',
		'title-length'       => 'title too short or too long',
		'title-unique'       => 'title used twice',
		'description'        => 'no description',
		'description-length' => 'description too short or too long',
		'description-unique' => 'description used twice',
		'noindex'            => 'hidden from search',
		'thin'               => 'very little text',
	);
	$path = wsfp_path( $url );
	foreach ( $text as $id => $note ) {
		$p = wsfp_problem( $id );
		foreach ( $p ? $p['where'] : array() as $w ) {
			if ( wsfp_path( strtok( $w, ' ' ) ) === $path ) {
				$out[] = $note;
				break;
			}
		}
	}
	return $out;
}

function wsfp_fields( $name_title, $name_text, $title, $text, $hint_title, $hint_text ) {
	printf(
		'<label>Title <span class="wsfp-count" data-min="15" data-max="65"></span><input type="text" name="%s" value="%s" placeholder="%s"></label><label>Description <span class="wsfp-count" data-min="50" data-max="170"></span><textarea rows="2" name="%s" placeholder="%s">%s</textarea></label>',
		esc_attr( $name_title ),
		esc_attr( $title ),
		esc_attr( $hint_title ),
		esc_attr( $name_text ),
		esc_attr( $hint_text ),
		esc_textarea( $text )
	);
}

function wsfp_tab_pages() {
	$seo = wsfp_seo_plugin();
	if ( $seo ) {
		printf( '<div class="wsfp-card"><h2>Edit titles and descriptions in %1$s</h2><p>%1$s is active and prints them, so they are not edited here. Open a page in the editor and look for its section. The pages your report names are listed in action-plan.md and pages.csv from the Fix Pack.</p></div>', esc_html( $seo ) );
		return;
	}
	$types = array_diff( get_post_types( array( 'public' => true ) ), array( 'attachment' ) );
	$paged = isset( $_GET['paged'] ) ? max( 1, (int) $_GET['paged'] ) : 1; // phpcs:ignore WordPress.Security.NonceVerification
	$query = new WP_Query(
		array(
			'post_type'           => $types,
			'post_status'         => 'publish',
			'posts_per_page'      => 20,
			'paged'               => $paged,
			'ignore_sticky_posts' => true,
			'orderby'             => array(
				'post_type' => 'ASC',
				'title'     => 'ASC',
			),
		)
	);
	echo '<p>Say what the page offers and, for a local business, where. Google often uses the title as the headline in search. Leave a field empty to keep what WordPress shows now.</p>';
	wsfp_form( 'pages' );
	printf( '<input type="hidden" name="paged" value="%d">', (int) $paged );
	$s = wsfp_settings();
	if ( 1 === $paged && 'page' !== get_option( 'show_on_front' ) ) {
		echo '<div class="wsfp-card wsfp-edit"><h3>Home page</h3>';
		wsfp_fields( 'home_title', 'home_description', $s['home_title'], $s['home_description'], get_bloginfo( 'name' ), get_bloginfo( 'description' ) );
		echo '</div>';
	}
	foreach ( $query->posts as $p ) {
		$url   = get_permalink( $p );
		$notes = wsfp_notes( $url );
		printf( '<div class="wsfp-card wsfp-edit"><h3>%s <a href="%s" target="_blank" rel="noopener">%s</a></h3>', esc_html( get_the_title( $p ) ? get_the_title( $p ) : '(no title)' ), esc_url( $url ), esc_html( wsfp_path( $url ) ) );
		if ( $notes ) {
			echo '<p class="wsfp-found">In your report: ' . esc_html( implode( ', ', $notes ) ) . '</p>';
		}
		wsfp_fields( "p[$p->ID][title]", "p[$p->ID][description]", (string) get_post_meta( $p->ID, '_wsfp_title', true ), (string) get_post_meta( $p->ID, '_wsfp_description', true ), ( (int) get_option( 'page_on_front' ) === $p->ID ? '' : wp_strip_all_tags( get_the_title( $p ) ) . ' - ' ) . get_bloginfo( 'name' ), 'Without your text, the first sentences of the page are used' );
		echo '</div>';
	}
	echo '<p><button class="button button-primary">Save this list</button></p></form>';
	wsfp_paging( 'pages', $paged, (int) $query->max_num_pages );
	wsfp_counter();
}

function wsfp_paging( $tab, $paged, $max ) {
	if ( $max < 2 ) {
		return;
	}
	echo '<p class="wsfp-paging">';
	if ( $paged > 1 ) {
		printf( '<a class="button" href="%s">Previous</a> ', esc_url( wsfp_url( $tab, array( 'paged' => $paged - 1 ) ) ) );
	}
	printf( 'Page %d of %d ', (int) $paged, (int) $max );
	if ( $paged < $max ) {
		printf( '<a class="button" href="%s">Next</a>', esc_url( wsfp_url( $tab, array( 'paged' => $paged + 1 ) ) ) );
	}
	echo ' <span class="description">Save before you go to another list.</span></p>';
}

/** The picture for links to pages that have none of their own. */
function wsfp_share_picture() {
	if ( wsfp_seo_plugin() ) {
		printf( '<input type="hidden" name="image" value="%d">', (int) wsfp_settings()['image'] );
		return;
	}
	$id = (int) wsfp_settings()['image'];
	printf( '<div class="wsfp-card"><h2>Picture for shared links</h2><p>Shown on Facebook, WhatsApp and similar when a page has no picture of its own. Best size: 1200 by 630 pixels.</p><div id="wsfp-picture">%s</div><input type="hidden" name="image" id="wsfp-image" value="%d"><p><button type="button" class="button" id="wsfp-choose">Choose a picture</button> <button type="button" class="button-link" id="wsfp-clear"%s>Remove</button></p></div>', $id ? wp_get_attachment_image( $id, 'medium' ) : '', (int) $id, $id ? '' : ' hidden' ); // phpcs:ignore WordPress.Security.EscapeOutput -- built by WordPress.
}

add_action(
	'admin_enqueue_scripts',
	static function ( $hook ) {
		if ( 'toplevel_page_wsfp' === $hook && isset( $_GET['tab'] ) && 'images' === $_GET['tab'] ) { // phpcs:ignore WordPress.Security.NonceVerification
			wp_enqueue_media();
			wp_add_inline_script(
				'media-editor',
				'jQuery(function($){var f;$("#wsfp-choose").on("click",function(){if(!f){f=wp.media({title:"Picture for shared links",library:{type:"image"},multiple:false});f.on("select",function(){var a=f.state().get("selection").first().toJSON(),u=a.sizes&&a.sizes.medium?a.sizes.medium.url:a.url;$("#wsfp-image").val(a.id);$("#wsfp-picture").empty().append($("<img>",{src:u,alt:""}));$("#wsfp-clear").prop("hidden",false);});}f.open();});$("#wsfp-clear").on("click",function(){$("#wsfp-image").val(0);$("#wsfp-picture").empty();$(this).prop("hidden",true);});});'
			);
		}
	}
);

function wsfp_tab_images() {
	wsfp_form( 'images' );
	wsfp_share_picture();
	$query = new WP_Query(
		array(
			'post_type'      => 'attachment',
			'post_status'    => 'inherit',
			'post_mime_type' => 'image',
			'posts_per_page' => 24,
			'meta_query'     => array( // phpcs:ignore WordPress.DB.SlowDBQuery -- admin page, 24 rows.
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
		echo '<p><button class="button button-primary">Save</button></p></form>';
		echo '<div class="wsfp-card"><h2>Every picture in the media library has a text</h2><p>Pictures built into your theme are not in the library and are not listed here.</p></div>';
		return;
	}
	printf( '<p>%d %s without a text. Say what is in the picture in a few words, for example “Chocolate birthday cake with candles”. Leave the field empty for pictures that are only decoration.</p>', (int) $query->found_posts, 1 === (int) $query->found_posts ? 'picture is' : 'pictures are' );
	echo '<div class="wsfp-images">';
	foreach ( $query->posts as $p ) {
		printf( '<label>%s<span>%s</span><input type="text" name="alt[%d]" value=""></label>', wp_get_attachment_image( $p->ID, 'thumbnail', true, array( 'alt' => '' ) ), esc_html( wp_basename( (string) get_attached_file( $p->ID ) ) ), (int) $p->ID ); // phpcs:ignore WordPress.Security.EscapeOutput -- built by WordPress.
	}
	echo '</div><p><button class="button button-primary">Save</button></p></form>';
}

function wsfp_tab_business() {
	$b     = wsfp_business();
	$types = array(
		''                    => 'Choose for me',
		'Organization'        => 'Company or organisation without a public address',
		'LocalBusiness'       => 'Local business, any kind',
		'Restaurant'          => 'Restaurant',
		'CafeOrCoffeeShop'    => 'Cafe',
		'Bakery'              => 'Bakery',
		'LodgingBusiness'     => 'Accommodation',
		'Hotel'               => 'Hotel',
		'HairSalon'           => 'Hair salon',
		'BeautySalon'         => 'Beauty salon',
		'Dentist'             => 'Dentist',
		'MedicalClinic'       => 'Medical clinic',
		'Attorney'            => 'Lawyer',
		'AccountingService'   => 'Accountant',
		'RealEstateAgent'     => 'Real estate agent',
		'Store'               => 'Shop',
		'AutoRepair'          => 'Car repair',
		'Plumber'             => 'Plumber',
		'Electrician'         => 'Electrician',
		'GeneralContractor'   => 'Builder',
		'MovingCompany'       => 'Moving company',
		'ProfessionalService' => 'Other professional service',
	);
	if ( $b['type'] && ! isset( $types[ $b['type'] ] ) ) {
		$types[ $b['type'] ] = $b['type'];
	}
	$rows = array(
		'name'     => array( 'Business name', 'As customers know it, without added keywords' ),
		'phone'    => array( 'Phone', 'With the country code, for example +43 1 234 5678' ),
		'email'    => array( 'Email', '' ),
		'street'   => array( 'Street and number', 'Leave the address empty if customers do not visit you' ),
		'city'     => array( 'City', '' ),
		'region'   => array( 'Region or state', 'Only if it is part of the address' ),
		'postcode' => array( 'Postal code', '' ),
		'country'  => array( 'Country code', 'Two letters, for example US, DE or RS' ),
	);
	echo '<p>Google and AI tools read these details from the code of your site. Use the same name, address and phone as on your Google listing, and only details that visitors can also find on the site.' . ( null === wsfp_settings()['business'] && array_filter( wsfp_report()['business'] ) ? ' <strong>We filled in what your site already says. Check it before you save.</strong>' : '' ) . '</p>';
	wsfp_form( 'business' );
	echo '<table class="form-table"><tr><th><label for="b-type">Kind of business</label></th><td><select id="b-type" name="b[type]">';
	foreach ( $types as $value => $name ) {
		printf( '<option value="%s"%s>%s</option>', esc_attr( $value ), selected( $b['type'], $value, false ), esc_html( $name ) );
	}
	echo '</select></td></tr>';
	foreach ( $rows as $key => $row ) {
		printf( '<tr><th><label for="b-%1$s">%2$s</label></th><td><input class="regular-text" id="b-%1$s" name="b[%1$s]" value="%3$s"><p class="description">%4$s</p></td></tr>', esc_attr( $key ), esc_html( $row[0] ), esc_attr( $b[ $key ] ), esc_html( $row[1] ) );
	}
	printf( '<tr><th><label for="b-hours">Opening hours</label></th><td><textarea id="b-hours" name="b[hours]" rows="3" class="regular-text" placeholder="Mo-Fr 09:00-17:00">%s</textarea><p class="description">One line for each group of days: Mo-Fr 09:00-17:00. Used only with an address.</p></td></tr>', esc_textarea( $b['hours'] ) );
	printf( '<tr><th><label for="b-profiles">Your profiles</label></th><td><textarea id="b-profiles" name="b[profiles]" rows="4" class="large-text" placeholder="https://www.facebook.com/yourpage">%s</textarea><p class="description">One address on each line: Facebook, Instagram, LinkedIn and similar.</p></td></tr>', esc_textarea( $b['profiles'] ) );
	$theirs = wsfp_problem( 'business-data' ) || wsfp_problem( 'identity' ) || ! wsfp_report()['host'];
	printf( '<tr><th>Show it</th><td><label><input type="checkbox" name="show" value="1"%s> Add these details to the site</label>%s</td></tr></table>', checked( wsfp_on( 'business' ) || $theirs, true, false ), $theirs ? '' : '<p class="description">Your report found business details that something else on the site already adds. Correct them there instead of adding a second set.</p>' );
	echo '<p><button class="button button-primary">Save</button></p></form>';
}

function wsfp_tab_redirects() {
	$list = wsfp_settings()['redirects'];
	$have = array_map(
		static function ( $r ) {
			return wsfp_path( $r['from'] );
		},
		$list
	);
	$found = array();
	foreach ( wsfp_report()['broken'] as $b ) {
		$path = wsfp_path( $b['url'] );
		if ( '/' !== $path && ! in_array( $path, $have, true ) && ! isset( $found[ $path ] ) ) {
			$found[ $path ] = $b['from'];
		}
	}
	echo '<p>Send visitors from an address that no longer exists to the page that replaced it. A redirect works only where the site would show “page not found”, so it cannot hide a page that works.</p>';
	wsfp_form( 'redirects' );
	echo '<table class="widefat striped wsfp-redirects"><thead><tr><th>Old address</th><th>New address</th></tr></thead><tbody>';
	$i   = 0;
	$row = static function ( $from, $to, $note = '' ) use ( &$i ) {
		printf( '<tr><td><input type="text" aria-label="Old address" name="r[%1$d][from]" value="%2$s" placeholder="/old-page/">%4$s</td><td><input type="text" aria-label="New address" name="r[%1$d][to]" value="%3$s" placeholder="/new-page/"></td></tr>', (int) $i++, esc_attr( $from ), esc_attr( $to ), $note ? '<p class="description">' . esc_html( $note ) . '</p>' : '' );
	};
	foreach ( $list as $r ) {
		$row( $r['from'], $r['to'] );
	}
	foreach ( $found as $path => $from ) {
		$row( $path, '', 'Broken in your report. Linked from ' . $from );
	}
	for ( $n = 0; $n < 3; $n++ ) {
		$row( '', '' );
	}
	echo '</tbody></table><p class="description">Rows without a new address are not saved. To remove a redirect, empty its row.</p><p><button class="button button-primary">Save</button></p></form>';
}

function wsfp_style() {
	?>
	<style>
		.wsfp{max-width:980px}.wsfp .nav-tab-wrapper{margin-bottom:18px}
		.wsfp-card{background:#fff;border:1px solid #c3c4c7;padding:18px 20px;margin:0 0 14px}.wsfp-card h2,.wsfp-card h3{margin-top:0}
		.wsfp-stop{border-left:4px solid #d63638}.wsfp-top{display:flex;gap:26px;align-items:flex-start}
		.wsfp-score{flex:none;text-align:center;color:#112d50}.wsfp-score strong{display:block;font-size:54px;line-height:1}
		.wsfp-list{background:#fff;border:1px solid #c3c4c7}.wsfp-row{display:flex;gap:12px;padding:13px 16px;border-bottom:1px solid #e3e4e6}.wsfp-row:last-child{border:0}
		details.wsfp-row{display:block}.wsfp-row summary{cursor:pointer}.wsfp-row ul{list-style:disc;margin-left:20px;overflow-wrap:anywhere}.wsfp-row.is-off{opacity:.65}
		.wsfp em{font-style:normal;color:#646970}.wsfp .wsfp-found{color:#8a4b00}
		.wsfp-edit h3 a{font-weight:400;font-size:13px;margin-left:6px}.wsfp-edit label{display:block;margin-top:10px;font-weight:600}.wsfp-edit input,.wsfp-edit textarea{display:block;width:100%;margin-top:4px;font-weight:400}
		.wsfp-count{font-weight:400;color:#646970}.wsfp-count.is-bad{color:#8a4b00}
		.wsfp-images{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px}.wsfp-images label{background:#fff;border:1px solid #c3c4c7;padding:12px;overflow-wrap:anywhere}
		.wsfp-images img{display:block;width:100%;height:130px;object-fit:contain;background:#f6f7f7}.wsfp-images span{display:block;margin:8px 0 4px;font-size:12px;color:#646970}.wsfp-images input{width:100%}
		.wsfp-redirects input{width:100%}
		@media(max-width:600px){.wsfp-top{display:block}.wsfp-score{text-align:left;margin-bottom:12px}}
	</style>
	<?php
}

function wsfp_counter() {
	?>
	<script>
	document.querySelectorAll('.wsfp-edit label').forEach(function (l) {
		var f = l.querySelector('input,textarea'), c = l.querySelector('.wsfp-count');
		function show() {
			var n = Array.from(f.value.trim()).length, min = +c.dataset.min, max = +c.dataset.max;
			c.textContent = n ? '(' + n + ' characters' + (n < min ? ', a little short' : n > max ? ', may be cut' : '') + ')' : '';
			c.classList.toggle('is-bad', n > 0 && (n < min || n > max));
		}
		f.addEventListener('input', show); show();
	});
	</script>
	<?php
}
