"""Siyah letterbox alanini seffaf yaparak gercek RGBA PNG/ICO uretir."""
from __future__ import annotations

from collections import deque
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
RESOURCES = ROOT / "resources"
PUBLIC = ROOT / "src" / "renderer" / "public"

SOURCE_CANDIDATES = [
    RESOURCES / "icon-source.png",
    Path(
        r"C:\Users\Woontegra\.cursor\projects\c-Users-Woontegra-Desktop-Kooperatif-Aidat-Takip-Sistemi\assets\c__Users_Woontegra_AppData_Roaming_Cursor_User_workspaceStorage_0aeb152a55c516cd0f6887f0999ab5c3_images_image-ad57b436-d503-49aa-9229-f004d62f3bde.png"
    ),
    RESOURCES / "icon-alt.png",
]


def find_source() -> Path:
    for candidate in SOURCE_CANDIDATES:
        if candidate.exists():
            return candidate
    raise FileNotFoundError("Kaynak ikon dosyasi bulunamadi")


def is_background(r: int, g: int, b: int, a: int) -> bool:
    if a == 0:
        return True
    mx = max(r, g, b)
    mn = min(r, g, b)
    return mx <= 42 and mx - mn <= 12


def remove_outer_background(image: Image.Image) -> Image.Image:
    rgba = image.convert("RGBA")
    width, height = rgba.size
    pixels = rgba.load()
    visited = [[False] * width for _ in range(height)]
    queue: deque[tuple[int, int]] = deque()

    def push(x: int, y: int) -> None:
        if x < 0 or y < 0 or x >= width or y >= height or visited[y][x]:
            return
        r, g, b, a = pixels[x, y]
        if not is_background(r, g, b, a):
            return
        visited[y][x] = True
        queue.append((x, y))

    for x in range(width):
        push(x, 0)
        push(x, height - 1)
    for y in range(height):
        push(0, y)
        push(width - 1, y)

    while queue:
        x, y = queue.popleft()
        push(x + 1, y)
        push(x - 1, y)
        push(x, y + 1)
        push(x, y - 1)

    for y in range(height):
        for x in range(width):
            if visited[y][x]:
                pixels[x, y] = (0, 0, 0, 0)

    return rgba


def build_icon(source: Path, output: Path, size: int) -> Image.Image:
    base = Image.open(source).convert("RGBA")
    fitted = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    base.thumbnail((size, size), Image.Resampling.LANCZOS)
    offset = ((size - base.width) // 2, (size - base.height) // 2)
    fitted.paste(base, offset, base)
    return remove_outer_background(fitted)


def main() -> None:
    source = find_source()
    RESOURCES.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)

    icon_png = build_icon(source, RESOURCES / "icon.png", 1024)
    icon_png.save(RESOURCES / "icon.png", format="PNG", optimize=True)

    icon_256 = build_icon(source, PUBLIC / "icon.png", 256)
    icon_256.save(PUBLIC / "icon.png", format="PNG", optimize=True)

    ico_sizes = [(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)]
    ico_images = [icon_png.copy()]
    ico_images[0].thumbnail((256, 256), Image.Resampling.LANCZOS)
    icon_png.save(
        RESOURCES / "icon.ico",
        format="ICO",
        sizes=ico_sizes,
    )

    print(f"Kaynak: {source}")
    print(f"PNG: {RESOURCES / 'icon.png'} ({icon_png.size[0]}x{icon_png.size[1]}, alpha=True)")
    print(f"ICO: {RESOURCES / 'icon.ico'}")
    print(f"Favicon: {PUBLIC / 'icon.png'}")


if __name__ == "__main__":
    main()
