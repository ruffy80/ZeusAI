'use strict';
function fmtScore(v){if(v==null||v==='')return 'not measured yet';const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=100?Math.round(n)+'/100':'not measured yet';}

function badgeSvg(score) {
  const label = 'Business Score: ' + fmtScore(score && score.score_total) + ' | zeusai.pro';
  return '<?xml version="1.0" encoding="UTF-8"?>'
    + '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="48" viewBox="0 0 360 48">'
    + '<rect width="360" height="48" rx="8" fill="#0b0f17" stroke="#8eb6ff"/>'
    + '<text x="16" y="30" fill="#eaf0ff" font-family="ui-sans-serif,system-ui,sans-serif" font-size="16">'
    + label.replace(/[<>&]/g, '')
    + '</text></svg>';
}

function embedCode(base, slug) {
  const url = base + '/score/' + slug;
  return '<a href="' + url + '" target="_blank"><img src="' + url + '/badge.svg" alt="Business Score" /></a>';
}

module.exports = { badgeSvg, embedCode };
