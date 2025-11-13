from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, Table, Enum
from sqlalchemy.orm import relationship, declarative_base
from sqlalchemy.sql import func
import enum
from datetime import datetime

Base = declarative_base()

class UserRole(str, enum.Enum):
    """User role enum - values must match database exactly"""
    STUDENT = "STUDENT"
    ADMIN = "ADMIN"
    INSTRUCTOR = "INSTRUCTOR"

class EnvironmentStatus(str, enum.Enum):
    """Environment status enum - values must match database exactly"""
    UNDEFINED = "UNDEFINED"
    STARTED = "STARTED"
    STOPPED = "STOPPED"
    DELETED = "DELETED"
    ERROR = "ERROR"

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, nullable=False)
    password = Column(String, nullable=False)
    first_name = Column(String, nullable=False)
    last_name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False)
    role = Column(Enum(UserRole, native_enum=False, length=20), nullable=False)
    created_date = Column(DateTime, default=func.now())
    is_active = Column(Boolean, default=True)
    
    instructor_courses = relationship("Course", back_populates="instructor")
    enrollments = relationship("Enrollment", back_populates="student", cascade="all, delete-orphan")
    environments = relationship("Environment", back_populates="student", cascade="all, delete-orphan")

class Course(Base):
    __tablename__ = "courses"

    id = Column(Integer, primary_key=True, index=True)
    course_name = Column(String, nullable=False)
    instructor_id = Column(Integer, ForeignKey("users.id"))
    semester = Column(String, nullable=False)
    year = Column(Integer, nullable=False)
    created_date = Column(DateTime, default=func.now())
    is_active = Column(Boolean, default=True)

    instructor = relationship("User", back_populates="instructor_courses")
    enrollments = relationship("Enrollment", back_populates="course", cascade="all, delete-orphan")
    environments = relationship("Environment", back_populates="course")

class Enrollment(Base):
    __tablename__ = "enrollments"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("users.id"))
    course_id = Column(Integer, ForeignKey("courses.id"))
    enrollment_date = Column(DateTime, default=func.now())
    is_active = Column(Boolean, default=True)

    student = relationship("User", back_populates="enrollments")
    course = relationship("Course", back_populates="enrollments")

class Environment(Base):
    __tablename__ = "environments"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    course_id = Column(Integer, ForeignKey("courses.id"), nullable=False)
    instance_name = Column(String, nullable=False)
    status = Column(Enum(EnvironmentStatus, native_enum=False, length=20), default=EnvironmentStatus.UNDEFINED, nullable=False)
    vm_type = Column(String, nullable=False)  # can be a container or VM
    ip_address = Column(String)
    vmid = Column(Integer, nullable=False)
    node = Column(String, nullable=True) # to store what node the vm is on
    created_date = Column(DateTime, default=func.now())
    last_accessed = Column(DateTime, default=func.now())

    # Console connection configuration for multi-protocol support (SSH, VNC, RDP)
    connection_type = Column(String(20), default='vnc')  # ssh, vnc, rdp
    ssh_port = Column(Integer, default=22)
    ssh_username = Column(String(100))
    ssh_password = Column(String(255))
    rdp_port = Column(Integer, default=3389)
    vnc_port = Column(Integer, default=5900)

    student = relationship("User", back_populates="environments")
    course = relationship("Course", back_populates="environments")