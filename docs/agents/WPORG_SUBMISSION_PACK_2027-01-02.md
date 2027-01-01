# WordPress.org Submission Pack — ZeusAI AI-Readiness 1.0.0

Prepared 2027-01-02 (team side). The plugin is submission-ready; the account
creation and the upload itself are the owner's steps (below). Nothing has
been submitted to wordpress.org.

Plugin: `packages/zeusai-wordpress-plugin/` · Slug: `zeusai-ai-readiness` ·
Version / Stable tag: 1.0.0 · License: GPL-2.0-or-later (plugin only).

## Directory description (one paragraph, from readme.txt — no new claims)

See how AI search reads your site: free AI-readiness scan, llms.txt
generator, AI crawler robots guidance, JSON-LD helper, verifiable score
badge. No tracking.

## Final ZIP contents (verified build, 2027-01-02)

Upload file: `zeusai-ai-readiness-1.0.0.zip` (~11 KB). The ZIP root folder
MUST be `zeusai-ai-readiness/` and contain exactly:

```
zeusai-ai-readiness/
  zeusai-ai-readiness.php   (main plugin file, 26,982 bytes)
  readme.txt                (3,971 bytes, after the fixes below)
  uninstall.php             (248 bytes)
  index.php                 (28 bytes)
  assets/
    admin.css               (184 bytes — the only file the plugin enqueues)
```

Deliberately NOT in the ZIP: `README.md` and `tests/` (repo-only files),
and the banner/icon PNGs — on WordPress.org those live in the SVN `assets/`
folder next to `trunk/`, never inside the plugin itself.

Rebuild the ZIP from the repo package:

```bash
cd packages/zeusai-wordpress-plugin
mkdir -p /tmp/zip/zeusai-ai-readiness/assets
cp zeusai-ai-readiness.php readme.txt uninstall.php index.php /tmp/zip/zeusai-ai-readiness/
cp assets/admin.css /tmp/zip/zeusai-ai-readiness/assets/
cd /tmp/zip && zip -r zeusai-ai-readiness-1.0.0.zip zeusai-ai-readiness
```

## Owner steps (exact)

1. **Create the wordpress.org account** at https://login.wordpress.org/register
   — use the username **`ruffy80`** if it is available: `readme.txt` already
   lists `Contributors: ruffy80`, and the two must match. If `ruffy80` is
   taken, create the account with the name you prefer and tell Finch BEFORE
   uploading — the `Contributors:` line in readme.txt has to be edited to
   the real username first, and the ZIP rebuilt.
2. **Enable two-factor authentication** on the account
   (https://wordpress.org/support/users/ruffy80/edit/ → Security, or the
   profile screen of the username you created). You will need 2FA again
   later for SVN access; set it up now, once.
3. **Submit the plugin**: https://wordpress.org/plugins/developers/add/
   — plugin name `ZeusAI AI-Readiness`, upload `zeusai-ai-readiness-1.0.0.zip`.
   The directory proposes the slug from the name; confirm it is
   **`zeusai-ai-readiness`** — the slug is permanent and cannot be changed
   after approval.
4. **Wait for the review email** (from the plugins team; days, not minutes).
   Do not upload a changed ZIP unless the reviewers ask for changes. Reply
   in the same email thread; the prepared answers below cover what they
   routinely ask this kind of plugin.
5. **After approval** (the email contains the SVN URL
   `https://plugins.svn.wordpress.org/zeusai-ai-readiness/`):
   - Checkout the SVN repo. Copy the ZIP's contents into `trunk/`.
   - Copy the four directory assets (`banner-772x250.png`,
     `banner-1544x500.png`, `icon-128x128.png`, `icon-256x256.png` —
     delivered as real PNG files with this submission pack; regenerable
     any time with `python3 packages/zeusai-wordpress-plugin/tests/make-directory-assets.py`)
     into the SVN **`assets/`** folder (sibling of `trunk/`, NOT inside it).
   - Commit, then tag: copy `trunk/` to `tags/1.0.0/`. readme.txt already
     carries `Stable tag: 1.0.0`.
   - Open the directory page and confirm the banner, icon and description
     render. (Optional, any time later: real screenshots of the settings
     page as `assets/screenshot-1.png` / `screenshot-2.png`, and re-add the
     `== Screenshots ==` captions to readme.txt.)
6. **Ongoing rules**: never edit a released tag; every update = version
   bump + changelog entry + new tag; keep `Tested up to` current with each
   WordPress release.

## Prepared answers for the review thread

**"Your plugin calls an external service — is it disclosed, and what is sent?"**
Yes — readme.txt has an `== External services ==` section. The only outbound
call is the free scan: when an administrator ticks the consent checkbox and
clicks "Run free scan", the plugin POSTs the site's own URL to
`https://zeusai.pro/api/magnet/instant-audit-teaser` and displays the score.
No visitor data, no cookies, no account. The score-badge image loads from
`https://zeusai.pro/badge/<domain>.svg` only on pages where the owner placed
the `[zeusai_badge]` shortcode/widget. Terms and privacy links are in the
readme section.

