#!/usr/bin/env python3
import json
import math
import os
import struct
import subprocess

DURATION = 20.50
FPS = 30
TOTAL_FRAMES = int(round(DURATION * FPS))  # 615

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
AUDIO_DIR = os.path.join(ROOT, "brag-output", "work", "audio")
MUSIC_PATH = os.path.join(AUDIO_DIR, "music", "happy-beats-business-moves-vol-11-by-ende-dot-app.mp3")
RMS_OUT = os.path.join(ROOT, "brag-output", "work", "rms.json")
MIX_OUT = os.path.join(ROOT, "brag-output", "work", "mix.wav")

SFX_EVENTS = [
    # Scene transitions
    ("sfx/impact/impactSoft_medium_001.ogg", 3.70, 0.42),
    ("sfx/impact/impactSoft_medium_001.ogg", 10.01, 0.42),
    ("sfx/impact/impactSoft_medium_001.ogg", 14.76, 0.42),
    # Clicks & drag pickup
    ("sfx/interface/click_003.ogg", 4.23, 0.44),
    ("sfx/interface/click_003.ogg", 10.54, 0.44),
    ("sfx/interface/click_003.ogg", 12.65, 0.48),
    ("sfx/interface/click_003.ogg", 13.18, 0.44),
    # Hover live previews
    ("sfx/interface/switch_007.ogg", 11.06, 0.34),
    ("sfx/interface/switch_007.ogg", 12.12, 0.34),
    # Spec cards beat grid
    ("sfx/casino/card-slide-1.ogg", 15.28, 0.38),
    ("sfx/casino/card-slide-1.ogg", 15.81, 0.38),
    ("sfx/casino/card-slide-1.ogg", 16.34, 0.38),
    # Major payoffs
    ("sfx/impact/impactBell_heavy_000.ogg", 6.34, 0.45),
    ("sfx/impact/impactBell_heavy_000.ogg", 17.91, 0.50),
]


def extract_rms():
    sample_rate = 30000  # 1000 samples per video frame @ 30fps
    samples_per_frame = sample_rate // FPS
    cmd = [
        "ffmpeg", "-v", "error",
        "-i", MUSIC_PATH,
        "-t", f"{DURATION:.2f}",
        "-ac", "1", "-ar", str(sample_rate),
        "-f", "s16le", "-",
    ]
    pcm = subprocess.check_output(cmd)
    total_samples = len(pcm) // 2
    values = struct.unpack(f"<{total_samples}h", pcm)

    raw_rms = []
    for f in range(TOTAL_FRAMES):
        start = f * samples_per_frame
        end = min(total_samples, start + samples_per_frame)
        if end <= start:
            raw_rms.append(0.0)
            continue
        sq = sum((s / 32768.0) ** 2 for s in values[start:end])
        raw_rms.append(math.sqrt(sq / (end - start)))

    sorted_vals = sorted(raw_rms)
    peak = sorted_vals[int(len(sorted_vals) * 0.98)] if sorted_vals else 1.0
    peak = max(peak, 1e-6)

    norm = [min(1.0, v / peak) for v in raw_rms]
    smoothed = []
    ema = norm[0] if norm else 0.0
    for v in norm:
        ema = 0.72 * ema + 0.28 * v
        smoothed.append(round(ema, 4))

    with open(RMS_OUT, "w", encoding="utf-8") as fh:
        json.dump(smoothed, fh)
    print(f"Wrote {len(smoothed)} RMS samples to {RMS_OUT}")


def build_mix():
    inputs = ["-i", MUSIC_PATH]
    filter_parts = [
        f"[0:a]atrim=0:{DURATION:.2f},asetpts=PTS-STARTPTS,"
        f"aformat=sample_rates=44100:channel_layouts=stereo,"
        f"volume=0.72,afade=t=in:st=0:d=0.20,afade=t=out:st=19.60:d=0.90[bed]"
    ]
    mix_labels = ["[bed]"]

    for idx, (rel_path, ts, vol) in enumerate(SFX_EVENTS, start=1):
        full_path = os.path.join(AUDIO_DIR, rel_path)
        if not os.path.isfile(full_path):
            raise FileNotFoundError(full_path)
        inputs.extend(["-i", full_path])
        delay_ms = int(round(ts * 1000))
        lbl = f"[s{idx}]"
        filter_parts.append(
            f"[{idx}:a]aformat=sample_rates=44100:channel_layouts=stereo,"
            f"volume={vol:.2f},adelay={delay_ms}|{delay_ms}{lbl}"
        )
        mix_labels.append(lbl)

    filter_parts.append(
        f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=first:dropout_transition=0:normalize=0,"
        f"alimiter=limit=0.95,atrim=0:{DURATION:.2f}[out]"
    )

    cmd = [
        "ffmpeg", "-y", "-v", "error",
        *inputs,
        "-filter_complex", ";".join(filter_parts),
        "-map", "[out]",
        "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le",
        MIX_OUT,
    ]
    subprocess.check_call(cmd)
    print(f"Wrote mixed audio to {MIX_OUT}")


if __name__ == "__main__":
    extract_rms()
    build_mix()
