import React, { useState } from 'react';
import { Loader2, PlusCircle, Server, Users, Trash2 } from 'lucide-react';
import { CourseData } from './admin-dashboard';

interface UserVMManagementProps {
  courses: CourseData[];
  onSubmit: (data: UserVMData) => Promise<void>;
}

interface UserVMData {
  classId: number;
  node: string;
  students: string[];
  environments: Environment[];
}

interface Environment {
  name: string;
  amount: number;
  template: string;
  type: "qemu" | "lxc";
}

const UserVMManagement: React.FC<UserVMManagementProps> = ({ courses, onSubmit }) => {
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [node, setNode] = useState("");
  const [studentsList, setStudentsList] = useState("");
  const [environments, setEnvironments] = useState<Environment[]>([
    { name: "", amount: 1, template: "", type: "qemu" }
  ]);
  const [loading, setLoading] = useState(false);
  
  const handleAddEnvironment = () => {
    setEnvironments([...environments, { name: "", amount: 1, template: "", type: "qemu" }]);
  };
  
  const handleRemoveEnvironment = (index: number) => {
    setEnvironments(environments.filter((_, i) => i !== index));
  };
  
  const handleEnvironmentChange = (index: number, field: keyof Environment, value: string | number) => {
    const updatedEnvironments = [...environments];
    updatedEnvironments[index] = {
      ...updatedEnvironments[index],
      [field]: value
    };
    setEnvironments(updatedEnvironments);
  };
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!selectedClassId) {
      alert("Please select a class");
      return;
    }
    
    setLoading(true);
    
    try {
      // Convert studentsList to array, splitting by newlines, commas, or spaces
      const students = studentsList
        .split(/[\n,\s]+/)
        .map(s => s.trim())
        .filter(s => s.length > 0);
      
      await onSubmit({
        classId: selectedClassId,
        node,
        students,
        environments: environments.filter(env => env.name && env.template)
      });
      
      // Reset form after successful submission
      setNode("");
      setStudentsList("");
      setEnvironments([{ name: "", amount: 1, template: "", type: "qemu" }]);
    } catch (error) {
      console.error("Error assigning users and VMs:", error);
      alert(`Error: ${error instanceof Error ? error.message : "Unknown error"}`);
    } finally {
      setLoading(false);
    }
  };
  
  // Find selected class
  const selectedClass = courses.find(course => course.id === selectedClassId);
  
  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-unr-blue">User-VM Management</h2>
        <p className="text-gray-600 mt-1">Assign students and VMs to existing classes</p>
      </div>
      
      <div className="bg-white rounded-lg shadow-md p-6">
        <form onSubmit={handleSubmit}>
          <div className="space-y-6">
            {/* Class Selection Section */}
            <div className="border-b border-gray-200 pb-5">
              <h4 className="font-medium text-gray-700 mb-4">Select Class</h4>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Class</label>
                <select
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  value={selectedClassId || ""}
                  onChange={(e) => setSelectedClassId(parseInt(e.target.value) || null)}
                  required
                >
                  <option value="">Select a Class</option>
                  {courses.map(course => (
                    <option key={course.id} value={course.id}>
                      {course.name} ({course.semester} {course.year})
                    </option>
                  ))}
                </select>
              </div>
              
              {selectedClass && (
                <div className="mt-3 p-3 bg-blue-50 text-blue-800 rounded-md">
                  <p className="text-sm">
                    Selected class: <strong>{selectedClass.name}</strong> - {selectedClass.semester} {selectedClass.year}
                  </p>
                  {selectedClass.student_count && selectedClass.student_count > 0 && (
                    <p className="text-xs mt-1">
                      Note: This class already has {selectedClass.student_count} student(s) assigned.
                    </p>
                  )}
                </div>
              )}
            </div>
            
            {/* Node and Students Section */}
            {selectedClassId && (
              <>
                <div className="border-b border-gray-200 pb-5">
                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Proxmox Node</label>
                      <input
                        type="text"
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                        value={node}
                        onChange={(e) => setNode(e.target.value)}
                        placeholder="e.g., pve2"
                        required
                      />
                    </div>
                  </div>
                </div>
                
                <div className="border-b border-gray-200 pb-5">
                  <div className="flex items-center mb-4">
                    <Users size={18} className="mr-2 text-blue-600" />
                    <h4 className="font-medium text-gray-700">Student Management</h4>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Student Usernames</label>
                    <div className="text-xs text-gray-500 mb-2">
                      Enter one NetID/username per line, or separate with commas or spaces
                    </div>
                    <textarea
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-32"
                      value={studentsList}
                      onChange={(e) => setStudentsList(e.target.value)}
                      placeholder="student1 
student2
student3"
                      required
                    />
                  </div>
                </div>
                
                {/* VM/Environment Management Section */}
                <div>
                  <div className="flex items-center mb-4">
                    <Server size={18} className="mr-2 text-green-600" />
                    <h4 className="font-medium text-gray-700">Virtual Machine Environments</h4>
                  </div>
                  
                  {environments.map((env, index) => (
                    <div key={index} className="mb-4 p-4 border border-gray-200 rounded-md bg-gray-50">
                      <div className="flex justify-between items-center mb-3">
                        <h5 className="font-medium text-gray-700">Environment {index + 1}</h5>
                        {environments.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveEnvironment(index)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Environment Name</label>
                          <input
                            type="text"
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            value={env.name}
                            onChange={(e) => handleEnvironmentChange(index, "name", e.target.value)}
                            placeholder="e.g., DebianVM"
                            required
                          />
                        </div>
                        
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Template</label>
                          <input
                            type="text"
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            value={env.template}
                            onChange={(e) => handleEnvironmentChange(index, "template", e.target.value)}
                            placeholder="e.g., smolDebianTest"
                            required
                          />
                        </div>
                        
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Amount</label>
                          <input
                            type="number"
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            value={env.amount}
                            onChange={(e) => handleEnvironmentChange(index, "amount", parseInt(e.target.value))}
                            min={1}
                            max={10}
                            required
                          />
                        </div>
                        
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
                          <select
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            value={env.type}
                            onChange={(e) => handleEnvironmentChange(index, "type", e.target.value as "qemu" | "lxc")}
                            required
                          >
                            <option value="qemu">QEMU (Virtual Machine)</option>
                            <option value="lxc">LXC (Container)</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                  
                  <button
                    type="button"
                    onClick={handleAddEnvironment}
                    className="mt-2 px-3 py-1.5 text-sm bg-green-50 text-green-600 rounded hover:bg-green-100 flex items-center w-fit"
                  >
                    <PlusCircle size={16} className="mr-1.5" />
                    Add Another Environment
                  </button>
                </div>
                
                <div className="flex justify-end space-x-3 pt-5">
                  <button
                    type="submit"
                    className="px-4 py-2 text-sm text-white bg-unr-blue rounded-md hover:bg-blue-700 flex items-center"
                    disabled={loading}
                  >
                    {loading ? (
                      <>
                        <Loader2 size={16} className="mr-2 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <PlusCircle size={16} className="mr-2" />
                        Assign Users & VMs
                      </>
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

export default UserVMManagement;