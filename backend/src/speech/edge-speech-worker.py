# Receives a local playback request and streams the audio produced by the experimental Edge
# speech client. The backend speech adapter starts this worker when local playback for either
# assistant uses Edge.

# Reads one synthesis job from standard input and returns audio for the Node.js adapter.

"""Stream an experimental edge-tts result through stdout, with no audio files."""
import asyncio
import json
import sys

import edge_tts


async def main():
    request = json.load(sys.stdin.buffer)
    async for chunk in edge_tts.Communicate(request["text"], request["voice"]).stream():
        if chunk["type"] == "audio":
            sys.stdout.buffer.write(chunk["data"])


if __name__ == "__main__":
    asyncio.run(main())
