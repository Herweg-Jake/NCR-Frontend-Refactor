import { useRef } from "react";
import { Loader2, Play, ArrowDown, ArrowUp } from "lucide-react";
import { Environment, Course } from "./vm-dashboard";
import { useCSRF } from "@/hooks/useCSRF";

interface VMStatusDisplayProps {
  loading: boolean;
  error: string;
  vmDetails: {
    has_vm: boolean;
    message?: string;
    vm_details?: {
      id: number;
      name: string;
      status: string;
      vnc_url: string;
    };
  } | null;
  selectedEnvironmentInfo: { environment: Environment; course: Course } | null;
  vmConnecting: boolean;
  setVmConnecting: (connecting: boolean) => void;
  pollVmReadiness: () => void;
  iframeKey: number;
  selectedEnvironmentId: number | null;
  updateEnvironmentStatus: (environmentId: number, newStatus: "started" | "stopped" | "undefined" | "deleted" | "error") => void;
  showTaskDescription: boolean;
  toggleTaskDescription: () => void;
}

export function VMStatusDisplay({
  loading,
  error,
  vmDetails,
  selectedEnvironmentInfo,
  vmConnecting,
  setVmConnecting,
  pollVmReadiness,
  iframeKey,
  selectedEnvironmentId,
  updateEnvironmentStatus,
  showTaskDescription,
  toggleTaskDescription
}: VMStatusDisplayProps) {
  const vmFrameRef = useRef<HTMLIFrameElement>(null);
  const { fetchWithCSRF } = useCSRF();

  return (
    <div className="flex-1 transition-all duration-300 ease-in-out flex flex-col">
      <div className="relative h-[calc(100vh-64px)] overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 size={24} className="mr-2 animate-spin" />
            <p>Loading your virtual machine...</p>
          </div>
        ) : error ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-red-500">{error}</p>
          </div>
        ) : !vmDetails?.has_vm ? (
          <div className="flex items-center justify-center h-full">
            <p>{vmDetails?.message || "No VM assigned to your account."}</p>
          </div>
        ) : (
          <>
            {/* VM status overlay */}
            {selectedEnvironmentInfo && selectedEnvironmentInfo.environment.status === "stopped" && (
              <div className="absolute top-0 left-0 right-0 bottom-0 bg-gray-900 flex flex-col items-center justify-center z-10 text-white">
                <div className="text-center p-6 bg-gray-800 rounded-lg max-w-md">
                  <h3 className="text-xl font-bold mb-4">VM is currently stopped</h3>
                  <p className="mb-6">You need to start your VM to connect to it.</p>
                  <button 
                    className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 transition-colors flex items-center justify-center mx-auto"
                    onClick={() => {
                      if (selectedEnvironmentId) {
                        // Set connecting state immediately
                        setVmConnecting(true);
                        
                        // Send start request
                        const startVM = async () => {
                          try {
                            // Add this null check to ensure selectedEnvironmentId is not null
                            if (!selectedEnvironmentId) {
                              setVmConnecting(false);
                              return;
                            }
                            
                            const response = await fetchWithCSRF(`/api/v1/vm/start/${selectedEnvironmentId}`, {
                              method: 'POST',
                              headers: {
                                "Content-Type": "application/json"
                              }
                            });
                            
                            if (response.ok) {
                              const data = await response.json();
                              updateEnvironmentStatus(selectedEnvironmentId, data.status);
                              
                              // Start polling for VM readiness
                              pollVmReadiness();
                            }
                          } catch (error) {
                            console.error("Error starting VM:", error instanceof Error ? error.message : "Unknown error");
                            setVmConnecting(false);
                          }
                        };
                        
                        startVM();
                      }
                    }}
                  >
                    <Play size={18} className="mr-2" />
                    Start VM
                  </button>
                </div>
              </div>
            )}
            
            {/* VM status overlay for error state */}
            {selectedEnvironmentInfo && 
             (selectedEnvironmentInfo.environment.status === "error" || 
              selectedEnvironmentInfo.environment.status === "undefined" || 
              selectedEnvironmentInfo.environment.status === "deleted") && (
              <div className="absolute top-0 left-0 right-0 bottom-0 bg-gray-900 flex flex-col items-center justify-center z-10 text-white">
                <div className="text-center p-6 bg-gray-800 rounded-lg max-w-md">
                  <h3 className="text-xl font-bold mb-4">VM Error</h3>
                  <p className="mb-6">There is an issue with your VM. Please contact an administrator for assistance.</p>
                </div>
              </div>
            )}

            {/* VM connecting overlay */}
            {vmConnecting && (
              <div className="absolute top-0 left-0 right-0 bottom-0 bg-gray-900 flex flex-col items-center justify-center z-10 text-white">
                <div className="text-center p-6 bg-gray-800 rounded-lg max-w-md">
                  <Loader2 size={50} className="mx-auto mb-4 animate-spin" />
                  <h3 className="text-xl font-bold mb-2">Connecting to VM</h3>
                  <p className="text-gray-300">This may take a few moments...</p>
                </div>
              </div>
            )}

            {/* VM iframe - only show when VM is running */}
            {selectedEnvironmentInfo && selectedEnvironmentInfo.environment.status === "started" && !vmConnecting && (
              <iframe 
                key={iframeKey}
                ref={vmFrameRef}
                src={vmDetails.vm_details?.vnc_url} 
                className="w-full h-full border-0"
                title="VM Console"
                allowFullScreen
              />
            )}
            
            {/* Floating button to toggle task description */}
            <button
              className="absolute bottom-4 right-4 bg-unr-blue text-white rounded-full p-3 shadow-lg hover:bg-[#002855] transition-colors z-10"
              onClick={toggleTaskDescription}
              aria-label={showTaskDescription ? "Hide task description" : "Show task description"}
            >
              {showTaskDescription ? (
                <ArrowUp size={20} />
              ) : (
                <ArrowDown size={20} />
              )}
            </button>
          </>
        )}
      </div>
    </div>
  );
}