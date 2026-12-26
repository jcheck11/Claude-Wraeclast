import type { CardDef, EventDef } from '../engine/types';

const C = 'neutral' as const;
/** 4 Quest Cards. Unplayable until the objective is met, then permanently transformed (Section 2.1). */
export const QUEST_CARDS: CardDef[] = [
  { id: 'q_shattered_vow', name: 'Quest: The Shattered Vow', classId: C, tier: 'Quest', archetype: 'quest', cost: 0, tags: ['Cold'], targeting: 'self', keywords: ['Unplayable'], sockets: 1, effects: [], quest: { objective: 'shatter', required: 3, rewardKind: 'card', rewardId: 'q_reward_glacial_tomb' }, flavor: 'Shatter 3 Frozen enemies.' },
  { id: 'q_breaking_ground', name: 'Quest: Breaking Ground', classId: C, tier: 'Quest', archetype: 'quest', cost: 0, tags: ['Physical'], targeting: 'self', keywords: ['Unplayable'], sockets: 1, effects: [], quest: { objective: 'stun', required: 4, rewardKind: 'card', rewardId: 'q_reward_worldbreaker' }, flavor: 'Trigger 4 Heavy Stuns.' },
  { id: 'q_unbroken_veil', name: 'Quest: The Unbroken Veil', classId: C, tier: 'Quest', archetype: 'quest', cost: 0, tags: ['Guard'], targeting: 'self', keywords: ['Unplayable'], sockets: 1, effects: [], quest: { objective: 'full_es', required: 3, rewardKind: 'relic', rewardId: 'r_veil_of_vigil' }, flavor: 'End 3 combats at full Energy Shield.' },
  { id: 'q_trophy_hunt', name: 'Quest: Trophy Hunt', classId: C, tier: 'Quest', archetype: 'quest', cost: 0, tags: ['Attack'], targeting: 'self', keywords: ['Unplayable'], sockets: 1, effects: [], quest: { objective: 'elite', required: 2, rewardKind: 'relic', rewardId: 'r_hunters_trophy' }, flavor: 'Slay 2 Elites.' },
];

