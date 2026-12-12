const categoriasImagem = {
    comida: '🥫', bebida: '🧴', remedio: '💊', arma_branca: '⚔️', arma_de_fogo: '🎯', item_aleatorio: '📦'
};

const pesoItens = itens => itens.reduce((total, item) =>
    total + (Number(item?.dados?.qtd) || 1) * (Number(String(item?.dados?.peso || '0').replace(',', '.')) || 0), 0);

const ehCofre = item => /^COFRE:\d+$/.test(item?.posicao || '');

export function posicaoLivreCofre(itens, dados) {
    const cofre = itens.filter(ehCofre);
    const ocupados = new Set(cofre.map(item => item.posicao));
    const livre = Array.from({ length: 12 }, (_, i) => 'COFRE:' + i).find(posicao => !ocupados.has(posicao));
    if (cofre.length >= 12 || !livre) throw new Error('O cofre do destinatário está cheio.');
    if (pesoItens([...cofre, { dados }]) > 100 + 1e-9) {
        throw new Error('O cofre do destinatário ultrapassaria o limite de 100 kg.');
    }
    return livre;
}

export function preservarEntregasDoCofre(locais, remotos, entregasVistas) {
    const recebidos = remotos.filter(item => ehCofre(item) && item.entregaLootId && !entregasVistas.has(item.entregaLootId));
    if (!recebidos.length) return locais;
    const ocupados = new Set(locais.map(item => item.posicao));
    if (recebidos.some(item => ocupados.has(item.posicao))) {
        throw new Error('O Mestre enviou um item para um espaço que você também editou. Atualize a ficha antes de editar esse espaço.');
    }
    const itens = [...locais, ...recebidos];
    const cofre = itens.filter(ehCofre);
    if (cofre.length > 12 || pesoItens(cofre) > 100 + 1e-9) {
        throw new Error('Chegou um item do Mestre e o cofre atingiu o limite. Atualize a ficha antes de guardar mais itens.');
    }
    return itens;
}

// Cada entrada aponta para um arquivo conferido para o item exato do catálogo.
const fotosCommons = new Map([
    ['maçã', 'File:Red apple on white background.jpg'],
    ['banana', 'File:Banana fruit on white background.jpg'],
    ['café em grãos', 'File:Roasted coffee beans.jpg'],
    ['batata doce', 'File:Sweet Potatos.jpg']
]);

function imagemDaCategoria(item) {
    const tela = document.createElement('canvas');
    tela.width = tela.height = 192;
    const desenho = tela.getContext('2d');
    const fundo = desenho.createLinearGradient(0, 0, 192, 192);
    fundo.addColorStop(0, '#56583b');
    fundo.addColorStop(1, '#23251c');
    desenho.fillStyle = fundo;
    desenho.fillRect(0, 0, 192, 192);
    desenho.strokeStyle = '#bda477';
    desenho.lineWidth = 3;
    desenho.strokeRect(8, 8, 176, 176);
    desenho.font = '74px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    desenho.textAlign = 'center';
    desenho.textBaseline = 'middle';
    desenho.fillText(categoriasImagem[item.categoria] || categoriasImagem.item_aleatorio, 96, 77);
    desenho.font = 'bold 22px sans-serif';
    desenho.fillStyle = '#fff1d9';
    desenho.fillText(item.nome, 96, 139, 158);
    return tela.toDataURL('image/webp', 0.72);
}

async function baixarMiniatura(url, signal) {
    const origem = new URL(url, location.href);
    const origensPermitidas = [location.origin, 'https://upload.wikimedia.org', 'https://thumb.wikimedia.org'];
    if (!origensPermitidas.includes(origem.origin)) return '';
    const resposta = await fetch(origem.href, { signal, credentials: 'omit' });
    if (!resposta.ok || !/^image\/(jpeg|png|webp|avif)(;|$)/i.test(resposta.headers.get('content-type') || '')) return '';
    const arquivo = await resposta.blob();
    if (arquivo.size > 2 * 1024 * 1024) return '';
    const imagem = await createImageBitmap(arquivo);
    try {
        const escala = Math.min(1, 210 / Math.max(imagem.width, imagem.height));
        const tela = document.createElement('canvas');
        tela.width = Math.max(1, Math.round(imagem.width * escala));
        tela.height = Math.max(1, Math.round(imagem.height * escala));
        tela.getContext('2d').drawImage(imagem, 0, 0, tela.width, tela.height);
        const miniatura = tela.toDataURL('image/webp', 0.7);
        return miniatura.length <= 32000 ? miniatura : '';
    } finally {
        imagem.close();
    }
}

