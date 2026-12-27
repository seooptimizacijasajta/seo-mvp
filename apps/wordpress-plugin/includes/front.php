<?php
/**
 * What visitors and search engines receive.
 *
 * @package WebSeoFixPack
 */

defined( 'ABSPATH' ) || exit;

/** The post behind the current address, or null on lists, protected posts and other views. */
function wsfp_current_post() {
	$post = is_singular() ? get_queried_object() : ( is_home() && ! is_front_page() ? get_post( (int) get_option( 'page_for_posts' ) ) : null );
	return $post instanceof WP_Post ? $post : null;
}

function wsfp_is_blog_home() {
	return is_front_page() && is_home();
}

/* Titles: only the ones the owner wrote. */
function wsfp_filter_title( $title ) {
	if ( wsfp_seo_plugin() || is_paged() ) {
		return $title;
	}
	$post = wsfp_current_post();
	$own  = $post ? get_post_meta( $post->ID, '_wsfp_title', true ) : ( wsfp_is_blog_home() ? wsfp_settings()['home_title'] : '' );
	return '' !== trim( (string) $own ) ? esc_html( $own ) : $title;
}
add_filter( 'pre_get_document_title', 'wsfp_filter_title', 20 );

function wsfp_title_text() {
	return html_entity_decode( wp_get_document_title(), ENT_QUOTES, 'UTF-8' );
}

function wsfp_description_text() {
	$post = wsfp_current_post();
	if ( $post ) {
		$own = trim( (string) get_post_meta( $post->ID, '_wsfp_description', true ) );
		if ( '' !== $own ) {
			return $own;
		}
		if ( post_password_required( $post ) ) {
			return '';
		}
		$text = has_excerpt( $post ) ? $post->post_excerpt : preg_replace( '#</(p|h[1-6]|li|div|td|figcaption)>#i', ' $0', strip_shortcodes( excerpt_remove_blocks( $post->post_content ) ) );
		$text = wsfp_shorten( preg_replace( '#<h1\b.*?</h1>#is', ' ', $text ), 155 );
		if ( '' === $text && is_home() ) {
			$text = wsfp_shorten( get_bloginfo( 'description' ), 155 );
		}
		return mb_strlen( $text ) >= 25 ? $text : '';
	}
	if ( is_paged() ) {
		return '';
	}
	if ( wsfp_is_blog_home() ) {
		$own = trim( wsfp_settings()['home_description'] );
		return '' !== $own ? $own : wsfp_shorten( get_bloginfo( 'description' ), 155 );
	}
	if ( is_category() || is_tag() || is_tax() ) {
		return wsfp_shorten( term_description(), 155 );
	}
	return '';
}

/** Address of the current view, for canonical and share tags. */
function wsfp_current_url() {
	$post = is_singular() ? get_queried_object() : null;
	if ( $post instanceof WP_Post ) {
		$url = wp_get_canonical_url( $post );
		return $url ? $url : '';
	}
	$url = '';
	if ( is_front_page() ) {
		$url = home_url( '/' );
	} elseif ( is_home() ) {
		$url = get_permalink( (int) get_option( 'page_for_posts' ) );
	} elseif ( is_category() || is_tag() || is_tax() ) {
		$url = get_term_link( get_queried_object() );
	} elseif ( is_author() ) {
		$url = get_author_posts_url( (int) get_queried_object_id() );
	} elseif ( is_post_type_archive() ) {
		$url = get_post_type_archive_link( get_query_var( 'post_type' ) );
	}
	if ( ! is_string( $url ) || '' === $url ) {
		return '';
	}
	return is_paged() ? get_pagenum_link( (int) get_query_var( 'paged' ), false ) : $url;
}

