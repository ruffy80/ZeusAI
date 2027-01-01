#!/usr/bin/env python3
"""Static checks for the ZeusAI WordPress plugin (no PHP runtime needed).

Asserts the security/privacy contract: capability + nonce on every handler,
escaping on output, no tracking, opt-in defaults, uninstall cleanup,
WP.org readme header. Run: python3 tests/static-check.py
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
main = (ROOT / "zeusai-ai-readiness.php").read_text()
uninstall = (ROOT / "uninstall.php").read_text()
readme = (ROOT / "readme.txt").read_text()
failures = []


def check(cond, label):
    if not cond:
        failures.append(label)


# Plugin header / WP.org readme
for needle in ["Plugin Name:", "Version:", "License:           GPL-2.0-or-later",
               "Text Domain:", "Requires PHP:"]:
    check(needle in main, f"plugin header missing {needle}")
for needle in ["=== ZeusAI AI-Readiness ===", "Stable tag:", "== External services ==",
               "== Changelog ==", "License: GPLv2 or later"]:
    check(needle in readme, f"readme missing {needle}")

# Direct-access guard
check("defined( 'ABSPATH' )" in main, "ABSPATH guard missing")
check("WP_UNINSTALL_PLUGIN" in uninstall, "uninstall guard missing")

# Every admin-post handler: capability + nonce
handlers = re.findall(r"function (zeusai_air_handle_\w+)\(\) \{(.*?)\n\}", main, re.S)
check(len(handlers) == 2, f"expected 2 handlers, found {len(handlers)}")
for name, body in handlers:
    check("current_user_can( 'manage_options' )" in body, f"{name}: no capability check")
    check("check_admin_referer" in body, f"{name}: no nonce check")

# Admin page capability + nonce fields
check(main.count("wp_nonce_field") >= 2, "nonce fields missing")
check("add_options_page" in main and "'manage_options'" in main, "menu capability missing")

# Sanitization of inputs
for needle in ["sanitize_text_field", "sanitize_textarea_field", "sanitize_key", "esc_url_raw"]:
    check(needle in main, f"sanitization missing {needle}")

# Escaping on output
for needle in ["esc_html__", "esc_html(", "esc_url(", "esc_attr", "esc_textarea"]:
    check(needle in main, f"escaping missing {needle}")
check("echo $_" not in main and "echo $scan" not in main, "raw echo of input/scan")

# No tracking / no silent outbound
for bad in ["google-analytics", "gtag", "setcookie", "wp_remote_get", "file_get_contents( 'http"]:
    check(bad not in main, f"tracking/outbound found: {bad}")
check(main.count("wp_remote_post") == 1, "exactly one outbound call (the scan)")
check("consent_external" in main, "explicit scan consent missing")

# Opt-in defaults: everything off
defaults = re.search(r"function zeusai_air_defaults\(\) \{(.*?)\n\}", main, re.S).group(1)
for key in ["consent_external", "enable_llms", "enable_jsonld", "enable_robots"]:
    check(re.search(rf"'{key}'\s*=>\s*0", defaults) is not None, f"default {key} not off")

# Features present
for needle in ["instant-audit-teaser", "add_rewrite_rule", "robots_txt",
               "application/ld+json", "zeusai_badge", "register_widget",
               "wp_add_privacy_policy_content", "instant-website-audit",
               "instant-website-audit-monitor", "/badge/", "/audit/"]:
    check(needle in main, f"feature missing {needle}")

# Uninstall removes both options
check("delete_option( 'zeusai_air_settings' )" in uninstall, "uninstall settings")
check("delete_option( 'zeusai_air_last_scan' )" in uninstall, "uninstall scan")

# WP.org directory limits: at most 5 tags in readme.txt
tags_line = re.search(r"^Tags:\s*(.+)$", readme, re.M)
check(tags_line is not None, "readme Tags line missing")
if tags_line:
    tags = [t.strip() for t in tags_line.group(1).split(",") if t.strip()]
    check(len(tags) <= 5, f"readme has {len(tags)} tags, directory caps at 5")

# Screenshots section must not promise files that do not ship
if "== Screenshots ==" in readme:
    shots = list((ROOT / "assets").glob("screenshot-*"))
    check(len(shots) > 0, "readme Screenshots section but no screenshot files in assets/")

# JSON-LD output must be hex-escaped for the script-element context
check("JSON_HEX_TAG" in main, "JSON-LD wp_json_encode missing JSON_HEX_TAG")

# Balanced braces/parens as a cheap syntax smoke test
for ch_open, ch_close in [("{", "}"), ("(", ")"), ("[", "]")]:
    check(main.count(ch_open) == main.count(ch_close),
          f"unbalanced {ch_open}{ch_close}: {main.count(ch_open)} vs {main.count(ch_close)}")

if failures:
    print("FAIL")
    for f in failures:
        print(" -", f)
    sys.exit(1)
print("OK: all static checks passed")