**"How is the scan gated?"**
Three layers, all in `zeusai_air_handle_scan()` in
`zeusai-ai-readiness.php`: the user must have the `manage_options`
capability; the form carries a nonce verified with `check_admin_referer`;
and the handler refuses to run unless the explicit consent checkbox was
ticked in that same submission (it redirects back with a
`consent_required` notice otherwise). Nothing is sent on activation, on
page views, or on a schedule — there is no cron and no background call.

**"Is the paid upsell compliant?"**
The plugin is fully functional for free, forever: scan, llms.txt, robots
guidance, JSON-LD and badge all work without payment. The paid services
(full audit $49, monthly monitor $49/mo) appear only as two plain text
links on the plugin's own settings screen, shown after a scan, plus one
paragraph in the readme. No admin notices, no dashboard banners, no locked
features, no timers, nothing injected into other plugins' screens.

**"Does it track users or load external assets?"**
No tracking, no analytics, no cookies, no CDN or remotely loaded
scripts/styles — the only enqueued file is the plugin's own
`assets/admin.css`, only on its own settings page. The plugin also
registers suggested privacy-policy text via
`wp_add_privacy_policy_content()`.

**"Trademark / naming?"**
ZeusAI is the author's own brand (zeusai.pro). The plugin name and slug
contain no "WordPress" or other third-party trademark. License is
GPL-2.0-or-later throughout (file header, readme, LICENSE URI consistent).

## Team-side preparation already done (2027-01-02)

Static review of the plugin against the common Plugin Check (PCP) /
review-team rejection causes, and the fixes landed in the same PR as this
sheet:

- **Tags cut from 7 to the directory maximum of 5.** Final list:
  `ai search, llms.txt, seo, ai crawlers, schema`. Dropped `geo` (insider
  term, low directory search volume) and `json-ld` (narrower than
  `schema`, which covers the same intent). Kept the terms a site owner
  actually searches the directory with, mapped to the plugin's features.
- **Removed the `== Screenshots ==` section from readme.txt** — it
  captioned two screenshots that do not exist as files, which the readme
  validator flags. Real screenshots can be added via SVN later (step 5).
- **Hardened the JSON-LD output**: `wp_json_encode` in
  `zeusai_air_jsonld()` now also uses `JSON_HEX_TAG | JSON_HEX_AMP |
  JSON_HEX_APOS | JSON_HEX_QUOT`, so a site title containing `</script>`
  cannot break out of the script element.
- **Added guard assertions** to `tests/static-check.py` (tag count ≤ 5,
  screenshots-section/file consistency, JSON hex flags). Full static
  suite passes.
- **Generated the directory assets** (dark ZeusAI brand):
  `banner-772x250.png` (19,668 bytes), `banner-1544x500.png`
  (42,149 bytes), `icon-128x128.png` (4,557 bytes), `icon-256x256.png`
  (9,222 bytes) — drawn programmatically at the exact directory sizes
  and visually verified. The generator is committed as
  `tests/make-directory-assets.py`. NOTE: the four PNGs themselves are
  delivered as real files with this submission pack, not committed to
  git — the GitHub connector used for repo work here can only push
  UTF-8 text files (verified 2027-01-02: a binary push is rejected and
  a base64 payload is stored as text), so the binaries travel with the
  pack and enter the WordPress.org SVN `assets/` folder at step 5,
  which is where the directory reads them from anyway.

Verified clean statically (no fix needed): ABSPATH guard; uninstall
guard + both options deleted; capability + nonce on both admin-post
handlers and on the settings page; all inputs sanitized
(`sanitize_text_field` / `sanitize_textarea_field` / `sanitize_key` /
`esc_url_raw` on URLs) and all output escaped, with phpcs annotations on
the intentional exceptions (widget wrappers, plain-text llms.txt,
JSON-LD); exactly one outbound call in the whole plugin (the consented
scan); all features opt-in (defaults off); external-service disclosure
present with terms/privacy links; GPL headers consistent between the PHP
header and readme.txt; text domain matches the slug.

## Not verifiable statically (owner/reviewer side)

- **No PHP runtime in the preparation environment**, so `php -l` was not
  run here; the repo's `tests/static-check.py` (structure, balance and
  contract assertions) passes instead. Before uploading, the plugin should
  be run once on a real WordPress install with the official **Plugin Check
  (PCP)** plugin — the same tool the review team uses — and any PCP errors
  fixed. This is a 10-minute staging-site step; ask Finch to walk it
  through with you.
- Runtime behaviour against the live scan endpoint (score parsing) can
  only be confirmed on a real install.
- `Tested up to: 6.8` in readme.txt — confirm at upload time that this is
  still the current WordPress version; if a newer release is out and the
  plugin has been checked against it, bump the field and rebuild the ZIP.
