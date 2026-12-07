# Gera as imagens de arranque (splash) do iPhone e iPad.
# Uso: na pasta do repo, "python3 -m http.server 8765" noutro terminal e depois
#      "python3 tools/gerar-splash.py" (precisa de: pip install playwright pillow).
# Imprime as tags <link> para colar no index.html.
import asyncio, os
from playwright.async_api import async_playwright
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
async def main():
    links = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        for scheme in ['light', 'dark']:
            for (w, h, dpr, tablet) in DEVICES:
                orients = [('portrait', w, h)] + ([('landscape', h, w)] if tablet else [])
                for (o, vw, vh) in orients:
                    ctx = await b.new_context(viewport={"width": vw, "height": vh}, device_scale_factor=dpr, color_scheme=scheme)
                    pg = await ctx.new_page()
                    await pg.goto("http://localhost:8765/?splash")
                    await pg.wait_for_timeout(500)
                    name = f"{OUT}/{scheme}-{vw*dpr}x{vh*dpr}.jpg"
                    await pg.screenshot(path=name)
                    await ctx.close()
                    Image.open(name).convert("RGB").save(name, "JPEG", quality=86, optimize=True, progressive=True)
                    links.append(f'  <link rel="apple-touch-startup-image" href="{name}" media="screen and (device-width: {w}px) and (device-height: {h}px) and (-webkit-device-pixel-ratio: {dpr}) and (orientation: {o}) and (prefers-color-scheme: {scheme})">')
        await b.close()
    print("\n".join(links))
asyncio.run(main())
