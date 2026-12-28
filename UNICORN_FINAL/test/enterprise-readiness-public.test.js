'use strict';
/** ERP/1.0 — honest enterprise pilot/procurement sheet. */
process.env.NODE_ENV='test'; process.env.DISABLE_SELF_MUTATION='1';
const assert=require('assert'); const fs=require('fs'); const path=require('path');
const s=require('../src/site/enterprise-readiness-public');
let passed=0; function check(n,f){try{f();console.log('✓',n);passed++;}catch(e){console.error('✗',n);console.error(e.stack||e);process.exit(1);}}
const r=s.report();
check('honest operator/references/certifications',()=>{
  assert.strictEqual(r.protocol,'ERP/1.0');
  assert.strictEqual(r.operator.entityStatus,'independent_no_registered_company_declared');
  assert.strictEqual(r.references.documentedPayingClients,0);
  assert.strictEqual(r.certifications.soc2,'not_held');
  assert.strictEqual(r.certifications.iso27001,'not_held');
});
check('pilot terms exact, no outcome promise',()=>{
  assert.strictEqual(r.pilot.kickoffUsd,2500);
  assert.strictEqual(r.pilot.domains,20); assert.strictEqual(r.pilot.days,90);
  assert.ok(r.pilot.notPromised.includes('AI citations'));
  assert.ok(r.limits.join(' ').includes('not measured'));
});
check('procurement pack marks missing items',()=>{
  const byItem=Object.fromEntries(r.procurementPack.map(p=>[p.item,p.status]));
  assert.ok(String(byItem['Registered entity + company invoicing']).startsWith('missing'));
  assert.strictEqual(byItem['Measured AI citations'],'not_measured_labelled_honestly');
});
check('page + wiring route/llms/test chain',()=>{
  const html=s.pageHtml();
  assert.ok(html.includes('zero documented paying clients'));
  assert.ok(html.includes('/.well-known/enterprise-readiness.json'));
  const root=path.join(__dirname,'..');
  const sov=fs.readFileSync(path.join(root,'src/site/sovereign-extensions.js'),'utf8');
  assert.ok(sov.includes("urlPath === '/enterprise-pilot'"));
  assert.ok(sov.includes("urlPath === '/.well-known/enterprise-readiness.json'"));
  assert.ok(sov.includes("require('./enterprise-readiness-public').llmsLines"));
  const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
  assert.ok(String(pkg.scripts['test:chain']).includes('enterprise-readiness-public.test.js'));
});
check('verified marketplace statuses table (WP-061)',()=>{
  assert.ok(Array.isArray(r.marketplaceStatuses) && r.marketplaceStatuses.length===10);
  const html=s.pageHtml();
  assert.ok(html.includes('Verified marketplace &amp; ecosystem status'));
  for(const name of ['Docker MCP Catalog','OpenAI ChatGPT Plugin Directory','ChatGPT Custom GPT (GPT Store)','AWS Marketplace (Free SaaS)','AWS Marketplace (Paid / AI Agents / APN)','Google Cloud Marketplace + Partner Network','Microsoft Marketplace (Azure / M365 / Copilot)','Salesforce AgentExchange','Shopify App Store','Wix App Market']){
    assert.ok(r.marketplaceStatuses.some(m=>m.ecosystem===name),`missing ${name} in report`);
    assert.ok(html.includes(name),`missing ${name} in HTML`);
  }
});
console.log(`✅ enterprise-readiness-public: ${passed} tests passed`);
