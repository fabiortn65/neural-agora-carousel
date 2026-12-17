"""Sintesi vocale gratuita e offline del TG con Piper (open source).

Uso: python3 tg/tts.py <modello.onnx> <cartella_output>  < righe.json
righe.json = [{"id": "intro-0", "text": "Buonasera..."}, ...]
Scrive un WAV per riga (<id>.wav) e stampa su stdout un JSON
{"<id>": durata_in_secondi, ...} che render-tg.js usa per sincronizzare
grafica, sottotitoli e voce al decimo di secondo.
"""
import json
import os
import sys
import wave

try:
    from piper_tts import PiperVoice, SynthesisConfig
except ImportError:  # piper-tts < 1.9
    from piper import PiperVoice, SynthesisConfig

# Ritmo da speaker TG: leggermente piu' lento del default (1.0) per scandire
# bene nomi propri e termini tecnici.
LENGTH_SCALE = float(os.environ.get("TG_LENGTH_SCALE", "1.05"))


def main():
    model, out_dir = sys.argv[1], sys.argv[2]
    items = json.load(sys.stdin)
    os.makedirs(out_dir, exist_ok=True)
    voice = PiperVoice.load(model)
    cfg = SynthesisConfig(length_scale=LENGTH_SCALE, noise_scale=0.6, noise_w_scale=0.75)
    durations = {}
    for item in items:
        path = os.path.join(out_dir, f"{item['id']}.wav")
        with wave.open(path, "wb") as wf:
            voice.synthesize_wav(item["text"], wf, syn_config=cfg)
        with wave.open(path, "rb") as wf:
            durations[item["id"]] = wf.getnframes() / float(wf.getframerate())
    json.dump(durations, sys.stdout)


if __name__ == "__main__":
    main()
