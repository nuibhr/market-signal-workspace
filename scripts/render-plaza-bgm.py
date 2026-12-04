"""Encode the five supplied plaza WAV masters for the web player."""
import argparse
import json
import subprocess
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("masters", type=Path, help="Directory containing the original WAV files")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    output = root / "public/community/bgm"
    # Use the same catalog as the player to derive both input and output names.
    catalog = subprocess.check_output(
        ["node", "--input-type=module", "-e",
         "import { PLAZA_TRACKS } from './src/community/bgm.mjs'; console.log(JSON.stringify(PLAZA_TRACKS))"],
        cwd=root, text=True,
    )
    tracks = json.loads(catalog)
    for track in tracks:
        if not (args.masters / (track["title"] + ".wav")).is_file():
            parser.error(f'Missing {track["title"]}.wav')
    output.mkdir(parents=True, exist_ok=True)
    for track in tracks:
        title = track["title"]
        subprocess.run([
            "ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(args.masters / (title + ".wav")),
            "-map", "0:a:0", "-map_metadata", "-1", "-c:a", "libmp3lame", "-q:a", "2",
            "-metadata", "title=" + title, str(output / (track["id"] + ".mp3")),
        ], check=True)


if __name__ == "__main__":
    main()
