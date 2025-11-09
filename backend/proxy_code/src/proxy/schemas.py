from pydantic import BaseModel, Field

class ProxyHealthResponse(BaseModel):
    """
    Response model for the `/health` endpoint.

    Indicates the current health status of the proxy service.
    """
    status: str = Field(..., example="success", description="Health status of the proxy service.")

class ProxyRestartResponse(BaseModel):
    """
    Response model for the `/restart` endpoint.

    Indicates whether the proxy service was successfully restarted.
    """
    status: str = Field(..., example="success", description="Restart result status.")