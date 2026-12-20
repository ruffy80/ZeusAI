=== ZeusAI AI-Readiness ===
Contributors: ruffy80
Tags: ai search, geo, llms.txt, seo, ai crawlers, json-ld, schema
Requires at least: 6.0
Tested up to: 6.8
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

See how AI search reads your site: free AI-readiness scan, llms.txt generator, AI crawler robots guidance, JSON-LD helper, verifiable score badge. No tracking.

== Description ==

AI answer engines (ChatGPT search, Perplexity, Claude, Gemini) decide whether to cite your site based on signals most WordPress sites never check: AI-crawler access in robots.txt, an llms.txt index, structured data, metadata and security headers.

ZeusAI AI-Readiness brings those checks into wp-admin:

* **Free AI-readiness scan** — one click, score out of 100 with the detected gaps. The scan runs on zeusai.pro; only your site URL is sent, only when an admin ticks the consent box and clicks. No account, no visitor data.
* **llms.txt generator** — optionally serve a generated `/llms.txt` index of your pages and posts for AI answer engines.
* **AI crawler robots guidance** — optionally append explicit Allow/Disallow rules for GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended and other AI crawlers to your virtual robots.txt.
* **Organization JSON-LD helper** — optionally output Organization + WebSite structured data (leave off if your SEO plugin already does this).
* **Verifiable score badge** — `[zeusai_badge]` shortcode and widget showing your live score, linking to the public report anyone can check.

Privacy first: the plugin sets no cookies, loads no trackers or analytics, and makes no external requests on page views. The only outbound call is the admin-triggered scan; the badge image loads from zeusai.pro only on pages where you place it.

Want the fixes done for you? The full Instant Website SEO, AI-Search & Security Audit ($49) and the Monthly Monitor ($49/mo) are available on zeusai.pro, with signed Proof-of-Fix receipts. The plugin itself is fully functional without them.

== Installation ==

1. Upload the plugin folder to `/wp-content/plugins/`, or install from the WordPress.org directory.
2. Activate "ZeusAI AI-Readiness" in Plugins.
3. Go to Settings → ZeusAI AI-Readiness, tick the consent box and run the free scan.
4. Optionally enable llms.txt, robots rules and JSON-LD. Check `/llms.txt` and `/robots.txt` afterwards; a physical file or another SEO plugin may take precedence.

== Frequently Asked Questions ==

= Does this plugin track my visitors? =

No. No cookies, no analytics, no external requests on page views. The scan sends only your site URL to zeusai.pro, only when an administrator explicitly runs it.

= Is the scan really free? =

Yes. The in-admin scan uses the same free scanner as zeusai.pro/tools/ai-readiness-audit. Paid services (full audit, monitor) are optional and linked, never required.

= Will llms.txt or robots rules conflict with my SEO plugin? =

Possibly. If your SEO plugin or a physical file already serves llms.txt/robots.txt, that usually wins. Enable one source at a time and verify the live files.

= Should I enable the JSON-LD helper? =

Only if nothing else outputs Organization schema. Duplicate Organization blocks can confuse parsers.

== Screenshots ==

1. Settings page with the free scan result and publish helpers.
2. Score badge shortcode on a page.

== Changelog ==

= 1.0.0 =
* Initial release: free scan, llms.txt generator, AI crawler robots guidance, JSON-LD helper, score badge shortcode/widget.

== External services ==

This plugin connects to zeusai.pro only in two cases, both under the site owner's control:

* **Free scan** (admin-triggered, consent checkbox): sends the site URL to `https://zeusai.pro/api/magnet/instant-audit-teaser` and displays the returned score and checks. Terms: https://zeusai.pro/refund — Privacy: https://zeusai.pro/contact
* **Score badge** (only where the owner places the shortcode/widget): loads `https://zeusai.pro/badge/<domain>.svg` and links to `https://zeusai.pro/audit/<domain>`.
