# Interface cinematográfica

A branch `codex/interface-cinematografica` parte do commit `7a9bde4` de `main`. O [brief](BRIEF.md) e a [especificação](SPEC.md) registram o escopo. A prévia local está em http://localhost:8421/.

## Implementação

- Carrossel de nove seções no topo da ficha, com setas, rolagem por toque e foco no destino. Cofre, Diário e Talentos abrem quando escolhidos. A posição dos painéis e os controles internos foram preservados.
- Atmosfera azul para a ficha, âmbar no Arsenal e verde no Rádio. Cinzas, poeira e brasas são desenhadas uma vez em Canvas 2D. A camada tem `pointer-events: none` e o movimento das partículas fica suspenso durante a rolagem da página.
- GSAP 3.15.1 com ScrollTrigger destaca a seção no deslocamento nativo da página. Ponteiro de mouse inclina cartões, imagens de itens, retrato e molduras. O modo de movimento reduzido e a preferência Efeitos visuais desligam os movimentos adicionados.
- Som da interface, sintetizado com Web Audio, tem controle separado e preferência local. Os canais existentes de dados, alertas do rádio e mídia da mesa continuam sob seus controles originais.
- Os arquivos de Firebase, sincronização, regras, dados, física, escala e temas estão iguais aos do commit de origem.

## Validação no Chrome

- **Ficha, 1440 × 900 e 390 × 844 com toque** — cadastro de item com imagem, edição e reabertura no Cofre. Cadastro de arma pelo modal, aumento e redução de munição, rolagem de `2d6+1` com canvas 3D e resultado. Atalho do Arsenal, iluminação âmbar e alternância do som da interface.
- **Central do Mestre, desktop e celular emulado** — os sete atalhos abriram e retornaram à Visão Geral. Rolagem restrita ao Mestre com canvas 3D. Os novos botões permanecem dentro da tela.
- **320 px e movimento reduzido** — sem rolagem horizontal na página, partículas desligadas e Diário abre pelo carrossel.
- **Capturas inspecionadas** — `.git/qa/desktop-ficha.png`, `.git/qa/celular-ficha.png`, `.git/qa/desktop-mestre.png` e `.git/qa/celular-mestre.png`. Evidências da rolagem em `.git/qa/desktop-dados.png` e `.git/qa/celular-dados.png`.
- **Limite da validação** — os fluxos autenticados usaram dados de teste e um substituto local para o Firebase. Nenhuma escrita em produção. A entrega entre contas reais e a fluidez em aparelho físico não foram verificadas.
- **Verificador geral da skill** — na rota inicial, reportou falhas de estrutura preexistente (múltiplos títulos, link de atalho ausente, foco e alvos legados), peso de arquivos do projeto, dependências originais de outros CDNs, variação de imagem no modo reduzido e seleção de título em modo sem WebGL. O arquivo `salvar_auto.mp3` já era solicitado, mas está ausente do commit de origem e retorna 404. O relatório bruto está em `.git/qa/check/site-report.json`.

## Desempenho

- Durante a animação de dois D6, a mediana foi de 16,7 ms por quadro e o p95 foi de 16,8 ms no computador e no celular emulado. Essa amostra rodou sem a redução artificial de CPU.
- Na rolagem vertical da página, o p95 variou entre 50 e 167 ms no computador e entre 50 e 100 ms no celular emulado com CPU reduzida a 4×. Na comparação com a versão de origem, a página base também apresentou picos acima dos 16,7 ms esperados a 60 FPS. Portanto, 60 FPS constantes na página inteira não foram atingidos neste ambiente.
- Chrome 158 com Intel UHD 620. As medições não equivalem a um teste em celular físico.
- As cores de texto do novo carrossel foram verificadas contra os pontos mais claros dos degradês. O texto secundário do cartão azul ativo tem contraste de 4,73:1 e o título tem 6,86:1.

## Créditos

Papel, rádio e texturas da aplicação são os recursos existentes do projeto. A atmosfera nova é desenhada em código. GSAP e ScrollTrigger são carregados do jsDelivr na versão fixa 3.15.1 sob a [licença do GSAP](https://gsap.com/standard-license/). As tipografias e os ícones existentes continuam a usar as dependências já configuradas no projeto.
