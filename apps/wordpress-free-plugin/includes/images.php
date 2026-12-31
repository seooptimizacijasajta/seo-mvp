<?php
/**
 * Image texts: pictures that were placed on a page without a text get the one from the media library.
 *
 * @package WebSeoSolutionsSiteCheck
 */

defined( 'ABSPATH' ) || exit;

/**
 * Adds the text to one picture. Runs only after the owner has saved a text with this plugin.
 *
 * @param string $tag     The img tag.
 * @param string $context Where the picture is shown.
 * @param int    $id      Id in the media library.
 * @return string
 */
function webseosc_image_text( $tag, $context, $id ) {
	if ( ! $id || ! get_option( 'webseosc_image_texts' ) ) {
		return $tag;
	}
	$text = trim( (string) get_post_meta( $id, '_wp_attachment_image_alt', true ) );
	if ( '' === $text ) {
		return $tag;
	}
	$html = new WP_HTML_Tag_Processor( $tag );
	if ( ! $html->next_tag( 'img' ) ) {
		return $tag;
	}
	$now = $html->get_attribute( 'alt' );
	if ( is_string( $now ) && '' !== trim( $now ) ) {
		return $tag;
	}
	$html->set_attribute( 'alt', $text );
	return $html->get_updated_html();
}
add_filter( 'wp_content_img_tag', 'webseosc_image_text', 20, 3 );
