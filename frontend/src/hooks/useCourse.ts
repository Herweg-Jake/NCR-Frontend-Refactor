import { useState, useEffect, useCallback } from 'react';
import { Course, Enrollment } from '@/types/course';
import { courseService } from '@/services/api/course';
import { useNotification } from '@/context/NotificationContext';

export const useCourse = (courseId?: number) => {
  const [course, setCourse] = useState<Course | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { addNotification } = useNotification();

  const fetchCourse = useCallback(async () => {
    if (!courseId) return;
    
    try {
      setIsLoading(true);
      setError(null);
      const courseData = await courseService.getCourse(courseId);
      setCourse(courseData);
    } catch (err: any) {
      setError(err.message);
      addNotification({
        type: 'error',
        title: 'Failed to fetch course',
        message: err.message,
      });
    } finally {
      setIsLoading(false);
    }
  }, [courseId, addNotification]);

  const fetchCourses = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const courseList = await courseService.getCourses();
      setCourses(courseList);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const fetchEnrollments = useCallback(async () => {
    try {
      const enrollmentList = await courseService.getEnrollments();
      setEnrollments(enrollmentList);
    } catch (err: any) {
      console.error('Failed to fetch enrollments:', err);
    }
  }, []);

  useEffect(() => {
    if (courseId) {
      fetchCourse();
    } else {
      fetchCourses();
      fetchEnrollments();
    }
  }, [courseId, fetchCourse, fetchCourses, fetchEnrollments]);

  return {
    course,
    courses,
    enrollments,
    isLoading,
    error,
    refetch: courseId ? fetchCourse : fetchCourses,
  };
};