FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN groupadd --system agrinest \
    && useradd --system --gid agrinest --create-home agrinest \
    && mkdir -p /app/staticfiles /app/media \
    && chown -R agrinest:agrinest /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=agrinest:agrinest . .
RUN chmod +x /app/entrypoint.sh

USER agrinest
EXPOSE 8000

CMD ["/app/entrypoint.sh"]
