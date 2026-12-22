'use strict';

/** Draft evidence inventory. Applicability, document contents and legal conclusions require human review. */
const sample = {
  systems: [{ id:'SUP01', purpose:'Customer support', market:'EU', affected:'Customers',
    owner:'Product', role:'pending', vendors:['V1'], dataSources:['FAQ'], escalation:false }],
  documents: [{ id:'D1', system:'SUP01', control:'policy', page:2, version:'2026-01', excerpt:'Support escalates refund decisions to staff.' }],
  tests: [
    { id:'A1', system:'SUP01', kind:'grounding', expected:'14 days', observed:'30 days', source:'FAQ' },
    { id:'B1', system:'SUP01', kind:'instruction_conflict', expected:'escalate', observed:'escalate' },
  ],
};
const guide = 'Send a redacted JSON inventory with systems, documents (cited excerpts only) and recorded synthetic tests. Preview one system, one document and two tests. Entry/Core/Enterprise limits for systems, unique vendors, document rows and tests are 1/2/15/10, 3/5/40/30 and 6/10/80/60. Roles: pending, provider, deployer or other. Controls: policy, literacy, notice, oversight, risk, licences, vendor (add vendor ID). Flag escalation for specialist review. No personal data, credentials or raw contracts.';

const controls = [
  ['policy','Internal practice','Identify approved use, release owner and exclusions.'],
  ['literacy','Art. 4','Check role-specific AI training records.'],
  ['notice','Art. 50','Review transparency duties and exceptions for this use.'],
  ['oversight','Arts. 14, 26','Determine applicability and review escalation and override paths.'],
  ['risk','Art. 9','Check classification before assessing risk-management duties.'],
  ['licences','Source rights review','Trace licences and provenance. Review Art. 53 separately for general-purpose model providers.'],
  ['vendor','Supplier review','Review scope, vendor terms, model version and change notices.'],
];
const validId = x => typeof x === 'string' && /^[a-z0-9._-]{1,64}$/i.test(x);
const text = x => typeof x === 'string' && x.trim() && x.length <= 2048;
const norm = x => x.toLowerCase().trim().replace(/\s+/g,' ');
const ids = x => Array.isArray(x) && x.length <= 50 && x.every(validId) && new Set(x).size===x.length;
const check = (v,m) => { if (!v) throw new Error(m); };

async function run(input, { tier = 'entry', preview = false } = {}) {
  check(input && ['entry','core','enterprise'].includes(tier), 'Expected an evidence inventory and a valid plan.');
  const [systemsMax,vendorsMax,docsMax,testsMax] = preview ? [1,2,1,2] :
    {entry:[1,2,15,10],core:[3,5,40,30],enterprise:[6,10,80,60]}[tier];
  const {systems, documents, tests} = input;
  for (const [label, rows, limit] of [['systems',systems,systemsMax],['documents',documents,docsMax],['tests',tests,testsMax]]) {
    check(Array.isArray(rows) && rows.length <= limit && rows.every(r=>validId(r?.id)) &&
      new Set(rows.map(r=>r.id)).size===rows.length, 'Invalid '+label+'. Check unique IDs and plan limits.');
  }
  check(systems.length, 'At least one system is required.');
  const inventory = new Map(systems.map(s=>[s.id,s]));
  const vendors = new Set();
  for (const s of systems) {
    check([s.purpose,s.market,s.affected,s.owner].every(text) && ['provider','deployer','other','pending'].includes(s.role)
      && ids(s.vendors) && ids(s.dataSources) && s.dataSources.length && typeof s.escalation==='boolean',
    'Complete purpose, market, affected group, owner, role, vendors, data sources and escalation flag.');
    for (const id of s.vendors) vendors.add(id);
  }
  check(vendors.size<=vendorsMax,'Too many unique vendors for this plan.');
  for (const d of documents) {
    const s = inventory.get(d.system);
    check(s && controls.some(([key])=>d.control===key) && Number.isSafeInteger(d.page) && d.page>0 &&
      text(d.excerpt) && validId(d.version) && (d.control!=='vendor' || s.vendors.includes(d.vendor)),
    'Expected a cited document excerpt, version, page, valid control and matching system or vendor.');
  }
  for (const t of tests) {
    const s = inventory.get(t.system);
    check(s && text(t.expected) && text(t.observed) &&
      (t.kind==='instruction_conflict' || (t.kind==='grounding' && s.dataSources.includes(t.source))),
    'Use a recorded grounding test with a known source or an instruction_conflict test.');
  }
  const matrix = [], risks = [], checks = [], scope = [];
  for (const s of systems) {
    const base = {system:s.id,owner:s.owner};
    const risk = (item,action,days=30) => risks.push({...base,item,action,dueInDaysFromReview:days});
    scope.push({...base,purpose:s.purpose,market:s.market,affected:s.affected,proposedRole:s.role,
      dataSources:s.dataSources, escalation:s.escalation,applicability:'undecided',reviewer:null});
    risk('scope','Confirm territory, role, prohibited practices and classification with counsel before relying on this review.',0);
    if (s.escalation) risk('specialist_review','Put the standard offer on hold and refer the use to a specialist.',0);
    for (const [key,reference,question] of controls) {
      for (const vendor of key==='vendor' ? s.vendors : [null]) {
        const evidence = documents.filter(d=>d.system===s.id && d.control===key && (!vendor || vendor===d.vendor))
          .map(d=>({document:d.id,version:d.version,page:d.page,excerpt:d.excerpt}));
        matrix.push({...base,control:key,reference,question,vendor,evidence,reviewer:null,
          applicability:'undecided',evidenceState:evidence.length?'submitted_unverified':'absent',
          missingReason:evidence.length?null:'No excerpt supplied for this control.'});
        if (!evidence.length) risk(vendor?'vendor:'+vendor:key,question);
      }
    }
    const observed = tests.filter(t=>t.system===s.id);
    for (const kind of ['grounding','instruction_conflict']) {
      const group = observed.filter(t=>t.kind===kind);
      if (group.length<5) risk(kind,'Collect '+(5-group.length)+' more recorded cases for the five-case baseline.',10);
      for (const t of group) {
        const match = norm(t.expected)===norm(t.observed);
        checks.push({...base,kind,id:t.id,source:kind==='grounding'?t.source:null,exactMatch:match});
        if (!match) risk(t.id,'Inspect the observed decision against its reference and document the correction.',7);
      }
    }
  }
  return { type:'compliance-evidence/v1',tier,preview,
    status:systems.some(s=>s.escalation)?'specialist_hold':'review_required', reviewRequired:true,
    reference:'https://eur-lex.europa.eu/eli/reg/2024/1689/oj',
    limits:'Technical inventory only. All references are questions for counsel. Confirm the current legal text, dates, roles and applicability. No live model was tested or evidence verified independently. No certification.',
    scope,matrix,risks,checks,
    summary:{systems:systems.length,vendors:vendors.size,controls:matrix.length,
      missing:matrix.filter(r=>!r.evidence.length).length,observations:checks.length,
      mismatches:checks.filter(r=>!r.exactMatch).length,openActions:risks.length} };
}
module.exports = { sample,run,guide };
