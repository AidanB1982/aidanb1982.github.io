"""Offline DOM/CSS component check. Does not execute an EPUB engine or auth."""
import json
import os
from pathlib import Path
import re
import subprocess
from playwright.sync_api import sync_playwright

app = Path(__file__).resolve().parents[1]
repo = app.parents[1]
# Read the actual Android transform and exact margin values, not a second implementation.
code = """import fs from 'node:fs';import {integrateTypographyHtml} from './scripts/typography-integration.mjs';import {marginValues} from './src/typography.js';console.log(JSON.stringify({html:integrateTypographyHtml(fs.readFileSync('../../pages/bp-reading.html','utf8')),marginValues}));"""
fixture = json.loads(subprocess.check_output(['node','--input-type=module','-e',code],cwd=app,text=True))
html = re.sub(r'<script\b[^>]*>[\s\S]*?</script>', '', fixture['html'], flags=re.I)
html = re.sub(r'<link\b[^>]*>', '', html, flags=re.I)
# Prevent any external resource from being resolved, including CSS background URLs.
styles = '\n'.join((repo/'css/BP-Reading.css').read_text() if name=='shared' else (app/'src'/name).read_text() for name in ['shared','sgeul.css','eink.css'])
styles = re.sub(r'url\([^)]*\)', 'none', styles, flags=re.I)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None,proxy={'server':'http://127.0.0.1:9'},args=['--disable-background-networking','--disable-component-update','--no-sandbox'])
    context=browser.new_context(service_workers='block',viewport={'width':390,'height':844})
    blocked=[]
    def deny(route):
        blocked.append('denied'); route.abort()
    context.route('**/*',deny)
    page=context.new_page(); page.set_content(html); page.add_style_tag(content=styles)
    page.evaluate("""() => {document.body.classList.add('sgeul-reader-page');document.getElementById('reader').hidden=false;document.getElementById('reader-access').hidden=true;document.getElementById('reader-loading').hidden=true;document.getElementById('epub-viewer').hidden=false;document.querySelector('.reading-column').style.maxWidth='760px';document.documentElement.dataset.sgeulDisplay='standard';}""")
    def width(value,cap='760px'):
        return page.evaluate("""({value,cap})=>{document.getElementById('reading-surface').style.setProperty('--sgeul-page-margin',value);document.querySelector('.reading-column').style.maxWidth=cap;return document.getElementById('epub-viewer').getBoundingClientRect().width;}""",{'value':value,'cap':cap})
    for mode in ['standard','eink']:
        page.evaluate('(mode)=>document.documentElement.dataset.sgeulDisplay=mode',mode)
        for viewport in [{'width':320,'height':640},{'width':390,'height':844},{'width':844,'height':390}]:
            page.set_viewport_size(viewport)
            values=[width(fixture['marginValues'][m]) for m in ['narrow','comfortable','wide']]
            assert values[0]>values[1]>values[2],(mode,viewport,values)
            assert values[2]>=180,(mode,viewport,values)
        page.set_viewport_size({'width':1100,'height':800})
        assert width(fixture['marginValues']['wide'],'620px')==620
        assert width(fixture['marginValues']['wide'],'920px')>620
    page.set_viewport_size({'width':390,'height':844})
    page.evaluate("document.getElementById('panel-appearance').hidden=false;document.getElementById('reader-panel').showModal()")
    select=page.get_by_role('combobox',name='Page margins'); assert select.count()==1
    select.focus(); page.keyboard.press('ArrowUp'); assert select.input_value()=='narrow'
    assert select.bounding_box()['height']>=48
    reset=page.get_by_role('button',name='Reset typography and margins'); assert reset.bounding_box()['height']>=48
    assert not blocked
    browser.close()
print('PASS WP003 isolated Chromium component: actual Android geometry, viewport bounds, width cap, both modes, labels and keyboard/touch target sizing; no EPUB runtime')
