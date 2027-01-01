<?php
/**
 * Plugin Name:       ZeusAI AI-Readiness
 * Plugin URI:        https://zeusai.pro/tools/ai-readiness-audit
 * Description:       See how AI search reads your site: free AI-readiness scan, llms.txt generator, AI crawler robots guidance, JSON-LD helper and a verifiable score badge. No tracking; nothing is sent anywhere until an admin explicitly runs a scan.
 * Version:           1.0.0
 * Author:            Vladoi Ionut (ZeusAI)
 * Author URI:        https://zeusai.pro
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       zeusai-ai-readiness
 * Domain Path:       /languages
 * Requires at least: 6.0
 * Requires PHP:      7.4
 *
 * @package ZeusAI_AI_Readiness
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'ZEUSAI_AIR_VERSION', '1.0.0' );
define( 'ZEUSAI_AIR_OPTION', 'zeusai_air_settings' );
define( 'ZEUSAI_AIR_SCAN_OPTION', 'zeusai_air_last_scan' );
define( 'ZEUSAI_AIR_API_SCAN', 'https://zeusai.pro/api/magnet/instant-audit-teaser' );
define( 'ZEUSAI_AIR_AUDIT_URL', 'https://zeusai.pro/services/instant-website-audit' );
define( 'ZEUSAI_AIR_MONITOR_URL', 'https://zeusai.pro/services/instant-website-audit-monitor' );
define( 'ZEUSAI_AIR_FREE_SCAN_URL', 'https://zeusai.pro/tools/ai-readiness-audit' );

/**
 * Default settings. Everything outbound or output-changing is opt-in.
 *
 * @return array<string,mixed>
 */
function zeusai_air_defaults() {
	return array(
		'consent_external' => 0, // Admin agreed that a scan sends the site URL to zeusai.pro.
		'enable_llms'      => 0, // Serve a generated /llms.txt.
		'enable_jsonld'    => 0, // Output Organization/WebSite JSON-LD in wp_head.
		'enable_robots'    => 0, // Append AI-crawler rules to virtual robots.txt.
		'crawler_policy'   => 'allow', // allow|block for the listed AI crawlers.
		'org_name'         => '',
		'org_description'  => '',
		'org_same_as'      => '', // One profile URL per line.
	);
}

/**
 * Merged settings.
 *
 * @return array<string,mixed>
 */
function zeusai_air_settings() {
	$saved = get_option( ZEUSAI_AIR_OPTION, array() );
	if ( ! is_array( $saved ) ) {
		$saved = array();
	}
	return array_merge( zeusai_air_defaults(), $saved );
}

/**
 * AI crawlers covered by the robots guidance.
 *
 * @return string[]
 */