function textoDosMetadados(valor) {
    return new DOMParser().parseFromString(String(valor || ''), 'text/html').body.textContent.trim();
}

async function fotoConferida(nomeArquivo, signal) {
    const consulta = new URLSearchParams({
        action: 'query', titles: nomeArquivo, prop: 'imageinfo', iiprop: 'url|extmetadata',
        iiurlwidth: '250', format: 'json', formatversion: '2', origin: '*'
    });
    const resposta = await fetch('https://commons.wikimedia.org/w/api.php?' + consulta, { signal, credentials: 'omit' });
    if (!resposta.ok) return null;
    const json = await resposta.json();
    const pagina = json.query?.pages?.find(arquivo => arquivo.title === nomeArquivo);
    const info = pagina?.imageinfo?.[0];
    const meta = info?.extmetadata;
    const licenca = meta?.License?.value;
    const cc0 = licenca === 'cc0' || licenca === 'cc-zero';
    const dominioPublico = licenca === 'pd' && meta?.Copyrighted?.value === 'False';
    const autor = textoDosMetadados(meta?.Artist?.value);
    const atribuicao = licenca === 'cc-by-4.0' && autor && autor.length <= 90;
    if (!dominioPublico && !cc0 && !atribuicao) return null;
    if (!info?.thumburl || !Number.isInteger(pagina.pageid)) return null;

    const img = await baixarMiniatura(info.thumburl, signal);
    if (!img) return null;
    const nomeLicenca = atribuicao
        ? 'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ (miniatura redimensionada)'
        : cc0 ? 'CC0' : 'domínio público';
    const fonte = 'https://commons.wikimedia.org/?curid=' + pagina.pageid;
    const credito = ['Imagem do Wikimedia Commons', autor.slice(0, 90), nomeLicenca, fonte].filter(Boolean).join(' · ');
    return { img, credito };
}

export async function imagemParaLoot(item, limiteImagem = 900 * 1024) {
    if (item.imagemAnexada) {
        const imagem = item.imagem;
        if (typeof imagem === 'string' && imagem.length <= limiteImagem
            && /^data:image\/(?:gif|png|jpeg|webp|avif);base64,/i.test(imagem)) {
            return { img: imagem, credito: '' };
        }
        throw new Error('Não foi possível preparar a imagem escolhida. Anexe o arquivo novamente.');
    }
    const tempo = new AbortController();
    const limite = setTimeout(() => tempo.abort(), 4000);
    try {
        if (item.imagem) {
            if (/^data:image\//i.test(item.imagem)) {
                const resposta = await fetch(item.imagem, { signal: tempo.signal });
                const arquivo = await resposta.blob();
                if (arquivo.size <= 15 * 1024 * 1024) {
                    const bitmap = await createImageBitmap(arquivo);
                    try {
                        const escala = Math.min(1, 210 / Math.max(bitmap.width, bitmap.height));
                        const tela = document.createElement('canvas');
                        tela.width = Math.max(1, Math.round(bitmap.width * escala));
                        tela.height = Math.max(1, Math.round(bitmap.height * escala));
                        tela.getContext('2d').drawImage(bitmap, 0, 0, tela.width, tela.height);
                        const miniatura = tela.toDataURL('image/webp', 0.7);
                        if (miniatura.length <= 32000) return { img: miniatura, credito: '' };
                    } finally {
                        bitmap.close?.();
                    }
                }
            } else {
                const img = await baixarMiniatura(item.imagem, tempo.signal).catch(() => '');
                if (img) return { img, credito: '' };
            }
        }

        const nomeArquivo = fotosCommons.get(item.nome.trim().normalize('NFC').toLocaleLowerCase('pt-BR'));
        if (nomeArquivo) {
            const foto = await fotoConferida(nomeArquivo, tempo.signal);
            if (foto) return foto;
        }
    } catch {
        // A imagem padrão mantém o envio disponível sem conexão com o catálogo.
    } finally {
        clearTimeout(limite);
    }
    return { img: imagemDaCategoria(item), credito: '' };
}

