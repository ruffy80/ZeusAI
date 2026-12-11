'use strict';

/**
 * Curated 440+ High-Search-Volume Global Brand Seeds for AIWI/1.0 World Index 500+
 * Appended to the 64 foundational domains in ai-readiness-world-index.js (500+ total).
 * Strictly excludes Stripe and duplicates; every entry is live-scanned deterministically.
 */

const CATEGORY_DOMAINS = {
  ai: [
    'deepseek.com', 'groq.com', 'fireworks.ai', 'runwayml.com', 'midjourney.com',
    'elevenlabs.io', 'stability.ai', 'character.ai', 'poe.com', 'you.com',
    'phind.com', 'scale.com', 'weights.gg', 'wandb.ai', 'langchain.com',
    'llamaindex.ai', 'pinecone.io', 'weaviate.io', 'qdrant.tech', 'milvus.io',
    'modal.com', 'anyscale.com', 'baseten.co', 'cerebras.ai', 'sambanova.ai',
    'adept.ai', 'inflection.ai', 'ai21.com', 'jasper.ai', 'copy.ai',
    'writesonic.com', 'synthesia.io', 'heygen.com', 'descript.com', 'suno.com',
    'udio.com', 'pika.art', 'luma.ai', 'assemblyai.com', 'deepgram.com',
    'gladia.io', 'openrouter.ai', 'helicone.ai', 'langfuse.com', 'braintrust.dev',
    'arize.com', 'galileo.ai', 'humanloop.com', 'vapi.ai', 'bland.ai',
    'retellai.com', 'crewai.com', 'autogen.dev', 'dify.ai', 'flowiseai.com',
    'n8n.io', 'zapier.com', 'make.com', 'pipedream.com', 'relevanceai.com',
    'codeium.com', 'tabnine.com', 'sourcegraph.com', 'replit.com', 'bolt.new',
    'lovable.dev', 'v0.dev', 'phidata.com', 'firecrawl.dev', 'exa.ai',
    'tavily.com', 'jina.ai', 'unstructured.io', 'browserbase.com', 'e2b.dev',
  ],
  devtools: [
    'neon.tech', 'planetscale.com', 'turso.tech', 'upstash.com', 'convex.dev',
    'prisma.io', 'drizzle.team', 'hasura.io', 'appwrite.io', 'firebase.google.com',
    'pocketbase.io', 'clerk.com', 'auth0.com', 'workos.com', 'stytch.com',
    'descope.com', 'resend.com', 'postmarkapp.com', 'sendgrid.com', 'mailgun.com',
    'loops.so', 'knock.app', 'novu.co', 'liveblocks.io', 'ably.com',
    'pusher.com', 'partykit.io', 'sentry.io', 'bugsnag.com', 'rollbar.com',
    'logrocket.com', 'posthog.com', 'mixpanel.com', 'amplitude.com', 'segment.com',
    'plausible.io', 'fathom.video', 'umami.is', 'statsig.com', 'launchdarkly.com',
    'split.io', 'flagsmith.com', 'fastly.com', 'akamai.com', 'bunny.net',
    'digitalocean.com', 'hetzner.com', 'vultr.com', 'linode.com', 'scaleway.com',
    'heroku.com', 'coolify.io', 'deno.com', 'bun.sh', 'nodejs.org',
    'typescriptlang.org', 'nextjs.org', 'astro.build', 'svelte.dev', 'vuejs.org',
    'react.dev', 'angular.dev', 'nuxt.com', 'remix.run', 'tailwindcss.com',
    'vitejs.dev', 'webpack.js.org', 'biomejs.dev', 'playwright.dev', 'cypress.io',
    'vitest.dev', 'storybook.js.org', 'chromatic.com', 'circleci.com', 'buildkite.com',
    'bitbucket.org', 'jetbrains.com', 'raycast.com', 'warp.dev', 'zed.dev',
    'neovim.io', 'cursor.sh', 'insomnia.rest', 'hoppscotch.io', 'swagger.io',
    'mintlify.com', 'readme.com', 'gitbook.com', 'docusaurus.io', 'fumadocs.vercel.app',
  ],
  saas: [
    'framer.com', 'wix.com', 'squarespace.com', 'ghost.org', 'wordpress.org',
    'contentful.com', 'sanity.io', 'strapi.io', 'storyblok.com', 'prismic.io',
    'builder.io', 'hygraph.com', 'clickup.com', 'asana.com', 'monday.com',
    'trello.com', 'basecamp.com', 'coda.io', 'smartsheet.com', 'wrike.com',
    'todoist.com', 'ticktick.com', 'obsidian.md', 'roamresearch.com', 'craft.do',
    'loom.com', 'calendly.com', 'cal.com', 'doodle.com', 'typeform.com',
    'tally.so', 'jotform.com', 'surveymonkey.com', 'intercom.com', 'zendesk.com',
    'freshworks.com', 'helpscout.com', 'crisp.chat', 'drift.com', 'front.com',
    'plain.com', 'pipedrive.com', 'close.com', 'attio.com', 'folk.app',
    'apollo.io', 'clay.com', 'clearbit.com', 'zoominfo.com', 'gong.io',
    'outreach.io', 'salesloft.com', 'mailchimp.com', 'klaviyo.com', 'convertkit.com',
    'beehiiv.com', 'substack.com', 'brevo.com', 'activecampaign.com', 'customer.io',
    'braze.com', 'iterable.com', 'hootsuite.com', 'buffer.com', 'sproutsocial.com',
    'later.com', 'ahrefs.com', 'semrush.com', 'moz.com', 'screamingfrog.co.uk',
    'surferseo.com', 'clearscope.io', 'frase.io', 'similarweb.com', 'hotjar.com',
    'fullstory.com', 'heap.io', 'pendo.io', 'gainsight.com', 'docusign.com',
    'pandadoc.com', 'dropbox.com', 'box.com', '1password.com', 'bitwarden.com',
  ],
  commerce: [
    'amazon.com', 'alibaba.com', 'aliexpress.com', 'walmart.com', 'target.com',
    'bestbuy.com', 'ikea.com', 'zara.com', 'nike.com', 'adidas.com',
    'sephora.com', 'asos.com', 'farfetch.com', 'stockx.com', 'depop.com',
    'poshmark.com', 'mercari.com', 'wayfair.com', 'chewy.com', 'instacart.com',
    'doordash.com', 'ubereats.com', 'airbnb.com', 'booking.com', 'expedia.com',
    'tripadvisor.com', 'paddle.com', 'fastspring.com', 'chargebee.com', 'recurly.com',
    'braintreepayments.com', 'adyen.com', 'checkout.com', 'mollie.com', 'klarna.com',
    'affirm.com', 'wise.com', 'revolut.com', 'mercury.com', 'brex.com',
    'ramp.com', 'deel.com', 'remote.com', 'rippling.com', 'gusto.com',
    'printful.com', 'printify.com', 'gelato.com', 'shipbob.com', 'shipstation.com',
    'flexport.com', 'kajabi.com', 'teachable.com', 'thinkific.com', 'podia.com',
    'whop.com', 'patreon.com', 'ko-fi.com', 'buymeacoffee.com', 'stan.store',
  ],
  enterprise: [
    'microsoft.com', 'apple.com', 'google.com', 'meta.com', 'nvidia.com',
    'oracle.com', 'sap.com', 'ibm.com', 'cisco.com', 'intel.com',
    'amd.com', 'qualcomm.com', 'arm.com', 'broadcom.com', 'vmware.com',
    'redhat.com', 'canonical.com', 'suse.com', 'servicenow.com', 'workday.com',
    'palantir.com', 'databricks.com', 'cloudera.com', 'teradata.com', 'splunk.com',
    'newrelic.com', 'dynatrace.com', 'honeycomb.io', 'chronosphere.io', 'pagerduty.com',
    'opsgenie.com', 'crowdstrike.com', 'paloaltonetworks.com', 'fortinet.com', 'zscaler.com',
    'sentinelone.com', 'wiz.io', 'snyk.io', 'veracode.com', 'checkmarx.com',
    'sonarsource.com', 'jfrog.com', 'gitlab.io', 'terraform.io', 'kubernetes.io',
    'ansible.com', 'pulumi.com', 'tailscale.com', 'wireguard.com', 'teleport.dev',
    'cloudflare.net', 'pingidentity.com', 'cyberark.com', 'vanta.com', 'drata.com',
    'secureframe.com', 'sprinto.com', 'fivetran.com', 'airbyte.com', 'dbt.com',
  ],
  crypto: [
    'binance.com', 'okx.com', 'bybit.com', 'bitfinex.com', 'gemini.com',
    'bitstamp.net', 'kucoin.com', 'gate.io', 'htx.com', 'crypto.com',
    'ledger.com', 'trezor.io', 'metamask.io', 'phantom.app', 'rabby.io',
    'rainbow.me', 'uniswap.org', 'aave.com', 'curve.fi', 'lido.fi',
    'makerdao.com', 'compound.finance', 'synthetix.io', 'dydx.exchange', 'gmx.io',
    'solana.com', 'arbitrum.io', 'optimism.io', 'polygon.technology', 'base.org',
    'avax.network', 'sui.io', 'aptoslabs.com', 'near.org', 'cosmos.network',
    'polkadot.com', 'chain.link', 'thegraph.com', 'alchemy.com', 'infura.io',
    'quicknode.com', 'helius.dev', 'dune.com', 'nansen.ai', 'defillama.com',
    'coinmarketcap.com', 'messari.io', 'glassnode.com', 'mempool.space', 'btcpayserver.org',
  ],
  media: [
    'nytimes.com', 'wsj.com', 'bloomberg.com', 'reuters.com', 'ft.com',
    'economist.com', 'forbes.com', 'fortune.com', 'businessinsider.com', 'cnbc.com',
    'bbc.com', 'theguardian.com', 'cnn.com', 'apnews.com', 'arstechnica.com',
    'engadget.com', 'mashable.com', 'venturebeat.com', 'zdnet.com', 'cnet.com',
    'thenextweb.com', 'gizmodo.com', 'lifehacker.com', 'makeuseof.com', 'howtogeek.com',
    'smashingmagazine.com', 'css-tricks.com', 'dev.to', 'hashnode.com', 'medium.com',
    'infoq.com', 'dzone.com', 'hackernoon.com', 'indiehackers.com', 'betalist.com',
    'alternativeto.net', 'g2.com', 'capterra.com', 'trustpilot.com', 'crunchbase.com',
    'pitchbook.com', 'wikipedia.org', 'arxiv.org', 'nature.com', 'sciencedirect.com',
  ],
};

