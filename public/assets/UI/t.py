from pathlib import Path
import numpy as np
from PIL import Image

INPUT = Path(r"F:\YandexGame\tab\public\assets\UI\UI_3.png")
OUTPUT_DIR = Path(r"F:\YandexGame\tab\public\assets\UI\out")
ROWS, COLS = 3, 3
SIZE = 128
PADDING = 10

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

img = Image.open(INPUT).convert("RGBA")
W, H = img.size
cell_w = W // COLS
cell_h = H // ROWS

def trim_rgba(rgba: np.ndarray) -> np.ndarray:
    a = rgba[:, :, 3]
    ys, xs = np.where(a > 0)
    if len(xs) == 0:
        return rgba
    x0, x1 = xs.min(), xs.max()
    y0, y1 = ys.min(), ys.max()
    return rgba[y0:y1+1, x0:x1+1]

def fit_canvas(rgba: np.ndarray) -> Image.Image:
    pil = Image.fromarray(rgba, "RGBA")
    max_side = SIZE - PADDING * 2
    scale = min(max_side / pil.width, max_side / pil.height, 1.0)
    nw = max(1, int(round(pil.width * scale)))
    nh = max(1, int(round(pil.height * scale)))
    pil = pil.resize((nw, nh), Image.LANCZOS)
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    x = (SIZE - nw) // 2
    y = (SIZE - nh) // 2
    canvas.paste(pil, (x, y), pil)
    return canvas

idx = 1
for r in range(ROWS):
    for c in range(COLS):
        x0 = c * cell_w
        y0 = r * cell_h
        x1 = (c + 1) * cell_w
        y1 = (r + 1) * cell_h

        crop = img.crop((x0, y0, x1, y1))
        arr = np.array(crop)

        rgb = arr[:, :, :3]
        white = np.all(rgb > 245, axis=2)
        alpha = np.where(white, 0, 255).astype(np.uint8)

        # дефринж: убираем белый ореол
        a = alpha.astype(np.float32) / 255.0
        a3 = np.dstack([a, a, a])
        rgbf = rgb.astype(np.float32)
        rgbf = np.where(
            a3 > 0,
            np.clip((rgbf - 255 * (1 - a3)) / np.maximum(a3, 1e-6), 0, 255),
            0
        )

        rgba = np.dstack([rgbf.astype(np.uint8), alpha])
        rgba = trim_rgba(rgba)

        out = fit_canvas(rgba)
        out.save(OUTPUT_DIR / f"icon_{idx:02d}.png")
        idx += 1

print("Done:", idx - 1)