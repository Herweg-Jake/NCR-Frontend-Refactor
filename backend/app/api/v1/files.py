"""
File Upload/Download API Endpoints

Provides endpoints for:
- File upload with validation and virus scanning
- File download with access control
- Presigned URL generation for S3 storage
- File metadata and deletion
- Admin file management and cleanup
"""

from fastapi import (
    APIRouter, Depends, HTTPException, status, Request,
    UploadFile, File, Form, Query
)
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import datetime
import io

from app.database import get_db
from app.database.models import (
    User, UserRole, StoredFile, FileStorageStatus,
    Assignment, Submission, Course, Enrollment
)
from app.api.v1.auth import get_current_user
from app.core.file_storage import (
    file_storage, FileValidationError, FileStorageError
)
from app.core.csrf import verify_csrf_token
from app.core.audit import log_action_from_request

router = APIRouter(prefix="/files", tags=["Files"])


# ============================================================================
# Pydantic Models
# ============================================================================

class FileUploadResponse(BaseModel):
    """Response after file upload"""
    id: int
    file_key: str
    original_filename: str
    file_size: int
    mime_type: str
    status: str
    message: str

    class Config:
        from_attributes = True


class FileMetadataResponse(BaseModel):
    """File metadata response"""
    id: int
    file_key: str
    original_filename: str
    file_extension: Optional[str]
    mime_type: Optional[str]
    file_size: int
    status: str
    entity_type: Optional[str]
    entity_id: Optional[int]
    uploaded_at: datetime
    download_count: int
    virus_scan_result: Optional[str]

    class Config:
        from_attributes = True


class FileListResponse(BaseModel):
    """List of files"""
    files: List[FileMetadataResponse]
    total: int
    page: int
    page_size: int


class PresignedUrlResponse(BaseModel):
    """Presigned URL response"""
    url: Optional[str]
    expires_in: int
    download_endpoint: str


class FileCleanupResponse(BaseModel):
    """Cleanup operation response"""
    files_found: int
    files_deleted: int
    bytes_freed: int
    errors: List[Dict[str, Any]]
    dry_run: bool


class FileStatsResponse(BaseModel):
    """File storage statistics"""
    total_files: int
    total_size_bytes: int
    by_status: Dict[str, int]
    by_entity_type: Dict[str, int]
    orphaned_files: int


# ============================================================================
# Helper Functions
# ============================================================================

def get_client_ip(request: Request) -> str:
    """Extract client IP from request"""
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


async def check_file_access(
    file_record: StoredFile,
    user: User,
    db: Session
) -> bool:
    """
    Check if user has access to the file.

    Rules:
    - Admins can access all files
    - Instructors can access files in their courses
    - Users can access their own uploads
    - Students can access files from submissions they own
    """
    # Admins have full access
    if user.role == UserRole.ADMIN:
        return True

    # User uploaded the file
    if file_record.uploaded_by == user.id:
        return True

    # Check entity-based access
    if file_record.entity_type == 'submission':
        submission = db.query(Submission).filter(
            Submission.id == file_record.entity_id
        ).first()
        if submission:
            # Student owns the submission
            if submission.student_id == user.id:
                return True
            # Instructor owns the course
            if user.role == UserRole.INSTRUCTOR:
                assignment = db.query(Assignment).filter(
                    Assignment.id == submission.assignment_id
                ).first()
                if assignment:
                    course = db.query(Course).filter(
                        Course.id == assignment.course_id,
                        Course.instructor_id == user.id
                    ).first()
                    if course:
                        return True

    elif file_record.entity_type == 'assignment':
        assignment = db.query(Assignment).filter(
            Assignment.id == file_record.entity_id
        ).first()
        if assignment:
            # Instructor created the assignment
            if assignment.created_by == user.id:
                return True
            # Student is enrolled in the course
            if user.role == UserRole.STUDENT:
                enrollment = db.query(Enrollment).filter(
                    Enrollment.student_id == user.id,
                    Enrollment.course_id == assignment.course_id,
                    Enrollment.is_active == True
                ).first()
                if enrollment:
                    return True

    elif file_record.entity_type == 'course_material':
        course = db.query(Course).filter(
            Course.id == file_record.entity_id
        ).first()
        if course:
            # Instructor owns the course
            if course.instructor_id == user.id:
                return True
            # Student is enrolled
            enrollment = db.query(Enrollment).filter(
                Enrollment.student_id == user.id,
                Enrollment.course_id == course.id,
                Enrollment.is_active == True
            ).first()
            if enrollment:
                return True

    return False


