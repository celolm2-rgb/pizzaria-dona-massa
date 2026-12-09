// Regua de paridade E-6 -- Checkout "Finalizar pedido com CPF na nota" (testador, 2026-10-02; T10).
// Fonte: docs/superpowers/specs/2026-10-02-checkout-cpf-design.md, "## Inventario de paridade".
// Os .dc.html nao renderizam (faltam support.js/_ds_bundle.js, D6): o lado MOCKUP e a tabela MOCK abaixo,
// medida pelo harness do especificador (markup/estilos literais dos mockups sobre tokens.css, 1280x720) e
// citada no inventario. Seletor PAREADO: cada nome `m` do harness tem o seu localizador no app (localizar()).
// Uso (na raiz do projeto):  node tests/paridade/checkout.paridade.mjs
//   env PARIDADE_PORT (padrao 3100, strictPort) | env PARIDADE_OUT=<dir> salva prints CI/K-V/K-P/K-E/K-$/K-C/I
// Saida: 0 = nenhuma divergencia em linha `implementa`; 1 = divergencia (ou CPF/tel no console); 2 = erro.
// Linhas "nao verificado: hint" (inventario 68-71) e medidas "derivado" sao relatadas, sem reprovar.
// LGPD: so dados ficticios da spec (CPF de teste 123.456.789-09); o relatorio mascara qualquer CPF/telefone.
// -- Feature 3 (pagamento com Stripe Checkout hospedado; testador, 2026-11-27; Task T / T11) --
// Fonte adicional: docs/superpowers/specs/2026-11-27-pagamento-stripe-design.md, "## Inventario de paridade"
// (linhas 1-13, aqui "F3-n"; "T.5" = nota do revisor-spec sobre o hover do ui/Button com disabled nativo).
// O Vite da regua sobe em mode 'e2e': o .env NAO e lido e o gateway e o duble (tests/e2e/apoio/gatewayDuble.ts).
// A regua NUNCA cria sessao real nem navega para o Stripe: checkout.stripe.com e respondido pela propria regua
// e qualquer outra requisicao a *.stripe.com e abortada e reprova. O K-C e alcancado pelo fluxo simulado
// (pagina dublada -> webhook assinado com o segredo ficticio de tests/apoio/assinarWebhook.ts -> success_url).
// Estados novos NAO tem mockup (PG-3, PG-5, PG-6): confere-se copy literal aprovada, tokens e componentes ui.
// env PARIDADE_DETALHE=1 lista cada medida da Feature 3 (valor do app x esperado).
import path from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const PORT = Number(process.env.PARIDADE_PORT || 3100)
const OUT = process.env.PARIDADE_OUT || ''
const TOL = 0.6
const RX_CPF = /\d{3}\.?\d{3}\.?\d{3}-?\d{2}/
const RX_CPF_G = /\d{3}\.?\d{3}\.?\d{3}-?\d{2}/g
const C = {
  primary: 'rgb(166, 43, 31)', primaryHover: 'rgb(140, 35, 24)', danger: 'rgb(192, 57, 43)',
  soft: 'rgb(227, 208, 175)', strong: 'rgb(160, 141, 126)', title: 'rgb(46, 33, 27)', body: 'rgb(74, 58, 48)',
  muted: 'rgb(107, 90, 78)', card: 'rgb(255, 253, 248)', inset: 'rgb(239, 225, 200)', onPrimary: 'rgb(251, 246, 235)',
  manj700: 'rgb(51, 88, 43)', successBg: 'rgb(222, 234, 216)', molho100: 'rgb(246, 220, 215)', page: 'rgb(246, 237, 220)',
}
const FOCUS_RING = 'rgb(246, 220, 215) 0px 0px 0px 3px, rgb(192, 57, 43) 0px 0px 0px 5px'

const results = []
function chk(linha, estado, desc, actual, expected, tipo = 'implementa') {
  let ok
  if (typeof expected === 'number') ok = Math.abs(parseFloat(actual) - expected) <= TOL
  else if (expected instanceof RegExp) ok = expected.test(String(actual))
  else if (typeof expected === 'function') ok = !!expected(actual)
  else ok = String(actual) === String(expected)
  const exp = typeof expected === 'function' ? expected.toString().replace(/\s+/g, ' ') : String(expected)
  results.push({ linha, estado, desc, actual: String(actual), expected: exp, tipo, ok })
}
const esconde = (s) => String(s).replace(RX_CPF_G, '***CPF/tel***')

