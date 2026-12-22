import type { ReliefCrop } from './crop';
import type { ReliefStroke } from './fromPicture';

/** What the modeller is told; anything absent keeps its own default (`WorldParams` in Vulcan's terrain module). */
export interface ReliefOptions {
  size_mm?: number; relief_mm?: number;
  forests?: boolean; rivers?: boolean; river_detail?: number; roads?: boolean; borders?: boolean;
  places?: 'auto' | 'all' | 'towns' | 'cities' | 'none';
  names?: 'raised' | 'engraved' | 'none';
  compass?: boolean; sea_lines?: boolean; scale_bar?: boolean;
  base?: 'plinth' | 'frame' | 'none';
  title?: string; subtitle?: string;
  trail?: 'cord' | 'pins' | 'both' | 'none';
  color?: 'color' | 'mono'; theme?: ReliefTheme; max_colors?: number;
  tiles?: 'auto' | 'one'; joint?: 'keys' | 'pins' | 'none'; expand?: boolean;
  nozzle_mm?: number;
}
export const RELIEF_THEMES = ['natural', 'antique', 'winter', 'desert', 'stone'] as const;
export type ReliefTheme = (typeof RELIEF_THEMES)[number];

/** A model of a piece of a map: the recipe, kept with the map it is cut from. The solid lives in the app that makes it,
 *  and whether it is still current is the family's lineage to say. */
export interface ReliefModel {
  id: string;
  title: string;
  crop: ReliefCrop;
  options: ReliefOptions;
  /** The story as it stands at the end of a chapter (null = all of it), and clouds over what is still unknown. Absent = no story. */
  story?: { chapter: number | null; fog: boolean };
  /** Corrections painted over the relief read from a drawn map. */
  strokes?: ReliefStroke[];
  createdAt: number;
  updatedAt: number;
}

/** Where a recipe lives: on a generated world or on a drawn map. */
export interface ReliefOwner { kind: 'world' | 'map'; id: string }
