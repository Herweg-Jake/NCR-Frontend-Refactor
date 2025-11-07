"use client";

import { useState, useEffect, useRef } from "react";
import { Play, Square, RefreshCw, Loader2, AlertTriangle } from "lucide-react";
import { useCSRF } from "@/hooks/useCSRF";

interface VMControlProps {
  environmentId: number | null;
  status: "started" | "stopped" | "undefined" | "deleted" | "error";
  name: string;
  onStatusChange?: (
    environmentId: number,
    newStatus: "started" | "stopped" | "undefined" | "deleted" | "error"
  ) => void;
}

interface VMOperationResponse {
  status: "started" | "stopped" | "undefined" | "deleted" | "error";
  message: string;
}

export const VMControl = ({
  environmentId,
  status,
  name,
  onStatusChange,
}: VMControlProps) => {
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentStatus, setCurrentStatus] = useState<string>(status);
  const actionInProgress = useRef<boolean>(false);
  const { fetchWithCSRF } = useCSRF();

  useEffect(() => {
    setCurrentStatus(status);
  }, [status]);

  const getStatusText = (s: string) => {
    switch (s) {
      case "started":
        return "Running";
      case "stopped":
        return "Stopped";
      case "deleted":
        return "Deleted";
      default:
        return s.charAt(0).toUpperCase() + s.slice(1);
    }
  };

  const getStatusColor = (s: string) => {
    switch (s) {
      case "started":
        return "bg-green-500";
      case "stopped":
      case "error":
        return "bg-red-500";
      default:
        return "bg-gray-500";
    }
  };

  const isRunning = currentStatus === "started";
  const isStopped = currentStatus === "stopped";
  const isError = ["error", "undefined", "deleted"].includes(currentStatus);

  const handleVmAction = async (action: "start" | "stop" | "restart") => {
    if (!environmentId || actionInProgress.current) return;

    setActionLoading(action);
    setErrorMessage(null);
    actionInProgress.current = true;

    try {
      const res = await fetchWithCSRF(`/api/v1/vm/${action}/${environmentId}`, {
        method: "POST",
      });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as VMOperationResponse;

      // immediate UI update
      setCurrentStatus(data.status);
      onStatusChange?.(environmentId, data.status);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      setErrorMessage(msg);
    } finally {
      actionInProgress.current = false;
      setActionLoading(null);
    }
  };

  return (
    <div className="border-t border-gray-200 pt-3 mt-3">
      <h3 className="text-sm font-medium flex items-center mb-2">
        <div
          className={`w-3 h-3 rounded-full mr-2 ${getStatusColor(
            currentStatus
          )}`}
        ></div>
        {name}
        <span className="text-sm text-gray-500 ml-2">
          ({getStatusText(currentStatus)})
        </span>
      </h3>
      <div className="flex flex-col space-y-2">
        {/* Start Button */}
        <button
          className={`px-3 py-1 text-sm rounded flex items-center justify-center ${
            isStopped
              ? "bg-green-500 text-white hover:bg-green-600"
              : "bg-gray-200 text-gray-500 cursor-not-allowed"
          }`}
          disabled={!isStopped || actionLoading !== null || isError}
          onClick={() => handleVmAction("start")}
        >
          {actionLoading === "start" ? (
            <Loader2 size={14} className="mr-1.5 animate-spin" />
          ) : (
            <Play size={14} className="mr-1.5" />
          )}
          Start
        </button>

        {/* Stop Button */}
        <button
          className={`px-3 py-1 text-sm rounded flex items-center justify-center ${
            isRunning
              ? "bg-red-500 text-white hover:bg-red-600"
              : "bg-gray-200 text-gray-500 cursor-not-allowed"
          }`}
          disabled={!isRunning || actionLoading !== null || isError}
          onClick={() => handleVmAction("stop")}
        >
          {actionLoading === "stop" ? (
            <Loader2 size={14} className="mr-1.5 animate-spin" />
          ) : (
            <Square size={14} className="mr-1.5" />
          )}
          Stop
        </button>

        {/* Restart Button */}
        <button
          className={`px-3 py-1 text-sm rounded flex items-center justify-center ${
            isRunning
              ? "bg-yellow-500 text-white hover:bg-yellow-600"
              : "bg-gray-200 text-gray-500 cursor-not-allowed"
          }`}
          disabled={!isRunning || actionLoading !== null || isError}
          onClick={() => handleVmAction("restart")}
        >
          {actionLoading === "restart" ? (
            <Loader2 size={14} className="mr-1.5 animate-spin" />
          ) : (
            <RefreshCw size={14} className="mr-1.5" />
          )}
          Restart
        </button>

        {errorMessage && (
          <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded text-red-700 text-sm flex items-center">
            <AlertTriangle size={14} className="mr-2" />
            {errorMessage}
          </div>
        )}
      </div>
    </div>
  );
};