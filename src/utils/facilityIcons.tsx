import React from 'react';
import {
  Briefcase,
  Building2,
  CalendarRange,
  Dumbbell,
  GraduationCap,
  LayoutGrid,
  Monitor,
  MonitorPlay,
  Presentation,
  Sun,
  Theater,
} from 'lucide-react';
import { FacilityType } from '../types';

export function getFacilityTypeIcon(
  type: 'All' | FacilityType | string,
  className = 'w-4 h-4'
): React.ReactNode {
  switch (type) {
    case 'All':
      return <LayoutGrid className={className} aria-hidden="true" />;
    case 'Lecture Room':
      return <Presentation className={className} aria-hidden="true" />;
    case 'Lecture Hall':
      return <GraduationCap className={className} aria-hidden="true" />;
    case 'Computer Laboratory':
      return <Monitor className={className} aria-hidden="true" />;
    case 'Conference Room':
      return <Briefcase className={className} aria-hidden="true" />;
    case 'University Auditorium':
      return <Theater className={className} aria-hidden="true" />;
    case 'Student Activity Room':
      return <CalendarRange className={className} aria-hidden="true" />;
    case 'Multimedia Presentation Hall':
      return <MonitorPlay className={className} aria-hidden="true" />;
    case 'Gymnasium':
      return <Dumbbell className={className} aria-hidden="true" />;
    case 'Open Court':
      return <Sun className={className} aria-hidden="true" />;
    default:
      return <Building2 className={className} aria-hidden="true" />;
  }
}

export const ALL_FACILITY_CATEGORIES: {
  id: 'All' | FacilityType;
  label: string;
}[] = [
  { id: 'All', label: 'All Spaces' },
  { id: 'Lecture Room', label: 'Lecture Rooms' },
  { id: 'Lecture Hall', label: 'Lecture Halls' },
  { id: 'Computer Laboratory', label: 'Computer Labs' },
  { id: 'Conference Room', label: 'Conference' },
  { id: 'University Auditorium', label: 'Auditoriums' },
  { id: 'Student Activity Room', label: 'Activity Halls' },
  { id: 'Multimedia Presentation Hall', label: 'Multimedia' },
  { id: 'Gymnasium', label: 'Gymnasiums' },
  { id: 'Open Court', label: 'Open Courts' },
];
