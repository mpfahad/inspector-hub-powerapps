"""Render mermaid blocks in the technical overview docs to PNGs under docs/diagrams/."""
import base64
import re
import subprocess
from pathlib import Path

ROOT = Path(r"D:\CURSOR\Inspector Hub")
OUT_DIR = ROOT / "docs" / "diagrams"
SOURCES = {
    "overview": ROOT / "docs" / "Inspection-Hub-Technical-Overview.md",
    "mockup": ROOT / "docs" / "Inspection-Hub-Technical-Overview-Mockup.md",
}
BLOCK = re.compile(r"```mermaid\n(.*?)```", re.S)


def render(code: str, dest: Path) -> None:
    encoded = base64.urlsafe_b64encode(code.encode("utf-8")).decode("ascii")
    url = f"https://mermaid.ink/img/{encoded}?type=png&width=1600"
    subprocess.run(
        ["curl", "--ssl-no-revoke", "-sSfL", "-o", str(dest), url],
        check=True,
    )


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for prefix, src in SOURCES.items():
        blocks = BLOCK.findall(src.read_text(encoding="utf-8"))
        for i, code in enumerate(blocks, start=1):
            dest = OUT_DIR / f"{prefix}-{i}.png"
            render(code, dest)
            print("Wrote", dest, dest.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
