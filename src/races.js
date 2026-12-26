// Every race: its colours, its bunker, its power and five levels of unit.
//
// A unit is [name, role, weight, trait, body, options]
//   role   M melee, R ranged, F flying
//   weight how big it is. A weight 3 unit has 3x the health and damage, takes 3 army slots and 3x as long to spawn.
//   trait  what makes it special (see TRAITS)
//   body   which model to build (see models.js), options are passed to it

export const TRAITS = {
  splash: 'Hits everything near its target',
  chain: 'Attacks jump to two more enemies',
  slow: 'Hits slow enemies down',
  burn: 'Sets enemies on fire',
  leech: 'Heals itself by hitting',
  boom: 'Explodes when it dies',
  heal: 'Heals friends around it',
  tough: 'Takes a quarter less damage',
  swift: 'Moves much faster',
  snipe: 'Shoots half again as far',
  knock: 'Knocks enemies back',
  rage: 'Hits harder the more hurt it is',
  dodge: 'Dodges one hit in four',
  leap: 'Leaps onto its target',
  split: 'Leaves a level 1 unit behind when it dies',
  shock: 'Can stun what it hits',
  siege: 'Double damage to bunkers',
  regen: 'Heals over time',
};

// kind: garrison (put units inside), turret (shoots on its own), power (charges a big ability fast)
export const RACES = [
  { id: 'atom', name: 'Atom Barons', blurb: 'Radioactive tycoons with a bomb under the floor.', c: ['#6b6f58', '#c9b24a', '#b8ff3c'], kind: 'power',
    bunker: 'Reactor Silo', power: ['nuke', 'Nuke', 'A huge blast around your bunker. It recharges.'], units: [
      ['Hazmat Gunner', 'R', 1, 'burn', 'hum', { h: 'mask', w: 'rifle', x: ['pack'] }],
      ['Isotope Bruiser', 'M', 1.5, 'tough', 'hum', { h: 'dome', w: 'fists', b: 1.5, x: ['pads', 'core'] }],
      ['Rad Mortar', 'R', 1.5, 'splash', 'crawler', { w: 'mortar' }],
      ['Fallout Bomber', 'F', 1.5, 'splash', 'ship', { t: 'bomber' }],
      ['Reactor Walker', 'R', 3, 'boom', 'mech', { w: 'cannon', x: ['core', 'stack'] }]] },
  { id: 'grave', name: 'Grave Protocol', blurb: 'Undead, networked, and never fully offline.', c: ['#4d5a52', '#cfc7a8', '#58ffb0'], kind: 'power',
    bunker: 'Mausoleum Server', power: ['raise', 'Raise Dead', 'The recently killed near your bunker rise as yours.'], units: [
      ['Shambler', 'M', 1, 'regen', 'hum', { h: 'skull', w: 'claws', lean: 0.35, x: ['wires'] }],
      ['Bone Gunner', 'R', 1, 'slow', 'hum', { h: 'skull', w: 'rifle', x: ['ribs'] }],
      ['Wire Ghoul', 'M', 1, 'leap', 'beast', { h: 'skull', x: ['spikes'], thin: 1 }],
      ['Banshee', 'F', 1, 'shock', 'ghost', { h: 'skull', x: ['hair'] }],
      ['Lich Mainframe', 'R', 2.5, 'chain', 'ghost', { h: 'skull', x: ['crown', 'orbit', 'staff'], s: 1.35 }]] },
  { id: 'drak', name: 'Drakari', blurb: 'Dragonkin raised on molten chrome.', c: ['#7a2f22', '#d08a3c', '#ff7a1a'], kind: 'garrison',
    bunker: 'Hatchery Nest', power: ['breath', 'Dragon Breath', 'Fire pours out in every direction.'], units: [
      ['Hatchling', 'M', 0.75, 'swift', 'beast', { h: 'dragon', s: 0.75, x: ['tailspike'] }],
      ['Spitter', 'R', 1, 'burn', 'beast', { h: 'dragon', x: ['frill', 'neck'] }],
      ['Scaleguard', 'M', 1.5, 'tough', 'hum', { h: 'dragon', w: 'spear', b: 1.4, x: ['shield', 'tail', 'pads'] }],
      ['Wyvern', 'F', 1.5, 'burn', 'dragon', {}],
      ['Chrome Dragon', 'F', 3, 'splash', 'dragon', { s: 1.6, chrome: 1, x: ['horns', 'legs'] }]] },
  { id: 'hex', name: 'Hexwing', blurb: 'A machine mind that is mostly propellers.', c: ['#3c4654', '#e8edf2', '#39d5ff'], kind: 'turret', gun: 'homing',
    bunker: 'Drone Hive', power: ['swarm', 'Swarm', 'Eight temporary drones burst out of the hive.'], units: [
      ['Micro Drone', 'F', 0.5, 'dodge', 'drone', { n: 4, s: 0.7 }],
      ['Laser Wasp', 'F', 0.75, 'swift', 'wasp', {}],
      ['Landmine Bot', 'M', 1, 'boom', 'crawler', { w: 'mine' }],
      ['Sniper Drone', 'F', 1, 'snipe', 'drone', { n: 3, x: ['barrel'] }],
      ['Gunship', 'F', 3, 'splash', 'ship', { t: 'gunship' }]] },
  { id: 'saint', name: 'Chrome Saints', blurb: 'Warrior monks who polish their halos.', c: ['#aab2b8', '#d8b45a', '#ffe9a8'], kind: 'garrison',
    bunker: 'Neon Cathedral', power: ['bless', 'Blessing', 'Heals and shields all your units.'], units: [
      ['Monk', 'M', 1, 'dodge', 'hum', { h: 'hood', w: 'staff', x: ['robe'] }],
      ['Censer Gunner', 'R', 1, 'heal', 'hum', { h: 'hood', w: 'cannon', x: ['robe', 'halo'] }],
      ['Templar', 'M', 1.5, 'tough', 'hum', { h: 'helm', w: 'sword', b: 1.25, x: ['shield', 'cape', 'pads'] }],
      ['Cherub Drone', 'F', 0.75, 'heal', 'drone', { n: 0, x: ['wings', 'halo'] }],
      ['Seraph Mech', 'F', 3, 'chain', 'hum', { h: 'helm', w: 'sword', b: 1.3, s: 1.5, x: ['wings3', 'halo', 'pads'], fly: 1 }]] },
  { id: 'gutter', name: 'Gutter Kings', blurb: 'Rulers of everything you threw away.', c: ['#6e4a2f', '#8a8f8c', '#ffb02e'], kind: 'garrison',
    bunker: 'Scrapyard Fort', power: ['scrap', 'Weld It', 'Repairs the bunker and armours nearby units.'], units: [
      ['Brawler', 'M', 1, 'rage', 'hum', { h: 'mohawk', w: 'fists', b: 1.2 }],
      ['Nail Gunner', 'R', 1, 'slow', 'hum', { h: 'goggles', w: 'rifle', x: ['pack'] }],
      ['Chainsaw Biker', 'M', 1.5, 'swift', 'bike', { x: ['saw'] }],
      ['Wrecking Ball', 'M', 2, 'knock', 'ball', { x: ['spikes'] }],
      ['Junk Titan', 'M', 3, 'siege', 'hum', { h: 'slot', w: 'hammer', b: 1.7, s: 1.6, x: ['pads', 'pipes', 'core'] }]] },
  { id: 'shogun', name: 'Iron Shoguns', blurb: 'Old honour, new alloys.', c: ['#8c1f26', '#22262b', '#ff4d5e'], kind: 'garrison',
    bunker: 'Steel Pagoda', power: ['volley', 'Arrow Storm', 'A storm of rail arrows lands around the bunker.'], units: [
      ['Blade Runner', 'M', 1, 'swift', 'hum', { h: 'kasa', w: 'katana' }],
      ['Rail Archer', 'R', 1, 'snipe', 'hum', { h: 'kasa', w: 'bow', x: ['cape'] }],
      ['Shadow Ninja', 'M', 0.75, 'leap', 'hum', { h: 'ninja', w: 'blades', x: ['scarf'], s: 0.92 }],
      ['Kite Rider', 'F', 1, 'dodge', 'glider', { t: 'kite' }],
      ['Ronin Mech', 'M', 3, 'splash', 'hum', { h: 'kabuto', w: 'katana', b: 1.35, s: 1.65, x: ['pads', 'banners', 'skirt'] }]] },
  { id: 'nomad', name: 'Dust Nomads', blurb: 'Home is wherever the engine stops.', c: ['#a17a4a', '#5a4632', '#ffcf5c'], kind: 'garrison',
    bunker: 'Land Crawler', power: ['move', 'Relocate', 'Tap anywhere open and the whole bunker drives there.', 1], units: [
      ['Biker', 'M', 1, 'swift', 'bike', { x: ['lance'] }],
      ['Harpooner', 'R', 1, 'slow', 'hum', { h: 'wrap', w: 'harpoon', x: ['cape'] }],
      ['Buggy', 'R', 1.5, 'swift', 'buggy', {}],
      ['Glider', 'F', 1, 'splash', 'glider', { t: 'delta' }],
      ['War Rig', 'R', 3, 'tough', 'buggy', { rig: 1 }]] },
  { id: 'circus', name: 'Red Circus', blurb: 'The show is mandatory.', c: ['#c22b34', '#f1e6cf', '#ff5fa2'], kind: 'garrison',
    bunker: 'Big Top', power: ['cannon', 'Human Cannon', 'Tap a spot. Ten units near your bunker are fired at it.', 1], units: [
      ['Knife Clown', 'R', 1, 'dodge', 'hum', { h: 'clown', w: 'knives' }],
      ['Acrobat', 'M', 0.75, 'leap', 'hum', { h: 'plume', w: 'clubs', s: 0.95 }],
      ['Cannonballer', 'R', 1.5, 'knock', 'crawler', { w: 'cannon', wheels: 1 }],
      ['Balloon Bomber', 'F', 1, 'boom', 'balloon', {}],
      ['Stilt Colossus', 'M', 3, 'knock', 'hum', { h: 'clown', w: 'hammer', b: 1.1, s: 1.35, legs: 2.1, x: ['ruff', 'hat'] }]] },
  { id: 'deep', name: 'Deep Crew', blurb: 'They came up from the flooded districts.', c: ['#1f5a63', '#c98a3a', '#46f0d0'], kind: 'garrison',
    bunker: 'Pressure Dome', power: ['tide', 'Tidal Surge', 'A wave shoves everyone away and slows them.'], units: [
      ['Diver', 'M', 1, 'tough', 'hum', { h: 'dome', w: 'anchor', x: ['pack'] }],
      ['Harpoon Gunner', 'R', 1, 'slow', 'hum', { h: 'dome', w: 'harpoon', b: 1.1 }],
      ['Crab Mech', 'M', 1.5, 'tough', 'crab', {}],
      ['Jelly Drone', 'F', 1, 'shock', 'jelly', {}],
      ['Walking Submarine', 'R', 3, 'splash', 'sub', {}]] },
  { id: 'volt', name: 'Voltborn', blurb: 'Lightning that learned to hold a grudge.', c: ['#2c3354', '#7f8bb8', '#7aa8ff'], kind: 'turret', gun: 'chain',
    bunker: 'Tesla Spire', power: ['storm', 'Thunderstorm', 'Lightning strikes twelve enemies near your bunker.'], units: [
      ['Spark Runner', 'M', 0.75, 'swift', 'energy', {}],
      ['Arc Caster', 'R', 1, 'chain', 'energy', { x: ['coils'] }],
      ['Coil Knight', 'M', 1.5, 'shock', 'hum', { h: 'coil', w: 'spear', b: 1.3, x: ['pads', 'core'] }],
      ['Thunderbird', 'F', 1.5, 'chain', 'bird', { x: ['bolt'] }],
      ['Storm Walker', 'R', 3, 'chain', 'mech', { w: 'coil', legs: 3 }]] },
  { id: 'glass', name: 'Glasskin', blurb: 'Living crystal. Handle with care.', c: ['#7fb8c9', '#d9f4ff', '#b6f6ff'], kind: 'turret', gun: 'beam',
    bunker: 'Prism Laser', power: ['prism', 'Refraction', 'The bunker laser hits three times as hard for a while.'], units: [
      ['Shard Archer', 'R', 1, 'snipe', 'crystal', { w: 'bow' }],
      ['Splinter Dancer', 'M', 0.75, 'dodge', 'crystal', { w: 'blades' }],
      ['Prism Mage', 'R', 1, 'chain', 'crystal', { x: ['orbit'] }],
      ['Glass Manta', 'F', 1.5, 'slow', 'manta', {}],
      ['Mirror Giant', 'M', 3, 'tough', 'crystal', { s: 1.7, b: 1.5, w: 'fists' }]] },
  { id: 'rust', name: 'Rustmaw', blurb: 'Feral machines that eat other machines.', c: ['#8a4320', '#5b5f60', '#ff5a1f'], kind: 'turret', gun: 'grind',
    bunker: 'The Grinder', power: ['magnet', 'Magnetise', 'Drags enemies into the blades.'], units: [
      ['Saw Hound', 'M', 1, 'swift', 'beast', { h: 'saw', x: ['plates'] }],
      ['Rivet Boar', 'R', 1.5, 'knock', 'beast', { h: 'boar', b: 1.4, x: ['turret'] }],
      ['Magnet Ape', 'M', 1.5, 'rage', 'hum', { h: 'slot', w: 'magnets', b: 1.5, legs: 0.7, lean: 0.25 }],
      ['Scrap Vulture', 'F', 1, 'leech', 'bird', { x: ['scrap'] }],
      ['Excavator Beast', 'M', 3, 'siege', 'tank', { w: 'bucket' }]] },
  { id: 'cryo', name: 'Cryo Syndicate', blurb: 'Cold storage for hot property.', c: ['#5f7f93', '#e6f3fa', '#8fe4ff'], kind: 'turret', gun: 'frost',
    bunker: 'Freeze Cannon', power: ['freeze', 'Flash Freeze', 'Everything around the bunker freezes solid.'], units: [
      ['Ice Trooper', 'R', 1, 'slow', 'hum', { h: 'visor', w: 'rifle', x: ['pack'] }],
      ['Frost Skater', 'M', 1, 'swift', 'hum', { h: 'visor', w: 'blades', x: ['scarf', 'skates'] }],
      ['Hail Mortar', 'R', 1.5, 'splash', 'crawler', { w: 'mortar', x: ['ice'] }],
      ['Blizzard Copter', 'F', 1.5, 'slow', 'copter', {}],
      ['Glacier Tank', 'R', 3, 'shock', 'tank', { w: 'gun', x: ['ice'] }]] },
  { id: 'bass', name: 'Bassline', blurb: 'If it is too loud, you are the target.', c: ['#2b2233', '#6a5a7d', '#ff3df0'], kind: 'turret', gun: 'sonic',
    bunker: 'Speaker Tower', power: ['drop', 'Bass Drop', 'Blows enemies back and stuns them.'], units: [
      ['DJ', 'R', 1, 'chain', 'hum', { h: 'phones', w: 'deck' }],
      ['Mosh Punk', 'M', 1, 'rage', 'hum', { h: 'mohawk', w: 'guitar' }],
      ['Subwoofer', 'R', 1.5, 'knock', 'crawler', { w: 'speaker' }],
      ['Hover Speaker', 'F', 1, 'splash', 'drone', { n: 2, x: ['speaker'] }],
      ['Sonic Behemoth', 'M', 3, 'shock', 'hum', { h: 'speaker', w: 'fists', b: 1.6, s: 1.55, x: ['speakers', 'pads'] }]] },
  { id: 'pyre', name: 'Pyre Cult', blurb: 'Everything is kindling.', c: ['#3a2622', '#8c3a1e', '#ff6a1f'], kind: 'turret', gun: 'flame',
    bunker: 'Ring of Fire', power: ['inferno', 'Inferno', 'The ground around the bunker burns.'], units: [
      ['Torchbearer', 'M', 1, 'burn', 'hum', { h: 'hood', w: 'torch', x: ['robe'] }],
      ['Flamethrower', 'R', 1, 'burn', 'hum', { h: 'mask', w: 'flamer', x: ['tanks'] }],
      ['Ash Dancer', 'M', 0.75, 'dodge', 'hum', { h: 'flame', w: 'fans', x: ['skirt'] }],
      ['Magma Hulk', 'M', 2, 'boom', 'rock', {}],
      ['Phoenix', 'F', 3, 'burn', 'bird', { s: 1.5, x: ['fire'] }]] },
  { id: 'null', name: 'Null Choir', blurb: 'Something between the stars is humming along.', c: ['#1a1626', '#4b3f6b', '#a46bff'], kind: 'power',
    bunker: 'The Aperture', power: ['hole', 'Black Hole', 'Pulls enemies in and tears at them.'], units: [
      ['Wraith', 'M', 1, 'leech', 'ghost', { h: 'void' }],
      ['Whisperer', 'R', 1, 'shock', 'ghost', { h: 'eye', x: ['tent'] }],
      ['Gravity Monk', 'R', 1.5, 'slow', 'hum', { h: 'void', w: 'orb', x: ['robe', 'orbit'] }],
      ['Rift Eel', 'F', 1.5, 'swift', 'eel', {}],
      ['Void Whale', 'F', 3, 'splash', 'whale', {}]] },
  { id: 'ghost', name: 'Ghostwire', blurb: 'Your army is running their software.', c: ['#1c2b26', '#41554d', '#2bff88'], kind: 'power',
    bunker: 'Server Obelisk', power: ['hack', 'Hack', 'Takes over enemies near your bunker for good.'], units: [
      ['Hacker', 'R', 1, 'shock', 'hum', { h: 'visor', w: 'deck', x: ['pack'] }],
      ['Glitch Blade', 'M', 1, 'dodge', 'hum', { h: 'cube', w: 'katana', x: ['cubes'] }],
      ['Firewall', 'M', 2, 'tough', 'wall', {}],
      ['Virus Cloud', 'F', 1, 'burn', 'cloud', {}],
      ['Rogue AI', 'R', 3, 'chain', 'ai', {}]] },
  { id: 'spore', name: 'Sporelings', blurb: 'The fungus among us.', c: ['#7b6a4d', '#b9586b', '#d6ff5c'], kind: 'power',
    bunker: 'Mother Cap', power: ['bloom', 'Bloom', 'Infects enemies. Any that die come back as yours.'], units: [
      ['Crawler', 'M', 0.75, 'split', 'shroom', { crawl: 1 }],
      ['Spore Spitter', 'R', 1, 'burn', 'shroom', { x: ['spout'] }],
      ['Bloater', 'M', 1.5, 'boom', 'shroom', { fat: 1 }],
      ['Puffball', 'F', 1, 'splash', 'jelly', { puff: 1 }],
      ['Fungal Hydra', 'R', 3, 'regen', 'hydra', {}]] },
  { id: 'mirage', name: 'Mirage Cartel', blurb: 'Half of what you see is for sale. The rest is fake.', c: ['#4a2d5e', '#d9b25f', '#ff9df5'], kind: 'power',
    bunker: 'Holo Palace', power: ['decoy', 'Now You See Me', 'Your bunker vanishes and phantom troops appear.'], units: [
      ['Trickster', 'M', 1, 'dodge', 'hum', { h: 'jester', w: 'cane' }],
      ['Card Sharp', 'R', 1, 'chain', 'hum', { h: 'tophat', w: 'cards', x: ['cape'] }],
      ['Smoke Assassin', 'M', 1, 'leap', 'hum', { h: 'ninja', w: 'blades', x: ['smoke', 'cape'] }],
      ['Holo Hawk', 'F', 1, 'dodge', 'bird', { x: ['holo'] }],
      ['Phantom Army', 'M', 3, 'split', 'squad', {}]] },
  { id: 'chrono', name: 'Chronos Unit', blurb: 'They already won this one. Twice.', c: ['#3f5560', '#c79a4b', '#ffd27a'], kind: 'power',
    bunker: 'Clock Tower', power: ['rewind', 'Rewind', 'Your bunker and nearby units go back to full health.'], units: [
      ['Time Cop', 'R', 1, 'snipe', 'hum', { h: 'cap', w: 'pistols' }],
      ['Rewind Duelist', 'M', 1, 'regen', 'hum', { h: 'visor', w: 'rapier', x: ['cape'] }],
      ['Stasis Gunner', 'R', 1.5, 'shock', 'hum', { h: 'dome', w: 'cannon', b: 1.3, x: ['gear'] }],
      ['Clockwork Owl', 'F', 1, 'slow', 'bird', { x: ['gear'] }],
      ['Paradox Twin', 'M', 3, 'split', 'squad', { twin: 1 }]] },
  { id: 'blood', name: 'Bloodmoon Labs', blurb: 'The trials went great. For someone.', c: ['#5c6b45', '#8e3b46', '#ff3355'], kind: 'power',
    bunker: 'Mutation Lab', power: ['rage', 'Rage Serum', 'All your units go berserk.'], units: [
      ['Mutant', 'M', 1, 'rage', 'hum', { h: 'brute', w: 'claws', b: 1.2, lean: 0.2 }],
      ['Quill Thrower', 'R', 1, 'burn', 'beast', { h: 'brute', x: ['spikes'] }],
      ['Twin-Head Brute', 'M', 2, 'leech', 'hum', { h: 'twin', w: 'fists', b: 1.6 }],
      ['Winged Horror', 'F', 1.5, 'leech', 'dragon', { bat: 1 }],
      ['Chimera', 'F', 3, 'rage', 'dragon', { s: 1.4, heads: 3, x: ['legs', 'horns'] }]] },
  { id: 'vanta', name: 'Vanta Court', blurb: 'Vampires with very good tailoring.', c: ['#231820', '#7d1530', '#ff2850'], kind: 'garrison',
    bunker: 'Coffin Tower', power: ['feast', 'Feast', 'Drains enemies nearby to repair the bunker.'], units: [
      ['Thrall', 'M', 1, 'regen', 'hum', { h: 'pale', w: 'claws', lean: 0.15 }],
      ['Blood Duelist', 'M', 1, 'leech', 'hum', { h: 'pale', w: 'rapier', x: ['cape', 'collar'] }],
      ['Bat Swarm', 'F', 1, 'dodge', 'swarm', {}],
      ['Crimson Sniper', 'R', 1.5, 'snipe', 'hum', { h: 'tophat', w: 'longrifle', x: ['cape'] }],
      ['Night Empress', 'F', 3, 'leech', 'hum', { h: 'crown', w: 'scythe', s: 1.45, x: ['batwings', 'skirt', 'collar'], fly: 1 }]] },
  { id: 'howl', name: 'Howlpack', blurb: 'Full moon every night. They checked.', c: ['#4a4f57', '#8d7a63', '#ffe14d'], kind: 'garrison',
    bunker: 'The Den', power: ['howl', 'Great Howl', 'All your units run and strike faster.'], units: [
      ['Pup', 'M', 0.75, 'swift', 'beast', { h: 'wolf', s: 0.8 }],
      ['Stalker', 'M', 1, 'leap', 'beast', { h: 'wolf', x: ['plates'] }],
      ['Spine Thrower', 'R', 1, 'snipe', 'hum', { h: 'wolf', w: 'spear', x: ['tail', 'spikes'] }],
      ['Alpha', 'M', 2, 'rage', 'hum', { h: 'wolf', w: 'claws', b: 1.5, s: 1.15, lean: 0.25, x: ['tail', 'mane'] }],
      ['Moon Titan', 'M', 3, 'siege', 'hum', { h: 'wolf', w: 'claws', b: 1.7, s: 1.6, lean: 0.2, x: ['tail', 'mane', 'moon', 'pads'] }]] },
  { id: 'chitin', name: 'Chitin Brood', blurb: 'More legs than you can plan for.', c: ['#2f4a2a', '#a8892f', '#c4ff2e'], kind: 'turret', gun: 'acid',
    bunker: 'Acid Hive', power: ['eggs', 'Hatch', 'Ten skitterers burst from the ground.'], units: [
      ['Skitterer', 'M', 0.5, 'swift', 'bug', { s: 0.75 }],
      ['Acid Beetle', 'R', 1, 'burn', 'bug', { x: ['shell', 'spout'] }],
      ['Mantis', 'M', 1.5, 'leap', 'bug', { x: ['scythes', 'upright'] }],
      ['Hornet', 'F', 1, 'shock', 'wasp', { bio: 1 }],
      ['Brood Queen', 'F', 3, 'split', 'wasp', { bio: 1, s: 1.7, queen: 1 }]] },
];

export const KINDS = {
  garrison: ['Garrison', 'Does not shoot by itself. Load units inside and they fight from cover.'],
  turret: ['Turret', 'Attacks anything that comes near, all by itself.'],
  power: ['Power', 'A small gun and a huge ability that keeps recharging.'],
};
export const ROLES = { M: 'Melee', R: 'Ranged', F: 'Flying' };
export const EVOLVE = [0, 15, 45, 95, 170]; // kills needed for each level

export const COLORS = ['#ff3b30', '#2f8bff', '#ffd60a', '#34d058', '#ff7ad9', '#ff8c1a', '#9b5cff', '#19e3d6', '#f4f4f4', '#b0ff2b',
  '#c0632f', '#0fa07a', '#ff9e80', '#5a6bff', '#c9a227', '#d1006c', '#7fd3ff', '#8aa05a', '#d9b3ff', '#8a94a0'];

export const TYPES = RACES.flatMap((r, ri) => r.units.map((u, ti) => ({ race: ri, tier: ti, name: u[0], role: u[1], w: u[2], trait: u[3], body: u[4], o: u[5] })));
