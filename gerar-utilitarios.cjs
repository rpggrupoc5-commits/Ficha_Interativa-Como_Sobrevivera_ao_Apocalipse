// Gerador offline. Execute na raiz com Node, Playwright e uma cópia local
// do compilador Tailwind 3.4.17 já usado pela aplicação (argumento 1).
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const compiler = fs.readFileSync(process.argv[2]);
if (createHash('sha256').update(compiler).digest('hex') !== '176e894661aa9cdc9a5cba6c720044cbbf7b8bd80d1c9a142a7c24b1b6c50d15') {
    throw Error('Confira a versão do compilador antes de gerar a folha.');
}
const classes = new Set();
for (const file of fs.readdirSync('.').filter(f => f === 'index.html' || f.endsWith('.js')).sort()) {
    const src = fs.readFileSync(file,'utf8');
    for (const [,value] of src.matchAll(/\bclass\s*=\s*["']([^"']{1,1000})["']/g)) {
        for (const token of value.split(/\s+/)) if (token) classes.add(token);
    }
    // Inclui classe individual em classList, className e alternativas de templates.
    if (file.endsWith('.js')) {
        for (const [token] of src.matchAll(/[!a-zA-Z0-9_-][\w.:%/#\[\]!-]{0,110}/g)) {
            if (token.includes('-') || token.includes(':') || /^(hidden|flex|inline|grid|block|fixed|absolute|relative|sticky|italic|underline|truncate|invisible|visible|static|table|contents|uppercase|lowercase|capitalize|container|transform|resize|transition|border|rounded|shadow)$/.test(token)) classes.add(token);
        }
    }
}
(async () => {
    const browser = await chromium.launch({channel:'chrome'});
    try {
        const page = await browser.newPage();
        await page.route('**/*', r => r.abort());
        await page.setContent('<!doctype html><html><head></head><body></body></html>');
        await page.evaluate(tokens => document.body.className=tokens.join(' '), [...classes].sort());
        page.on('pageerror',e=>console.error(e.message.slice(0,200)));
        await page.addScriptTag({content:compiler.toString()});
        await page.evaluate(()=>document.body.classList.add('force-refresh'));
        await page.waitForFunction(()=>document.head.querySelector('style')?.textContent.includes('.hidden'),null,{timeout:15000});
        const css = await page.locator('head style').last().textContent();
        fs.writeFileSync('utilitarios.css', css+'\n');
        console.log(classes.size,css.length);
    } finally { await browser.close(); }
})();
