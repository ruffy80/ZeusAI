'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFile } = require('node:child_process');
const execute = require('node:util').promisify(execFile);
const { fulfill } = require('./fulfill');

async function fixture(t,id) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'b2b-reports-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const output = path.join(dir,'reports');
  const input = path.join(dir,'input.json');
  const args = ['--service',id,'--tier','entry','--approved-order','ref-1','--input',input,'--output',output];
  const read = name => fs.readFile(path.join(output,name),'utf8');
  return {input,output,args,read};
}

test('operator CLI exports escaped, full local reports and verifiable checksums',async t=>{
  const {input,output,args,read} = await fixture(t,'agent-readiness-audit');
  const payload = structuredClone(require('./agent-readiness-audit').sample);
  payload.traces[0].answer = ' \t=HYPERLINK("x")<script>alert(1)</script>';
  payload.traces.push({...payload.traces[0],id:'t15'});
  await fs.writeFile(input,JSON.stringify(payload));
  await execute(process.execPath,[require.resolve('./fulfill'),...args]);
  const report = JSON.parse(await read('report.json'));
  assert.equal(report.result.runs,2);
  assert.equal(report.result.preview,false);
  assert.equal(report.listPriceUSD,199);
  assert.match(await read('report.html'),/&lt;script&gt;/);
  assert.doesNotMatch(await read('report.html'),/<script>/);
  assert.match(await read('report.csv'),/"' \t=HYPERLINK\(""x""\)/);
  const manifest = JSON.parse(await read('manifest.json'));
  const hash = data => createHash('sha256').update(data).digest('hex');
  assert.equal(manifest.inputSha256,hash(await fs.readFile(input)));
  for (const ext of ['html','csv','json']) {
    const name = 'report.'+ext;
    assert.equal(manifest.sha256[name],hash(await read(name)));
  }
  assert.equal((await fs.stat(output)).mode & 0o077,0);
  await assert.rejects(fulfill(args),/fresh/);
});

test('rejects ambiguous approvals, unlisted services, invalid input and implicit network use',async t=>{
  const {input,output,args} = await fixture(t,'ai-compliance-audit');
  await assert.rejects(fulfill([...args,'--approved-order','two']),/approved-order/);
  await assert.rejects(fulfill(args.filter((_,i)=>i!==4&&i!==5)),/approved-order/);
  await assert.rejects(fulfill(['--service','../other',...args.slice(2)]),/service/);
  for (const id of ['vertical-data-mcp','ai-readiness-index']) {
    await assert.rejects(fulfill(['--service',id,...args.slice(2)]),/allow-public-source/);
  }
  await fs.writeFile(input,'broken');
  await assert.rejects(fulfill(args),/Invalid UTF-8 JSON/);
  await assert.rejects(fs.stat(output),{code:'ENOENT'});
});

for (const id of ['ai-compliance-audit','unstructured-data-rescue','cross-workflow-agent']) {
  test('local fulfillment '+id,async t=>{
    const {input,args,read} = await fixture(t,id);
    await fs.writeFile(input,JSON.stringify(require('./'+id).sample));
    await fulfill(args);
    assert.equal(JSON.parse(await read('manifest.json')).service,id);
  });
}

test('explicit public feed access produces full reports with simulated upstream responses',async t=>{
  const index = await fixture(t,'ai-readiness-index');
  const sites = await fixture(t,'vertical-data-mcp');
  const now = new Date().toISOString();
  const hosts = Array.from({length:10},(_,i)=>'site'+i+'.example');
  const entries = hosts.map(host=>({host,scannedAt:now,status:'scanned',checksTotal:12,score:100,
    passedCount:12,gapIds:[],category:'demo'}));
  const entities = Array.from({length:8},(_,i)=>({entity:i+1,'organisation-entity':336,dataset:'brownfield-land'}));
  const previous = process.env.ZEUS_STATE_DIR;
  process.env.ZEUS_STATE_DIR = path.dirname(sites.input);
  t.after(()=>{
    if (previous === undefined) delete process.env.ZEUS_STATE_DIR;
    else process.env.ZEUS_STATE_DIR = previous;
  });
  t.mock.method(globalThis,'fetch',async url=>{
    if (url.startsWith('https://zeusai.pro/api/aiwi/index?')) {
      return Response.json({ok:true,protocol:'AIWI/1.0',entries,generatedAt:now});
    }
    assert.ok(url.startsWith('https://www.planning.data.gov.uk/entity.json?'));
    return Response.json({count:entities.length,entities});
  });
  for (const [fixtureData,request,count] of [[index,{hosts},10],[sites,{organisation:336,limit:8},8]]) {
    await fs.writeFile(fixtureData.input,JSON.stringify(request));
    await fulfill([...fixtureData.args,'--allow-public-source']);
    const {result} = JSON.parse(await fixtureData.read('report.json'));
    assert.equal(result.preview,false);
    assert.equal(result.rows.length,count);
  }
});
