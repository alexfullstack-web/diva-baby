# Diva Baby — Demonstração da loja virtual + painel

Demonstração comercial para a **Diva Baby** (moda infantil, enxoval & kids — Floriano-PI).
**Não tem backend nem banco de dados:** é um site estático. A "API" é **simulada dentro do navegador** (`src/mock/`) e os dados ficam salvos no próprio navegador de quem abre.

Tudo funciona de verdade na tela: escolher tamanho e cor, carrinho, checkout, número do pedido, mensagem pronta no WhatsApp, painel com pedidos, baixa e devolução de estoque, clientes, configurações e banners.

> ⚠️ **Somente para demonstração.** Produtos, preços, estoques, clientes e pedidos são **fictícios**. O login do painel é **simulado** (não é seguro para uso real). Cada pessoa/navegador tem a sua própria cópia dos dados — um pedido feito no celular da cliente **não** aparece no painel aberto em outro aparelho. Para vender de verdade é preciso ligar um backend (ver o fim deste arquivo).

---

## Tecnologias

React 19 + JavaScript · Vite · React Router · Tailwind CSS 4 · Lucide React · Axios · Zod (validação) · fontes Quicksand e Nunito empacotadas.

A API simulada é um **adapter do Axios** (`src/mock/adapter.js`): as telas chamam `/api/...` normalmente, e o adapter responde no próprio navegador, com um pequeno atraso para parecer rede.

## Como rodar

Requisito: **Node.js 20.19+**.

```bash
npm install
npm run dev
```

- Loja: http://localhost:5173
- Painel: http://localhost:5173/admin
- No celular (mesma rede Wi-Fi): `http://IP-DO-SEU-PC:5173`

Versão final (como fica publicada): `npm run build && npm run preview` → http://localhost:4173

## Credenciais de demonstração

| | |
|---|---|
| E-mail | `demo@divababy.local` |
| Senha | `Demo@2026` |

(A tela de login tem um botão **preencher**.)

## Restaurar os dados

Painel → **Configurações → Estoque e LGPD → Restaurar demonstração**. Volta produtos, pedidos, clientes e configurações ao estado inicial. Faça isso antes de cada apresentação.

## Como alterar o WhatsApp

Painel → **Configurações → Loja → WhatsApp da loja** → `55` + DDD + número → **Salvar**.
O número fictício padrão (`5500000000000`) fica em `src/mock/defaults.js` — troque lá para que **todo mundo** que abrir a demo já veja o número certo.

> Para apresentar, coloque **o seu** número: com o número fictício o WhatsApp mostra "número inválido". A tela de "Pedido registrado" mostra a mensagem de qualquer forma.

## Como mudar os produtos da demonstração

- **Na tela:** Painel → Produtos → editar / novo / excluir. Fica salvo só naquele navegador.
- **Para todo mundo:** edite as listas `PRODUCTS`, `CATEGORIES` e `BANNERS` em `src/mock/db.js`, rode `npm run build` e publique de novo. Quem já abriu a demo antes precisa tocar em **Restaurar demonstração** para ver a nova versão.

## Fotos

- As fotos dos 4 produtos com imagem e o logo foram fornecidos pela loja/fornecedor e estão em `public/images/produtos/` e `public/brand/` (WebP, 4:5, versão grande e miniatura).
- Produtos sem foto mostram uma ilustração própria na cor da peça.
- Fotos enviadas pelo painel são reduzidas e ficam **guardadas no navegador** (cabem poucas). Para fotos definitivas, coloque os arquivos em `public/images/produtos/` e referencie em `src/mock/db.js`.

## Como publicar (grátis, sem servidor)

**Netlify Drop (mais rápido):**
1. `npm run build`
2. Abra https://app.netlify.com/drop e arraste a pasta **`dist`**.
3. Em *Site configuration → Change site name*, escolha algo como `divababy-demo` → `https://divababy-demo.netlify.app`.
(O arquivo `public/_redirects` já faz as páginas internas funcionarem.)

**Vercel:** importe o repositório; o `vercel.json` já está pronto (build `vite build`, saída `dist`).

**Prévia no Instagram/WhatsApp:** depois de ter o link, troque em `index.html` o `og:image` para o endereço completo (ex.: `https://divababy-demo.netlify.app/og-image.png`) e publique de novo.

