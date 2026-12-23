# Gera as imagens de arranque (splash) do iPhone e iPad.
# Uso: na pasta do repo, "python3 tools/gerar-splash.py" (precisa de: pip install pillow).
# Imprime as tags <link> para colar no index.html.
from PIL import Image
# (largura, altura, dpr, tablet?) em pontos CSS, orientação vertical
DEVICES = [
    (440, 956, 3, False),  # 16/17 Pro Max
    (430, 932, 3, False),  # 14/15 Pro Max, 15/16 Plus
    (428, 926, 3, False),  # 12/13 Pro Max, 14 Plus
    (420, 912, 3, False),  # iPhone Air
    (414, 896, 3, False),  # XS Max, 11 Pro Max
    (414, 896, 2, False),  # XR, 11
    (414, 736, 3, False),  # 6/7/8 Plus
    (402, 874, 3, False),  # 16 Pro, 17, 17 Pro
    (393, 852, 3, False),  # 14 Pro, 15, 15 Pro, 16
    (390, 844, 3, False),  # 12, 13, 14
    (375, 812, 3, False),  # X, XS, 11 Pro, 12/13 mini
    (375, 667, 2, False),  # SE, 6/7/8
    (1032, 1376, 2, True), # iPad Pro 13" (M4)
    (1024, 1366, 2, True), # iPad Pro 12,9"
    (834, 1210, 2, True),  # iPad Pro 11" (M4)
    (834, 1194, 2, True),  # iPad Pro 11"
    (820, 1180, 2, True),  # iPad Air / iPad 10.ª
    (834, 1112, 2, True),  # iPad Air 3
    (810, 1080, 2, True),  # iPad 9.ª
    (768, 1024, 2, True),  # iPad mini 5 / antigos
    (744, 1133, 2, True),  # iPad mini 6+
]
OUT = 'splash'
# As imagens de arranque são só preto, a cor em que a app abre (o design 4.0 é
# sempre escuro, por isso o modo claro usa as mesmas imagens), sem nada. A app abre logo por cima com a mesma cor,
# por isso não há clarão nenhum.
def main():
    links = []
    for scheme in ['light', 'dark']:
        for (w, h, dpr, tablet) in DEVICES:
            orients = [('portrait', w, h)] + ([('landscape', h, w)] if tablet else [])
            for (o, vw, vh) in orients:
                name = f"{OUT}/dark-{vw*dpr}x{vh*dpr}.jpg"
                if scheme == 'dark': Image.new("RGB", (vw * dpr, vh * dpr), (0, 0, 0)).save(name, "JPEG", quality=80, optimize=True)
                links.append(f'  <link rel="apple-touch-startup-image" href="{name}" media="screen and (device-width: {w}px) and (device-height: {h}px) and (-webkit-device-pixel-ratio: {dpr}) and (orientation: {o}) and (prefers-color-scheme: {scheme})">')
    print("\n".join(links))
main()