# ============================================================================
# File Upload Endpoints
# ============================================================================

@router.post(
    "/upload",
    response_model=FileUploadResponse,
    dependencies=[Depends(verify_csrf_token)]
)
async def upload_file(
    request: Request,
    file: UploadFile = File(...),
    entity_type: str = Form(...),
    entity_id: int = Form(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Upload a single file.

    - Validates file type and size
    - Scans for viruses if enabled
    - Stores in configured storage (local or S3)
    - Returns file metadata
    """
    try:
        # Read file content
        content = await file.read()
        file_size = len(content)

        # Validate file
        sanitized_name, mime_type = file_storage.validate_file(
            filename=file.filename,
            file_size=file_size,
            content_type=file.content_type
        )

        # Generate unique file key
        file_key = file_storage.generate_file_key(
            original_filename=sanitized_name,
            entity_type=entity_type,
            entity_id=entity_id
        )

        # Compute hash
        file_hash = file_storage.compute_hash(content)

        # Create database record
        stored_file = StoredFile(
            file_key=file_key,
            original_filename=sanitized_name,
            file_extension=file_storage._get_extension(sanitized_name),
            mime_type=mime_type,
            file_size=file_size,
            file_hash=file_hash,
            entity_type=entity_type,
            entity_id=entity_id,
            uploaded_by=current_user.id,
            upload_ip=get_client_ip(request),
            status=FileStorageStatus.PENDING,
        )
        db.add(stored_file)
        db.flush()  # Get the ID

        # Virus scan if enabled
        scan_message = "Scan disabled"
        if file_storage.virus_scan_enabled:
            stored_file.status = FileStorageStatus.SCANNING
            db.commit()

            is_clean, scan_result = await file_storage.scan_for_viruses(content)
            stored_file.virus_scanned_at = datetime.utcnow()
            stored_file.virus_scan_result = scan_result

            if not is_clean:
                stored_file.status = FileStorageStatus.INFECTED
                stored_file.status_message = scan_result
                db.commit()

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"File rejected: {scan_result}"
                )

            scan_message = scan_result

        # Save to storage
        storage_info = await file_storage.save_file(
            file_key=file_key,
            file_content=content,
            content_type=mime_type
        )

        # Update record with storage info
        stored_file.storage_type = storage_info['storage_type']
        stored_file.storage_path = storage_info['storage_path']
        stored_file.bucket_name = storage_info.get('bucket_name')
        stored_file.status = (
            FileStorageStatus.CLEAN if file_storage.virus_scan_enabled
            else FileStorageStatus.UPLOADED
        )
        stored_file.status_message = "Upload successful"

        db.commit()
        db.refresh(stored_file)

        # Audit log
        await log_action_from_request(
            db=db,
            request=request,
            user_id=current_user.id,
            action="file_upload",
            resource_type="file",
            resource_id=stored_file.id,
            details={
                "filename": sanitized_name,
                "size": file_size,
                "entity_type": entity_type,
                "entity_id": entity_id,
                "scan_result": scan_message,
            },
        )

        return FileUploadResponse(
            id=stored_file.id,
            file_key=stored_file.file_key,
            original_filename=stored_file.original_filename,
            file_size=stored_file.file_size,
            mime_type=stored_file.mime_type,
            status=stored_file.status.value,
            message="File uploaded successfully"
        )

    except FileValidationError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except FileStorageError as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Storage error: {str(e)}"
        )
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Upload failed: {str(e)}"
        )


@router.post(
    "/upload/multiple",
    response_model=List[FileUploadResponse],
    dependencies=[Depends(verify_csrf_token)]
)
async def upload_multiple_files(
    request: Request,
    files: List[UploadFile] = File(...),
    entity_type: str = Form(...),
    entity_id: int = Form(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Upload multiple files at once.

    Returns list of upload results (some may succeed while others fail).
    """
    if len(files) > file_storage.max_files_per_upload:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Maximum {file_storage.max_files_per_upload} files per upload"
        )

    results = []

    for file in files:
        try:
            # Read file content
            content = await file.read()
            file_size = len(content)

            # Validate file
            sanitized_name, mime_type = file_storage.validate_file(
                filename=file.filename,
                file_size=file_size,
                content_type=file.content_type
            )

            # Generate unique file key
            file_key = file_storage.generate_file_key(
                original_filename=sanitized_name,
                entity_type=entity_type,
                entity_id=entity_id
            )

            # Compute hash
            file_hash = file_storage.compute_hash(content)

            # Create database record
            stored_file = StoredFile(
                file_key=file_key,
                original_filename=sanitized_name,
                file_extension=file_storage._get_extension(sanitized_name),
                mime_type=mime_type,
                file_size=file_size,
                file_hash=file_hash,
                entity_type=entity_type,
                entity_id=entity_id,
                uploaded_by=current_user.id,
                upload_ip=get_client_ip(request),
                status=FileStorageStatus.PENDING,
            )
            db.add(stored_file)
            db.flush()

            # Virus scan if enabled
            if file_storage.virus_scan_enabled:
                is_clean, scan_result = await file_storage.scan_for_viruses(content)
                stored_file.virus_scanned_at = datetime.utcnow()
                stored_file.virus_scan_result = scan_result

                if not is_clean:
                    stored_file.status = FileStorageStatus.INFECTED
                    stored_file.status_message = scan_result
                    db.commit()

                    results.append(FileUploadResponse(
                        id=stored_file.id,
                        file_key=file_key,
                        original_filename=sanitized_name,
                        file_size=file_size,
                        mime_type=mime_type,
                        status="infected",
                        message=f"File rejected: {scan_result}"
                    ))
                    continue

            # Save to storage
            storage_info = await file_storage.save_file(
                file_key=file_key,
                file_content=content,
                content_type=mime_type
            )

            # Update record
            stored_file.storage_type = storage_info['storage_type']
            stored_file.storage_path = storage_info['storage_path']
            stored_file.bucket_name = storage_info.get('bucket_name')
            stored_file.status = (
                FileStorageStatus.CLEAN if file_storage.virus_scan_enabled
                else FileStorageStatus.UPLOADED
            )
            stored_file.status_message = "Upload successful"

            db.commit()

            results.append(FileUploadResponse(
                id=stored_file.id,
                file_key=stored_file.file_key,
                original_filename=stored_file.original_filename,
                file_size=stored_file.file_size,
                mime_type=stored_file.mime_type,
                status=stored_file.status.value,
                message="File uploaded successfully"
            ))

        except (FileValidationError, FileStorageError) as e:
            results.append(FileUploadResponse(
                id=0,
                file_key="",
                original_filename=file.filename or "unknown",
                file_size=0,
                mime_type="",
                status="error",
                message=str(e)
            ))
        except Exception as e:
            results.append(FileUploadResponse(
                id=0,
                file_key="",
                original_filename=file.filename or "unknown",
                file_size=0,
                mime_type="",
                status="error",
                message=f"Upload failed: {str(e)}"
            ))

    # Audit log
    successful = [r for r in results if r.status not in ('error', 'infected')]
    if successful:
        await log_action_from_request(
            db=db,
            request=request,
            user_id=current_user.id,
            action="file_upload_batch",
            resource_type="files",
            details={
                "total_files": len(files),
                "successful": len(successful),
                "failed": len(files) - len(successful),
                "entity_type": entity_type,
                "entity_id": entity_id,
            },
        )

    return results


# ============================================================================
# File Download Endpoints
# ============================================================================

@router.get("/download/{file_id}")
async def download_file(
    file_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Download a file by ID.

    - Checks access permissions
    - Streams file content
    - Updates download count
    """
    # Get file record
    stored_file = db.query(StoredFile).filter(
        StoredFile.id == file_id,
        StoredFile.is_deleted == False
    ).first()

    if not stored_file:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found"
        )

    # Check status
    if stored_file.status == FileStorageStatus.INFECTED:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="File is quarantined due to security concerns"
        )

    # Check access
    if not await check_file_access(stored_file, current_user, db):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied"
        )

    try:
        # Get file content
        content = await file_storage.get_file(stored_file.file_key)

        # Update download count
        stored_file.download_count += 1
        stored_file.last_accessed_at = datetime.utcnow()
        db.commit()

        # Return streaming response
        return StreamingResponse(
            io.BytesIO(content),
            media_type=stored_file.mime_type or 'application/octet-stream',
            headers={
                'Content-Disposition': f'attachment; filename="{stored_file.original_filename}"',
                'Content-Length': str(stored_file.file_size),
            }
        )

    except FileStorageError as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@router.get("/presigned/{file_id}", response_model=PresignedUrlResponse)
async def get_presigned_url(
    file_id: int,
    expiry: int = Query(default=3600, le=86400),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Get a presigned URL for direct download (S3 only).

    For local storage, returns the download endpoint URL.
    """
    # Get file record
    stored_file = db.query(StoredFile).filter(
        StoredFile.id == file_id,
        StoredFile.is_deleted == False
    ).first()

    if not stored_file:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found"
        )

    # Check access
    if not await check_file_access(stored_file, current_user, db):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied"
        )

    # Generate presigned URL
    presigned_url = file_storage.generate_presigned_url(
        file_key=stored_file.file_key,
        filename=stored_file.original_filename,
        expiry_seconds=expiry
    )

    return PresignedUrlResponse(
        url=presigned_url,
        expires_in=expiry,
        download_endpoint=f"/api/v1/files/download/{file_id}"
    )


