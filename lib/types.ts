export interface Course {
  id: string;
  title: string;
  department: string;
  grades: string[];
  credits: number;
  level: string;
  classType: string;
  prereqs: string;
  description: string;
  earnedCollegeCredit: boolean;
}