function zeusai_air_crawlers() {
	return array( 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-Web', 'PerplexityBot', 'Google-Extended', 'CCBot', 'Applebot-Extended', 'Meta-ExternalAgent' );
}

/**
 * Site host without scheme/port, for badge/audit URLs.
 *
 * @return string
 */
function zeusai_air_host() {
	$host = wp_parse_url( home_url( '/' ), PHP_URL_HOST );
	return $host ? strtolower( $host ) : '';
}

/* -------------------------------------------------------------------------
 * Admin menu + page
 * ---------------------------------------------------------------------- */

add_action( 'admin_menu', 'zeusai_air_admin_menu' );
/**
 * Register the settings page under Settings.
 */
function zeusai_air_admin_menu() {
	add_options_page(
		__( 'ZeusAI AI-Readiness', 'zeusai-ai-readiness' ),
		__( 'ZeusAI AI-Readiness', 'zeusai-ai-readiness' ),
		'manage_options',
		'zeusai-ai-readiness',
		'zeusai_air_render_admin'
	);
}

add_action( 'admin_enqueue_scripts', 'zeusai_air_admin_assets' );
/**
 * Enqueue admin CSS only on our page.
 *
 * @param string $hook Current admin page hook.
 */
function zeusai_air_admin_assets( $hook ) {
	if ( 'settings_page_zeusai-ai-readiness' !== $hook ) {
		return;
	}
	wp_enqueue_style(
		'zeusai-air-admin',
		plugins_url( 'assets/admin.css', __FILE__ ),
		array(),
		ZEUSAI_AIR_VERSION
	);
}

/**
 * Render the admin page. All state changes go through admin-post handlers
 * with capability checks and nonces.
 */
function zeusai_air_render_admin() {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( esc_html__( 'You do not have permission to access this page.', 'zeusai-ai-readiness' ) );
	}
	$settings = zeusai_air_settings();
	$scan     = get_option( ZEUSAI_AIR_SCAN_OPTION, array() );
	$host     = zeusai_air_host();
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only status flag set by our own redirect.
	$notice = isset( $_GET['zeusai_notice'] ) ? sanitize_key( wp_unslash( $_GET['zeusai_notice'] ) ) : '';
	?>
	<div class="wrap zeusai-air">
		<h1><?php esc_html_e( 'ZeusAI AI-Readiness', 'zeusai-ai-readiness' ); ?></h1>
		<p><?php esc_html_e( 'See how AI search engines read this site, publish an llms.txt index, guide AI crawlers in robots.txt, and add Organization JSON-LD. This plugin sets no cookies, loads no trackers, and sends nothing anywhere until you explicitly run a scan below.', 'zeusai-ai-readiness' ); ?></p>

		<?php if ( 'saved' === $notice ) : ?>
			<div class="notice notice-success"><p><?php esc_html_e( 'Settings saved.', 'zeusai-ai-readiness' ); ?></p></div>
		<?php elseif ( 'scan_ok' === $notice ) : ?>
			<div class="notice notice-success"><p><?php esc_html_e( 'Scan complete. Results below.', 'zeusai-ai-readiness' ); ?></p></div>
		<?php elseif ( 'scan_error' === $notice ) : ?>
			<div class="notice notice-error"><p><?php esc_html_e( 'The scan could not be completed. The free scanner may be busy or unreachable; please try again, or run the same free scan on zeusai.pro.', 'zeusai-ai-readiness' ); ?></p></div>
		<?php elseif ( 'consent_required' === $notice ) : ?>
			<div class="notice notice-warning"><p><?php esc_html_e( 'Please tick the consent box first: a scan sends only this site URL to zeusai.pro so it can be fetched and scored.', 'zeusai-ai-readiness' ); ?></p></div>
		<?php endif; ?>

		<h2><?php esc_html_e( '1. Free AI-readiness scan', 'zeusai-ai-readiness' ); ?></h2>
		<?php if ( ! empty( $scan['score'] ) || ( isset( $scan['score'] ) && 0 === $scan['score'] ) ) : ?>
			<p class="zeusai-air-score">
				<?php
				printf(
					/* translators: 1: score, 2: date/time of scan. */
					esc_html__( 'Last score: %1$s/100 (scanned %2$s)', 'zeusai-ai-readiness' ),
					esc_html( (string) $scan['score'] ),
					esc_html( isset( $scan['scanned_at'] ) ? $scan['scanned_at'] : '' )
				);
				?>
			</p>
			<?php if ( ! empty( $scan['checks'] ) && is_array( $scan['checks'] ) ) : ?>
				<ul class="zeusai-air-checks">
					<?php foreach ( $scan['checks'] as $check ) : ?>
						<li><?php echo esc_html( $check ); ?></li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>
			<p>
				<a href="<?php echo esc_url( 'https://zeusai.pro/audit/' . $host ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'View the public report', 'zeusai-ai-readiness' ); ?></a>
				· <a href="<?php echo esc_url( ZEUSAI_AIR_AUDIT_URL ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Full audit with fixes — $49', 'zeusai-ai-readiness' ); ?></a>
				· <a href="<?php echo esc_url( ZEUSAI_AIR_MONITOR_URL ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Monthly monitor — $49/mo', 'zeusai-ai-readiness' ); ?></a>
			</p>
		<?php else : ?>
			<p><?php esc_html_e( 'No scan yet. The free scan checks AI-crawler access, llms.txt, JSON-LD, metadata and security headers, and returns a score out of 100.', 'zeusai-ai-readiness' ); ?></p>
		<?php endif; ?>

		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
			<input type="hidden" name="action" value="zeusai_air_scan" />
			<?php wp_nonce_field( 'zeusai_air_scan' ); ?>
			<p>
				<label>
					<input type="checkbox" name="consent_external" value="1" <?php checked( ! empty( $settings['consent_external'] ) ); ?> />
					<?php
					printf(
						/* translators: %s: site URL sent to the scanner. */
						esc_html__( 'I agree to send this site URL (%s) to zeusai.pro for the free scan. No visitor data, no cookies, no account.', 'zeusai-ai-readiness' ),
						esc_html( home_url( '/' ) )
					);
					?>
				</label>
			</p>
			<?php submit_button( __( 'Run free scan', 'zeusai-ai-readiness' ), 'primary', 'submit', false ); ?>
			<a class="button" href="<?php echo esc_url( ZEUSAI_AIR_FREE_SCAN_URL ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Open free scanner', 'zeusai-ai-readiness' ); ?></a>
		</form>

		<h2><?php esc_html_e( '2. Publish helpers (all opt-in)', 'zeusai-ai-readiness' ); ?></h2>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
			<input type="hidden" name="action" value="zeusai_air_save" />
			<?php wp_nonce_field( 'zeusai_air_save' ); ?>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'llms.txt', 'zeusai-ai-readiness' ); ?></th>
					<td>
						<label><input type="checkbox" name="enable_llms" value="1" <?php checked( ! empty( $settings['enable_llms'] ) ); ?> />
						<?php esc_html_e( 'Serve a generated /llms.txt index of this site for AI answer engines.', 'zeusai-ai-readiness' ); ?></label>
						<p class="description"><?php esc_html_e( 'If a physical llms.txt file or another SEO plugin already serves one, that takes precedence on most hosts. Check /llms.txt after enabling.', 'zeusai-ai-readiness' ); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'AI crawler robots rules', 'zeusai-ai-readiness' ); ?></th>
					<td>
						<label><input type="checkbox" name="enable_robots" value="1" <?php checked( ! empty( $settings['enable_robots'] ) ); ?> />
						<?php esc_html_e( 'Append explicit AI-crawler rules to the virtual robots.txt.', 'zeusai-ai-readiness' ); ?></label>
						<p>
							<label>
								<input type="radio" name="crawler_policy" value="allow" <?php checked( 'allow', $settings['crawler_policy'] ); ?> />
								<?php esc_html_e( 'Allow AI search crawlers (recommended for visibility)', 'zeusai-ai-readiness' ); ?>
							</label><br />
							<label>
								<input type="radio" name="crawler_policy" value="block" <?php checked( 'block', $settings['crawler_policy'] ); ?> />
								<?php esc_html_e( 'Block AI crawlers', 'zeusai-ai-readiness' ); ?>
							</label>
						</p>
						<p class="description">
							<?php
							printf(
								/* translators: %s: comma-separated crawler names. */
								esc_html__( 'Crawlers covered: %s. A physical robots.txt file overrides the virtual one.', 'zeusai-ai-readiness' ),
								esc_html( implode( ', ', zeusai_air_crawlers() ) )
							);
							?>
						</p>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Organization JSON-LD', 'zeusai-ai-readiness' ); ?></th>
					<td>
						<label><input type="checkbox" name="enable_jsonld" value="1" <?php checked( ! empty( $settings['enable_jsonld'] ) ); ?> />
						<?php esc_html_e( 'Output Organization + WebSite JSON-LD in the page head.', 'zeusai-ai-readiness' ); ?></label>
						<p class="description"><?php esc_html_e( 'Leave off if your SEO plugin already outputs Organization schema, to avoid duplicates.', 'zeusai-ai-readiness' ); ?></p>
						<p>
							<label for="zeusai-org-name"><?php esc_html_e( 'Organization name', 'zeusai-ai-readiness' ); ?></label><br />
							<input id="zeusai-org-name" type="text" class="regular-text" name="org_name" value="<?php echo esc_attr( $settings['org_name'] ); ?>" placeholder="<?php echo esc_attr( get_bloginfo( 'name' ) ); ?>" />
						</p>
						<p>
							<label for="zeusai-org-desc"><?php esc_html_e( 'Short description', 'zeusai-ai-readiness' ); ?></label><br />
							<textarea id="zeusai-org-desc" class="large-text" rows="2" name="org_description"><?php echo esc_textarea( $settings['org_description'] ); ?></textarea>
						</p>
						<p>
							<label for="zeusai-org-sameas"><?php esc_html_e( 'Official profile URLs (one per line)', 'zeusai-ai-readiness' ); ?></label><br />
							<textarea id="zeusai-org-sameas" class="large-text" rows="3" name="org_same_as" placeholder="https://www.facebook.com/yourpage"><?php echo esc_textarea( $settings['org_same_as'] ); ?></textarea>
						</p>
					</td>
				</tr>
			</table>
			<?php submit_button( __( 'Save settings', 'zeusai-ai-readiness' ) ); ?>
		</form>

		<h2><?php esc_html_e( '3. Score badge', 'zeusai-ai-readiness' ); ?></h2>
		<p><?php esc_html_e( 'Add the live, verifiable score badge anywhere with the shortcode below, or use the “ZeusAI Score Badge” widget. The badge image is served by zeusai.pro and links to your public report; it is only loaded on pages where you place it.', 'zeusai-ai-readiness' ); ?></p>
		<p><code>[zeusai_badge]</code></p>
		<?php if ( $host ) : ?>
			<p>
				<a href="<?php echo esc_url( 'https://zeusai.pro/audit/' . $host ); ?>" target="_blank" rel="noopener noreferrer">
					<img src="<?php echo esc_url( 'https://zeusai.pro/badge/' . $host . '.svg' ); ?>" alt="<?php esc_attr_e( 'ZeusAI AI-Readiness score', 'zeusai-ai-readiness' ); ?>" width="220" height="28" loading="lazy" />
				</a>
			</p>
		<?php endif; ?>
	</div>
	<?php
}