# ============================================================================
# File Metadata Endpoints
# ============================================================================

@router.get("/metadata/{file_id}", response_model=FileMetadataResponse)
async def get_file_metadata(
    file_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get metadata for a file"""
    stored_file = db.query(StoredFile).filter(
        StoredFile.id == file_id,
        StoredFile.is_deleted == False
    ).first()

    if not stored_file:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found"
        )

    # Check access
    if not await check_file_access(stored_file, current_user, db):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied"
        )

    return FileMetadataResponse(
        id=stored_file.id,
        file_key=stored_file.file_key,
        original_filename=stored_file.original_filename,
        file_extension=stored_file.file_extension,
        mime_type=stored_file.mime_type,
        file_size=stored_file.file_size,
        status=stored_file.status.value,
        entity_type=stored_file.entity_type,
        entity_id=stored_file.entity_id,
        uploaded_at=stored_file.uploaded_at,
        download_count=stored_file.download_count,
        virus_scan_result=stored_file.virus_scan_result
    )


@router.get("/entity/{entity_type}/{entity_id}", response_model=List[FileMetadataResponse])
async def get_entity_files(
    entity_type: str,
    entity_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get all files associated with an entity"""
    files = db.query(StoredFile).filter(
        StoredFile.entity_type == entity_type,
        StoredFile.entity_id == entity_id,
        StoredFile.is_deleted == False
    ).all()

    # Filter by access
    accessible_files = []
    for file in files:
        if await check_file_access(file, current_user, db):
            accessible_files.append(FileMetadataResponse(
                id=file.id,
                file_key=file.file_key,
                original_filename=file.original_filename,
                file_extension=file.file_extension,
                mime_type=file.mime_type,
                file_size=file.file_size,
                status=file.status.value,
                entity_type=file.entity_type,
                entity_id=file.entity_id,
                uploaded_at=file.uploaded_at,
                download_count=file.download_count,
                virus_scan_result=file.virus_scan_result
            ))

    return accessible_files


# ============================================================================
# File Deletion Endpoints
# ============================================================================

@router.delete(
    "/{file_id}",
    dependencies=[Depends(verify_csrf_token)]
)
async def delete_file(
    file_id: int,
    request: Request,
    permanent: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Delete a file.

    - Soft delete by default (marks as deleted)
    - Permanent delete removes from storage
    """
    stored_file = db.query(StoredFile).filter(
        StoredFile.id == file_id
    ).first()

    if not stored_file:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found"
        )

    # Check permission - only uploader or admin can delete
    if stored_file.uploaded_by != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the uploader or admin can delete this file"
        )

    try:
        if permanent:
            # Delete from storage
            await file_storage.delete_file(stored_file.file_key)
            db.delete(stored_file)
        else:
            # Soft delete
            stored_file.is_deleted = True
            stored_file.deleted_at = datetime.utcnow()
            stored_file.deleted_by = current_user.id
            stored_file.status = FileStorageStatus.DELETED

        db.commit()

        # Audit log
        await log_action_from_request(
            db=db,
            request=request,
            user_id=current_user.id,
            action="file_delete",
            resource_type="file",
            resource_id=file_id,
            details={
                "filename": stored_file.original_filename,
                "permanent": permanent,
            },
        )

        return {
            "success": True,
            "message": "File permanently deleted" if permanent else "File deleted"
        }

    except FileStorageError as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete file: {str(e)}"
        )


# ============================================================================
# Admin Endpoints
# ============================================================================

@router.get("/admin/list", response_model=FileListResponse)
async def list_all_files(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, le=100),
    status_filter: Optional[str] = None,
    entity_type: Optional[str] = None,
    include_deleted: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List all files (admin only)"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    query = db.query(StoredFile)

    if not include_deleted:
        query = query.filter(StoredFile.is_deleted == False)

    if status_filter:
        query = query.filter(StoredFile.status == status_filter)

    if entity_type:
        query = query.filter(StoredFile.entity_type == entity_type)

    total = query.count()
    offset = (page - 1) * page_size
    files = query.order_by(
        StoredFile.uploaded_at.desc()
    ).offset(offset).limit(page_size).all()

    return FileListResponse(
        files=[
            FileMetadataResponse(
                id=f.id,
                file_key=f.file_key,
                original_filename=f.original_filename,
                file_extension=f.file_extension,
                mime_type=f.mime_type,
                file_size=f.file_size,
                status=f.status.value,
                entity_type=f.entity_type,
                entity_id=f.entity_id,
                uploaded_at=f.uploaded_at,
                download_count=f.download_count,
                virus_scan_result=f.virus_scan_result
            )
            for f in files
        ],
        total=total,
        page=page,
        page_size=page_size
    )


@router.get("/admin/stats", response_model=FileStatsResponse)
async def get_file_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get file storage statistics (admin only)"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    from sqlalchemy import func

    # Total files and size
    totals = db.query(
        func.count(StoredFile.id),
        func.coalesce(func.sum(StoredFile.file_size), 0)
    ).filter(StoredFile.is_deleted == False).first()

    # By status
    status_counts = db.query(
        StoredFile.status,
        func.count(StoredFile.id)
    ).filter(
        StoredFile.is_deleted == False
    ).group_by(StoredFile.status).all()

    # By entity type
    entity_counts = db.query(
        StoredFile.entity_type,
        func.count(StoredFile.id)
    ).filter(
        StoredFile.is_deleted == False,
        StoredFile.entity_type.isnot(None)
    ).group_by(StoredFile.entity_type).all()

    # Orphaned files
    orphan_count = db.query(func.count(StoredFile.id)).filter(
        StoredFile.is_orphan == True,
        StoredFile.is_deleted == False
    ).scalar()

    return FileStatsResponse(
        total_files=totals[0],
        total_size_bytes=int(totals[1]),
        by_status={s.value: c for s, c in status_counts},
        by_entity_type={e: c for e, c in entity_counts if e},
        orphaned_files=orphan_count
    )


@router.post("/admin/cleanup", response_model=FileCleanupResponse)
async def cleanup_orphaned_files(
    days_old: int = Query(default=30, ge=1),
    dry_run: bool = Query(default=True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Clean up orphaned files (admin only).

    - dry_run=True: Only report what would be deleted
    - dry_run=False: Actually delete orphaned files
    """
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    stats = await file_storage.cleanup_orphaned_files(
        db=db,
        days_old=days_old,
        dry_run=dry_run
    )

    return FileCleanupResponse(**stats)


@router.post("/admin/mark-orphan/{file_id}")
async def mark_file_orphan(
    file_id: int,
    orphan: bool = True,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Mark a file as orphaned (admin only)"""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    stored_file = db.query(StoredFile).filter(
        StoredFile.id == file_id
    ).first()

    if not stored_file:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found"
        )

    stored_file.is_orphan = orphan
    db.commit()

    return {
        "success": True,
        "message": f"File marked as {'orphaned' if orphan else 'not orphaned'}"
    }


# ============================================================================
# Service Status
# ============================================================================

@router.get("/status")
async def get_file_service_status(
    current_user: User = Depends(get_current_user),
):
    """Get file storage service status"""
    return {
        "storage_type": file_storage.storage_type,
        "virus_scan_enabled": file_storage.virus_scan_enabled,
        "max_file_size_mb": file_storage.max_file_size / (1024 * 1024),
        "max_files_per_upload": file_storage.max_files_per_upload,
        "allowed_extensions": list(file_storage.allowed_extensions) if file_storage.allowed_extensions else ["*"],
    }
