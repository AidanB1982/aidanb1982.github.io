"""Isolated Chromium component checks; no build, account or backend requests."""
import os
import pathlib
from playwright.sync_api import sync_playwright

SRC = pathlib.Path(__file__).resolve().parents[1] / 'src'
HTML = '''<!doctype html><html><head><style>
body {background:#332211;color:#f5e4d3} .auth-loading__mark img {animation: breathe 2s infinite}
@keyframes breathe {from{opacity:.5}to{opacity:1}}
</style></head>
<body><main id="mount"></main><div class="auth-loading__mark"><img alt="Fixture illustration" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='30' height='30'%3E%3Crect width='30' height='30' fill='red'/%3E%3C/svg%3E"></div><button id="selected" aria-pressed="true">Selected</button><button id="ordinary">Ordinary</button></body></html>'''
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None,
                                proxy={'server':'http://127.0.0.1:9'},
                                args=['--disable-background-networking','--no-sandbox'])
    context = browser.new_context(service_workers='block')
    blocked=[]
    def route(r):
        blocked.append('denied'); r.abort()
    context.route('**/*',route)
    page=context.new_page()
    # No HTTP navigation. A mock Storage object lets us exercise the real
    # controller in Chromium even when the environment forbids navigation.
    page.set_content(HTML)
    page.evaluate("""() => {const records = new Map(); Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v)}})}""")
    controller=(SRC/'display-mode.js').read_text()
    page.add_style_tag(content=(SRC/'eink.css').read_text())
    page.add_script_tag(content=controller)
    page.evaluate("window.sgeulDisplay.mount(document.getElementById('mount'))")
    assert page.locator('html').get_attribute('data-sgeul-display')=='standard'
    assert page.locator('body').evaluate('(el)=>getComputedStyle(el).backgroundColor')=='rgb(51, 34, 17)'
    select=page.get_by_role('combobox',name='Display mode'); select.focus(); page.keyboard.press('ArrowDown')
    assert page.locator('html').get_attribute('data-sgeul-display')=='eink'
    assert page.locator('body').evaluate('(el)=>getComputedStyle(el).backgroundColor')=='rgb(255, 255, 255)'
    assert page.locator('img').evaluate('(el)=>getComputedStyle(el).animationName')=='none'
    assert page.locator('img').evaluate('(el)=>getComputedStyle(el).filter')=='none'
    assert page.locator('#selected').evaluate('(el)=>getComputedStyle(el).outlineWidth')=='2px'
    page.evaluate("document.getElementById('mount').replaceChildren()")
    page.add_script_tag(content=controller); assert page.locator('html').get_attribute('data-sgeul-display')=='eink'
    page.evaluate("window.sgeulDisplay.mount(document.getElementById('mount'))")
    page.get_by_role('combobox',name='Display mode').select_option('standard')
    assert page.locator('body').evaluate('(el)=>getComputedStyle(el).backgroundColor')=='rgb(51, 34, 17)'
    assert page.locator('img').evaluate('(el)=>getComputedStyle(el).animationName')=='breathe'
    page.evaluate("localStorage.setItem('sgeul-device-display-mode-v1','invalid')")
    page.add_script_tag(content=controller); assert page.locator('html').get_attribute('data-sgeul-display')=='standard'
    assert not blocked, 'Unexpected request was blocked'
    browser.close()
print('PASS isolated Chromium component: default, keyboard, mock-storage reinitialisation, contrast, static animation, image filter, selection and Standard restoration')