**Domínio próprio:** no Netlify/Vercel → *Domains* → adicione `divababy.com.br` e crie no Registro.br os registros DNS que eles indicarem. O HTTPS é automático.

## Testes

```bash
npm test                         # 21 testes da API simulada (regras de pedidos, estoque, login, LGPD...)
npm run build && npm run preview # em outro terminal, para o teste no navegador:
pip install playwright && playwright install chromium
python tests/e2e_playwright.py http://localhost:4173 prints
```

Última execução: **21/21** e **26/26** — escolher tamanho e cor, tamanho esgotado desativado, carrinho (quantidade e remoção), checkout com validação, número do pedido, abertura do WhatsApp, login e proteção do painel, confirmação com baixa de estoque, sem rolagem horizontal no celular e sem erros no console.

## Estrutura

```
src/
  mock/              API SIMULADA (sem backend)
    adapter.js       adapter do Axios
    handlers.js      rotas: loja, login, painel (mesmas regras de um backend real)
    db.js            "banco" no navegador + dados de demonstração
    schemas.js       validação (Zod)
    defaults.js      configurações padrão (WhatsApp fictício, cores, textos)
    integrations.js  frete (a combinar / tabela) e CEP — preparados, desligados
  services/api.js    Axios + chamadas usadas pelas telas
  hooks/useStore.jsx configurações, carrinho, favoritos, avisos
  components/        botões, modais, skeleton, badges, cabeçalho, cards
  pages/store/       Início, Categoria/Busca, Produto, Carrinho, Checkout, Pedido, Favoritos, Meus pedidos, páginas de texto, Contato
  admin/             Login, Dashboard, Produtos, Pedidos, Estoque, Clientes, Configurações, Registro de atividades
public/              logo, fotos (WebP), imagem de compartilhamento, _redirects
tests/               mock.test.js, e2e_playwright.py
```

## Roteiro da apresentação (5 etapas)

> Antes: **Restaurar demonstração**, colocar **o seu WhatsApp** em Configurações e abrir a loja no celular. Use **o mesmo aparelho/navegador** para a compra e para o painel (os dados ficam no navegador).

1. **Apresentar a loja** — logo e cores da Diva Baby, banners, as 5 categorias "como nos destaques do Instagram", Novidades, Mais vendidos e Promoções.
2. **Simular uma compra** — Vestidos → filtrar tamanho → **Vestido Bordado Casinha de Abelha** → trocar para **Vermelho** (as fotos mudam), tamanho esgotado riscado, **tabela de medidas**, adicionar ao carrinho e mudar a quantidade.
3. **Finalizar o pedido** — nome, telefone, Envio ou Retirar na loja, Pix → o **WhatsApp abre com o pedido pronto** (número, produtos, tamanhos, cores, quantidades, entrega, pagamento, cliente).
4. **Mostrar o pedido recebido** — no painel (`/admin`), o pedido aparece como **Novo** no Dashboard e em Pedidos; mostrar detalhes, **Chamar no WhatsApp** e **Imprimir**.
5. **Gerenciar estoque e status** — **Confirmar pedido** → o **estoque baixa sozinho** (Estoque → Movimentações); avançar para Separando/Enviado; mostrar o alerta de **estoque baixo**, um **ajuste manual** e, se quiser, cancelar para ver o estoque **voltar**.

## Checklist para virar loja de verdade

- [ ] **Backend real**: login seguro, banco (Supabase/PostgreSQL) e pedidos centralizados — a versão completa com servidor (Express + PostgreSQL) já existe e usa as **mesmas rotas**; basta remover o `adapter` em `src/services/api.js` e apontar para ela
- [ ] **Logotipo** em boa resolução
- [ ] **Fotografias** oficiais de todos os produtos e banners
- [ ] **Produtos, preços e estoque** reais
- [ ] **WhatsApp** real da loja, endereço completo e horário
- [ ] **Domínio** (ex.: divababy.com.br)
- [ ] **Pagamentos** (manter combinado pelo WhatsApp ou ativar Mercado Pago)
- [ ] **Frete** (a combinar, tabela por região ou Melhor Envio/Correios)
- [ ] **Políticas comerciais** (trocas, entregas, privacidade) revisadas pela dona
- [ ] Tabela de medidas real (`src/lib/sizeCharts.js`)
