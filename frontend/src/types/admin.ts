import { VMType } from './vm';

export interface Instructor {
  id: number;
  username: string;
  name?: string;
  email?: string;
}

export interface ClassCreationData {
  name: string;
  semester: string;
  year: number;
  instructors: string[];
  node: string;
}

export interface UserVMData {
  classId: number;
  students: string[];
  node: string;
  environments: {
    name: string;
    amount: number;
    template: string;
    type: VMType;
  }[];
}