/* -------------------------------------------------------------------------
 * Handlers (capability + nonce on every state change)
 * ---------------------------------------------------------------------- */

add_action( 'admin_post_zeusai_air_save', 'zeusai_air_handle_save' );
/**
 * Save settings.
 */
function zeusai_air_handle_save() {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( esc_html__( 'You do not have permission to do this.', 'zeusai-ai-readiness' ) );
	}
	check_admin_referer( 'zeusai_air_save' );

	$settings = zeusai_air_settings();
	// phpcs:disable WordPress.Security.NonceVerification.Missing -- nonce verified above.
	$settings['enable_llms']   = isset( $_POST['enable_llms'] ) ? 1 : 0;
	$settings['enable_robots'] = isset( $_POST['enable_robots'] ) ? 1 : 0;
	$settings['enable_jsonld'] = isset( $_POST['enable_jsonld'] ) ? 1 : 0;
	$policy                    = isset( $_POST['crawler_policy'] ) ? sanitize_key( wp_unslash( $_POST['crawler_policy'] ) ) : 'allow';
	$settings['crawler_policy'] = in_array( $policy, array( 'allow', 'block' ), true ) ? $policy : 'allow';
	$settings['org_name']        = isset( $_POST['org_name'] ) ? sanitize_text_field( wp_unslash( $_POST['org_name'] ) ) : '';
	$settings['org_description'] = isset( $_POST['org_description'] ) ? sanitize_textarea_field( wp_unslash( $_POST['org_description'] ) ) : '';
	$same_as                     = isset( $_POST['org_same_as'] ) ? sanitize_textarea_field( wp_unslash( $_POST['org_same_as'] ) ) : '';
	// phpcs:enable
	$urls = array();
	foreach ( preg_split( '/\r\n|\r|\n/', $same_as ) as $line ) {
		$url = esc_url_raw( trim( $line ) );
		if ( $url ) {
			$urls[] = $url;
		}
	}
	$settings['org_same_as'] = implode( "\n", array_slice( $urls, 0, 10 ) );

	update_option( ZEUSAI_AIR_OPTION, $settings );
	if ( ! empty( $settings['enable_llms'] ) ) {
		flush_rewrite_rules( false );
	}
	wp_safe_redirect( add_query_arg( 'zeusai_notice', 'saved', admin_url( 'options-general.php?page=zeusai-ai-readiness' ) ) );
	exit;
}

