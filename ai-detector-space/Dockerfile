# Hugging Face Space (Docker): ArticuWrite's AI-detection server, a thin wrapper around DetectorScope.
# The free "CPU basic" Space (2 vCPU, 16 GB RAM) is enough; one essay takes roughly 10-40 seconds.
FROM python:3.11-slim

RUN useradd -m -u 1000 user
ENV HOME=/home/user PATH=/home/user/.local/bin:$PATH HF_HOME=/home/user/.cache/huggingface \
    PYTHONUNBUFFERED=1 HF_HUB_DISABLE_XET=1
WORKDIR /home/user/app

# CPU-only PyTorch keeps the image small
RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu
RUN pip install --no-cache-dir detectorscope fastapi "uvicorn[standard]"

COPY --chown=user app.py .
USER user

# Which pages may call this server from a browser (a regular expression on the page's origin)
ENV ALLOWED_ORIGIN_REGEX="^https://l2practice\.github\.io$|^http://localhost(:[0-9]+)?$"

EXPOSE 7860
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "7860"]
