import asyncio
from src.config import settings

async def is_proxy_active() -> bool:
    proc = await asyncio.create_subprocess_exec(
        "systemctl", "is-active", "--quiet", settings.PROXY_SERVICE_NAME
    )
    exit_code = await proc.wait()
    
    return exit_code == 0

async def restart_proxy_service() -> bool:
    proc = await asyncio.create_subprocess_exec(
        "systemctl", "restart", settings.PROXY_SERVICE_NAME
    )
    exit_code = await proc.wait()
    
    return exit_code == 0