add_action( 'admin_post_zeusai_air_scan', 'zeusai_air_handle_scan' );
/**
 * Run the free scan. Only the site URL is sent, only after explicit consent.
 */
function zeusai_air_handle_scan() {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( esc_html__( 'You do not have permission to do this.', 'zeusai-ai-readiness' ) );
	}
	check_admin_referer( 'zeusai_air_scan' );

	$back = admin_url( 'options-general.php?page=zeusai-ai-readiness' );
	// phpcs:ignore WordPress.Security.NonceVerification.Missing -- nonce verified above.
	$consent = isset( $_POST['consent_external'] );
	if ( ! $consent ) {
		wp_safe_redirect( add_query_arg( 'zeusai_notice', 'consent_required', $back ) );
		exit;
	}
	$settings                     = zeusai_air_settings();
	$settings['consent_external'] = 1;
	update_option( ZEUSAI_AIR_OPTION, $settings );

	$response = wp_remote_post(
		ZEUSAI_AIR_API_SCAN,
		array(
			'timeout' => 25,
			'headers' => array( 'Content-Type' => 'application/json' ),
			'body'    => wp_json_encode( array( 'url' => home_url( '/' ) ) ),
		)
	);
	if ( is_wp_error( $response ) || 200 !== (int) wp_remote_retrieve_response_code( $response ) ) {
		wp_safe_redirect( add_query_arg( 'zeusai_notice', 'scan_error', $back ) );
		exit;
	}
	$data = json_decode( wp_remote_retrieve_body( $response ), true );
	if ( ! is_array( $data ) ) {
		wp_safe_redirect( add_query_arg( 'zeusai_notice', 'scan_error', $back ) );
		exit;
	}
	// Tolerate the documented envelope ({data:{...}}) and flat payloads.
	$payload = isset( $data['data'] ) && is_array( $data['data'] ) ? $data['data'] : $data;
	$score   = null;
	foreach ( array( 'score', 'score_total', 'total', 'ai_readiness_score' ) as $key ) {
		if ( isset( $payload[ $key ] ) && is_numeric( $payload[ $key ] ) ) {
			$score = max( 0, min( 100, (int) round( (float) $payload[ $key ] ) ) );
			break;
		}
	}
	if ( null === $score ) {
		wp_safe_redirect( add_query_arg( 'zeusai_notice', 'scan_error', $back ) );
		exit;
	}
	$checks = array();
	$raw    = array();
	if ( isset( $payload['checks'] ) && is_array( $payload['checks'] ) ) {
		$raw = $payload['checks'];
	} elseif ( isset( $payload['gaps'] ) && is_array( $payload['gaps'] ) ) {
		$raw = $payload['gaps'];
	}
	foreach ( array_slice( $raw, 0, 12 ) as $item ) {
		if ( is_string( $item ) ) {
			$checks[] = sanitize_text_field( $item );
		} elseif ( is_array( $item ) ) {
			$label = '';
			foreach ( array( 'label', 'name', 'title', 'id' ) as $key ) {
				if ( ! empty( $item[ $key ] ) && is_string( $item[ $key ] ) ) {
					$label = $item[ $key ];
					break;
				}
			}
			$status = isset( $item['status'] ) && is_string( $item['status'] ) ? $item['status'] : '';
			if ( $label ) {
				$checks[] = sanitize_text_field( $status ? $label . ' — ' . $status : $label );
			}
		}
	}
	update_option(
		ZEUSAI_AIR_SCAN_OPTION,
		array(
			'score'      => $score,
			'checks'     => $checks,
			'scanned_at' => current_time( 'mysql' ),
		),
		false
	);
	wp_safe_redirect( add_query_arg( 'zeusai_notice', 'scan_ok', $back ) );
	exit;
}

