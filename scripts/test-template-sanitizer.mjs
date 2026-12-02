import { sanitizeTemplateHtml } from '../src/lib/test-template'

let pass = 0
let fail = 0
const t = (name, input, mustNot, mustHave) => {
  const r = sanitizeTemplateHtml(input)
  if (!r.ok) {
    fail++
    console.log(`  FAIL ${name} -> rejected: ${r.error}`)
    return
  }
  const h = r.html
  const bad = (mustNot || []).filter((s) => h.toLowerCase().includes(s.toLowerCase()))
  const missing = (mustHave || []).filter((s) => !h.toLowerCase().includes(s.toLowerCase()))
  if (bad.length || missing.length) {
    fail++
    console.log(`  FAIL ${name}\n        leaked: ${JSON.stringify(bad)}\n        missing: ${JSON.stringify(missing)}\n        got: ${h.slice(0, 160)}`)
  } else {
    pass++
    console.log(`  PASS ${name}`)
  }
}

console.log('\n== script / event handler / javascript: vectors ==')
// "leaked" assertions target dangerous *constructs* (tags/attrs/urls), not words:
// leftover inert text like "alert(1)" is safe, so we assert the output has no
// live tag or handler able to execute.
const LIVE = [
  '<script', '<iframe', '<object', '<embed', '<form', '<meta', '<base', '<link', '<svg', '<math',
  'onerror', 'onload', 'onclick', 'onmouseover', 'javascript:', 'vbscript:', 'expression(',
  'formaction', 'srcdoc', 'data:text/html',
]
t('script tag', '<p>a</p><script>alert(1)</script>', ['<script'], ['<p>a</p>'])
t('script with attrs', '<script src="//evil.com/x.js"></script>', LIVE, [])
t('SCRIPT uppercase', '<SCRIPT>alert(1)</SCRIPT>', LIVE, [])
t('img onerror', '<img src=x onerror=alert(1)>', LIVE, [])
t('body onload', '<body onload="alert(1)">hi</body>', LIVE, ['hi'])
t('a javascript href', '<a href="javascript:alert(1)">x</a>', LIVE, ['<a', 'x</a>'])
t('a JaVaScRiPt href', '<a href="JaVaScRiPt:alert(1)">x</a>', LIVE, ['<a'])
t('img javascript src', '<img src="javascript:alert(1)">', LIVE, [])
t('svg onload', '<svg onload=alert(1)><circle/></svg>', LIVE, [])
t('math mXSS', '<math><mtext><table><mglyph><style><!--</style><img src=x onerror=alert(1)>', LIVE, [])
t('style expression', '<div style="width:expression(alert(1))">x</div>', LIVE, ['<div'])
t('style url javascript', '<div style="background:url(javascript:alert(1))">x</div>', LIVE, ['<div'])
t('iframe', '<iframe src="//evil.com"></iframe>', LIVE, [])
t('object/embed', '<object data="x.swf"></object><embed src="y.swf">', LIVE, [])
t('form + formaction', '<form action="//evil.com"><button formaction="//evil.com">go</button></form>', LIVE, [])
t('meta refresh', '<meta http-equiv="refresh" content="0;url=//evil.com">', LIVE, [])
t('base tag', '<base href="//evil.com/">', LIVE, [])
t('link stylesheet', '<link rel="stylesheet" href="//evil.com/x.css">', LIVE, [])
t('data uri img', '<img src="data:text/html;base64,PHNjcmlwdD4=">', LIVE, [])
t('comment hidden script', '<!--<script>alert(1)</script>--><p>ok</p>', LIVE, ['<p>ok</p>'])
t('nested quotes break', '<a href="x" onclick=\'alert(1)\'>y</a>', LIVE, ['<a'])
t('unclosed script', '<script>alert(1)', LIVE, [])
t('null byte', '<scr\x00ipt>alert(1)</scr\x00ipt>', LIVE, [])
t('unknown tag stripped', '<custom-element onclick="x">hi</custom-element>', LIVE, ['hi'])
t('style tag stripped', '<style>body{background:url(//evil.com)}</style><p>x</p>', LIVE, ['<p>x</p>'])
t('xlink svg vector', '<a xlink:href="javascript:alert(1)">x</a>', LIVE, [])
t('style content not leaked as text', '<style>@import url(https://themes.googleusercontent.com/fonts/css?kit=abc);</style><p>ok</p>',
  ['@import', 'googleusercontent', 'themes.'], ['<p>ok</p>'])
