"""The tests never use the real keys, so running them costs nothing. A blank here wins over .env."""
import os

os.environ["SARVAM_API_KEY"] = os.environ["GEMINI_API_KEY"] = " "
