from __future__ import annotations

import os
import secrets
import threading
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Annotated

from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from faster_whisper import WhisperModel

MODEL_SIZE = os.getenv("WHISPER_MODEL", "small")
MAX_AUDIO_BYTES = 15 * 1024 * 1024
LANGUAGE_CODES = {"en-IN": "en", "hi-IN": "hi", "te-IN": "te"}
ALLOWED_SUFFIXES = {".m4a", ".mp3", ".mp4", ".ogg", ".wav", ".webm"}
MIME_SUFFIXES = {
    "audio/mp4": ".mp4",
    "audio/mpeg": ".mp3",
    "audio/ogg": ".ogg",
    "audio/wav": ".wav",
    "audio/webm": ".webm",
    "video/webm": ".webm",
}

app = FastAPI(title="FarmWise speech recognition")
_model: WhisperModel | None = None
_model_lock = threading.Lock()
_inference_lock = threading.Lock()
_service_token = os.getenv("SPEECH_SERVICE_TOKEN")


def get_model() -> WhisperModel:
    global _model

    if _model is None:
        with _model_lock:
            if _model is None:
                _model = WhisperModel(MODEL_SIZE, device="cpu", compute_type="int8")
    return _model


def transcribe_file(audio_path: Path, language_code: str) -> str:
    with _inference_lock:
        segments, _ = get_model().transcribe(
            str(audio_path),
            language=language_code,
            beam_size=5,
            vad_filter=True,
            condition_on_previous_text=False,
        )
        return "".join(segment.text for segment in segments).strip()


def _check_service_token(authorization: str | None) -> None:
    if _service_token is None:
        return
    expected = f"Bearer {_service_token}"
    if authorization is None or not secrets.compare_digest(authorization, expected):
        raise HTTPException(status_code=401, detail="Speech service authentication failed.")


def _audio_suffix(filename: str | None, content_type: str | None) -> str:
    filename_suffix = Path(filename or "").suffix.lower()
    if filename_suffix in ALLOWED_SUFFIXES:
        return filename_suffix
    return MIME_SUFFIXES.get((content_type or "").split(";", maxsplit=1)[0].lower(), ".webm")


def transcribe_upload(audio: UploadFile, language: str) -> str:
    language_code = LANGUAGE_CODES.get(language)
    if language_code is None:
        raise HTTPException(status_code=422, detail="Choose English, Hindi, or Telugu.")

    content_type = (audio.content_type or "").split(";", maxsplit=1)[0].lower()
    if not content_type.startswith("audio/") and content_type != "video/webm":
        raise HTTPException(status_code=415, detail="Upload a supported audio recording.")

    contents = audio.file.read(MAX_AUDIO_BYTES + 1)
    if not contents:
        raise HTTPException(status_code=400, detail="The audio recording is empty.")
    if len(contents) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Audio recordings must be 15 MB or smaller.")

    with NamedTemporaryFile(suffix=_audio_suffix(audio.filename, content_type), delete=False) as temporary:
        temporary.write(contents)
        audio_path = Path(temporary.name)

    try:
        text = transcribe_file(audio_path, language_code)
    finally:
        audio_path.unlink(missing_ok=True)

    if not text:
        raise HTTPException(status_code=422, detail="No speech was recognized. Try speaking closer to the microphone.")
    return text


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "model": MODEL_SIZE}


@app.post("/transcribe")
def transcribe(
    audio: Annotated[UploadFile, File()],
    language: Annotated[str, Form()],
    authorization: Annotated[str | None, Header()] = None,
) -> dict[str, str]:
    _check_service_token(authorization)
    return {"text": transcribe_upload(audio, language)}