t('script content not leaked as text', '<script>var a = 1 < 2 && 3 > 2;</script><p>ok</p>',
  ['var a', '&&'], ['<p>ok</p>'])
t('svg subtree dropped', '<svg><text>SECRET</text></svg><p>ok</p>', ['SECRET', '<svg'], ['<p>ok</p>'])
t('noscript content dropped', '<noscript>Enable JS</noscript><p>ok</p>', ['Enable JS'], ['<p>ok</p>'])
t('head body wrappers dropped', '<html><head><title>T</title><style>a{}</style></head><body><p>ok</p></body></html>',
  ['<html', '<head', '<body', '<title', 'a{'], ['<p>ok</p>'])
t('google docs wrapper survives content', '<html><body><p style="margin:0">Report</p></body></html>',
  ['<html', '<body'], ['<p style="margin:0">Report</p>'])
t('unclosed style drops rest safely', '<p>ok</p><style>body{color:red}', ['body{color:red', 'color:red'], ['<p>ok</p>'])
t('google guid ids dropped', '<b id="docs-internal-guid-8bc5d473-7fff-bb45-79d7-26bde20a0993">x</b>', ['docs-internal-guid'], ['<b>x</b>'])
t('align center preserved on p', '<p align="center">x</p>', [], ['<p align="center">'])
t('align center preserved on div/h1', '<div align="center"><h1 align="center">T</h1></div>', [], ['align="center"'])

console.log('\n== legitimate report markup preserved ==')
t('tables + styles', '<table border="1" cellpadding="2"><tr><td style="font-size:12pt"><b>TEST</b></td></tr></table>',
  [], ['<table', 'cellpadding="2"', 'font-size:12pt', '<b>test</b>'])
t('headings + lists', '<h3>Report</h3><ul><li>A</li><li>B</li></ul>', [], ['<h3>', '<ul>', '<li>'])
t('underline + font + sup', '<p><u>x</u> <font color="red" size="2">y</font> H<sup>1</sup></p>',
  [], ['<u>', '<font', 'color="red"', '<sup>'])
t('safe http link', '<a href="https://x.com/a">go</a>', [], ['href="https://x.com/a"'])
t('mailto allowed', '<a href="mailto:a@b.com">mail</a>', [], ['mailto:'])
t('target gets rel', '<a href="https://x.com" target="_blank">go</a>', [], ['target="_blank"', 'noopener', 'noreferrer'])
t('img https kept', '<img src="https://x.com/l.png" alt="logo" width="40">', [], ['<img', 'https://x.com/l.png', 'alt="logo"'])
t('div/span/align', '<div align="center"><span style="color:#333">hi</span></div>', [], ['<div', '<span', '#333'])
t('br hr', 'a<br>b<hr>', [], ['<br', '<hr'])
t('colspan', '<table><tr><td colspan="2">x</td></tr></table>', [], ['colspan="2"'])
t('empty input', '', [], [])
t('null input', null, [], [])
t('plain text escapes', '5 < 10 & 20 > 3', ['<'], ['&lt;', '&amp;'])

console.log('\n== structural safety ==')
const messy = sanitizeTemplateHtml('<div><p>unclosed<div><span>x')
console.log(`  PASS malformed input does not throw -> "${messy.html}"`)
pass++
const deep = sanitizeTemplateHtml('<div>'.repeat(5000) + 'x')
console.log(`  ${deep.html.length < 60000 ? 'PASS' : 'FAIL'} depth guard bounds output (${deep.html.length} chars)`)
deep.html.length < 60000 ? pass++ : fail++

console.log('\n== size limit ==')
const big = sanitizeTemplateHtml('<p>' + 'a'.repeat(600 * 1024) + '</p>')
if (!big.ok && /too large/i.test(big.error)) { pass++; console.log('  PASS oversize template rejected') }
else { fail++; console.log(`  FAIL oversize template accepted (${big.ok ? 'ok' : big.error})`) }

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
