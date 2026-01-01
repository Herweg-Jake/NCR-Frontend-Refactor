"""
File Storage Service

Provides file storage functionality with:
- Local filesystem storage
- S3-compatible storage (AWS S3, MinIO, etc.)
- File type validation
- Virus scanning hooks (ClamAV)
- Presigned URL generation for secure access
- Orphaned file cleanup
"""

import os
import uuid
import hashlib
import logging
import mimetypes
import socket
from pathlib import Path
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, List, Tuple, BinaryIO
from urllib.parse import urljoin

from app.config import settings

logger = logging.getLogger(__name__)


class FileValidationError(Exception):
    """Raised when file validation fails"""
    pass


class FileStorageError(Exception):
    """Raised when file storage operation fails"""
    pass


class VirusScanError(Exception):
    """Raised when virus scan fails or detects a threat"""
    pass


class FileStorage:
    """
    Unified file storage service supporting local and S3-compatible storage.
    """

    def __init__(self):
        self.storage_type = settings.FILE_STORAGE_TYPE.lower()
        self.local_path = Path(settings.FILE_STORAGE_PATH)
        self.max_file_size = settings.MAX_FILE_SIZE_MB * 1024 * 1024  # Convert to bytes
        self.max_files_per_upload = settings.MAX_FILES_PER_UPLOAD
        self.allowed_extensions = self._parse_allowed_extensions()
        self.virus_scan_enabled = settings.VIRUS_SCAN_ENABLED
        self.clamav_host = settings.CLAMAV_HOST
        self.clamav_port = settings.CLAMAV_PORT

        # S3 settings
        self.s3_client = None
        if self.storage_type == 's3':
            self._init_s3_client()

        # Ensure local storage directory exists
        if self.storage_type == 'local':
            self._ensure_local_storage()

    def _parse_allowed_extensions(self) -> set:
        """Parse allowed file extensions from config"""
        extensions_str = settings.ALLOWED_FILE_TYPES
        if extensions_str == '*':
            return set()  # Empty set means all allowed
        return {ext.strip().lower() for ext in extensions_str.split(',')}

    def _ensure_local_storage(self):
        """Ensure local storage directory exists"""
        try:
            self.local_path.mkdir(parents=True, exist_ok=True)
            logger.info(f"Local storage directory ready: {self.local_path}")
        except Exception as e:
            logger.error(f"Failed to create local storage directory: {e}")
            raise FileStorageError(f"Cannot create storage directory: {e}")

    def _init_s3_client(self):
        """Initialize S3 client"""
        try:
            import boto3
            from botocore.config import Config

            config = Config(
                signature_version='s3v4',
                retries={'max_attempts': 3, 'mode': 'standard'}
            )

            if settings.S3_ENDPOINT_URL:
                self.s3_client = boto3.client(
                    's3',
                    endpoint_url=settings.S3_ENDPOINT_URL,
                    aws_access_key_id=settings.S3_ACCESS_KEY,
                    aws_secret_access_key=settings.S3_SECRET_KEY,
                    region_name=settings.S3_REGION,
                    config=config
                )
            else:
                self.s3_client = boto3.client(
                    's3',
                    aws_access_key_id=settings.S3_ACCESS_KEY,
                    aws_secret_access_key=settings.S3_SECRET_KEY,
                    region_name=settings.S3_REGION,
                    config=config
                )
            logger.info("S3 client initialized successfully")
        except ImportError:
            logger.error("boto3 not installed. S3 storage requires: pip install boto3")
            raise FileStorageError("boto3 required for S3 storage")
        except Exception as e:
            logger.error(f"Failed to initialize S3 client: {e}")
            raise FileStorageError(f"S3 initialization failed: {e}")

    def validate_file(
        self,
        filename: str,
        file_size: int,
        content_type: Optional[str] = None
    ) -> Tuple[str, str]:
        """
        Validate a file before upload.

        Args:
            filename: Original filename
            file_size: File size in bytes
            content_type: MIME type from upload

        Returns:
            Tuple of (sanitized_filename, detected_mime_type)

        Raises:
            FileValidationError: If validation fails
        """
        # Check file size
        if file_size > self.max_file_size:
            max_mb = self.max_file_size / (1024 * 1024)
            raise FileValidationError(
                f"File too large. Maximum size is {max_mb}MB"
            )

        if file_size == 0:
            raise FileValidationError("Empty files are not allowed")

        # Sanitize filename
        sanitized = self._sanitize_filename(filename)
        if not sanitized:
            raise FileValidationError("Invalid filename")

        # Check extension
        extension = self._get_extension(sanitized)
        if self.allowed_extensions and extension.lower() not in self.allowed_extensions:
            raise FileValidationError(
                f"File type '{extension}' not allowed. "
                f"Allowed types: {', '.join(sorted(self.allowed_extensions))}"
            )

        # Detect MIME type
        mime_type = content_type or mimetypes.guess_type(sanitized)[0] or 'application/octet-stream'

        # Validate MIME type matches extension (basic check)
        if not self._validate_mime_extension(extension, mime_type):
            logger.warning(
                f"MIME type mismatch: {mime_type} for extension {extension}"
            )
            # Don't reject, just log - some uploads have incorrect content-type

        return sanitized, mime_type

    def _sanitize_filename(self, filename: str) -> str:
        """Remove dangerous characters from filename"""
        # Remove path separators and null bytes
        sanitized = filename.replace('/', '').replace('\\', '').replace('\0', '')
        # Remove leading dots (hidden files)
        while sanitized.startswith('.'):
            sanitized = sanitized[1:]
        # Limit length
        if len(sanitized) > 255:
            name, ext = os.path.splitext(sanitized)
            sanitized = name[:255-len(ext)] + ext
        return sanitized

    def _get_extension(self, filename: str) -> str:
        """Extract file extension including the dot"""
        _, ext = os.path.splitext(filename)
        return ext.lower()

    def _validate_mime_extension(self, extension: str, mime_type: str) -> bool:
        """Basic validation that MIME type matches extension"""
        mime_ext_map = {
            '.pdf': ['application/pdf'],
            '.doc': ['application/msword'],
            '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
            '.txt': ['text/plain'],
            '.py': ['text/x-python', 'text/plain'],
            '.java': ['text/x-java-source', 'text/plain'],
            '.js': ['application/javascript', 'text/javascript', 'text/plain'],
            '.ts': ['application/typescript', 'text/plain'],
            '.html': ['text/html'],
            '.css': ['text/css'],
            '.json': ['application/json', 'text/plain'],
            '.xml': ['application/xml', 'text/xml'],
            '.zip': ['application/zip', 'application/x-zip-compressed'],
            '.tar': ['application/x-tar'],
            '.gz': ['application/gzip', 'application/x-gzip'],
            '.png': ['image/png'],
            '.jpg': ['image/jpeg'],
            '.jpeg': ['image/jpeg'],
            '.gif': ['image/gif'],
        }
        expected = mime_ext_map.get(extension.lower(), [])
        if not expected:
            return True  # Unknown extension, allow
        return mime_type.lower() in [m.lower() for m in expected]

    def generate_file_key(
        self,
        original_filename: str,
        entity_type: str,
        entity_id: int
    ) -> str:
        """
        Generate a unique file key for storage.

        Format: {entity_type}/{entity_id}/{uuid}/{sanitized_filename}
        """
        sanitized = self._sanitize_filename(original_filename)
        unique_id = uuid.uuid4().hex
        return f"{entity_type}/{entity_id}/{unique_id}/{sanitized}"

    def compute_hash(self, file_content: bytes) -> str:
        """Compute SHA-256 hash of file content"""
        return hashlib.sha256(file_content).hexdigest()

    async def scan_for_viruses(self, file_content: bytes) -> Tuple[bool, str]:
        """
        Scan file content for viruses using ClamAV.

        Args:
            file_content: File bytes to scan

        Returns:
            Tuple of (is_clean, result_message)
        """
        if not self.virus_scan_enabled:
            return True, "Virus scanning disabled"

        try:
            import asyncio

            # Connect to ClamAV daemon
            reader, writer = await asyncio.wait_for(
                asyncio.open_connection(self.clamav_host, self.clamav_port),
                timeout=10.0
            )

            try:
                # Use INSTREAM command for scanning
                writer.write(b'zINSTREAM\0')
                await writer.drain()

                # Send file in chunks
                chunk_size = 2048
                for i in range(0, len(file_content), chunk_size):
                    chunk = file_content[i:i+chunk_size]
                    size = len(chunk).to_bytes(4, byteorder='big')
                    writer.write(size + chunk)
                    await writer.drain()

                # End stream
                writer.write(b'\x00\x00\x00\x00')
                await writer.drain()

                # Read response
                response = await asyncio.wait_for(reader.read(1024), timeout=60.0)
                result = response.decode('utf-8').strip()

                if 'OK' in result:
                    return True, "Clean"
                elif 'FOUND' in result:
                    return False, result
                else:
                    return True, f"Unknown response: {result}"

            finally:
                writer.close()
                await writer.wait_closed()

        except asyncio.TimeoutError:
            logger.error("ClamAV scan timeout")
            return True, "Scan timeout - allowed"
        except ConnectionRefusedError:
            logger.warning("ClamAV not available")
            return True, "Scanner unavailable - allowed"
        except Exception as e:
            logger.error(f"Virus scan error: {e}")
            return True, f"Scan error: {e}"

    async def save_file(
        self,
        file_key: str,
        file_content: bytes,
        content_type: str
    ) -> Dict[str, Any]:
        """
        Save file to storage.

        Args:
            file_key: Unique file key/path
            file_content: File bytes
            content_type: MIME type

        Returns:
            Dict with storage details (path, bucket, etc.)
        """
        if self.storage_type == 's3':
            return await self._save_to_s3(file_key, file_content, content_type)
        else:
            return await self._save_to_local(file_key, file_content)

    async def _save_to_local(
        self,
        file_key: str,
        file_content: bytes
    ) -> Dict[str, Any]:
        """Save file to local filesystem"""
        import asyncio

        file_path = self.local_path / file_key

        try:
            # Create parent directories
            await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: file_path.parent.mkdir(parents=True, exist_ok=True)
            )

            # Write file
            await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: file_path.write_bytes(file_content)
            )

            logger.info(f"File saved locally: {file_path}")
            return {
                'storage_type': 'local',
                'storage_path': str(file_path),
                'bucket_name': None
            }

        except Exception as e:
            logger.error(f"Failed to save file locally: {e}")
            raise FileStorageError(f"Local storage failed: {e}")

    async def _save_to_s3(
        self,
        file_key: str,
        file_content: bytes,
        content_type: str
    ) -> Dict[str, Any]:
        """Save file to S3"""
        import asyncio
        from io import BytesIO

        try:
            await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: self.s3_client.upload_fileobj(
                    BytesIO(file_content),
                    settings.S3_BUCKET_NAME,
                    file_key,
                    ExtraArgs={
                        'ContentType': content_type,
                        'ServerSideEncryption': 'AES256'
                    }
                )
            )

            logger.info(f"File saved to S3: {file_key}")
            return {
                'storage_type': 's3',
                'storage_path': file_key,
                'bucket_name': settings.S3_BUCKET_NAME
            }

        except Exception as e:
            logger.error(f"Failed to save file to S3: {e}")
            raise FileStorageError(f"S3 storage failed: {e}")

    async def get_file(self, file_key: str) -> bytes:
        """
        Retrieve file content from storage.

        Args:
            file_key: File key/path

        Returns:
            File content as bytes
        """
        if self.storage_type == 's3':
            return await self._get_from_s3(file_key)
        else:
            return await self._get_from_local(file_key)

    async def _get_from_local(self, file_key: str) -> bytes:
        """Get file from local storage"""
        import asyncio

        file_path = self.local_path / file_key

        try:
            content = await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: file_path.read_bytes()
            )
            return content
        except FileNotFoundError:
            raise FileStorageError(f"File not found: {file_key}")
        except Exception as e:
            raise FileStorageError(f"Failed to read file: {e}")

    async def _get_from_s3(self, file_key: str) -> bytes:
        """Get file from S3"""
        import asyncio
        from io import BytesIO

        try:
            response = await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: self.s3_client.get_object(
                    Bucket=settings.S3_BUCKET_NAME,
                    Key=file_key
                )
            )
            return response['Body'].read()
        except self.s3_client.exceptions.NoSuchKey:
            raise FileStorageError(f"File not found: {file_key}")
        except Exception as e:
            raise FileStorageError(f"Failed to get file from S3: {e}")

    def generate_presigned_url(
        self,
        file_key: str,
        filename: str,
        expiry_seconds: Optional[int] = None
    ) -> Optional[str]:
        """
        Generate a presigned URL for secure file download.

        Args:
            file_key: File key/path
            filename: Original filename for Content-Disposition
            expiry_seconds: URL expiry time (default from config)

        Returns:
            Presigned URL or None for local storage
        """
        if self.storage_type != 's3':
            # For local storage, return None - use download endpoint instead
            return None

        expiry = expiry_seconds or settings.S3_PRESIGNED_URL_EXPIRY

        try:
            url = self.s3_client.generate_presigned_url(
                'get_object',
                Params={
                    'Bucket': settings.S3_BUCKET_NAME,
                    'Key': file_key,
                    'ResponseContentDisposition': f'attachment; filename="{filename}"'
                },
                ExpiresIn=expiry
            )
            return url
        except Exception as e:
            logger.error(f"Failed to generate presigned URL: {e}")
            return None

    async def delete_file(self, file_key: str) -> bool:
        """
        Delete a file from storage.

        Args:
            file_key: File key/path

        Returns:
            True if deleted successfully
        """
        if self.storage_type == 's3':
            return await self._delete_from_s3(file_key)
        else:
            return await self._delete_from_local(file_key)

    async def _delete_from_local(self, file_key: str) -> bool:
        """Delete file from local storage"""
        import asyncio

        file_path = self.local_path / file_key

        try:
            await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: file_path.unlink(missing_ok=True)
            )

            # Try to remove empty parent directories
            try:
                parent = file_path.parent
                while parent != self.local_path:
                    if not any(parent.iterdir()):
                        parent.rmdir()
                        parent = parent.parent
                    else:
                        break
            except Exception:
                pass  # Ignore directory cleanup errors

            logger.info(f"File deleted: {file_key}")
            return True

        except Exception as e:
            logger.error(f"Failed to delete file: {e}")
            return False

    async def _delete_from_s3(self, file_key: str) -> bool:
        """Delete file from S3"""
        import asyncio

        try:
            await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: self.s3_client.delete_object(
                    Bucket=settings.S3_BUCKET_NAME,
                    Key=file_key
                )
            )
            logger.info(f"File deleted from S3: {file_key}")
            return True
        except Exception as e:
            logger.error(f"Failed to delete file from S3: {e}")
            return False

    async def cleanup_orphaned_files(
        self,
        db,
        days_old: int = 30,
        dry_run: bool = True
    ) -> Dict[str, Any]:
        """
        Clean up orphaned files (files not linked to any entity).

        Args:
            db: Database session
            days_old: Only delete files orphaned for this many days
            dry_run: If True, only report without deleting

        Returns:
            Cleanup statistics
        """
        from app.database.models import StoredFile, FileStorageStatus
        from datetime import datetime, timedelta

        cutoff_date = datetime.utcnow() - timedelta(days=days_old)

        # Find orphaned files
        orphaned_files = db.query(StoredFile).filter(
            StoredFile.is_orphan == True,
            StoredFile.is_deleted == False,
            StoredFile.uploaded_at < cutoff_date
        ).all()

        stats = {
            'files_found': len(orphaned_files),
            'files_deleted': 0,
            'bytes_freed': 0,
            'errors': [],
            'dry_run': dry_run
        }

        for stored_file in orphaned_files:
            try:
                if not dry_run:
                    # Delete from storage
                    await self.delete_file(stored_file.file_key)

                    # Mark as deleted in database
                    stored_file.is_deleted = True
                    stored_file.deleted_at = datetime.utcnow()
                    stored_file.status = FileStorageStatus.DELETED

                stats['files_deleted'] += 1
                stats['bytes_freed'] += stored_file.file_size

            except Exception as e:
                stats['errors'].append({
                    'file_id': stored_file.id,
                    'file_key': stored_file.file_key,
                    'error': str(e)
                })

        if not dry_run:
            db.commit()

        logger.info(
            f"Orphan cleanup: {stats['files_deleted']} files, "
            f"{stats['bytes_freed'] / (1024*1024):.2f} MB freed"
        )

        return stats


# Singleton instance
file_storage = FileStorage()
