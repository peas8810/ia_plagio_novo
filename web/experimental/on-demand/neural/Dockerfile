# Build with on-demand directory as context; runtime requires AVX512 VNNI CPU.
FROM python:3.12-slim
WORKDIR /opt/plagia
COPY neural/requirements.lock.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt && useradd --uid 10001 --no-create-home encoder
COPY private-encoder.py /opt/plagia/private-encoder.py
COPY neural/encoder.py neural/model_manifest.json /opt/plagia/neural/
ENV PLAGIA_MODEL_DIR=/models HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 TOKENIZERS_PARALLELISM=false HF_HUB_DISABLE_TELEMETRY=1 PYTHONDONTWRITEBYTECODE=1
USER 10001:10001
ENTRYPOINT ["python","/opt/plagia/private-encoder.py"]
