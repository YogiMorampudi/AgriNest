import json
import logging
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

logger = logging.getLogger(__name__)

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"


def is_expo_push_token(token: str) -> bool:
    cleaned = (token or "").strip()
    return (
        (cleaned.startswith("ExponentPushToken[") or cleaned.startswith("ExpoPushToken["))
        and cleaned.endswith("]")
    )


def dispatch_expo_push(*, tokens: list[str], title: str, body: str, data: dict | None = None) -> int:
    valid_tokens = [t.strip() for t in tokens if is_expo_push_token(t)]
    if not valid_tokens:
        return 0
    messages = [
        {
            "to": tok,
            "title": title[:120],
            "body": body[:240],
            "sound": "default",
            "channelId": "orders",
            "data": data or {},
        }
        for tok in valid_tokens
    ]
    req = Request(
        EXPO_PUSH_URL,
        data=json.dumps(messages).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Accept-Encoding": "gzip, deflate",
        },
        method="POST",
    )
    try:
        with urlopen(req, timeout=4) as resp:
            if resp.status >= 400:
                logger.warning("Expo push API returned HTTP %s", resp.status)
                return 0
            return len(messages)
    except (HTTPError, URLError, TimeoutError, OSError) as exc:
        logger.warning("Expo push notification delivery skipped: %s", type(exc).__name__)
        return 0
