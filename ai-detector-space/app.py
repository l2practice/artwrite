"""ArticuWrite AI-detection server: a thin web wrapper around DetectorScope
(https://github.com/google-deepmind/detectorscope, Apache-2.0).

Runs on a Hugging Face "Gradio" Space (the Docker SDK is paid): the Space starts `python app.py`,
which serves this FastAPI app on port 7860 with a small Gradio landing page mounted at "/".

POST /api/analyze  {"text": "...", "tau": 0.85?}  ->  p_ai, label, the features behind the
decision (each with a plain-language description) and a per-token "AI phrase" strength
the teacher's page uses to highlight the essay.
"""
import os
import threading

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

MODEL_ID = os.environ.get("DETECTOR_MODEL", "liamdugan/detector-scope")
# Pages allowed to call this server from a browser: GitHub Pages, the Vercel project (production alias and this team's
# preview URLs) and localhost. A custom domain is added through the ALLOWED_ORIGIN_REGEX environment variable.
ORIGINS = os.environ.get("ALLOWED_ORIGIN_REGEX",
    r"^https://l2practice\.github\.io$|^https://artwrite\.vercel\.app$|^https://artwrite-38yv\.vercel\.app$|^https://artwrite-[a-z0-9-]+-edragon3\.vercel\.app$|^http://localhost(:[0-9]+)?$")
MAX_CHARS = 20000

app = FastAPI(title="ArticuWrite AI detector")
app.add_middleware(CORSMiddleware, allow_origin_regex=ORIGINS, allow_methods=["GET", "POST"], allow_headers=["*"])

_detector = None
_load_lock = threading.Lock()
_run_lock = threading.Lock()          # one essay at a time: the model is big and the CPU is small
_state = {"status": "loading", "error": ""}


def _load():
    global _detector
    with _load_lock:
        if _detector is None:
            try:
                from detectorscope import AuditableDetector
                _detector = AuditableDetector.from_pretrained(MODEL_ID)
                _detector.eval()
                # one real pass now, so "healthy" means ready: the weights are read from disk lazily,
                # and the first essay should not be the one that waits for that
                _detector("Warming up the detector with a short sentence so that the first real essay is quick to score.")
                _state["status"] = "healthy"
            except Exception as e:                        # shown by /health so the teacher can see why
                _state.update(status="error", error=str(e)[:300])
                raise
    return _detector


@app.on_event("startup")
def _warm():
    threading.Thread(target=lambda: _safe(_load), daemon=True).start()


def _safe(fn):
    try:
        fn()
    except Exception:
        pass


class Req(BaseModel):
    text: str
    tau: float | None = None


@app.get("/health")
def health():
    return {"status": _state["status"], "error": _state["error"], "model": MODEL_ID}


@app.post("/api/analyze")
def analyze(req: Req):
    text = (req.text or "").strip()
    if len(text) < 50:
        raise HTTPException(400, "Text too short (need at least 50 characters).")
    if len(text) > MAX_CHARS:
        text = text[:MAX_CHARS]
    if _detector is None and _state["status"] == "error":
        raise HTTPException(503, "Model failed to load: " + _state["error"])
    det = _load()
    with _run_lock:
        kw = {"return_highlights": True}
        if req.tau is not None:
            kw["tau"] = req.tau
        out = det(text, **kw)
    # per-token strength: each feature spreads its importance over the tokens where it fires
    scores = [0.0] * len(out.tokens)
    feats = []
    for f in out.features:
        hl = getattr(f, "highlights", None) or []
        top = max((a for _, a in hl), default=0.0) or 1.0
        for idx, act in hl:
            if 0 <= idx < len(scores):
                scores[idx] += f.importance * (act / top)
        feats.append({"importance": round(float(f.importance), 4), "description": f.description, "spots": len(hl)})
    return {
        "label": out.label,
        "p_ai": round(float(out.p_ai), 4),
        "logit": round(float(out.logit), 4),
        "words": len(text.split()),
        "tokens": list(out.tokens),
        "token_scores": [round(float(s), 4) for s in scores],
        "features": feats[:40],
        "model": "DetectorScope (Gemma-2-2b + sparse autoencoders)",
    }


# ── landing page + entry point (what a Gradio Space runs) ──
try:  # Gradio is only needed on a Hugging Face Space; on your own machine a plain page is enough
    import gradio as gr  # noqa: E402

    with gr.Blocks(title="ArticuWrite AI detector") as _page:
        gr.Markdown("### ArticuWrite AI detector\nThis Space only serves the API used by ArticuWrite "
                    "(`/health`, `POST /api/analyze`). Model: DetectorScope (Google DeepMind, Apache-2.0).")
    app = gr.mount_gradio_app(app, _page, path="/")
except ImportError:
    from fastapi.responses import HTMLResponse

    @app.get("/", response_class=HTMLResponse)
    def _home():
        return ("<h3>ArticuWrite AI detector</h3><p>API for ArticuWrite: <code>/health</code>, "
                "<code>POST /api/analyze</code>. Model: DetectorScope (Google DeepMind, Apache-2.0).</p>")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", "7860")))
