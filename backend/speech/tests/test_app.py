from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from backend.speech.app import LANGUAGE_CODES, transcribe_file


class FakeModel:
    def __init__(self) -> None:
        self.options: dict[str, object] = {}

    def transcribe(self, audio_path: str, **options: object):
        self.options = {"audio_path": audio_path, **options}
        return iter([SimpleNamespace(text=" What should I do?")]), SimpleNamespace()


class EmptyModel(FakeModel):
    def transcribe(self, audio_path: str, **options: object):
        self.options = {"audio_path": audio_path, **options}
        return iter([]), SimpleNamespace()


class SpeechTranscriptionTests(unittest.TestCase):
    def test_transcribe_file_uses_language_and_voice_activity_detection(self) -> None:
        model = FakeModel()
        with patch("backend.speech.app.get_model", return_value=model):
            result = transcribe_file(Path("question.webm"), LANGUAGE_CODES["hi-IN"])

        self.assertEqual(result, "What should I do?")
        self.assertEqual(model.options, {
            "audio_path": "question.webm",
            "language": "hi",
            "beam_size": 5,
            "vad_filter": True,
            "condition_on_previous_text": False,
        })

    def test_transcribe_file_returns_empty_text_when_model_has_no_segments(self) -> None:
        model = EmptyModel()
        with patch("backend.speech.app.get_model", return_value=model):
            result = transcribe_file(Path("silence.webm"), LANGUAGE_CODES["en-IN"])

        self.assertEqual(result, "")
