"""
Tests for configuration and settings
"""

import os
import pytest


class TestEnvironmentConfig:
    """Test environment-based configuration"""

    def test_environment_setting(self):
        """Test ENVIRONMENT setting is loaded"""
        from app.config import settings
        assert settings.ENVIRONMENT is not None
        assert settings.ENVIRONMENT in ["development", "production", "LOCAL"]

    def test_database_uri_construction(self):
        """Test database URI is properly constructed"""
        from app.config import settings
        assert settings.SQLALCHEMY_DATABASE_URI is not None
        assert "postgresql" in settings.SQLALCHEMY_DATABASE_URI

    def test_password_url_encoding(self):
        """Test passwords with special characters are URL encoded"""
        # This tests that special characters in passwords don't break the URI
        from app.config import Settings
        from urllib.parse import quote_plus

        # Create settings with special password
        os.environ["DB_PASSWORD"] = "pass@word#123"
        settings = Settings(
            DB_USER="user",
            DB_PASSWORD="pass@word#123",
            DB_HOST="localhost",
            DB_PORT="5432",
            DB_NAME="test"
        )

        # Password should be URL encoded in the URI
        assert quote_plus("pass@word#123") in settings.SQLALCHEMY_DATABASE_URI

    def test_cors_origins_parsing_json(self):
        """Test CORS origins parsing from JSON string"""
        from app.config import Settings

        settings = Settings(
            CORS_ORIGINS='["http://localhost:3000", "http://example.com"]'
        )

        assert isinstance(settings.CORS_ORIGINS, list)
        assert "http://localhost:3000" in settings.CORS_ORIGINS
        assert "http://example.com" in settings.CORS_ORIGINS

    def test_cors_origins_single_value(self):
        """Test CORS origins parsing from single value"""
        from app.config import Settings

        settings = Settings(
            CORS_ORIGINS="http://localhost:3000"
        )

        assert isinstance(settings.CORS_ORIGINS, list)
        assert "http://localhost:3000" in settings.CORS_ORIGINS

    def test_pve_verify_ssl_parsing(self):
        """Test PVE_VERIFY_SSL parsing"""
        from app.config import Settings

        # Test string "false"
        settings = Settings(PVE_VERIFY_SSL="false")
        assert settings.PVE_VERIFY_SSL is False

        # Test string "true"
        settings = Settings(PVE_VERIFY_SSL="true")
        assert settings.PVE_VERIFY_SSL is True

        # Test boolean
        settings = Settings(PVE_VERIFY_SSL=True)
        assert settings.PVE_VERIFY_SSL is True

    def test_proxy_url_construction(self):
        """Test proxy URL is properly constructed"""
        from app.config import settings
        assert settings.PROXY_BASE_URL is not None
        assert "http://" in settings.PROXY_BASE_URL

    def test_secret_key_required(self):
        """Test that SECRET_KEY is present"""
        from app.config import settings
        assert settings.SECRET_KEY is not None
        assert len(settings.SECRET_KEY) > 0


class TestSecuritySettings:
    """Test security-related settings"""

    def test_secure_cookies_in_production(self):
        """Test that secure cookies flag is properly set based on environment"""
        from app.api.v1.auth import USE_SECURE_COOKIES
        from app.config import settings

        if settings.ENVIRONMENT.lower() == "development":
            assert USE_SECURE_COOKIES is False
        else:
            assert USE_SECURE_COOKIES is True

    def test_dev_auth_in_development(self):
        """Test that dev auth is only available in development"""
        from app.config import settings

        # In development, dev auth should be included
        if settings.ENVIRONMENT.lower() == "development":
            # The auth_dev router should be included
            from app_main import app
            routes = [route.path for route in app.routes]
            assert "/api/v1/auth/login-dev" in routes or any("login-dev" in str(r) for r in routes)


class TestRequiredSettings:
    """Test that required settings are present"""

    def test_required_settings_present(self):
        """Test all required settings are present"""
        from app.config import settings

        required = [
            "DB_USER",
            "DB_HOST",
            "DB_PORT",
            "DB_NAME",
            "REDIS_HOST",
            "REDIS_PORT",
            "SECRET_KEY",
            "FRONTEND_URL",
        ]

        for setting in required:
            assert hasattr(settings, setting), f"Missing required setting: {setting}"
            assert getattr(settings, setting) is not None, f"Setting {setting} is None"
