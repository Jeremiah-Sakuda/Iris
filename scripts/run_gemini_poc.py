#!/usr/bin/env python3
"""Run Gemini proof-of-concept (text-only). Validates SDK and API access."""
import asyncio
import os
import sys

# Add project root
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.gemini.session import run_text_poc


def main():
    if not (
        os.environ.get("GOOGLE_API_KEY")
        or os.environ.get("GEMINI_API_KEY")
        or os.environ.get("GOOGLE_CLOUD_PROJECT")
    ):
        print("Set GOOGLE_API_KEY (or GEMINI_API_KEY) for API key auth, or GOOGLE_CLOUD_PROJECT for Vertex.")
        sys.exit(1)
    result = asyncio.run(run_text_poc())
    print(result)
    if result.startswith("error:"):
        sys.exit(1)


if __name__ == "__main__":
    main()
