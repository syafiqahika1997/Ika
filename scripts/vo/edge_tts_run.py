"""Run the edge-tts CLI, trusting the cloud proxy's CA bundle when one is set.

edge-tts pins certifi's CA list, so inside Claude Code cloud sessions (which inspect
HTTPS through a proxy) it fails with CERTIFICATE_VERIFY_FAILED. This wrapper points
certifi at SSL_CERT_FILE (or ~/.ccr/ca-bundle.crt) before edge-tts loads. Usage is the
same as the edge-tts command: python3 scripts/vo/edge_tts_run.py --voice ... --text ...
"""
import os
import sys

bundle = os.environ.get("SSL_CERT_FILE") or os.path.expanduser("~/.ccr/ca-bundle.crt")
if os.path.isfile(bundle):
    import certifi
    certifi.where = lambda: bundle

from edge_tts.__main__ import main  # noqa: E402

sys.argv[0] = "edge-tts"
main()
