#!/usr/bin/env python3
"""
Batch local GPU synthesizer for k2-fsa/OmniVoice (zero-shot VoiceClonePrompt).
Called by scripts/tts_generate.py using the isolated omnivoice/.venv Python interpreter.

Usage:
  omnivoice/.venv/Scripts/python.exe scripts/omnivoice_synth.py --manifest <jobs.json> --prompt <sains60detik_voice.pt>
"""
import argparse
import json
import subprocess
import time
from pathlib import Path

import soundfile as sf
import torch
from omnivoice import OmniVoice, VoiceClonePrompt


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", required=True, help="JSON list of {id, text, out_mp3}")
    ap.add_argument("--prompt", required=True, help="Path to saved VoiceClonePrompt (.pt)")
    ap.add_argument("--speed", type=float, default=1.05)
    ap.add_argument("--steps", type=int, default=32)
    args = ap.parse_args()

    jobs = json.loads(Path(args.manifest).read_text(encoding="utf-8"))
    if not jobs:
        print("[OmniVoice] No beats to synthesize.", flush=True)
        return

    prompt_path = Path(args.prompt)
    if not prompt_path.exists():
        raise SystemExit(f"VoiceClonePrompt tidak ditemukan: {prompt_path}")

    device = "cuda:0" if torch.cuda.is_available() else "cpu"
    dtype = torch.float16 if device.startswith("cuda") else torch.float32
    print(f"[OmniVoice] Loading k2-fsa/OmniVoice on {device} ({dtype})...", flush=True)
    t0 = time.time()
    model = OmniVoice.from_pretrained("k2-fsa/OmniVoice", device_map=device, dtype=dtype)
    voice_prompt = VoiceClonePrompt.load(str(prompt_path))
    print(f"[OmniVoice] Ready in {time.time() - t0:.1f}s ({len(jobs)} beat(s))", flush=True)

    for idx, job in enumerate(jobs, 1):
        out_mp3 = Path(job["out_mp3"])
        out_mp3.parent.mkdir(parents=True, exist_ok=True)
        raw_wav = out_mp3.with_suffix(".omni.wav")

        ts = time.time()
        audio = model.generate(
            text=job["text"],
            voice_clone_prompt=voice_prompt,
            num_step=args.steps,
            speed=args.speed,
        )
        sf.write(str(raw_wav), audio[0], 24000)

        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", str(raw_wav),
                "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                "-ar", "44100", "-ac", "1", "-b:a", "192k",
                str(out_mp3),
            ],
            check=True,
        )
        raw_wav.unlink(missing_ok=True)
        print(f"  [{idx}/{len(jobs)}] {job['id']} -> {out_mp3.name} ({time.time() - ts:.1f}s)", flush=True)


if __name__ == "__main__":
    main()
