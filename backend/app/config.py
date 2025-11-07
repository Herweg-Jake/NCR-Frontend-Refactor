from pydantic import SecretStr, validator
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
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
    
    # Redis settings (new)
    REDIS_HOST: str = "localhost"
    REDIS_PORT: int = 6379
    
    # Frontend URL
    FRONTEND_URL: str = "http://10.10.0.100:3000"
    
    # Security
    SECRET_KEY: str  # For CSRF token signing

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
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"

settings = Settings()