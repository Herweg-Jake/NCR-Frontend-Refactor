import { useRef, useEffect } from "react";
import { ArrowUp } from "lucide-react";
import { Environment, Course } from "./vm-dashboard";

interface TaskDescriptionPanelProps {
  toggleTaskDescription: () => void;
  selectedEnvironmentInfo: { environment: Environment; course: Course };
}

export function TaskDescriptionPanel({
  toggleTaskDescription,
  selectedEnvironmentInfo
}: TaskDescriptionPanelProps) {
  const taskDescriptionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Scroll to task description when panel is shown
    if (taskDescriptionRef.current) {
      taskDescriptionRef.current.scrollIntoView({ behavior: 'smooth' });
    }
    
    return () => {
      // Scroll back to top when panel is closed
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  }, []);

  return (
    <div 
      ref={taskDescriptionRef}
      className="bg-white border-t-2 border-unr-blue p-6"
    >
      <div className="max-w-4xl mx-auto">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-2xl font-bold text-unr-blue">
            {`${selectedEnvironmentInfo.environment.name} - Lab Instructions`}
          </h2>
          <button
            onClick={toggleTaskDescription}
            className="flex items-center text-gray-500 hover:text-gray-700"
          >
            <ArrowUp size={18} className="mr-1" />
            <span>Close</span>
          </button>
        </div>
        
        <div className="mb-4 flex space-x-4">
          <div className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm">
            {selectedEnvironmentInfo.course.name}
          </div>
          <div className="px-3 py-1 bg-gray-100 text-gray-800 rounded-full text-sm">
            VM Type: {selectedEnvironmentInfo.environment.vm_type}
          </div>
        </div>
        {/* Mocked lab description */}
        <div className="prose max-w-none">
          <h3>Lab Objective</h3>
          <p>
            This lab will guide you through the process of identifying and mitigating common network vulnerabilities. 
            You will learn how to use various security tools to scan networks, identify potential security issues, 
            and implement appropriate countermeasures.
          </p>
          
          <h3>Tasks</h3>
          <ol>
            <li>
              <strong>Network Reconnaissance:</strong> Use nmap to scan the local network and identify all active hosts.
              <pre className="bg-gray-100 p-2 rounded">sudo nmap -sn 192.168.1.0/24</pre>
            </li>
            <li>
              <strong>Vulnerability Scanning:</strong> Perform a vulnerability scan on the target system.
              <pre className="bg-gray-100 p-2 rounded">sudo nmap -sV --script vuln 192.168.1.10</pre>
            </li>
            <li>
              <strong>Firewall Configuration:</strong> Configure iptables to protect against common attack vectors.
              <pre className="bg-gray-100 p-2 rounded">sudo iptables -A INPUT -p tcp --dport 22 -j ACCEPT</pre>
            </li>
            <li>
              <strong>Log Analysis:</strong> Examine system logs to identify potential security incidents.
              <pre className="bg-gray-100 p-2 rounded">sudo tail -f /var/log/auth.log</pre>
            </li>
          </ol>
          
          <h3>Submission Requirements</h3>
          <p>
            Upon completing all tasks, generate a comprehensive report that includes:
          </p>
          <ul>
            <li>Screenshots of each completed task</li>
            <li>Explanation of vulnerabilities found</li>
            <li>Documentation of mitigation strategies implemented</li>
            <li>Recommendations for improving overall security posture</li>
          </ul>
          
          <div className="bg-blue-50 p-4 border-l-4 border-blue-500 mt-6">
            <h4 className="text-blue-800 font-medium">Note</h4>
            <p className="text-sm text-blue-800">
              All activities should be performed only within the lab environment. These techniques should never be 
              used on systems without explicit permission, as doing so may violate laws and regulations.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}