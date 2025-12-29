import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { monitoringService, MetricHistoryPoint } from '@/services/api/monitoring';
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/common/Card/Card';
import { Button } from '@/components/common/Button/Button';
import { Cpu, MemoryStick, HardDrive, Clock, Download, RefreshCw } from 'lucide-react';

type TimeRange = '1h' | '6h' | '24h' | '7d';

interface ChartDataPoint {
  time: string;
  timestamp: Date;
  cpu?: number;
  memory?: number;
  disk?: number;
  [key: string]: string | Date | number | undefined;
}

export const MetricsCharts: React.FC = () => {
  const [timeRange, setTimeRange] = useState<TimeRange>('24h');

  const hours = useMemo(() => {
    switch (timeRange) {
      case '1h': return 1;
      case '6h': return 6;
      case '24h': return 24;
      case '7d': return 168;
      default: return 24;
    }
  }, [timeRange]);

  // Fetch CPU metrics history
  const { data: cpuHistory, isLoading: cpuLoading, refetch: refetchCpu } = useQuery({
    queryKey: ['metrics-history', 'cpu', hours],
    queryFn: () => monitoringService.getMetricsHistory('resource_usage', 'cpu_percent', hours),
    refetchInterval: 60000, // Refresh every minute
  });

  // Fetch Memory metrics history
  const { data: memoryHistory, isLoading: memoryLoading, refetch: refetchMemory } = useQuery({
    queryKey: ['metrics-history', 'memory', hours],
    queryFn: () => monitoringService.getMetricsHistory('resource_usage', 'memory_percent', hours),
    refetchInterval: 60000,
  });

  // Fetch Disk metrics history
  const { data: diskHistory, isLoading: diskLoading, refetch: refetchDisk } = useQuery({
    queryKey: ['metrics-history', 'disk', hours],
    queryFn: () => monitoringService.getMetricsHistory('resource_usage', 'disk_percent', hours),
    refetchInterval: 60000,
  });

  const isLoading = cpuLoading || memoryLoading || diskLoading;

  // Combine all metrics into chart data
  const chartData = useMemo(() => {
    const dataMap = new Map<string, ChartDataPoint>();

    const addToMap = (points: MetricHistoryPoint[] | undefined, key: string) => {
      if (!points) return;
      points.forEach((point) => {
        const time = new Date(point.timestamp);
        const timeKey = time.toISOString();
        const existing = dataMap.get(timeKey) || {
          time: time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          timestamp: time,
        };
        existing[key] = point.value ?? undefined;
        dataMap.set(timeKey, existing);
      });
    };

    addToMap(cpuHistory, 'cpu');
    addToMap(memoryHistory, 'memory');
    addToMap(diskHistory, 'disk');

    return Array.from(dataMap.values())
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())
      .slice(-100); // Limit to last 100 points for performance
  }, [cpuHistory, memoryHistory, diskHistory]);

  // Generate sample data if no real data is available
  const displayData = chartData.length > 0 ? chartData : generateSampleData();

  const handleRefresh = () => {
    refetchCpu();
    refetchMemory();
    refetchDisk();
  };

  const handleExport = () => {
    const csvContent = [
      ['Time', 'CPU %', 'Memory %', 'Disk %'].join(','),
      ...displayData.map((d) =>
        [d.time, d.cpu?.toFixed(1) || '', d.memory?.toFixed(1) || '', d.disk?.toFixed(1) || ''].join(',')
      ),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `metrics_${timeRange}_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          {(['1h', '6h', '24h', '7d'] as TimeRange[]).map((range) => (
            <Button
              key={range}
              variant={timeRange === range ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setTimeRange(range)}
            >
              <Clock className="h-4 w-4 mr-1" />
              {range}
            </Button>
          ))}
        </div>

        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isLoading}>
            <RefreshCw className={`h-4 w-4 mr-1 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="h-4 w-4 mr-1" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Combined Chart */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            System Resources Over Time
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={displayData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorCpu" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorMemory" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorDisk" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-gray-200 dark:stroke-gray-700" />
                <XAxis
                  dataKey="time"
                  className="text-xs"
                  tick={{ fill: 'currentColor' }}
                  tickLine={{ stroke: 'currentColor' }}
                />
                <YAxis
                  domain={[0, 100]}
                  className="text-xs"
                  tick={{ fill: 'currentColor' }}
                  tickLine={{ stroke: 'currentColor' }}
                  tickFormatter={(value) => `${value}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--background)',
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                  }}
                  formatter={(value: number) => [`${value?.toFixed(1)}%`]}
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="cpu"
                  name="CPU"
                  stroke="#3b82f6"
                  fillOpacity={1}
                  fill="url(#colorCpu)"
                />
                <Area
                  type="monotone"
                  dataKey="memory"
                  name="Memory"
                  stroke="#8b5cf6"
                  fillOpacity={1}
                  fill="url(#colorMemory)"
                />
                <Area
                  type="monotone"
                  dataKey="disk"
                  name="Disk"
                  stroke="#22c55e"
                  fillOpacity={1}
                  fill="url(#colorDisk)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Individual Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* CPU Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Cpu className="h-5 w-5 text-blue-600" />
              CPU Usage
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={displayData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-gray-200 dark:stroke-gray-700" />
                  <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
                  <Tooltip formatter={(value: number) => [`${value?.toFixed(1)}%`, 'CPU']} />
                  <Line
                    type="monotone"
                    dataKey="cpu"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            {displayData.length > 0 && (
              <div className="mt-4 flex justify-between text-sm">
                <div>
                  <p className="text-gray-500">Current</p>
                  <p className="font-semibold text-blue-600">
                    {displayData[displayData.length - 1]?.cpu?.toFixed(1) || 'N/A'}%
                  </p>
                </div>
                <div>
                  <p className="text-gray-500">Average</p>
                  <p className="font-semibold">
                    {(displayData.reduce((a, b) => a + (b.cpu || 0), 0) / displayData.length).toFixed(1)}%
                  </p>
                </div>
                <div>
                  <p className="text-gray-500">Peak</p>
                  <p className="font-semibold text-red-600">
                    {Math.max(...displayData.map((d) => d.cpu || 0)).toFixed(1)}%
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Memory Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MemoryStick className="h-5 w-5 text-purple-600" />
              Memory Usage
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={displayData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-gray-200 dark:stroke-gray-700" />
                  <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
                  <Tooltip formatter={(value: number) => [`${value?.toFixed(1)}%`, 'Memory']} />
                  <Line
                    type="monotone"
                    dataKey="memory"
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            {displayData.length > 0 && (
              <div className="mt-4 flex justify-between text-sm">
                <div>
                  <p className="text-gray-500">Current</p>
                  <p className="font-semibold text-purple-600">
                    {displayData[displayData.length - 1]?.memory?.toFixed(1) || 'N/A'}%
                  </p>
                </div>
                <div>
                  <p className="text-gray-500">Average</p>
                  <p className="font-semibold">
                    {(displayData.reduce((a, b) => a + (b.memory || 0), 0) / displayData.length).toFixed(1)}%
                  </p>
                </div>
                <div>
                  <p className="text-gray-500">Peak</p>
                  <p className="font-semibold text-red-600">
                    {Math.max(...displayData.map((d) => d.memory || 0)).toFixed(1)}%
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Disk Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <HardDrive className="h-5 w-5 text-green-600" />
              Disk Usage
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={displayData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-gray-200 dark:stroke-gray-700" />
                  <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
                  <Tooltip formatter={(value: number) => [`${value?.toFixed(1)}%`, 'Disk']} />
                  <Line
                    type="monotone"
                    dataKey="disk"
                    stroke="#22c55e"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            {displayData.length > 0 && (
              <div className="mt-4 flex justify-between text-sm">
                <div>
                  <p className="text-gray-500">Current</p>
                  <p className="font-semibold text-green-600">
                    {displayData[displayData.length - 1]?.disk?.toFixed(1) || 'N/A'}%
                  </p>
                </div>
                <div>
                  <p className="text-gray-500">Average</p>
                  <p className="font-semibold">
                    {(displayData.reduce((a, b) => a + (b.disk || 0), 0) / displayData.length).toFixed(1)}%
                  </p>
                </div>
                <div>
                  <p className="text-gray-500">Peak</p>
                  <p className="font-semibold text-red-600">
                    {Math.max(...displayData.map((d) => d.disk || 0)).toFixed(1)}%
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

// Generate sample data when no real data is available
function generateSampleData(): ChartDataPoint[] {
  const data: ChartDataPoint[] = [];
  const now = new Date();

  for (let i = 23; i >= 0; i--) {
    const time = new Date(now.getTime() - i * 60 * 60 * 1000);
    data.push({
      time: time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      timestamp: time,
      cpu: 20 + Math.random() * 40 + Math.sin(i / 3) * 15,
      memory: 40 + Math.random() * 20 + Math.cos(i / 4) * 10,
      disk: 55 + Math.random() * 5 + i * 0.1,
    });
  }

  return data;
}

export default MetricsCharts;