/* -------------------------------------------------------------------------
 * llms.txt
 * ---------------------------------------------------------------------- */

add_action( 'init', 'zeusai_air_llms_rewrite' );
/**
 * Register the /llms.txt rewrite when enabled.
 */
function zeusai_air_llms_rewrite() {
	$settings = zeusai_air_settings();
	if ( empty( $settings['enable_llms'] ) ) {
		return;
	}
	add_rewrite_rule( '^llms\.txt$', 'index.php?zeusai_llms=1', 'top' );
}

add_filter( 'query_vars', 'zeusai_air_query_vars' );
/**
 * Whitelist our query var.
 *
 * @param string[] $vars Query vars.
 * @return string[]
 */
function zeusai_air_query_vars( $vars ) {
	$vars[] = 'zeusai_llms';
	return $vars;
}

add_action( 'template_redirect', 'zeusai_air_serve_llms' );
/**
 * Serve the generated llms.txt (plain text, built only from public content).
 */
function zeusai_air_serve_llms() {
	if ( ! get_query_var( 'zeusai_llms' ) ) {
		return;
	}
	$settings = zeusai_air_settings();
	if ( empty( $settings['enable_llms'] ) ) {
		return;
	}
	$name = $settings['org_name'] ? $settings['org_name'] : get_bloginfo( 'name' );
	$desc = $settings['org_description'] ? $settings['org_description'] : get_bloginfo( 'description' );
	$out  = '# ' . $name . "\n\n";
	if ( $desc ) {
		$out .= '> ' . $desc . "\n\n";
	}
	$out .= 'Site: ' . home_url( '/' ) . "\n\n";
	foreach ( array( 'page' => 'Pages', 'post' => 'Posts' ) as $type => $label ) {
		$items = get_posts(
			array(
				'post_type'      => $type,
				'post_status'    => 'publish',
				'posts_per_page' => 50,
				'orderby'        => 'modified',
				'order'          => 'DESC',
				'no_found_rows'  => true,
			)
		);
		if ( ! $items ) {
			continue;
		}
		$out .= '## ' . $label . "\n\n";
		foreach ( $items as $item ) {
			$title = get_the_title( $item );
			$out  .= '- [' . $title . '](' . get_permalink( $item ) . ')';
			$excerpt = get_the_excerpt( $item );
			if ( $excerpt ) {
				$out .= ': ' . wp_strip_all_tags( $excerpt );
			}
			$out .= "\n";
		}
		$out .= "\n";
	}
	nocache_headers();
	header( 'Content-Type: text/plain; charset=utf-8' );
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- plain-text document built from escaped-at-source public titles/excerpts; HTML escaping would corrupt URLs.
	echo $out;
	exit;
}