/** Picture for share previews: featured image, first picture in the text, the chosen default, the site icon. */
function wsfp_image() {
	$ids  = array();
	$post = wsfp_current_post();
	if ( $post && ! post_password_required( $post ) ) {
		$ids[] = (int) get_post_thumbnail_id( $post );
		if ( preg_match( '/\bwp-image-(\d+)/', $post->post_content, $m ) ) {
			$ids[] = (int) $m[1];
		}
	}
	$ids[] = (int) wsfp_settings()['image'];
	$ids[] = (int) get_theme_mod( 'custom_logo' );
	$ids[] = (int) get_option( 'site_icon' );
	foreach ( array_filter( $ids ) as $id ) {
		$src = wp_get_attachment_image_src( $id, 'large' );
		if ( $src && ! preg_match( '/\.svg$/i', $src[0] ) ) {
			return array(
				'url'    => $src[0],
				'width'  => (int) $src[1],
				'height' => (int) $src[2],
				'alt'    => trim( (string) get_post_meta( $id, '_wp_attachment_image_alt', true ) ),
			);
		}
	}
	return null;
}

function wsfp_head() {
	if ( is_404() || is_search() ) {
		return;
	}
	$description = wsfp_on( 'description' ) || wsfp_on( 'og' ) || wsfp_on( 'schema' ) ? wsfp_description_text() : '';
	$url         = wsfp_current_url();
	if ( wsfp_on( 'description' ) && '' !== $description ) {
		printf( "<meta name=\"description\" content=\"%s\" />\n", esc_attr( $description ) );
	}
	if ( wsfp_on( 'canonical' ) && ! is_singular() && $url ) {
		printf( "<link rel=\"canonical\" href=\"%s\" />\n", esc_url( $url ) );
	}
	if ( wsfp_on( 'og' ) ) {
		$image = wsfp_image();
		$tags  = array(
			'og:type'        => is_singular( 'post' ) ? 'article' : 'website',
			'og:site_name'   => html_entity_decode( get_bloginfo( 'name' ), ENT_QUOTES, 'UTF-8' ),
			'og:title'       => wsfp_title_text(),
			'og:description' => $description,
			'og:url'         => $url,
			'og:locale'      => get_locale(),
		);
		if ( $image ) {
			$tags['og:image']        = $image['url'];
			$tags['og:image:width']  = $image['width'];
			$tags['og:image:height'] = $image['height'];
			$tags['og:image:alt']    = $image['alt'];
		}
		foreach ( $tags as $key => $value ) {
			if ( '' !== (string) $value ) {
				printf( "<meta property=\"%s\" content=\"%s\" />\n", esc_attr( $key ), esc_attr( $value ) );
			}
		}
		printf( "<meta name=\"twitter:card\" content=\"%s\" />\n", $image && $image['width'] >= 600 ? 'summary_large_image' : 'summary' );
	}
	$graph = array_values( array_filter( array_merge( wsfp_on( 'business' ) ? array( wsfp_business_node() ) : array(), wsfp_on( 'schema' ) ? wsfp_page_nodes( $url, $description ) : array() ) ) );
	if ( $graph ) {
		echo '<script type="application/ld+json">' . wp_json_encode(
			array(
				'@context' => 'https://schema.org',
				'@graph'   => $graph,
			),
			JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
		) . "</script>\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- JSON with < > & encoded.
	}
}
add_action( 'wp_head', 'wsfp_head', 2 );

function wsfp_business_node() {
	$b = wsfp_business();
	if ( '' === $b['name'] ) {
		return null;
	}
	$address = array_filter(
		array(
			'streetAddress'   => $b['street'],
			'addressLocality' => $b['city'],
			'addressRegion'   => $b['region'],
			'postalCode'      => $b['postcode'],
			'addressCountry'  => $b['country'],
		)
	);
	$local   = $b['street'] && $b['city'];
	$node    = array(
		'@type' => $b['type'] ? $b['type'] : ( $local ? 'LocalBusiness' : 'Organization' ),
		'@id'   => home_url( '/#business' ),
		'name'  => $b['name'],
		'url'   => home_url( '/' ),
	);
	if ( $b['phone'] ) {
		$node['telephone'] = $b['phone'];
	}
	if ( $b['email'] ) {
		$node['email'] = $b['email'];
	}
	if ( $address ) {
		$node['address'] = array_merge( array( '@type' => 'PostalAddress' ), $address );
	}
	$lines = static function ( $text ) {
		return array_values( array_filter( array_map( 'trim', explode( "\n", $text ) ) ) );
	};
	if ( $local && $b['hours'] ) {
		$node['openingHours'] = $lines( $b['hours'] );
	}
	if ( $b['profiles'] ) {
		$node['sameAs'] = $lines( $b['profiles'] );
	}
	$logo = wp_get_attachment_image_url( (int) get_theme_mod( 'custom_logo' ), 'full' );
	if ( $logo ) {
		$node['logo']  = $logo;
		$node['image'] = $logo;
	}
	return $node;
}

