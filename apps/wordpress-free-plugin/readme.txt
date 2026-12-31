=== Web SEO Solutions Site Check ===
Contributors: webseosolutions
Tags: seo, seo audit, site check, alt text, broken links
Requires at least: 6.2
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Free SEO check in your dashboard: 69 tests, a score, every result, the main problems explained, and a tool for missing image texts.

== Description ==

A website can look perfect and still be hard to find. This plugin shows you why. Press one button and see your site the way a search engine reads it, from the outside.

**What you get**

* 69 tests in six areas: technical SEO, page content, links and structure, structured data and AI search, business details, and security
* A score from 0 to 100, and your earlier score next to it when you check again
* The result of every test
* The three most important problems explained, with what to do and where
* A clear warning when WordPress hides your whole site from search engines

**Image texts**

The second tab lists the pictures in your media library that have no alternative text. Write a few words next to each one and save. The text is also shown on pages where the picture was placed without one. This part works on your own site and needs no outside service.

**Good to know**

* Nothing on your site changes when you run a check
* It works next to Yoast SEO, Rank Math, All in One SEO and other SEO plugins
* It needs no account
* The score is our own summary, not a Google score. No plugin can promise a place on Google

**Optional paid help**

If you want more than the free check, our website offers the SEO Fix Pack, a one-time purchase. It is separate from this plugin, and nothing in this plugin is limited or stops working without it.

== External services ==

The check is done by the Web SEO Solutions service, because only a look from the outside shows what search engines receive.

* What is sent: the address of your site (its home URL). As with any request, the service also sees the IP address of your server, and WordPress adds its version and your site address to the request.
* When: only when you press the button "Check my site" or "Check again". Before the first check you have to agree by ticking a box. The plugin never contacts the service by itself.
* What happens then: the service opens up to 25 public pages of your site and tests links on them, and sends the results back. They are saved in your own database.
* Where: https://webseosolutions-api.vercel.app, run by Web SEO Solutions and hosted at Vercel.
* [Terms](https://app.webseosolutions.net/terms) and [privacy policy](https://app.webseosolutions.net/privacy)

== Installation ==

1. Install and activate the plugin.
2. Open "Site Check" in the menu.
3. Tick the box and press "Check my site".

== Frequently Asked Questions ==

= Does it change anything on my site? =

No. A check only reads your public pages. The only thing the plugin adds is the image texts that you write yourself.

= Why does it need an outside service? =

Your own server cannot see your site the way a visitor or a search engine does. Redirects, headers, caching and security tools often look different from the outside.

= Can I use it on a local or staging site? =

The check needs a site that is open on the internet. The image texts work everywhere.

= The check says that my site blocks it. What now? =

A security plugin, a firewall or your host stopped our visit. Allow the check for a moment and try again.

= Can I use it with my SEO plugin? =

Yes. It does not print titles, descriptions or structured data, so there is nothing to clash with.

= How do I remove everything? =

Delete the plugin. Its results and settings are removed. The image texts stay in your media library.

== Screenshots ==

1. The score and the main problems, with what to do.
2. Every result, sorted by area.
3. Pictures without a text, ready to be filled in.

== Changelog ==

= 1.0.0 =
* First version.
