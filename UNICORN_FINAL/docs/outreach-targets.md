# Outreach targets

These are the 20 communities already tracked by the outreach desk (`TARGETS` in `src/site/v2/discover-trust-os.js`). The desk does not add a twenty-first name. Discord servers are not in this list: none was verified as a place the owner should post, and a guessed invite would be a false target.

Nothing in this file is posted or emailed by the server. Drafts are produced by `scripts/outreach-draft.js`, which reads a CSV (`name,email,company,note`) and prints messages. The script refuses to run if the transport is anything other than `none`.

| Community | Where | Audience |
|---|---|---|
| r/artificial | https://www.reddit.com/r/artificial/ | AI enthusiasts |
| r/MachineLearning | https://www.reddit.com/r/MachineLearning/ | ML practitioners |
| r/LocalLLaMA | https://www.reddit.com/r/LocalLLaMA/ | developers running local models |
| r/Entrepreneur | https://www.reddit.com/r/Entrepreneur/ | small business owners |
| r/smallbusiness | https://www.reddit.com/r/smallbusiness/ | small business owners |
| r/resumes | https://www.reddit.com/r/resumes/ | resume buyers |
| r/jobs | https://www.reddit.com/r/jobs/ | job seekers |
| r/Bitcoin | https://www.reddit.com/r/Bitcoin/ | Bitcoin users |
| r/btc | https://www.reddit.com/r/btc/ | Bitcoin users |
| r/SideProject | https://www.reddit.com/r/SideProject/ | indie developers |
| r/SaaS | https://www.reddit.com/r/SaaS/ | SaaS founders |
| r/startups | https://www.reddit.com/r/startups/ | startup founders |
| r/webdev | https://www.reddit.com/r/webdev/ | web developers |
| r/ChatGPT | https://www.reddit.com/r/ChatGPT/ | AI product users |
| r/indiehackers | https://www.reddit.com/r/indiehackers/ | indie hackers |
| Indie Hackers | https://www.indiehackers.com/ | indie hackers |
| Hacker News Show HN | https://news.ycombinator.com/show | developers |
| Product Hunt | https://www.producthunt.com/ | early adopters |
| Hugging Face | https://huggingface.co/ | ML developers |
| LinkedIn AI groups search | https://www.linkedin.com/search/results/groups/?keywords=artificial%20intelligence | operators and hiring managers |

## Social drafts

Five drafts. `sent` is false. Reach is not invented. A person copies one and posts it.

1. LinkedIn — ZeusAI prices a named deliverable on a public shelf. The guide, the card, and checkout use the same number. Bitcoin is live. No published buyer count. https://zeusai.pro/guides
2. LinkedIn — I wrote a plain note on what AI orchestration means here: one sentence in, one shelf offer out. No hidden router. https://zeusai.pro/insights/ai-orchestration-on-a-public-shelf
3. X — Public shelf. Same price on the guide and at checkout. Bitcoin (-10%), PayPal and NOWPayments live. No published buyer count. https://zeusai.pro/buy
4. Reddit — Showing the work, not a launch thread with fake users. ZeusAI is an owner-operated checkout for named AI deliverables. Refund contract: https://zeusai.pro/refund — questions go to the owner email on /contact.
5. Reddit — If you want the long version of how a Bitcoin checkout is supposed to match the card, this note stays specific: https://zeusai.pro/insights/bitcoin-checkout-for-ai-services

Posting still needs the owner, or a social API key that is not configured. The server will not send these.