function wsfp_page_nodes( $url, $description ) {
	if ( ! $url ) {
		return array();
	}
	$site  = array(
		'@type'      => 'WebSite',
		'@id'        => home_url( '/#website' ),
		'url'        => home_url( '/' ),
		'name'       => html_entity_decode( get_bloginfo( 'name' ), ENT_QUOTES, 'UTF-8' ),
		'inLanguage' => get_bloginfo( 'language' ),
	);
	$page  = array(
		'@type'      => is_singular() || is_front_page() ? 'WebPage' : 'CollectionPage',
		'@id'        => $url . '#webpage',
		'url'        => $url,
		'name'       => wsfp_title_text(),
		'inLanguage' => get_bloginfo( 'language' ),
		'isPartOf'   => array( '@id' => home_url( '/#website' ) ),
	);
	$nodes = array( &$site, &$page );
	if ( '' !== $description ) {
		$page['description'] = $description;
	}
	if ( wsfp_on( 'business' ) && wsfp_business_node() ) {
		$site['publisher'] = array( '@id' => home_url( '/#business' ) );
	}
	$post = is_singular() ? get_queried_object() : null;
	if ( $post instanceof WP_Post ) {
		$page['datePublished'] = get_the_date( 'c', $post );
		$page['dateModified']  = get_the_modified_date( 'c', $post );
		$plain                 = static function ( $p ) {
			return html_entity_decode( wp_strip_all_tags( get_the_title( $p ) ), ENT_QUOTES, 'UTF-8' );
		};
		if ( 'post' === $post->post_type ) {
			$image   = wsfp_image();
			$article = array(
				'@type'            => 'Article',
				'@id'              => $url . '#article',
				'headline'         => $plain( $post ),
				'datePublished'    => $page['datePublished'],
				'dateModified'     => $page['dateModified'],
				'mainEntityOfPage' => array( '@id' => $url . '#webpage' ),
				'author'           => array(
					'@type' => 'Person',
					'name'  => get_the_author_meta( 'display_name', (int) $post->post_author ),
				),
			);
			if ( $image ) {
				$article['image'] = $image['url'];
			}
			$nodes[] = $article;
		}
		if ( ! is_front_page() ) {
			$trail = array( array( get_bloginfo( 'name' ), home_url( '/' ) ) );
			foreach ( array_reverse( get_post_ancestors( $post ) ) as $id ) {
				$trail[] = array( $plain( $id ), get_permalink( $id ) );
			}
			$trail[] = array( $plain( $post ), $url );
			$items   = array();
			foreach ( $trail as $i => $t ) {
				$items[] = array(
					'@type'    => 'ListItem',
					'position' => $i + 1,
					'name'     => html_entity_decode( $t[0], ENT_QUOTES, 'UTF-8' ),
					'item'     => $t[1],
				);
			}
			$nodes[] = array(
				'@type'           => 'BreadcrumbList',
				'itemListElement' => $items,
			);
		}
	}
	return $nodes;
}

/* Pictures placed on a page without a text get the one from the media library. */
function wsfp_image_text( $tag, $context, $id ) {
	if ( ! $id || ! wsfp_on( 'alt' ) || preg_match( '/\salt\s*=\s*(["\'])\s*[^"\'\s]/', $tag ) ) {
		return $tag;
	}
	$alt = trim( (string) get_post_meta( $id, '_wp_attachment_image_alt', true ) );
	if ( '' === $alt ) {
		return $tag;
	}
	$tag = preg_replace( '/\salt(\s*=\s*(["\']).*?\2)?(?=[\s\/>])/', '', $tag, 1 );
	return preg_replace_callback(
		'/^<img\b/i',
		static function () use ( $alt ) {
			return '<img alt="' . esc_attr( $alt ) . '"';
		},
		$tag
	);
}
add_filter( 'wp_content_img_tag', 'wsfp_image_text', 20, 3 );

