import { useMemo } from 'react';
import type { CourseDetail, Race } from '@/types';
import { useApp } from '@/store/app';
import { predictRace, type Prediction } from './predict';
import { scaleProfileToGain } from '@/data/courses';

/** Race prediction for the current athlete, using the course profile when available. */
export function usePrediction(
  race: Race | undefined | null,
  course: CourseDetail | null,
  opts: { intensity?: number; wetsuit?: boolean } = {},
): Prediction | null {
  const profile = useApp((s) => s.profile);
  const { intensity, wetsuit } = opts;
  return useMemo(() => {
    if (!race) return null;
    let prof: { dist: number[]; ele: number[] } | null = null;
    let altitude = 250;
    if (course && course.raceId === race.id) {
      prof = { dist: course.dist, ele: scaleProfileToGain(course.ele, course.gain, race.bike.elev) };
      altitude = course.ele.reduce((a, b) => a + b, 0) / course.ele.length;
    }
    return predictRace(race, profile, { profile: prof, intensity, wetsuit, altitude });
  }, [race, course, profile, intensity, wetsuit]);
}
