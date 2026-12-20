<?php
/**
 * Uninstall cleanup: remove every option this plugin created.
 *
 * @package ZeusAI_AI_Readiness
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

delete_option( 'zeusai_air_settings' );
delete_option( 'zeusai_air_last_scan' );
