import React, { useState, useMemo, useEffect, useCallback } from 'react';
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
import {
  Cpu,
  MemoryStick,
  HardDrive,
  Clock,
  Download,
  RefreshCw,
  Settings,
  X,
  Check,
  GripVertical,
  BarChart3,
  Eye,
  EyeOff,
  GitCompare,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';

type TimeRange = '1h' | '6h' | '24h' | '7d';
type ViewMode = 'dashboard' | 'comparison';

interface DashboardWidget {
  id: string;
  type: 'cpu' | 'memory' | 'disk' | 'combined';
  visible: boolean;
  size: 'small' | 'medium' | 'large';
}

interface DashboardLayout {
  widgets: DashboardWidget[];
}

const DEFAULT_LAYOUT: DashboardLayout = {
  widgets: [
    { id: 'combined', type: 'combined', visible: true, size: 'large' },
    { id: 'cpu', type: 'cpu', visible: true, size: 'small' },
    { id: 'memory', type: 'memory', visible: true, size: 'small' },
    { id: 'disk', type: 'disk', visible: true, size: 'small' },
  ],
};

const LAYOUT_STORAGE_KEY = 'metricsCharts.layout';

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
  const [viewMode, setViewMode] = useState<ViewMode>('dashboard');
  const [showSettings, setShowSettings] = useState(false);
  const [layout, setLayout] = useState<DashboardLayout>(() => {
    const saved = localStorage.getItem(LAYOUT_STORAGE_KEY);
    return saved ? JSON.parse(saved) : DEFAULT_LAYOUT;
  });
  const [comparisonMetrics, setComparisonMetrics] = useState<('cpu' | 'memory' | 'disk')[]>([
    'cpu',
    'memory',
  ]);
  const [draggedWidgetIndex, setDraggedWidgetIndex] = useState<number | null>(null);

  // Save layout to localStorage
  useEffect(() => {
    localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(layout));
  }, [layout]);

  const toggleWidgetVisibility = (id: string) => {
    setLayout((prev) => ({
      ...prev,
      widgets: prev.widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w)),
    }));
  };

  const updateWidgetSize = (id: string, size: 'small' | 'medium' | 'large') => {
    setLayout((prev) => ({
      ...prev,
      widgets: prev.widgets.map((w) => (w.id === id ? { ...w, size } : w)),
    }));
  };

  const moveWidget = (fromIndex: number, direction: 'up' | 'down') => {
    const toIndex = direction === 'up' ? fromIndex - 1 : fromIndex + 1;
    if (toIndex < 0 || toIndex >= layout.widgets.length) return;

    setLayout((prev) => {
      const newWidgets = [...prev.widgets];
      [newWidgets[fromIndex], newWidgets[toIndex]] = [newWidgets[toIndex], newWidgets[fromIndex]];
      return { ...prev, widgets: newWidgets };
    });
  };

  const handleWidgetDragStart = (index: number) => {
    setDraggedWidgetIndex(index);
  };

  const handleWidgetDrop = (dropIndex: number) => {
    if (draggedWidgetIndex === null || draggedWidgetIndex === dropIndex) {
      setDraggedWidgetIndex(null);
      return;
    }

    setLayout((prev) => {
      const newWidgets = [...prev.widgets];
      const [draggedWidget] = newWidgets.splice(draggedWidgetIndex, 1);
      newWidgets.splice(dropIndex, 0, draggedWidget);
      return { ...prev, widgets: newWidgets };
    });
    setDraggedWidgetIndex(null);
  };

  const resetLayout = () => {
    setLayout(DEFAULT_LAYOUT);
  };

  const toggleComparisonMetric = (metric: 'cpu' | 'memory' | 'disk') => {
    setComparisonMetrics((prev) =>
      prev.includes(metric) ? prev.filter((m) => m !== metric) : [...prev, metric]
    );
  };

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

  const widgetLabels: Record<string, { label: string; icon: React.ReactNode }> = {
    combined: { label: 'Combined Chart', icon: <BarChart3 className="h-4 w-4" /> },
    cpu: { label: 'CPU Usage', icon: <Cpu className="h-4 w-4 text-blue-600" /> },
    memory: { label: 'Memory Usage', icon: <MemoryStick className="h-4 w-4 text-purple-600" /> },
    disk: { label: 'Disk Usage', icon: <HardDrive className="h-4 w-4 text-green-600" /> },
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2 flex-wrap">
          {/* Time Range Selector */}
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

          {/* Separator */}
          <div className="w-px h-8 bg-gray-300 dark:bg-gray-600 mx-2" />

          {/* View Mode Toggle */}
          <Button
            variant={viewMode === 'dashboard' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setViewMode('dashboard')}
          >
            <BarChart3 className="h-4 w-4 mr-1" />
            Dashboard
          </Button>
          <Button
            variant={viewMode === 'comparison' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setViewMode('comparison')}
          >
            <GitCompare className="h-4 w-4 mr-1" />
            Comparison
          </Button>
        </div>

        <div className="flex gap-2">
          <Button
            variant={showSettings ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setShowSettings(!showSettings)}
          >
            <Settings className="h-4 w-4 mr-1" />
            Layout
          </Button>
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

      {/* Settings Panel */}
      {showSettings && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <Settings className="h-5 w-5" />
                Dashboard Layout
              </CardTitle>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={resetLayout}>
                  Reset to Default
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setShowSettings(false)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              Customize which charts to display and their order. Drag to reorder or use arrow buttons.
            </p>
            <div className="space-y-2">
              {layout.widgets.map((widget, index) => (
                <div
                  key={widget.id}
                  draggable
                  onDragStart={() => handleWidgetDragStart(index)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleWidgetDrop(index)}
                  className={`flex items-center gap-3 p-3 rounded-lg border transition-all ${
                    draggedWidgetIndex === index
                      ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-500'
                      : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700'
                  }`}
                >
                  <GripVertical className="h-5 w-5 text-gray-400 cursor-grab" />
                  {widgetLabels[widget.type]?.icon}
                  <span className="flex-1 font-medium text-sm">
                    {widgetLabels[widget.type]?.label}
                  </span>

                  {/* Size Selector */}
                  <select
                    value={widget.size}
                    onChange={(e) =>
                      updateWidgetSize(widget.id, e.target.value as 'small' | 'medium' | 'large')
                    }
                    className="text-xs px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700"
                  >
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                    <option value="large">Large</option>
                  </select>

                  {/* Move Buttons */}
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => moveWidget(index, 'up')}
                      disabled={index === 0}
                      className="p-1"
                    >
                      <ChevronUp className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => moveWidget(index, 'down')}
                      disabled={index === layout.widgets.length - 1}
                      className="p-1"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                  </div>

                  {/* Visibility Toggle */}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleWidgetVisibility(widget.id)}
                    className={`p-1 ${widget.visible ? 'text-green-600' : 'text-gray-400'}`}
                  >
                    {widget.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Dashboard View */}
      {viewMode === 'dashboard' && (
        <>
          {/* Render widgets based on layout */}
          {layout.widgets
            .filter((w) => w.visible)
            .map((widget) => {
              const sizeClass =
                widget.size === 'large'
                  ? 'col-span-1'
                  : widget.size === 'medium'
                  ? 'col-span-1 lg:col-span-2'
                  : 'col-span-1 lg:col-span-1';

              if (widget.type === 'combined') {
                return (
                  <Card key={widget.id}>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        System Resources Over Time
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className={widget.size === 'small' ? 'h-48' : widget.size === 'medium' ? 'h-64' : 'h-80'}>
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
                            <Area type="monotone" dataKey="cpu" name="CPU" stroke="#3b82f6" fillOpacity={1} fill="url(#colorCpu)" />
                            <Area type="monotone" dataKey="memory" name="Memory" stroke="#8b5cf6" fillOpacity={1} fill="url(#colorMemory)" />
                            <Area type="monotone" dataKey="disk" name="Disk" stroke="#22c55e" fillOpacity={1} fill="url(#colorDisk)" />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                );
              }

              // Individual metric charts
              const metricConfig: Record<string, { key: string; color: string; icon: React.ReactNode; label: string }> = {
                cpu: { key: 'cpu', color: '#3b82f6', icon: <Cpu className="h-5 w-5 text-blue-600" />, label: 'CPU Usage' },
                memory: { key: 'memory', color: '#8b5cf6', icon: <MemoryStick className="h-5 w-5 text-purple-600" />, label: 'Memory Usage' },
                disk: { key: 'disk', color: '#22c55e', icon: <HardDrive className="h-5 w-5 text-green-600" />, label: 'Disk Usage' },
              };

              const config = metricConfig[widget.type];
              if (!config) return null;

              const values = displayData.map((d) => d[config.key] as number || 0);
              const current = displayData.length > 0 ? values[values.length - 1] : 0;
              const average = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
              const peak = values.length > 0 ? Math.max(...values) : 0;

              return (
                <Card key={widget.id}>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      {config.icon}
                      {config.label}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className={widget.size === 'small' ? 'h-48' : widget.size === 'medium' ? 'h-64' : 'h-80'}>
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={displayData}>
                          <CartesianGrid strokeDasharray="3 3" className="stroke-gray-200 dark:stroke-gray-700" />
                          <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
                          <Tooltip formatter={(value: number) => [`${value?.toFixed(1)}%`, config.label]} />
                          <Line type="monotone" dataKey={config.key} stroke={config.color} strokeWidth={2} dot={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                    {displayData.length > 0 && (
                      <div className="mt-4 flex justify-between text-sm">
                        <div>
                          <p className="text-gray-500">Current</p>
                          <p className="font-semibold" style={{ color: config.color }}>
                            {current.toFixed(1)}%
                          </p>
                        </div>
                        <div>
                          <p className="text-gray-500">Average</p>
                          <p className="font-semibold">{average.toFixed(1)}%</p>
                        </div>
                        <div>
                          <p className="text-gray-500">Peak</p>
                          <p className="font-semibold text-red-600">{peak.toFixed(1)}%</p>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}

          {/* Grid layout for small widgets */}
          {layout.widgets.filter((w) => w.visible && w.size === 'small').length >= 2 && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* This is handled above in the map */}
            </div>
          )}
        </>
      )}

      {/* Comparison View */}
      {viewMode === 'comparison' && (
        <div className="space-y-6">
          {/* Metric Selection */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <GitCompare className="h-5 w-5" />
                Select Metrics to Compare
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex gap-4 flex-wrap">
                {(['cpu', 'memory', 'disk'] as const).map((metric) => {
                  const isSelected = comparisonMetrics.includes(metric);
                  const config: Record<string, { color: string; icon: React.ReactNode; label: string }> = {
                    cpu: { color: '#3b82f6', icon: <Cpu className="h-4 w-4" />, label: 'CPU' },
                    memory: { color: '#8b5cf6', icon: <MemoryStick className="h-4 w-4" />, label: 'Memory' },
                    disk: { color: '#22c55e', icon: <HardDrive className="h-4 w-4" />, label: 'Disk' },
                  };
                  return (
                    <Button
                      key={metric}
                      variant={isSelected ? 'primary' : 'outline'}
                      size="sm"
                      onClick={() => toggleComparisonMetric(metric)}
                      style={isSelected ? { backgroundColor: config[metric].color } : {}}
                    >
                      {config[metric].icon}
                      <span className="ml-1">{config[metric].label}</span>
                      {isSelected && <Check className="h-4 w-4 ml-1" />}
                    </Button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Comparison Chart */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                Metric Comparison
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-96">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={displayData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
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
                    {comparisonMetrics.includes('cpu') && (
                      <Line type="monotone" dataKey="cpu" name="CPU" stroke="#3b82f6" strokeWidth={2} dot={false} />
                    )}
                    {comparisonMetrics.includes('memory') && (
                      <Line type="monotone" dataKey="memory" name="Memory" stroke="#8b5cf6" strokeWidth={2} dot={false} />
                    )}
                    {comparisonMetrics.includes('disk') && (
                      <Line type="monotone" dataKey="disk" name="Disk" stroke="#22c55e" strokeWidth={2} dot={false} />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Side-by-side comparison stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {comparisonMetrics.map((metric) => {
              const config: Record<string, { color: string; icon: React.ReactNode; label: string }> = {
                cpu: { color: '#3b82f6', icon: <Cpu className="h-6 w-6 text-blue-600" />, label: 'CPU' },
                memory: { color: '#8b5cf6', icon: <MemoryStick className="h-6 w-6 text-purple-600" />, label: 'Memory' },
                disk: { color: '#22c55e', icon: <HardDrive className="h-6 w-6 text-green-600" />, label: 'Disk' },
              };
              const values = displayData.map((d) => d[metric] as number || 0);
              const current = values.length > 0 ? values[values.length - 1] : 0;
              const average = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
              const peak = values.length > 0 ? Math.max(...values) : 0;
              const min = values.length > 0 ? Math.min(...values) : 0;

              return (
                <Card key={metric}>
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-3 mb-4">
                      {config[metric].icon}
                      <span className="font-semibold text-lg">{config[metric].label}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-sm text-gray-500">Current</p>
                        <p className="text-xl font-bold" style={{ color: config[metric].color }}>
                          {current.toFixed(1)}%
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-500">Average</p>
                        <p className="text-xl font-bold">{average.toFixed(1)}%</p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-500">Peak</p>
                        <p className="text-xl font-bold text-red-600">{peak.toFixed(1)}%</p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-500">Minimum</p>
                        <p className="text-xl font-bold text-green-600">{min.toFixed(1)}%</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}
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
