export interface Task {
  id: number;
  title: string;
  description?: string;
  completed: boolean;
  environmentId: number;
  order: number;
}