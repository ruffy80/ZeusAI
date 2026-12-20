# ZeusAI AI-Readiness — WordPress plugin

Free distribution plugin: AI-readiness scan in wp-admin, llms.txt generator,
AI-crawler robots guidance, Organization JSON-LD helper, verifiable score
badge (`[zeusai_badge]` shortcode + widget). No tracking, no cookies, no
external request until an admin explicitly runs the scan (consent checkbox;
only the site URL is sent to `POST https://zeusai.pro/api/magnet/instant-audit-teaser`).
Paid links: full audit $49 (`/services/instant-website-audit`), monthly
monitor $49/mo (`/services/instant-website-audit-monitor`).

License: GPL-2.0-or-later (required for WordPress.org; the ZeusAI platform
itself remains proprietary — see repo LICENSE).

## Install (manual)

Copy this folder to `wp-content/plugins/zeusai-ai-readiness/`, activate,
then Settings → ZeusAI AI-Readiness.

## Tests

`python3 tests/static-check.py` — security/privacy contract checks
(capability + nonce on handlers, escaping, opt-in defaults, no tracking,
uninstall cleanup, readme format). Also run `php -l` on both PHP files and
the WordPress Plugin Check plugin before submission.

## WordPress.org submission (owner steps)

1. Create/confirm a wordpress.org account for the owner (username in
   readme.txt `Contributors:` must match).
2. Submit at https://wordpress.org/plugins/developers/add/ with a zip of
   this folder (folder name `zeusai-ai-readiness`), name "ZeusAI AI-Readiness".
3. Answer review: external service is disclosed in readme "External
   services"; scan is admin-triggered with consent; badge loads only where
   placed. Expect questions about the zeusai.pro service — link the free
   scanner page.
4. After approval: SVN checkout, copy to `trunk/`, add banner/icon assets
   to `assets/` (772×250 banner, 256×256 icon), tag `1.0.0`, set stable tag.
5. Keep `Tested up to` current with each WP release; bump version + changelog
   for every update, never edit a released tag.