function labelFromHost(host) {
  const base = String(host || '').split('.')[0] || host;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

const EXPANDED_SEED_DOMAINS = [];
const seen = new Set();
for (const [category, hosts] of Object.entries(CATEGORY_DOMAINS)) {
  for (const raw of hosts) {
    const host = String(raw || '').trim().toLowerCase();
    if (!host || seen.has(host) || host.includes('stripe')) continue;
    seen.add(host);
    EXPANDED_SEED_DOMAINS.push({ host, label: labelFromHost(host), category });
  }
}

const EXPANDED_BATTLE_PAIRS = Object.freeze([
  ['shopify.com', 'woocommerce.com'],
  ['hubspot.com', 'salesforce.com'],
  ['cursor.com', 'github.com'],
  ['linear.app', 'atlassian.com'],
  ['cloudflare.com', 'fastly.com'],
  ['datadoghq.com', 'newrelic.com'],
  ['supabase.com', 'neon.tech'],
  ['webflow.com', 'framer.com'],
  ['anthropic.com', 'deepmind.google'],
  ['deepseek.com', 'openai.com'],
  ['deepseek.com', 'anthropic.com'],
  ['resend.com', 'sendgrid.com'],
  ['posthog.com', 'mixpanel.com'],
  ['sentry.io', 'datadoghq.com'],
  ['clerk.com', 'auth0.com'],
  ['prisma.io', 'drizzle.team'],
  ['nextjs.org', 'astro.build'],
  ['react.dev', 'vuejs.org'],
  ['playwright.dev', 'cypress.io'],
  ['ahrefs.com', 'semrush.com'],
  ['intercom.com', 'zendesk.com'],
  ['asana.com', 'monday.com'],
  ['clickup.com', 'notion.so'],
  ['beehiiv.com', 'substack.com'],
  ['klaviyo.com', 'mailchimp.com'],
  ['replit.com', 'bolt.new'],
  ['langchain.com', 'llamaindex.ai'],
  ['pinecone.io', 'qdrant.tech'],
  ['elevenlabs.io', 'deepgram.com'],
  ['n8n.io', 'zapier.com'],
  ['hetzner.com', 'digitalocean.com'],
  ['fly.io', 'railway.com'],
  ['render.com', 'heroku.com'],
  ['crowdstrike.com', 'sentinelone.com'],
  ['wiz.io', 'snyk.io'],
  ['databricks.com', 'snowflake.com'],
  ['coinbase.com', 'kraken.com'],
  ['solana.com', 'ethereum.org'],
  ['ledger.com', 'trezor.io'],
  ['paddle.com', 'lemonsqueezy.com'],
  ['wise.com', 'revolut.com'],
  ['deel.com', 'remote.com'],
]);

module.exports = {
  EXPANDED_SEED_DOMAINS,
  EXPANDED_BATTLE_PAIRS,
};
