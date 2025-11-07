import React from 'react';
import { VMEnvironment } from '@/types/vm';
import { ChevronDown } from 'lucide-react';

interface VMEnvironmentSelectorProps {
  environments: VMEnvironment[];
  selectedId?: number;
  onChange: (environmentId: number) => void;
  isLoading?: boolean;
}

export const VMEnvironmentSelector: React.FC<VMEnvironmentSelectorProps> = ({
  environments,
  selectedId,
  onChange,
  isLoading = false,
}) => {
  const selectedEnv = environments.find((env) => env.id === selectedId);

  return (
    <div className="relative">
      <label className="block text-sm font-medium text-gray-700 mb-1">
        Select Environment
      </label>
      <select
        value={selectedId || ''}
        onChange={(e) => onChange(Number(e.target.value))}
        disabled={isLoading || environments.length === 0}
        className="block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-unr-blue focus:border-unr-blue sm:text-sm rounded-md"
      >
        <option value="">Select an environment</option>
        {environments.map((env) => (
          <option key={env.id} value={env.id}>
            {env.name} - {env.courseName}
          </option>
        ))}
      </select>
      
      {selectedEnv && (
        <div className="mt-2 text-sm text-gray-600">
          <p>Course: {selectedEnv.courseName}</p>
          <p>VMs: {selectedEnv.vms.length}</p>
        </div>
      )}
    </div>
  );
};