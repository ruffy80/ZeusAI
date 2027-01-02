#!/usr/bin/env python3
"""nginx-patch-shadow-routes.py — nginx shadow repair routing record.

Production nginx (zeusai.conf) sends only allowlisted /api/* paths to
the site process (127.0.0.1:3001); everything else under /api/ falls
into the generic `location ^~ /api/` block and is proxied to the
backend (127.0.0.1:3000), which answers {"ok":false,"error":"not_found"}
for routes it does not own. Three site-process routes were shadowed
this way (live-verified 2027-01-02, Finch work session 06:46; issue #1526):

    GET+POST /api/pay/route  -> not_found   (advertised as the
        `payment_route` endpoint in the A2A mesh,
        UNICORN_FINAL/backend/modules/universal-mcp-a2a-mesh)
    GET+POST /api/intent     -> not_found
    GET+POST /api/green      -> not_found

All three handlers live in the site process
(UNICORN_FINAL/src/site/sovereign-extensions.js), so each needs its
own exact-match location, in the same one-line style as the
neighbouring site-owned routes (/api/i18n/detect, WP-166 / issue
#1516 — see nginx-patch-i18n-route.py). /api/sovereign/status is NOT
shadowed (it is routed and answers with its own admin-token error) and
is deliberately not touched here.

This patcher is idempotent: for each route not already present it
inserts

    location = /api/<route> { proxy_pass http://127.0.0.1:3001; ... }

immediately after the /api/i18n/detect location, after taking a
timestamped backup under /root/nginx-backups/ (never inside
sites-enabled — nginx would load the copy as a duplicate server).

Applied live on 2027-01-02 (Finch): backup
/root/nginx-backups/zeusai.conf.bak-shadow-routes-20270102054547,
`nginx -t` clean, reloaded; the three locations sit at lines 84-86 of
zeusai.conf, immediately after /api/i18n/detect. Public verification
(before -> after):
  GET+POST /api/pay/route  not_found -> rails list (GET) /
                             recommended rail + candidates (POST)
  GET+POST /api/intent     not_found -> Universal Intent Bus doc (GET) /
                             200 {handled:false, hint} for empty intent (POST)
  GET+POST /api/green      not_found -> 200 carbon metrics, verdict "A"
  GET /api/i18n/detect?lang=ro -> document "ro" (unchanged)
  GET / -> 200 (unchanged); GET /api/sovereign/status -> 401 admin
  token (unchanged, deliberately untouched)

Usage (on the server, as root):
    python3 nginx-patch-shadow-routes.py [/path/to/zeusai.conf]
Then: nginx -t && nginx -s reload
"""
import os
import shutil
import sys
import time

CONF = sys.argv[1] if len(sys.argv) > 1 else '/etc/nginx/sites-enabled/zeusai.conf'
BACKUP_DIR = '/root/nginx-backups'
ROUTES = ['/api/pay/route', '/api/intent', '/api/green']
TEMPLATE = ('    location = {route} {{ proxy_pass http://127.0.0.1:3001; '
            'proxy_set_header Host $host; proxy_set_header X-Real-IP $remote_addr; '
            'proxy_set_header X-Forwarded-Proto $scheme; }}')
ANCHOR = 'location = /api/i18n/detect'


def main():
    src = open(CONF).read()
    missing = [r for r in ROUTES if ('location = ' + r + ' ') not in src and ('location = ' + r + '{') not in src and ('location = ' + r + ' {') not in src]
    if not missing:
        print('ALL ROUTES ALREADY PRESENT — no change')
        return 0
    os.makedirs(BACKUP_DIR, exist_ok=True)
    bak = os.path.join(BACKUP_DIR, 'zeusai.conf.bak-shadow-routes-' + time.strftime('%Y%m%d%H%M%S'))
    shutil.copy2(CONF, bak)
    print('backup:', bak)
    lines = src.split('\n')
    out = []
    inserted = False
    for ln in lines:
        out.append(ln)
        if not inserted and ANCHOR in ln:
            for r in missing:
                out.append(TEMPLATE.format(route=r))
            inserted = True
    if not inserted:
        print('ANCHOR NOT FOUND — aborting, no write')
        return 1
    open(CONF, 'w').write('\n'.join(out))
    for r in missing:
        print('inserted location = %s -> 127.0.0.1:3001' % r)
    return 0


if __name__ == '__main__':
    sys.exit(main())