/** 15 events, 5 per act. Every option states an upside and a cost. */
export const EVENTS: EventDef[] = [
  // ---- Act 1
  { id: 'ev_sinking_shrine', name: 'The Sinking Shrine', act: 1, body: 'An altar tilts into the bog. Coins and finger bones slide toward the low edge. Whatever this shrine was owed, it is still collecting.', options: [
    { label: 'Take the offerings', upside: '+70 Gold', cost: "Gain Exile's Burden", effects: [{ kind: 'gold', amount: 70 }, { kind: 'card', cardId: 'z_curse_burden' }], outcome: 'The coins are cold. Something else comes with them.' },
    { label: 'Bleed on the altar', upside: 'Gain a random Uncommon Skill Card', cost: 'Lose 7 HP', effects: [{ kind: 'hp', amount: -7 }, { kind: 'random_card', tier: 'Uncommon' }], outcome: 'The stone drinks, and gives something back.', requires: { hp: 8 } },
    { label: 'Prop it upright', upside: '+4 Max HP', cost: 'Lose 25 Gold', effects: [{ kind: 'gold', amount: -25 }, { kind: 'max_hp', amount: 4 }], outcome: 'You wedge your purse under the corner. It holds.', requires: { gold: 25 } },
  ] },
  { id: 'ev_vow_of_ice', name: 'The Shattered Vow', act: 1, body: 'A knight kneels, frozen mid-oath, one hand extended. A scroll is pinned beneath the ice of his palm.', options: [
    { label: 'Take the vow as your own', upside: 'Gain Quest: The Shattered Vow', cost: 'An unplayable card joins your deck', effects: [{ kind: 'quest', cardId: 'q_shattered_vow' }], outcome: 'The scroll is legible. The handwriting is yours.' },
    { label: 'Break the ice for salvage', upside: '1 random Currency Orb', cost: 'Lose 5 HP', effects: [{ kind: 'hp', amount: -5 }, { kind: 'random_currency', amount: 1 }], outcome: 'Shards everywhere. Some of them were not ice.', requires: { hp: 6 } },
  ] },
  { id: 'ev_gem_peddler', name: 'The Blind Lapidary', act: 1, body: 'She runs a thumb over uncut stones and names each one correctly. "I can part with one. I will need your eyes for the afternoon."', options: [
    { label: 'Lend her your eyes', upside: 'Gain a random Support Gem', cost: 'Lose 6 HP', effects: [{ kind: 'support' }, { kind: 'hp', amount: -6 }], outcome: 'You get them back a little scratched.', requires: { hp: 7 } },
    { label: 'Pay for a cut instead', upside: 'Add 1 Socket to a random card', cost: 'Lose 45 Gold', effects: [{ kind: 'gold', amount: -45 }, { kind: 'socket_random', amount: 1 }], outcome: 'One clean strike of the chisel.', requires: { gold: 45 } },
    { label: 'Steal a pouch', upside: '2 random Currency Orbs', cost: 'Gain Lingering Dread', effects: [{ kind: 'random_currency', amount: 2 }, { kind: 'card', cardId: 'z_curse_dread' }], outcome: 'She does not chase you. She says your name, once.' },
  ] },
  { id: 'ev_groundbreakers', name: 'The Groundbreakers', act: 1, body: 'Miners stand around a flat stone the size of a house. Their picks are ruined. "It is not that it is hard," one says. "It is that it does not agree."', options: [
    { label: 'Promise to finish the work', upside: 'Gain Quest: Breaking Ground', cost: 'An unplayable card joins your deck', effects: [{ kind: 'quest', cardId: 'q_breaking_ground' }], outcome: 'They hand you a pick, and look relieved.' },
    { label: 'Buy their unused tools', upside: 'Gain random Equipment', cost: 'Lose 40 Gold', effects: [{ kind: 'gold', amount: -40 }, { kind: 'equipment', unique: false }], outcome: 'Barely used. They insist on the word barely.', requires: { gold: 40 } },
  ] },
  { id: 'ev_marsh_lights', name: 'Marsh Lights', act: 1, body: 'Lights drift off the path, exactly as fast as you would walk. They stop when you stop.', options: [
    { label: 'Follow them', upside: '60%: +90 Gold', cost: '40%: lose 10 HP', effects: [{ kind: 'gold', amount: 90 }], gamble: { pct: 60, elseEffects: [{ kind: 'hp', amount: -10 }] }, outcome: 'You follow until your boots fill.', requires: { hp: 11 } },
    { label: 'Snuff them out', upside: 'Remove a starter card', cost: 'Lose 20 Flask Charges from each flask', effects: [{ kind: 'remove_card', pool: 'starter' }, { kind: 'flask_charges', amount: -20 }], outcome: 'Each one hisses. You feel lighter by one habit.' },
  ] },
  // ---- Act 2
  { id: 'ev_ashen_duel', name: 'The Ashen Duel', act: 2, body: 'Two burned men circle each other. Neither has struck in what must be years. Both turn to look at you, hopeful.', options: [
    { label: 'Settle it yourself', upside: 'Fight an Elite for its full spoils', cost: 'You must win the fight', effects: [{ kind: 'elite_fight' }], outcome: 'They step back and let something else step forward.' },
    { label: 'Judge the younger one', upside: 'Gain a random Uncommon Skill Card', cost: 'Lose 8 HP', effects: [{ kind: 'random_card', tier: 'Uncommon' }, { kind: 'hp', amount: -8 }], outcome: 'He wins. The other one was holding you, too.', requires: { hp: 9 } },
  ] },
  { id: 'ev_trophy_wall', name: 'The Trophy Wall', act: 2, body: 'Heads line the lodge, each with a brass plate. The last plate is blank and polished. The hunter asks if you are busy.', options: [
    { label: 'Take the commission', upside: 'Gain Quest: Trophy Hunt', cost: 'An unplayable card joins your deck', effects: [{ kind: 'quest', cardId: 'q_trophy_hunt' }], outcome: 'He writes something on the blank plate, then covers it.' },
    { label: 'Sell him a scar story', upside: '+80 Gold', cost: 'Lose 4 Max HP', effects: [{ kind: 'gold', amount: 80 }, { kind: 'max_hp', amount: -4 }], outcome: 'He wanted the scar as well.' },
  ] },
  { id: 'ev_quenching_pool', name: 'The Quenching Pool', act: 2, body: 'Still black water in a stone trough, too cold for the room it is in. Blades have been cooled here, and other things.', options: [
    { label: 'Submerge your hands', upside: 'Transform 2 starter cards into random Common cards', cost: 'Lose 6 HP', effects: [{ kind: 'transform_starters', amount: 2 }, { kind: 'hp', amount: -6 }], outcome: 'They come out knowing different things.', requires: { hp: 7 } },
    { label: 'Drink', upside: 'Heal 25% of Max HP', cost: "Gain Exile's Burden", effects: [{ kind: 'hp_pct', amount: 25 }, { kind: 'card', cardId: 'z_curse_burden' }], outcome: 'It tastes of iron and of leaving home.' },
  ] },
  { id: 'ev_debt_collector', name: 'The Debt Collector', act: 2, body: 'He has a ledger, a stool, and an unbothered expression. "Not here for you. I could be, though. I also lend."', options: [
    { label: 'Borrow', upside: '+130 Gold', cost: 'Gain Lingering Dread', effects: [{ kind: 'gold', amount: 130 }, { kind: 'card', cardId: 'z_curse_dread' }], outcome: 'He writes your name very neatly.' },
    { label: 'Settle an old curse', upside: 'Remove a Curse', cost: 'Lose 50 Gold', effects: [{ kind: 'gold', amount: -50 }, { kind: 'remove_card', pool: 'curse' }], outcome: 'He tears out the page. You feel it tear.', requires: { gold: 50 } },
    { label: 'Offer blood as collateral', upside: '1 Vaal Orb', cost: 'Lose 10 HP', effects: [{ kind: 'hp', amount: -10 }, { kind: 'currency', orb: 'vaal', amount: 1 }], outcome: 'He stoppers the vial without looking up.', requires: { hp: 11 } },
  ] },
  { id: 'ev_sealed_furnace', name: 'The Sealed Furnace', act: 2, body: 'The door is hot. The gauge is broken. Someone has scratched DO NOT and then run out of time.', options: [
    { label: 'Open it', upside: '50%: a Unique item', cost: '50%: lose 14 HP', effects: [{ kind: 'equipment', unique: true }], gamble: { pct: 50, elseEffects: [{ kind: 'hp', amount: -14 }] }, outcome: 'The door swings wide.', requires: { hp: 15 } },
    { label: 'Strip the fittings', upside: '1 Regal Orb', cost: 'Lose 5 HP', effects: [{ kind: 'currency', orb: 'regal', amount: 1 }, { kind: 'hp', amount: -5 }], outcome: 'Brass, mostly. And one thing that is not brass.', requires: { hp: 6 } },
  ] },
  // ---- Act 3
  { id: 'ev_vigil', name: 'The Unbroken Vigil', act: 3, body: 'Forty candles, forty kneeling figures, one empty cushion. The wax has not dropped since you entered.', options: [
    { label: 'Kneel and keep watch', upside: 'Gain Quest: The Unbroken Veil', cost: 'An unplayable card joins your deck', effects: [{ kind: 'quest', cardId: 'q_unbroken_veil' }], outcome: 'A candle lights itself in front of you.' },
    { label: 'Steal a candle', upside: '+2 Passive Points', cost: 'Lose 12 HP', effects: [{ kind: 'passive_points', amount: 2 }, { kind: 'hp', amount: -12 }], outcome: 'Thirty-nine heads turn.', requires: { hp: 13 } },
  ] },
  { id: 'ev_corruption_font', name: 'The Corruption Font', act: 3, body: 'Red light runs uphill into a basin. It is very quiet, and it is very interested in what you are carrying.', options: [
    { label: 'Fill a vial', upside: '2 Vaal Orbs', cost: 'Gain Lingering Dread', effects: [{ kind: 'currency', orb: 'vaal', amount: 2 }, { kind: 'card', cardId: 'z_curse_dread' }], outcome: 'The vial is warm and faintly amused.' },
    { label: 'Bathe', upside: '+10 Max HP', cost: 'Lose 15% of current HP', effects: [{ kind: 'hp_pct', amount: -15 }, { kind: 'max_hp', amount: 10 }], outcome: 'You are not certain all of you came back out.' },
  ] },
  { id: 'ev_final_merchant', name: 'The Last Honest Merchant', act: 3, body: '"I will be frank," he says. "You are probably going to die up there. I would rather your gold did not go with you."', options: [
    { label: 'Buy the good stock', upside: 'Gain a random Rare Skill Card', cost: 'Lose 90 Gold', effects: [{ kind: 'gold', amount: -90 }, { kind: 'random_card', tier: 'Rare' }], outcome: 'He wraps it carefully and does not say goodbye.', requires: { gold: 90 } },
    { label: 'Trade him your doubts', upside: 'Remove a starter card and a Curse', cost: 'Lose 3 Max HP', effects: [{ kind: 'remove_card', pool: 'starter' }, { kind: 'remove_card', pool: 'curse' }, { kind: 'max_hp', amount: -3 }], outcome: 'He weighs them, and gives you a fair price.' },
  ] },
  { id: 'ev_mirror_stair', name: 'The Mirrored Stair', act: 3, body: 'Every step holds a reflection one moment ahead of you. On the last step, your reflection is holding something you do not have.', options: [
    { label: 'Reach through', upside: 'Gain random Equipment and 1 Chaos Orb', cost: 'Lose 11 HP', effects: [{ kind: 'equipment', unique: false }, { kind: 'currency', orb: 'chaos', amount: 1 }, { kind: 'hp', amount: -11 }], outcome: 'Your hand comes back full, and slightly wrong.', requires: { hp: 12 } },
    { label: 'Break the glass', upside: 'Heal 20% of Max HP', cost: 'Lose 60 Gold', effects: [{ kind: 'hp_pct', amount: 20 }, { kind: 'gold', amount: -60 }], outcome: 'Seven years, they say. You only need the week.', requires: { gold: 60 } },
  ] },
  { id: 'ev_gladiators_offer', name: "The Champion's Offer", act: 3, body: 'The arena is empty but the crowd noise is not. A gate rattles. "One more," says the announcer, to nobody. "One more for the exile."', options: [
    { label: 'Enter the arena', upside: 'Fight an Elite for its full spoils', cost: 'You must win the fight', effects: [{ kind: 'elite_fight' }], outcome: 'The gate goes up.' },
    { label: 'Bribe the gatekeeper', upside: '2 random Currency Orbs', cost: 'Lose 50 Gold', effects: [{ kind: 'gold', amount: -50 }, { kind: 'random_currency', amount: 2 }], outcome: 'He lets you into the prize room, briefly.', requires: { gold: 50 } },
  ] },
];