/* -------------------------------------------------------------------------
 * robots.txt AI-crawler guidance
 * ---------------------------------------------------------------------- */

add_filter( 'robots_txt', 'zeusai_air_robots', 20, 2 );
/**
 * Append explicit AI-crawler rules to the virtual robots.txt when enabled.
 *
 * @param string $output Robots.txt content.
 * @param bool   $public Whether the site is public.
 * @return string
 */
function zeusai_air_robots( $output, $public ) {
	$settings = zeusai_air_settings();
	if ( empty( $settings['enable_robots'] ) || ! $public ) {
		return $output;
	}
	$rule = 'block' === $settings['crawler_policy'] ? 'Disallow: /' : 'Allow: /';
	$out  = "\n# AI crawlers (ZeusAI AI-Readiness)\n";
	foreach ( zeusai_air_crawlers() as $bot ) {
		$out .= 'User-agent: ' . $bot . "\n" . $rule . "\n\n";
	}
	return $output . $out;
}

/* -------------------------------------------------------------------------
 * JSON-LD helper
 * ---------------------------------------------------------------------- */

add_action( 'wp_head', 'zeusai_air_jsonld', 5 );
/**
 * Output Organization + WebSite JSON-LD when enabled.
 */
function zeusai_air_jsonld() {
	$settings = zeusai_air_settings();
	if ( empty( $settings['enable_jsonld'] ) ) {
		return;
	}
	$name = $settings['org_name'] ? $settings['org_name'] : get_bloginfo( 'name' );
	$org  = array(
		'@type' => 'Organization',
		'name'  => $name,
		'url'   => home_url( '/' ),
	);
	if ( $settings['org_description'] ) {
		$org['description'] = $settings['org_description'];
	}
	$same_as = array_filter( array_map( 'trim', preg_split( '/\r\n|\r|\n/', (string) $settings['org_same_as'] ) ) );
	if ( $same_as ) {
		$org['sameAs'] = array_values( $same_as );
	}
	$graph = array(
		'@context' => 'https://schema.org',
		'@graph'   => array(
			$org,
			array(
				'@type' => 'WebSite',
				'name'  => get_bloginfo( 'name' ),
				'url'   => home_url( '/' ),
			),
		),
	);
	echo '<script type="application/ld+json">' . wp_json_encode( $graph, JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT ) . "</script>\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- JSON encoded with wp_json_encode (hex flags keep it safe inside the script element).
}

/* -------------------------------------------------------------------------
 * Badge shortcode + widget
 * ---------------------------------------------------------------------- */

add_shortcode( 'zeusai_badge', 'zeusai_air_badge_shortcode' );
/**
 * [zeusai_badge] — live score badge linking to the public report.
 *
 * @return string
 */
