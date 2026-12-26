import type { ArchiveDef } from '../engine/types';

/** Atlas Archive: persistent, optional unlocks bought with Atlas Shards (Section 3.5). */
export const ARCHIVE: ArchiveDef[] = [
  { id: 'biome_1b', name: 'The Sunken Ossuary', cost: 60, group: 'biome', description: 'Adds Act 1B to run generation.' },
  { id: 'biome_2b', name: 'Drowned Foundry', cost: 60, group: 'biome', description: 'Adds Act 2B to run generation.' },
  { id: 'biome_3b', name: 'The Shattered Spire', cost: 60, group: 'biome', description: 'Adds Act 3B to run generation.' },
  { id: 'pool_1', name: 'Expanded Pools I', cost: 50, group: 'pool', description: 'Adds Fork and Hourglass supports and 5 Unique Items to the drop tables.' },
  { id: 'pool_2', name: 'Expanded Pools II', cost: 50, group: 'pool', requires: 'pool_1', description: 'Adds Culling Strike and Biting Frost supports and 5 more Unique Items.' },
  { id: 'pool_3', name: 'Expanded Pools III', cost: 50, group: 'pool', requires: 'pool_2', description: 'Adds Magnified Effect and Cast on Freeze supports. Unique drop chance is doubled.' },
  { id: 'satchel_1', name: 'Currency Satchel I', cost: 40, group: 'satchel', description: 'Start runs with 1 Orb of Transmutation.' },
  { id: 'satchel_2', name: 'Currency Satchel II', cost: 80, group: 'satchel', requires: 'satchel_1', description: "Also start runs with 1 Jeweller's Orb." },
  { id: 'satchel_3', name: 'Currency Satchel III', cost: 120, group: 'satchel', requires: 'satchel_2', description: 'Also start runs with 1 Vaal Orb.' },
  { id: 'respec_wells', name: 'Passive Respec Wells', cost: 75, group: 'respec', description: '2 free Passive refunds per Act, usable away from Campfires.' },
];
