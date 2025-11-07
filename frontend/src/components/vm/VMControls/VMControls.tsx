import React from 'react';
import { VM } from '@/types/vm';
import { Button } from '@/components/common/Button/Button';
import { useVM } from '@/hooks/useVM';
import { Play, Square, RotateCw, Monitor, AlertTriangle } from 'lucide-react';

interface VMControlsProps {
  vm: VM;
  onConsoleOpen?: () => void;
  isLoading?: boolean;
}

export const VMControls: React.FC<VMControlsProps> = ({
  vm,
  onConsoleOpen,
  isLoading: externalLoading = false,
}) => {
  const { startVM, stopVM, restartVM, isLoading: internalLoading } = useVM(vm.id);
  
  const isLoading = externalLoading || internalLoading;
  const canStart = vm.status === 'stopped' && !isLoading;
  const canStop = vm.status === 'running' && !isLoading;
  const canRestart = vm.status === 'running' && !isLoading;
  const canOpenConsole = vm.status === 'running' && onConsoleOpen;

  return (
    <div className="flex flex-wrap gap-2">
      {canStart && (
        <Button
          variant="success"
          size="sm"
          icon={<Play className="h-4 w-4" />}
          onClick={startVM}
          isLoading={isLoading}
        >
          Start
        </Button>
      )}

      {canStop && (
        <Button
          variant="danger"
          size="sm"
          icon={<Square className="h-4 w-4" />}
          onClick={stopVM}
          isLoading={isLoading}
        >
          Stop
        </Button>
      )}

      {canRestart && (
        <Button
          variant="secondary"
          size="sm"
          icon={<RotateCw className="h-4 w-4" />}
          onClick={restartVM}
          isLoading={isLoading}
        >
          Restart
        </Button>
      )}

      {canOpenConsole && (
        <Button
          variant="primary"
          size="sm"
          icon={<Monitor className="h-4 w-4" />}
          onClick={onConsoleOpen}
        >
          Console
        </Button>
      )}

      {vm.status === 'error' && (
        <div className="flex items-center space-x-1 text-red-600">
          <AlertTriangle className="h-4 w-4" />
          <span className="text-sm">Error State</span>
        </div>
      )}
    </div>
  );
};