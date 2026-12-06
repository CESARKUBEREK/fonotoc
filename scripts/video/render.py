import asyncio, os, subprocess, sys
from playwright.async_api import async_playwright

HTML, OUTDIR = sys.argv[1], sys.argv[2]
CUTS = [float(x) for x in sys.argv[3].split(',')]  # límites de escena
FPS = 30


async def main():
    os.makedirs(OUTDIR, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
        pg = await b.new_page(viewport={'width': 1920, 'height': 1080})
        await pg.goto(f'file://{HTML}')
        await pg.evaluate('document.fonts.ready')
        await pg.wait_for_timeout(300)
        for i, (a, z) in enumerate(zip(CUTS, CUTS[1:])):
            tmp = f'{OUTDIR}/s{i}.tmp.mp4'
            ff = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'image2pipe', '-framerate', str(FPS),
                                   '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast',
                                   '-pix_fmt', 'yuv420p', '-r', str(FPS), tmp], stdin=subprocess.PIPE)
            n = round((z - a) * FPS)
            for f in range(n):
                await pg.evaluate(f'render({a + f / FPS})')
                ff.stdin.write(await pg.screenshot(type='jpeg', quality=92))
            ff.stdin.close()
            if ff.wait() == 0:
                os.replace(tmp, f'{OUTDIR}/s{i}.mp4')
                print('escena', i, n, 'frames')
        await b.close()

asyncio.run(main())
