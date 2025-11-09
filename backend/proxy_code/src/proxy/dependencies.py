from src.proxy import service
from src.proxy.exceptions import ProxyCheckFailure, ProxyServiceUnavailable

async def ensure_proxy_service_is_up() -> None:
    try:
        is_active = await service.is_proxy_active()
    except Exception as e:
        raise ProxyCheckFailure() from e

    if not is_active:
        raise ProxyServiceUnavailable()
