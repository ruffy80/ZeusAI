#!/usr/bin/env python3
"""nginx-patch-i18n-route.py — WP-166 (issue #1516) routing record.

Production nginx (zeusai.conf) sends only allowlisted /api/* paths to
the site process (127.0.0.1:3001); everything else under /api/ falls
into the generic `location ^~ /api/` block and is proxied to the
backend (127.0.0.1:3000), which answers {"ok":false,"error":"not_found"}
for routes it does not own. The I18N/1.0 detect endpoint lives in the
site process (UNICORN_FINAL/src/site/sovereign-extensions.js), so it
needs its own exact-match location, in the same one-line style as the
neighbouring site-owned routes (/api/seo/sitemap-health,
/api/commerce/health, ...).

This patcher is idempotent: it inserts

    location = /api/i18n/detect { proxy_pass http://127.0.0.1:3001; ... }

immediately after the /api/seo/sitemap-health location, after taking a
timestamped backup under /root/nginx-backups/ (never inside
sites-enabled — nginx would load the copy as a duplicate server).

Applied live on 2027-01-02 (Finch, issue #1516 closeout): backup
/root/nginx-backups/zeusai.conf.bak-i18n-detect-20270101211258,
`nginx -t` clean, reloaded, and the public endpoint verified:
  GET /api/i18n/detect?lang=ro        -> document "ro", resolution "explicit"
  GET /api/i18n/detect (Accept-Language: es) -> document "es"
  GET /api/i18n/detect (no signal)    -> document "en", resolution "default"

Usage (on the server, as root):
    python3 nginx-patch-i18n-route.py [/path/to/zeusai.conf]
Then: nginx -t && nginx -s reload
"""
import os
import shutil
import sys
import time

CONF = sys.argv[1] if len(sys.argv) > 1 else '/etc/nginx/sites-enabled/zeusai.conf'
BACKUP_DIR = '/root/nginx-backups'
NEW_LOC = ('    location = /api/i18n/detect { proxy_pass http://127.0.0.1:3001; '
           'proxy_set_header Host $host; proxy_set_header X-Real-IP $remote_addr; '
           'proxy_set_header X-Forwarded-Proto $scheme; }')
ANCHOR = 'location = /api/seo/sitemap-health'


def main():
    src = open(CONF).read()
    if '/api/i18n/detect' in src:
        print('ALREADY PRESENT — no change')
        return 0
    os.makedirs(BACKUP_DIR, exist_ok=True)
    bak = os.path.join(BACKUP_DIR, 'zeusai.conf.bak-i18n-detect-' + time.strftime('%Y%m%d%H%M%S'))
    shutil.copy2(CONF, bak)
    print('backup:', bak)
    lines = src.split('\n')
    out = []
    inserted = False
    for ln in lines:
        out.append(ln)
        if not inserted and ANCHOR in ln:
            out.append(NEW_LOC)
            inserted = True
    if not inserted:
        print('ANCHOR NOT FOUND — aborting, no write')
        return 1
    open(CONF, 'w').write('\n'.join(out))
    print('inserted location = /api/i18n/detect -> 127.0.0.1:3001')
    return 0


if __name__ == '__main__':
    sys.exit(main())
