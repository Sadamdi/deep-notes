"""Narration with Gemini text-to-speech. Only the given text is sent to Google.

Usage: python agents/tools/tts_narration.py <text.txt> <out.wav> --voice Charon [--style "..."]
Keys come from GEMINI_API_KEYS in backend/.env (never printed).
"""
import argparse
import base64
import json
import pathlib
import urllib.error
import urllib.request
import wave

ROOT = pathlib.Path(__file__).resolve().parents[2]
MODELS = ["gemini-2.5-pro-preview-tts", "gemini-2.5-flash-preview-tts"]
STYLE = ("Narrate a short product video in clear, natural English. Warm, confident and conversational, "
         "medium-slow pace, with real pauses between sentences. Pronounce Bubi as BOO-bee.")


def keys():
    for line in (ROOT / "backend" / ".env").read_text(encoding="utf-8").splitlines():
        if line.startswith("GEMINI_API_KEYS="):
            return [k.strip() for k in line.split("=", 1)[1].strip().strip("\"'").split(",") if k.strip()]
    raise SystemExit("GEMINI_API_KEYS not found in backend/.env")


def speak(text, voice, style):
    body = json.dumps({
        "contents": [{"parts": [{"text": f"{style}\n\nSay exactly this:\n{text}"}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}},
        },
    }).encode()
    errors = []
    for model in MODELS:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        for index, key in enumerate(keys()):
            request = urllib.request.Request(url, body, {"content-type": "application/json", "x-goog-api-key": key})
            try:
                with urllib.request.urlopen(request, timeout=180) as response:
                    data = json.load(response)
                audio = data["candidates"][0]["content"]["parts"][0]["inlineData"]["data"]
                return model, base64.b64decode(audio)
            except urllib.error.HTTPError as error:
                errors.append(f"{model} key {index + 1}: HTTP {error.code}")
            except (KeyError, IndexError, OSError) as error:
                errors.append(f"{model} key {index + 1}: {type(error).__name__}")
    raise SystemExit("No audio produced:\n" + "\n".join(errors))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("text")
    parser.add_argument("out")
    parser.add_argument("--voice", default="Charon")
    parser.add_argument("--style", default=STYLE)
    args = parser.parse_args()
    model, pcm = speak(pathlib.Path(args.text).read_text(encoding="utf-8").strip(), args.voice, args.style)
    with wave.open(args.out, "wb") as target:
        target.setnchannels(1)
        target.setsampwidth(2)
        target.setframerate(24000)
        target.writeframes(pcm)
    print(f"{args.out}: {len(pcm) / 48000:.1f} s, voice {args.voice}, model {model}")


if __name__ == "__main__":
    main()