const aspectoDoLoot = {
    "Maçã": "maçã vermelha inteira, com casca suavemente brilhante, pequeno talo e variação natural de cor",
    "Banana": "banana amarela inteira com casca, curvatura suave e poucas pintas marrons",
    "Barra de Proteína": "barra retangular dentro de um invólucro metalizado fosco, com as pontas lacradas",
    "Lata de Feijoada": "lata de aço cilíndrica e fechada, com tampa metálica e uma ilustração discreta de feijão preto",
    "Ração Militar": "pacote individual achatado de ração, em plástico fosco verde-oliva com costuras lacradas",
    "Macarrão Instantâneo": "pacote plástico lacrado e retangular, com o contorno ondulado do bloco de macarrão por baixo",
    "Atum Enlatado": "lata baixa e redonda de atum, com anel de abertura na tampa e rótulo azul simples",
    "Pacote de Bolacha": "pacote comprido de bolachas redondas, em plástico marrom claro com as pontas dobradas",
    "Chocolate Amargo": "barra retangular de chocolate escuro, dentro de uma embalagem de papel com uma ponta aparecendo",
    "Lata de Milho": "lata cilíndrica fechada, com tampa de metal e ilustração de grãos de milho amarelo",
    "Batata Doce": "batata-doce inteira, de casca arroxeada e terrosa, formato irregular e pontas estreitas",
    "Ovo Cozido": "ovo cozido inteiro com casca clara e opaca, sem corte ou prato",
    "Carne Seca": "porção individual de carne seca em embalagem transparente, com fibras escuras e bordas irregulares",
    "Queijo Fatiado": "pacote raso e transparente de fatias quadradas de queijo amarelo-claro empilhadas",
    "Pão de Forma": "pão retangular já fatiado, com crosta dourada dentro de um saco transparente fechado",
    "Sopa em Pó": "sachê plano e lacrado, ilustrado com uma tigela de sopa, sem tigela fora da embalagem",
    "Salgadinho": "pacote inflado de salgadinhos, feito de filme plástico fosco com selagem nas duas pontas",
    "Mel em Pote": "pote de vidro fechado, com mel âmbar translúcido e tampa metálica redonda",
    "Café em Grãos": "embalagem de café em papel pardo com dobra lacrada e pequena janela de grãos torrados",
    "Leite em Pó": "lata de leite em pó fechada, com tampa plástica clara e rótulo branco e azul",
    "Água Mineral": "garrafa de plástico transparente com água límpida, tampa lacrada e rótulo discreto",
    "Refrigerante": "lata de alumínio fechada, com anel de abertura e faixa colorida sem marca",
    "Suco de Caixinha": "caixa cartonada pequena e retangular, com canudo lacrado preso do lado de fora",
    "Cerveja Enlatada": "lata cilíndrica de alumínio, com tampa de puxar e rótulo âmbar sem marca",
    "Bebida Energética": "lata alta e estreita de alumínio, com contraste entre grafite e uma faixa vibrante",
    "Whisky": "garrafa de vidro espesso e ombros quadrados, fechada, com líquido âmbar visível",
    "Vinho": "garrafa de vidro verde-escuro, corpo cilíndrico largo, gargalo estreito e cápsula sobre a rolha",
    "Café Gelado": "garrafinha fechada com bebida de café marrom, tampa de rosca e marcas de condensação",
    "Chá em Garrafa": "garrafa transparente com chá âmbar, tampa de rosca e pequenas gotas de condensação",
    "Leite UHT": "caixa de leite branca de papel cartonado, formato alto e retangular, com tampa de rosca",
    "Achocolatado": "caixa individual marrom e bege, com canudo embalado preso na face lateral",
    "Água com Gás": "garrafa transparente com pequenas bolhas na água, tampa com lacre e rótulo claro",
    "Vodka": "garrafa alta de vidro translúcido, com líquido incolor e tampa de rosca",
    "Cachaça": "garrafa de vidro de ombros arredondados, com líquido claro e tampa simples",
    "Licor": "garrafa baixa e decorativa de vidro, com bebida escura translúcida e gargalo curto",
    "Champanhe": "garrafa de vidro verde espesso, com corpo largo e gargalo coberto por papel metálico",
    "Guaraná": "lata de guaraná em alumínio, com faixa verde e ilustração de frutos vermelhos de guaraná",
    "Suco de Uva": "garrafa transparente com suco roxo-escuro e rótulo com ilustração simples de uvas",
    "Isotônico": "garrafa plástica translúcida, com sulcos laterais, tampa esportiva fechada e bebida azul-clara",
    "Bebida Láctea": "frasco individual baixo de plástico branco, com tampa lacrada e faixa pastel",
    "Dipirona": "caixa retangular de papel branco de farmácia, com uma cartela prateada de comprimidos parcialmente visível",
    "Curativo": "envelope individual branco, plano e lacrado, com o contorno de um curativo adesivo",
    "Paracetamol": "caixa pequena de papel claro com faixa azul e uma cartela de comprimidos visível ao lado da abertura",
    "Ibuprofeno": "embalagem de papel branco com faixa laranja e cartela de comprimidos de alumínio",
    "Bandagem Elástica": "rolo compacto de tecido bege, com textura trançada, dentro de um invólucro transparente",
    "Álcool em Gel": "frasco transparente com gel incolor, bolhas pequenas e tampa articulada fechada",
    "Soro Fisiológico": "frasco de plástico translúcido com líquido límpido e tampa branca lacrada",
    "Kit de Sutura": "estojo médico fino e fechado, com fecho e símbolo de primeiros socorros discreto",
    "Antibiótico": "caixa pequena de medicamento sem marca, com cartela prateada parcialmente visível",
    "Analgésico": "cartela retangular de alumínio prateado com comprimidos redondos brancos sob bolhas transparentes",
    "Antialérgico": "caixa de papel branco com faixa violeta e cartela compacta de comprimidos",
    "Descongestionante": "frasco nasal de plástico branco, com bico protegido por tampa translúcida",
    "Pomada Cicatrizante": "tubo metálico de pomada, branco e verde-claro, com tampa de rosca e ponta dobrada",
    "Termômetro": "termômetro digital fino de plástico claro, com visor pequeno e ponta arredondada",
    "Máscara Cirúrgica": "máscara azul-clara de tecido com pregas e dois elásticos brancos, vista aberta",
    "Luvas de Látex": "embalagem individual rasa com luvas de látex claras dobradas, visíveis pelo plástico",
    "Atadura Gessada": "rolo branco de atadura de textura áspera, embalado em plástico transparente",
    "Injeção de Adrenalina": "autoinjetor cenográfico com corpo plástico cilíndrico e tampa protetora fechada",
    "Xarope para Tosse": "frasco de vidro âmbar, fechado com tampa branca e rótulo sem marca",
    "Colírio": "frasquinho vertical de plástico, com bico protegido por tampa curta de rosca",
    "Faca de Combate": "réplica cenográfica de faca, com lâmina reta em metal cinza e empunhadura escura",
    "Canivete Suíço": "canivete cenográfico pequeno e fechado, com laterais vermelhas brilhantes",
    "Soco-Inglês": "adereço metálico compacto de silhueta arredondada e quatro aberturas circulares",
    "Bastão Retrátil": "bastão cenográfico preto e fechado, em perfil, com empunhadura texturizada",
    "Taser": "réplica cenográfica compacta em plástico preto, fotografada de lado e sem faíscas",
    "Spray de Pimenta": "frasco cenográfico cilíndrico pequeno, de metal fosco e tampa protetora fechada",
    "Faca de Arremesso": "réplica cenográfica estreita, com silhueta de lâmina e cabo escuro simples",
    "Foice": "foice cenográfica com cabo de madeira envelhecida e uma lâmina crescente escura",
    "Arco Leve": "arco cenográfico delicado de madeira clara, visto de perfil, com curva inteira e uma única corda visível",
    "Arco Pesado": "arco cenográfico de madeira escura, perfil robusto e curvado, com uma única corda claramente visível",
    "Besta Leve": "réplica cenográfica de balestra (crossbow), com corpo alongado de madeira e arco transversal visível em vista de três quartos",
    "Besta Pesada": "réplica cenográfica de balestra robusta (crossbow), com corpo espesso de madeira escura e arco transversal em vista de três quartos",
    "Clava": "clava cenográfica de madeira áspera, grossa numa ponta e mais estreita na empunhadura",
    "Cutelo": "cutelo cenográfico de lâmina larga e retangular, metal fosco e cabo de madeira escura",
    "Faca de Sobrevivência": "réplica cenográfica de faca de lâmina larga e cabo de textura escura, inteira e de perfil",
    "Bastão de Metal": "bastão cilíndrico cenográfico de aço fosco, com extremidades arredondadas e pequenos riscos",
    "Porrete": "porrete cenográfico simples de madeira, despontado, com veio visível e silhueta assimétrica",
    "Tonfa": "tonfa cenográfica de madeira escura com silhueta lateral em T",
    "Baioneta": "réplica cenográfica de baioneta metálica, com lâmina alongada e empunhadura simples",
    "Machadinha": "machadinha cenográfica compacta, com cabeça de metal escuro e cabo curto de madeira clara",
    "Machado de Bombeiro": "machado cenográfico de bombeiro, com cabeça vermelha gasta e cabo comprido de madeira",
    "Espada Longa": "espada cenográfica com lâmina reta prateada, guarda em cruz escura e cabo opaco",
    "Machete": "facão cenográfico com lâmina alongada e larga, aço sem brilho e cabo de madeira escura",
    "Sabre": "sabre cenográfico com lâmina curva prateada, guarda arredondada e cabo escuro",
    "Lança": "lança cenográfica (spear), com haste única espessa, de madeira visível, e ponta metálica triangular. Mostre da base à ponta em diagonal",
    "Lança Pesada": "lança cenográfica robusta (heavy spear), com haste grossa de madeira escura e ponta larga metálica visível",
    "Navalha": "navalha cenográfica de perfil, com cabo liso escuro e metal fosco",
    "Bengala-Espada": "bengala-espada cenográfica de madeira escura, com silhueta de bengala fechada e punho curvo",
    "Corrente": "corrente de elos ovais de metal grosso e fosco, disposta em curva sobre a superfície",
    "Mangual": "adereço cenográfico com cabo de madeira, corrente curta e terminal arredondado de metal",
    "Katana": "katana cenográfica com lâmina longa ligeiramente curva, guarda discreta e cabo escuro texturizado",
    "Kukri": "faca kukri cenográfica de lâmina larga, arqueada para a frente, com empunhadura de madeira marrom",
    "Kama": "kama cenográfico (Japanese sickle), uma pequena foice de lâmina curva e cabo curto de madeira",
    "Nunchaku": "nunchaku cenográfico com dois bastões curtos de madeira escura, exibidos em V",
    "San-chaku": "adereço cenográfico de três seções, com três bastões de madeira visíveis dispostos em zigue-zague",
    "Picareta": "picareta cenográfica com cabeça de metal curvada nas extremidades e cabo comprido de madeira",
    "Marreta": "marreta com cabeça maciça de aço retangular e cabo grosso, inteira em vista de três quartos",
    "Motosserra Pequena": "motosserra cenográfica compacta, com carcaça laranja gasta, alça preta e lâmina alongada em perfil",
    "Motosserra Grande": "motosserra cenográfica grande, com carcaça laranja robusta e alça preta, vista inteira de lado",
    "Arma Improvisada": "adereço inerte de RPG de silhueta assimétrica, com aparência de sucata gasta e acabamento irregular",
    "Ferramenta Adaptada": "adereço cenográfico com aparência de ferramenta de oficina desgastada, corpo metálico sem brilho",
    "Bastão de Madeira": "bastão inteiro de madeira clara, cilíndrico, com veios e riscos visíveis",
    "Pé de Cabra": "pé de cabra de metal escuro, alongado, com uma extremidade curva e pintura vermelha descascada",
    "Chave Inglesa Pesada": "chave ajustável de aço grosso, com a abertura da boca evidente e marcas superficiais",
    "Taco de Beisebol": "taco inteiro em madeira clara envernizada, com ponta arredondada e empunhadura estreita",
    "Taco de Hóquei": "taco comprido visto inteiro na diagonal, com haste clara e lâmina curva escura",
    "Remo": "remo único de madeira, com pá larga e plana em uma extremidade e haste comprida",
    "Pistola 9mm": "réplica cenográfica de pistola compacta, em cinza fosco, de perfil e sem acessórios",
    "Pistola .45": "réplica cenográfica de pistola de silhueta larga, metal escuro e empunhadura de textura fosca",
    "Pistola Compacta": "réplica cenográfica de pistola curta, em plástico e metal escuros, de perfil",
    "Revólver .38": "revólver cenográfico de silhueta clássica, acabamento escuro e empunhadura marrom",
    "Revólver .357": "revólver cenográfico de porte médio, metal fosco prateado e empunhadura escura",
    "Revólver de Grande Porte": "réplica cenográfica de revólver grande, contorno robusto e empunhadura larga",
    "Pistola Semiautomática": "pistola cenográfica de silhueta reta, acabamento grafite fosco e sem acessórios",
    "Pistola Antiga": "pistola cenográfica de aparência histórica, metal escurecido e empunhadura de madeira",
    "Submetralhadora": "réplica cenográfica de submetralhadora de corpo curto, metal preto fosco, inteiramente visível de lado",
    "Submetralhadora Compacta": "réplica cenográfica de submetralhadora compacta, de silhueta curta e acabamento cinza-escuro",
    "Espingarda": "espingarda cenográfica alongada, coronha de madeira marrom e metal escuro, vista inteira de lado",
    "Espingarda de Cano Duplo": "espingarda cenográfica de dois canos visíveis pelo perfil em três quartos, com coronha de madeira envernizada",
    "Carabina": "carabina cenográfica de silhueta alongada e compacta, madeira escura e metal fosco",
    "Carabina de Caça": "réplica cenográfica de carabina de caça, com coronha marrom e acabamento fosco discreto",
    "Rifle de Caça": "rifle cenográfico de caça, com silhueta longa e coronha de madeira marrom, sem pessoas",
    "Rifle Semiautomático": "réplica cenográfica de rifle, com silhueta comprida e superfícies cinza-foscas, em perfil",
    "Rifle de Precisão": "réplica cenográfica de rifle alongado em metal escuro, com silhueta de luneta simples",
    "Rifle Antigo": "rifle cenográfico de aspecto antigo, com madeira escurecida, metal fosco e marcas superficiais",
    "Fuzil de Assalto": "réplica inerte de RPG com silhueta de fuzil, superfícies de metal e plástico preto, de perfil",
    "Fuzil Militar": "fuzil cenográfico de visual militar genérico, grafite fosco e pequenas marcas de desgaste",
    "Fuzil de Batalha": "fuzil cenográfico robusto, de silhueta longa, com acabamento cinza escuro",
    "Fuzil de Precisão": "réplica cenográfica de fuzil longo com luneta, em perfil completo e acabamento escuro",
    "Metralhadora Leve": "réplica cenográfica de metralhadora com silhueta alongada e acabamento cinza fosco",
    "Metralhadora Pesada": "réplica cenográfica de metralhadora grande, com silhueta volumosa, metal escuro e marcas superficiais",
    "Arma de Fogo Improvisada": "adereço inerte de RPG com aparência de objeto improvisado, partes externas opacas e silhueta irregular",
    "Munição 9mm": "cartuchos cenográficos curtos e inertes, de cor latão, arranjados em uma única fileira",
    "Munição de Revólver": "cartuchos cenográficos inertes de tom dourado fosco, separados e alinhados",
    "Munição de Espingarda": "cartuchos cenográficos inertes de corpo vermelho e base metálica, separados e alinhados",
    "Munição de Rifle": "cartuchos cenográficos inertes de perfil alongado e acabamento em latão fosco, alinhados",
    "Munição de Fuzil": "cartuchos cenográficos inertes de tom dourado discreto, alinhados com espaço entre eles",
    "Caixa de Munição Variada": "caixa cenográfica fechada de papel pardo com marcas de transporte e sem inscrições legíveis"
};

