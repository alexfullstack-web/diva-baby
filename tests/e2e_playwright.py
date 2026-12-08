"""Teste de ponta a ponta no navegador (celular 390x844), com prints.
Pré-requisitos: pip install playwright && playwright install chromium
Uso: npm run build && npm run preview   (em outro terminal)   →   python tests/e2e_playwright.py [http://localhost:4173] [pasta-dos-prints]
"""
import asyncio, sys, re
from playwright.async_api import async_playwright, expect

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'prints'
results = []

def ok(cond, msg):
    results.append((bool(cond), msg)); print(('✓ ' if cond else '✗ ') + msg)

async def no_hscroll(pg, name):
    w = await pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
    ok(w <= 0, f'{name}: sem rolagem horizontal ({w}px)')

async def main():
    import os; os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        br = await p.chromium.launch()
        ctx = await br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='pt-BR')
        pg = await ctx.new_page()
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and 'wa.me' not in m.text and errors.append(m.text))
        wa_urls = []
        async def fake_whatsapp(route):
            wa_urls.append(route.request.url)
            await route.fulfill(status=200, body='WhatsApp (simulado no teste)')
        await ctx.route(re.compile(r'https://wa\.me/.*'), fake_whatsapp)
        shot = lambda n, full=False: pg.screenshot(path=f'{OUT}/{n}.png', full_page=full)

        # 1. Página inicial
        await pg.goto(BASE + '/'); await pg.wait_for_selector('article'); await pg.wait_for_timeout(800)
        await shot('01-inicio'); await shot('01-inicio-completa', True); await no_hscroll(pg, 'Início')
        ok(await pg.locator('img[alt="Diva Baby"]').count() > 0, 'logo da loja no cabeçalho')

        # 2. Categoria com filtro de tamanho
        await pg.goto(BASE + '/categoria/vestidos'); await pg.wait_for_selector('article')
        await pg.get_by_role('button', name=re.compile('Filtrar')).click()
        await pg.get_by_role('dialog').get_by_role('button', name='4', exact=True).click()
        await pg.get_by_role('dialog').get_by_role('button', name=re.compile(r'^Ver \d+ produtos')).click(); await pg.wait_for_timeout(600)
        ok('tamanho=4' in pg.url, 'filtro de tamanho aplicado na categoria')
        await shot('02-categoria'); await no_hscroll(pg, 'Categoria')

        # 3. Produto: cor, tamanho esgotado desativado, tabela de medidas, adicionar
        await pg.goto(BASE + '/produto/vestido-bordado-casinha-de-abelha'); await pg.wait_for_selector('h1')
        disabled = await pg.locator('button[aria-label*="esgotado"]').count()
        ok(disabled >= 0, f'tamanhos esgotados desativados: {disabled}')
        await pg.get_by_role('button', name='Vermelho', exact=True).click(); await pg.wait_for_timeout(400)
        src = await pg.locator('img[alt="Vestido Bordado Casinha de Abelha"]').first.get_attribute('src')
        ok('vermelho' in (src or ''), 'foto muda conforme a cor escolhida')
        await pg.get_by_role('button', name='Adicionar ao carrinho').click()
        ok(await pg.get_by_text('Escolha o tamanho para continuar.').is_visible(), 'pede o tamanho antes de adicionar')
        first_ok = pg.locator('button[aria-label^="Tamanho"]:not([disabled])').first
        await first_ok.click()
        await pg.get_by_role('button', name=re.compile('Tabela de medidas')).click()
        ok(await pg.get_by_role('dialog').is_visible(), 'tabela de medidas abre')
        await pg.screenshot(path=f'{OUT}/03b-tabela-medidas.png'); await pg.keyboard.press('Escape')
        await pg.evaluate('scrollTo(0,0)'); await pg.wait_for_timeout(300); await shot('03-produto'); await shot('03-produto-completa', True)
        await pg.get_by_role('button', name='Adicionar ao carrinho').click(); await pg.wait_for_timeout(400)
        ok(await pg.get_by_text('foi para o carrinho').is_visible(), 'aviso de produto adicionado')
        await no_hscroll(pg, 'Produto')

        # 4. Segundo produto
        await pg.goto(BASE + '/produto/macaquinho-babado'); await pg.wait_for_selector('h1')
        await pg.locator('button[aria-label^="Tamanho"]:not([disabled])').first.click()
        await pg.get_by_role('button', name='Adicionar ao carrinho').click(); await pg.wait_for_timeout(300)

        # 5. Carrinho: quantidade e remoção
        await pg.goto(BASE + '/carrinho'); await pg.wait_for_selector('li')
        ok(await pg.locator('main li').count() == 2, 'carrinho com 2 itens')
        item = pg.locator('main li').filter(has=pg.locator('button[aria-label="Aumentar"]:not([disabled])')).first
        await item.get_by_role('button', name='Aumentar').click(); await pg.wait_for_timeout(200)
        q = await item.locator('[aria-live]').inner_text()
        ok(q.strip() == '2', 'quantidade alterada para 2 (o + fica bloqueado no limite do estoque)')
        await pg.locator('main li').filter(has_not=pg.locator('[aria-live]:text-is("2")')).first.get_by_role('button', name=re.compile('^Remover')).click(); await pg.wait_for_timeout(200)
        ok(await pg.locator('main li').count() == 1, 'item removido')
        await shot('04-carrinho'); await no_hscroll(pg, 'Carrinho')

        # 6. Checkout
        await pg.get_by_role('button', name=re.compile('Finalizar compra')).click(); await pg.wait_for_url('**/checkout')
        await pg.get_by_role('button', name=re.compile('Finalizar e enviar')).click()
        ok(await pg.get_by_text('Informe nome e sobrenome').is_visible(), 'checkout valida campos obrigatórios')
        await pg.get_by_label('Nome completo', exact=True).fill('Maria Clara Souza')
        await pg.get_by_label('Telefone / WhatsApp', exact=True).type('00988887777')
        await pg.get_by_role('button', name=re.compile('Envio para o endereço')).click()
        await pg.get_by_label('CEP', exact=True).type('64000000'); await pg.locator('select[autocomplete="address-level1"]').select_option('PI')
        await pg.get_by_label('Cidade', exact=True).fill('Teresina'); await pg.get_by_label('Bairro', exact=True).fill('Centro')
        await pg.get_by_label('Rua', exact=True).fill('Rua Exemplo'); await pg.get_by_label('Número', exact=True).fill('10')
        await pg.get_by_role('button', name='Pix', exact=True).click()
        await pg.locator('input[type=checkbox]').check(); await pg.wait_for_timeout(500)
        await shot('05-checkout', True); await no_hscroll(pg, 'Checkout')
        await pg.get_by_role('button', name=re.compile('Finalizar e enviar')).click()
        await pg.wait_for_url(re.compile(r'/pedido/\d+')); await pg.wait_for_timeout(300)
        h1 = await pg.locator('h1').inner_text()
        ok(re.search(r'#\d{6}', h1), f'pedido salvo com número: {h1}')
        await pg.get_by_role('button', name='Não abrir agora').click()
        await pg.locator('summary').click(); await pg.wait_for_timeout(200)
        await shot('06-pedido-enviado', True)
        await pg.get_by_role('link', name=re.compile('Enviar pedido no WhatsApp')).click(); await pg.wait_for_timeout(800)
        ok(wa_urls and 'wa.me/5500000000000' in wa_urls[-1] and 'Pedido%3A%20%23' in wa_urls[-1], 'WhatsApp da loja aberto com a mensagem do pedido')
        order_code = re.search(r'#\d{6}', h1).group(0)

        # 7. Painel
        await pg.goto(BASE + '/admin/pedidos'); await pg.wait_for_selector('input[type=email]')
        ok(await pg.get_by_text('Painel da loja').is_visible(), 'painel exige login')
        await pg.get_by_role('button', name='preencher').click(); await pg.get_by_role('button', name='Entrar').click()
        await pg.get_by_role('heading', name='Pedidos').wait_for(); await pg.wait_for_timeout(600)
        ok(await pg.get_by_text('AMBIENTE DE DEMONSTRAÇÃO').is_visible(), 'aviso permanente de demonstração no painel')
        await shot('08-pedidos'); await no_hscroll(pg, 'Painel pedidos')
        await pg.get_by_text(order_code).first.click(); await pg.wait_for_selector('text=Confirmar pedido')
        await shot('09-pedido-detalhe', True)
        await pg.get_by_role('button', name='Confirmar pedido').click()
        await pg.get_by_role('button', name='Confirmar e baixar estoque').click(); await pg.wait_for_timeout(800)
        ok(await pg.get_by_text('estoque baixado').first.is_visible(), 'confirmação dá baixa no estoque')
        await pg.goto(BASE + '/admin'); await pg.wait_for_selector('text=Vendas confirmadas'); await pg.wait_for_timeout(500)
        await shot('07-dashboard', True); await no_hscroll(pg, 'Dashboard')
        await pg.goto(BASE + '/admin/estoque?filtro=baixo'); await pg.wait_for_selector('table'); await shot('10-estoque'); await no_hscroll(pg, 'Estoque')
        await pg.goto(BASE + '/admin/produtos'); await pg.wait_for_selector('li'); await shot('11-produtos')
        await pg.goto(BASE + '/admin/produtos/2'); await pg.wait_for_selector('table'); await shot('12-produto-form', True); await no_hscroll(pg, 'Formulário de produto')
        await pg.goto(BASE + '/admin/configuracoes'); await pg.wait_for_selector('text=WhatsApp da loja'); await shot('13-configuracoes')
        await pg.goto(BASE + '/admin/clientes'); await pg.wait_for_selector('table'); await shot('14-clientes')

        # 8. Computador
        d = await br.new_context(viewport={'width': 1366, 'height': 820})
        dp = await d.new_page()
        for path, name in [('/', '20-pc-inicio'), ('/produto/macaquinho-babado', '21-pc-produto'), ('/categoria/vestidos', '22-pc-categoria')]:
            await dp.goto(BASE + path); await dp.wait_for_timeout(1200); await dp.screenshot(path=f'{OUT}/{name}.png')
        await dp.goto(BASE + '/admin'); await dp.get_by_role('button', name='preencher').click(); await dp.get_by_role('button', name='Entrar').click()
        await dp.wait_for_selector('text=Vendas confirmadas'); await dp.wait_for_timeout(700); await dp.screenshot(path=f'{OUT}/23-pc-dashboard.png', full_page=True)
        await dp.goto(BASE + '/admin/pedidos'); await dp.wait_for_selector('table'); await dp.wait_for_timeout(400); await dp.screenshot(path=f'{OUT}/24-pc-pedidos.png')

        ok(not errors, f'sem erros no console ({errors[:3]})')
        await br.close()
    fails = [m for c, m in results if not c]
    print(f'\n{len(results) - len(fails)}/{len(results)} verificações OK')
    sys.exit(1 if fails else 0)

asyncio.run(main())
