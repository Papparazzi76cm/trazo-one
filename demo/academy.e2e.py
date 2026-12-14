"""Run against the static demo (or Vercel): python demo/academy.e2e.py ORIGIN."""
import os
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
origin=sys.argv[1]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'), args=['--no-sandbox'])
    for width in [393, 1366]:
        ctx=browser.new_context(viewport={'width':width,'height':850}, accept_downloads=True,reduced_motion='reduce')
        page=ctx.new_page()
        errors=[]; extern=[]
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.on('request',lambda r: extern.append(r.url) if not r.url.startswith(origin) else None)
        page.goto(origin+'/academy/index.html')
        expect(page.get_by_role('heading',name='Aprende ONE haciendo.')).to_be_visible()
        expect(page.locator('.tile')).to_have_count(18)
        page.locator('#search').fill('acm')
        expect(page.locator('.tile')).to_have_count(1)
        page.locator('#search').clear()
        for lesson in ['perfil','cartera','pdf','landing','acm','hoy','foto','ecard','importar','clientes','expediente','difusion','informe','cierre','marketing','video','campana','conexiones']:
            print(width,lesson,flush=True)
            tile=page.locator(f'[data-id="{lesson}"]')
            if not tile.count(): raise AssertionError(lesson)
            tile.click()
            if lesson=='cartera':
                page.locator('#submit').click()
                page.get_by_label('Título').fill('Casa de práctica!')
                page.locator('#submit').click()
                page.get_by_text('Jardín (muestra)').click()
            if lesson=='pdf':
                page.get_by_label('Mostrar precio').select_option('No')
                page.locator('#submit').click()
                expect(page.locator('.example')).not_to_contain_text('₲')
            if lesson=='acm':
                page.locator('#submit').click()
                expect(page.locator('.example')).to_contain_text('₲949.500.000')
            if lesson=='foto':
                page.locator('#submit').click()
                page.get_by_label('Tipo de estancia').select_option('Terraza')
                page.locator('#submit').click()
                page.locator('#slide').focus()
                page.keyboard.press('ArrowLeft')
                assert page.locator('#after').evaluate('(x)=>x.style.clipPath').find('21%')>=0
            if lesson=='importar':
                page.locator('#submit').click()
                page.get_by_label('URLs de práctica').fill('not-a-url')
                page.locator('#submit').click()
                expect(page.locator('#error')).to_be_visible()
                page.get_by_label('URLs de práctica').fill('https://portal.example.invalid/a\nhttps://portal.example.invalid/a')
                page.locator('#submit').click()
                expect(page.locator('.example')).to_contain_text('1 duplicado')
            if lesson=='informe':
                page.get_by_label('Hasta').fill('2026-01-01')
                page.locator('#submit').click()
                expect(page.locator('#error')).to_be_visible()
                page.get_by_label('Hasta').fill('2027-01-08')
            while page.locator('#submit').count():
                b=page.locator('#submit')
                if 'Descargar' in b.inner_text():
                    with page.expect_download() as downloaded: b.click()
                    dl=downloaded.value
                    with tempfile.TemporaryDirectory() as d:
                        path=Path(d)/dl.suggested_filename
                        dl.save_as(path)
                        assert path.read_bytes().startswith(b'%PDF' if dl.suggested_filename.endswith('.pdf') else b'<svg')
                else: b.click()
            expect(page.get_by_role('status')).to_contain_text('Ejercicio completado')
            if lesson=='landing':
                page.get_by_role('link',name='Abrir escaparate de muestra').click()
                expect(page.locator('#preview')).to_be_visible()
                expect(page.locator('#preview')).to_contain_text('Escaparate de muestra')
                page.locator('#preview a').click()
            else: page.locator('#done-back').click()
        expect(page.locator('#progress-text')).to_have_text('18 de 18 ejercicios completados')
        page.reload()
        expect(page.locator('#progress-text')).to_have_text('18 de 18 ejercicios completados')
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        assert not errors, errors
        assert not extern, extern
        page.on('dialog',lambda dialog:dialog.accept())
        page.locator('#reset').click()
        expect(page.locator('#progress-text')).to_have_text('0 de 18 ejercicios completados')
        ctx.close()
        print(f'{width}px: 18 lessons, validation, downloads, persistent progress, reset, no external traffic')
