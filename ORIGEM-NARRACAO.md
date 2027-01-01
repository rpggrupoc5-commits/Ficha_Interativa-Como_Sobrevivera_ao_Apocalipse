# Narração local opcional

O efeito grave de fundo foi criado para este projeto na função grave de voz-local.js.
O navegador gera duas ondas senoidais descendentes, inicialmente em 76 e 151 Hz, com uma envoltória de até 3,5 segundos.
Origem integralmente sintética, sem gravação, amostra, música ou voz de referência.
O efeito grave original fica disponibilizado sob [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), inclusive para uso comercial.

A pronúncia é produzida em tempo de execução pelo sintetizador que o navegador identifica como local.
A licença do efeito não abrange as vozes instaladas. Os termos de cada voz dependem do fornecedor.
O eco no modo COMPLETO é uma repetição mais baixa da última palavra, pois a interface de síntese não fornece os dados de áudio para um efeito de atraso.

A narração e a chamada de iniciativa começam desligadas. Em Narração, desmarque Ativar neste aparelho para interromper as falas e ocultar os alto-falantes.
A pronúncia fica no armazenamento local do navegador por ID de personagem. Apague o texto para voltar a ler o nome.
O idioma inicial acompanha o idioma da página entre os quatro suportados. O seletor altera somente a narração.
O volume respeita o canal de entrada da ficha ou do painel e, na iniciativa, o sinal da vez.
A narração aguarda a fila de transições. Rádio, comunicador e SoundPads têm prioridade e cancelam a fala.

Para retirar a interface e o locutor, remova as referências a narracao.css e narracao.js no index.html.
Os pontos de integração são opcionais. Não há campo novo na ficha ou no Firestore.
