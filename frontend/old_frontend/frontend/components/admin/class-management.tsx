import React, { useState } from 'react';
import { Trash2, Users, School, PlusCircle, Loader2 } from 'lucide-react';
import { CourseData } from './admin-dashboard';

interface ClassManagementProps {
  courses: CourseData[];
  onDelete: (id: number) => Promise<void>;
  onCreateClass: (data: CreateClassData) => Promise<void>;
}

interface CreateClassData {
  className: string;
  semester: string;
  year: number;
}

// Component for creating a new class
const CreateClassForm: React.FC<{
  onSubmit: (data: CreateClassData) => Promise<void>;
  onCancel: () => void;
}> = ({ onSubmit, onCancel }) => {
  const [className, setClassName] = useState("");
  const [semester, setSemester] = useState("");
  const [year, setYear] = useState(new Date().getFullYear());
  const [loading, setLoading] = useState(false);
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      await onSubmit({
        className,
        semester,
        year: parseInt(year.toString())
      });
      
      // Reset form
      setClassName("");
      setSemester("");
      setYear(new Date().getFullYear());
    } catch (error) {
      console.error("Error creating class:", error);
    } finally {
      setLoading(false);
    }
  };
  
  return (
    <div className="bg-white rounded-lg shadow-md p-6">
      <h3 className="text-lg font-semibold text-unr-blue mb-4">Create New Class</h3>
      <form onSubmit={handleSubmit}>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Class Name</label>
            <input
              type="text"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="e.g., CS453"
              required
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Semester</label>
            <select
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              required
            >
              <option value="">Select Semester</option>
              <option value="Spring">Spring</option>
              <option value="Summer">Summer</option>
              <option value="Fall">Fall</option>
              <option value="Winter">Winter</option>
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Year</label>
            <input
              type="number"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={year}
              onChange={(e) => setYear(parseInt(e.target.value))}
              min={2023}
              max={2030}
              required
            />
          </div>
          
          <div className="flex justify-end space-x-3 pt-3">
            <button
              type="button"
              className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
              onClick={onCancel}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm text-white bg-unr-blue rounded-md hover:bg-blue-700 flex items-center"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <PlusCircle size={16} className="mr-2" />
                  Create Class
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

// Class details component
const ClassDetailCard: React.FC<{ 
  course: CourseData;
  onDelete: (id: number) => Promise<void>;
}> = ({ course, onDelete }) => {
  return (
    <div className="bg-white rounded-lg shadow-md overflow-hidden">
      <div className="p-6 border-b border-gray-200">
        <div className="flex justify-between items-center">
          <h3 className="text-xl font-semibold text-unr-blue">{course.name}</h3>
          <button
            onClick={() => onDelete(course.id)}
            className="text-red-500 hover:text-red-700"
            title="Delete Class"
          >
            <Trash2 size={18} />
          </button>
        </div>
        <p className="text-gray-600 mt-1">{course.semester} {course.year}</p>
      </div>
      
      <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <h4 className="text-lg font-medium mb-3 flex items-center">
            <Users size={18} className="mr-2 text-blue-600" />
            Students
          </h4>
          <div className="bg-gray-50 p-3 rounded-md">
            <p className="text-sm text-gray-700">
              {course.student_count || 0} students enrolled
            </p>
          </div>
        </div>
        
        <div>
          <h4 className="text-lg font-medium mb-3 flex items-center">
            <School size={18} className="mr-2 text-purple-600" />
            Instructors
          </h4>
          {course.instructors && course.instructors.length > 0 ? (
            <ul className="space-y-2">
              {course.instructors.map(instructor => (
                <li key={instructor.id} className="flex items-center text-gray-700">
                  <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mr-2">
                    {instructor.username.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p>{instructor.name || instructor.username}</p>
                    <p className="text-xs text-gray-500">{instructor.email}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-gray-500 text-sm">No instructors assigned</p>
          )}
        </div>
      </div>
    </div>
  );
};

const ClassManagement: React.FC<ClassManagementProps> = ({ 
  courses, 
  onDelete,
  onCreateClass
}) => {
  const [showCreateForm, setShowCreateForm] = useState(false);

  return (
    <div>
      <div className="mb-6">
        <div className="flex justify-between items-center">
          <h2 className="text-2xl font-bold text-unr-blue">Class Management</h2>
          {!showCreateForm && (
            <button
              onClick={() => setShowCreateForm(true)}
              className="px-4 py-2 bg-unr-blue text-white rounded-md hover:bg-blue-700 flex items-center"
            >
              <PlusCircle size={18} className="mr-2" />
              Create New Class
            </button>
          )}
        </div>
        <p className="text-gray-600 mt-1">Create and manage your classes</p>
      </div>

      {showCreateForm ? (
        <CreateClassForm 
          onSubmit={async (data) => {
            await onCreateClass(data);
            setShowCreateForm(false);
          }} 
          onCancel={() => setShowCreateForm(false)} 
        />
      ) : (
        <div className="space-y-6">
          {courses.length === 0 ? (
            <div className="bg-white rounded-lg shadow-md p-10 text-center">
              <h3 className="text-xl font-medium text-gray-700 mb-3">No Classes Found</h3>
              <p className="text-gray-500 mb-4">Get started by creating your first class.</p>
              <button
                onClick={() => setShowCreateForm(true)}
                className="px-4 py-2 bg-unr-blue text-white rounded-md hover:bg-blue-700 inline-flex items-center"
              >
                <PlusCircle size={18} className="mr-2" />
                Create New Class
              </button>
            </div>
          ) : (
            courses.map(course => (
              <ClassDetailCard
                key={course.id}
                course={course}
                onDelete={onDelete}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
};

export default ClassManagement;