function zeusai_air_badge_shortcode() {
	$host = zeusai_air_host();
	if ( ! $host ) {
		return '';
	}
	return sprintf(
		'<a href="%1$s" target="_blank" rel="noopener noreferrer"><img src="%2$s" alt="%3$s" width="220" height="28" loading="lazy" /></a>',
		esc_url( 'https://zeusai.pro/audit/' . $host ),
		esc_url( 'https://zeusai.pro/badge/' . $host . '.svg' ),
		esc_attr__( 'ZeusAI AI-Readiness score', 'zeusai-ai-readiness' )
	);
}

/**
 * Score badge widget.
 */
class ZeusAI_AIR_Badge_Widget extends WP_Widget {
	/**
	 * Register widget.
	 */
	public function __construct() {
		parent::__construct(
			'zeusai_air_badge',
			__( 'ZeusAI Score Badge', 'zeusai-ai-readiness' ),
			array( 'description' => __( 'Live, verifiable AI-readiness score badge for this site.', 'zeusai-ai-readiness' ) )
		);
	}

	/**
	 * Front-end output.
	 *
	 * @param array $args     Widget args.
	 * @param array $instance Widget instance.
	 */
	public function widget( $args, $instance ) {
		echo $args['before_widget']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- theme-provided wrapper.
		if ( ! empty( $instance['title'] ) ) {
			echo $args['before_title'] . esc_html( $instance['title'] ) . $args['after_title']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- theme-provided wrappers, title escaped.
		}
		echo zeusai_air_badge_shortcode(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- shortcode output is escaped internally.
		echo $args['after_widget']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- theme-provided wrapper.
	}

	/**
	 * Admin form.
	 *
	 * @param array $instance Widget instance.
	 */
	public function form( $instance ) {
		$title = isset( $instance['title'] ) ? $instance['title'] : '';
		?>
		<p>
			<label for="<?php echo esc_attr( $this->get_field_id( 'title' ) ); ?>"><?php esc_html_e( 'Title:', 'zeusai-ai-readiness' ); ?></label>
			<input class="widefat" id="<?php echo esc_attr( $this->get_field_id( 'title' ) ); ?>" name="<?php echo esc_attr( $this->get_field_name( 'title' ) ); ?>" type="text" value="<?php echo esc_attr( $title ); ?>" />
		</p>
		<?php
	}

	/**
	 * Sanitize on save.
	 *
	 * @param array $new_instance New values.
	 * @param array $old_instance Old values.
	 * @return array
	 */
	public function update( $new_instance, $old_instance ) {
		return array( 'title' => isset( $new_instance['title'] ) ? sanitize_text_field( $new_instance['title'] ) : '' );
	}
}

add_action( 'widgets_init', 'zeusai_air_register_widget' );
/**
 * Register the badge widget.
 */
function zeusai_air_register_widget() {
	register_widget( 'ZeusAI_AIR_Badge_Widget' );
}

/* -------------------------------------------------------------------------
 * Privacy policy helper + activation cleanup
 * ---------------------------------------------------------------------- */

add_action( 'admin_init', 'zeusai_air_privacy_policy' );
/**
 * Suggest privacy-policy text for the optional external scan/badge.
 */
function zeusai_air_privacy_policy() {
	if ( ! function_exists( 'wp_add_privacy_policy_content' ) ) {
		return;
	}
	$content = __(
		'ZeusAI AI-Readiness sets no cookies and loads no trackers. When a site administrator explicitly runs the free scan, only this site URL is sent to zeusai.pro to be fetched and scored; no visitor data is sent. If the score badge shortcode or widget is placed on a page, the badge image is loaded from zeusai.pro when that page is viewed.',
		'zeusai-ai-readiness'
	);
	wp_add_privacy_policy_content( __( 'ZeusAI AI-Readiness', 'zeusai-ai-readiness' ), wp_kses_post( wpautop( $content ) ) );
}

register_activation_hook( __FILE__, 'zeusai_air_activate' );
/**
 * Activation: seed defaults without enabling anything outbound.
 */
function zeusai_air_activate() {
	if ( false === get_option( ZEUSAI_AIR_OPTION, false ) ) {
		add_option( ZEUSAI_AIR_OPTION, zeusai_air_defaults() );
	}
}

register_deactivation_hook( __FILE__, 'zeusai_air_deactivate' );
/**
 * Deactivation: drop the llms.txt rewrite.
 */
function zeusai_air_deactivate() {
	flush_rewrite_rules( false );
}
