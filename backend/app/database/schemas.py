from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import datetime
from backend.app.database.models import UserRole, EnvironmentStatus

### User schemas ###
class UserBase(BaseModel):
    username: str
    first_name: str
    last_name: str
    email: EmailStr
    role: UserRole

class UserCreate(UserBase):
    password: str

class UserUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    email: Optional[EmailStr] = None
    is_active: Optional[bool] = None

class UserResponse(UserBase):
    id: int
    created_date: datetime
    is_active: bool

    class Config:
        orm_mode = True

### Course Schemas ###
class CourseBase(BaseModel):
    course_name: str
    semester: str
    year: int

class CourseCreate(CourseBase):
    instructor_id: int

class CourseUpdate(BaseModel):
    course_name: Optional[str] = None
    instructor_id: Optional[int] = None
    semester: Optional[str] = None
    year: Optional[int] = None
    is_active: Optional[bool] = None

class CourseResponse(CourseBase):
    id: int
    instructor_id: int
    created_date: datetime
    is_active: bool

    class Config:
        orm_mode = True

### Enrollment schemas ###
class EnrollmentBase(BaseModel):
    student_id: int
    course_id: int

class EnrollmentCreate(EnrollmentBase):
    pass

class EnrollmentUpdate(BaseModel):
    is_active: Optional[bool] = None

class EnrollmentResponse(EnrollmentBase):
    id: int
    enrollment_date: datetime
    is_active: bool

    class Config:
        orm_mode = True

### Environment schemas ###
class EnvironmentBase(BaseModel):
    student_id: int
    course_id: int
    instance_name: str
    vm_type: str
    vmid: int

class EnvironmentCreate(EnvironmentBase):
    pass

class EnvironmentUpdate(BaseModel):
    status: Optional[EnvironmentStatus] = None
    ip_address: Optional[str] = None

class EnvironmentResponse(EnvironmentBase):
    id: int
    status: EnvironmentStatus
    ip_address: Optional[str] = None
    created_date: datetime
    last_accessed: datetime

    class Config:
        orm_mode = True

class EnvironmentDetailResponse(EnvironmentResponse):
    student: UserResponse
    course: CourseResponse

    class Config:
        orm_mode = True

class CourseWithStudentsResponse(CourseResponse):
    students: List[UserResponse]

    class Config:
        orm_mode = True

class UserWithEnvironmentsResponse(UserResponse):
    environments: List[EnvironmentResponse]

    class Config:
        orm_mode = True