const acabamentoDoLoot = {
    'Bem conservada': 'Superfícies limpas e bem cuidadas.',
    Desgastada: 'Acabamento opaco, com riscos superficiais e marcas nas bordas.',
    Antiga: 'Aparência antiga, com pátina visível e cores suavemente desbotadas.',
    Danificada: 'Marcas de impacto e danos visíveis na superfície.',
    Enferrujada: 'Pontos de ferrugem alaranjada nas superfícies de metal.',
    Improvisada: 'Acabamento irregular, com visual reaproveitado.',
    Reparada: 'Desgaste e marcas visíveis de reparo na superfície.',
    'Com marcas de uso': 'Riscos leves e pontos de desgaste onde há contato frequente.',
    Rara: 'Acabamento antigo e detalhes decorativos discretos.',
    'Em ótimo estado': 'Superfícies íntegras e acabamento uniforme.'
};

export function descreverLoot({ nome, qtd, estado, detalhe }) {
    const abertura = qtd === 1 ? 'Mostre uma unidade de ' + nome : 'Mostre ' + qtd + ' unidades de ' + nome + ', iguais e separadas para que cada uma fique visível';
    const aspecto = aspectoDoLoot[nome];
    const objeto = abertura + '.' + (aspecto ? ' A aparência de cada unidade deve ser a de ' + aspecto + '.' : '');
    const estadoVisual = acabamentoDoLoot[estado] || '';
    const detalheCatalogo = typeof detalhe === 'string' && detalhe.trim() ? detalhe.trim().replace(/[.!?]$/, '') + '.' : '';
    return [objeto, estadoVisual, detalheCatalogo,
        'Mostre o item inteiro em destaque, ocupando a maior parte da imagem. Use luz de estúdio clara, fundo cinza-claro fosco e contraste que revele as texturas. Sem pessoas, objetos extras ou legendas.'
    ].filter(Boolean).join(' ');
}