// Mockup medido pelo harness do especificador (2026-10-02; spec "Metodo de medicao"), copiado literal.
// [m, x, y, w, h, fonte, font-size, line-height, peso, cor, fundo, borda-topo, sombra]
const MOCK = {
  'K-V': [
    ["wrap",0,0,1280,720,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(246, 237, 220)","0px rgb(74, 58, 48)","none"],
    ["header",0,0,1280,81.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(166, 43, 31)","0px rgb(74, 58, 48)","none"],
    ["header-in",40,24,1200,33.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["wordmark",40,24,296.8,33.6,"\"Young Serif\"","28px","33.6px","400","rgb(251, 246, 235)","rgba(0, 0, 0, 0)","0px rgb(251, 246, 235)","none"],
    ["tagline",929.5,35,310.5,21,"Karla","14px","21px","400","rgb(246, 220, 215)","rgba(0, 0, 0, 0)","0px rgb(246, 220, 215)","none"],
    ["main",40,81.6,1200,463.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["voltar-wrap",72,105.6,1136,34,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["voltar",72,105.6,169,34,"Karla","14px","14px","700","rgb(166, 43, 31)","rgba(0, 0, 0, 0)","0px rgb(166, 43, 31)","rgb(166, 43, 31) 0px 0px 0px 2px inset"],
    ["grid",72,159.6,1136,345.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["form-card",72,159.6,784,340.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(227, 208, 175)","rgba(46, 33, 27, 0.06) 0px 1px 2px 0px, rgba(46, 33, 27, 0.08) 0px 4px 12px 0px"],
    ["titulo",105,192.6,718,33.6,"\"Young Serif\"","28px","33.6px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["form-grid",105,250.2,718,217,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-nome",105,250.2,347,77,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-nome-label",105,250.2,347,21,"Karla","14px","21px","700","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["in-nome-field",105,277.2,347,50,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(227, 208, 175)","none"],
    ["in-telefone",476,250.2,347,101,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-telefone-label",476,250.2,347,21,"Karla","14px","21px","700","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["in-telefone-field",476,277.2,347,50,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(227, 208, 175)","none"],
    ["in-telefone-help",476,333.2,347,18,"Karla","12px","18px","400","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["cb-cell",105,371.2,718,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb",105,371.2,718,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb-row",105,371.2,718,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb-box",105,372.2,22,22,"Karla","14px","14px","700","rgb(251, 246, 235)","rgb(255, 253, 248)","1px rgb(160, 141, 126)","none"],
    ["cb-label",137,371.2,133,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["confirmar-wrap",105,423.2,718,44,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["confirmar",105,423.2,718,44,"Karla","16px","16px","700","rgb(251, 246, 235)","rgb(166, 43, 31)","0px rgb(251, 246, 235)","none"],
    ["aside",888,159.6,320,345.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aside-card",888,159.6,320,345.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(227, 208, 175)","rgba(46, 33, 27, 0.06) 0px 1px 2px 0px, rgba(46, 33, 27, 0.08) 0px 4px 12px 0px"],
    ["aside-col",913,184.6,270,295.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aside-head",913,184.6,270,25,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aside-titulo",913,184.6,107.8,24,"\"Young Serif\"","20px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["alterar",1088.6,188.6,94.4,21,"Karla","14px","21px","700","rgb(166, 43, 31)","rgba(0, 0, 0, 0)","0px rgb(166, 43, 31)","none"],
    ["aside-itens",913,229.6,270,126,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aitem0",913,229.6,270,57,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aitem0-nome",913,229.6,188.3,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["aitem0-sub",913,255.6,188.3,18,"Karla","12px","18px","400","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["aitem0-total",1113.3,229.6,69.7,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["aitem1",913,298.6,270,57,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aitem1-nome",913,298.6,186.6,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["aitem1-sub",913,324.6,186.6,18,"Karla","12px","18px","400","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["aitem1-total",1111.6,298.6,71.4,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["aside-valores",913,375.6,270,104.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["subtotal",913,375.6,270,21,"Karla","14px","21px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["entrega",913,404.6,270,21,"Karla","14px","21px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["entrega-val",1142.3,404.6,40.7,21,"Karla","14px","21px","700","rgb(51, 88, 43)","rgba(0, 0, 0, 0)","0px rgb(51, 88, 43)","none"],
    ["atotal",913,433.6,270,46.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","1px rgb(227, 208, 175)","none"],
    ["atotal-rot",913,457.6,43.7,21,"Karla","14px","21px","700","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["atotal-val",1049,446.6,134,33.6,"\"Young Serif\"","28px","33.6px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
  ],
  'K-P': [
    ["wrap",0,0,1280,720,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(246, 237, 220)","0px rgb(74, 58, 48)","none"],
    ["header",0,0,1280,81.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(166, 43, 31)","0px rgb(74, 58, 48)","none"],
    ["header-in",40,24,1200,33.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["wordmark",40,24,296.8,33.6,"\"Young Serif\"","28px","33.6px","400","rgb(251, 246, 235)","rgba(0, 0, 0, 0)","0px rgb(251, 246, 235)","none"],
    ["tagline",929.5,35,310.5,21,"Karla","14px","21px","400","rgb(246, 220, 215)","rgba(0, 0, 0, 0)","0px rgb(246, 220, 215)","none"],
    ["main",40,81.6,1200,579.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["voltar-wrap",72,105.6,1136,34,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["voltar",72,105.6,169,34,"Karla","14px","14px","700","rgb(166, 43, 31)","rgba(0, 0, 0, 0)","0px rgb(166, 43, 31)","rgb(166, 43, 31) 0px 0px 0px 2px inset"],
    ["grid",72,159.6,1136,461.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["form-card",72,159.6,784,461.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(227, 208, 175)","rgba(46, 33, 27, 0.06) 0px 1px 2px 0px, rgba(46, 33, 27, 0.08) 0px 4px 12px 0px"],
    ["titulo",105,192.6,718,33.6,"\"Young Serif\"","28px","33.6px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["form-grid",105,250.2,718,338,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-nome",105,250.2,347,77,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-nome-label",105,250.2,347,21,"Karla","14px","21px","700","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["in-nome-field",105,277.2,347,50,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(227, 208, 175)","none"],
    ["in-telefone",476,250.2,347,101,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-telefone-label",476,250.2,347,21,"Karla","14px","21px","700","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["in-telefone-field",476,277.2,347,50,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(227, 208, 175)","none"],
    ["in-telefone-help",476,333.2,347,18,"Karla","12px","18px","400","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["cb-cell",105,371.2,718,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb",105,371.2,718,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb-row",105,371.2,718,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb-box",105,372.2,22,22,"Karla","14px","14px","700","rgb(251, 246, 235)","rgb(166, 43, 31)","1px rgb(166, 43, 31)","none"],
    ["cb-label",137,371.2,133,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-cpf",105,415.2,347,101,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-cpf-label",105,415.2,347,21,"Karla","14px","21px","700","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["in-cpf-field",105,442.2,347,50,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(227, 208, 175)","none"],
    ["in-cpf-help",105,498.2,347,18,"Karla","12px","18px","400","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["confirmar-wrap",105,544.2,718,44,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["confirmar",105,544.2,718,44,"Karla","16px","16px","700","rgb(251, 246, 235)","rgb(166, 43, 31)","0px rgb(251, 246, 235)","none"],
    ["aside",888,159.6,320,345.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aside-card",888,159.6,320,345.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(227, 208, 175)","rgba(46, 33, 27, 0.06) 0px 1px 2px 0px, rgba(46, 33, 27, 0.08) 0px 4px 12px 0px"],
    ["aside-col",913,184.6,270,295.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aside-head",913,184.6,270,25,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aside-titulo",913,184.6,107.8,24,"\"Young Serif\"","20px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["alterar",1088.6,188.6,94.4,21,"Karla","14px","21px","700","rgb(166, 43, 31)","rgba(0, 0, 0, 0)","0px rgb(166, 43, 31)","none"],
    ["aside-itens",913,229.6,270,126,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aitem0",913,229.6,270,57,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aitem0-nome",913,229.6,188.3,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["aitem0-sub",913,255.6,188.3,18,"Karla","12px","18px","400","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["aitem0-total",1113.3,229.6,69.7,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["aitem1",913,298.6,270,57,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aitem1-nome",913,298.6,186.6,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["aitem1-sub",913,324.6,186.6,18,"Karla","12px","18px","400","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["aitem1-total",1111.6,298.6,71.4,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["aside-valores",913,375.6,270,104.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["subtotal",913,375.6,270,21,"Karla","14px","21px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["entrega",913,404.6,270,21,"Karla","14px","21px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["entrega-val",1142.3,404.6,40.7,21,"Karla","14px","21px","700","rgb(51, 88, 43)","rgba(0, 0, 0, 0)","0px rgb(51, 88, 43)","none"],
    ["atotal",913,433.6,270,46.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","1px rgb(227, 208, 175)","none"],
    ["atotal-rot",913,457.6,43.7,21,"Karla","14px","21px","700","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["atotal-val",1049,446.6,134,33.6,"\"Young Serif\"","28px","33.6px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
  ],
  'K-E': [
    ["wrap",0,0,1280,720,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(246, 237, 220)","0px rgb(74, 58, 48)","none"],
    ["header",0,0,1280,81.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(166, 43, 31)","0px rgb(74, 58, 48)","none"],
    ["header-in",40,24,1200,33.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["wordmark",40,24,296.8,33.6,"\"Young Serif\"","28px","33.6px","400","rgb(251, 246, 235)","rgba(0, 0, 0, 0)","0px rgb(251, 246, 235)","none"],
    ["tagline",929.5,35,310.5,21,"Karla","14px","21px","400","rgb(246, 220, 215)","rgba(0, 0, 0, 0)","0px rgb(246, 220, 215)","none"],
    ["main",40,81.6,1200,579.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["voltar-wrap",72,105.6,1136,34,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["voltar",72,105.6,169,34,"Karla","14px","14px","700","rgb(166, 43, 31)","rgba(0, 0, 0, 0)","0px rgb(166, 43, 31)","rgb(166, 43, 31) 0px 0px 0px 2px inset"],
    ["grid",72,159.6,1136,461.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["form-card",72,159.6,784,461.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(227, 208, 175)","rgba(46, 33, 27, 0.06) 0px 1px 2px 0px, rgba(46, 33, 27, 0.08) 0px 4px 12px 0px"],
    ["titulo",105,192.6,718,33.6,"\"Young Serif\"","28px","33.6px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["form-grid",105,250.2,718,338,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-nome",105,250.2,347,101,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-nome-label",105,250.2,347,21,"Karla","14px","21px","700","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["in-nome-field",105,277.2,347,50,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(192, 57, 43)","none"],
    ["in-nome-erro",105,333.2,347,18,"Karla","12px","18px","700","rgb(192, 57, 43)","rgba(0, 0, 0, 0)","0px rgb(192, 57, 43)","none"],
    ["in-telefone",476,250.2,347,101,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-telefone-label",476,250.2,347,21,"Karla","14px","21px","700","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["in-telefone-field",476,277.2,347,50,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(192, 57, 43)","none"],
    ["in-telefone-erro",476,333.2,347,18,"Karla","12px","18px","700","rgb(192, 57, 43)","rgba(0, 0, 0, 0)","0px rgb(192, 57, 43)","none"],
    ["cb-cell",105,371.2,718,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb",105,371.2,718,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb-row",105,371.2,718,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb-box",105,372.2,22,22,"Karla","14px","14px","700","rgb(251, 246, 235)","rgb(166, 43, 31)","1px rgb(166, 43, 31)","none"],
    ["cb-label",137,371.2,133,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-cpf",105,415.2,347,101,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-cpf-label",105,415.2,347,21,"Karla","14px","21px","700","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["in-cpf-field",105,442.2,347,50,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(192, 57, 43)","none"],
    ["in-cpf-erro",105,498.2,347,18,"Karla","12px","18px","700","rgb(192, 57, 43)","rgba(0, 0, 0, 0)","0px rgb(192, 57, 43)","none"],
    ["confirmar-wrap",105,544.2,718,44,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["confirmar",105,544.2,718,44,"Karla","16px","16px","700","rgb(251, 246, 235)","rgb(166, 43, 31)","0px rgb(251, 246, 235)","none"],
    ["aside",888,159.6,320,345.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aside-card",888,159.6,320,345.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(227, 208, 175)","rgba(46, 33, 27, 0.06) 0px 1px 2px 0px, rgba(46, 33, 27, 0.08) 0px 4px 12px 0px"],
    ["aside-col",913,184.6,270,295.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aside-head",913,184.6,270,25,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aside-titulo",913,184.6,107.8,24,"\"Young Serif\"","20px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["alterar",1088.6,188.6,94.4,21,"Karla","14px","21px","700","rgb(166, 43, 31)","rgba(0, 0, 0, 0)","0px rgb(166, 43, 31)","none"],
    ["aside-itens",913,229.6,270,126,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aitem0",913,229.6,270,57,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aitem0-nome",913,229.6,188.3,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["aitem0-sub",913,255.6,188.3,18,"Karla","12px","18px","400","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["aitem0-total",1113.3,229.6,69.7,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["aitem1",913,298.6,270,57,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["aitem1-nome",913,298.6,186.6,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["aitem1-sub",913,324.6,186.6,18,"Karla","12px","18px","400","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["aitem1-total",1111.6,298.6,71.4,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["aside-valores",913,375.6,270,104.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["subtotal",913,375.6,270,21,"Karla","14px","21px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["entrega",913,404.6,270,21,"Karla","14px","21px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["entrega-val",1142.3,404.6,40.7,21,"Karla","14px","21px","700","rgb(51, 88, 43)","rgba(0, 0, 0, 0)","0px rgb(51, 88, 43)","none"],
    ["atotal",913,433.6,270,46.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","1px rgb(227, 208, 175)","none"],
    ["atotal-rot",913,457.6,43.7,21,"Karla","14px","21px","700","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["atotal-val",1049,446.6,134,33.6,"\"Young Serif\"","28px","33.6px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
  ],
  'K-C': [
    ["wrap",0,0,1280,720,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(246, 237, 220)","0px rgb(74, 58, 48)","none"],
    ["header",0,0,1280,81.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(166, 43, 31)","0px rgb(74, 58, 48)","none"],
    ["header-in",40,24,1200,33.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["wordmark",40,24,296.8,33.6,"\"Young Serif\"","28px","33.6px","400","rgb(251, 246, 235)","rgba(0, 0, 0, 0)","0px rgb(251, 246, 235)","none"],
    ["tagline",929.5,35,310.5,21,"Karla","14px","21px","400","rgb(246, 220, 215)","rgba(0, 0, 0, 0)","0px rgb(246, 220, 215)","none"],
    ["cmain",40,81.6,1200,552,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cwrap",380,113.6,520,488,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["ccard",380,113.6,520,488,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(227, 208, 175)","rgba(46, 33, 27, 0.06) 0px 1px 2px 0px, rgba(46, 33, 27, 0.08) 0px 4px 12px 0px"],
    ["ccol",413,146.6,454,422,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["chead",413,146.6,454,129.4,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cbadge",413,146.6,158.4,24.8,"Karla","12px","16.8px","700","rgb(51, 88, 43)","rgb(222, 234, 216)","0px rgb(51, 88, 43)","none"],
    ["ctitulo",413,183.4,369,33.6,"\"Young Serif\"","28px","33.6px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["cnum-wrap",413,229,274.8,47,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cnum",413,229,274.8,21,"Karla","14px","21px","700","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["cprazo",413,252,274.8,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["citens",413,296,454,208.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","1px rgb(227, 208, 175)","none"],
    ["citem0",413,313,454,44,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["citem0-nome",413,313,372.3,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["citem0-sub",413,339,372.3,18,"Karla","12px","18px","400","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["citem0-total",797.3,313,69.7,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["citem1",413,369,454,44,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["citem1-nome",413,369,370.6,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["citem1-sub",413,395,370.6,18,"Karla","12px","18px","400","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["citem1-total",795.6,369,71.4,24,"\"Young Serif\"","16px","24px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["ctotal",413,425,454,46.6,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","1px rgb(227, 208, 175)","none"],
    ["ctotal-rot",413,449,43.7,21,"Karla","14px","21px","700","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["ctotal-val",733,438,134,33.6,"\"Young Serif\"","28px","33.6px","400","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["ccpf",413,483.6,454,21,"Karla","14px","21px","400","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["cinicio",413,524.6,454,44,"Karla","16px","16px","700","rgb(251, 246, 235)","rgb(166, 43, 31)","0px rgb(251, 246, 235)","none"],
  ],
  'I': [
    ["in-pnone",24,24,220,77,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-pnone-label",24,24,220,21,"Karla","14px","21px","700","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["in-pnone-field",24,51,220,50,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(227, 208, 175)","none"],
    ["in-phover",268,24,220,77,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-phover-label",268,24,220,21,"Karla","14px","21px","700","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["in-phover-field",268,51,220,50,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(160, 141, 126)","none"],
    ["in-pfocus",512,24,220,77,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-pfocus-label",512,24,220,21,"Karla","14px","21px","700","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["in-pfocus-field",512,51,220,50,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(227, 208, 175)","rgb(246, 220, 215) 0px 0px 0px 3px, rgb(192, 57, 43) 0px 0px 0px 5px"],
    ["in-perro",756,24,220,119,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-perro-label",756,24,220,21,"Karla","14px","21px","700","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["in-perro-field",756,51,220,50,"Karla","16px","24px","400","rgb(74, 58, 48)","rgb(255, 253, 248)","1px rgb(192, 57, 43)","none"],
    ["in-perro-erro",756,107,220,36,"Karla","12px","18px","700","rgb(192, 57, 43)","rgba(0, 0, 0, 0)","0px rgb(192, 57, 43)","none"],
    ["in-pdis",1000,24,220,101,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["in-pdis-label",1000,24,220,21,"Karla","14px","21px","700","rgb(46, 33, 27)","rgba(0, 0, 0, 0)","0px rgb(46, 33, 27)","none"],
    ["in-pdis-field",1000,51,220,50,"Karla","16px","24px","400","rgb(107, 90, 78)","rgb(239, 225, 200)","1px rgb(227, 208, 175)","none"],
    ["in-pdis-help",1000,107,220,18,"Karla","12px","18px","400","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["cb0",24,167,220,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb0-row",24,167,220,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb0-box",24,168,22,22,"Karla","14px","14px","700","rgb(251, 246, 235)","rgb(255, 253, 248)","1px rgb(160, 141, 126)","none"],
    ["cb0-label",56,167,133,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb1",24,191,220,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb1-row",24,191,220,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb1-box",24,192,22,22,"Karla","14px","14px","700","rgb(251, 246, 235)","rgb(166, 43, 31)","1px rgb(166, 43, 31)","none"],
    ["cb1-label",56,191,133,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb2",24,215,220,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb2-row",24,215,220,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cb2-box",24,216,22,22,"Karla","14px","14px","700","rgb(107, 90, 78)","rgb(239, 225, 200)","1px rgb(160, 141, 126)","none"],
    ["cb2-label",56,215,133,24,"Karla","16px","24px","400","rgb(107, 90, 78)","rgba(0, 0, 0, 0)","0px rgb(107, 90, 78)","none"],
    ["cbh",24,239,220,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cbh-row",24,239,220,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cbh-box",24,240,22,22,"Karla","14px","14px","700","rgb(251, 246, 235)","rgb(255, 253, 248)","1px rgb(160, 141, 126)","rgba(46, 33, 27, 0.06) 0px 1px 2px 0px, rgba(46, 33, 27, 0.08) 0px 4px 12px 0px"],
    ["cbh-label",56,239,133,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cbf",24,263,220,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cbf-row",24,263,220,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
    ["cbf-box",24,264,22,22,"Karla","14px","14px","700","rgb(251, 246, 235)","rgb(255, 253, 248)","1px rgb(160, 141, 126)","rgb(246, 220, 215) 0px 0px 0px 3px, rgb(192, 57, 43) 0px 0px 0px 5px"],
    ["cbf-label",56,263,133,24,"Karla","16px","24px","400","rgb(74, 58, 48)","rgba(0, 0, 0, 0)","0px rgb(74, 58, 48)","none"],
  ],
}

// nome do harness -> linha do inventario
function linhaDe(m) {
  const tab = [
    [/^wrap$/, 5], [/^(header|header-in|wordmark|tagline)$/, 6], [/^main$/, 7], [/^voltar/, 8], [/^grid$/, 9],
    [/^form-card$/, 10], [/^titulo$/, 11], [/^form-grid$/, 12], [/^in-nome-erro$/, 44], [/^in-nome/, 13],
    [/^in-telefone-erro$/, 46], [/^in-telefone/, 14], [/^cb/, 15], [/^in-cpf-erro$/, 47], [/^in-cpf/, 16],
    [/^confirmar/, 18], [/^aside(-card|-col)?$/, 19], [/^aside-(head|titulo)$/, 20], [/^alterar$/, 21],
    [/^(aside-itens|aitem)/, 22], [/^(aside-valores|subtotal|entrega)/, 24], [/^atotal/, 26],
    [/^(cmain|cwrap)$/, 51], [/^(ccard|ccol)$/, 52], [/^chead$/, 53], [/^cbadge$/, 54], [/^ctitulo$/, 55],
    [/^cnum/, 56], [/^cprazo$/, 57], [/^citens$/, 58], [/^citem/, 59], [/^ctotal/, 60], [/^ccpf$/, 61], [/^cinicio$/, 62],
  ]
  for (const [rx, l] of tab) if (rx.test(m)) return l
  return '?'
}
function linhaPrancha(m) {
  if (/^in-pnone/.test(m)) return /label/.test(m) ? 28 : 29
  if (/^in-phover/.test(m)) return 31
  if (/^in-pfocus/.test(m)) return 32
  if (/^in-perro/.test(m)) return 33
  if (/^in-pdis/.test(m)) return 35
  return { cb0: 37, cb1: 38, cb2: 41, cbh: 39, cbf: 40 }[m.split('-')[0]] || '?'
}

// Localizador PAREADO (roda no navegador): nome do harness -> elemento do app; devolve as mesmas medidas do harness.
function localizar(estado) {
  const E = {}
  const put = (k, el) => { if (el) E[k] = el }
  const kids = (el) => (el ? Array.from(el.children) : [])
  const campo = (pref, id) => {
    const f = document.getElementById(id)
    if (!f) return
    put(pref, f.parentElement); put(pref + '-label', document.querySelector('label[for="' + id + '"]')); put(pref + '-field', f)
    put(pref + '-erro', document.getElementById(id + '-erro')); put(pref + '-help', document.getElementById(id + '-ajuda'))
  }
  const item = (k, el) => { if (!el) return; put(k, el); const col = el.children[0]; put(k + '-nome', col && col.children[0]); put(k + '-sub', col && col.children[1]); put(k + '-total', el.children[1]) }
  const total = (k, el) => { if (!el) return; put(k, el); put(k + '-rot', el.children[0]); put(k + '-val', el.children[1]) }
  if (estado === 'I') {
    for (const id of ['pnone', 'phover', 'pfocus', 'perro', 'pdis']) campo('in-' + id, id)
    for (const k of ['cb0', 'cb1', 'cb2', 'cbh', 'cbf']) {
      const w = document.querySelector('[data-slot="' + k + '"] > div')
      const row = w && w.firstElementChild
      put(k, w); put(k + '-row', row); put(k + '-box', row && row.querySelector('[role=checkbox]')); put(k + '-label', row && row.querySelector('span'))
    }
  } else {
    put('wrap', document.querySelector('#root > div'))
    const hd = document.querySelector('header')
    put('header', hd); put('header-in', hd && hd.firstElementChild); put('wordmark', hd && hd.querySelector('button')); put('tagline', hd && hd.querySelector(':scope > div > span'))
    const main = document.querySelector('main')
    if (estado === 'K-C') {
      put('cmain', main); const cw = main && main.firstElementChild; put('cwrap', cw); const cc = cw && cw.firstElementChild; put('ccard', cc)
      const col = cc && cc.firstElementChild; put('ccol', col); const [head, itens, btn] = kids(col)
      put('chead', head); put('cbadge', head && head.querySelector(':scope > span')); put('ctitulo', head && head.querySelector('h1'))
      const nw = head && head.querySelector(':scope > div'); put('cnum-wrap', nw); put('cnum', nw && nw.children[0]); put('cprazo', nw && nw.children[1])
      put('citens', itens)
      const divs = kids(itens).filter((e) => e.tagName === 'DIV')
      divs.slice(0, -1).forEach((el, i) => item('citem' + i, el)); total('ctotal', divs[divs.length - 1])
      put('ccpf', kids(itens).find((e) => e.tagName === 'SPAN')); put('cinicio', btn && btn.tagName === 'BUTTON' ? btn : null)
    } else {
      put('main', main); const [vw, grid] = kids(main); put('voltar-wrap', vw); put('voltar', vw && vw.querySelector('button')); put('grid', grid)
      const [fc, aside] = kids(grid); put('form-card', fc); const h1 = fc && fc.querySelector('h1'); put('titulo', h1)
      const fg = h1 && h1.nextElementSibling; put('form-grid', fg)
      campo('in-nome', 'nome'); campo('in-telefone', 'telefone'); campo('in-cpf', 'cpf')
      const box = fg && fg.querySelector('[role=checkbox]'); const row = box && box.parentElement
      put('cb-box', box); put('cb-row', row); put('cb', row && row.parentElement); put('cb-cell', row && row.parentElement.parentElement); put('cb-label', row && row.querySelector('span'))
      const conf = fg && Array.from(fg.querySelectorAll('button')).find((b) => /^Confirmar pedido/.test(b.textContent))
      put('confirmar', conf); put('confirmar-wrap', conf && conf.parentElement)
      put('aside', aside); const ac = aside && aside.firstElementChild; put('aside-card', ac); const acol = ac && ac.firstElementChild; put('aside-col', acol)
      const [ahead, aitens, avals] = kids(acol)
      put('aside-head', ahead); put('aside-titulo', ahead && ahead.querySelector('h2')); put('alterar', ahead && ahead.querySelector('button'))
      put('aside-itens', aitens); kids(aitens).forEach((el, i) => item('aitem' + i, el))
      put('aside-valores', avals); const [sub, ent, tot] = kids(avals); put('subtotal', sub); put('entrega', ent); put('entrega-val', ent && ent.children[1]); total('atotal', tot)
    }
  }
  const out = {}
  for (const [k, el] of Object.entries(E)) {
    const r = el.getBoundingClientRect(); const c = getComputedStyle(el); const f = (n) => Math.round(n * 10) / 10
    out[k] = { x: f(r.x), y: f(r.y), w: f(r.width), h: f(r.height), ff: c.fontFamily.split(',')[0], fs: c.fontSize, lh: c.lineHeight, fw: c.fontWeight,
      color: c.color, bg: c.backgroundColor, bt: c.borderTopWidth + ' ' + c.borderTopColor, shadow: c.boxShadow, text: el.textContent, tag: el.tagName }
  }
  return out
}

function chkOk(linha, estado, desc, actual, expected, ok, tipo = 'implementa') {
  results.push({ linha, estado, desc, actual: String(actual), expected: String(expected), tipo, ok })
}
// compara cada elemento do harness com o seu par no app: geometria (tolerancia 0.6px) e estilo computado
// `estado` e `so` (Feature 3): reusar a tabela de um estado do mockup para outro estado do app, ou so alguns nomes
function comparar(estadoMock, app, linhaFn = linhaDe, estado = estadoMock, so = null) {
  for (const [m, x, y, w, h, ff, fs, lh, fw, color, bg, bt, shadow] of MOCK[estadoMock]) {
    if (so && !so.includes(m)) continue
    const a = app[m]
    const L = linhaFn(m)
    if (!a) { chkOk(L, estado, m + ' existe no app', 'ausente', 'presente', false); continue }
    const geo = [x, y, w, h]
    const ag = [a.x, a.y, a.w, a.h]
    chkOk(L, estado, m + ' x,y,w,h', ag.join(','), geo.join(','), ag.every((v, i) => Math.abs(v - geo[i]) <= TOL))
    const est = (o) => [o.ff, o.fs + '/' + o.lh, o.fw, 'cor ' + o.color, 'fundo ' + o.bg, 'borda ' + o.bt, 'sombra ' + o.shadow].join(' | ')
    const esperado = est({ ff, fs, lh, fw, color, bg, bt, shadow })
    chkOk(L, estado, m + ' estilo', est(a), esperado, est(a) === esperado)
  }
}
async function medir(page, estado) { return page.evaluate(localizar, estado) }
async function css(page, sel, props, pseudo = null) {
  return page.evaluate(([s, ps, pse]) => {
    const el = document.querySelector(s)
    if (!el) return 'ausente'
    const c = getComputedStyle(el, pse)
    return ps.map((p) => c.getPropertyValue(p)).join(' ')
  }, [sel, props, pseudo])
}
const repousa = async (page) => {
  await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur())
  await page.mouse.move(1275, 715)
  await page.waitForTimeout(350)
}
const foto = async (page, nome) => { if (OUT) await page.screenshot({ path: path.join(OUT, 'paridade-checkout-' + nome + '.png'), fullPage: true }) }
const alerts = (page) => page.getByRole('alert').allTextContents()
function hints(estado, app) {
  const H = 'derivado'
  if (app.voltar) chk(68, estado, 'Voltar ao cardapio vs hint 180x36 (nao verificado: hint)', app.voltar.w + 'x' + app.voltar.h, '180x36', H)
  if (app['form-card']) chk(69, estado, 'card do form altura vs hint 440 (nao verificado: hint)', app['form-card'].h, 440, H)
  if (app['aside-card']) chk(69, estado, 'card do aside altura vs hint 320 (nao verificado: hint)', app['aside-card'].h, 320, H)
  if (app.ccard) chk(69, estado, 'card da confirmacao altura vs hint 480 (nao verificado: hint)', app.ccard.h, 480, H)
  if (app['in-nome']) chk(70, estado, 'Input nome altura vs hint 78 (nao verificado: hint)', app['in-nome'].h, 78, H)
  if (app['in-telefone']) chk(70, estado, 'Input telefone altura vs hint 96 (nao verificado: hint)', app['in-telefone'].h, 96, H)
  if (app.confirmar) chk(71, estado, 'Button md altura vs hint 48 (nao verificado: hint)', app.confirmar.h, 48, H)
  if (app.cbadge) chk(71, estado, 'Badge altura vs hint 22 (nao verificado: hint)', app.cbadge.h, 22, H)
}

// CI -- Cardapio com Margherita M + Calabresa G (linhas 1-3 resolvem F1 41-43)
async function medirCI(page) {
  const r = await page.evaluate(() => {
    const card = document.querySelector('aside > div')
    const k = Array.from(card.children)
    const g = (el) => { const b = el.getBoundingClientRect(); const c = getComputedStyle(el); return { tag: el.tagName, text: el.textContent, y: b.y, bottom: b.bottom, w: b.width, h: b.height, bg: c.backgroundColor, fs: c.fontSize, lh: c.lineHeight, color: c.color, ta: c.textAlign, ff: c.fontFamily.split(',')[0] } }
    return { n: k.length, kids: k.map(g), card: g(card) }
  })
  chk(3, 'CI', 'aside card: 6 blocos', r.n, 6)
  chk(3, 'CI', 'ordem cabecalho > itens > somas > aviso > botao > frase', r.kids.map((x) => x.tag).join(' '), 'DIV DIV DIV DIV BUTTON SPAN')
  const [, , , av, bt, fr] = r.kids
  if (bt && fr && av) {
    chk(1, 'CI', 'botao copy/fundo primary', bt.text + ' | ' + bt.bg, 'Finalizar pedido | ' + C.primary)
    chk(1, 'CI', 'botao largura 290 (fullWidth)', bt.w, 290)
    chk(1, 'CI', 'botao altura 44 (derivado do ui/Button md)', bt.h, 44)
    chk(1, 'CI', 'gap 20 aviso -> botao', bt.y - av.bottom, 20)
    chk(2, 'CI', 'frase copy', fr.text, 'Sai do forno e chega quentinha em uns 40 minutos.')
    chk(2, 'CI', 'frase Karla 12px lh 18px --text-muted centro', [fr.ff, fr.fs, fr.lh, fr.color, fr.ta].join(' '), ['Karla', '12px', '18px', C.muted, 'center'].join(' '))
    chk(2, 'CI', 'gap 20 botao -> frase', fr.y - bt.bottom, 20)
  }
  chk(3, 'CI', 'card do aside altura (derivado 633.6)', r.card.h, 633.6, 'derivado')
}

async function extrasForm(page, E, app) {
  chk(11, E, 'titulo copy', app.titulo && app.titulo.text, 'Quase lá — falta só a gente saber quem é você')
  chk(8, E, 'voltar copy/tag', app.voltar && app.voltar.tag + ' ' + app.voltar.text, 'BUTTON ← Voltar ao cardápio')
  chk(13, E, 'nome: label/placeholder/sem ajuda', await page.evaluate(() => { const f = document.getElementById('nome'); return [document.querySelector('label[for=nome]').textContent, f.placeholder, !!document.getElementById('nome-ajuda')].join(' | ') }), 'Seu nome | Como a gente te chama? | false')
  chk(14, E, 'telefone: label/placeholder/inputmode', await page.evaluate(() => { const f = document.getElementById('telefone'); return [document.querySelector('label[for=telefone]').textContent, f.placeholder, f.inputMode].join(' | ') }), 'Telefone (com DDD) | (11) 98765-4321 | tel')
  chk(15, E, 'checkbox: role/aria-label/rotulo/linha inteira', await page.evaluate(() => { const b = document.querySelector('[role=checkbox]'); return [b.tagName, b.getAttribute('aria-label'), b.nextElementSibling.textContent, getComputedStyle(b.closest('[style*="grid-column"]')).gridColumnStart + '/' + getComputedStyle(b.closest('[style*="grid-column"]')).gridColumnEnd].join(' | ') }), 'BUTTON | Quero CPF na nota | Quero CPF na nota | 1/-1')
  chk(9, E, 'grid colunas 784px 320px gap 32 start', await css(page, 'main > div:nth-child(2)', ['grid-template-columns', 'column-gap', 'align-items']), '784px 320px 32px start')
  chk(12, E, 'grid do form 347px 347px gap 20/24 start', await css(page, 'main h1 + div', ['grid-template-columns', 'row-gap', 'column-gap', 'align-items']), '347px 347px 20px 24px start')
  chk(19, E, 'aside sticky top 24px', await css(page, 'aside', ['position', 'top']), 'sticky 24px')
  chk(20, E, 'cabecalho do aside flex baseline space-between gap 12', await css(page, 'aside > div > div > div:first-child', ['display', 'align-items', 'justify-content', 'column-gap']), 'flex baseline space-between 12px')
  chk(21, E, 'Alterar pedido: tag/copy/sem sublinhado', (app.alterar && app.alterar.tag + ' ' + app.alterar.text) + ' ' + await css(page, 'aside h2 + button', ['text-decoration-line']), 'BUTTON Alterar pedido none')
  chk(22, E, 'linha do item: flex gap 12 flex-start pb 12 borda inf 1px --border-soft', await css(page, 'aside > div > div > div:nth-child(2) > div', ['display', 'column-gap', 'align-items', 'padding-bottom', 'border-bottom-width', 'border-bottom-style', 'border-bottom-color']), 'flex 12px flex-start 12px 1px solid ' + C.soft)
  chk(22, E, 'coluna do item gap 2px', await css(page, 'aside > div > div > div:nth-child(2) > div > div', ['row-gap']), '2px')
  chk(22, E, 'lista do aside gap 12', await css(page, 'aside > div > div > div:nth-child(2)', ['row-gap']), '12px')
  chk(26, E, 'total: pt 12, borda sup solid, caixa alta, ls 0.84px', await css(page, 'aside > div > div > div:nth-child(3) > div:nth-child(3)', ['padding-top', 'border-top-style']) + ' ' + await css(page, 'aside > div > div > div:nth-child(3) > div:nth-child(3) > span', ['text-transform', 'letter-spacing']), '12px solid uppercase 0.84px')
  const aus = await page.evaluate(() => { const a = document.querySelector('aside'); const t = a.textContent; return [a.querySelectorAll('button').length, /tirar|pizzas? no carrinho|frete grátis|Faltam|Finalizar pedido|Sai do forno/.test(t)].join(' ') })
  chk(27, E, 'aside so leitura: 1 botao (Alterar) e sem stepper/tirar/resumo/aviso/Finalizar', aus, '1 false')
  chk(18, E, 'Confirmar habilitado, grid-column 1/-1, margin-top 8', await page.evaluate(() => { const b = Array.from(document.querySelectorAll('main button')).find((x) => /^Confirmar pedido/.test(x.textContent)); const w = getComputedStyle(b.parentElement); return [b.disabled, w.gridColumnStart + '/' + w.gridColumnEnd, w.marginTop].join(' ') }), 'false 1/-1 8px')
}

async function extrasInput(page, E, sel) {
  chk(28, E, 'Input: coluna gap 6px largura 100%', await page.evaluate((s) => { const w = document.querySelector(s).parentElement; const c = getComputedStyle(w); return [c.display, c.flexDirection, c.rowGap, w.style.width === '100%'].join(' ') }, sel), 'flex column 6px true')
  chk(29, E, 'campo: border-box, padding 12px 14px, raio 12, outline none', await css(page, sel, ['box-sizing', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'border-top-left-radius', 'outline-style']), 'border-box 12px 14px 12px 14px 12px none')
  chk(30, E, 'placeholder --text-muted opacidade 1', await css(page, sel, ['color', 'opacity'], '::placeholder'), C.muted + ' 1')
  chk(36, E, 'transicao border-color/box-shadow/background .15s ease', await css(page, sel, ['transition-property', 'transition-duration', 'transition-timing-function']), 'border-color, box-shadow, background 0.15s, 0.15s, 0.15s ease, ease, ease')
}

async function extrasKV(page, app) {
  chk(17, 'K-V', 'campo CPF ausente com checkbox desmarcado', await page.locator('#cpf').count(), 0)
  chk(48, 'K-V', 'nenhum erro antes da 1a tentativa', (await alerts(page)).length, 0)
  chk(15, 'K-V', 'checkbox desmarcado sem marca', await page.evaluate(() => { const b = document.querySelector('[role=checkbox]'); return b.getAttribute('aria-checked') + ' [' + b.textContent + ']' }), 'false []')
  chk(37, 'K-V', 'checkbox: linha flex centro gap 10; rotulo cursor pointer, user-select none', await css(page, '[role=checkbox]', ['border-top-left-radius']) + ' ' + await page.evaluate(() => { const b = document.querySelector('[role=checkbox]'); const r = getComputedStyle(b.parentElement); const l = getComputedStyle(b.nextElementSibling); return [r.display, r.alignItems, r.columnGap, l.cursor, l.userSelect].join(' ') }), '8px flex center 10px pointer none')
  chk(18, 'K-V', 'Confirmar copy (2 itens)', app.confirmar && app.confirmar.text, 'Confirmar pedido · R$ 105,00')
  chk(20, 'K-V', '"Seu pedido"', app['aside-titulo'] && app['aside-titulo'].text, 'Seu pedido')
  chk(22, 'K-V', 'itens: nome / detalhe / total', [0, 1].map((i) => [app['aitem' + i + '-nome'], app['aitem' + i + '-sub'], app['aitem' + i + '-total']].map((x) => x && x.text).join(' / ')).join(' ; '), 'Margherita da casa / Tamanho M · 6 fatias / R$ 45,00 ; Calabresa da Dona / Tamanho G · 8 fatias / R$ 60,00')
  chk(24, 'K-V', 'Subtotal / Entrega Gratis', [app.subtotal, app.entrega].map((x) => x && x.text).join(' ; '), 'SubtotalR$ 105,00 ; EntregaGrátis')
  chk(26, 'K-V', 'Total', app.atotal && app.atotal.text, 'TotalR$ 105,00')
  await extrasInput(page, 'K-V', '#nome')
  await page.hover('aside h2 + button'); await page.waitForTimeout(350)
  chk(21, 'K-V', 'Alterar pedido hover: --action-primary-hover + sublinhado', await css(page, 'aside h2 + button', ['color', 'text-decoration-line']), C.primaryHover + ' underline')
  await repousa(page)
}

async function extrasKP(page) {
  const v = await page.evaluate(() => ['nome', 'telefone', 'cpf'].map((id) => { const f = document.getElementById(id); return f ? f.value : 'ausente' }))
  chk(49, 'K-P', 'valores no campo (nome / telefone / CPF de teste completo, P-7)', [v[0], v[1], v[2] === '123.456.789-09' ? 'CPF-TESTE' : esconde(v[2])].join(' / '), 'Ana Exemplo / (11) 90000-0000 / CPF-TESTE')
  chk(38, 'K-P', 'checkbox marcado com ✓', await page.evaluate(() => { const b = document.querySelector('[role=checkbox]'); return b.getAttribute('aria-checked') + ' ' + b.textContent }), 'true ✓')
  chk(16, 'K-P', 'CPF: label/placeholder/inputmode/ajuda/autocomplete off (P-5)', await page.evaluate(() => { const f = document.getElementById('cpf'); return [document.querySelector('label[for=cpf]').textContent, f.placeholder, f.inputMode, (document.getElementById('cpf-ajuda') || {}).textContent, f.getAttribute('autocomplete')].join(' | ') }), 'CPF | 000.000.000-00 | numeric | Usado só para emitir a nota fiscal. | off')
  chk(16, 'K-P', 'nome e telefone sem autocomplete (P-5)', await page.evaluate(() => [document.getElementById('nome').getAttribute('autocomplete'), document.getElementById('telefone').getAttribute('autocomplete')].map(String).join(' ')), 'null null')
  chk(16, 'K-P', 'CPF na coluna 1 (x = nome.x)', await page.evaluate(() => document.getElementById('cpf').getBoundingClientRect().x === document.getElementById('nome').getBoundingClientRect().x), 'true')
  chk(48, 'K-P', 'sem erros', (await alerts(page)).length, 0)
}

async function extrasKE(page) {
  chk(48, 'K-E', 'erros so depois da tentativa: 3 alertas, copy literal', (await alerts(page)).join(' | '), 'Conta pra gente seu nome. | Esse telefone parece incompleto — confere o DDD? | Esse CPF não confere. Dá uma olhadinha nos números?')
  chk(33, 'K-E', 'aria-invalid nos 3 campos; ajuda some com erro', await page.evaluate(() => ['nome', 'telefone', 'cpf'].map((id) => document.getElementById(id).getAttribute('aria-invalid')).join(',') + ' ' + !!document.getElementById('telefone-ajuda') + ' ' + !!document.getElementById('cpf-ajuda')), 'true,true,true false false')
  chk(18, 'K-E', 'Confirmar visivel e habilitado com erros', await page.evaluate(() => Array.from(document.querySelectorAll('main button')).find((x) => /^Confirmar pedido/.test(x.textContent)).disabled), 'false')
  chk(33, 'K-E', 'erro com hover: borda --danger prevalece', (await page.hover('#nome'), await page.waitForTimeout(350), await css(page, '#nome', ['border-top-color'])), C.danger)
  await page.focus('#telefone'); await page.waitForTimeout(350)
  chk(33, 'K-E', 'erro com foco: borda --danger + anel de foco', await css(page, '#telefone', ['border-top-color', 'box-shadow']), C.danger + ' ' + FOCUS_RING)
  await repousa(page)
}

async function extrasKdin(page, app) {
  chk(23, 'K-$', 'detalhe com unidades / total da linha', [app['aitem0-sub'], app['aitem0-total']].map((x) => x && x.text).join(' / '), 'Tamanho M · 6 fatias · 2 unidades / R$ 90,00')
  chk(23, 'K-$', '1 linha de item', app.aitem1 ? '2+' : '1', '1')
  chk(25, 'K-$', 'Subtotal / Entrega paga / Total', [app.subtotal, app.entrega, app.atotal].map((x) => x && x.text).join(' ; '), 'SubtotalR$ 90,00 ; EntregaR$ 12,00 ; TotalR$ 102,00')
  chk(25, 'K-$', 'Entrega paga sem estilo extra (--text-body 400)', app['entrega-val'] && app['entrega-val'].color + ' ' + app['entrega-val'].fw, C.body + ' 400')
  chk(18, 'K-$', 'Confirmar copy', app.confirmar && app.confirmar.text, 'Confirmar pedido · R$ 102,00')
  chk(23, 'K-$', 'detalhe com unidades: altura/linhas (relato)', app['aitem0-sub'] && app['aitem0-sub'].h + 'px (' + Math.round(app['aitem0-sub'].h / 18) + ' linha(s))', () => true, 'derivado')
}

async function extrasKC(page, app) {
  chk(54, 'K-C', 'Badge success "Pedido confirmado" caixa alta', app.cbadge && app.cbadge.text + ' ' + await css(page, 'main > div > div > div > div > span', ['text-transform']), 'Pedido confirmado uppercase')
  chk(55, 'K-C', 'titulo', app.ctitulo && app.ctitulo.text, 'Sua pizza já vai pro forno!')
  chk(56, 'K-C', 'numero sequencial #1234 (1o pedido, P-1) / coluna gap 2px', (app.cnum && app.cnum.text) + ' ' + await css(page, 'main > div > div > div > div > div', ['row-gap']), 'Pedido #1234 2px')
  chk(57, 'K-C', 'prazo', app.cprazo && app.cprazo.text, 'Chega quentinha em uns 40 minutos.')
  chk(59, 'K-C', 'itens: nome / detalhe / total', [0, 1].map((i) => [app['citem' + i + '-nome'], app['citem' + i + '-sub'], app['citem' + i + '-total']].map((x) => x && x.text).join(' / ')).join(' ; '), 'Margherita da casa / Tamanho M · 6 fatias / R$ 45,00 ; Calabresa da Dona / Tamanho G · 8 fatias / R$ 60,00')
  chk(59, 'K-C', 'item sem padding-bottom nem borda', await css(page, 'main > div > div > div > div:nth-child(2) > div', ['padding-bottom', 'border-bottom-width']), '0px 0px')
  chk(60, 'K-C', 'Total', app.ctotal && app.ctotal.text, 'TotalR$ 105,00')
  chk(61, 'K-C', 'CPF na nota mascarado', app.ccpf && app.ccpf.text, 'CPF na nota: ***.456.789-**')
  chk(62, 'K-C', 'botao Voltar para o inicio', app.cinicio && app.cinicio.text, 'Voltar para o início')
  chk(51, 'K-C', 'main max 1200 padding 32 flex center; conteudo max 520', await css(page, 'main', ['max-width', 'padding-top', 'padding-left', 'display', 'justify-content']) + ' ' + await css(page, 'main > div', ['max-width']), '1200px 32px 32px flex center 520px')
  chk(52, 'K-C', 'card coluna gap 20', await css(page, 'main > div > div > div', ['flex-direction', 'row-gap']), 'column 20px')
  chk(53, 'K-C', 'cabeca coluna flex-start gap 12', await css(page, 'main > div > div > div > div', ['flex-direction', 'align-items', 'row-gap']), 'column flex-start 12px')
  chk(58, 'K-C', 'bloco de itens gap 12 pt 16 borda sup 1px solid --border-soft', await css(page, 'main > div > div > div > div:nth-child(2)', ['row-gap', 'padding-top', 'border-top-width', 'border-top-style', 'border-top-color']), '12px 16px 1px solid ' + C.soft)
  chk(63, 'K-C', 'confirmacao substitui form + aside; header fica', await page.evaluate(() => [!!document.querySelector('header'), !!document.querySelector('aside'), !!document.getElementById('nome'), document.querySelectorAll('main').length].join(' ')), 'true false false 1')
  const lgpd = await page.evaluate((src) => { const rx = new RegExp(src); const h = document.documentElement.outerHTML; return [rx.test(h), h.includes('Ana Exemplo'), h.includes('90000-0000'), localStorage.length + sessionStorage.length, document.cookie === ''].join(' ') }, RX_CPF.source)
  chk(61, 'K-C', 'LGPD: DOM sem CPF/telefone completo nem nome; storage 0; sem cookie', lgpd, 'false false false 0 true')
}

// ---- Feature 3 (pagamento, 2026-11-27) ----------------------------------------------------------------------
const BASE = 'http://localhost:' + PORT
const RX_SESSAO_DUBLE = /^https:\/\/checkout\.stripe\.com\/c\/pay\/cs_test_e2e_\d+/
// literais ficticios que nao podem aparecer em URL, console nem log (mesma lista do E2E, tests/e2e/checkout.spec.ts)
const DADOS_PESSOAIS = ['Ana', 'Exemplo', '11900000000', '90000-0000', '12345678909', '123.456.789-09', '456.789']
// copy aprovada pelo PO em 2026-11-27 (spec, "Composicao e copy"; PG-3 e PG-6)
const COPY = {
  erroEnvio: 'Não deu pra abrir o pagamento agora. Tenta de novo daqui a pouquinho?',
  aguardaTitulo: 'Estamos confirmando seu pagamento',
  aguardaTexto: 'Costuma levar só alguns segundos. Pode deixar esta página aberta.',
  naoAchouTitulo: 'Não achamos esse pedido por aqui',
  naoAchouTexto: 'Se você já pagou, chama a gente que a gente resolve. Volta pro início pra pedir de novo.',
  tempoTitulo: 'Ainda não deu pra confirmar seu pagamento',
  tempoTexto: 'Atualiza a página pra gente checar de novo. Se você já pagou, chama a gente que a gente resolve.',
  inicio: 'Voltar para o início',
}
const mock = (estado, nome) => MOCK[estado].find((r) => r[0] === nome)
const estiloDe = (o) => [o.ff, o.fs + '/' + o.lh, o.fw, 'cor ' + o.color, 'fundo ' + o.bg, 'borda ' + o.bt, 'sombra ' + o.shadow].join(' | ')
const estiloMock = ([, , , , , ff, fs, lh, fw, color, bg, bt, shadow]) => estiloDe({ ff, fs, lh, fw, color, bg, bt, shadow })

// console + requisicoes de uma pagina (LGPD) e a guarda do Stripe
function vigiar(page, consoleMsgs, reqs) {
  page.on('console', (msg) => consoleMsgs.push('[' + msg.type() + '] ' + msg.text()))
  page.on('pageerror', (err) => consoleMsgs.push('[pageerror] ' + err.message))
  page.on('request', (r) => reqs.push({ m: r.method(), url: r.url(), corpo: r.postData() || '' }))
}
async function dublarStripe(page, fugas) {
  // qualquer coisa da familia stripe que NAO seja a pagina dublada: aborta e registra (reprova no fim)
  await page.route(/^https?:\/\/([^/]*\.)?stripe\.(com|network)\//, (rota) => { fugas.push(rota.request().url().split(/[?#]/)[0]); return rota.abort() })
  // registrada depois = tem precedencia: a pagina de pagamento e respondida pela regua, nada sai para a rede
  await page.route('https://checkout.stripe.com/**', (rota) => rota.fulfill({ contentType: 'text/html', body: '<h1>Stripe (duble da regua)</h1>' }))
}
async function irAoStripeDuble(page) {
  await page.getByRole('button', { name: /^Confirmar pedido/ }).click()
  await page.waitForURL(RX_SESSAO_DUBLE)
  const u = new URL(page.url())
  return { id: u.pathname.split('/').pop(), cancel: decodeURIComponent(u.hash.slice('#cancel='.length)) }
}
// checkout.session.completed pago, assinado pelo algoritmo documentado com o segredo FICTICIO do apoio de testes
async function enviarWebhook(server, idSessao, totalCentavos) {
  const apoio = await server.ssrLoadModule('/tests/apoio/assinarWebhook.ts')
  const corpo = JSON.stringify({ id: 'evt_test_regua', object: 'event', type: 'checkout.session.completed',
    data: { object: { id: idSessao, object: 'checkout.session', payment_status: 'paid', amount_total: totalCentavos, currency: 'brl' } } })
  const r = await fetch(BASE + '/api/stripe/webhook', { method: 'POST', body: corpo,
    headers: { 'content-type': 'application/json', 'stripe-signature': apoio.assinarWebhook(corpo, apoio.SEGREDO_WEBHOOK_FICTICIO) } })
  return r.status
}
const urlSucesso = (id) => BASE + '/?pagamento=sucesso&session_id=' + id
const botaoConfirmar = (page) => page.evaluate(() => {
  const b = Array.from(document.querySelectorAll('main button')).find((x) => /^Confirmar pedido/.test(x.textContent))
  const c = getComputedStyle(b); const r = b.getBoundingClientRect(); const f = (n) => Math.round(n * 10) / 10
  return { dis: b.disabled, attr: b.hasAttribute('disabled'), text: b.textContent, bg: c.backgroundColor, color: c.color, shadow: c.boxShadow, cursor: c.cursor, geo: [f(r.x), f(r.y), f(r.width), f(r.height)].join(',') }
})
const esperaDesabilitado = (page, v) => page.waitForFunction((want) => { const b = Array.from(document.querySelectorAll('main button')).find((x) => /^Confirmar pedido/.test(x.textContent)); return !!b && b.disabled === want }, v, { timeout: 4000 }).catch(() => null)

// F3-2 (botao desabilitado durante o envio), F3-6 (alerta de erro de envio) e T.5 (hover depois de reabilitar).
// O POST /api/pedidos e RETIDO e respondido 502 pela regua: nenhum pedido e criado (o 1o continua #1234).
async function medirEnvio(page, kp) {
  const E = 'K-envio'
  const pend = []; let posts = 0
  const reter = async (rota) => { posts++; await new Promise((ok) => pend.push(ok)); try { await rota.fulfill({ status: 502, contentType: 'application/json; charset=utf-8', body: '{"erro":"pagamento_indisponivel"}' }) } catch { /* pagina saiu */ } }
  const soltar = () => { while (pend.length) pend.shift()() }
  await page.route('**/api/pedidos', reter)
  const btn = page.getByRole('button', { name: /^Confirmar pedido/ })

  // 1) ponteiro fica em cima do botao durante todo o envio
  await btn.click(); await esperaDesabilitado(page, true); await page.waitForTimeout(350)
  let b = await botaoConfirmar(page)
  chk('F3-2', E, 'enviando: <button> com o atributo disabled nativo', b.dis + ' ' + b.attr, 'true true')
  chk('F3-2', E, 'enviando: rotulo inalterado (sem copy nova)', b.text, 'Confirmar pedido · R$ 105,00')
  chk('F3-2', E, 'enviando: fundo --surface-inset | cor --text-muted | sem sombra | cursor not-allowed', [b.bg, b.color, b.shadow, b.cursor].join(' | '), [C.inset, C.muted, 'none', 'not-allowed'].join(' | '))
  chk('F3-2', E, 'enviando: geometria do botao = K-P', b.geo, kp.confirmar ? [kp.confirmar.x, kp.confirmar.y, kp.confirmar.w, kp.confirmar.h].join(',') : 'K-P sem botao')
  chk('F3-6', E, 'enviando: nenhum alerta', (await alerts(page)).length, 0)
  await btn.click({ force: true, timeout: 2000 }).catch(() => {}); await page.waitForTimeout(150)
  chk('F3-2', E, 'clique no botao desabilitado nao envia de novo (POSTs)', posts, 1)
  soltar(); await page.locator('main p[role=alert]').waitFor(); await esperaDesabilitado(page, false); await page.waitForTimeout(350)
  b = await botaoConfirmar(page)
  chk('F3-2', E, 'erro de envio: botao reabilitado, rotulo inalterado', [b.dis, b.attr, b.text].join(' '), 'false false Confirmar pedido · R$ 105,00')
  chk('T.5', E, 'reabilitado com o ponteiro EM CIMA: fundo --action-primary ou --action-primary-hover', b.bg, (v) => v === 'rgb(166, 43, 31)' || v === 'rgb(140, 35, 24)')
  const al = await page.evaluate(() => {
    const ps = Array.from(document.querySelectorAll('[role=alert]')); const p = ps[0]
    const bt = Array.from(document.querySelectorAll('main button')).find((x) => /^Confirmar pedido/.test(x.textContent))
    const c = getComputedStyle(p); const r = p.getBoundingClientRect(); const rb = bt.getBoundingClientRect(); const f = (n) => Math.round(n * 10) / 10
    const cel = getComputedStyle(p.parentElement)
    return { n: ps.length, tag: p.tagName, text: p.textContent, ff: c.fontFamily.split(',')[0], fs: c.fontSize, fw: c.fontWeight, lh: c.lineHeight, color: c.color,
      m: [c.marginTop, c.marginRight, c.marginBottom, c.marginLeft].join(' '), irmao: p.previousElementSibling === bt, celula: cel.gridColumnStart + '/' + cel.gridColumnEnd, gap: f(r.y - rb.bottom), dx: f(r.x - rb.x), w: f(r.width) }
  })
  chk('F3-6', E, 'alerta: 1 so, <p role=alert>, copy literal (PG-3)', al.n + ' ' + al.tag + ' ' + al.text, '1 P ' + COPY.erroEnvio)
  chk('F3-6', E, 'alerta: Karla --fs-caption 12px | --fw-bold 700 | --lh-body 18px | --danger', [al.ff, al.fs, al.fw, al.lh, al.color].join(' | '), ['Karla', '12px', '700', '18px', C.danger].join(' | '))
  chk('F3-6', E, 'alerta: margin var(--sp-2) 0 0', al.m, '8px 0px 0px 0px')
  chk('F3-6', E, 'alerta: logo abaixo do botao, na mesma celula 1/-1, 8px abaixo, mesma coluna, largura 718', [al.irmao, al.celula, al.gap, al.dx, al.w].join(' '), 'true 1/-1 8 0 718')
  await foto(page, 'K-envio-erro')
  await page.mouse.move(1275, 715); await page.waitForTimeout(350)
  b = await botaoConfirmar(page)
  chk('T.5', E, 'ponteiro saiu DEPOIS de reabilitar: fundo --action-primary, sem sombra', b.bg + ' | ' + b.shadow, C.primary + ' | none')

  // 2) ponteiro sai de cima do botao ENQUANTO ele esta desabilitado (mouseleave pode nao disparar)
  await btn.click(); await esperaDesabilitado(page, true)
  chk('F3-6', E, 'nova tentativa limpa o alerta', (await alerts(page)).length, 0)
  await page.mouse.move(1275, 715); await page.waitForTimeout(350)
  soltar(); await page.locator('main p[role=alert]').waitFor(); await esperaDesabilitado(page, false); await page.waitForTimeout(350)
  b = await botaoConfirmar(page)
  chk('T.5', E, 'ponteiro saiu DURANTE o envio; reabilitado com o ponteiro FORA: fundo --action-primary, sem sombra', b.bg + ' | ' + b.shadow, C.primary + ' | none')
  chk('F3-2', E, 'POSTs retidos pela regua (nenhum chegou ao servidor)', posts, 2)
  await page.unroute('**/api/pedidos', reter)
}

// AvisoPagamento (F3-8, F3-9, F3-11) dentro da casca PaginaCartao (F3-13) + botao "Voltar para o inicio" (F3-10)
async function medirAviso(page, E, L, titulo, texto) {
  const a = await page.evaluate(() => {
    const f = (n) => Math.round(n * 10) / 10
    const g = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); const c = getComputedStyle(el); return { tag: el.tagName, text: el.textContent, x: f(r.x), y: f(r.y), w: f(r.width), h: f(r.height), bottom: f(r.bottom), ff: c.fontFamily.split(',')[0], fs: c.fontSize, lh: c.lineHeight, fw: c.fontWeight, color: c.color, bg: c.backgroundColor, bt: c.borderTopWidth + ' ' + c.borderTopColor, shadow: c.boxShadow, m: [c.marginTop, c.marginRight, c.marginBottom, c.marginLeft].join(' ') } }
    const main = document.querySelector('main'); const cw = main && main.firstElementChild; const cc = cw && cw.firstElementChild; const col = cc && cc.firstElementChild
    const k = col ? Array.from(col.children) : []
    const h = document.documentElement.outerHTML
    return { cmain: g(main), cwrap: g(cw), ccard: g(cc), ccol: g(col), kids: k.map(g), dis: k[2] ? k[2].disabled : null,
      tela: [!!document.querySelector('header'), !!document.querySelector('aside'), !!document.getElementById('nome'), document.querySelectorAll('main').length].join(' '),
      lgpd: [/\d{3}\.\d{3}\.\d{3}-\d{2}/.test(h), h.includes('Ana Exemplo'), h.includes('90000-0000'), localStorage.length + sessionStorage.length, document.cookie === ''].join(' ') }
  })
  // F3-13: mesma casca do K-C (F2 linhas 51-53): x, y, largura e estilo iguais; a altura depende do conteudo
  for (const m of ['cmain', 'cwrap', 'ccard', 'ccol']) {
    const el = a[m]; const mk = mock('K-C', m)
    if (!el) { chkOk('F3-13', E, m + ' existe no app', 'ausente', 'presente', false); continue }
    chkOk('F3-13', E, 'casca ' + m + ' x,y,w = K-C', [el.x, el.y, el.w].join(','), [mk[1], mk[2], mk[3]].join(','), [el.x - mk[1], el.y - mk[2], el.w - mk[3]].every((d) => Math.abs(d) <= TOL))
    chkOk('F3-13', E, 'casca ' + m + ' estilo = K-C', estiloDe(el), estiloMock(mk), estiloDe(el) === estiloMock(mk))
  }
  chk('F3-13', E, 'main max 1200 padding 32 (--sp-8) flex center; conteudo max 520', await css(page, 'main', ['max-width', 'padding-top', 'padding-left', 'display', 'justify-content']) + ' ' + await css(page, 'main > div', ['max-width']), '1200px 32px 32px flex center 520px')
  chk('F3-13', E, 'card (ui/Card padding --sp-8) coluna gap 20 (--sp-5)', await css(page, 'main > div > div', ['padding-top', 'padding-left']) + ' ' + await css(page, 'main > div > div > div', ['flex-direction', 'row-gap']), '32px 32px column 20px')
  const [h1, p, bt] = a.kids
  chk(L, E, 'composicao: titulo > texto > botao (3 filhos)', a.kids.map((k) => k.tag).join(' '), 'H1 P BUTTON')
  if (h1 && p && bt) {
    chk(L, E, 'titulo: copy literal', h1.text, titulo)
    chk(L, E, 'titulo: Young Serif --fs-title 28px / --lh-title 33.6px / 400 / --text-title, margem 0', [h1.ff, h1.fs, h1.lh, h1.fw, h1.color, h1.m].join(' | '), ['"Young Serif"', '28px', '33.6px', '400', C.title, '0px 0px 0px 0px'].join(' | '))
    chk(L, E, 'texto: copy literal', p.text, texto)
    chk(L, E, 'texto: Karla --fs-body 16px / --lh-body 24px / 400 / --text-body, margem 0', [p.ff, p.fs, p.lh, p.fw, p.color, p.m].join(' | '), ['Karla', '16px', '24px', '400', C.body, '0px 0px 0px 0px'].join(' | '))
    chk(L, E, 'gaps titulo -> texto -> botao: 20 / 20', [p.y - h1.bottom, bt.y - p.bottom].map((n) => Math.round(n * 10) / 10).join(' / '), '20 / 20')
    chk(L, E, 'titulo e texto: coluna do card (x 413, largura 454)', [h1.x, h1.w, p.x, p.w].join(' '), '413 454 413 454')
    const ci = mock('K-C', 'cinicio')
    chk('F3-10', E, 'botao: copy "Voltar para o inicio", habilitado', bt.text + ' ' + a.dis, COPY.inicio + ' false')
    chk('F3-10', E, 'botao: ui/Button primary md fullWidth (estilo = K-C cinicio; x 413, 454x44)', estiloDe(bt) + ' @ ' + [bt.x, bt.w, bt.h].join(','), estiloMock(ci) + ' @ ' + [ci[1], ci[3], ci[4]].join(','))
    chk(L, E, 'altura do titulo / do texto (relato: linhas)', h1.h + 'px (' + Math.round(h1.h / 33.6) + ') / ' + p.h + 'px (' + Math.round(p.h / 24) + ')', () => true, 'derivado')
  }
  chk(L, E, 'aviso substitui form + aside; header fica; 1 main', a.tela, 'true false false 1')
  comparar('K-C', await medir(page, 'K-C'), () => 'F3-5', E, ['wrap', 'header', 'header-in', 'wordmark', 'tagline'])
  chk(L, E, 'LGPD: DOM sem CPF/telefone/nome; storage 0; sem cookie', a.lgpd, 'false false false 0 true')
}

async function medirRetornos(browser, page, server, ir, vig) {
  // pedido novo com o carrinho do K-V (Margherita M + Calabresa G, R$ 105,00), que fica SEM pagar
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.evaluate(() => document.fonts.ready)
  await page.getByRole('button', { name: 'Ver o cardápio' }).click()
  await ir.add('Margherita da casa'); await ir.add('Calabresa da Dona', 'G'); await ir.finalizar()
  await page.getByLabel('Seu nome').fill('Ana Exemplo')
  await page.getByLabel('Telefone (com DDD)').pressSequentially('11900000000')
  const s = await irAoStripeDuble(page)

  // F3-7 -- retorno cancelado: Checkout K-V com o carrinho restaurado e o formulario vazio
  let E = 'R-cancelado'
  chkOk('F3-7', E, 'cancel_url: so pagamento + ref (UUID), na origem da regua', s.cancel.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, '<uuid>'), BASE + '/?pagamento=cancelado&ref=<uuid>', new RegExp('^' + BASE + '/\\?pagamento=cancelado&ref=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', 'i').test(s.cancel))
  await page.goto(s.cancel, { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: /^Quase lá/ }).waitFor(); await page.evaluate(() => document.fonts.ready); await repousa(page)
  let app = await medir(page, 'K-V')
  comparar('K-V', app, () => 'F3-7', E)
  chk('F3-7', E, 'formulario vazio: nome | telefone | checkbox | campo CPF | alertas', await page.evaluate(() => [document.getElementById('nome').value, document.getElementById('telefone').value, document.querySelector('[role=checkbox]').getAttribute('aria-checked'), !!document.getElementById('cpf'), document.querySelectorAll('[role=alert]').length].join(' | ')), ' |  | false | false | 0')
  chk('F3-7', E, 'carrinho restaurado: itens / total / rotulo do botao habilitado', [[0, 1].map((i) => [app['aitem' + i + '-nome'], app['aitem' + i + '-sub'], app['aitem' + i + '-total']].map((x) => x && x.text).join(' / ')).join(' ; '), app.atotal && app.atotal.text, app.confirmar && app.confirmar.text, (await botaoConfirmar(page)).dis].join(' ; '), 'Margherita da casa / Tamanho M · 6 fatias / R$ 45,00 ; Calabresa da Dona / Tamanho G · 8 fatias / R$ 60,00 ; TotalR$ 105,00 ; Confirmar pedido · R$ 105,00 ; false')
  chk('F3-7', E, 'URL limpa depois do retorno cancelado', page.url(), BASE + '/')
  chk('F3-7', E, 'nada persiste (storage)', await page.evaluate(() => localStorage.length + ' ' + sessionStorage.length), '0 0')
  await foto(page, 'R-cancelado')

  // F3-8 -- retorno "aguardando": a sessao do pedido acima continua unpaid no duble
  E = 'R-aguardando'
  let consultas = 0
  page.on('request', (r) => { if (r.url().includes('/api/pedidos/confirmacao')) consultas++ })
  await page.goto(urlSucesso(s.id), { waitUntil: 'load' })
  await page.locator('main h1').waitFor(); await page.evaluate(() => document.fonts.ready); await repousa(page)
  await medirAviso(page, E, 'F3-8', COPY.aguardaTitulo, COPY.aguardaTexto)
  chk('F3-8', E, 'URL mantida, so com pagamento e session_id', page.url(), urlSucesso(s.id))
  await foto(page, 'R-aguardando')

  // F3-5 -- "consultando": a consulta fica retida pela regua; F3-12 -- falha transitoria (502) cai em "aguardando"
  E = 'R-consultando'
  const pend = []
  const reter = async (rota) => { await new Promise((ok) => pend.push(ok)); try { await rota.fulfill({ status: 502, contentType: 'application/json; charset=utf-8', body: '{"erro":"pagamento_indisponivel"}' }) } catch { /* pagina saiu */ } }
  await page.route('**/api/pedidos/confirmacao**', reter)
  await page.goto(urlSucesso(s.id), { waitUntil: 'load' })
  await page.locator('header').waitFor(); await page.evaluate(() => document.fonts.ready); await repousa(page)
  chk('F3-5', E, 'so o CardapioHeader: header | main | h1 | filhos do wrap | botoes fora do header', await page.evaluate(() => [!!document.querySelector('header'), document.querySelectorAll('main').length, document.querySelectorAll('h1').length, document.querySelector('#root > div').children.length, document.querySelectorAll('button').length - document.querySelectorAll('header button').length].join(' | ')), 'true | 0 | 0 | 1 | 0')
  comparar('K-C', await medir(page, 'K-C'), () => 'F3-5', E, ['wrap', 'header', 'header-in', 'wordmark', 'tagline'])
  chk('F3-5', E, 'URL mantida durante a consulta', page.url(), urlSucesso(s.id))
  await foto(page, 'R-consultando')
  while (pend.length) pend.shift()()
  E = 'R-falha'
  await page.locator('main h1').waitFor()
  chk('F3-12', E, 'consulta 502 -> estado "aguardando" (mesma copy, sem copy nova)', await page.evaluate(() => [document.querySelector('main h1').textContent, document.querySelector('main p').textContent, document.querySelectorAll('[role=alert]').length].join(' | ')), [COPY.aguardaTitulo, COPY.aguardaTexto, 0].join(' | '))
  chk('F3-12', E, 'URL mantida na falha transitoria', page.url(), urlSucesso(s.id))
  while (pend.length) pend.shift()()
  await page.unroute('**/api/pedidos/confirmacao**', reter)
  while (pend.length) pend.shift()()

  // achado 17 -- sair de "aguardando" pelo header: Home, URL limpa, consulta encerrada
  await page.locator('header button').first().click()
  await page.getByRole('button', { name: 'Ver o cardápio' }).waitFor()
  const c0 = consultas; await page.waitForTimeout(4600)
  chk('F3-8', 'R-saida', 'sair pelo header durante "aguardando": Home | URL limpa | consultas novas em 4,6 s', [await page.getByRole('button', { name: 'Ver o cardápio' }).count(), page.url(), consultas - c0].join(' | '), ['1', BASE + '/', '0'].join(' | '))

  // F3-9 -- pedido nao encontrado (sessao que o servidor nao criou)
  E = 'R-nao-encontrado'
  await page.goto(urlSucesso('cs_test_inexistente'), { waitUntil: 'networkidle' })
  await page.locator('main h1').waitFor(); await page.evaluate(() => document.fonts.ready); await repousa(page)
  await medirAviso(page, E, 'F3-9', COPY.naoAchouTitulo, COPY.naoAchouTexto)
  chk('F3-9', E, 'URL limpa (404 e desfecho final)', page.url(), BASE + '/')
  await foto(page, 'R-nao-encontrado')
  await page.locator('main button').click()
  chk('F3-10', E, '"Voltar para o inicio" -> Home | URL limpa', [await page.getByRole('button', { name: 'Ver o cardápio' }).count(), page.url()].join(' | '), '1 | ' + BASE + '/')

  // F3-11 -- tempo esgotado: 30 consultas sem "pago". Pagina propria com o relogio do Playwright (2 s por volta),
  // para nao esperar 60 s reais; as consultas vao ao servidor da regua (duble: sempre unpaid).
  E = 'R-tempo-esgotado'
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  try {
    const p2 = await ctx2.newPage(); vigiar(p2, vig.consoleMsgs, vig.reqs); await dublarStripe(p2, vig.fugas)
    let n2 = 0
    p2.on('request', (r) => { if (r.url().includes('/api/pedidos/confirmacao')) n2++ })
    await p2.clock.install()
    await p2.goto(urlSucesso(s.id), { waitUntil: 'load' })
    await p2.locator('main h1').waitFor()
    const h1Antes = await p2.locator('main h1').textContent()
    let voltas = 0
    while (voltas < 120 && (await p2.locator('main h1').textContent()) === h1Antes) { await p2.clock.runFor(2000); await p2.waitForTimeout(60); voltas++ }
    await p2.evaluate(() => document.fonts.ready); await repousa(p2)
    chk('F3-11', E, 'consultas ate o tempo esgotado: 30 (31 em dev: +1 do StrictMode)', n2, (v) => Number(v) === 30 || Number(v) === 31)
    await medirAviso(p2, E, 'F3-11', COPY.tempoTitulo, COPY.tempoTexto)
    chk('F3-11', E, 'URL mantida (F5 e o "checar de novo")', p2.url(), urlSucesso(s.id))
    const n3 = n2; await p2.clock.runFor(10000); await p2.waitForTimeout(200)
    chk('F3-11', E, 'depois do tempo esgotado nao ha consulta nova (10 s de relogio)', n2 - n3, 0)
    await foto(p2, 'R-tempo-esgotado')
    await p2.reload({ waitUntil: 'load' })
    await p2.locator('main h1').waitFor()
    chk('F3-11', E, 'F5 retoma a consulta (volta a "aguardando"; URL mantida)', (await p2.locator('main h1').textContent()) + ' | ' + p2.url(), COPY.aguardaTitulo + ' | ' + urlSucesso(s.id))
    await p2.locator('main button').click()
    chk('F3-10', E, '"Voltar para o inicio" -> Home | URL limpa', [await p2.getByRole('button', { name: 'Ver o cardápio' }).count(), p2.url()].join(' | '), '1 | ' + BASE + '/')
  } finally {
    await ctx2.close()
  }
}

// Prancha I: monta o ui/Input real numa pagina virtual (nada no codigo de produto), mesmo leiaute do harness
const ENTRADA_PRANCHA = [
  "import { createElement as h, useState } from 'react'",
  "import { createRoot } from 'react-dom/client'",
  "import '/src/styles/tokens.css'",
  "import { Input } from '/src/components/ui/Input.tsx'",
  "function T(p) { const [v, setV] = useState(p.v || ''); return h(Input, { id: p.id, label: p.label, placeholder: p.ph, value: v, onChange: setV, help: p.help, error: p.error, disabled: p.disabled }) }",
  "function K(p) { const [c, setC] = useState(!!p.checked); return h(Input, { kind: 'checkbox', label: 'Quero CPF na nota', checked: c, onToggle: setC, disabled: p.disabled }) }",
  "const col = (k, ch) => h('div', { key: k, style: { width: '220px' } }, ch)",
  "const ph = 'Como a gente te chama?'",
].join('\n')
const ENTRADA_RENDER = [
  "createRoot(document.getElementById('root')).render(h('div', { style: { display: 'flex', gap: '24px', flexWrap: 'wrap', padding: '24px' } },",
  "  col('a', h(T, { id: 'pnone', label: 'Seu nome', ph })), col('b', h(T, { id: 'phover', label: 'Seu nome', ph })),",
  "  col('c', h(T, { id: 'pfocus', label: 'Seu nome', ph, v: 'Ana Exemplo' })),",
  "  col('d', h(T, { id: 'perro', label: 'Telefone (com DDD)', v: '(11) 9000', error: 'Esse telefone parece incompleto — confere o DDD?' })),",
  "  col('e', h(T, { id: 'pdis', label: 'CPF', v: '123.456.789-09', disabled: true, help: 'Usado só para emitir a nota fiscal.' })),",
  "  col('f', ['cb0', 'cb1', 'cb2', 'cbh', 'cbf'].map((k) => h('div', { key: k, 'data-slot': k }, h(K, { checked: k === 'cb1', disabled: k === 'cb2' }))))))",
].join('\n')
const VID = 'virtual:paridade-input'
const VID_R = String.fromCharCode(0) + VID
const pluginPrancha = {
  name: 'paridade-prancha-input',
  resolveId(id) { return id === VID ? VID_R : null },
  load(id) { return id === VID_R ? ENTRADA_PRANCHA + '\n' + ENTRADA_RENDER : null },
  configureServer(server) {
    server.middlewares.use('/__paridade/input.html', async (req, res) => {
      const html = await server.transformIndexHtml('/__paridade/input.html', '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root"></div><script type="module" src="/@id/' + VID + '"></script></body></html>')
      res.setHeader('Content-Type', 'text/html'); res.end(html)
    })
  },
}

async function medirPrancha(page) {
  await page.goto('http://localhost:' + PORT + '/__paridade/input.html', { waitUntil: 'networkidle' })
  await page.locator('#pnone').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.mouse.move(1275, 715); await page.waitForTimeout(350)
  const base = await medir(page, 'I')
  await page.focus('#pfocus'); await page.hover('#phover'); await page.waitForTimeout(350)
  const pf = await medir(page, 'I')
  await page.focus('[data-slot="cbf"] [role=checkbox]'); await page.hover('[data-slot="cbh"] [role=checkbox]'); await page.waitForTimeout(350)
  const cbs = await medir(page, 'I')
  for (const k of Object.keys(base)) {
    if (/^in-(phover|pfocus)/.test(k)) base[k] = pf[k]
    if (/^(cbh|cbf)/.test(k)) base[k] = cbs[k]
  }
  comparar('I', base, linhaPrancha)
  await page.mouse.move(1275, 715)
  await extrasInput(page, 'I', '#pnone')
  chk(35, 'I', 'desabilitado: cursor not-allowed, disabled, sem hover', (await page.hover('#pdis', { force: true }), await page.waitForTimeout(350), await css(page, '#pdis', ['cursor', 'border-top-color'])) + ' ' + await page.evaluate(() => document.getElementById('pdis').disabled), 'not-allowed ' + C.soft + ' true')
  await page.hover('[data-slot="cb1"] [role=checkbox]'); await page.waitForTimeout(350)
  chk(39, 'I', 'checkbox marcado + hover: sem sombra, borda inalterada', await css(page, '[data-slot="cb1"] [role=checkbox]', ['box-shadow', 'border-top-color']), 'none ' + C.primary)
  await page.mouse.move(1275, 715)
  await page.click('[data-slot="cb2"] span', { force: true })
  chk(41, 'I', 'checkbox desabilitado: nao alterna, cursor not-allowed', await page.evaluate(() => { const b = document.querySelector('[data-slot="cb2"] [role=checkbox]'); return b.getAttribute('aria-checked') + ' ' + getComputedStyle(b).cursor + ' ' + getComputedStyle(b.nextElementSibling).cursor }), 'false not-allowed not-allowed')
  await page.click('[data-slot="cb0"] span')
  chk(42, 'I', 'clicar no rotulo alterna; role checkbox + aria-label', await page.evaluate(() => { const b = document.querySelector('[data-slot="cb0"] [role=checkbox]'); return [b.tagName, b.getAttribute('aria-checked'), b.getAttribute('aria-label')].join(' ') }), 'BUTTON true Quero CPF na nota')
  chk(38, 'I', 'marca do checkbox: ✓ Karla 14px 700 lh 1 --text-on-primary', await page.evaluate(() => { const b = document.querySelector('[data-slot="cb1"] [role=checkbox]'); const c = getComputedStyle(b); return [b.textContent, c.fontFamily.split(',')[0], c.fontSize, c.fontWeight, c.lineHeight, c.color].join(' ') }), '✓ Karla 14px 700 14px ' + C.onPrimary)
  chk(36, 'I', 'checkbox: transicao .15s', await css(page, '[data-slot="cb0"] [role=checkbox]', ['transition-duration']), '0.15s, 0.15s, 0.15s')
  chk(30, 'I', 'placeholder: regra unica no documento (5 Inputs)', await page.evaluate(() => Array.from(document.querySelectorAll('style')).filter((s) => s.textContent.includes('.dm-input::placeholder')).length), '1')
  await page.mouse.move(1275, 715); await page.evaluate(() => document.activeElement && document.activeElement.blur())
  await foto(page, 'I')
}

async function main() {
  // mode 'e2e': vite.config.ts nao le o .env e o plugin injeta o gateway duble -- a regua nunca fala com o Stripe
  const server = await createServer({ mode: 'e2e', server: { port: PORT, strictPort: true }, logLevel: 'silent', plugins: [pluginPrancha] })
  if (server.config.mode !== 'e2e') { await server.close(); throw new Error('regua fora do mode e2e: abortada antes de qualquer clique em "Confirmar pedido"') }
  await server.listen()
  const browser = await chromium.launch()
  const consoleMsgs = []
  const reqs = []
  const fugas = []
  // log do servidor (o plugin roda neste processo e so escreve por console.error, com codigo fixo)
  const logServidor = []
  const errOriginal = console.error
  console.error = (...a) => { logServidor.push(a.map(String).join(' ')) }
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    vigiar(page, consoleMsgs, reqs)
    await dublarStripe(page, fugas)
    await page.goto('http://localhost:' + PORT + '/', { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    chk('-', 'ambiente', 'fontes Young Serif + Karla carregadas', await page.evaluate(() => document.fonts.check('16px "Young Serif"') + ' ' + document.fonts.check('16px Karla')), 'true true')
    chk('F3-4', 'ambiente', 'servidor da regua em mode e2e (gateway duble, sem .env)', server.config.mode, 'e2e')
    const url0 = page.url()
    const card = (n) => page.locator('main div').filter({ has: page.getByRole('heading', { name: n }) }).filter({ has: page.getByRole('button', { name: 'Adicionar', exact: true }) }).last()
    const add = async (n, tam) => { if (tam) await card(n).getByRole('button', { name: new RegExp('^' + tam) }).click(); await card(n).getByRole('button', { name: 'Adicionar', exact: true }).click() }
    const finalizar = async () => { await page.getByRole('button', { name: 'Finalizar pedido' }).click(); await page.getByRole('heading', { name: /^Quase lá/ }).waitFor() }

    await page.getByRole('button', { name: 'Ver o cardápio' }).click()
    await add('Margherita da casa'); await add('Calabresa da Dona', 'G')
    await repousa(page)
    await medirCI(page); await foto(page, 'CI')

    await finalizar(); await repousa(page)
    let app = await medir(page, 'K-V')
    comparar('K-V', app); hints('K-V', app); await extrasForm(page, 'K-V', app); await extrasKV(page, app)
    await foto(page, 'K-V')

    await page.getByLabel('Telefone (com DDD)').pressSequentially('119000')
    await page.getByRole('checkbox', { name: 'Quero CPF na nota' }).click()
    await page.getByLabel('CPF', { exact: true }).pressSequentially('12345678900')
    await page.getByRole('button', { name: /^Confirmar pedido/ }).click()
    await repousa(page)
    app = await medir(page, 'K-E')
    comparar('K-E', app); await extrasForm(page, 'K-E', app); await extrasKE(page)
    await foto(page, 'K-E')
    chk('F3-2', 'K-E', 'tentativa com erros de validacao nao envia nada ao servidor (POSTs em /api)', reqs.filter((r) => r.url.includes('/api/')).length, 0)

    await page.getByRole('button', { name: /Voltar ao card/ }).click()
    await finalizar()
    await page.getByLabel('Seu nome').fill('Ana Exemplo')
    await page.getByLabel('Telefone (com DDD)').pressSequentially('11900000000')
    await page.getByRole('checkbox', { name: 'Quero CPF na nota' }).click()
    await page.getByLabel('CPF', { exact: true }).pressSequentially('12345678909')
    await repousa(page)
    app = await medir(page, 'K-P')
    comparar('K-P', app); hints('K-P', app); await extrasForm(page, 'K-P', app); await extrasKP(page)
    await foto(page, 'K-P')

    // F3-2, F3-6, T.5: "enviando" e erro de envio, com o POST retido pela regua (nenhum pedido criado)
    await medirEnvio(page, app)
    await repousa(page)

    // K-C pelo fluxo novo (T11): pagina do Stripe dublada -> webhook assinado -> success_url na porta da regua
    const pago = await irAoStripeDuble(page)
    chk('F3-4', 'K-C', 'clique em Confirmar leva a pagina DUBLADA do Stripe (sessao do gateway duble)', pago.id, /^cs_test_e2e_\d+$/)
    chk('F3-4', 'K-C', 'webhook checkout.session.completed (paid, 10500, brl) assinado com o segredo ficticio -> 200', await enviarWebhook(server, pago.id, 10500), 200)
    await page.goto(urlSucesso(pago.id), { waitUntil: 'networkidle' })
    await page.getByText('Sua pizza já vai pro forno!').waitFor()
    await page.evaluate(() => document.fonts.ready)
    await repousa(page)
    app = await medir(page, 'K-C')
    comparar('K-C', app); hints('K-C', app); await extrasKC(page, app)
    chk('F3-4', 'K-C', 'URL limpa no desfecho pago', page.url(), url0)
    await foto(page, 'K-C')

    await page.getByRole('button', { name: 'Voltar para o início' }).click()
    chk(62, 'K-C', 'Voltar para o inicio -> Home (P-2)', await page.getByRole('button', { name: 'Ver o cardápio' }).count(), 1)
    await page.getByRole('button', { name: 'Ver o cardápio' }).click()
    chk(63, 'CV', 'carrinho esvaziou ao confirmar', await page.getByRole('complementary').getByText('Nenhuma pizza ainda').count(), 1)
    await add('Margherita da casa'); await add('Margherita da casa')
    await finalizar(); await repousa(page)
    app = await medir(page, 'K-$')
    await extrasKdin(page, app)
    await foto(page, 'K-$')
    chk(4, 'K-$', 'URL final = URL inicial (sem router; a URL de retorno do pagamento foi limpa)', page.url(), url0)
    chk(64, 'K-$', 'nada persiste (localStorage/sessionStorage vazios)', await page.evaluate(() => localStorage.length + ' ' + sessionStorage.length), '0 0')

    // estados novos do retorno do pagamento (F3-5, F3-7 a F3-13)
    await medirRetornos(browser, page, server, { add, finalizar }, { consoleMsgs, reqs, fugas })

    await medirPrancha(page)
  } finally {
    console.error = errOriginal
    await browser.close()
    await server.close()
  }

  // LGPD e Stripe (Feature 3): URLs, corpos, console, log do servidor e requisicoes a familia stripe
  const tem = (s) => DADOS_PESSOAIS.filter((d) => s.includes(d))
  const urlsRuins = reqs.filter((r) => { let dec = r.url; try { dec = decodeURIComponent(r.url) } catch { /* fica a crua */ } return tem(r.url).length || tem(dec).length })
  chk('F3-LGPD', 'geral', 'requisicoes com dado pessoal na URL (crua ou decodificada), de ' + reqs.length, urlsRuins.length, 0)
  const comCorpo = [...new Set(reqs.filter((r) => tem(r.corpo).length).map((r) => r.m + ' ' + new URL(r.url).pathname))]
  chk('F3-LGPD', 'geral', 'unico lugar por onde nome/telefone/CPF saem do navegador', comCorpo.join(' ; '), 'POST /api/pedidos')
  const externos = [...new Set(reqs.map((r) => new URL(r.url).host).filter((h) => h !== 'localhost:' + PORT))].sort()
  chk('F3-3', 'geral', 'hosts externos pedidos pelo navegador (relato; checkout.stripe.com e respondido pela regua)', externos.join(' '), () => true, 'derivado')
  chk('F3-3', 'geral', 'requisicoes a *.stripe.com fora da pagina dublada (abortadas)', fugas.length + (fugas.length ? ' ' + fugas.join(' ') : ''), '0')
  chk('F3-LGPD', 'geral', 'console do navegador com nome/telefone ficticios', consoleMsgs.filter((s) => s.includes('Ana Exemplo') || s.includes('90000-0000') || s.includes('11900000000')).length, 0)
  chk('F3-LGPD', 'geral', 'log do servidor: linhas fora do formato "[pagamento] <codigo fixo>" ou com dado pessoal, de ' + logServidor.length, logServidor.filter((s) => !/^\[pagamento\] [a-z_]+( [A-Za-z0-9_-]+\/[A-Za-z0-9_-]+)?$/.test(s) || tem(s).length || RX_CPF.test(s)).length, 0)

  const comCpf = consoleMsgs.filter((s) => RX_CPF.test(s))
  console.log('console do navegador: ' + consoleMsgs.length + ' mensagem(ns); com padrao de CPF/telefone: ' + comCpf.length)
  for (const s of consoleMsgs) console.log('  ' + esconde(s))
  console.log('log do servidor da regua: ' + logServidor.length + ' linha(s)')
  for (const s of logServidor) console.log('  ' + esconde(s))
  const falhas = results.filter((x) => !x.ok && x.tipo === 'implementa')
  const der = results.filter((x) => x.tipo === 'derivado')
  const okImpl = results.filter((x) => x.ok && x.tipo === 'implementa').length
  const novas = results.filter((x) => /^(F3-|T\.5)/.test(String(x.linha))).length
  console.log('\nverificacoes: ' + results.length + ' | implementa ok: ' + okImpl + ' | divergencias implementa: ' + falhas.length + ' | derivado/nao verificado: ' + der.length)
  console.log('  inventario F2 (linhas 1-71): ' + (results.length - novas) + ' | inventario F3 (pagamento, F3-n e T.5): ' + novas)
  if (process.env.PARIDADE_DETALHE) {
    console.log('\n-- detalhe das medidas da Feature 3 (PARIDADE_DETALHE)')
    for (const x of results.filter((y) => /^(F3-|T\.5)/.test(String(y.linha)))) console.log('  [' + (x.ok ? 'ok' : 'DIVERGE') + '] ' + x.linha + ' ' + x.estado + ' ' + x.desc + ': app=' + esconde(x.actual) + ' | esperado=' + esconde(x.expected))
  }
  console.log('\n-- derivado / nao verificado (relato, nao reprova)')
  for (const x of der) console.log('  [' + (x.ok ? 'bate' : 'DIFERE') + '] L' + x.linha + ' ' + x.estado + ' ' + x.desc + ': app=' + esconde(x.actual) + ' | inventario=' + esconde(x.expected))
  if (falhas.length) {
    console.log('\n-- DIVERGENCIAS (linhas implementa)')
    for (const x of falhas) console.log('  L' + x.linha + ' ' + x.estado + ' ' + x.desc + ': app=' + esconde(x.actual) + ' | inventario=' + esconde(x.expected))
  }
  if (comCpf.length) console.log('\nCPF/telefone no console do navegador: FALHA')
  process.exit(falhas.length || comCpf.length ? 1 : 0)
}

main().catch((e) => { console.error(esconde(e && e.stack ? e.stack : e)); process.exit(2) })
