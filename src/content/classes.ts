import type { ClassId, SpriteSpec } from '../engine/types';

export interface ClassDef {
  id: ClassId;
  name: string;
  epithet: string;
  description: string;
  hp: number;
  es: number;
  armor: number;
  spirit: number;
  maxAmmo: number;
  sprite: SpriteSpec;
  startingSpirits: string[];
  startingSupport: string;
}

export const CLASSES: Record<ClassId, ClassDef> = {
  titan: {
    id: 'titan', name: 'Titan', epithet: 'Strength', hp: 82, es: 0, armor: 4, spirit: 100, maxAmmo: 0,
    description: 'Breaks lines with Slams and Heavy Stuns, or bleeds foes dry from behind a wall of Guard.',
    sprite: { rig: 'humanoid', primary: '#7d5a43', secondary: '#3b2d28', glow: '#e08a3c', weapon: 'hammer', scale: 1.1, cape: true },
    startingSpirits: ['s_herald_of_ash', 's_scavenged_plating'], startingSupport: 'heavy_swing',
  },
  necromancer: {
    id: 'necromancer', name: 'Necromancer', epithet: 'Intelligence', hp: 62, es: 12, armor: 0, spirit: 120, maxAmmo: 0,
    description: 'Hides behind Energy Shield and a bound servant while Doom counts down to an execution.',
    sprite: { rig: 'humanoid', primary: '#3f3560', secondary: '#1d1830', glow: '#8f6bff', weapon: 'staff', scale: 1, cape: true },
    startingSpirits: ['s_raise_skeletal_guard', 's_grim_feast'], startingSupport: 'persistence',
  },
  mercenary: {
    id: 'mercenary', name: 'Mercenary', epithet: 'Dexterity', hp: 76, es: 4, armor: 3, spirit: 100, maxAmmo: 4,
    description: 'Manages Ammo to Freeze, Electrocute and burst down priority targets with Sly openers.',
    sprite: { rig: 'humanoid', primary: '#3e5a4a', secondary: '#23302a', glow: '#5fd0a0', weapon: 'bow', scale: 1, cape: false },
    startingSpirits: ['s_herald_of_thunder', 's_wind_dancer'], startingSupport: 'chain',
  },
};
export const CLASS_IDS: ClassId[] = ['titan', 'necromancer', 'mercenary'];
