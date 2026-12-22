'use strict';

// Operator command. Verify ownership, payment, plan and scope before supplying the order reference.
const fs = require('node:fs/promises');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { createHash } = require('node:crypto');
const offers = require('./offers.json');

const usage = 'node src/commerce/b2b/fulfill.js --service ID --tier entry|core|enterprise --approved-order REF --input redacted.json --output NEW_DIR [--allow-public-source]';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const escape = s => String(s).replace(/[&<>"']/g, c =>
  ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
const display = x => typeof x === 'string' ? x : JSON.stringify(x, null, 2);

function cell(value) {
  let s = String(value).replace(/\0/g, '');
  if (/^[\s\p{C}]*[=+\-@＝＋－＠]/u.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

function render(report) {
  const csv = ['"section","item","field","value"'];
  const header = Object.entries(report).filter(([key]) => key !== 'result');
  const sections = [['Order', [Object.fromEntries(header)]]];
  const overview = {};
  sections.push(['Overview', [overview]]);
  for (const [key,value] of Object.entries(report.result)) {
    if (key === 'csv') continue; // Already represented by the underlying rows.
    if (Array.isArray(value)) sections.push([key, value]);
    else overview[key] = value;
  }
  const body = sections.map(([title,items]) => {
    const rows = items.map((item, index) => {
      const fields = item && typeof item === 'object' && !Array.isArray(item) ? item : {value:item};
      return Object.entries(fields).map(([field, value]) => {
        const rendered = display(value);
        csv.push([title,index+1,field,rendered].map(cell).join(','));
        return '<tr><td>' + (index+1) + '</td><th scope="row">' + escape(field) + '</th><td>' + escape(rendered) + '</td></tr>';
      }).join('');
    }).join('');
    return '<h2>' + escape(title) + '</h2>' + (rows ? '<table><thead><tr><th>#</th><th>Field</th><th>Value</th></tr></thead><tbody>' + rows + '</tbody></table>' : '<p>No entries.</p>');
  }).join('\n');
  const html = '<!doctype html><html lang="en"><meta charset="utf-8">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">' +
    '<title>' + escape(report.name) + '</title><style>' +
    'body{font:15px/1.45 system-ui;color:#162d45;margin:auto;padding:2em;max-width:980px}' +
    'h2{break-after:avoid}table{width:100%;border-collapse:collapse;table-layout:fixed}' +
    'td,th{padding:.45em;border-bottom:1px solid #ccd5dc;text-align:left;vertical-align:top;overflow-wrap:anywhere;white-space:pre-wrap}' +
    'tr{break-inside:avoid}tr>:first-child{width:6%}tr>:nth-child(2){width:25%}' +
    '@media print{body{font-size:10pt;padding:0}}</style><body><h1>' + escape(report.name) + '</h1>' + body + '</body></html>\n';
  return { 'report.json': JSON.stringify(report,null,2)+'\n', 'report.html':html, 'report.csv':csv.join('\r\n')+'\r\n' };
}

async function fulfill(args) {
  const options = Object.fromEntries(['service','tier','approved-order','input','output'].map(k=>[k,{type:'string',multiple:true}]));
  options['allow-public-source'] = {type:'boolean'};
  const {values} = parseArgs({args,options});
  const required = key => {
    if (values[key]?.length !== 1 || !values[key][0].trim()) throw new Error(usage);
    return values[key][0];
  };
  const id = required('service'), tier = required('tier'), order = required('approved-order');
  const input = required('input'), output = path.resolve(required('output'));
  const offer = offers.find(o=>o.id===id);
  const plan = ['entry','core','enterprise'].indexOf(tier);
  if (!offer || plan < 0 || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(order)) throw new Error(usage);
  const upstream = ['ai-readiness-index','vertical-data-mcp'].includes(id);
  if (upstream && !values['allow-public-source']) throw new Error('This engine needs a public feed. Confirm access with --allow-public-source.');
  if (await fs.lstat(output).catch(e=>{ if (e.code !== 'ENOENT') throw e; })) throw new Error('Choose a fresh output directory.');
  const stat = await fs.lstat(input);
  if (!stat.isFile() || stat.size > 32*1024*1024) throw new Error('Expected a regular JSON file up to 32 MiB.');
  const bytes = await fs.readFile(input);
  let payload;
  try { payload = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)); }
  catch { throw new Error('Invalid UTF-8 JSON input.'); }
  const result = await require('./'+offer.id).run(payload, {tier,preview:false});
  const generatedAt = new Date().toISOString();
  const files = render({name:offer.name,service:id,tier,order,generatedAt,listPriceUSD:offer.priceUSD[plan],
    billing:offer.billing,approval:'Operator-supplied reference. Payment and identity were not checked by this command.',result});
  const manifest = {service:id,tier,order,generatedAt,inputSha256:sha256(bytes),sha256:{}};
  await fs.mkdir(output,{mode:0o700});
  const write = (filename,content) => fs.writeFile(path.join(output,filename),content,{mode:0o600,flag:'wx'});
  for (const [name,content] of Object.entries(files)) {
    await write(name,content);
    manifest.sha256[name] = sha256(content);
  }
  // The manifest is the completion marker. Never overwrite or remove preexisting files.
  await write('manifest.json', JSON.stringify(manifest,null,2)+'\n');
}

if (require.main === module) {
  fulfill(process.argv.slice(2)).then(()=>process.stdout.write('Reports written. Verify manifest.json and review before delivery.\n'))
    .catch(error=>{ process.stderr.write(error.message+'\n'); process.exitCode = 1; });
}
module.exports = { fulfill, render };
