from fastapi import APIRouter, status, Depends

from src.constants import ErrorResponse

from src.proxy import dependencies
from src.proxy import service
from src.proxy.schemas import ProxyHealthResponse, ProxyRestartResponse
from src.proxy.exceptions import ProxyRestartFailure

router = APIRouter()

@router.get(
    "/health",
    response_model=ProxyHealthResponse,
    status_code=status.HTTP_200_OK,
    summary="Check Proxy Health",
    description=(
        "Returns the health status of the proxy service. "
        "If the service is down or cannot be checked, an error is raised."
    ),
    tags=["Proxy"],
    dependencies=[Depends(dependencies.ensure_proxy_service_is_up)],
    responses={
        status.HTTP_200_OK: {
            "model": ProxyHealthResponse,
            "description": "Proxy is running and healthy.",
        },
        status.HTTP_503_SERVICE_UNAVAILABLE: {
            "model": ErrorResponse,
            "description": "Proxy service is down or not responding.",
        },
        status.HTTP_500_INTERNAL_SERVER_ERROR: {
            "model": ErrorResponse,
            "description": "Internal error occurred while checking proxy status.",
        },
    },
)
async def get_proxy_health():
    return ProxyHealthResponse(status="success")

# TODO: Restart Endpoint is a non-blocking operation currently
# May require redis to have some sort of locking mechanisms across the multiple
# Gunicorn instances
@router.post("/restart",
    response_model=ProxyRestartResponse,
    status_code=status.HTTP_200_OK,
    summary="Restart Proxy Service",
    description=(
        "Attempts to restart the proxy service. "
        "Raises an error if the service is down or restart fails."
    ),
    tags=["Proxy"],
    dependencies=[Depends(dependencies.ensure_proxy_service_is_up)],
    responses={
        status.HTTP_200_OK: {
            "model": ProxyRestartResponse,
            "description": "Proxy service restarted successfully.",
        },
        status.HTTP_503_SERVICE_UNAVAILABLE: {
            "model": ErrorResponse,
            "description": "Proxy service is down or not responding, cannot restart the proxy service.",
        },
        status.HTTP_500_INTERNAL_SERVER_ERROR: {
            "model": ErrorResponse,
            "description": "Failed to restart the proxy service due to an internal error.",
        },
    }
)
async def restart_proxy_service():
    success = await service.restart_proxy_service()

    if not success:
        raise ProxyRestartFailure()

    return ProxyRestartResponse(status="success")
