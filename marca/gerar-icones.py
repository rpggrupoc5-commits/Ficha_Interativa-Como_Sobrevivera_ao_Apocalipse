#!/usr/bin/env python3
"""Gera os ícones do aplicativo a partir da arte que já existe em marca/.

O símbolo completo tem o nome inteiro escrito dentro do círculo; no
tamanho pequeno do ícone esse texto vira borrão. Por isso o ícone usa a
versão simplificada do mesmo símbolo: só o emblema (máscara de gás e
cidade destruída em chamas), recortado de cabecalho-1408.jpg, que é a
mesma identidade em resolução maior. O símbolo completo, com nome,
continua sendo usado na abertura do aplicativo.

Os ícones "maskable" têm o fundo escuro do jogo preenchendo o ícone
inteiro e o emblema dentro da área segura central, para o Android não
colocar o símbolo pequeno dentro de um quadrado branco nem cortar as
bordas no formato redondo ou no quadrado arredondado.

Uso:  python3 marca/gerar-icones.py   (precisa do Pillow)
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

MARCA = Path(__file__).resolve().parent
FONTE = MARCA / "cabecalho-1408.jpg"

# Recorte do emblema sem texto: máscara de gás centrada, cidade em
# chamas atrás. Começa abaixo da base das letras de "APOCALIPSE".
RECORTE = (560, 528, 890, 768)

FUNDO = (17, 18, 16)        # #111210, mesmo fundo do manifest
BRILHO = (255, 110, 30)     # laranja do fogo da arte


def fundo(tamanho):
    """Fundo escuro do jogo preenchendo o ícone inteiro: a própria
    cena do emblema desfocada e escurecida, com brilho quente atrás
    do emblema e cantos escurecidos até o #111210 do manifest."""
    cena = Image.open(FONTE).convert("RGB").crop(RECORTE)
    lado = cena.height
    cena = cena.crop(((cena.width - lado) // 2, 0,
                      (cena.width + lado) // 2, lado))
    cena = cena.resize((tamanho, tamanho), Image.LANCZOS)
    cena = cena.filter(ImageFilter.GaussianBlur(tamanho // 28))
    cena = Image.blend(cena, Image.new("RGB", cena.size, FUNDO), 0.62)
    brilho = Image.new("L", (tamanho, tamanho), 0)
    d = ImageDraw.Draw(brilho)
    r = int(tamanho * 0.40)
    c = tamanho // 2
    d.ellipse([c - r, c - r, c + r, c + r], fill=55)
    brilho = brilho.filter(ImageFilter.GaussianBlur(tamanho // 8))
    fogo = Image.new("RGB", (tamanho, tamanho), BRILHO)
    img = Image.composite(fogo, cena, brilho)
    vinheta = Image.new("L", (tamanho, tamanho), 0)
    d = ImageDraw.Draw(vinheta)
    r = int(tamanho * 0.70)
    d.ellipse([c - r, c - r, c + r, c + r], fill=255)
    vinheta = vinheta.filter(ImageFilter.GaussianBlur(tamanho // 6))
    escuro = Image.new("RGB", (tamanho, tamanho), FUNDO)
    return Image.composite(img, escuro, vinheta)


def emblema(tamanho):
    """Recorte do emblema com as bordas desvanecendo no fundo, para
    não aparecer o retângulo da foto dentro do ícone."""
    arte = Image.open(FONTE).convert("RGB").crop(RECORTE)
    largura = int(tamanho * 0.88)
    altura = round(largura * arte.height / arte.width)
    arte = arte.resize((largura, altura), Image.LANCZOS)
    mascara = Image.new("L", (largura, altura), 0)
    d = ImageDraw.Draw(mascara)
    margem = int(tamanho * 0.065)
    d.rectangle([margem, margem, largura - margem, altura - margem], fill=255)
    mascara = mascara.filter(ImageFilter.GaussianBlur(margem // 2))
    arte.putalpha(mascara)
    return arte


def icone(tamanho):
    master = 1024
    img = fundo(master)
    emb = emblema(master)
    img.paste(emb, ((master - emb.width) // 2, (master - emb.height) // 2), emb)
    return img.resize((tamanho, tamanho), Image.LANCZOS)


def main():
    saidas = {
        "icone-maskable-512.png": 512,
        "icone-maskable-192.png": 192,
        "icone-512.png": 512,
        "icone-192.png": 192,
        "icone-180.png": 180,
        "icone-32.png": 32,
    }
    for nome, tamanho in saidas.items():
        icone(tamanho).save(MARCA / nome, optimize=True)
        print("gerado", nome, f"{tamanho}x{tamanho}")


if __name__ == "__main__":
    main()
