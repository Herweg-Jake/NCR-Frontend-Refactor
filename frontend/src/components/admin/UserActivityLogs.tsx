import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { adminService, UserActivityLog } from '@/services/api/admin';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/common/Card/Card';
import {
  Activity,
  LogIn,
  LogOut,
  Lock,
  AlertCircle,
  Server,
  FileText,
  User,
  Clock,
  Globe,
  Monitor,
} from 'lucide-react';

interface UserActivityLogsProps {
  userId?: number;
  showTitle?: boolean;
  limit?: number;
}

// Map event types to icons and colors
const getEventConfig = (eventType: string) => {
  const configs: Record<string, { icon: typeof Activity; color: string; bg: string }> = {
    LOGIN_SUCCESS: { icon: LogIn, color: 'text-green-600', bg: 'bg-green-100 dark:bg-green-900' },
    LOGIN_FAILURE: { icon: AlertCircle, color: 'text-red-600', bg: 'bg-red-100 dark:bg-red-900' },
    LOGOUT: { icon: LogOut, color: 'text-blue-600', bg: 'bg-blue-100 dark:bg-blue-900' },
    ACCOUNT_LOCKED: { icon: Lock, color: 'text-orange-600', bg: 'bg-orange-100 dark:bg-orange-900' },
    PASSWORD_RESET: { icon: Lock, color: 'text-purple-600', bg: 'bg-purple-100 dark:bg-purple-900' },
    VM_START: { icon: Server, color: 'text-green-600', bg: 'bg-green-100 dark:bg-green-900' },
    VM_STOP: { icon: Server, color: 'text-red-600', bg: 'bg-red-100 dark:bg-red-900' },
    SUBMISSION: { icon: FileText, color: 'text-blue-600', bg: 'bg-blue-100 dark:bg-blue-900' },
    PROFILE_UPDATE: { icon: User, color: 'text-indigo-600', bg: 'bg-indigo-100 dark:bg-indigo-900' },
  };
  return configs[eventType] || { icon: Activity, color: 'text-gray-600', bg: 'bg-gray-100 dark:bg-gray-800' };
};

// Format event type for display
const formatEventType = (eventType: string) => {
  return eventType.replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase());
};

// Format relative time
const formatRelativeTime = (timestamp: string) => {
  const now = new Date();
  const date = new Date(timestamp);
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
};

export const UserActivityLogs: React.FC<UserActivityLogsProps> = ({
  userId,
  showTitle = true,
  limit = 50,
}) => {
  // Fetch activity logs - user-specific or all recent
  const { data: logs, isLoading, error } = useQuery({
    queryKey: userId ? ['user-activity', userId, limit] : ['recent-activity', limit],
    queryFn: () => userId
      ? adminService.getUserActivityLogs(userId, limit)
      : adminService.getRecentActivityLogs(limit),
  });

  // Group logs by date for display
  const groupedLogs = useMemo(() => {
    if (!logs) return {};

    return logs.reduce<Record<string, UserActivityLog[]>>((groups, log) => {
      const date = new Date(log.timestamp).toLocaleDateString();
      if (!groups[date]) groups[date] = [];
      groups[date].push(log);
      return groups;
    }, {});
  }, [logs]);

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="p-6 text-center">
          <AlertCircle className="h-10 w-10 mx-auto mb-2 text-red-500" />
          <p className="text-gray-600 dark:text-gray-400">Failed to load activity logs</p>
        </CardContent>
      </Card>
    );
  }

  if (!logs || logs.length === 0) {
    return (
      <Card>
        {showTitle && (
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5" />
              Activity Logs
            </CardTitle>
          </CardHeader>
        )}
        <CardContent className="p-6 text-center">
          <Clock className="h-10 w-10 mx-auto mb-2 text-gray-400" />
          <p className="text-gray-600 dark:text-gray-400">No activity recorded yet</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      {showTitle && (
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5" />
            Activity Logs
            <span className="text-sm font-normal text-gray-500 dark:text-gray-400">
              ({logs.length} events)
            </span>
          </CardTitle>
        </CardHeader>
      )}
      <CardContent className="p-0">
        <div className="max-h-[500px] overflow-y-auto">
          {Object.entries(groupedLogs).map(([date, dateLogs]) => (
            <div key={date}>
              {/* Date header */}
              <div className="sticky top-0 px-4 py-2 bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  {date === new Date().toLocaleDateString() ? 'Today' : date}
                </span>
              </div>

              {/* Logs for this date */}
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {dateLogs.map((log) => {
                  const config = getEventConfig(log.event_type);
                  const EventIcon = config.icon;

                  return (
                    <div key={log.id} className="p-4 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                      <div className="flex gap-3">
                        <div className={`p-2 rounded-full ${config.bg} flex-shrink-0`}>
                          <EventIcon className={`h-4 w-4 ${config.color}`} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-medium text-gray-900 dark:text-white">
                                {formatEventType(log.event_type)}
                              </p>
                              <p className="text-sm text-gray-600 dark:text-gray-400">
                                {log.description}
                              </p>
                            </div>
                            <span className="text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                              {formatRelativeTime(log.timestamp)}
                            </span>
                          </div>

                          {/* Additional metadata */}
                          <div className="flex flex-wrap gap-3 mt-2 text-xs text-gray-500 dark:text-gray-400">
                            {log.ip_address && (
                              <span className="flex items-center gap-1">
                                <Globe className="h-3 w-3" />
                                {log.ip_address}
                              </span>
                            )}
                            {log.path && (
                              <span className="flex items-center gap-1">
                                <Monitor className="h-3 w-3" />
                                {log.method} {log.path}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};

export default UserActivityLogs;
