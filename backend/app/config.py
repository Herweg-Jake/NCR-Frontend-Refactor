from pydantic import SecretStr, validator
from pydantic_settings import BaseSettings
from typing import List, Union

class Settings(BaseSettings):
    # Application settings
    ENVIRONMENT: str = "development"

    # Database settings
    DB_USER: str
    DB_PASSWORD: str
    DB_HOST: str
    DB_PORT: str
    DB_NAME: str
    SQLALCHEMY_DATABASE_URI: str = None

    # Keycloak settings
    KEYCLOAK_URL: str
    KEYCLOAK_REALM: str
    KEYCLOAK_CLIENT_ID: str
    KEYCLOAK_CLIENT_SECRET: str
    KEYCLOAK_REDIRECT_URI: str

    # Proxmox settings
    PVE_HOST: str
    PVE_USER: str
    PVE_PASSWORD: SecretStr
    PVE_VERIFY_SSL: Union[bool, str] = False

    # Redis settings
    REDIS_HOST: str = "localhost"
    REDIS_PORT: int = 6379

    # Frontend URL
    FRONTEND_URL: str = "http://10.10.0.100:3000"

    # CORS origins
    CORS_ORIGINS: Union[str, List[str]] = '["http://localhost:5173", "http://localhost:3000"]'

    # Proxy settings
    PROXY_HOST: str = "proxy"  # Proxy service hostname
    PROXY_PORT: int = 8001     # Proxy service port
    PROXY_BASE_URL: str = None # Will be constructed from PROXY_HOST and PROXY_PORT

    # VNC/Console settings
    VNC_BASE_PORT: int = 5900  # Base port for VNC connections

    # Security
    SECRET_KEY: str  # For CSRF token signing

    # Email settings
    SMTP_HOST: str = "localhost"
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_TLS: bool = True
    SMTP_SSL: bool = False
    EMAIL_FROM_ADDRESS: str = "noreply@ncr.edu"
    EMAIL_FROM_NAME: str = "NCR Platform"
    EMAIL_ENABLED: bool = False  # Disabled by default for development

    # File Storage settings
    FILE_STORAGE_TYPE: str = "local"  # "local" or "s3"
    FILE_STORAGE_PATH: str = "./uploads"  # Local storage path

    # S3-compatible storage settings
    S3_ENDPOINT_URL: str = ""  # e.g., "https://s3.amazonaws.com" or MinIO endpoint
    S3_BUCKET_NAME: str = "ncr-uploads"
    S3_ACCESS_KEY: str = ""
    S3_SECRET_KEY: str = ""
    S3_REGION: str = "us-east-1"
    S3_PRESIGNED_URL_EXPIRY: int = 3600  # Seconds (1 hour default)

    # File upload limits
    MAX_FILE_SIZE_MB: int = 50  # Maximum file size in MB
    MAX_FILES_PER_UPLOAD: int = 10  # Maximum files per upload request

    # Allowed file types (comma-separated extensions or "*" for all)
    ALLOWED_FILE_TYPES: str = ".pdf,.doc,.docx,.txt,.py,.java,.c,.cpp,.h,.js,.ts,.html,.css,.json,.xml,.zip,.tar,.gz,.png,.jpg,.jpeg,.gif"

    # Virus scanning settings
    VIRUS_SCAN_ENABLED: bool = False  # Enable ClamAV scanning
    CLAMAV_HOST: str = "clamav"
    CLAMAV_PORT: int = 3310

    # Webhook settings
    WEBHOOKS_ENABLED: bool = True  # Enable webhook system
    WEBHOOK_MAX_PAYLOAD_SIZE: int = 1048576  # 1MB max payload size
    WEBHOOK_DEFAULT_TIMEOUT: int = 30  # Default timeout in seconds

    @validator("SQLALCHEMY_DATABASE_URI", pre=True)
    def db_connection(cls, v, values):
        if v is not None:
            return v
        user = values.get("DB_USER")
        password = values.get("DB_PASSWORD")
        host = values.get("DB_HOST")
        port = values.get("DB_PORT")
        db = values.get("DB_NAME")

        from urllib.parse import quote_plus
        safe_password = quote_plus(password)

        return f"postgresql+psycopg2://{user}:{safe_password}@{host}:{port}/{db}"

    @validator("PROXY_BASE_URL", pre=True)
    def proxy_url(cls, v, values):
        if v is not None:
            return v
        host = values.get("PROXY_HOST", "proxy")
        port = values.get("PROXY_PORT", 8001)
        return f"http://{host}:{port}"

    @validator("CORS_ORIGINS", pre=True)
    def parse_cors_origins(cls, v):
        if isinstance(v, str):
            import json
            try:
                return json.loads(v)
            except json.JSONDecodeError:
                # If it's a single URL, wrap it in a list
                return [v]
        return v

    @validator("PVE_VERIFY_SSL", pre=True)
    def parse_pve_verify_ssl(cls, v):
        if isinstance(v, str):
            return v.lower() in ('true', '1', 'yes')
        return bool(v)

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"  # Ignore extra fields not defined in the model
        case_sensitive = False  # Allow case-insensitive environment variables

settings = Settings()