/* Headers. */
function wsfp_headers() {
	if ( headers_sent() ) {
		return;
	}
	if ( wsfp_on( 'nosniff' ) ) {
		header( 'X-Content-Type-Options: nosniff' );
	}
	if ( wsfp_on( 'frame' ) && ! is_embed() ) {
		header( 'X-Frame-Options: SAMEORIGIN' );
	}
	if ( wsfp_on( 'referrer' ) ) {
		header( 'Referrer-Policy: strict-origin-when-cross-origin' );
	}
	if ( wsfp_on( 'hsts' ) && is_ssl() ) {
		header( 'Strict-Transport-Security: max-age=31536000' );
	}
	if ( wsfp_on( 'version' ) ) {
		header_remove( 'X-Powered-By' );
	}
}
add_action( 'template_redirect', 'wsfp_headers', 0 );

function wsfp_setup() {
	if ( wsfp_on( 'version' ) ) {
		remove_action( 'wp_head', 'wp_generator' );
		add_filter( 'the_generator', '__return_empty_string' );
	}
	if ( wsfp_on( 'sitemap' ) ) {
		add_filter( 'wp_sitemaps_enabled', '__return_true', 99 );
	}
}
add_action( 'init', 'wsfp_setup', 0 );

/* Redirects work only where the site would show "page not found", so they cannot hide a page that exists. */
function wsfp_redirect() {
	if ( ! is_404() || ! isset( $_SERVER['REQUEST_URI'] ) ) {
		return;
	}
	$path = wsfp_path( esc_url_raw( wp_unslash( $_SERVER['REQUEST_URI'] ) ) );
	foreach ( wsfp_settings()['redirects'] as $r ) {
		if ( '' === $r['to'] || wsfp_path( $r['from'] ) !== $path ) {
			continue;
		}
		$to = wsfp_full_url( $r['to'] );
		if ( wsfp_path( $to ) === $path && wp_parse_url( $to, PHP_URL_HOST ) === wp_parse_url( home_url(), PHP_URL_HOST ) ) {
			return;
		}
		wp_redirect( $to, 301, 'SEO Fix Pack' ); // phpcs:ignore WordPress.Security.SafeRedirect -- the owner may choose another site.
		exit;
	}
}
add_action( 'template_redirect', 'wsfp_redirect', 1 );

/* llms.txt, when there is no real file with that name. */
function wsfp_llms() {
	if ( ! wsfp_on( 'llms' ) || ! isset( $_SERVER['REQUEST_URI'] ) || wsfp_path( home_url( '/llms.txt' ) ) !== wsfp_path( esc_url_raw( wp_unslash( $_SERVER['REQUEST_URI'] ) ) ) ) {
		return;
	}
	$line  = static function ( $text ) {
		return trim( preg_replace( '/[\[\]\s]+/u', ' ', html_entity_decode( wp_strip_all_tags( $text ), ENT_QUOTES, 'UTF-8' ) ) );
	};
	$out   = array( '# ' . $line( get_bloginfo( 'name' ) ) );
	$about = $line( get_bloginfo( 'description' ) );
	if ( $about ) {
		$out[] = '> ' . $about;
	}
	foreach ( array(
		'page' => 'Pages',
		'post' => 'Articles',
	) as $type => $name ) {
		$posts = get_posts(
			array(
				'post_type'    => $type,
				'numberposts'  => 40,
				'has_password' => false,
				'orderby'      => 'page' === $type ? 'menu_order title' : 'date',
				'order'        => 'page' === $type ? 'ASC' : 'DESC',
			)
		);
		if ( $posts ) {
			$out[] = "\n## " . $name . "\n";
			foreach ( $posts as $p ) {
				$note  = $line( (string) get_post_meta( $p->ID, '_wsfp_description', true ) );
				$out[] = '- [' . $line( get_the_title( $p ) ) . '](' . get_permalink( $p ) . ')' . ( $note ? ': ' . $note : '' );
			}
		}
	}
	status_header( 200 );
	header( 'Content-Type: text/plain; charset=utf-8' );
	echo implode( "\n", $out ) . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- plain text.
	exit;
}
add_action( 'wp_loaded', 'wsfp_llms' );
