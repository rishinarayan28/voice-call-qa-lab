"""Speaks and listens, on this computer only. Reads one JSON request per line, writes one JSON reply per line."""
import json, os, sys, wave
os.environ.setdefault("HF_HUB_OFFLINE", "1")  # start with HF_HUB_OFFLINE=0 once to download the voices
import numpy as np

out, sys.stdout = sys.stdout, sys.stderr  # libraries print; only replies may reach stdout
tts = ear = None

def say(r):
    global tts
    if tts is None:
        from kokoro_mlx import KokoroTTS
        import mlx.core as mx
        mx.set_cache_limit(128 << 20)  # without this it keeps every buffer and grows past 10 GB
        tts = KokoroTTS.from_pretrained()
    a = np.clip(np.asarray(tts.generate(r["text"], voice=r["voice"], speed=r.get("speed", 1.0)).audio), -1, 1)
    peak = max(float(np.abs(a).max()), 1e-6)
    with wave.open(r["out"], "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000)
        w.writeframes((a / peak * 0.82 * 32767).astype("<i2").tobytes())
    return {}

def hear(r):  # r["pcm"]: 16 kHz mono 16-bit file
    global ear
    if ear is None:
        from faster_whisper import WhisperModel
        def load(**o):
            m = WhisperModel("small", **o)
            list(m.transcribe(np.zeros(16000, dtype="float32"), language="hi", vad_filter=False, max_new_tokens=8)[0])  # the first use is slow, so do it now
            return m
        try: ear = load(device="mps", compute_type="float16")  # the Mac's graphics chip: about twice as fast
        except Exception: ear = load(device="cpu", compute_type="int8", cpu_threads=4)
    if "pcm" not in r: return {"parts": []}  # only warming up
    a = np.fromfile(r["pcm"], dtype="<i2").astype("float32") / 32768
    secs = len(a) / 16000  # on a short line it can get stuck repeating one word for 30 seconds, so a line only gets the words it has time for
    short = {"max_new_tokens": int(50 + 15 * secs), "temperature": [0.0, 0.4]} if secs < 15 else {}
    seg, _ = ear.transcribe(a, language="hi", beam_size=r.get("beam", 1), vad_filter=r.get("vad", True), condition_on_previous_text=False, **short,
                            initial_prompt="ऑर्डर, डिलीवरी, रिफंड, कैंसल, पेमेंट, एक्सचेंज, कन्फर्म।")
    return {"parts": [{"a": round(s.start, 2), "b": round(s.end, 2), "text": s.text.strip(), "sure": round(float(np.exp(s.avg_logprob)), 2)} for s in seg if s.no_speech_prob < 0.8]}

for line in sys.stdin:
    r = json.loads(line)
    try: reply = {"say": say, "hear": hear}[r["op"]](r)
    except Exception as e: reply = {"error": f"{type(e).__name__}: {e}"}
    out.write(json.dumps({"id": r["id"], **reply}) + "\n"); out.flush()
